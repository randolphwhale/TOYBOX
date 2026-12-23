// TOYBOX successor (ROADMAP 0.1 / 0.2 / 0.6). Toypacks replace the 16 legacy "worlds" as the way pieces are grouped and browsed.
// A toypack: { id, label, glyph, color, accent, blurb, tags: { look: [], mechanic: [] }, defs: [partDef], adopt: [id | RegExp] }.
//   defs  : new successor pieces (registered with def.toypack = pack id; def.pack is the older kit-pack field)
//   adopt : legacy ids the pack takes over as-is (system anchors and plain tools). An adopted id keeps its id, so every old level
//           still finds it; the pack restyles it in place over time.
// Every registered def that no toypack owns is LEGACY: kept, loadable and playable, but hidden from the editor unless the
// "Show legacy library" setting is on (registry.setShowLegacy). Nothing legacy is renamed or deleted.
import core from './core/pack.js';
import slice from './slice/pack.js';

export const TOYPACKS = [core, slice];
const BY_ID = new Map(TOYPACKS.map((p) => [p.id, p]));
export const getToypack = (id) => BY_ID.get(id) || null;
export const isToypackId = (id) => BY_ID.has(id);

const exact = new Map(), patterns = [];
for (const p of TOYPACKS) for (const a of p.adopt || []) (a instanceof RegExp ? patterns.push([a, p.id]) : exact.has(a) || exact.set(a, p.id)); // first pack to adopt an id keeps it
const memo = new Map();
// the toypack that owns a piece id (new or adopted), or null for legacy
export function toypackOf(id) {
  if (typeof id !== 'string') return null;
  if (memo.has(id)) return memo.get(id);
  let r = exact.get(id) || null;
  if (!r) for (const [re, pid] of patterns) if (re.test(id)) { r = pid; break; }
  memo.set(id, r); return r;
}
export function noteToypackDef(d, packId) { memo.set(d.id, packId); }
