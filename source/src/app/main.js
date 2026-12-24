/** Unrenew: one list, and every part of the page drawn from it. */
import '../kit/motion.js';
import statement from '../kit/word-highlight.js';
import * as lib from '../kit/lib.js';
import { iso } from '../engine/dates.js';
import { cancelPlan, isTrial } from '../engine/schedule.js';
import { $, $$, html, out, set } from './dom.js';
import { cash, count, weekday } from './format.js';
import { createCancel } from './cancel.js';
import { createCount } from './count.js';
import { exampleItems } from './example.js';
import { createImporter } from './importer.js';
import { createList } from './list.js';
import { homeCurrency, KEY, keep, live, load, packed, today, unpacked } from './model.js';
import { createReceipt } from './receipt.js';
import { createRemind, saveFile } from './remind.js';
import { watch } from './motion.js';
import { createStore } from './store.js';
import { createYear } from './year.js';

const kept = load();
const store = createStore({ items: kept?.items ?? [], currency: kept?.currency ?? homeCurrency(), example: false, day: today() });

/** Starts one part; when it fails the others still run. */
const part = (begin) => { try { return begin(); } catch (error) { console.error(error); return null; } };

// ------------------------------------------------------------------ messages
const toast = $('[data-ui="toast"]'); const notice = $('[data-ui="notice"]'); let hush = 0;
function say(message, kind = '', undo) {
  if (kind === 'problem' || !message) { notice.hidden = !message; notice.className = `notice${kind ? ' is-problem' : ''}`; notice.textContent = message; if (message) $('#list').scrollIntoView(); return; }
  clearTimeout(hush);
  const words = html('span', { textContent: message });
  toast.replaceChildren(words, ...(kind === 'undo' ? [html('button', { type: 'button', textContent: 'Undo', onclick: () => { undo(); toast.classList.remove('is-on'); } })] : []));
  toast.classList.add('is-on'); hush = setTimeout(() => { if (toast.contains(document.activeElement)) return; toast.classList.remove('is-on'); }, kind === 'undo' ? 9000 : 4500);
}

// ------------------------------------------------------------------ changes and keeping
let warned = false;
function change(patch) {
  store.set(patch); store.flush();
  const state = store.get();
  if (state.example) return;           // an example is never kept
  notice.hidden = true;
  if (!keep(state) && !warned) { warned = true; say('This browser keeps nothing in this window. Save a copy of the list before you close it.', 'problem'); }
}
addEventListener('storage', (e) => { if (e.key !== KEY) return; const next = load(); store.set({ items: next?.items ?? [], currency: next?.currency ?? store.get().currency, example: false }); });
// a page left open overnight moves on with the calendar
const newDay = () => store.set({ day: today() });
document.addEventListener('visibilitychange', newDay); setInterval(newDay, 60000);

// ------------------------------------------------------------------ the parts
const cancel = part(() => createCancel({ store, today, change, say }));
const list = part(() => createList({ store, today, change, say, toCancel: (id) => cancel?.open(id) }));
const year = part(() => createYear({ store, today }));
const remind = part(() => createRemind({ today, say }));
const count_ = part(() => createCount($('[data-ui="count"]')));
const receipt = part(() => createReceipt($('[data-ui="receipt"]'), { onDone: () => $('[data-ui="receipt"]').classList.add('is-printed') }));
const importer = part(() => createImporter({ store, today, say, onAdded({ items, currency, example, fresh, changed }) {
  change({ items, currency, example });
  say(changed ? `${count(fresh, 'subscription')} added, ${count(changed, 'price')} updated.` : `${count(fresh, 'subscription')} added to your list.`);
  $('#list-h').focus({ preventScroll: true });
} }));

