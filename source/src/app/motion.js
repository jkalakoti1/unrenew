/** The page's few shared movements: a tween, a spring for angles, and a check for "is this on screen". */

const reducedQuery = matchMedia('(prefers-reduced-motion: reduce)');
let printing = false;
/** Whether things go straight to their end: when the visitor asks for less motion, and on paper. */
export const reduced = () => printing || reducedQuery.matches;
export const onReducedChange = (fn) => reducedQuery.addEventListener('change', fn);

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeInOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
export const easeOut = (t) => 1 - (1 - t) ** 3;

/** The tweens under way. */
const running = new Map();

/** Calls `fn(eased 0..1)` each frame for `ms`; resolves true at the end, false when stopped. */
export function tween(ms, fn, ease = easeInOut) {
  let frame = 0;
  let finish;
  const done = new Promise((resolve) => (finish = resolve));
  if (reduced() || ms <= 0) {
    fn(1);
    finish(true);
    return { done, stop() {} };
  }
  let start = 0;
  const end = (whole) => {
    cancelAnimationFrame(frame);
    running.delete(end);
    finish(whole);
  };
  const step = (now) => {
    start ||= now;
    const t = printing ? 1 : clamp((now - start) / ms);
    fn(ease(t));
    if (t < 1) frame = requestAnimationFrame(step);
    else end(true);
  };
  running.set(end, step);
  frame = requestAnimationFrame(step);
  return { done, stop: () => end(false) };
}

/** A critically damped follower: `to(x)` sets the goal, `fn(value)` runs until it rests there. */
export function follower(value, fn, { stiffness = 170, damping = 26, rest = 0.02 } = {}) {
  let goal = value;
  let speed = 0;
  let last = 0;
  let frame = 0;
  const step = (now) => {
    let dt = Math.min(0.05, last ? (now - last) / 1000 : 1 / 60);
    last = now;
    while (dt > 0) {
      const h = Math.min(dt, 1 / 120);
      speed += (-stiffness * (value - goal) - damping * speed) * h;
      value += speed * h;
      dt -= h;
    }
    if (Math.abs(value - goal) < rest && Math.abs(speed) < rest * 3) {
      value = goal;
      speed = 0;
      frame = 0;
    } else frame = requestAnimationFrame(step);
    fn(value);
  };
  return {
    to(next) {
      goal = next;
      if (reduced()) return this.jump(next);
      if (!frame) {
        last = 0;
        frame = requestAnimationFrame(step);
      }
    },
    jump(next) {
      cancelAnimationFrame(frame);
      frame = 0;
      goal = value = next;
      speed = 0;
      fn(value);
    },
    get value() {
      return value;
    },
  };
}

/** Runs `fn` in a pause between frames, within two seconds; Safari has no such call and waits a moment instead. */
export const whenIdle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 2000 }) : setTimeout(fn, 200));

/** What waits for its place on the screen; paper shows all of it at once. */
const waiting = [];

/** Reports when an element comes near the screen (or `share` of it is on it), and when it is really on it. */
export function watch(el, { near, show, hide, margin = '60% 0px', share = 0 } = {}) {
  let on = false;
  let come = () => {};
  if (near) {
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && come(), { rootMargin: margin, threshold: share });
    come = () => {
      come = () => {};
      io.disconnect();
      near();
    };
    io.observe(el);
  }
  if (show || hide) {
    new IntersectionObserver((entries) => {
      on = entries[entries.length - 1].isIntersecting;
      if (on) show?.();
      else hide?.();
    }).observe(el);
  }
  waiting.push({
    print() {
      come();
      if (!on) show?.();
    },
    back: () => on || hide?.(),
  });
}

addEventListener('beforeprint', () => {
  printing = true;
  for (const step of [...running.values()]) step(0);
  for (const part of waiting) part.print();
});
addEventListener('afterprint', () => {
  printing = false;
  for (const part of waiting) part.back();
});

/** Draws only while `el` is on screen; a change made off screen is drawn when it comes back. */
export function drawWhenVisible(el, draw) {
  let visible = false;
  let dirty = true;
  watch(el, {
    show() {
      visible = true;
      if (dirty) {
        dirty = false;
        draw();
      }
    },
    hide() {
      visible = false;
    },
  });
  return () => {
    if (visible) draw();
    else dirty = true;
  };
}
