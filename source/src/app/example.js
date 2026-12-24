/** An example: invented companies, a year of a card statement written as a bank would, read by the same code as a real one. */
import { addMonths, fromDay } from '../engine/dates.js';
import { entry } from './model.js';

const two = (n) => String(n).padStart(2, '0');
const us = (day) => { const { y, m, d } = fromDay(day); return `${two(m)}/${two(d)}/${y}`; };
const SHOPS = [['HARVEST LANE MARKET', 1800, 9400], ['PUMP 9 FUEL', 2900, 5600], ['TACO CORNER', 900, 2400], ['COPPER KETTLE COFFEE', 380, 890], ['PAGE & PINE BOOKS', 1100, 3900], ['NORTHSIDE PHARMACY', 640, 4100], ['CITY TRANSIT', 275, 275], ['NOODLE BAR', 1150, 3300], ['HOMEWARE DEPOT', 1500, 12800]];
export function exampleStatement(today) {
  let seed = 20261; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const rows = [];
  const plan = (text, cents, dom, rise) => { for (let i = 0; i < 12; i++) { const day = addMonths(today - 2, -i, dom); if (day < today && day > today - 365) rows.push([day, text, rise && i >= rise[0] ? rise[1] : cents]); } };
  plan('FRAMEPLAY VIDEO 800-555-0142', 1799, 12, [5, 1549]);
  plan('TUNEWELL MUSIC', 1199, 4);
  plan('CLOUDNEST STORAGE', 299, 21);
  plan('BRIGHTFIT GYM #204', 3900, 1);
  plan('WORDSMITH PRO', 1200, 17);
  plan('OAK STREET APARTMENTS', 145000, 2);
  for (let i = 0; i < 13; i++) rows.push([today - 11 - i * 28, 'PAPERMILL NEWS DIGITAL', 1700]);
  for (let back = 360; back > 1; back -= 1 + Math.floor(rnd() * 3)) { const [shop, lo, hi] = SHOPS[Math.floor(rnd() * SHOPS.length)]; rows.push([today - back, `${shop} ${100 + Math.floor(rnd() * 900)}`, lo + Math.floor(rnd() * (hi - lo + 1))]); }
  for (let i = 0; i < 13; i++) { const day = addMonths(today, -i, 26) - 1; if (day < today && day > today - 365) rows.push([day, 'PAYMENT THANK YOU', -180000]); }
  rows.sort((a, b) => b[0] - a[0]);
  return `Transaction Date,Description,Amount\n${rows.map(([d, t, c]) => `${us(d)},"${t}",${(-c / 100).toFixed(2)}`).join('\n')}\n`;
}
/** What the page shows while the visitor's own list is empty. */
export const exampleItems = (today) => [
  entry({ id: 'x1', name: 'Pixelwright', cents: 2499, cadence: 'month', anchor: today + 11, trial: true, uses: 2 }),
  entry({ id: 'x2', name: 'Frameplay Video', cents: 1799, cadence: 'month', anchor: addMonths(today, 0, 12), dom: 12, uses: 9, was: { cents: 1549, since: addMonths(today, -5, 12) } }),
  entry({ id: 'x3', name: 'Brightfit Gym', cents: 3900, cadence: 'month', anchor: addMonths(today, 0, 1), dom: 1, uses: 0 }),
  entry({ id: 'x4', name: 'Lantern VPN', cents: 7188, cadence: 'year', anchor: today + 47, uses: 12 }),
  entry({ id: 'x5', name: 'Papermill News', cents: 1700, cadence: 'fourweeks', anchor: today + 17, uses: 3 }),
  entry({ id: 'x6', name: 'Tunewell Music', cents: 1199, cadence: 'month', anchor: addMonths(today, 0, 4), dom: 4, uses: 26 }),
  entry({ id: 'x7', name: 'Wordsmith Pro', cents: 1200, cadence: 'month', anchor: addMonths(today, 0, 17), dom: 17, uses: 1 }),
  entry({ id: 'x8', name: 'Cloudnest Storage', cents: 299, cadence: 'month', anchor: addMonths(today, 0, 21), dom: 21, uses: 30 }),
];
