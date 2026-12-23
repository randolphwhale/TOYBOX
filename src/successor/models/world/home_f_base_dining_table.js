import { Model, lathe, extrude, turnUV, shiftUV, sstep } from '../worldkit.js';
// Second round, plain: a thick bowed top on four fat turned legs, one bright runner. The wood is flat at exactly 0.78 m.
import { boardMat, woodMat, plain, RED, BLUE } from './_plain.js';
const W = 1.5, H = 0.78, D = 1, T = 0.13, LX = 0.54, LZ = 0.32, RW = 0.56;
// side view of the cloth: across the top, over both ends, a small flare at the hem
const E = W / 2, HALF = [[E - 0.14, H - 0.03], [E - 0.08, H - 0.07], [E - 0.08, H - 0.31], [E + 0.015, H - 0.31], [E - 0.006, H - 0.16], [E - 0.01, H - 0.045], [E - 0.065, H + 0.014]]; // inside, hem, outside
const cloth = () => extrude([...HALF, ...HALF.map(([x, y]) => [-x, y]).reverse()], RW, { bevel: 0.01, bseg: 1, round: 0 });
function slab() { // rounded corners and gently bowed sides; the seams fall under the cloth, not along the edge
  const o = [], c = 0.13, hw = W / 2 - 0.02, hd = D / 2, b = 0.03;
  for (const [x, y, r] of [[-hw + b, -hd + b, c], [0, -hd, 0], [hw - b, -hd + b, c], [hw, 0, 0], [hw - b, hd - b, c], [0, hd, 0], [-hw + b, hd - b, c], [-hw, 0, 0]]) o.push([x, y, r]);
  return shiftUV(turnUV(extrude(o, T, { bevel: 0.04, bseg: 1, steps: 2 })), 0.25, 0).rotateX(-Math.PI / 2);
}
export default {
  id: 'home_f_base_dining_table', label: 'Dining Table', family: 'Furniture', size: [W, H, D],
  build(opts = {}) {
    const m = new Model();
    m.add(slab(), boardMat(), { p: [0, H - T / 2, 0] });
    for (const x of [-1, 1]) for (const z of [-1, 1]) m.add(lathe([[0, 0], [0.07, 0], [0.092, 0.04], [0.088, 0.09], [0.06, 0.17], [0.1, 0.42], [0.105, H - T + 0.02]], { seg: 8, fillet: 0, cos: 0 }), woodMat(), { p: [x * LX, 0, z * LZ], shade: (a, y) => 1 - 0.18 * sstep(0.4, 0.65, y) });
    if (opts.runner !== false) m.add(cloth(), plain(opts.color ?? RED), { ao: false });
    return m.done({ ao: 0.35 });
  },
  variants: [{ label: 'Red runner', opts: { runner: true, color: RED } }, { label: 'Blue runner', opts: { runner: true, color: BLUE } }, { label: 'Bare wood', opts: { runner: false } }],
  hitbox: [
    { type: 'box', size: [W, T, D], pos: [0, H - T, 0], note: 'top, flat at 0.78 m' },
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => ({ type: 'box', size: [0.19, H - T, 0.19], pos: [x * LX, 0, z * LZ], note: 'leg' })),
  ],
  notes: 'A thick wooden table on four fat turned legs, with one bright cloth runner over both ends. The top is flat, so things stand on it, and it can also be plain wood without the runner. The top and legs are solid.',
};
