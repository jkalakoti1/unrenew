/** Statement in, suggestions out: the drop zone, the reading animation and the review before anything joins the list. */
import { readStatement, StatementError } from '../engine/csv.js';
import { pairUp } from '../engine/match.js';
import { chargedAfterCancel, findRepeats } from '../engine/recurring.js';
import { CADENCES, nextCharge } from '../engine/schedule.js';
import { $, $$, html } from './dom.js';
import { cash, count, date, longDate, shortDate } from './format.js';
import { entry } from './model.js';
import { exampleStatement } from './example.js';
import { reduced } from './motion.js';

const WHY = {
  empty: 'There are no transactions in this file. Download it again with a longer range of dates.',
  pdf: 'This is a PDF. Download the same statement as CSV, OFX or QFX instead.',
  excel: 'This is an Excel file. Open it and save it as CSV, or download CSV from the bank.',
  columns: 'This file has no date, description and amount to read. Choose the bank’s transaction download in CSV, OFX or QFX.',
  large: 'This file is over 20 MB, far more than a statement. Choose the transaction download from your bank.',
};

/** A file's text: UTF-8, or the older Windows letters some banks still send. */
async function textOf(file) {
  if (file.size > 20e6) throw new StatementError('large');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('windows-1252').decode(bytes); }
}

