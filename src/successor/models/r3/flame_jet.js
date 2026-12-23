import { Model, THREE, M, TAU, lathe, smooth, sstep } from '../worldkit.js';
// Third round, calmer: a dark iron base with eight sides, a steel nozzle with a dark mouth, and one big red warning lamp. Nothing else.
import { steel } from './_hazards_metal.js';
import { addFlame, flicker, FLAME } from './_hazards_flame.js';
const HEIGHT = 3.5, MOUTH = 0.55, D = { iron: '#34375a', flame: FLAME }, LAMP = { r: 0.15, h: 0.27, at: 0.48, y: 0.3, turn: TAU / 8 };

// An eight-sided block from a side profile of [radius, y], a flat side to the front. Its upright corners are cut by a narrow bevel.
function octagon(rows, cut = 0.03) {
  const P = [], ring = (r) => Array.from({ length: 16 }, (_, i) => { const a = (i >> 1) / 8 * TAU, w = Math.max(0, r * Math.tan(TAU / 16) - cut) * (i % 2 ? 1 : -1), s = Math.sin(a), c = Math.cos(a); return [s * r + c * w, c * r - s * w]; });
  for (let j = 1; j < rows.length; j++) { const [r0, y0] = rows[j - 1], [r1, y1] = rows[j], A = ring(r0), B = ring(r1);
    for (let i = 0; i < 16; i++) { const k = (i + 1) % 16; for (const [q, y] of [[A[i], y0], [A[k], y0], [B[k], y1], [A[i], y0], [B[k], y1], [B[i], y1]]) P.push(q[0], y, q[1]); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); return smooth(g, 0.95);
}
function build(opts = {}) {
  const m = new Model(), h = opts.height ?? HEIGHT, c = { ...D, ...(opts.palette || {}) }, rig = m.node('machine'), paint = M(0xffffff, { kind: 'gloss', rim: 0.2, reflect: 0.03 });
  m.add(octagon([[0, 0], [0.7, 0], [0.645, 0.275], [0.62, 0.3], [0.3, 0.3]]), paint, { in: rig, tone: c.iron });
  const nozzle = lathe([[0.35, 0.29], [0.325, 0.55, 0.022], [0.25, 0.55, 0.018], [0.235, 0.47]], { seg: 20, steps: 1, cos: 0.9 }); nozzle.attributes.uv.array.fill(0); // clean steel: no brush marks
  m.add(nozzle, steel(), { in: rig });
  m.add(lathe([[0.236, 0.475], [0.2, 0.36], [0, 0.36]], { seg: 20 }), M(0x1c1620), { in: rig, ao: false, shadow: false });
  // the lamp stands on a slanted side, so it shows from the front and from both sides; the lit glass is a little larger than the unlit
  const p = [Math.sin(LAMP.turn) * LAMP.at, LAMP.y, Math.cos(LAMP.turn) * LAMP.at], dome = lathe([[LAMP.r, 0, 0], [LAMP.r, 0.13, 0.02], [LAMP.r * 0.72, 0.235, 0.03], [0, LAMP.h, 0]], { seg: 14, steps: 2, cos: 0.6 }), glow = m.node('lamp', p, rig);
  m.add(dome, paint, { in: rig, p, tone: 0xc4161e });
  m.add(dome, M(0xffffff, { kind: 'glow' }), { in: glow, s: 1.03, tone: 0xff4229, shade: (x, y) => 0.72 + 0.28 * sstep(0, 0.14, y), ao: false, shadow: false });
  addFlame(m, { p: [0, MOUTH, 0], r: 0.56, h: h + 0.18, full: 1, parent: rig, colour: c.flame });
  const g = m.done({ ao: 0.42 }), s = opts.state || 'on';
  g.getObjectByName('flame').userData.h = h; pose(g, { on: s === 'on' || s === 'timed', warn: s === 'warn', t: 0.6 }); return g;
}
// The one place that turns timer state into a look. grow 0..1 = how far the column has shot up; the warning is the same flame, small and coughing.
export function pose(group, { on, warn, grow = 1, t }) {
  const f = group.getObjectByName('flame'), H = f.userData.h, lit = !!on && grow > 0.01; f.visible = lit || !!warn;
  const cough = 0.24 + 0.07 * Math.sin(t / 2.4 * TAU * 9); on ? flicker(f, t, 0.6 + 0.4 * grow, grow) : flicker(f, t, 0.55, cough * HEIGHT / H);
  // the lamp blinks while it warns and stays lit while the fire is on
  group.getObjectByName('lamp').visible = warn && !on ? Math.floor(t / 0.15 + 1e-4) % 2 === 0 : !!on;
  // the whole burner rattles while it coughs and ducks under the kick when the fire shoots up (or cuts out)
  const y = on ? 1 - 0.09 * Math.sin(Math.PI * Math.min(1, grow)) : warn ? 1 + 0.022 * Math.sin(t / 2.4 * TAU * 27) : 1, x = 1 + (1 - y) * 0.35; group.getObjectByName('machine').scale.set(x, y, x);
}
export default {
  id: 'flame_jet', label: 'Flame Jet', family: 'Hazards', size: [1.4, 0.55, 1.4], build,
  animate(group, t, opts = {}) {
    group.getObjectByName('flame').userData.h = opts.height ?? HEIGHT;
    if (opts.state === 'timed') { const k = ((t % 4.8) + 4.8) % 4.8, on = k > 2.4, q = k - 2.4; // 2.4 s rest (last 0.6 s sputter), 2.4 s fire
      return pose(group, { on, warn: !on && k > 1.8, grow: on ? sstep(-0.04, 0.16, q) * (1 - sstep(2.2, 2.4, q)) : 0, t }); }
    const s = opts.state || 'on'; pose(group, { on: s === 'on', warn: s === 'warn', t });
  },
  palette: [{ key: 'iron', label: 'Base', design: D.iron }, { key: 'flame', label: 'Fire', design: D.flame }],
  variants: [{ label: 'On', opts: { state: 'on' } }, { label: 'Warning sputter', opts: { state: 'warn' } }, { label: 'Off', opts: { state: 'off' } }, { label: 'Timed loop', opts: { state: 'timed' } }],
  hitbox: (o = {}) => [
    { type: 'cylinder', size: [0.68, 0.3], pos: [0, 0, 0], note: 'base, solid' }, { type: 'cylinder', size: [0.35, 0.55], pos: [0, 0, 0], note: 'nozzle, solid, can be stood on while the fire is out' },
    { type: 'cylinder', size: [LAMP.r, LAMP.h], pos: [Math.sin(LAMP.turn) * LAMP.at, LAMP.y, Math.cos(LAMP.turn) * LAMP.at], note: 'warning lamp, solid' },
    ...((o.state || 'on') === 'on' ? [{ type: 'cylinder', size: [0.55, (o.height ?? HEIGHT) * 0.6], pos: [0, 0.55, 0], sensor: true, hurts: true, note: 'fire, only while it burns' }, { type: 'cylinder', size: [0.32, (o.height ?? HEIGHT) * 0.28], pos: [0, 0.55 + (o.height ?? HEIGHT) * 0.6, 0], sensor: true, hurts: true, note: 'its tip' }] : [])],
  blurb: 'A steel nozzle on a dark iron base. The red lamp blinks before it blows a tall flame.',
  notes: 'Three plain shapes, as on the old model: a dark iron base with eight sides, a steel nozzle, and one red warning lamp, now big enough to see from the game camera. It coughs a small flame first as a warning. The burner is solid and safe to stand on while the fire is out.',
};
