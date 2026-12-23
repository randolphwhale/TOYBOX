import { Model, TAU, lathe, shiftUV, tube, clamp, sstep } from '../worldkit.js';
// Second round, plain: three fat splayed legs, a round wooden seat, one plump cushion. Node: `cushion` (pivot on the seat, squash its scale y).
import { shine, woodMat, RED, BLUE, GRAPE } from './_plain.js';
const LOOK = { rose: RED, moon: BLUE, lilac: GRAPE }, SEAT = 0.37;
export default {
  id: 'home_f_base_stool', label: 'Stool', family: 'Furniture', size: [0.5, 0.6, 0.5],
  build(opts = {}) {
    const m = new Model(), wood = woodMat();
    for (let i = 0; i < 3; i++) m.add(tube([[0, 0.012, 0.2], [0, SEAT - 0.03, 0.095]], (v) => 0.046 + 0.018 * v, undefined, { seg: 6, rings: 1 }), wood, { r: [0, i / 3 * TAU + Math.PI / 3, 0] });
    m.add(shiftUV(lathe([[0, SEAT - 0.08], [0.19, SEAT - 0.08], [0.24, SEAT - 0.02], [0.2, SEAT], [0.1, SEAT]], { seg: 12, fillet: 0, cos: 0.6 }), 0, 0.84), wood); // shifted to a calm stretch of the grain
    const c = m.node('cushion', [0, SEAT, 0]);
    m.add(lathe([[0.18, 0], [0.235, 0.045], [0.243, 0.105], [0.205, 0.17], [0.12, 0.214], [0, 0.23]], { seg: 12, fillet: 0, cos: -1 }), shine(LOOK[opts.color] || LOOK.rose), { in: c, ao: false, shade: (x, y) => 0.78 + 0.22 * sstep(0, 0.12, y) });
    return m.done({ ao: 0.35 });
  },
  animate(g, t) { // somebody lands on it every 2.6 s
    const p = ((t % 2.6) + 2.6) % 2.6, q = Math.max(0, p - 0.1), k = -sstep(0, 0.1, p) * Math.exp(-4.2 * q) * Math.cos(12 * q) * (1 - sstep(1.8, 2.5, p)), c = g.getObjectByName('cushion');
    if (c) c.scale.set(1 - k * 0.12, clamp(1 + k * 0.45, 0.4, 1.4), 1 - k * 0.12);
  },
  variants: [{ label: 'Red cushion', opts: { color: 'rose' } }, { label: 'Blue cushion', opts: { color: 'moon' } }, { label: 'Purple cushion', opts: { color: 'lilac' } }],
  hitbox: [
    { type: 'cylinder', size: [0.23, SEAT], pos: [0, 0, 0], note: 'legs and seat' },
    { type: 'cylinder', size: [0.24, 0.23], pos: [0, SEAT, 0], bouncy: true, note: 'cushion, a small bounce' },
  ],
  notes: 'Three stout wooden legs, a round seat and one plump cushion. The cushion squashes and gives a small bounce when Pip lands on it. It comes in three colours.',
};
