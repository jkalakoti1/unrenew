/** Pairs what a statement shows with what the list already holds. Every entry is used once, so two plans of one company stay two. */
const alike = (item, found) => (item.service && item.service === found.service || item.name.toLowerCase() === found.name.toLowerCase()) && item.cadence === found.cadence;
const near = (item, found) => Math.abs(item.cents - found.cents) <= Math.max(item.cents, found.cents) * 0.35;
const same = (item, found) => item.cents === found.cents;

/** @returns {Map} found to the entry it belongs to: the same price first, then the nearest one, entries in use before cancelled ones. */
export function pairUp(items, found) {
  const pairs = new Map(); const free = new Set(items);
  for (const fits of [same, near]) for (const gone of [false, true]) for (const f of found) {
    if (pairs.has(f)) continue;
    const [item] = [...free].filter((i) => (i.cancelledOn != null) === gone && alike(i, f) && fits(i, f)).sort((a, b) => Math.abs(a.cents - f.cents) - Math.abs(b.cents - f.cents));
    if (item) { pairs.set(f, item); free.delete(item); }
  }
  return pairs;
}
