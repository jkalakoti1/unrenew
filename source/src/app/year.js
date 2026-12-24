/** The year from today as strips of paper, one a month, each as long as what the month costs. Subscriptions can be taken out to see the rest. */
import { addMonths, fromDay, toDay } from '../engine/dates.js';
import { chargesBetween, yearCost, yearFrom, cancelFirst } from '../engine/schedule.js';
import { $, html, svg } from './dom.js';
import { cash, count, date, monthLong, monthShort } from './format.js';
import { createRoller } from './roller.js';
import { watch } from './motion.js';

const TALL = 300;                     // the tallest month in pixels, as --tall in page.css

export function createYear({ store, today }) {
  const root = $('[data-ui="strips"]'); const picks = $('[data-ui="without"]'); const label = $('[data-out="year-label"]');
  const total = createRoller($('[data-ui="year-total"]'));
  const out = new Set(); let shown = ''; let data = null; const blocks = [];
  const tip = html('div', { class: 'strip-tip', hidden: true, 'aria-hidden': 'true' });
  root.after(tip);

  function build(items, currency, day) {
    blocks.length = 0;
    // calendar months: the year from today ends in the month it began in, so that month stands at both ends
    const end = yearFrom(day); const months = [];
    for (let from = day; from < end;) { const { y, m } = fromDay(from); const to = Math.min(end, addMonths(toDay(y, m, 1), 1)); months.push({ from, to, charges: [] }); from = to; }
    root.style.setProperty('--months', String(months.length));
    for (const item of items) for (const mo of months) for (const at of chargesBetween(item, mo.from, mo.to)) mo.charges.push({ item, day: at });
    for (const mo of months) mo.charges.sort((a, b) => a.day - b.day || (a.item.id < b.item.id ? -1 : 1));
    const top = Math.max(1, ...months.map((mo) => mo.charges.reduce((n, c) => n + c.item.cents, 0)));
    root.replaceChildren(...months.map((mo, i) => {
      const sum = html('span', { class: 'strip__sum' });
      const paper = html('span', { class: 'strip__paper' }, ...mo.charges.map((c) => {
        const kind = c.item.trial && c.day === c.item.anchor ? ' is-trial' : ['quarter', 'half', 'year'].includes(c.item.cadence) ? ' is-rare' : '';
        const share = c.item.cents / top;
        const el = html('span', { class: `strip__charge${kind}` }, html('span', { textContent: c.item.name }));
        el.style.setProperty('--h', String(share)); el.classList.toggle('has-name', share > 0.075);
        el.classList.remove('has-name'); blocks.push({ el, id: c.item.id }); return el;
      }));
      const strip = html('button', { class: 'strip', type: 'button' }, html('span', { class: 'strip__month', textContent: monthShort(mo.from) }), paper, sum);
      strip.style.setProperty('--i', String(i));
      const open = () => {
        const list = mo.charges.filter((c) => !out.has(c.item.id));
        tip.replaceChildren(html('b', { textContent: `${date(mo.from, day)} to ${date(mo.to - 1, day)}` }), ...(list.length ? list.slice(0, 9).map((c) => html('p', {}, html('span', { textContent: date(c.day, day) }), html('span', { textContent: c.item.name }), html('span', { textContent: cash(c.item.cents, currency) }))) : [html('p', { textContent: 'Nothing charges.' })]), ...(list.length > 9 ? [html('p', { textContent: `and ${count(list.length - 9, 'more charge')}` })] : []));
        tip.hidden = false;
        const box = root.parentElement.getBoundingClientRect(); const s = strip.getBoundingClientRect(); const w = tip.offsetWidth;
        tip.style.left = `${Math.min(box.width - w, Math.max(0, s.left - box.left + s.width / 2 - w / 2))}px`;
        tip.style.top = `${s.top - box.top + 34}px`;
      };
      const close = () => { tip.hidden = true; };
      strip.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && open()); strip.addEventListener('pointerleave', close); strip.addEventListener('focus', open); strip.addEventListener('blur', close); strip.addEventListener('click', open);
      strip.addEventListener('keydown', (e) => e.key === 'Escape' && close());
      mo.sum = sum; mo.strip = strip; return strip;
    }));
    names(); scale(top, currency);
    data = { months, items, currency, day };
    const order = cancelFirst(items, day);
    picks.replaceChildren(...order.slice(0, 14).map((item) => {
      const b = html('button', { class: 'take', type: 'button', 'aria-pressed': 'false' }, html('span', { textContent: item.name }), html('span', { class: 'take__sum', textContent: `${cash(yearCost(item, day), currency, { short: true })}` }));
      b.onclick = () => { if (out.has(item.id)) out.delete(item.id); else out.add(item.id); b.setAttribute('aria-pressed', String(out.has(item.id))); tally(); };
      return b;
    }));
  }
  /** A name is written on its strip only where the whole of it fits. */
  function names() {
    for (const { el } of blocks) el.classList.add('has-name');
    const fits = blocks.map(({ el }) => { const s = el.firstChild; return s.scrollWidth <= s.clientWidth && s.offsetHeight <= parseFloat(getComputedStyle(el).getPropertyValue('--h')) * TALL - 3; });
    blocks.forEach(({ el }, i) => el.classList.toggle('has-name', fits[i]));
  }
  /** The scale behind the strips: a line for every round sum. */
  function scale(top, currency) {
    const unit = 10 ** Math.floor(Math.log10(top)); const step = [0.2, 0.5, 1, 2, 5].map((k) => k * unit).find((k) => top / k <= 4.5);
    const s = svg('svg', { class: 'strips__scale', 'aria-hidden': 'true' });
    for (let v = step; v < top * 1.08; v += step) { const y = 40 + (v / top) * TALL; svg('line', { x1: 0, x2: '100%', y1: y, y2: y }, s); const t = svg('text', { x: 10, y: y - 5 }, s); t.textContent = cash(Math.round(v), currency, { short: true }); }
    root.prepend(s);
  }
  function tally() {
    const { months, items, currency, day } = data;
    for (const b of blocks) b.el.classList.toggle('is-out', out.has(b.id));
    for (const mo of months) {
      const list = mo.charges.filter((c) => !out.has(c.item.id)); const n = list.reduce((s, c) => s + c.item.cents, 0);
      mo.sum.textContent = cash(n, currency, { short: true });
      mo.strip.setAttribute('aria-label', `${monthLong(mo.from)}: ${cash(n, currency)} in ${count(list.length, 'charge')}`);
    }
    const all = items.reduce((n, i) => n + yearCost(i, day), 0); const less = items.filter((i) => out.has(i.id)).reduce((n, i) => n + yearCost(i, day), 0);
    label.textContent = less ? `You keep ${cash(less, currency)} and still pay` : 'Still to pay';
    total(cash(all - less, currency));
  }
  addEventListener('resize', () => data && names());
  document.fonts?.ready.then(() => data && names());
  watch(root, { near: () => root.classList.add('is-in'), margin: '0px', share: 0.3 });
  return (items, currency) => {
    const day = today();
    const as = JSON.stringify([items.map((i) => ({ ...i, uses: null, was: null })), currency, day, items.map((i) => i.uses)]);
    if (as === shown) return;
    shown = as;
    for (const id of [...out]) if (!items.some((i) => i.id === id)) out.delete(id);
    build(items, currency, day);
    for (const [i, item] of cancelFirst(items, day).slice(0, 14).entries()) picks.children[i].setAttribute('aria-pressed', String(out.has(item.id)));
    tally();
  };
}
