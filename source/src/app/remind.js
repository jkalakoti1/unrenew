/** The reminders as a calendar page, and as a file for the visitor's own calendar. */
import { addMonths, fromDay, iso, toDay, daysIn } from '../engine/dates.js';
import { calendar, reminders } from '../engine/ics.js';
import { cancelLink } from '../data/services.js';
import { $, html } from './dom.js';
import { cash, count, date, longDate, monthLong, weekday } from './format.js';
import { reduced } from './motion.js';

export function saveFile(name, type, text) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = html('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export function createRemind({ today, say }) {
  const root = $('[data-ui="remind"]'); let all = false; let month = null; let picked = null; let items = []; let currency = 'USD'; let example = true; let shown = '';
  const pad = html('div', { class: 'pad' }); const side = html('div', { class: 'remind__side' }); root.append(side, pad);
  const words = {
    title: (r) => `Cancel ${r.item.name} today or keep it`,
    body: (r) => `${r.item.name} charges ${cash(r.item.cents, currency)} on ${longDate(r.charge)}. ${r.late ? 'The last safe day has passed, so cancel at once.' : 'Today is the last safe day to cancel.'}\n${cancelLink(r.item).url}`,
  };
  function draw(turn = 0) {
    const day = today(); const list = reminders(items, day, { all });
    const firstMonth = toDay(fromDay(day).y, fromDay(day).m, 1); month ??= list[0] ? toDay(fromDay(list[0].on).y, fromDay(list[0].on).m, 1) : firstMonth;
    if (month < firstMonth) month = firstMonth;
    const lastMonth = addMonths(firstMonth, 12); const { y, m } = fromDay(month); const lead = (fromDay(month).w + 6) % 7;
    const on = new Map(); for (const r of list) { if (!on.has(r.on)) on.set(r.on, []); on.get(r.on).push(r); }
    const nav = (by, label, off) => { const b = html('button', { type: 'button', 'aria-label': label, disabled: off, textContent: by < 0 ? '‹' : '›' }); b.onclick = () => { month = addMonths(month, by); picked = null; draw(by); pad.querySelector(`.pad__nav button:${by < 0 ? 'first' : 'last'}-of-type`)?.focus(); }; return b; };
    const grid = html('div', { class: 'pad__grid' }, ...['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d) => html('span', { class: 'pad__week', 'aria-hidden': 'true', textContent: d })), ...Array.from({ length: lead }, () => html('span', { class: 'pad__void' })));
    for (let d = 1; d <= daysIn(y, m); d++) {
      const at = toDay(y, m, d); const here = on.get(at);
      if (!here) { grid.append(html('span', { class: `pad__day${at < day ? ' is-past' : ''}${at === day ? ' is-today' : ''}`, textContent: String(d) })); continue; }
      const b = html('button', { class: `pad__day has-alert${here.some((r) => r.trial) ? ' is-trial' : ''}`, type: 'button', textContent: String(d), 'aria-pressed': String(picked === at), 'aria-label': `${weekday(at)}: cancel ${here.map((r) => r.item.name).join(', ')} or keep` });
      b.onclick = () => { picked = at; draw(); pad.querySelector('[aria-pressed="true"]')?.focus(); }; grid.append(b);
    }
    const inMonth = list.filter((r) => fromDay(r.on).m === m && fromDay(r.on).y === y);
    const shownList = picked != null && on.has(picked) ? on.get(picked) : inMonth;
    const sheet = html('div', { class: 'pad__sheet' }, html('div', { class: 'pad__head' }, html('h3', { textContent: monthLong(month) }), html('div', { class: 'pad__nav' }, nav(-1, 'Month before', month <= firstMonth), nav(1, 'Next month', month >= lastMonth))), grid,
      html('ul', { class: 'pad__list' }, ...(shownList.length ? shownList.slice(0, 3).map((r) => html('li', {}, html('b', { textContent: date(r.on, day) }), html('span', { textContent: `${r.item.name} charges ${cash(r.item.cents, currency)} on ${date(r.charge, day)}` }))) : [html('li', { class: 'muted', textContent: 'No reminder in this month.' })]), ...(shownList.length > 3 ? [html('li', { class: 'muted', textContent: `and ${shownList.length - 3} more` })] : [])));
    const old = pad.firstElementChild; pad.replaceChildren(sheet);
    if (turn && old && !reduced()) {
      const leaf = old; leaf.classList.add('is-leaving'); leaf.setAttribute('aria-hidden', 'true'); leaf.inert = true; (turn > 0 ? pad.append(leaf) : pad.prepend(leaf));
      leaf.animate(turn > 0 ? [{ transform: 'perspective(1200px) rotateX(0)', opacity: 1 }, { transform: 'perspective(1200px) rotateX(72deg)', opacity: 0 }] : [{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: 'cubic-bezier(.4,0,.7,1)' }).finished.catch(() => {}).then(() => leaf.remove());
    }
    const opt = (value, label, hint) => { const i = html('input', { type: 'radio', name: 'which', checked: all === value }); i.onchange = () => { all = value; month = null; picked = null; draw(); }; return html('label', { class: 'option' }, i, html('span', { class: 'option__dot', 'aria-hidden': 'true' }), html('span', {}, html('b', { textContent: label }), html('span', { textContent: hint }))); };
    const save = html('button', { class: 'btn btn--primary', type: 'button', textContent: list.length ? `Download ${count(list.length, 'reminder')}` : 'No reminders to download' }); save.setAttribute('aria-disabled', String(!list.length));
    save.onclick = () => {
      if (!list.length) { say('Nothing on your list needs a reminder of this kind.'); return; }
      if (example) { say('These are examples. Add a subscription of your own first.'); return; }
      saveFile(`unrenew-${iso(day)}.ics`, 'text/calendar;charset=utf-8', calendar(list, { words, link: (i) => cancelLink(i).url }));
      say('The file is in your downloads. Open it to add the reminders.');
    };
    const active = document.activeElement?.closest?.('.option input') ? (all ? 1 : 0) : -1;
    side.replaceChildren(html('fieldset', { class: 'options' }, html('legend', { class: 'sr-only', textContent: 'Which reminders' }), opt(false, 'Trials and long plans', 'Each free trial once, and plans that charge every 3 months or less often.'), opt(true, 'Every charge', 'Monthly and weekly plans too, for the next twelve months.')), save,
      html('p', { class: 't-small', textContent: 'Google Calendar takes the file on a computer, under Settings, Import. Reminders in it do not change when your list does, so download a new file then.' }));
    if (active >= 0) side.querySelectorAll('.option input')[active].focus();
  }
  return (list, money, isExample) => { const as = JSON.stringify([list, money, isExample, today()]); if (as === shown) return; shown = as; items = list; currency = money; example = isExample; month = null; picked = null; draw(); };
}
