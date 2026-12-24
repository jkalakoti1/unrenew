/** The list itself: the line you type, the rows, the uses, the editing sheet. */
import { iso, parseIso } from '../engine/dates.js';
import { CURRENCIES, minorDigits, parseAmount } from '../engine/money.js';
import { readQuick } from '../engine/quickadd.js';
import { CADENCES, cancelPlan, isTrial, perUse, yearCost } from '../engine/schedule.js';
import { serviceIn } from '../data/services.js';
import { $, $$, html } from './dom.js';
import { cash, count, date, DAY_FIRST, inDays, per, weekday } from './format.js';
import { entry, live } from './model.js';
import { createRoller } from './roller.js';
import { reduced } from './motion.js';

const X = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10"/></svg>';
const PLUS = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M8 3v10"/></svg>';
const icon = (markup) => { const t = document.createElement('template'); t.innerHTML = markup; return t.content.firstChild; };

export function createList({ store, today, change, toCancel, say }) {
  const root = $('[data-ui="subs"]'); const quick = $('[data-ui="quick"]'); const line = $('#quick'); const read = $('[data-ui="quick-read"]'); const problem = $('#quick-error');
  const total = createRoller($('[data-ui="total"]')); const rows = new Map(); let sheet = null;

  // ---------------------------------------------------------------- the line
  const parse = () => readQuick(line.value, today(), store.get().currency, DAY_FIRST);
  function reflect() {
    problem.hidden = true; line.removeAttribute('aria-invalid');
    const q = parse(); const { currency } = store.get(); const chips = [];
    if (line.value.trim()) {
      if (q.name) chips.push(q.name);
      if (q.cents) chips.push(cash(q.cents, q.currency ?? currency));
      if (q.cents || q.cadence) chips.push(CADENCES[q.cadence ?? 'month'].every);
      if (q.day != null) chips.push(`${q.trial ? 'trial ends' : 'next charge'} ${weekday(q.day)}`);
    }
    if (!chips.length) { read.replaceChildren(html('span', { class: 'quick__hint', textContent: 'Like: Photo editor trial ends Jan 3, then $24.99 a month' })); return; }
    const old = new Set($$('span', read).map((c) => c.textContent));
    read.replaceChildren(...chips.map((c) => html('span', { class: `chip${old.has(c) ? '' : ' is-new'}`, textContent: c })));
  }
  line.addEventListener('input', reflect); reflect();
  quick.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = parse();
    const missing = !q.name && !q.cents ? 'Type a name and a price, like: Gym $39 a month.' : !q.name ? 'Add the name, like: Gym $39 a month.' : !q.cents ? `Add what ${q.name} costs, like: ${q.name} $12 a month.` : null;
    if (missing) { problem.textContent = missing; problem.hidden = false; line.setAttribute('aria-invalid', 'true'); line.focus(); return; }
    const { currency, items, example } = store.get();
    if (q.currency && q.currency !== currency) {
      if (items.length && !example) { problem.textContent = `Your list is in ${currency}. Write the price in ${currency}, or change the currency of the list below.`; problem.hidden = false; line.setAttribute('aria-invalid', 'true'); line.focus(); return; }
      store.set({ currency: q.currency }); store.flush();
    }
    if (q.day == null) { edit(entry({ name: q.name, service: q.service, cents: q.cents, cadence: q.cadence ?? 'month', anchor: today(), trial: q.trial }), true); return; }
    save(entry({ name: q.name, service: q.service, cents: q.cents, cadence: q.cadence ?? 'month', anchor: q.day, trial: q.trial }));
  });
  function save(item) {
    const { items, example } = store.get();
    line.value = ''; reflect();
    change({ items: [...(example ? [] : items), item], example: false });
    say(`${item.name} is on your list.`);
  }

  // ---------------------------------------------------------------- a row
  function build(item) {
    const el = {
      row: html('li', { class: 'sub' }), name: html('h3', { class: 'sub__name' }), why: html('p', { class: 'sub__note' }), price: html('p', { class: 'sub__price' }), next: html('p', { class: 'sub__next' }),
      by: html('p', { class: 'sub__by' }), left: html('span', { class: 'sub__left' }), bar: html('span', { class: 'sub__bar', 'aria-hidden': 'true' }, html('i')), year: html('p', { class: 'sub__year' }), uses: html('output', {}),
    };
    const less = html('button', { type: 'button' }, icon(X)); const more = html('button', { type: 'button' }, icon(PLUS));
    const step = (by) => () => change({ items: store.get().items.map((i) => (i.id === item.id ? { ...i, uses: Math.min(31, Math.max(0, (i.uses ?? (by > 0 ? 0 : 1)) + by)) } : i)) });
    less.onclick = step(-1); more.onclick = step(1);
    const change_ = html('button', { class: 'link linkish', type: 'button', textContent: 'Edit' }); change_.onclick = () => edit(store.get().items.find((i) => i.id === item.id));
    const stop = html('button', { class: 'btn btn--secondary btn--sm', type: 'button', textContent: 'Cancel it' }); stop.onclick = () => toCancel(item.id);
    el.less = less; el.more = more; el.edit = change_; el.stop = stop;
    el.row.append(html('div', { class: 'sub__who' }, el.name, el.why), el.price, html('div', { class: 'sub__when' }, el.by, el.bar, el.next), html('div', { class: 'sub__uses' }, html('div', { class: 'uses' }, less, el.uses, more), el.year), html('div', { class: 'sub__do' }, stop, change_));
    return el;
  }
  const put = (el, value) => { if (el.textContent !== value) el.textContent = value; };
  function fill(el, item, day, currency) {
    const plan = cancelPlan(item, day); const trial = isTrial(item, day);
    el.row.classList.toggle('is-trial', trial); el.row.classList.toggle('is-late', plan.late); el.row.classList.toggle('is-soon', !plan.late && plan.left <= 7);
    put(el.name, item.name);
    put(el.why, trial ? 'Free trial' : item.was ? `${item.cents > item.was.cents ? 'Up' : 'Down'} from ${cash(item.was.cents, currency)} on ${date(item.was.since, day)}` : '');
    el.price.replaceChildren(html('b', { textContent: cash(item.cents, currency) }), ` ${per(item)}`);
    put(el.by, plan.late ? 'Cancel today' : `Cancel by ${weekday(plan.by)}`);
    put(el.next, plan.late ? `Charges ${inDays(plan.next - day)}, so it may be too late` : `Charges ${date(plan.next, day)}`);
    el.bar.style.setProperty('--left', String(Math.min(1, Math.max(0, plan.left) / 30)));
    el.uses.textContent = item.uses == null ? 'Uses a month?' : item.uses >= 31 ? 'Every day' : `${count(item.uses, 'use')} a month`;
    const each = perUse(item, day);
    put(el.year, each === Infinity ? `${cash(yearCost(item, day), currency)} a year, never used` : each != null ? `${cash(each, currency)} each time` : `${cash(yearCost(item, day), currency)} a year`);
    for (const [b, w] of [[el.less, 'Fewer uses'], [el.more, 'More uses'], [el.edit, 'Edit'], [el.stop, 'Cancel']]) b.setAttribute('aria-label', `${w}${w === 'Cancel' || w === 'Edit' ? ' ' : ' of '}${item.name}`);
  }
  /** The currency of the whole list. The figures stay as they are; nothing is converted. */
  function money() {
    const { currency } = store.get();
    const pick = html('select', { id: 'currency' }, ...CURRENCIES.map((c) => html('option', { value: c, textContent: c, selected: c === currency })));
    pick.onchange = () => {
      const shift = 10 ** (minorDigits(pick.value) - minorDigits(currency)); const turn = (n) => Math.max(1, Math.round(n * shift));
      change({ currency: pick.value, items: store.get().items.map((i) => ({ ...i, cents: turn(i.cents), was: i.was && { ...i.was, cents: turn(i.was.cents) } })) }); $('#currency')?.focus({ preventScroll: true });
    };
    return html('label', { class: 'money' }, 'Currency', pick);
  }
  function render(state) {
    const day = today(); const { items, currency, example } = state;
    const here = live(items).sort((a, b) => cancelPlan(a, day).next - cancelPlan(b, day).next || (a.name < b.name ? -1 : 1)); const done = items.filter((i) => i.cancelledOn != null);
    total(cash(here.reduce((n, i) => n + yearCost(i, day), 0), currency));
    $('#list').classList.toggle('has-subs', items.length > 0);
    if (!items.length) { rows.clear(); root.replaceChildren(); return; }
    let ul = $('.subs__list', root);
    if (!ul) { ul = html('ul', { class: 'subs__list' }); root.replaceChildren(html('div', { class: 'subs__top' }), ul, html('div', { class: 'subs__foot' })); rows.clear(); }
    $('.subs__top', root).replaceChildren(...(example ? [html('p', { textContent: 'This is the example statement’s list.' }), html('button', { class: 'link linkish', type: 'button', textContent: 'Clear the example', onclick: () => { change({ items: [], example: false }); line.focus(); } })] : []), money());
    const before = new Map([...rows].map(([id, el]) => [id, el.row.getBoundingClientRect().top]));
    for (const [id, el] of rows) if (!here.some((i) => i.id === id)) { rows.delete(id); el.row.remove(); }
    here.forEach((item, n) => {
      let el = rows.get(item.id); const fresh = !el;
      if (fresh) { el = build(item); rows.set(item.id, el); }
      fill(el, item, day, currency);
      if (ul.children[n] !== el.row) ul.insertBefore(el.row, ul.children[n] ?? null);
      if (fresh && !reduced()) el.row.animate([{ clipPath: 'inset(0 0 100% 0)', transform: 'translateY(-14px)' }, { clipPath: 'inset(0 0 0% 0)', transform: 'none' }], { duration: 420, delay: Math.min(n, 10) * 45, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' });
      else if (!reduced() && before.has(item.id)) { const move = before.get(item.id) - el.row.getBoundingClientRect().top; if (Math.abs(move) > 1 && Math.abs(move) < 2000) el.row.animate([{ transform: `translateY(${move}px)` }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.22,1,.36,1)' }); }
    });
    const saved = done.reduce((n, i) => n + yearCost({ ...i, cancelledOn: null }, day), 0);
    $('.subs__foot', root).replaceChildren(...(done.length ? [html('div', { class: 'done' }, html('h3', { textContent: `${count(done.length, 'subscription')} cancelled, ${cash(saved, currency)} a year kept` }),
      html('ul', {}, ...done.map((i) => html('li', {}, html('s', { textContent: i.name }), html('span', { class: 'muted', textContent: `${cash(i.cents, currency)} ${per(i)}, since ${date(i.cancelledOn, day)}` }),
        html('button', { class: 'link linkish', type: 'button', textContent: 'Put back', 'aria-label': `Put ${i.name} back`, onclick: () => change({ items: store.get().items.map((x) => (x.id === i.id ? { ...x, cancelledOn: null } : x)) }) })))))] : []));
  }

  // ---------------------------------------------------------------- the editing sheet
  const dialog = $('[data-ui="edit"]');
  function field(id, label, control, error) { return html('div', { class: 'field' }, html('label', { for: id, textContent: label }), control, html('p', { class: 'field__error', id: `${id}-error`, hidden: true, textContent: error })); }
  function edit(item, fresh = false) {
    if (!item) return;
    const day = today(); const { currency } = store.get();
    const plain = (cash(item.cents, currency).match(/[\d.,]+/) ?? [''])[0];
    const name = html('input', { id: 'e-name', type: 'text', value: item.name, maxLength: 60, autocomplete: 'off' });
    const price = html('input', { id: 'e-price', type: 'text', inputMode: 'decimal', value: plain, autocomplete: 'off' });
    const cadence = html('select', { id: 'e-cadence' }, ...Object.entries(CADENCES).map(([id, c]) => html('option', { value: id, textContent: c.every[0].toUpperCase() + c.every.slice(1) }))); cadence.value = item.cadence;
    const when = html('input', { id: 'e-date', type: 'date', value: fresh ? '' : iso(cancelPlan(item, day).next) });
    const trial = html('input', { id: 'e-trial', type: 'checkbox', checked: fresh ? item.trial : isTrial(item, day) });
    const label = () => { form.querySelector('label[for="e-date"]').textContent = trial.checked ? 'Trial ends on' : 'Next charge'; };
    const form = html('form', { noValidate: true, method: 'dialog' }, html('h2', { id: 'edit-h', textContent: fresh ? `When does ${item.name} charge next?` : `Edit ${item.name}` }),
      field('e-name', 'Name', name, 'Write a name.'), html('div', { class: 'sheet__pair' }, field('e-price', `Price in ${currency}`, price, 'Write the price as a number, like 12.99.'), field('e-cadence', 'How often', cadence, '')),
      html('div', { class: 'sheet__pair' }, field('e-date', 'Next charge', when, 'Choose a date from today on.'), html('label', { class: 'tick', for: 'e-trial' }, trial, html('span', { textContent: 'It is a free trial until then' }))),
      html('div', { class: 'btn-row' }, html('button', { class: 'btn btn--primary', type: 'submit', textContent: fresh ? 'Add to the list' : 'Save the changes' }), html('button', { class: 'btn btn--secondary', type: 'button', textContent: 'Close', onclick: () => dialog.close() }),
        ...(fresh ? [] : [html('button', { class: 'link linkish sheet__delete', type: 'button', textContent: 'Delete', onclick: () => { dialog.close(); const old = store.get().items.find((i) => i.id === item.id); change({ items: store.get().items.filter((i) => i.id !== item.id) }); say(`${item.name} is deleted.`, 'undo', () => change({ items: [...store.get().items.filter((i) => i.id !== item.id), old] })); } })])));
    trial.onchange = label; label();
    form.onsubmit = (e) => {
      e.preventDefault();
      const cents = parseAmount(price.value, { currency, comma: /,\d{2}$/.test(price.value) }); const at = parseIso(when.value);
      const bad = [[name, !name.value.trim()], [price, !(cents > 0) || cents > 1e10], [when, at == null || at < day || at > day + 3660]];
      for (const [el, wrong] of bad) { const err = $(`#${el.id}-error`, form); err.hidden = !wrong; el.setAttribute('aria-invalid', String(wrong)); if (wrong) el.setAttribute('aria-describedby', err.id); else el.removeAttribute('aria-describedby'); }
      const first = bad.find((b) => b[1]); if (first) { first[0].focus(); return; }
      const clean = name.value.replace(/\s+/g, ' ').trim();
      const kept = !fresh && at === cancelPlan(item, day).next && cadence.value === item.cadence;   // an untouched date keeps the 31st a 31st
      const next = { ...item, name: clean, service: clean === item.name ? item.service : serviceIn(clean)?.id ?? null, cents, cadence: cadence.value, trial: trial.checked, was: cents === item.cents ? item.was : fresh ? null : { cents: item.cents, since: day }, ...(kept && trial.checked === isTrial(item, day) ? {} : { anchor: at, dom: kept ? item.dom : null }) };
      dialog.close();
      if (fresh) save(next); else change({ items: store.get().items.map((i) => (i.id === item.id ? next : i)) });
    };
    dialog.replaceChildren(form); sheet = document.activeElement;
    dialog.showModal(); (fresh ? when : name).focus();
  }
  dialog.addEventListener('close', () => { sheet?.isConnected && sheet.focus({ preventScroll: true }); });
  dialog.addEventListener('pointerdown', (e) => { const r = dialog.getBoundingClientRect(); if (e.target === dialog && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) dialog.close(); });
  return { render, focus: () => line.focus({ preventScroll: true }) };
}
