import { Model, lathe, extrude, warp, clamp, sstep } from '../worldkit.js';
// Second round, plain: one big scroll lying open on a sloping wooden stand, with a green island and a red cross.
import { woodMat, plain, shine, RED, GREEN } from './_plain.js';
const TILT = 0.62, HUB = [0, 1.2, 0], W = 2.1, D = 1.3, PAPER = 0xfff0cc, SPOT = [0.42, -0.14];
const ISLE = [[-0.78, 0.08], [-0.66, 0.36], [-0.3, 0.3], [-0.08, 0.42], [0.4, 0.4], [0.76, 0.2], [0.7, -0.16], [0.3, -0.42], [0.08, -0.26], [-0.26, -0.4], [-0.62, -0.3]].reverse();
const CROSS = [[0, 0.09], [0.15, 0.24], [0.24, 0.15], [0.09, 0], [0.24, -0.15], [0.15, -0.24], [0, -0.09], [-0.15, -0.24], [-0.24, -0.15], [-0.09, 0], [-0.24, 0.15], [-0.15, 0.24]].reverse();
function build(opts = {}) {
  const m = new Model(), T = m.node('table', HUB, undefined, [TILT, 0, 0]), I = { in: T, ao: false }, lie = (o, d) => extrude(o, d, { bevel: 0.015, round: 0.09, steps: 2, bseg: 1 }).rotateX(-Math.PI / 2);
  m.add(warp(lathe([[0, 0], [0.78, 0], [0.74, 0.16], [0.34, 0.42], [0.27, 0.7], [0.46, 1.14], [0, 1.14]], { seg: 12, fillet: 0.08, steps: 1, cos: 0 }), (v) => { v.y -= v.z * Math.tan(TILT) * sstep(0.7, 1.14, v.y); }, 0), woodMat()); // its top is cut to the slope
  // the scroll in one piece, seen from the side: a thick sheet, its ends rolled up at the top and the bottom
  m.add(extrude([[-W / 2, -D / 2], [W / 2, -D / 2], [W / 2, D / 2], [-W / 2, D / 2]], 0.14, { bevel: 0.03, round: 0.02, steps: 1, bseg: 1 }).rotateX(-Math.PI / 2), plain(PAPER, { glow: 0.2 }), I);
  for (const s of [-1, 1]) m.add(lathe([[0, -W / 2 - 0.12], [0.17, -W / 2 - 0.12], [0.17, W / 2 + 0.12], [0, W / 2 + 0.12]], { seg: 10, fillet: 0.05, steps: 1, cos: 0.3 }).rotateZ(Math.PI / 2), plain(0xffdc9c, { glow: 0.16 }), { ...I, p: [0, 0.08, s * (D / 2 + 0.02)] });
  m.add(lie(ISLE, 0.08), shine(GREEN), { in: m.node('ink', [0, 0.085, 0], T), ao: false, shadow: false });
  m.add(lie(CROSS, 0.08), shine(RED), { in: m.node('mark', [SPOT[0], 0.15, SPOT[1]], T), ao: false, shadow: false });
  const g = m.done({ ao: 0.35 }); pose(g, 0, opts); return g;
}
function pose(g, t, opts = {}) {
  const st = opts.state || 'done', c = t % 4, ink = g.getObjectByName('ink'), x = g.getObjectByName('mark'), pop = (a, b) => { const k = clamp((c - a) / (b - a)); return k * (1 + 0.5 * Math.sin(k * Math.PI) * (1 - k * 0.4)); };
  const a = opts.fill ?? (st === 'blank' ? 0 : st === 'done' ? 1 : pop(0.4, 0.8)), b = st === 'blank' ? 0 : st === 'done' ? 1 : pop(1.1, 1.4); // the island pops up, then the cross stamps down
  ink.visible = a > 0.001; ink.scale.set(Math.max(a, 0.001), clamp(a, 0.2, 1), Math.max(a, 0.001)); x.visible = b > 0.001; x.scale.setScalar(Math.max(0.001, st === 'done' ? 1 + 0.09 * Math.sin(t * Math.PI) : b)); x.position.y = 0.15 + (st === 'filling' ? 0.5 * (1 - sstep(1.1, 1.35, c)) : 0);
}
export default {
  id: 'mv_map_station', label: 'Map Lectern', family: 'Pets, quests and exploration', size: [3.4, 3.2, 3.4], build, animate: pose,
  variants: [{ label: 'Map copied', opts: { state: 'done' } }, { label: 'Filling in', opts: { state: 'filling' } }, { label: 'Not read yet', opts: { state: 'blank' } }],
  hitbox: [{ type: 'cylinder', size: [0.76, 0.2], pos: [0, 0, 0], note: 'foot' }, { type: 'cylinder', size: [0.42, 1], pos: [0, 0.2, 0], note: 'stand' }, { type: 'box', size: [2.34, 0.3, 1.62], pos: [0, 1.07, -0.08], rot: [TILT, 0, 0], note: 'the scroll' }],
  notes: 'One big scroll lying open on a wooden stand, tipped towards you. It is blank until Lad reads it. Then a green island pops up and a red cross stamps down on it.',
};
