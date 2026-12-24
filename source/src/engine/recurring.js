/** Finds what repeats on a statement. Pure: rows in ({day, text, cents}), suggestions out. */
import { fromDay } from './dates.js';
import { serviceIn } from '../data/services.js';
import { chargeAt } from './schedule.js';

const NOISE = /\b(direct debit|authorized on|withdrawal|pos|purchase|purch|debit|card|visa|mastercard|checkcard|check ?crd|recurring|ach|web|ppd|pmt|sepa|dd|lastschrift|online|payment to|bill ?pay|subscription|subscr|member(ship)?|inc|llc|ltd|corp|gmbh|co|usa?|help|www|https?)\b/gi;
const STATES = /\s(A[LKZR]|C[AOT]|D[EC]|FL|GA|HI|I[DLNA]|K[SY]|LA|M[EDAINSOT]|N[EVHJMYCD]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[TA]|W[AVIY])\s*$/;
/** What never belongs on the list: moving one's own money, cash, interest. */
const NOT_A_BILL = /transfer|xfer|zelle|venmo|cash ?app|\batm\b|cash withdrawal|payment.{0,12}(thank|received)|thank you|(credit (card|crd)|card ?services?).{0,12}(pay|pmt|epay)|\bepay\b|autopay (payment|pmt)|(payment|pmt) autopay|interest charge|payroll|cash ?advance|\bcheck #?\d+/i;
/** What repeats but is no subscription: shown, not ticked. */
const HOUSEHOLD = /rent\b|mortgage|\bloan\b|lending|insur|electric|energy|\bgas\b|utilit|water|sewer|power|tuition|daycare|property|apartments?|\bhoa\b|\btax\b|council/i;