export function createImporter({ store, today, say, onAdded }) {
  const desk = $('[data-ui="desk"]'); const slot = $('[data-ui="slot"]'); const reading = $('[data-ui="reading"]'); const review = $('[data-ui="review"]'); const input = $('#file');
  let run = 0; let last = null; let files_ = 0;

  const show = (what) => {
    desk.hidden = what !== 'desk'; reading.hidden = what !== 'reading'; review.hidden = what !== 'review';
    document.documentElement.classList.toggle('is-importing', what !== 'desk');
  };
  function complain(message) {
    show('desk');
    slot.classList.add('is-refused'); setTimeout(() => slot.classList.remove('is-refused'), 700);
    say(message, 'problem');
  }
  async function take(files, example = false) {
    const mine = ++run; const list = [...files];
    if (!list.length) return;
    say('');
    try {
      const texts = await Promise.all(list.map((f) => (typeof f === 'string' ? f : textOf(f))));
      if (mine !== run) return;
      await go({ texts, example, order: null }, mine);
    } catch (error) {
      if (mine !== run) return;
      if (!(error instanceof StatementError)) console.error(error);
      complain(WHY[error.code] ?? WHY.columns);
    }
  }
  async function go(job, mine = ++run) {
    const day = today();
    const sheets = job.texts.map((t) => readStatement(t, { latest: day, order: job.order ?? undefined, home: store.get().currency }));
    if (!job.order && !job.example) files_ += job.texts.length;
    const currencies = [...new Set(sheets.map((s) => s.currency).filter(Boolean))];
    // two downloads of one account overlap: the same charge is counted once
    const seen = new Map(); const rows = [];
    sheets.forEach((s, n) => { const here = new Map(); for (const r of s.rows) { const k = `${r.day}|${r.cents}|${r.text}`; const i = (here.get(k) ?? 0) + 1; here.set(k, i); if (i > (seen.get(k) ?? 0) || !n) { rows.push(r); } } for (const [k, i] of here) seen.set(k, Math.max(i, seen.get(k) ?? 0)); });
    rows.sort((a, b) => a.day - b.day);
    const found = findRepeats(rows, day);
    last = { ...job, asked: Boolean(job.order), sheets, rows, found, currency: currencies[0] ?? null, unsure: sheets.some((s) => !s.sureOfDates), order: sheets[0].order, mixed: currencies.length > 1 };
    if (!job.order) await play(rows, found, day, mine);
    if (mine === run) offer(last, day);
  }

  /** The statement runs past a reading line; what repeats is marked and stays, the rest goes by. */
  async function play(rows, found, day, mine) {
    const names = new Set(found.filter((f) => !f.ended).map((f) => f.text));
    const repeats = rows.filter((r) => names.has(r.text));
    const others = rows.filter((r) => r.cents > 0 && !names.has(r.text));
    const strip = [];
    for (let i = 0; i < 26; i++) { const from = i % 3 === 1 && repeats.length ? repeats : others.length ? others : repeats; const r = from[Math.floor((i * 7919) % from.length)]; if (r) strip.push(r); }
    const currency = last.currency ?? store.get().currency;
    const row = (r) => html('li', { class: names.has(r.text) ? 'is-hit' : '' }, html('span', { textContent: shortDate(r.day) }), html('span', { textContent: r.text }), html('span', { textContent: cash(r.cents, currency) }));
    const number = html('b', { textContent: '0' });
    const from = rows[0].day; const to = rows.at(-1).day;
    reading.replaceChildren(
      html('div', { class: 'reading__words' }, html('p', { class: 'reading__count' }, number, ` ${rows.length === 1 ? 'transaction' : 'transactions'} read`), html('p', { class: 'muted', textContent: `${longDate(from)} to ${longDate(to)}` })),
      html('div', { class: 'reading__paper', 'aria-hidden': 'true' }, html('ul', {}, ...strip.map(row)), html('span', { class: 'reading__line' })),
    );
    show('reading');
    { const { top } = $('#list').getBoundingClientRect(); if (top < -40 || top > innerHeight * 0.4) $('#list').scrollIntoView(); }
    if (reduced()) { number.textContent = rows.length.toLocaleString(); return; }
    const TIME = 2300; const start = performance.now();
    await new Promise((resolve) => {
      const tick = (now) => {
        if (mine !== run) return resolve();
        const t = Math.min(1, (now - start) / TIME);
        number.textContent = Math.round(rows.length * (1 - (1 - t) ** 2)).toLocaleString();
        if (t < 1) requestAnimationFrame(tick); else resolve();
        return undefined;
      };
      requestAnimationFrame(tick);
      setTimeout(resolve, TIME + 1500);       // a page in the background gets no frames
    });
    number.textContent = rows.length.toLocaleString();
  }

  function offer(job, day) {
    const { items } = store.get();
    const mine = !job.example && !store.get().example ? items : [];
    const currency = job.currency ?? store.get().currency;
    const now = job.found.filter((f) => !f.ended); const ended = job.found.filter((f) => f.ended);
    const evidence = (f) => {
      const times = f.kind === 'once' ? 'Seen once' : `${count(f.history.length, 'charge')}`;
      const parts = [`${times}, last on ${date(f.anchor, day)}`];
      if (f.was) parts.push(`${cash(f.was.cents, currency)} until ${date(f.was.since, day)}`);
      if (f.kind === 'varies') parts.push('the amount changes');
      return parts.join('; ');
    };
    const pairs = pairUp(mine, now);
    const line = (f, i) => {
      const had = pairs.get(f); const gone = had?.cancelledOn != null;
      const same = had && !gone && had.cents === f.cents;
      const box = html('input', { type: 'checkbox', checked: f.kind === 'subscription' && !same && !gone, value: String(i), disabled: Boolean(same), 'aria-describedby': `ev-${i}` });
      const note = same ? 'On your list already' : had && !gone ? `New price, was ${cash(had.cents, currency)}` : gone ? `Marked as cancelled on ${date(had.cancelledOn, day)}` : evidence(f);
      return html('li', {}, html('label', { class: `found${f.was || had ? ' has-news' : ''}` }, box, html('span', { class: 'found__tick', 'aria-hidden': 'true' }),
        html('span', { class: 'found__name', textContent: f.name }), html('span', { class: 'found__why', id: `ev-${i}`, textContent: note }),
        html('span', { class: 'found__price' }, html('b', { textContent: cash(f.cents, currency) }), ` ${CADENCES[f.cadence].every}`)));
    };
    const index = new Map(now.map((f, i) => [f, i]));
    const group = (title, list) => (list.length ? [html('h3', { textContent: title }), html('ul', { class: 'found-list' }, ...list.map((f) => line(f, index.get(f))))] : []);
    const subs = now.filter((f) => f.kind === 'subscription'); const once = now.filter((f) => f.kind === 'once'); const bills = now.filter((f) => f.kind === 'household' || f.kind === 'varies');
    const again = chargedAfterCancel(mine, job.rows);
    const add = html('button', { class: 'btn btn--primary', type: 'button' });
    const back = html('button', { class: 'btn btn--secondary', type: 'button', textContent: 'Go back' });
    const words = now.length
      ? `${count(subs.length, 'subscription')} in ${count(job.rows.length, 'transaction')}`
      : 'Nothing on this statement repeats';
    const swap = job.unsure || job.asked ? html('p', { class: 'review__dates' }, `Dates were read with the ${job.order === 'dmy' ? 'day' : 'month'} first. `, html('button', { class: 'link linkish', type: 'button', textContent: `Read them with the ${job.order === 'dmy' ? 'month' : 'day'} first`, onclick: () => swapDates() })) : null;
    review.replaceChildren(
      html('div', { class: 'review__head' }, html('h3', { class: 'review__title', textContent: words, tabIndex: -1 }),
        html('p', { textContent: now.length ? 'Untick what does not belong. Nothing joins your list until you add it.' : 'Try a file with more months in it, or type your subscriptions in by hand.' })),
      ...again.map(({ item, hits }) => html('p', { class: 'review__alarm', textContent: `${item.name} charged ${cash(hits[0].cents, currency)} on ${longDate(hits[0].day)}, after you marked it as cancelled.` })),
      ...(job.mixed ? [html('p', { class: 'review__dates', textContent: 'These files are in different currencies. Read them one at a time for a correct total.' })] : []),
      ...(mine.length && job.currency && job.currency !== store.get().currency ? [html('p', { class: 'review__dates', textContent: `This file is in ${job.currency} and your list is in ${store.get().currency}. Amounts are added as they are, without conversion.` })] : []),
      ...(swap ? [swap] : []),
      html('div', { class: 'review__lists' }, ...group('Subscriptions', subs), ...group('Known services, charged once', once), ...group('Household bills', bills)),
      ...(ended.length ? [html('p', { class: 'review__ended muted', textContent: `Stopped charging already: ${ended.map((f) => f.name).filter((n, i, a) => a.indexOf(n) === i).slice(0, 8).join(', ')}.` })] : []),
      html('div', { class: 'btn-row review__do' }, ...(now.length ? [add] : []), back),
    );
    const chosen = () => $$('input:checked', review).map((i) => now[Number(i.value)]);
    const label = () => { const n = chosen().length; add.textContent = n ? `Add ${count(n, 'subscription')}` : 'Tick at least one'; add.setAttribute('aria-disabled', String(!n)); };
    review.onchange = label; label();
    back.onclick = () => { run++; show('desk'); input.value = ''; $('#quick').focus({ preventScroll: true }); };
    add.onclick = () => {
      const picks = chosen(); if (!picks.length) return;
      const next = [...mine]; let fresh = 0; let changed = 0;
      for (const f of picks) {
        const known = pairs.get(f); const had = known?.cancelledOn == null ? known : null;
        const fields = { name: f.name, service: f.service, cents: f.cents, cadence: f.cadence, dom: f.dom, was: f.was };
        // the anchor is the coming charge, counted from the last one on the statement
        const anchor = nextCharge({ ...f, trial: false }, Math.max(day, f.anchor + 1));
        if (had) { next[next.indexOf(had)] = { ...had, cents: f.cents, was: { cents: had.cents, since: f.was?.since ?? f.anchor }, anchor, dom: f.dom, trial: false }; changed++; } else { next.push(entry({ ...fields, anchor })); fresh++; }
      }
      show('desk'); input.value = '';
      onAdded({ items: next, currency: mine.length ? store.get().currency : currency, example: job.example, fresh, changed });
    };
    show('review');
    review.classList.remove('is-in'); void review.offsetWidth; review.classList.add('is-in');
    $('.review__title', review).focus({ preventScroll: true });
    const top = $('#list').getBoundingClientRect().top; if (top < -40 || top > innerHeight * 0.5) $('#list').scrollIntoView();
  }
  const swapDates = () => { const job = { texts: last.texts, example: last.example, order: last.order === 'dmy' ? 'mdy' : 'dmy' }; try { go(job).catch((e) => complain(WHY[e.code] ?? WHY.columns)); } catch (e) { complain(WHY[e.code] ?? WHY.columns); } };

  input.addEventListener('change', () => { const files = [...input.files]; input.value = ''; take(files); });
  // a statement may be dropped anywhere on the page
  let depth = 0; const hasFile = (e) => [...(e.dataTransfer?.types ?? [])].includes('Files');
  addEventListener('dragenter', (e) => { if (hasFile(e)) { depth++; document.documentElement.classList.add('is-dragging'); } });
  addEventListener('dragleave', (e) => { if (hasFile(e) && --depth <= 0) { depth = 0; document.documentElement.classList.remove('is-dragging'); } });
  addEventListener('dragover', (e) => { if (hasFile(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
  addEventListener('drop', (e) => { if (!hasFile(e)) return; e.preventDefault(); depth = 0; document.documentElement.classList.remove('is-dragging'); $('#list').scrollIntoView(); take(e.dataTransfer.files); });
  return { read: () => files_, example: () => take([exampleStatement(today())], true), take };
}
