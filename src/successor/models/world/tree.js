import { Model, M, V3, TAU, ball, metreUV, tube, loft, warp, sstep, paint, wrapDraw } from '../worldkit.js';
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
const stout = (h = 1.7, r = 0.25) => warp(loft([[0, r * 2, r * 2], [0.16, r * 1.5, r * 1.5], [0.5, r * 1.08, r * 1.08], [h, r, r]], { seg: 10, rings: 5, capA: false, capB: false }), (v) => { const k = 1 - sstep(0, 0.45, v.y), c = 1 + 0.2 * k * Math.cos(Math.atan2(v.x, v.z) * 5); v.x *= c; v.z *= c; });
// Other silhouettes for w to choose from. Each: (m, bark, leaf, top) with top = the swaying crown at PIVOT.
const DESIGNS = {
  cloud(m, bark, leaf, top) { // three plump puffs melting into one crown
    m.add(stout(1.8, 0.24), bark);
    for (const [x, y, z, r, s] of [[0, 1.45, 0, 0.98, 14], [-0.72, 0.7, 0.18, 0.74, 12], [0.7, 0.78, -0.02, 0.78, 12]]) m.add(metreUV(ball(r, s, 8, 1, 0.88, 1)), leaf, { in: top, p: [x, y, z], shade: fade(-r * 0.8, r * 0.5), ao: false });
  },
  bell(m, bark, leaf, top) { // one broad bell with a wavy hem, three big apples
    m.add(stout(1.7, 0.27), bark);
    m.add(tier(1.32, 2.4, 7, 0.75, 0.08), leaf, { in: top, p: [0, -0.05, 0], shade: fade(0, 1.3), ao: false });
    for (const [a, y, q] of [[-1.15, 0.62, 1.27], [0.05, 0.98, 1.2], [2.6, 0.75, 1.25]]) m.add(ball(0.22, 9, 7), M(0xf2453d, { kind: 'gloss', reflect: 0.06, glow: 0.1 }), { in: top, p: [Math.sin(a) * q, y, Math.cos(a) * q], ao: false });
  },
  umbrella(m, bark, leaf, top) { // a leaning trunk under one wide flat cap
    m.add(tube([[0.22, -0.05, 0], [0.12, 0.7, 0], [-0.12, 1.5, 0], [0.02, 2.5, 0]], (v) => 0.4 - 0.5 * Math.min(v, 0.3), (v) => 0.4 - 0.5 * Math.min(v, 0.3), { seg: 9, rings: 7, caps: false, up: V3(0, 0, 1) }), bark);
    m.add(tier(1.5, 1.25, 7, 0.7, 0.1), leaf, { in: top, p: [0, 0.8, 0], shade: fade(-0.05, 0.6), ao: false });
  },
  teardrop(m, bark, leaf, top) { // one smooth plump drop, the plainest
    m.add(stout(1.6, 0.24), bark);
    m.add(loft([[0, 0.3, 0.3], [0.16, 0.78, 0.78], [0.7, 1.08, 1.08], [1.4, 0.82, 0.82], [2.1, 0.32, 0.32, 0, 2, 0.04], [2.5, 0.03, 0.03, 0, 2, 0.16]], { seg: 14, rings: 10, capB: false }), leaf, { in: top, shade: fade(0, 1.2), ao: false });
  },
  pompom(m, bark, leaf, top) { // a forked trunk with a ball of leaves on each arm
    m.add(stout(1.3, 0.26), bark);
    for (const [p, r] of [[[-0.72, 1.0, 0.1], 0.72], [[0.62, 1.55, -0.1], 0.82], [[0.5, 0.35, 0.5], 0.46]]) {
      m.add(tube([[0, -0.35, 0], [p[0] * 0.55, p[1] * 0.45 - 0.1, p[2] * 0.6], p], 0.15, 0.13, { seg: 7, rings: 4, caps: false, up: V3(0, 0, 1) }), bark, { in: top, ao: false });
      m.add(metreUV(ball(r, 12, 8, 1.05, 0.9, 1.05)), leaf, { in: top, p, shade: fade(-r * 0.8, r * 0.5), ao: false });
    }
  },
};
function build({ kind = 'round', seed = 1, round, design } = {}) {
  if (round === 1) return first.build({ kind, seed });
  if (DESIGNS[design]) { const m = new Model(); DESIGNS[design](m, M(0xa9693f), M(LEAF[kind] || LEAF.round, { tex: leafy(), glow: 0.1 }), m.node('crown', [0, PIVOT, 0])); return m.done({ ao: 0.4 }); }
  const m = new Model(), bark = M(0xa9693f), leaf = M(LEAF[kind] || LEAF.round, { tex: leafy(), glow: 0.1 }), turn = seed * 1.3;
  m.add(warp(loft([[0, 0.5, 0.5], [0.16, 0.38, 0.38], [0.5, 0.27, 0.27], [1.7, 0.25, 0.25]], { seg: 10, rings: 5, capA: false, capB: false }), (v) => { const k = 1 - sstep(0, 0.45, v.y), c = 1 + 0.2 * k * Math.cos(Math.atan2(v.x, v.z) * 5); v.x *= c; v.z *= c; }), bark, { r: [0, turn, 0], shade: (x, y) => 0.88 + 0.12 * (1 - sstep(0.5, 1.5, y)) });
  const top = m.node('crown', [0, PIVOT, 0]);
  const T = kind === 'tall' ? [[-0.45, 1.05, 1.3, 7], [0.4, 0.86, 1.2, 6], [1.2, 0.62, 1.4, 5]] : [[-0.05, 1.24, 1.5, 7, 1], [1.02, 0.92, 1.32, 6, 1]];
  T.forEach(([y, r, h, n, full], i) => m.add(tier(r, h, n, full), leaf, { in: top, p: [0, y, 0], r: [0, turn + i * 0.4, 0], shade: fade(-0.05, h * 0.5), ao: false }));
  return m.done({ ao: 0.4 });
}
export default {
  id: 'tree', label: 'Tree', family: 'Scenery', size: [2.4, 4, 2.4], build, animate: first.animate,
  variants: [{ label: 'A: Two tiers', opts: { kind: 'round' } }, { label: 'B: Cloud', opts: { design: 'cloud' } }, { label: 'C: Bell with apples', opts: { design: 'bell' } }, { label: 'D: Umbrella', opts: { design: 'umbrella' } }, { label: 'E: Teardrop', opts: { design: 'teardrop' } }, { label: 'F: Pompoms', opts: { design: 'pompom' } }, { label: 'A, tall', opts: { kind: 'tall' } }, { label: 'A, blossom', opts: { kind: 'blossom', seed: 2 } }, { label: 'First round', opts: { kind: 'round', round: 1 } }],
  hitbox: first.hitbox,
  notes: 'Six designs to choose from, A to F, all with the same stout trunk, soft leaf print and flat colours. Tell me which you like; mixing them is fine too, for example two or three shapes that alternate. The trunk is solid, and you can jump up through the crown and stand on it. The crown sways.',
};
