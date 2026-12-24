import test from 'node:test';
import assert from 'node:assert/strict';
import { chargedAfterCancel, findRepeats, merchantOf } from '../src/engine/recurring.js';
import { addMonths, fromDay, iso, parseIso } from '../src/engine/dates.js';
import { readStatement } from '../src/engine/csv.js';
const today = parseIso('2026-12-23');
const on = (list) => list.map(([d, text, amount]) => ({ day: parseIso(d), text, cents: Math.round(amount * 100) }));
const monthly = (text, amount, dom, n = 6, end = today) => Array.from({ length: n }, (_, i) => ({ day: addMonths(end - 5, -i, dom), text, cents: Math.round(amount * 100) })).filter((r) => r.day <= today);

test('names out of bank wording', () => {
  assert.equal(merchantOf('POS PURCHASE BLUE BOTTLE COFFEE 00123 OAKLAND CA'), 'BLUE BOTTLE COFFEE');
  assert.equal(merchantOf('PAYPAL *IRONWORKS 402-935-7733'), 'IRONWORKS');
  assert.equal(merchantOf('SQ *RIVER YOGA'), 'RIVER YOGA');
});
test('a monthly subscription, a yearly one, a weekly box', () => {
  const rows = [...monthly('NETFLIX.COM 866-579-7172 CA', 17.99, 12), ...on([['2025-11-30', 'RIVERPASS ANNUAL', 89], ['2026-11-30', 'RIVERPASS ANNUAL', 89]]),
    ...Array.from({ length: 8 }, (_, i) => ({ day: today - 3 - i * 7, text: 'GREENBOX WEEKLY', cents: 3450 }))];
  const f = findRepeats(rows, today);
  assert.deepEqual(f.map((x) => [x.name, x.cadence, x.cents, x.ended]).sort(), [['Greenbox Weekly', 'week', 3450, false], ['Netflix', 'month', 1799, false], ['Riverpass Annual', 'year', 8900, false]]);
});
test('a price rise stays one subscription and says what it was', () => {
  const rows = on([['2026-07-12', 'NETFLIX.COM', 15.49], ['2026-08-12', 'NETFLIX.COM', 15.49], ['2026-09-12', 'NETFLIX.COM', 15.49], ['2026-10-12', 'NETFLIX.COM', 17.99], ['2026-11-12', 'NETFLIX.COM', 17.99], ['2026-12-12', 'NETFLIX.COM', 17.99]]);
  const f = findRepeats(rows, today);
  assert.equal(f.length, 1); assert.equal(f[0].cents, 1799); assert.equal(f[0].was.cents, 1549); assert.equal(iso(f[0].was.since), '2026-10-12');
});
test('a rise on the very last charge', () => {
  const f = findRepeats(on([['2026-09-12', 'Spotify USA', 10.99], ['2026-10-12', 'Spotify USA', 10.99], ['2026-11-12', 'Spotify USA', 10.99], ['2026-12-12', 'Spotify USA', 11.99]]), today);
  assert.deepEqual(f.map((x) => [x.cents, x.was?.cents]), [[1199, 1099]]);
});
test('two subscriptions billed by one company stay two', () => {
  const rows = [...monthly('APPLE.COM/BILL 866-712-7753 CA', 2.99, 4), ...monthly('APPLE.COM/BILL 866-712-7753 CA', 10.99, 19)];
  assert.deepEqual(findRepeats(rows, today).map((x) => x.cents).sort((a, b) => a - b), [299, 1099]);
});
test('month end charges belong to the 31st', () => {
  const f = findRepeats(on([['2026-08-31', 'GYMHOUSE', 40], ['2026-09-30', 'GYMHOUSE', 40], ['2026-10-31', 'GYMHOUSE', 40], ['2026-11-30', 'GYMHOUSE', 40]]), today);
  assert.equal(f[0].dom, 31);
});
test('one skipped month is forgiven, irregular shopping is not', () => {
  const ok = findRepeats(on([['2026-06-10', 'CLUBHOUSE', 25], ['2026-07-10', 'CLUBHOUSE', 25], ['2026-09-10', 'CLUBHOUSE', 25], ['2026-10-10', 'CLUBHOUSE', 25], ['2026-11-10', 'CLUBHOUSE', 25], ['2026-12-10', 'CLUBHOUSE', 25]]), today);
  assert.equal(ok.length, 1);
  const no = findRepeats(on([['2026-09-01', 'CORNER CAFE', 4.5], ['2026-09-04', 'CORNER CAFE', 4.5], ['2026-09-19', 'CORNER CAFE', 4.5], ['2026-10-30', 'CORNER CAFE', 4.5], ['2026-12-02', 'CORNER CAFE', 4.5]]), today);
  assert.deepEqual(no, []);
});
test('one that stopped is marked as ended', () => {
  const rows = [...on([['2026-03-02', 'HULU', 18.99], ['2026-04-02', 'HULU', 18.99], ['2026-05-02', 'HULU', 18.99]]), ...monthly('NETFLIX.COM', 17.99, 12)];
  assert.deepEqual(findRepeats(rows, today).map((x) => [x.name, x.ended]), [['Netflix', false], ['Hulu', true]]);
});
test('rent and power are listed apart; transfers and card payments are left out', () => {
  const power = [[7, 81.2], [8, 96.4], [9, 77.1], [10, 64.9], [11, 90.3], [12, 101.7]].map(([m, a]) => ({ day: parseIso(`2026-${String(m).padStart(2, '0')}-08`), text: 'CITY POWER CO', cents: Math.round(a * 100) }));
  const f = findRepeats([...monthly('OAK STREET APARTMENTS', 1450, 1), ...power, ...monthly('ONLINE TRANSFER TO SAVINGS', 200, 2), ...monthly('CREDIT CARD PAYMENT', 300, 3), ...monthly('ZELLE TO SAM', 50, 9)], today);
  assert.deepEqual(f.map((x) => [x.kind, x.name]), [['household', 'Oak Street Apartments'], ['varies', 'City Power']]);
});
test('a known service seen once is offered, unsure', () => {
  const f = findRepeats(on([['2026-12-12', 'DROPBOX*ABC123', 11.99]]), today);
  assert.deepEqual(f.map((x) => [x.kind, x.name]), [['once', 'Dropbox']]);
});
test('charged after cancelling', () => {
  const item = { id: 'x', name: 'Hulu', service: 'hulu', cents: 1899, cancelledOn: parseIso('2026-11-20') };
  assert.equal(chargedAfterCancel([item], on([['2026-11-02', 'HULU', 18.99], ['2026-12-02', 'HULU 877', 18.99]]))[0].hits.length, 1);
  assert.equal(chargedAfterCancel([item], on([['2026-11-02', 'HULU', 18.99]])).length, 0);
});

