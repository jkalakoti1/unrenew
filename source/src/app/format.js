import { fromDay } from '../engine/dates.js';
import { money } from '../engine/money.js';
import { CADENCES } from '../engine/schedule.js';

/** English words, in the visitor's own English when the browser has one. */
export const LOCALE = (navigator.languages ?? []).find((l) => /^en\b/i.test(l)) ?? 'en-US';
/** Whether 3/1 is the 3rd of January where the visitor lives. */
export const DAY_FIRST = new Intl.DateTimeFormat(navigator.language || LOCALE).formatToParts(0).find((p) => p.type === 'day' || p.type === 'month')?.type === 'day';
const f = (options) => { const d = new Intl.DateTimeFormat(LOCALE, { timeZone: 'UTC', ...options }); return (day) => d.format(new Date(day * 86400000)); };
export const shortDate = f({ month: 'short', day: 'numeric' });
const withYear = f({ month: 'short', day: 'numeric', year: 'numeric' });
export const weekday = f({ weekday: 'short', month: 'short', day: 'numeric' });
export const longDate = f({ month: 'long', day: 'numeric', year: 'numeric' });
export const monthShort = f({ month: 'short' });
export const monthLong = f({ month: 'long', year: 'numeric' });
/** Leaves the year out when it is plain which one is meant. */
export const date = (day, today) => (Math.abs(day - today) < 300 ? shortDate(day) : withYear(day));
export const cash = (units, currency, options) => money(units, currency, { locale: LOCALE, ...options });
export const count = (n, one, many = `${one}s`) => `${n.toLocaleString(LOCALE)} ${n === 1 ? one : many}`;
export const per = (item) => `a ${CADENCES[item.cadence].a}`.replace('a 2', 'every 2').replace('a 3', 'every 3').replace('a 4', 'every 4').replace('a 6', 'every 6');
export const inDays = (n) => (n < 0 ? `${count(-n, 'day')} ago` : n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`);
export const isoMonth = (day) => { const { y, m } = fromDay(day); return y * 12 + m - 1; };
