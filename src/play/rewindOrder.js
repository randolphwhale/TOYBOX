// Restore a Map (entries) or Set (values) to a recorded content and order; untouched when it already matches.
export function orderedClear(box, want, isMap) {
  if (box.size === want.length) {
    let i = 0, same = true;
    for (const x of box) { const w = want[i++]; if (isMap ? x[0] !== w[0] || !Object.is(x[1], w[1]) : x !== w) { same = false; break; } }
    if (same) return;
  }
  box.clear();
  if (isMap) for (const [k, v] of want) box.set(k, v); else for (const v of want) box.add(v);
}

// Records and profile data (best times, tamed pals, garage setups): kept outside a level, so a rewind never touches them.
const KEEP = new WeakSet();
export const rewindKeep = (o) => { if (o && typeof o === 'object') KEEP.add(o); return o; };
export const isKept = (o) => KEEP.has(o);

// Module-level state tables (WeakMap / Map / Set keyed by ctx, the world, the hero or an entity) that a checkpoint rewind restores.
export const REWIND_TABLES = new Set();
export const rewindTable = (t) => { REWIND_TABLES.add(t); return t; };
