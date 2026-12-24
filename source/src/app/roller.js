/**
 * A number whose digits roll to their new value like the wheels of a counter. At rest it is plain text, to be read
 * out, selected and copied like any other; the wheels lie over it only while they turn.
 */
import { html } from './dom.js';
import { reduced } from './motion.js';

const TURN = 700;
const digitsOf = (words) => [...words].filter((c) => c >= '0' && c <= '9').map(Number);

const wheel = () => {
  const strip = html('span', { class: 'roll__strip' });
  for (let i = 0; i < 10; i++) strip.append(html('span', { textContent: String(i) }));
  return html('span', { class: 'roll__wheel' }, strip);
};

/** Every run of digits becomes wheels, everything between them stays text. */
export function createRoller(root) {
  const plain = html('span', { class: 'roll__plain', textContent: root.textContent });
  const face = html('span', { class: 'roll', 'aria-hidden': 'true' });
  root.replaceChildren(plain);
  let shape = '';
  let wheels = [];
  let timer = 0;
  const turn = (digits) => wheels.forEach((w, i) => w.style.setProperty('--n', digits[i] ?? 0));

  return (value) => {
    if (plain.textContent === value) return;
    const before = digitsOf(plain.textContent);
    plain.textContent = value;
    if (reduced()) return;
    const next = value.replace(/\d/g, '0');
    if (next !== shape || !face.isConnected) {
      shape = next;
      wheels = [];
      face.replaceChildren(...value.split(/(\d)/).filter(Boolean).map((part) => {
        if (!/^\d$/.test(part)) return html('span', { class: 'roll__text', textContent: part });
        wheels.push(wheel());
        return wheels[wheels.length - 1];
      }));
      // each wheel starts from the number its place showed, counted from the right
      turn(wheels.map((_, i) => before[before.length - wheels.length + i]));
      root.append(face);
      root.classList.add('is-rolling');
      void face.offsetWidth;
    }
    turn(digitsOf(value));
    clearTimeout(timer);
    timer = setTimeout(() => {
      face.remove();
      root.classList.remove('is-rolling');
    }, TURN);
  };
}
