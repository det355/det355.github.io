// Staff meeting talking points: typed here, saved per week for every staff member. A save sends only the parts
// changed here, merged into a fresh copy of the week, so two people typing in different sections keep both.
// No imports and no DOM, so it can be tested on its own.

export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const clone = (x) => JSON.parse(JSON.stringify(x));

// The parts of data that differ from base: what was changed here.
export const changedKeys = (data, base) => Object.keys(data).filter((k) => !same(data[k], base[k]));

// The report to save: the fresh copy (cur) with only the parts changed here laid over it. Pure.
export function mergeReport(cur, data, base) {
  const mine = changedKeys(data, base);
  return { mine, data: { ...(cur || {}), ...Object.fromEntries(mine.map((k) => [k, data[k]])) } };
}

// After a save, take in what others saved, in the parts not touched here since (D still matches base there).
// Changes D in place, as the page holds it; returns the new base.
export function takeIn(D, saved, mine, base) {
  for (const k of Object.keys(saved)) if (!mine.includes(k) && same(D[k], base[k])) D[k] = clone(saved[k]);
  return { ...base, ...clone(saved) };
}

// Debounced, one at a time: queue(p) holds the latest change and saves it after `wait` ms of quiet; flush() saves
// it now. Saves run in order, so a flush waits for the one in flight. save(p) handles its own errors.
export function createSaver(save, wait = 800) {
  let pend = null, tm = null, saving = Promise.resolve();
  const flush = () => (saving = saving.then(async () => {
    clearTimeout(tm); if (!pend) return;
    const p = pend; pend = null;
    await save(p);
  }));
  const queue = (p) => { pend = p; clearTimeout(tm); tm = setTimeout(flush, wait); };
  return { queue, flush };
}
