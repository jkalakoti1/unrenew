export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const NS = 'http://www.w3.org/2000/svg';
/** Creates an SVG element with attributes, and appends it when a parent is given. */
export function svg(tag, attributes = {}, parent) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attributes)) el.setAttribute(k, v);
  parent?.append(el);
  return el;
}
export const set = (el, attributes) => {
  for (const [k, v] of Object.entries(attributes)) el.setAttribute(k, v);
};

/** Creates an HTML element; `props` are properties, except class, data-* and aria-* which are attributes. */
export function html(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class' || k.includes('-') || k === 'role' || k === 'for') el.setAttribute(k, v);
    else el[k] = v;
  }
  el.append(...children);
  return el;
}

/** Writes text only when it changed, so nothing is re-read or repainted for no reason. */
export function text(el, value) {
  if (el && el.textContent !== value) el.textContent = value;
}

/** Fills every element marked data-out="name". */
export function out(name, value) {
  for (const el of $$(`[data-out="${name}"]`)) text(el, value);
}

/**
 * Follows a pointer from press to release. `move(event, phase)` gets 'start', 'move' and 'end'.
 * Returning false at 'start' lets the press go (a scroll, a click on something else).
 */
export function drag(el, move) {
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || move(e, 'start') === false) return;
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    const onMove = (ev) => ev.pointerId === e.pointerId && move(ev, 'move');
    const onEnd = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onEnd);
      el.removeEventListener('pointercancel', onEnd);
      move(ev, 'end');
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onEnd);
    el.addEventListener('pointercancel', onEnd);
  });
}
