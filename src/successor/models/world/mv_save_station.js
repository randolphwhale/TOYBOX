import { Model, V3, TAU, skinGrid, smooth, heartPts, ring } from '../worldkit.js';
// Second round, plain: a giant square lantern, taller than Pip, lit from inside, with a plump red heart on every side.
import { gold, plain, shine } from './_plain.js';
import { outline, sweep } from './_p_sideland.js';
const MID = 1.42, FACE = 0.92, LOOK = { asleep: [0.62, 0xff9db8, 0xb9c8f2, 0.12], awake: [1, 0xff3f55, 0xffee9c, 0.5], saving: [1.08, 0xff3f55, 0xfff6b8, 0.75] }; // heart size, heart, lamp, its glow
const look = (o = {}) => LOOK[o.state] || LOOK.awake, OUT = heartPts(1.16, 16);
const heart = (k) => smooth(skinGrid(16, 4, (u, v) => { const a = v * Math.PI / 2, q = OUT[Math.round(u * 16) % 16], c = Math.max(0.001, Math.cos(a)) ** 0.8, e = 0.75 * v, l = Math.hypot(...q) || 1, f = 1 - e + e * 0.42 / l; return V3(q[0] * k * c * f, q[1] * k * c * f, -0.08 + Math.sin(a) * 0.26); }), -1); // rounder towards the middle, so it is plump and not cut like a gem
function build(opts = {}) {
  const m = new Model(), G = gold(), [k, red, lamp, glow] = look(opts), sq = (w, r, prof, o) => sweep(outline(w, w, r), () => prof, { cos: -0.2, ...o });
  m.add(sq(2.3, 0.4, [[-0.04, 0], [0, 0.08], [-0.02, 0.2], [-0.34, 0.44]]), G);
  m.add(sweep(outline(1.6, 1.6, 0.24), () => [[-0.06, 0.4], [0.09, 1.0], [0.12, 1.5], [0.02, 2.44]], { cos: -0.2, lid: false }), plain(lamp, { glow }), { in: m.node('lamp'), ao: false, shade: (x, y) => 0.9 + 0.14 * Math.min(1, y / 1.4) });
  const h = m.node('heart', [0, MID, 0]); for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; m.add(heart(k), shine(red, { glow: 0.3 }), { in: h, p: [Math.sin(a) * FACE, 0, Math.cos(a) * FACE], r: [0, a, 0], ao: false }); }
  const cap = m.node('cap', [0, 2.4, 0]);
  m.add(sq(2.16, 0.36, [[-0.06, 0], [0, 0.08], [-0.03, 0.18], [0, 0.36, 0.66], [0, 0.5, 0.36], [0, 0.66, 0.16]], { floor: true }), G, { in: cap });
  m.add(ring(0, 0.27, 0.27, 0.09, 0.09, { n: 10, seg: 6, rings: 12 }).rotateX(Math.PI / 2), G, { in: cap, p: [0, 0.88, 0] });
  const g = m.done({ ao: 0.3 }); pose(g, 0.4, opts); return g;
}
function pose(g, t, opts = {}) {
  const st = opts.state || 'awake', h = g.getObjectByName('heart'), cap = g.getObjectByName('cap'), l = g.getObjectByName('lamp'); if (!h) return;
  if (st === 'asleep') { l.scale.set(1, 1, 1); h.scale.setScalar(1 + 0.012 * Math.sin(t * TAU / 4)); cap.position.y = 2.4; return; }
  const T = st === 'saving' ? 0.8 : 1.6, u = (t % T) / T, b = Math.exp(-u * 6) * Math.sin(Math.min(1, u * 5) * Math.PI), k = st === 'saving' ? 1 : 0.45; // one beat
  h.scale.setScalar(1 + 0.32 * k * b); l.scale.set(1 + 0.14 * k * b, 1, 1 + 0.14 * k * b); cap.position.y = 2.4 + (st === 'saving' ? 0.4 * b : 0); // the lid hops with every beat while it saves
}
export default {
  id: 'mv_save_station', label: 'Save Lantern', family: 'Pets, quests and exploration', size: [3.4, 4.1, 3.4], build, animate: pose,
  variants: [{ label: 'Awake (you are near)', opts: { state: 'awake' } }, { label: 'Asleep', opts: { state: 'asleep' } }, { label: 'Saving and healing', opts: { state: 'saving' } }],
  hitbox: [{ type: 'box', size: [2.26, 0.3, 2.26], pos: [0, 0, 0], note: 'foot, low enough to hop on' }, { type: 'box', size: [1.8, 2.1, 1.8], pos: [0, 0.3, 0], note: 'lamp' }, { type: 'box', size: [2.1, 0.35, 2.1], pos: [0, 2.4, 0], note: 'lid' }],
  notes: 'A giant square lantern with a plump red heart on every side. It sleeps blue with small pale hearts until Pip comes near, then it lights up and the hearts beat. While it saves, the lid hops with every beat.',
};
