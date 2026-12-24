import test from 'node:test';
import assert from 'node:assert/strict';
import { readQuick } from '../src/engine/quickadd.js';
import { calendar, fold, reminders } from '../src/engine/ics.js';
import { cancelLink, SERVICES, serviceIn } from '../src/data/services.js';
import { iso, parseIso } from '../src/engine/dates.js';
const today = parseIso('2026-12-23'); // a Wednesday
const q = (t) => { const r = readQuick(t, today); return [r.name, r.cents, r.cadence, r.day == null ? null : iso(r.day), r.trial]; };

test('one typed line', () => {
  assert.deepEqual(q('Netflix 17.99 monthly'), ['Netflix', 1799, 'month', null, false]);
  assert.deepEqual(q('Adobe trial ends Jan 3 then $59.99/mo'), ['Adobe', 5999, 'month', '2027-01-03', true]);
  assert.deepEqual(q('gym $45 every 2 weeks next Friday'), ['Gym', 4500, 'twoweeks', '2026-12-25', false]);
  assert.deepEqual(q('Prime 139 a year on 12 March'), ['Amazon Prime', 13900, 'year', '2027-03-12', false]);
  assert.deepEqual(q('Headspace 14 day trial, 12.99 per month'), ['Headspace', 1299, 'month', '2027-01-06', true]);
  assert.deepEqual(q('iCloud 2.99 the 14th'), ['iCloud', 299, null, '2027-01-14', false]);
  assert.deepEqual(q('Yoga app $1,200 yearly 2027-02-01'), ['Yoga app', 120000, 'year', '2027-02-01', false]);
  assert.deepEqual(q('Tidepool free trial tomorrow'), ['Tidepool', null, null, '2026-12-24', true]);
  assert.deepEqual(q('1Password $36/yr'), ['1Password', 3600, 'year', null, false]);
  assert.deepEqual(q('Disney+ 15.99/month 1/9'), ['Disney+', 1599, 'month', '2027-01-09', false]);
  assert.deepEqual(q('Mayfield 9.99 May 5'), ['Mayfield', 999, null, '2027-05-05', false]);
  assert.deepEqual(q(''), ['', null, null, null, false]);
  assert.equal(readQuick('€4,50 Zeitung monthly', today).cents, 450); assert.equal(readQuick('€4,50 Zeitung monthly', today).currency, 'EUR');
});
test('half-typed lines never throw', () => {
  const t = 'Adobe trial ends Jan 31 2027 then $59.99/mo every 6 months on the 31st €1.234,56 (((';
  for (let i = 0; i <= t.length; i++) for (let j = i; j <= t.length; j += 3) readQuick(t.slice(i, j), today);
});
test('calendar: valid lines, one alarm each, trials once, monthly left out unless asked', () => {
  const items = [{ id: 'a', name: 'Ünïcode, Ltd; with a very long name that goes on and on and on and on and on', cents: 999, cadence: 'month', anchor: parseIso('2027-01-03'), trial: true },
    { id: 'b', name: 'Yearly', cents: 9900, cadence: 'year', anchor: parseIso('2027-03-01') }, { id: 'c', name: 'Monthly', cents: 500, cadence: 'month', anchor: parseIso('2026-12-24') }];
  const few = reminders(items, today); const all = reminders(items, today, { all: true });
  assert.deepEqual(few.map((r) => [r.item.id, iso(r.on)]), [['a', '2027-01-01'], ['b', '2027-02-27']]);
  assert.equal(all.length, 12 + 1 + 12);
  assert.ok(all.every((r) => r.on >= today));
  const ics = calendar(all, { words: { title: (r) => `Cancel ${r.item.name}`, body: () => 'Line one\nLine two' }, link: (i) => cancelLink(i).url, now: new Date(2026, 11, 23, 14, 20) });
  const lines = ics.split('\r\n');
  assert.ok(lines.every((l) => Buffer.byteLength(l) <= 75)); assert.ok(!/[^\r]\n/.test(ics));
  assert.equal(lines.filter((l) => l === 'BEGIN:VALARM').length, 25); assert.equal(new Set(lines.filter((l) => l.startsWith('UID'))).size, 25);
  assert.ok(ics.includes('DTSTART:20261223T150000')); assert.ok(ics.replace(/\r\n /g, '').includes('\\, Ltd\\;'));
  assert.equal(fold('é'.repeat(100)).replace(/\r\n /g, ''), 'é'.repeat(100));
});
test('services: ids once, every pattern finds its own name, links are https', () => {
  assert.equal(new Set(SERVICES.map((s) => s.id)).size, SERVICES.length);
  for (const s of SERVICES) { assert.equal(serviceIn(s.name)?.id, s.id, s.name); if (s.cancel) assert.match(s.cancel, /^https:\/\//); }
  assert.equal(serviceIn('NATIONAL GRID'), null); assert.equal(serviceIn('UBER TRIP'), null); assert.equal(serviceIn('WALMART SUPERCENTER'), null);
  assert.equal(cancelLink({ name: 'River & Yoga' }).url, 'https://duckduckgo.com/?q=how%20to%20cancel%20River%20%26%20Yoga%20subscription');
});
