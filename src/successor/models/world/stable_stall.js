import { Model, M, TAU, extrude, smooth, rbox, heartPts, sstep } from '../worldkit.js';
// Second round, plain: a red barn stall under one fat straw roof, with a big horseshoe that holds three hearts.
import { boardMat, shine, steel } from './_plain.js';
import { roof } from './_p_race.js';
const F = 0.12, STRAW = 0xffd052, TOP = [[-2.5, 2.5, 0], [-1.72, 3.42, 0.2], [0, 4, 0.3], [1.72, 3.42, 0.2], [2.5, 2.5, 0]], R = 0.62;
const under = (x) => (Math.abs(x) < 1.6 ? 3.62 - 0.34 * Math.abs(x) : 3.076 - 1.18 * (Math.abs(x) - 1.6));
const HEARTS = [[-R, 0.02, 0.35], [0, -R, 0], [R, 0.02, -0.35]];
// a ribbon along a U whose arms lean in at the top
const shoe = () => {
  const c = Array.from({ length: 11 }, (_, i) => { const a = (i / 10 - 0.5) * 3.5; return [Math.sin(a) * R, -Math.cos(a) * R]; }); c.unshift([-0.42, 0.62]); c.push([0.42, 0.62]);
  const side = (w) => c.map((q, i) => { const a = c[Math.max(0, i - 1)], b = c[Math.min(c.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [q[0] + (b[1] - a[1]) / l * w, q[1] - (b[0] - a[0]) / l * w, 0]; });
  return extrude([...side(0.2), ...side(-0.2).reverse()], 0.26, { bevel: 0.08, bseg: 1 });
};
export default {
  id: 'stable_stall', label: 'Stable Stall', family: 'Racing', size: [5, 3.9, 4.2],
  build(opts = {}) {
    const m = new Model(), straw = shine(STRAW), iron = steel(), wood = boardMat(0xffa08e), soft = (x, y) => 1.02 + 0.2 * sstep(0, 1.6, y);
    m.add(rbox(4.1, F, 3.2, 0.05, { seg: 1 }), straw, { p: [0, 0, 0.1] });
    m.add(extrude([[-2.1, 0, 0], [2.1, 0, 0], ...[2.1, 1.6, 0, -1.6, -2.1].map((x) => [x, under(x) + 0.05, 0])], 0.2, { bevel: 0.05, bseg: 1 }), wood, { p: [0, 0, -1.6], shade: soft });
    for (const s of [-1, 1]) {
      m.add(extrude([[-1.6, 0, 0], [1.6, 0, 0], [1.6, 1.6, 0], [-1.6, 1.6, 0]], 0.22, { bevel: 0.06, bseg: 1 }).rotateY(Math.PI / 2), wood, { p: [s * 2.1, 0, 0], shade: soft });
      m.add(rbox(0.32, 2.75, 0.32, 0.08, { seg: 1 }), iron, { p: [s * 2.1, 0, 1.55] });
    }
    m.add(roof(TOP, 0.42, 3.9, 0.15), straw);
    m.add(shoe(), iron, { p: [0, 3.18, 2.05], ao: false });
    HEARTS.forEach(([x, y, a], i) => m.add(extrude(heartPts(0.46, 14), 0.14, { bevel: 0.05, bseg: 1 }), M(opts.stall === 'empty' ? 0xa9a3c4 : 0xff4d86, { kind: 'glow' }), { in: m.node('stallHeart' + i, [x, 3.18 + y, 2.2], m.root, [0, 0, a]), ao: false, shadow: false, shade: (X, Y, Z, nx, ny) => 0.9 + 0.1 * ny }));
    return m.done({ ao: 0.4 });
  },
  animate(g, t, opts = {}) { for (let i = 0; i < 3; i++) g.getObjectByName('stallHeart' + i).scale.setScalar(opts.stall === 'empty' ? 0.85 : 1 + 0.16 * Math.max(0, Math.sin(t * TAU / 2.4 - i * 0.7)) ** 3); },
  variants: [{ label: 'Three mounts', opts: {} }, { label: 'Empty stall', opts: { stall: 'empty' } }],
  hitbox: [
    { type: 'box', size: [4.3, F, 3.3], pos: [0, 0, 0], note: 'straw floor' }, { type: 'box', size: [4.2, 3, 0.2], pos: [0, 0, -1.6], note: 'back wall' },
    ...[-1, 1].map((s) => ({ type: 'box', size: [0.24, 1.6, 3.2], pos: [s * 2.1, 0, 0], note: 'low side wall' })), ...[-1, 1].map((s) => ({ type: 'box', size: [0.32, 2.75, 0.32], pos: [s * 2.1, 0, 1.55], note: 'front post' })),
    ...[-1, 1].map((s) => ({ type: 'box', size: [1.8, 0.4, 3.9], pos: [s * 0.8, 3.33, 0], rot: [0, 0, -s * 0.33], note: 'roof, can be stood on' })), ...[-1, 1].map((s) => ({ type: 'box', size: [1.2, 0.42, 3.9], pos: [s * 1.95, 2.62, 0], rot: [0, 0, -s * 0.87], note: 'steep side of the roof' })),
  ],
  notes: 'A red barn stall under one fat straw-yellow roof. The big horseshoe says horses, and its three hearts are the bonds of the mounts kept here: they glow and beat when taken. The front is wide open to ride in. Walls, posts and roof are solid.',
};
