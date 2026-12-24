/** When a subscription charges: cadences, the next charge, the year ahead, the last safe day to cancel. */
import { addMonths, fromDay } from './dates.js';

export const CADENCES = {
  week: { days: 7, a: 'week', every: 'every week' },
  twoweeks: { days: 14, a: '2 weeks', every: 'every 2 weeks' },
  fourweeks: { days: 28, a: '4 weeks', every: 'every 4 weeks' },
  month: { months: 1, a: 'month', every: 'every month' },
  quarter: { months: 3, a: '3 months', every: 'every 3 months' },
  half: { months: 6, a: '6 months', every: 'every 6 months' },
  year: { months: 12, a: 'year', every: 'every year' },
};
/** The k-th charge counted from the anchor (k may be negative). */
export function chargeAt(item, k) {
  const c = CADENCES[item.cadence];
  return c.days ? item.anchor + k * c.days : addMonths(item.anchor, k * c.months, item.dom ?? fromDay(item.anchor).d);
}
/** Every charge day from `from` up to, not including, `to`. A trial's first charge is its anchor: nothing comes before it. */
export function chargesBetween(item, from, to) {
  const c = CADENCES[item.cadence];
  const span = c.days ?? c.months * 30.436875;
  let k = Math.floor((from - item.anchor) / span) - 2;
  if (item.trial) k = Math.max(0, k);
  const days = [];
  for (let day = chargeAt(item, k); day < to; day = chargeAt(item, ++k)) if (day >= from) days.push(day);
  return days;
}
export const nextCharge = (item, from) => chargesBetween(item, from, Math.max(from, item.anchor) + 400)[0];
export const isTrial = (item, day) => Boolean(item.trial) && item.anchor >= day;
/**
 * The last day on which cancelling is still in good time. Apple asks for 24 hours before a trial ends, and the hour of a
 * charge is unknown, so it may be the first minute of the day: two calendar days before always leaves the full 24 hours.
 */
export const NOTICE = 2;
export const lastSafeDay = (charge) => charge - NOTICE;
/** The next charge that can still be stopped in good time, and whether the coming one is already inside the notice. */
export function cancelPlan(item, day) {
  const next = nextCharge(item, day);
  const by = lastSafeDay(next);
  return { next, by, left: by - day, late: by < day };
}
export const yearFrom = (day) => addMonths(day, 12);
export const yearCost = (item, day) => chargesBetween(item, day, yearFrom(day)).length * item.cents;
/** All charges of a list for the coming year, in order. */
export function yearAhead(items, day) {
  const end = yearFrom(day);
  return items.flatMap((item) => chargesBetween(item, day, end).map((at) => ({ item, day: at, cents: item.cents, first: Boolean(item.trial) && at === item.anchor })))
    .sort((a, b) => a.day - b.day || b.cents - a.cents || (a.item.name < b.item.name ? -1 : 1));
}
/** What one use costs, from uses a month; null when it is not told, Infinity when it is never used. */
export function perUse(item, day) {
  if (item.uses == null) return null;
  return item.uses === 0 ? Infinity : Math.round(yearCost(item, day) / 12 / item.uses);
}
/** The order in which to look at them: never used first, then the dearest per use, then the dearest per year. */
export function cancelFirst(items, day) {
  const rank = (item) => { const p = perUse(item, day); return p == null ? -1 : p; };
  return [...items].sort((a, b) => {
    const x = rank(a); const y = rank(b);
    if (x !== y) return x === Infinity ? -1 : y === Infinity ? 1 : y - x;
    return yearCost(b, day) - yearCost(a, day);
  });
}
