// Fixed sizes (S, Normal, L, XL) for enemies and other creatures. Land, scenery, items and machines keep the size slider.
//
// A sized part stores props.$size = 's' | 'l' | 'xl' next to the matching uniform part.scale. Normal stores no $size.
// - part.scale alone decides how big the piece is, so saves, share codes and play need nothing new.
// - $size alone decides the displayed name ("Big Wobbler") and any special look or behaviour. An older level that scaled an
//   enemy by hand has no $size: it keeps its exact scale, its plain name and its normal behaviour, even at ×1.6 or ×2.4.
// - When both are there $size wins, so changing a size's scale here later never renames or alters a piece already placed.
//
// Making one creature's sizes special: put `sizes` on its part def. Every field is optional.
//   sizes: { xl: {
//     scale: 3,                     // instead of the shared scale below
//     name: 'King Wobbler',         // instead of "Huge <label>"
//     look(root, part) {},          // change the freshly built model (editor, thumbnails and play)
//     setup(entity, part, ctx) {},  // change the live entity after it is created (speed, hp, attacks...)
//   } }
//
// Which pieces: hasFixedSizes(def). A def can opt in or out itself with fixedSizes: true / false.
export const SIZES = [
  { id: 's', label: 'S', word: 'Tiny', scale: 0.6 },
  { id: 'm', label: 'Normal', word: '', scale: 1 },
  { id: 'l', label: 'L', word: 'Big', scale: 1.6 },
  { id: 'xl', label: 'XL', word: 'Huge', scale: 2.4 },
];
const CREATURES = new Set(['enemies', 'characters', 'mounts']);
const NOT_CREATURES = /^(stable_|stomp_monster_suit)/; // on the mounts shelf, but items (saddles, dyes, treats) and suits the hero puts on
const EXTRA = new Set(['bt_world_pet']);
const own = (o, k) => (o && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);

export function hasFixedSizes(def) {
  if (!def || def.isTemplate || def.scaleMode !== 'uniform') return false;
  if (typeof def.fixedSizes === 'boolean') return def.fixedSizes;
  return EXTRA.has(def.id) || (CREATURES.has(def.category) && !NOT_CREATURES.test(def.id));
}
// one size of this def: {id, label, word, scale, name?, look?, setup?}
export function sizeSpec(def, id) {
  const base = SIZES.find((s) => s.id === id); if (!base) return null;
  return { ...base, ...own(def?.sizes, id) };
}
// 's' | 'm' | 'l' | 'xl', or null for a hand-made scale from an older level
export function sizeOf(def, part) {
  if (!hasFixedSizes(def)) return null;
  const mark = part?.props?.$size;
  if (mark !== 'm' && SIZES.some((s) => s.id === mark)) return mark;
  return (part?.scale || [1, 1, 1]).every((v) => Math.abs(v - 1) < 1e-3) ? 'm' : null;
}
// the edit that gives a part this size (props are merged; undefined removes the key)
export function sizePatch(def, id) {
  const k = sizeSpec(def, id).scale;
  return { scale: [k, k, k], props: { $size: id === 'm' ? undefined : id } };
}
// the size a free scale factor is closest to (dragging a handle, resizing a whole group, scatter)
export function nearestSize(def, k) {
  let best = 'm', d = Infinity;
  for (const s of SIZES) { const e = Math.abs(Math.log(Math.max(1e-3, k) / sizeSpec(def, s.id).scale)); if (e < d) { d = e; best = s.id; } }
  return best;
}
// the name to show for one placed or live part: "Big Wobbler", "The Huge Carousel Cavalry"
export function sizedName(def, part, label = def?.label) {
  const id = sizeOf(def, part), text = label || def?.id || part?.type || '';
  if (!id || id === 'm') return text;
  const s = sizeSpec(def, id);
  if (s.name) return s.name;
  return /^The /.test(text) ? `The ${s.word} ${text.slice(4)}` : `${s.word} ${text}`;
}
// registry hook: run a def's own look / setup for the size a part has
export function installSizes(def) {
  if (!def?.sizes || !hasFixedSizes(def)) return;
  const specOf = (part) => { const id = part && sizeOf(def, part); return id ? sizeSpec(def, id) : null; };
  const build = def.buildMesh, create = def.create;
  if (typeof build === 'function') def.buildMesh = function (part, ...args) {
    const root = build.call(this, part, ...args);
    if (root) specOf(part)?.look?.(root, part);
    return root;
  };
  if (typeof create === 'function') def.create = function (part, ctx) {
    const e = create.call(this, part, ctx);
    if (e) specOf(part)?.setup?.(e, part, ctx);
    return e;
  };
}
