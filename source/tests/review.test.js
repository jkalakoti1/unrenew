import test from 'node:test';
import assert from 'node:assert/strict';
import { pairUp } from '../src/engine/match.js';
import { currencyIn } from '../src/engine/money.js';
import { readQuick } from '../src/engine/quickadd.js';
import { readStatement } from '../src/engine/csv.js';
import { findRepeats } from '../src/engine/recurring.js';
import { iso, toDay } from '../src/engine/dates.js';

const plan = (cents, more = {}) => ({ name: 'Apple', service: 'apple', cadence: 'month', cents, ...more });
const day = toDay(2026, 12, 23);

test('two plans of one company stay two', () => {
  const two = [plan(299), plan(399)];
  assert.equal(pairUp([], two).size, 0);
  const mine = [plan(299)];
  const pairs = pairUp(mine, [two[1], two[0]]);
  assert.equal(pairs.get(two[0]), mine[0]);
  assert.equal(pairs.get(two[1]), undefined);
});
test('a price rise finds its entry, and an entry in use comes before a cancelled one', () => {
  const risen = plan(349); const mine = [plan(299, { cancelledOn: 1 }), plan(299)];
  assert.equal(pairUp(mine, [risen]).get(risen), mine[1]);
  assert.equal(pairUp([plan(299)], [plan(999)]).size, 0);
  assert.equal(pairUp([plan(299)], [plan(299, { cadence: 'year' })]).size, 0);
});
test('a plain dollar sign is the visitor’s own dollar', () => {
  assert.equal(currencyIn('$12', 'CAD'), 'CAD');
  assert.equal(currencyIn('$12', 'EUR'), 'USD');
  assert.equal(currencyIn('US$12', 'CAD'), 'USD');
  assert.equal(currencyIn('R$ 12'), 'BRL');
  assert.equal(currencyIn('S$12'), 'SGD');
  assert.equal(readQuick('Gym $12 on Jan 9', day, 'AUD').currency, 'AUD');
  assert.equal(readStatement('Date,Description,Amount\n2026-12-01,NETFLIX,-$9.99\n', { latest: day, home: 'CAD' }).currency, 'CAD');
  assert.equal(readStatement('Date,Description,Amount\n2026-12-01,NETFLIX,-$9.99\n', { latest: day }).currency, 'USD');
});
test('3/1 follows the visitor’s own order', () => {
  assert.equal(iso(readQuick('Gym 12 on 3/1', day, 'GBP', true).day), '2027-01-03');
  assert.equal(iso(readQuick('Gym 12 on 3/1', day, 'USD').day), '2027-03-01');
  assert.equal(iso(readQuick('Gym 12 on 1/25', day, 'GBP', true).day), '2027-01-25');
});
test('a very long statement is read', () => {
  const rows = Array.from({ length: 200000 }, (_, i) => ({ day: day - (i % 700), text: `SHOP ${i % 900}`, cents: 100 + (i % 5000) }));
  assert.doesNotThrow(() => findRepeats(rows, day));
});
