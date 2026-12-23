import { Model, M, V3, ball, loft, warp, sstep, clamp } from '../worldkit.js';
// Second round, plain: one leaning trunk and one or two smooth leaf lumps, flat colours, no pattern.
import first from './_r1_tree.js';
const LEAF = { round: 0x62d24e, tall: 0x3cb87c, blossom: 0xffa9c6, autumn: 0xf59a35 };
const PIVOT = 1.7;
const fade = (lo, hi) => (x, y) => 0.84 + 0.2 * sstep(lo, hi, y); // the one soft light-to-dark blend
function build({ kind = 'round', seed = 1, round } = {}) {
  if (round === 1) return first.build({ kind, seed });
  const m = new Model(), bark = M(0xb0744a), leaf = M(LEAF[kind] || LEAF.round, { glow: 0.1 }), side = seed % 2 ? 1 : -1;
  const lean = kind === 'tall' ? 0 : 0.1 * side;
  m.add(loft([[0, 0.42, 0.42], [0.3, 0.27, 0.27], [1.1, 0.21, 0.21, 0, 2, lean * 0.4], [2.2, 0.2, 0.2, 0, 2, lean]], { seg: 8, rings: 5, capA: false, capB: false }), bark);
  const top = m.node('crown', [0, PIVOT, 0]);
  if (kind === 'tall') { // two soft cones, one sitting in the other
    for (const [y, r, h] of [[-0.6, 1.0, 1.75], [0.55, 0.76, 1.75]]) m.add(loft([[0, r * 0.55, r * 0.55], [0.16, r, r], [h * 0.55, r * 0.55, r * 0.55], [h * 0.93, 0.14, 0.14], [h, 0.02, 0.02]], { seg: 12, rings: 7, capB: false }), leaf, { in: top, p: [0, y, 0], shade: fade(0, h * 0.7), ao: false });
  } else {
    m.add(warp(ball(1, 14, 9, 1.12, 0.98, 1.08), (v) => { if (v.y < 0) v.y *= 0.78; }), leaf, { in: top, p: [lean, 1.1, 0], shade: fade(-0.7, 0.6), ao: false });
    m.add(ball(1, 10, 7, 0.66, 0.56, 0.64), leaf, { in: top, p: [-0.58 * side, 0.5, 0.42], shade: fade(-0.45, 0.4), ao: false });
  }
  return m.done({ ao: 0.4 });
}
export default {
  id: 'tree', label: 'Tree', family: 'Scenery', size: [2.4, 4, 2.4], build, animate: first.animate,
  variants: [{ label: 'Round', opts: { kind: 'round' } }, { label: 'Tall', opts: { kind: 'tall' } }, { label: 'Blossom', opts: { kind: 'blossom', seed: 2 } }, { label: 'Autumn', opts: { kind: 'autumn', seed: 3 } }, { label: 'First round', opts: { kind: 'round', round: 1 } }],
  hitbox: first.hitbox,
  notes: 'One trunk and two smooth leaf lumps, in two flat colours. The versions change the colour, and the tall one swaps the lumps for two soft cones. The crown sways. The trunk is solid, and you can jump up through a round crown and stand on it.',
};
