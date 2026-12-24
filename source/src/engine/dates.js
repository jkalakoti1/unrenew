/** Calendar days as whole numbers (days since 1970-01-01), so no clock, time zone or summer time can shift a date. */
const DAY = 86400000;
export const toDay = (y, m, d) => Math.round(Date.UTC(y, m - 1, d) / DAY);
export const fromDay = (day) => {
  const t = new Date(day * DAY);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), w: t.getUTCDay() };
};
export const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
export const isReal = (y, m, d) => m >= 1 && m <= 12 && d >= 1 && d <= daysIn(y, m) && y >= 1990 && y <= 2100;
/** The visitor's own calendar date, now. */
export const today = (now = new Date()) => toDay(now.getFullYear(), now.getMonth() + 1, now.getDate());
/** n months on. `dom` is the day the charge belongs to: a charge on the 31st falls on the 28th in February and goes back to the 31st. */
export function addMonths(day, n, dom = fromDay(day).d) {
  const { y, m } = fromDay(day);
  const at = y * 12 + (m - 1) + n;
  const yy = Math.floor(at / 12);
  const mm = (at % 12) + 1;
  return toDay(yy, mm, Math.min(dom, daysIn(yy, mm)));
}
const two = (n) => String(n).padStart(2, '0');
export const iso = (day) => { const { y, m, d } = fromDay(day); return `${y}-${two(m)}-${two(d)}`; };
export function parseIso(text) {
  const p = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text ?? '').trim());
  if (!p) return null;
  const [y, m, d] = p.slice(1).map(Number);
  return isReal(y, m, d) ? toDay(y, m, d) : null;
}
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const monthNumber = (word) => {
  const w = String(word).toLowerCase().replace(/\.$/, '');
  if (w.length < 3) return 0;
  const i = MONTHS.findIndex((m) => m.toLowerCase().startsWith(w) || (w === 'sept' && m === 'September'));
  return i + 1;
};
