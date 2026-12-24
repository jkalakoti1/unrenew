/** The list: what an entry holds, how it is kept, how it is read back. */
import { parseIso, iso, today as now } from '../engine/dates.js';
import { CURRENCIES } from '../engine/money.js';
import { CADENCES } from '../engine/schedule.js';
import { serviceById, serviceIn } from '../data/services.js';
import { LOCALE } from './format.js';

export const KEY = 'unrenew.list';
let serial = 0;
export const newId = () => `${Date.now().toString(36)}${(serial++).toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
export const today = () => now();

const REGION = { US: 'USD', GB: 'GBP', CA: 'CAD', AU: 'AUD', NZ: 'NZD', IN: 'INR', JP: 'JPY', CH: 'CHF', SE: 'SEK', NO: 'NOK', DK: 'DKK', PL: 'PLN', BR: 'BRL', MX: 'MXN', ZA: 'ZAR', SG: 'SGD', IE: 'EUR', DE: 'EUR', FR: 'EUR', ES: 'EUR', IT: 'EUR', NL: 'EUR', BE: 'EUR', AT: 'EUR', PT: 'EUR', FI: 'EUR', GR: 'EUR' };
export function homeCurrency() {
  const tag = (navigator.language ?? LOCALE).split('-').at(-1).toUpperCase();
  return REGION[tag] ?? 'USD';
}
/** Any value to a sound entry, or null: storage and saved copies are never trusted. */
export function sound(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const name = String(raw.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
  const anchor = typeof raw.anchor === 'string' ? parseIso(raw.anchor) : null;
  if (!name || anchor == null || !Number.isSafeInteger(raw.cents) || raw.cents <= 0 || raw.cents > 1e11 || !Object.hasOwn(CADENCES, raw.cadence)) return null;
  const whole = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : null);
  return {
    id: /^[\w-]{1,40}$/.test(raw.id) ? raw.id : newId(), name, service: serviceById(raw.service)?.id ?? null, cents: raw.cents, cadence: raw.cadence, anchor,
    dom: whole(raw.dom, 1, 31), trial: raw.trial === true, uses: whole(raw.uses, 0, 31), cancelledOn: raw.cancelledOn ? parseIso(raw.cancelledOn) : null,
    was: raw.was && Number.isSafeInteger(raw.was.cents) && parseIso(raw.was.since) != null ? { cents: raw.was.cents, since: parseIso(raw.was.since) } : null,
  };
}
const pack = (item) => ({ ...item, anchor: iso(item.anchor), cancelledOn: item.cancelledOn == null ? null : iso(item.cancelledOn), was: item.was && { cents: item.was.cents, since: iso(item.was.since) } });
export const packed = ({ items, currency }) => JSON.stringify({ app: 'unrenew', version: 1, currency, items: items.map(pack) });
export function unpacked(text) {
  let data;
  try { data = JSON.parse(text); } catch { return null; }
  if (data?.app !== 'unrenew' || !Array.isArray(data.items)) return null;
  const seen = new Set();
  const items = data.items.slice(0, 500).map(sound).filter((i) => i && !seen.has(i.id) && seen.add(i.id));
  return { items, currency: CURRENCIES.includes(data.currency) ? data.currency : 'USD' };
}
export function load() {
  try { return unpacked(localStorage.getItem(KEY) ?? ''); } catch { return null; }
}
/** Returns false when the browser keeps nothing (private window, full storage). */
export function keep(state) {
  try { localStorage.setItem(KEY, packed(state)); return true; } catch { return false; }
}
export const entry = (fields) => ({ id: newId(), service: serviceIn(fields.name)?.id ?? null, dom: null, trial: false, uses: null, cancelledOn: null, was: null, ...fields });
export const live = (items) => items.filter((i) => i.cancelledOn == null);