export function merchantOf(text) {
  let t = ` ${text} `.replace(/[*#_/\\|,;:()"]+/g, ' ');
  t = t.replace(/\b(paypal|pp|sq|tst|py|fs|sp|bt|dri|ppro|gpay|google pay)\b(?=\s+\S)/gi, ' ');
  t = t.replace(/\.(com|net|org|io|co|tv|us|app)\b(\/\S*)?/gi, ' ').replace(NOISE, ' ');
  t = t.replace(/\S*\d\S*/g, ' ').replace(/\s+/g, ' ').trim();
  t = ` ${t}`.replace(STATES, '').trim();
  return t.split(' ').slice(0, 3).join(' ');
}
const title = (t) => t.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());

const RHYTHMS = [
  { id: 'week', lo: 6, hi: 8, least: 5 },
  { id: 'twoweeks', lo: 12, hi: 16, least: 4 },
  { id: 'month', lo: 25, hi: 36, least: 3 },
  { id: 'quarter', lo: 85, hi: 97, least: 3 },
  { id: 'half', lo: 175, hi: 190, least: 2 },
  { id: 'year', lo: 355, hi: 375, least: 2 },
];
const LENGTH = { week: 7, twoweeks: 14, fourweeks: 28, month: 30.44, quarter: 91.3, half: 182.6, year: 365.25 };
const median = (list) => { const s = [...list].sort((a, b) => a - b); return s[s.length >> 1]; };

/** The rhythm of a row of days, or null. One gap in four may be a skipped charge (twice as long). */
function rhythmOf(days, known) {
  if (days.length < 2) return null;
  const gaps = days.slice(1).map((d, i) => d - days[i]);
  for (const r of RHYTHMS) {
    const least = known ? Math.min(2, r.least) : r.least;
    if (days.length < least) continue;
    const fits = gaps.filter((g) => g >= r.lo && g <= r.hi).length;
    const skips = gaps.filter((g) => g >= r.lo * 2 && g <= r.hi * 2).length;
    if (fits + skips !== gaps.length || !fits || skips > Math.ceil(gaps.length / 4)) continue;
    if (r.id === 'month' && gaps.length >= 4 && gaps.every((g) => g === 28)) return 'fourweeks';
    if (r.id === 'month') {
      // monthly charges keep to a day of the month, give or take a weekend
      const doms = days.map((d) => fromDay(d).d);
      const spread = Math.min(...doms.map((c) => Math.max(...doms.map((d) => { const x = Math.abs(d - c); return Math.min(x, 31 - x); }))));
      if (spread > 5) continue;
    }
    return r.id;
  }
  return null;
}
/** The day of the month the charges belong to: the most frequent one, or the 31st when they stick to the month's end. */
function domOf(days) {
  const doms = days.map((d) => fromDay(d).d);
  const ends = days.every((d) => fromDay(d + 1).d === 1);
  if (ends) return 31;
  const count = new Map();
  for (const d of doms) count.set(d, (count.get(d) ?? 0) + 1);
  const top = Math.max(...count.values());
  return doms.filter((d) => count.get(d) === top).at(-1);
}
const byDay = (a, b) => a.day - b.day;
const near = (a, b, share) => Math.abs(a - b) <= Math.max(a, b) * share;

/** Splits a merchant's charges into threads: one per price, then joins a price that takes over where another one stops. */
function threadsOf(charges, known) {
  const prices = new Map();
  for (const c of charges) { if (!prices.has(c.cents)) prices.set(c.cents, []); prices.get(c.cents).push(c); }
  // the same price twice on one day is two subscriptions, or a double booking: keep the first
  const groups = [...prices.values()].map((g) => g.filter((c, i) => !i || c.day !== g[i - 1].day)).sort((a, b) => a[0].day - b[0].day);
  const threads = [];
  for (const g of groups) {
    const before = threads.filter((t) => {
      const last = t.at(-1);
      if (last.day >= g[0].day || !near(last.cents, g[0].cents, 0.5)) return false;
      const joined = [...t, ...g].map((c) => c.day);
      return rhythmOf(joined, known) && (t.length > 1 || g.length > 1);
    }).sort((a, b) => Math.abs(a.at(-1).cents - g[0].cents) - Math.abs(b.at(-1).cents - g[0].cents))[0];
    if (before) before.push(...g); else threads.push([...g]);
  }
  return threads;
}

/**
 * @param rows statement rows
 * @param today the visitor's day
 * @returns suggestions: { key, name, service, cents, cadence, anchor, dom, history, kind, sure, ended, was }
 *   kind: 'subscription' | 'household' | 'varies' | 'once'
 */
export function findRepeats(rows, today) {
  const spent = rows.filter((r) => r.cents > 0 && r.day <= today && (serviceIn(r.text) || !NOT_A_BILL.test(r.text))).sort(byDay);
  if (!spent.length) return [];
  const lastDay = rows.reduce((n, r) => (r.day <= today && r.day > n ? r.day : n), 0);
  const groups = new Map();
  for (const r of spent) {
    const service = serviceIn(r.text);
    const merchant = service ? service.name : merchantOf(r.text);
    if (merchant.length < 2) continue;
    // "Planet Fit" and "Planet Fit Club" are one shop: two words decide
    const key = service ? `s:${service.id}` : `m:${merchant.toLowerCase().split(' ').slice(0, 2).join(' ')}`;
    if (!groups.has(key)) groups.set(key, { key, service, name: service ? service.name : title(merchant), charges: [] });
    groups.get(key).charges.push(r);
  }
  const found = [];
  for (const g of groups.values()) {
    const known = Boolean(g.service);
    const make = (list, cadence, kind) => {
      const last = list.at(-1);
      const dom = ['month', 'quarter', 'half', 'year'].includes(cadence) ? domOf(list.map((c) => c.day)) : null;
      const cents = kind === 'varies' ? median(list.slice(-6).map((c) => c.cents)) : last.cents;
      let was = null;
      if (kind !== 'varies') for (let i = list.length - 2; i >= 0 && was == null; i--) if (list[i].cents !== last.cents) was = { cents: list[i].cents, since: list[i + 1].day };
      const item = { anchor: last.day, cadence, dom };
      const due = chargeAt(item, 1);
      return {
        key: `${g.key}:${cents}:${cadence}`, name: g.name, service: g.service?.id ?? null, cents, cadence, anchor: last.day, dom,
        history: list.map(({ day, cents: c }) => ({ day, cents: c })), kind, was,
        ended: kind !== 'once' && due + Math.max(6, LENGTH[cadence] * 0.2) < lastDay,
        sure: list.length >= 3 || known, text: last.text,
      };
    };
    const threads = threadsOf(g.charges, known);
    const used = new Set();
    for (const t of threads) {
      const cadence = rhythmOf(t.map((c) => c.day), known);
      if (!cadence) continue;
      // a few evenly spaced charges at a shop that is mostly visited otherwise are a coincidence, not a plan
      const same = Math.max(...t.map((c) => t.filter((x) => x.cents === c.cents).length));
      if (!known && t.length * 2 <= g.charges.length && same < 4) continue;
      t.forEach((c) => used.add(c));
      found.push(make(t, cadence, !known && HOUSEHOLD.test(t.at(-1).text) ? 'household' : 'subscription'));
    }
    const rest = g.charges.filter((c) => !used.has(c));
    if (!used.size && rest.length >= 4) {
      const cadence = rhythmOf(rest.map((c) => c.day), false);
      if (cadence && cadence !== 'week' && cadence !== 'twoweeks') { found.push(make(rest, cadence, 'varies')); continue; }
    }
    // a service that sells nothing but subscriptions, seen once: new, or paid by the year
    if (known && !used.size && rest.length === 1 && !/^(apple|googleplay|microsoft|playstation|nintendo|youtube|patreon|walmart|uberone)$/.test(g.service.id)) found.push(make(rest, 'month', 'once'));
  }
  const rank = { subscription: 0, once: 1, household: 2, varies: 3 };
  return found.sort((a, b) => a.ended - b.ended || rank[a.kind] - rank[b.kind] || b.cents - a.cents);
}

/** Charges on a statement that came after a subscription was marked cancelled. */
export function chargedAfterCancel(items, rows) {
  const out = [];
  for (const item of items.filter((i) => i.cancelledOn)) {
    const name = item.name.toLowerCase();
    const hits = rows.filter((r) => r.cents > 0 && r.day > item.cancelledOn && near(r.cents, item.cents, 0.35)
      && (item.service ? serviceIn(r.text)?.id === item.service : merchantOf(r.text).toLowerCase().startsWith(name.split(' ').slice(0, 2).join(' '))));
    if (hits.length) out.push({ item, hits });
  }
  return out;
}
