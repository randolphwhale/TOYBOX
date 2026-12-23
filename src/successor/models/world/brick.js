import { Model, rbox, clamp, sstep } from '../worldkit.js';
// Second round, plain: four fat toy bricks stacked crosswise into a cube. It breaks into exactly those four.
import { shine } from './_plain.js';
const WARM = 0xff6f55, PALE = 0xffdca6, FLY = 1.15, LOOP = 2.6;
const B = [[0, 0.25, 0.25, 0], [0, 0.25, -0.25, 0], [0.25, 0.75, 0, 1], [-0.25, 0.75, 0, 1]]; // two below along x, two above along z
const bar = (q) => rbox(1, 0.5 + q * 0.02, 0.5, 0.1, { seg: 1 }); // the upper two sink in a little, so no light shows between
function pose(g, u) { // u = seconds since the hit
  const f = clamp(u, 0, FLY), s = Math.max(0.001, 1 - sstep(FLY - 0.3, FLY, u));
  B.forEach(([x, y, z, q], i) => { const n = g.getObjectByName('piece' + i), v = y > 0.5 ? 3.4 : 2; n.position.set(x + Math.sign(x) * 1.6 * f, Math.max(0.26, y + v * f - 5 * f * f), z + Math.sign(z) * 1.6 * f); n.rotation.set(Math.sign(z) * 2.6 * f, q * Math.PI / 2 + (i % 2 ? 0.9 : -0.9) * f, -Math.sign(x) * 2.6 * f); n.scale.setScalar(s); n.visible = s > 0.002; });
}
export default {
  id: 'brick', label: 'Brick', family: 'Contraptions', size: [1, 1, 1],
  build(opts = {}) {
    const m = new Model(), [nx, ny] = opts.wall || [1, 1], broken = opts.state === 'broken', mats = [shine(PALE), shine(WARM)];
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) B.forEach(([x, y, z, q], k) => {
      if (broken) return m.add(bar(q), mats[q], { in: m.node('piece' + k), p: [0, -0.25, 0] });
      m.add(bar(q), mats[q], { p: [i - (nx - 1) / 2 + x, j + y - 0.25 - q * 0.02, z], r: [0, q * Math.PI / 2, 0] });
    });
    const g = m.done({ ao: broken ? 0 : 0.35 }); if (broken) pose(g, 0.35); return g;
  },
  animate(g, t, opts = {}) { if (opts.state === 'broken') pose(g, ((t % LOOP) + LOOP) % LOOP - 0.15); },
  variants: [{ label: 'Whole', opts: {} }, { label: 'Broken', opts: { state: 'broken' } }, { label: 'Wall, 3 x 2', opts: { wall: [3, 2] } }],
  hitbox: (opts = {}) => (opts.state === 'broken' ? [] : [{ type: 'box', size: [...(opts.wall || [1, 1]), 1], note: 'solid until it breaks' }]),
  notes: 'Four fat, shiny toy bricks stacked crosswise into a cube. A ground pound sends exactly those four flying. Rows and walls stack neatly, in coral and cream bands.',
};