// ------------------------------------------------------------------ 600 statements whose answer is known
test('random statements: every subscription found, nothing invented', () => {
  let seed = 42; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647; const int = (a, b) => a + Math.floor(rnd() * (b - a + 1)); const pick = (l) => l[int(0, l.length - 1)];
  const subs = ['NETFLIX.COM', 'Spotify USA', 'HULU 877-8244858', 'ADOBE *CREATIVE', 'NYTIMES*NYTIMES', 'PELOTON MEMBERSHIP', 'BRIGHTFIT CLUB', 'PAPERMILL NEWS', 'TIDEPOOL APP', 'LANTERN VPN'];
  const shops = ['GROCERY BARN', 'FUEL STOP', 'TACO CORNER', 'BOOKNOOK', 'HARDWARE PLACE', 'PHARMACY PLUS', 'NOODLE BAR', 'SHOE STORE'];
  const us = (d) => { const f = fromDay(d); return `${String(f.m).padStart(2, '0')}/${String(f.d).padStart(2, '0')}/${f.y}`; };
  let missed = 0; let invented = 0; let total = 0; const bad = [];
  for (let run = 0; run < 600; run++) {
    const span = int(120, 400); const from = today - span; const rows = []; const want = [];
    for (const text of [...subs].sort(() => rnd() - 0.5).slice(0, int(1, 6))) {
      const cents = int(3, 60) * 100 + pick([99, 0, 49]); const dom = int(1, 28); let n = 0;
      for (let d = addMonths(from, 0, dom); d <= today; d = addMonths(d, 1, dom)) if (d >= from) { const at = Math.min(today, d + pick([0, 0, 0, 1, 2])); rows.push([at, text, cents]); n++; }
      if (n >= 3) want.push(cents);
    }
    for (let i = int(40, 160); i; i--) rows.push([int(from, today), `${pick(shops)} ${int(100, 999)}`, int(300, 12000)]);
    rows.push([today - 9, 'PAYMENT THANK YOU', -50000]);
    rows.sort((a, b) => b[0] - a[0]);
    const flip = rnd() < 0.5 ? -1 : 1;
    const csv = `Date,Description,Amount\n${rows.map(([d, t, c]) => `${us(d)},"${t}",${(flip * c / 100).toFixed(2)}`).join('\n')}`;
    const got = findRepeats(readStatement(csv, { latest: today }).rows, today).filter((x) => x.kind === 'subscription' && !x.ended).map((x) => x.cents);
    total += want.length;
    for (const c of want) { const i = got.indexOf(c); if (i < 0) { missed++; if (bad.length < 5) bad.push(`missed ${c} in run ${run}`); } else got.splice(i, 1); }
    invented += got.length; if (got.length && bad.length < 5) bad.push(`invented ${got} in run ${run}`);
  }
  console.log(`600 statements, ${total} subscriptions: ${missed} missed, ${invented} invented`);
  assert.equal(missed, 0, bad.join('; ')); assert.equal(invented, 0, bad.join('; '));
});
