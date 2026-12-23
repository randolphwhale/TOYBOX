import { Model, M, loft, warp, sstep, paint, wrapDraw } from '../worldkit.js';
import { buildStyle } from './_treestyles.js';
import { BLENDS, buildBlend } from './_treeblends.js';
// Second round, plain: a stout trunk and two plump scalloped leaf tiers, one soft leaf print.
import first from './_r1_tree.js';
const LEAF = { round: 0x5fd24a, tall: 0x35bd84, blossom: 0xffa6c8, autumn: 0xff9c38 };
const PIVOT = 1.35;
const leafy = () => paint('leafy2', 256, 256, 1.6, (g, w, h) => { // a few big soft leaf shapes, tone on tone
  g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 18; i++) { const x = (i % 3 + (((i / 3) | 0) % 2) * 0.5 + 0.25) * w / 3, y = (((i / 3) | 0) + 0.5) * h / 6;
    wrapDraw(g, w, h, () => { g.translate(x, y); g.fillStyle = i % 2 ? '#ffffff' : '#e6e6e6'; g.beginPath(); g.moveTo(-27, -9); g.quadraticCurveTo(0, -22, 27, -9); g.quadraticCurveTo(18, 14, 0, 21); g.quadraticCurveTo(-18, 14, -27, -9); g.fill(); }); }
});
const fade = (lo, hi) => (x, y) => 0.74 + 0.28 * sstep(lo, hi, y); // the one soft light-to-dark blend
// a leafy tier: domed on top, with a chunky scalloped skirt that curls under
const tier = (r, h, n, full = 0, lift = 0.09) => { const g = loft([[0.16, r * 0.45, r * 0.45], [0, r * 0.9, r * 0.9], [h * 0.2, r, r], [h * 0.58, r * (0.74 + 0.16 * full), r * (0.74 + 0.16 * full)], [h * 0.88, r * (0.34 + 0.2 * full), r * (0.34 + 0.2 * full)], [h, 0.02, 0.02]], { seg: n * 3, rings: 5, capB: false });
  return warp(g, (v) => { const a = Math.atan2(v.x, v.z), q = Math.hypot(v.x, v.z), k = (1 - sstep(h * 0.15, h * 0.75, v.y)) * sstep(r * 0.5, r * 0.85, q), c = Math.cos(a * n); v.x *= 1 + 0.09 * c * k; v.z *= 1 + 0.09 * c * k; v.y -= lift * c * k; }); };
function build({ kind = 'round', seed = 1, round, style, blend } = {}) {
  if (round === 1) return first.build({ kind, seed });
  if (BLENDS[blend]) return buildBlend(blend);
  if (style || !arguments[0]?.kind) return buildStyle(style || 'clumps'); // the older two-tier tree stays reachable with `kind` until w picks a treatment
  const m = new Model(), bark = M(0xa9693f), leaf = M(LEAF[kind] || LEAF.round, { tex: leafy(), glow: 0.1 }), turn = seed * 1.3;
  m.add(warp(loft([[0, 0.5, 0.5], [0.16, 0.38, 0.38], [0.5, 0.27, 0.27], [1.7, 0.25, 0.25]], { seg: 10, rings: 5, capA: false, capB: false }), (v) => { const k = 1 - sstep(0, 0.45, v.y), c = 1 + 0.2 * k * Math.cos(Math.atan2(v.x, v.z) * 5); v.x *= c; v.z *= c; }), bark, { r: [0, turn, 0], shade: (x, y) => 0.88 + 0.12 * (1 - sstep(0.5, 1.5, y)) });
  const top = m.node('crown', [0, PIVOT, 0]);
  const T = kind === 'tall' ? [[-0.45, 1.05, 1.3, 7], [0.4, 0.86, 1.2, 6], [1.2, 0.62, 1.4, 5]] : [[-0.05, 1.24, 1.5, 7, 1], [1.02, 0.92, 1.32, 6, 1]];
  T.forEach(([y, r, h, n, full], i) => m.add(tier(r, h, n, full), leaf, { in: top, p: [0, y, 0], r: [0, turn + i * 0.4, 0], shade: fade(-0.05, h * 0.5), ao: false }));
  return m.done({ ao: 0.4 });
}
export default {
  id: 'tree', label: 'Tree', family: 'Scenery', size: [2.4, 4, 2.4], build, animate: first.animate,
  variants: [{ label: 'A: Two tiers', opts: { blend: 'A' } }, { label: 'B: Cloud', opts: { blend: 'B' } }, { label: 'C: Bell with apples', opts: { blend: 'C' } }, { label: '1: Leaf clumps', opts: { style: 'clumps' } }, { label: 'G: Leafy tiers (A + 1)', opts: { blend: 'G' } }, { label: 'H: Leafy cloud (B + 1)', opts: { blend: 'H' } }, { label: 'I: Leafy bell (C + 1)', opts: { blend: 'I' } }, { label: 'J: Scalloped cloud (A + B)', opts: { blend: 'J' } }, { label: 'K: Tiered bell (A + C)', opts: { blend: 'K' } }, { label: 'L: Cloudy bell (B + C)', opts: { blend: 'L' } }, { label: 'M: Soft clumps (1 + A)', opts: { blend: 'M' } }, { label: 'N: Sunny bell (C + 1)', opts: { blend: 'N' } }, { label: 'O: All four', opts: { blend: 'O' } }],
  hitbox: first.hitbox,
  notes: 'A, B, C and 1 are the four you liked. G to O are blends of those four and use nothing from the others. The crown sways. The trunk is solid, and you can jump up through the crown and stand on it.',
};