store.on(['items', 'currency', 'example', 'day'], (state) => {
  const { currency, day } = state; const own = live(state.items); const example = !state.items.length || state.example;
  const items = state.items.length ? own : exampleItems(day);
  document.documentElement.classList.toggle('has-list', state.items.length > 0 && !state.example);
  for (const n of $$('[data-example]')) n.hidden = state.items.length > 0;
  $('[data-do="example"]').hidden = state.items.length > 0 && !state.example;
  for (const draw of [() => list?.render(state), () => year?.(items, currency), () => cancel?.render(items, currency, example), () => remind?.(items, currency, example), () => receipt?.(items, day, currency), () => count_?.(items, day, currency)]) part(draw);
  const soon = items.map((item) => ({ item, plan: cancelPlan(item, day) })).filter((x) => !x.plan.late).sort((a, b) => (isTrial(b.item, day) - isTrial(a.item, day)) || a.plan.by - b.plan.by)[0];
  $('.due').hidden = !soon;
  if (soon) { out('due-day', weekday(soon.plan.by)); out('due-what', `${soon.item.name} charges ${cash(soon.item.cents, currency)} on ${weekday(soon.plan.next)}`); }
});

// ------------------------------------------------------------------ the slip beside the questions, from the browser's own record
const ledger = () => {
  const away = performance.getEntriesByType('resource').filter((r) => /^https?:/.test(r.name) && new URL(r.name).origin !== location.origin);
  out('calls', String(away.length)); out('read', String(importer?.read() ?? 0)); out('kept', String(store.get().example ? 0 : store.get().items.length));
};
part(() => watch($('[data-ui="ledger"]'), { show: ledger })); store.on(['items', 'example'], ledger);

// ------------------------------------------------------------------ copies of the list
function backup() {
  const state = store.get();
  if (!state.items.length || state.example) { say('Your list is empty, so there is nothing to save yet.'); return; }
  saveFile(`unrenew-list-${iso(today())}.json`, 'application/json', packed(state)); say('A copy of your list is in your downloads.');
}
$('#restore').addEventListener('change', async (e) => {
  const [file] = e.target.files; e.target.value = ''; if (!file) return;
  const data = file.size < 5e6 ? unpacked(await file.text()) : null;
  if (!data) { say('That file is not a saved Unrenew list.', 'problem'); return; }
  const before = store.get();
  change({ ...data, example: false }); $('#list').scrollIntoView();
  say(`${count(data.items.length, 'subscription')} opened from the copy.`, 'undo', () => change({ items: before.items, currency: before.currency, example: before.example }));
});
document.addEventListener('click', (e) => {
  const act = e.target.closest('[data-do]')?.dataset.do;
  if (act === 'backup') backup();
  if (act === 'file' || act === 'restore') $(`#${act}`).click();
  if (act === 'example') { const s = store.get(); if (!s.items.length || s.example) importer?.example(); }
  const open = e.target.closest('[data-open]')?.dataset.open;
  if (open === 'quick') { e.preventDefault(); $('#list').scrollIntoView(); list?.focus(); }
  if (open === 'statement') { e.preventDefault(); $('#list').scrollIntoView(); if (!document.documentElement.classList.contains('is-importing')) { $('[data-ui="slot"]').classList.add('is-called'); setTimeout(() => $('[data-ui="slot"]').classList.remove('is-called'), 1400); $('[data-do="file"]').focus({ preventScroll: true }); } }
});

// ------------------------------------------------------------------ the page around it
part(function menu() {
  const bar = $('.nav'); const toggle = $('.nav__toggle', bar);
  const open = (on) => { bar.classList.toggle('is-open', on); document.body.classList.toggle('nav-locked', on); toggle.setAttribute('aria-expanded', String(on)); toggle.setAttribute('aria-label', on ? 'Close the menu' : 'Menu'); };
  toggle.addEventListener('click', () => open(!bar.classList.contains('is-open')));
  bar.addEventListener('click', (e) => e.target.closest('a') && open(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && bar.classList.contains('is-open')) { open(false); toggle.focus(); } });
  matchMedia('(min-width: 1024px)').addEventListener('change', () => open(false));
});
part(function place() {
  const links = new Map($$('.nav__link').map((link) => [$(link.hash), link]));
  const io = new IntersectionObserver((entries) => { for (const { target, isIntersecting } of entries) set(links.get(target), { 'aria-current': isIntersecting ? 'location' : 'false' }); }, { rootMargin: '-40% 0px -59% 0px' });
  for (const section of links.keys()) io.observe(section);
});
part(() => watch($('.steps'), { near: () => $('.steps').classList.add('is-in'), margin: '0px', share: 0.4 }));
part(() => statement($('[data-moment="word-highlight"]'), {}, lib));
document.documentElement.classList.add('is-running');
