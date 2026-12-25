// Push Block, second round: one plump painted block, a big four-way arrow on top, a fat pull ring on every side.
// Nodes: ringF / ringB / ringL / ringR (rotation.x 0 hanging, down to -1.1 when the hero pulls).
import { Model, ring, rectPts, sstep } from '../worldkit.js';
import { gold, SKY, WHITE } from './_plain.js';
import { BLOCK_W as W, BLOCK_H as H, slab, paintAll } from './_p_puzzle.js';
const BODY = 1.8, FACE = BODY / 2, SIDES = [['ringF', 0], ['ringR', Math.PI / 2], ['ringB', Math.PI], ['ringL', -Math.PI / 2]];
const quarter = [[0.12, 0.12], [0.12, 0.38], [0.29, 0.38], [0, 0.7], [-0.29, 0.38], [-0.12, 0.38]]; // one arrow of the cross
const cross = [0, 1, 2, 3].flatMap((i) => { const c = Math.cos(i * Math.PI / 2), s = Math.sin(i * Math.PI / 2); return quarter.map(([x, y]) => [x * c - y * s, x * s + y * c, 0.04]); });
export default {
  id: 'pz_block', label: 'Push Block', family: 'Puzzle', size: [2, 1.6, 2],
  build(opts = {}) {
    const m = new Model(), P = paintAll();
    m.add(slab(rectPts(BODY, BODY).map(([x, y]) => [x, y, 0.32]), H, { bevel: 0.2, steps: 2, bseg: 2, under: true }), P, { tone: SKY, shade: (x, y) => 0.8 + 0.2 * sstep(0, H * 0.7, y) });
    m.add(slab(cross, 0.1, { bevel: 0.035 }), P, { p: [0, H - 0.06, 0], tone: WHITE, ao: false });
    for (const [name, a] of SIDES) {
      const n = m.node(name, [Math.sin(a) * FACE, 0.98, Math.cos(a) * FACE]); n.rotation.set(0, a, 0, 'YXZ');
      m.add(ring(0, 0.26, 0.26, 0.085, 0.085, { rings: 11, seg: 5, n: 11 }).rotateX(Math.PI / 2), gold(), { in: n, p: [0, -0.2, 0] });
    }
    return m.done({ ao: 0.35 });
  },
  animate(g, t, opts = {}) { for (const [n] of SIDES) g.getObjectByName(n).rotation.x = opts.pulled && n === 'ringF' ? -1.05 + Math.sin(t * 7) * 0.05 : 0; },
  variants: [{ label: 'Resting', opts: {} }, { label: 'Ring pulled', opts: { pulled: true } }],
  hitbox: [{ type: 'box', size: [W, H, W], note: 'solid, stand on it, fills one 2 m cell' }],
  notes: 'A plump sky blue block. The big white arrow on top points all four ways because the block can go all four ways, and the fat gold ring on each side says it can be pulled as well as pushed. The ring swings up when Lad pulls it.',
};
