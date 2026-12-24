/**
 * One small store for the whole page. `set` merges a patch at once; listeners run together on the next frame,
 * so a drag that changes the state many times between two frames costs one update.
 */
export function createStore(initial) {
  let state = { ...initial };
  const listeners = new Set();
  let changed = new Set();
  let frame = 0;

  const flush = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    const keys = changed;
    changed = new Set();
    for (const l of listeners) {
      if (!l.keys.some((k) => keys.has(k))) continue;
      // one part of the page failing must not keep the others from their update
      try {
        l.fn(state, keys);
      } catch (error) {
        console.error(error);
      }
    }
  };

  return {
    get: () => state,
    set(patch) {
      let any = false;
      for (const [k, v] of Object.entries(patch)) {
        if (Object.is(state[k], v)) continue;
        if (!any) state = { ...state };
        state[k] = v;
        changed.add(k);
        any = true;
      }
      if (any && !frame) frame = requestAnimationFrame(flush);
    },
    /** Runs `fn` now and again whenever one of `keys` changes. */
    on(keys, fn) {
      const entry = { keys, fn };
      listeners.add(entry);
      fn(state, new Set(keys));
      return () => listeners.delete(entry);
    },
    flush,
  };
}
