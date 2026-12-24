/** One subscription, its last safe day, its cancel page and the message that asks for proof. */
import { letter } from '../engine/letter.js';
import { cancelFirst, cancelPlan, isTrial, yearCost } from '../engine/schedule.js';
import { cancelLink } from '../data/services.js';
import { $, html } from './dom.js';
import { cash, count, longDate, weekday } from './format.js';
import { reduced } from './motion.js';

export function createCancel({ store, today, change, say }) {
  const picks = $('[data-ui="picks"]'); const menu = $('#pick'); const root = $('[data-ui="letter"]');
  let chosen = null; let items = []; let currency = 'USD'; let example = true; let sender = ''; let account = ''; let shown = '';

  function choose(id, focus) {
    chosen = id; const day = today(); if (menu.value !== id) menu.value = id;
    for (const b of picks.children) { const on = b.dataset.id === id; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; if (on && focus) b.focus(); if (on) { const { offsetTop: y, offsetHeight: h } = b; if (y < picks.scrollTop) picks.scrollTop = y; else if (y + h > picks.scrollTop + picks.clientHeight) picks.scrollTop = y + h - picks.clientHeight; } }
    const item = items.find((i) => i.id === id);
    if (!item) { root.replaceChildren(html('p', { class: 'letter__none', textContent: 'Everything on your list is cancelled.' })); return; }
    const plan = cancelPlan(item, day); const trial = isTrial(item, day); const link = cancelLink(item);
    const body = () => letter({ name: item.name, date: longDate(day), account: account.trim(), sender: sender.trim(), price: cash(item.cents, currency), trial, charge: longDate(plan.next) });
    const paper = html('pre', { class: 'letter__text', tabIndex: 0, 'aria-label': 'Cancellation message', textContent: body() });
    const inField = (id_, label, value, set, props) => { const input = html('input', { id: id_, type: 'text', value, maxLength: 80, ...props }); input.oninput = () => { set(input.value); paper.textContent = body(); }; return html('div', { class: 'field' }, html('label', { for: id_, textContent: label }), input); };
    const copy = html('button', { class: 'btn btn--secondary', type: 'button', textContent: 'Copy the message' });
    copy.onclick = async () => {
      let ok = false;
      try { await navigator.clipboard.writeText(body()); ok = true; } catch {
        const area = html('textarea', { value: body(), class: 'sr-only' }); document.body.append(area); area.select(); try { ok = document.execCommand('copy'); } catch { ok = false; } area.remove(); copy.focus();
      }
      say(ok ? 'The message is copied.' : 'The browser did not allow copying. Select the text and copy it by hand.', ok ? '' : 'problem');
    };
    const done = html('button', { class: 'btn btn--secondary', type: 'button', textContent: 'Mark as cancelled' });
    done.onclick = async () => {
      if (example) { say('These are examples. Add a subscription of your own first.'); return; }
      done.disabled = true;
      if (!reduced()) { const sheet = $('.letter__sheet', root); sheet.classList.add('is-cut'); await new Promise((r) => setTimeout(r, 620)); }
      const mark = (on) => change({ items: store.get().items.map((i) => (i.id === item.id ? { ...i, cancelledOn: on } : i)) });
      mark(day);
      say(`${item.name} is cancelled on your list. That keeps ${cash(yearCost(item, day), currency)} a year.`, 'undo', () => mark(null));
    };
    root.replaceChildren(
      html('div', { class: 'letter__side' },
        html('p', { class: 'letter__by' }, html('span', { textContent: plan.late ? 'Last safe day has passed' : 'Last safe day' }), html('b', { textContent: plan.late ? 'Cancel today' : weekday(plan.by) }), html('span', { textContent: plan.late ? `It charges ${cash(item.cents, currency)} on ${weekday(plan.next)}.` : plan.left === 0 ? `That is today. It charges ${cash(item.cents, currency)} on ${weekday(plan.next)}.` : `${count(plan.left, 'day')} left. It charges ${cash(item.cents, currency)} on ${weekday(plan.next)}.` })),
        html('a', { class: 'btn btn--primary', href: link.url, target: '_blank', rel: 'noreferrer', textContent: link.own ? `Open ${item.name}’s own page` : 'Search how to cancel it' }),
        html('p', { class: 'letter__hint t-small', textContent: link.own ? 'Opens in a new tab. You may have to sign in.' : `Opens a web search for “how to cancel ${item.name} subscription”.` }), done),
      html('div', { class: 'letter__sheet' }, html('div', { class: 'letter__fields' }, inField('l-account', 'Account email or number', account, (v) => { account = v; }, { autocomplete: 'off' }), inField('l-name', 'Your name', sender, (v) => { sender = v; }, { autocomplete: 'name' })), paper, copy),
    );
  }
  menu.addEventListener('change', () => choose(menu.value));
  picks.addEventListener('keydown', (e) => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!step) return;
    e.preventDefault(); const all = [...picks.children]; const at = all.findIndex((b) => b.dataset.id === chosen);
    choose(all[(at + step + all.length) % all.length].dataset.id, true);
  });
  return {
    render(list, money, isExample) {
      const day = today(); const as = JSON.stringify([list, money, isExample, day]); if (as === shown) return; shown = as;
      items = cancelFirst(list, day); currency = money; example = isExample;
      menu.replaceChildren(...items.map((i) => html('option', { value: i.id, textContent: `${i.name}, ${cash(yearCost(i, day), money, { short: true })} a year` })));
      picks.replaceChildren(...items.map((i) => { const plan = cancelPlan(i, day); const b = html('button', { class: `pick${isTrial(i, day) ? ' is-trial' : ''}`, type: 'button', role: 'radio', 'data-id': i.id }, html('span', { class: 'pick__name', textContent: i.name }), html('span', { class: 'pick__why', textContent: i.uses === 0 ? 'Never used' : plan.late ? 'Charges in a moment' : `By ${weekday(plan.by)}` }), html('span', { class: 'pick__sum', textContent: `${cash(yearCost(i, day), money, { short: true })} a year` })); b.onclick = () => choose(i.id); return b; }));
      choose(items.some((i) => i.id === chosen) ? chosen : items[0]?.id ?? null);
    },
    open(id) { choose(id); $('#cancel').scrollIntoView(); $(`[data-id="${id}"]`, picks)?.focus({ preventScroll: true }); },
  };
}
