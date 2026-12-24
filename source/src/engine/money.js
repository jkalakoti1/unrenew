/** Money as whole minor units (cents), never fractions. */
const SIGNS = [['US$', 'USD'], ['R$', 'BRL'], ['MX$', 'MXN'], ['CA$', 'CAD'], ['C$', 'CAD'], ['A$', 'AUD'], ['AU$', 'AUD'], ['NZ$', 'NZD'], ['S$', 'SGD'], ['$', 'USD'], ['€', 'EUR'], ['£', 'GBP'], ['₹', 'INR'], ['¥', 'JPY'], ['zł', 'PLN']];
export const CURRENCIES = ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'NZD', 'INR', 'JPY', 'CHF', 'SEK', 'NOK', 'DKK', 'PLN', 'BRL', 'MXN', 'ZAR', 'SGD'];
const digits = new Map();
export function minorDigits(currency) {
  if (!digits.has(currency)) digits.set(currency, new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits);
  return digits.get(currency);
}
/** Countries that write their own money with a plain $. */
const DOLLARS = ['USD', 'CAD', 'AUD', 'NZD', 'SGD', 'MXN'];
/** The currency a text names. A plain $ means the visitor's own dollars when `home` is one of them. */
export function currencyIn(text, home) {
  const t = String(text ?? '');
  const code = CURRENCIES.find((c) => new RegExp(`(^|[^A-Za-z])${c}([^A-Za-z]|$)`).test(t));
  if (code) return code;
  const sign = SIGNS.find(([s]) => t.includes(s));
  return sign?.[0] === '$' && DOLLARS.includes(home) ? home : sign?.[1] ?? null;
}
/**
 * "1,234.56", "1.234,56", "(12.00)", "-$9", "12.00-", "17,99" to signed minor units; null when it is not an amount.
 * `comma` says that the comma is the decimal mark when a figure alone cannot tell ("1,234").
 */
export function parseAmount(text, { currency = 'USD', comma = false } = {}) {
  let t = String(text ?? '').replace(/[\u00a0\u202f\s']/g, '').replace(/\u2212|\u2013/g, '-');
  if (!t) return null;
  let sign = 1;
  if (/^\(.*\)$/.test(t)) { sign = -1; t = t.slice(1, -1); }
  if (/CR$/i.test(t)) t = t.replace(/CR$/i, '');
  else if (/DR$/i.test(t)) { sign = -1; t = t.replace(/DR$/i, ''); }
  t = t.replace(/^([+-]?)(?:[A-Z]{1,3})?[$€£₹¥]?([+-]?)/i, '$1$2').replace(/(?:[A-Z]{3}|[$€£₹¥]|kr|zł)$/i, '');
  if (/-$/.test(t)) { sign = -sign; t = t.slice(0, -1); }
  if (/^-/.test(t)) { sign = -sign; t = t.slice(1); } else if (/^\+/.test(t)) t = t.slice(1);
  if (!/^\d[\d.,]*$|^[.,]\d+$/.test(t)) return null;
  const dot = t.lastIndexOf('.');
  const com = t.lastIndexOf(',');
  let mark = '';
  if (dot >= 0 && com >= 0) mark = dot > com ? '.' : ',';
  else if (dot >= 0 || com >= 0) {
    const c = dot >= 0 ? '.' : ',';
    const parts = t.split(c);
    const last = parts.at(-1).length;
    if (parts.length > 2) mark = '';
    else if (last !== 3) mark = c;
    else mark = (c === ',') === comma ? c : '';
    // "12.345" with a decimal point is not money either way: read it as thousands
    if (mark && last === 3) mark = '';
  }
  const places = minorDigits(currency);
  const [whole, part = ''] = mark ? [t.slice(0, t.lastIndexOf(mark)), t.slice(t.lastIndexOf(mark) + 1)] : [t, ''];
  const w = whole.replace(/[.,]/g, '') || '0';
  if (!/^\d+$/.test(w) || (part && !/^\d+$/.test(part))) return null;
  const units = Number(w) * 10 ** places + Math.round(Number(`0.${part || 0}`) * 10 ** places);
  return Number.isSafeInteger(units) ? (units === 0 ? 0 : sign * units) : null;
}
const formats = new Map();
export function money(units, currency = 'USD', { short = false, locale } = {}) {
  const places = minorDigits(currency);
  const whole = short && units % 10 ** places === 0;
  const key = `${currency}${whole}${locale}`;
  if (!formats.has(key)) formats.set(key, new Intl.NumberFormat(locale, { style: 'currency', currency, ...(whole ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {}) }));
  return formats.get(key).format(units / 10 ** places);
}
