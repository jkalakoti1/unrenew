/** Seven days ending in a charge; the marker steps back from the charge to the last safe day. */
import { fromDay } from '../engine/dates.js';
import { cancelPlan, isTrial } from '../engine/schedule.js';
import { html, svg } from './dom.js';
import { cash, monthShort, weekday } from './format.js';
import { reduced, watch } from './motion.js';

const mark = () => { const s = svg('svg', { class: 'count__mark', viewBox: '0 0 18 18', 'aria-hidden': 'true' }); svg('path', { d: 'M0 0h18L9 18z' }, s); return s; };

export function createCount(root) {
  let shown = ''; let seen = false;
  const play = () => { root.classList.remove('is-in'); if (!reduced()) void root.offsetWidth; root.classList.add('is-in'); };
  watch(root, { near() { seen = true; play(); }, margin: '0px', share: 0.5 });
  root.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && seen && play());
  return (items, day, currency) => {
    const list = items.map((item) => ({ item, plan: cancelPlan(item, day) })).filter((x) => !x.plan.late).sort((a, b) => (isTrial(b.item, day) - isTrial(a.item, day)) || a.plan.by - b.plan.by);
    root.hidden = !list.length; if (!list.length) return;
    const { item, plan } = list[0]; const as = `${item.name}|${item.cents}|${plan.next}|${currency}`; if (as === shown) return; shown = as;
    root.setAttribute('aria-label', `${item.name} charges ${cash(item.cents, currency)} on ${weekday(plan.next)}. The last safe day is ${weekday(plan.by)}, two days before.`);
    root.replaceChildren(...Array.from({ length: 7 }, (_, i) => {
      const at = plan.next - 5 + i; const kind = at === plan.next ? 'is-charge' : at === plan.by ? 'is-safe' : at > plan.by && at < plan.next ? 'is-close' : '';
      return html('div', { class: `leaf ${kind}` }, html('span', { class: 'leaf__month', textContent: monthShort(at) }), html('b', { textContent: String(fromDay(at).d) }),
        html('span', { class: 'leaf__what' }, ...(at === plan.next ? [html('span', { class: 'leaf__name', textContent: `${item.name} ` }), `charges ${cash(item.cents, currency)}`] : [at === plan.by ? 'Last safe day' : at === plan.next - 1 ? 'Can be too late' : ''])));
    }), mark());
  };
}
