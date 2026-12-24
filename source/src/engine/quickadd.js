/** "Adobe trial ends Jan 3 then $59.99 a month" to the fields of a subscription. Reads as you type; never throws. */
import { addMonths, fromDay, isReal, monthNumber, parseIso, toDay, WEEKDAYS } from './dates.js';
import { currencyIn, parseAmount } from './money.js';
import { serviceIn } from '../data/services.js';

const RHYTHM = [
  ['twoweeks', /\b(every (2|two|other) weeks?|bi-?weekly|fortnightly|every fortnight)\b/i],
  ['fourweeks', /\b(every (4|four) weeks)\b/i],
  ['quarter', /\b(quarterly|every (3|three) months|(a|per|\/) ?quarter)\b/i],
  ['half', /\b(every (6|six) months|half-?yearly|twice a year|semi-?annual(ly)?)\b/i],
  ['week', /\b(weekly|every week|(a|per) (week|wk)|each week)\b|\/ ?(week|wk)\b/i],
  ['year', /\b(yearly|annual(ly)?|every year|(a|per) (year|yr)|each year)\b|\/ ?(year|yr|y)\b/i],
  ['month', /\b(monthly|every month|(a|per) (month|mo)|each month)\b|\/ ?(month|mo|m)\b/i],
];
const MON = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';

function ahead(m, d, y, today) {
  if (y != null) return isReal(y, m, d) ? toDay(y, m, d) : null;
  const now = fromDay(today).y;
  for (const at of [now, now + 1]) if (isReal(at, m, d) && toDay(at, m, d) >= today) return toDay(at, m, d);
  return null;
}
/** The first date in the text, as { day, at: [from, to] }. */
export function findDate(text, today, dayFirst = false) {
  const hit = (re, read) => { const p = re.exec(text); if (!p) return null; const day = read(p); return day == null ? null : { day, at: [p.index, p.index + p[0].length] }; };
  const year = (t) => (t == null ? null : t.length === 2 ? 2000 + +t : +t);
  return hit(/\b\d{4}-\d{2}-\d{2}\b/, (p) => parseIso(p[0]))
    ?? hit(new RegExp(`\\b${MON}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?!\\d|[.,]\\d)(?:,?\\s+(\\d{4}))?\\b`, 'i'), (p) => ahead(monthNumber(p[1]), +p[2], year(p[3]), today))
    ?? hit(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?(?: of)?\\s+${MON}(?:,?\\s+(\\d{4}))?\\b`, 'i'), (p) => ahead(monthNumber(p[2]), +p[1], year(p[3]), today))
    ?? hit(/(?<![\d.,])(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?(?![\d/])/, (p) => (+p[1] > 12 || dayFirst && +p[2] <= 12 ? ahead(+p[2], +p[1], year(p[3]), today) : ahead(+p[1], +p[2], year(p[3]), today)))
    ?? hit(/\btoday\b/i, () => today)
    ?? hit(/\btomorrow\b/i, () => today + 1)
    ?? hit(/\b(?:in|after) (\d{1,3}) (day|week|month)s?\b/i, (p) => (/month/i.test(p[2]) ? addMonths(today, +p[1]) : today + +p[1] * (/week/i.test(p[2]) ? 7 : 1)))
    ?? hit(/\b(\d{1,3})[- ](day|week|month)s?(?= (?:free )?trial)|\btrial (?:for |of )?(\d{1,3}) (day|week|month)s?\b/i, (p) => { const n = +(p[1] ?? p[3]); const u = p[2] ?? p[4]; return /month/i.test(u) ? addMonths(today, n) : today + n * (/week/i.test(u) ? 7 : 1); })
    ?? hit(/\b(?:next |on |this )?(sun|mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?)(?:day)?\b/i, (p) => {
      const w = WEEKDAYS.findIndex((x) => x.toLowerCase().startsWith(p[1].toLowerCase().slice(0, 3)));
      return today + (((w - fromDay(today).w + 7) % 7) || 7);
    })
    ?? hit(/\b(?:on )?the (\d{1,2})(?:st|nd|rd|th)\b|\b(\d{1,2})(?:st|nd|rd|th)\b/i, (p) => {
      const d = +(p[1] ?? p[2]); if (d < 1 || d > 31) return null;
      const now = fromDay(today); const here = Math.min(d, 28) === d ? toDay(now.y, now.m, d) : addMonths(toDay(now.y, now.m, 1), 0, d);
      return here >= today ? here : addMonths(here, 1, d);
    });
}
export function readQuick(text, today, currency = 'USD', dayFirst = false) {
  const raw = String(text ?? '').slice(0, 200);
  let rest = raw;
  const cut = (from, to) => { rest = rest.slice(0, from) + ' '.repeat(to - from) + rest.slice(to); };
  const out = { name: '', service: null, cents: null, currency: null, cadence: null, day: null, trial: /\btrial\b|\bfree (until|till|for)\b/i.test(raw) };
  const date = findDate(rest, today, dayFirst);
  if (date) { out.day = date.day; cut(...date.at); }
  for (const [id, re] of RHYTHM) { const p = re.exec(rest); if (p) { out.cadence = id; cut(p.index, p.index + p[0].length); break; } }
  const at = currencyIn(raw, currency) ?? currency;
  const money = /(?:[A-Z]{0,3}[$€£₹¥]\s?)\d[\d.,]*|\d[\d.,]*\s?(?:€|£|[A-Z]{3}\b)|(?<![\w.])\d[\d.,]*(?![\w])/.exec(rest);
  if (money) {
    const figure = money[0].replace(/[.,]+$/, '');
    const cents = parseAmount(figure, { currency: at, comma: false });
    if (cents > 0) { out.cents = cents; out.currency = currencyIn(money[0], currency); cut(money.index, money.index + money[0].length); }
  }
  const name = rest.replace(/\b(free|trial|ends?|ending|expires?|starts?|starting|renews?|renewing|then|until|till|next|on|the|from|for|after|at|costs?|is|and|charges?|due|by|per|a|every)\b/gi, ' ')
    .replace(/[^\p{L}\p{N}+&'.\- ]/gu, ' ').replace(/(^|\s)[.\-']+(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
  out.name = name ? (name === name.toLowerCase() ? name.replace(/(^|\s)(\p{L})/gu, (_, a, b) => a + b.toUpperCase()) : name) : '';
  const service = serviceIn(raw) ?? serviceIn(out.name);
  if (service) { out.service = service.id; if (!out.name || service.name.toLowerCase().includes(out.name.toLowerCase())) out.name = service.name; }
  out.name = out.name.slice(0, 60);
  return out;
}
