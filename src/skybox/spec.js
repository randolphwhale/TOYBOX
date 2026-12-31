// The skybox data in a level (docs/successor/SKY.md): settings.skybox = { v: 1, base: 'grass' | 'none', floor?: 0, pieces?: [...] }.
// A piece: { k: id, a: azimuth deg (0 = +Z, 90 = +X), d: distance m, y: height above the meadow m, s: size, r?: turn deg, c?: colour, col?: { part: '#rrggbb' } colours of its own over that one (pieces.js pieceSlots), f?: 1 mirrored, m?: drift m/s }.
// Absent = the old scenery. `pieces` absent = the base's own arrangement.
import { basePieces, BASES } from './presets.js';

export const LIMITS = { d: [70, 400], y: [-60, 260], s: [0.3, 3], m: [-8, 8], pieces: 200 };
const num = (v, dflt, a, b) => { v = +v; return Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : dflt; };
const round = (v, n = 10) => Math.round(v * n) / n || 0;
export const wrapDeg = (v) => { v = ((+v || 0) % 360 + 360) % 360; return v; };

// a tidy copy: numbers in range, defaults left out. Unknown ids are kept (a later version may know them); they are not drawn.
export function cleanPiece(p) {
  if (!p || typeof p.k !== 'string') return null;
  const o = { k: p.k, a: round(wrapDeg(p.a)), d: round(num(p.d, 250, ...LIMITS.d)), y: round(num(p.y, 0, ...LIMITS.y)), s: round(num(p.s, 1, ...LIMITS.s), 100) };
  const r = round(wrapDeg(p.r)); if (r) o.r = r; const c = num(p.c, 0, 0, 9) | 0; if (c) o.c = c; const own = cleanColours(p.col); if (own) o.col = own; if (p.f) o.f = 1; const m = round(num(p.m, 0, ...LIMITS.m)); if (m) o.m = m;
  return o;
}
const cleanColours = (col) => { const all = col && typeof col === 'object' ? Object.entries(col).filter(([k, v]) => /^[a-zA-Z]{1,12}\d?$/.test(k) && /^#[0-9a-f]{6}$/i.test(v)).slice(0, 24).sort(([a], [b]) => (a < b ? -1 : 1)) : []; return all.length ? Object.fromEntries(all) : null; };
export function cleanSkybox(spec) {
  if (!spec || typeof spec !== 'object') return null;
  const o = { v: 1, base: BASES[spec.base] ? spec.base : 'grass' };
  if (spec.floor === 0 && BASES[o.base].floor) o.floor = 0;
  if (Array.isArray(spec.pieces)) o.pieces = spec.pieces.map(cleanPiece).filter(Boolean).slice(0, LIMITS.pieces);
  return o;
}
// the ground is one plain colour; floor: 0 leaves it out
export const hasGround = (spec) => !!spec && spec.floor !== 0 && !!BASES[spec.base]?.floor;
// what to draw: the level's own pieces, or the base's
export const skyboxPieces = (spec) => (spec ? spec.pieces || basePieces(spec.base) : []);
export const freshSkybox = () => ({ v: 1, base: 'grass' });

// A new level starts in the grass world. Levels that already say something about their skybox (even null) are left alone.
export function stampSkybox(level) { if (level?.settings && !('skybox' in level.settings)) level.settings.skybox = freshSkybox(); return level; }
// Once, for a level made before skyboxes: only when it is all successor pieces and the legacy library is off.
export function wantsSkybox(level, { legacyLibrary = false, isLegacy = () => true } = {}) {
  if (legacyLibrary || !level?.settings || 'skybox' in level.settings || !level.parts?.length) return false;
  return level.parts.every((p) => !isLegacy(p.type));
}
