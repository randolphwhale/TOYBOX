// Second round, plain: two bowed honey boards with a fat mattress, a puffy quilt and one plump pillow between them.
// Nodes: `mattress` (pivot under the mattress, squash its scale y) and inside it `pillow`. opts: state 'made' | 'up', quilt 'moon' | 'rose' | 'lilac'.
import { Model, loft, extrude, rbox, turnUV, sstep } from '../worldkit.js';
import { plain, woodMat } from './_plain.js';
const QUILT = { moon: 0x4f8df5, rose: 0xff6f91, lilac: 0xa678f0 }, BASE = 0.12, PERIOD = 3;
// a board with a bowed head and rounded shoulders, standing on the floor
const board = (w, h, bow) => turnUV(extrude([[-w / 2 + 0.04, 0, 0], [w / 2 - 0.04, 0, 0], ...Array.from({ length: 5 }, (_, i) => { const x = 1 - i / 2; return [x * w / 2, h - bow * x * x, i % 4 ? 0 : 0.12]; })], 0.15, { bevel: 0.05, steps: 1, bseg: 1 }));
// puffy bedding: a fat rounded bar lying from z0 to z1, swelling in the middle, so mattress and quilt share one clean cross-section
const MID = 0.19, puffy = (hx, hy, z0, z1) => loft([[z0, hx * 0.93, hy * 0.84, 0, 4], [z0 + 0.06, hx * 0.985, hy * 0.97, 0, 4], [(z0 + z1) / 2, hx, hy * 1.04, 0, 4], [z1 - 0.06, hx * 0.985, hy * 0.97, 0, 4], [z1, hx * 0.93, hy * 0.84, 0, 4]], { seg: 16, rings: 4 }).rotateX(Math.PI / 2).translate(0, MID, 0);
function build({ state = 'made', quilt = 'moon' } = {}) {
  const m = new Model(), wood = woodMat(), white = plain(0xffffff), up = state === 'up';
  m.add(board(1.5, 1, 0.2), wood, { p: [0, 0, -0.925] }); m.add(board(1.5, 0.62, 0.12), wood, { p: [0, 0, 0.925] });
  m.add(turnUV(rbox(1.2, 0.16, 1.76, 0.03, { seg: 1 })), wood, { p: [0, 0.04, 0], shade: 0.85 });
  const bed = m.node('mattress', [0, BASE, 0]), front = 0.85, back = up ? 0.12 : -0.4;
  m.add(puffy(0.63, 0.165, -0.86, 0.86), white, { in: bed, ao: false, shade: (x, y) => 0.86 + 0.14 * sstep(0, 0.25, y) });
  m.add(puffy(0.71, 0.225, back, front), plain(QUILT[quilt] || QUILT.moon), { in: bed, ao: false, shade: (x, y) => 0.8 + 0.2 * sstep(0, 0.36, y) });
  const p = m.node('pillow', [0, 0.32, -0.62], bed, [0.2, up ? 0.22 : 0, 0]);
  m.add(loft([[0, 0.36, 0.14, 0, 3], [0.11, 0.48, 0.215, 0, 3], [0.21, 0.4, 0.16, 0, 2.6], [0.255, 0.18, 0.06, 0, 2]], { seg: 14, rings: 4, capA: false }), white, { in: p, ao: false, shade: (x, y) => 0.84 + 0.16 * sstep(0, 0.14, y) });
  return m.done({ ao: 0.35 });
}
export default {
  id: 'home_f_base_pine_bed', label: 'Pine Bed', family: 'Furniture', size: [1.5, 1, 2], build,
  animate(g, t) { // somebody lands on it: the bedding sinks, springs back and settles
    const k = ((t % PERIOD) + PERIOD) % PERIOD, q = k < 0.1 ? -0.3 * sstep(0, 0.1, k) : -0.3 * Math.exp(-4 * (k - 0.1)) * Math.cos(12 * (k - 0.1)) * (1 - sstep(1.8, 2.7, k));
    const b = g.getObjectByName('mattress'), p = g.getObjectByName('pillow'); if (b) b.scale.y = 1 + q; if (p) p.position.y = 0.32 + Math.max(0, q) * 0.5;
  },
  variants: [{ label: 'Blue, made', opts: {} }, { label: 'Blue, just got up', opts: { state: 'up' } }, { label: 'Rose', opts: { quilt: 'rose' } }, { label: 'Lilac', opts: { quilt: 'lilac' } }],
  hitbox: [
    { type: 'box', size: [1.4, 0.54, 1.7], pos: [0, 0, 0], bouncy: true, note: 'bedding: bounces Pip gently, a ground pound bounces him higher' },
    { type: 'box', size: [1.5, 0.95, 0.15], pos: [0, 0, -0.925], note: 'headboard' },
    { type: 'box', size: [1.5, 0.58, 0.15], pos: [0, 0, 0.925], note: 'footboard' },
  ],
  notes: 'Two bowed honey wood boards with a fat quilt and one plump pillow between them. The bedding sinks and springs back when somebody lands on it. The quilt lies flat when the bed is made and is pushed down when somebody has just got up.',
};
