import test from 'node:test';
import assert from 'node:assert/strict';
import { addMonths, fromDay, iso, parseIso, toDay } from '../src/engine/dates.js';
import { money, parseAmount, currencyIn } from '../src/engine/money.js';
import { cancelFirst, cancelPlan, chargesBetween, nextCharge, yearAhead, yearCost } from '../src/engine/schedule.js';
const D = (t) => parseIso(t);

test('dates: months end, leap years, round trips', () => {
  assert.equal(iso(addMonths(D('2026-01-31'), 1)), '2026-02-28');
  assert.equal(iso(addMonths(D('2028-01-31'), 1)), '2028-02-29');
  assert.equal(iso(addMonths(D('2026-02-28'), 1, 31)), '2026-03-31');
  assert.equal(iso(addMonths(D('2026-11-30'), 3, 31)), '2027-02-28');
  assert.equal(iso(addMonths(D('2028-02-29'), 12, 29)), '2029-02-28');
  assert.equal(iso(addMonths(D('2026-03-15'), -15)), '2024-12-15');
  for (let d = toDay(1999, 1, 1); d < toDay(2060, 1, 1); d += 13) assert.equal(parseIso(iso(d)), d);
  assert.equal(parseIso('2026-02-30'), null);
  assert.equal(fromDay(D('2026-12-23')).w, 3);
});
test('amounts: every way a bank writes them', () => {
  const ok = [['1,234.56', 123456], ['1.234,56', 123456], ['(12.00)', -1200], ['-$9', -900], ['$-9.99', -999], ['12.00-', -1200], ['17,99', 1799], ['€ 4,50', 450], ['4,50 €', 450],
    ['1 234,56', 123456], ["1'234.50", 123450], ['+3.10', 310], ['\u22125.00', -500], ['US$1,000', 100000], ['.99', 99], ['0.00', 0], ['1,234', 123400], ['15.5', 1550], ['12.00 CR', 1200], ['12.00 DR', -1200], ['USD 7.25', 725], ['9.99 USD', 999], ['-1,234,567.89', -123456789]];
  for (const [t, v] of ok) assert.equal(parseAmount(t), v, t);
  for (const t of ['', 'abc', '12a', '--', '1.2.3x', 'N/A']) assert.equal(parseAmount(t), null, t);
  assert.equal(parseAmount('1200', { currency: 'JPY' }), 1200);
  assert.equal(currencyIn('CA$4'), 'CAD'); assert.equal(currencyIn('4 GBP'), 'GBP'); assert.equal(currencyIn('four'), null);
  assert.equal(money(1799, 'USD', { locale: 'en-US' }), '$17.99');
  assert.equal(money(20000, 'USD', { short: true, locale: 'en-US' }), '$200');
});
test('schedule: the next charge and the year ahead', () => {
  const m = { id: 'a', name: 'A', cents: 1000, cadence: 'month', anchor: D('2026-01-31'), dom: 31 };
  assert.equal(iso(nextCharge(m, D('2026-02-10'))), '2026-02-28');
  assert.equal(iso(nextCharge(m, D('2026-02-28'))), '2026-02-28');
  assert.equal(iso(nextCharge(m, D('2026-03-01'))), '2026-03-31');
  assert.equal(yearCost(m, D('2026-12-23')), 12000);
  const y = { id: 'b', name: 'B', cents: 9900, cadence: 'year', anchor: D('2024-12-23') };
  assert.equal(chargesBetween(y, D('2026-12-23'), D('2027-12-23')).length, 1);
  const t = { id: 'c', name: 'C', cents: 500, cadence: 'month', anchor: D('2027-01-03'), trial: true };
  assert.equal(iso(nextCharge(t, D('2026-12-23'))), '2027-01-03');
  assert.equal(yearCost(t, D('2026-12-23')), 12 * 500);
  const far = { ...t, anchor: D('2027-11-20') };
  assert.equal(yearCost(far, D('2026-12-23')), 2 * 500);
  const w = { id: 'd', name: 'D', cents: 100, cadence: 'week', anchor: D('2026-12-23') };
  assert.equal(yearCost(w, D('2026-12-23')), 5300);
  const all = yearAhead([m, y, t, w], D('2026-12-23'));
  assert.ok(all.every((c, i) => !i || c.day >= all[i - 1].day));
  assert.equal(all.reduce((n, c) => n + c.cents, 0), 12000 + 9900 + 6000 + 5300);
});
test('schedule: every monthly item charges exactly 12 times from any day, on any day of the month', () => {
  for (let dom = 1; dom <= 31; dom++) for (let from = D('2027-01-25'); from < D('2027-03-05'); from++) {
    const item = { cents: 1, cadence: 'month', anchor: D('2026-01-01') + dom - 1, dom };
    assert.equal(chargesBetween(item, from, addMonths(from, 12)).length, 12, `${dom} from ${iso(from)}`);
  }
});
test('the last safe day leaves a full 24 hours', () => {
  const t = { cents: 1, cadence: 'month', anchor: D('2027-01-03'), trial: true };
  const p = cancelPlan(t, D('2026-12-30'));
  assert.deepEqual([iso(p.next), iso(p.by), p.left, p.late], ['2027-01-03', '2027-01-01', 2, false]);
  assert.equal(cancelPlan(t, D('2027-01-02')).late, true);
  assert.equal(cancelPlan(t, D('2027-01-01')).left, 0);
});
test('what to cancel first: never used, then dearest per use, then dearest per year', () => {
  const day = D('2026-12-23');
  const i = (id, cents, uses) => ({ id, name: id, cents, cadence: 'month', anchor: day, uses });
  assert.deepEqual(cancelFirst([i('often', 2000, 20), i('unknown', 9000, null), i('rare', 1500, 1), i('never', 500, 0), i('never2', 800, 0)], day).map((x) => x.id), ['never2', 'never', 'rare', 'often', 'unknown']);
});
