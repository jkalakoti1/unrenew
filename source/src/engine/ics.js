/** A calendar file (RFC 5545) with one reminder on every last safe day. */
import { fromDay, iso, toDay } from './dates.js';
import { chargesBetween, isTrial, lastSafeDay, yearFrom } from './schedule.js';

const two = (n) => String(n).padStart(2, '0');
const esc = (t) => String(t).replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
const bytes = (c) => { const p = c.codePointAt(0); return p < 0x80 ? 1 : p < 0x800 ? 2 : p < 0x10000 ? 3 : 4; };
/** Lines are at most 75 bytes; what follows starts with a space. Characters are never cut in half. */
export function fold(line) {
  let out = ''; let n = 0;
  for (const c of line) { const b = bytes(c); if (n + b > 74) { out += '\r\n '; n = 1; } out += c; n += b; }
  return out;
}
/** The reminders of a list: `all` false leaves out what charges monthly or more often, unless it is a trial. */
export function reminders(items, day, { all = false } = {}) {
  const out = [];
  for (const item of items) {
    const trial = isTrial(item, day);
    const often = ['week', 'twoweeks', 'fourweeks', 'month'].includes(item.cadence);
    const charges = chargesBetween(item, day, yearFrom(day));
    // a trial is one decision: only its first charge; a yearly plan bought today still gets next year's
    const at = trial && !all ? charges.slice(0, 1) : often && !all ? [] : charges;
    for (const charge of at) {
      const by = lastSafeDay(charge);
      out.push({ item, charge, on: Math.max(by, day), late: by < day, trial: trial && charge === item.anchor });
    }
  }
  return out.sort((a, b) => a.on - b.on);
}
export function calendar(list, { words, link, now = new Date() }) {
  const stamp = `${now.getUTCFullYear()}${two(now.getUTCMonth() + 1)}${two(now.getUTCDate())}T${two(now.getUTCHours())}${two(now.getUTCMinutes())}${two(now.getUTCSeconds())}Z`;
  const here = toDay(now.getFullYear(), now.getMonth() + 1, now.getDate());
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Unrenew//Reminders//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const r of list) {
    const { y, m, d } = fromDay(r.on);
    // nine in the morning; a reminder for today that would already be past rings within the hour
    let hour = 9; if (r.on === here && now.getHours() >= 9) hour = Math.min(23, now.getHours() + 1);
    const at = `${y}${two(m)}${two(d)}T${two(hour)}`;
    lines.push('BEGIN:VEVENT', `UID:${r.item.id}-${iso(r.charge)}@unrenew`, `DTSTAMP:${stamp}`, `DTSTART:${at}0000`, `DTEND:${at}1500`,
      `SUMMARY:${esc(words.title(r))}`, `DESCRIPTION:${esc(words.body(r))}`, `URL:${link(r.item)}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(words.title(r))}`, 'TRIGGER:PT0S', 'END:VALARM', 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return `${lines.map(fold).join('\r\n')}\r\n`;
}
