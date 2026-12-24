// Some legacy pieces were remade for the successor under their old id, and later split in two: the old id is the legacy piece again
// (hidden unless the legacy library is on), and the remade one has an id of its own. A level says where it was made and which splits
// it has been through: settings.pieces = { v, from: 'successor' | 'legacy' }. A level without that stamp is sorted once, when it is opened:
// - made in the successor: its old ids become the new pieces, because that is what its maker placed;
// - made in legacy: they stay, and look as they always did.
// Successor levels from before the stamp are told by what only the successor writes (see madeHere).
// To split another piece: add a row with the next `v`, and raise PIECES_VERSION. keep(part): true for parts that are the legacy piece anyway.
export const PIECES_VERSION = 1;
const oldKind = (p) => ['pine', 'palm'].includes(p.props?.variant);
export const SPLITS = [
  { v: 1, from: 'tree', to: 'land_tree', keep: oldKind, sure: (p) => !oldKind(p) && ('shape' in (p.props || {}) || 'height' in (p.props || {})), drop: ['variant'] },
  { v: 1, from: 'bush', to: 'land_bush' },
];
const BY_OLD = new Map(SPLITS.map((s) => [s.from, s]));
const NEW_ONLY = /^land_(acorn|log|donut|cone|tree|bush)$/;
const own = (p, k) => !!p.props && Object.hasOwn(p.props, k);

function change(p, s) { p.type = s.to; for (const k of s.drop || []) if (p.props) delete p.props[k]; }
// a part that carries what only the remade piece had
export function sortPart(p) { const s = BY_OLD.get(p?.type); if (s?.sure?.(p)) change(p, s); return p; }

// Was this level, from before the stamp, made in the successor? A level begun there has its skybox. Without one, it has a sign of the
// successor's editor, and no piece from the legacy library. isLegacy(id): is this piece only in the legacy library?
export function madeHere(level, isLegacy = () => true) {
  const S = level.settings || {}, parts = level.parts || [];
  if (S.skybox || S.inherit === 'level' || !parts.length) return true; // only areas begun here follow their level
  if (parts.some((p) => !BY_OLD.has(p.type) && isLegacy(p.type))) return false;
  return (S.furniture | 0) >= 2 || parts.some((p) => NEW_ONLY.test(p.type) || BY_OLD.get(p.type)?.sure?.(p) || (p.type === 'ground_slab' && own(p, 'sides')));
}
// Mutates and returns the level. Call it before anything else stamps the level.
export function sortPieces(level, isLegacy) {
  if (!level) return level;
  const S = (level.settings ||= {}), was = S.pieces, v = was?.v | 0; if (v >= PIECES_VERSION) return level;
  const from = was?.from || (madeHere(level, isLegacy) ? 'successor' : 'legacy');
  for (const p of level.parts || []) { const s = BY_OLD.get(p.type); if (s && s.v > v && (s.sure?.(p) || (from === 'successor' && !s.keep?.(p)))) change(p, s); }
  if (from === 'successor') { // pieces that only appear in play, spawned by a rule
    const seen = new Set(), scan = (x) => {
      if (!x || typeof x !== 'object' || seen.has(x)) return; seen.add(x);
      if (x.do === 'spawn') for (const k of ['part', 'type', 'value']) { const s = BY_OLD.get(x[k]); if (s && s.v > v && !s.keep?.(x)) x[k] = s.to; }
      for (const y of Object.values(x)) scan(y);
    };
    scan(level.ext?.rules); scan(level.ext?.dialogues);
  }
  S.pieces = { v: PIECES_VERSION, from }; return level;
}
