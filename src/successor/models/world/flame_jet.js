// Flame jet: a plump cast-iron trumpet bolted to the floor that blows a tall column of fire on a timer.
import { Model, M, THREE, TAU, mats, lathe, loft, ring, ball, sstep, mix } from '../worldkit.js';
import { addFire, animateFire, FIRE_LOOP } from './_fire.js';

const MOUTH = 0.5, HEIGHT = 3.5, IRON = 0x7488b8, N = 6;
const paintBy = (g, fn) => { const p = g.attributes.position, c = new Float32Array(p.count * 3), q = new THREE.Color(); for (let i = 0; i < p.count; i++) { q.copy(fn(p.getX(i), p.getY(i), p.getZ(i))); c.set([q.r, q.g, q.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };

function build(opts = {}) {
  const m = new Model(), state = opts.state || 'on', h = opts.height ?? HEIGHT, iron = M(0xffffff, { kind: 'metal', tex: 'metal', reflect: 0.25 }), dark = mats.iron(0x4d5a86), brass = mats.brass();
  // floor plate, softly six-lobed so each bolt sits on its own ear
  m.add(loft([[0, 0.64, 0.64], [0.03, 0.67, 0.67], [0.08, 0.67, 0.67], [0.11, 0.62, 0.62]], { seg: 42, rings: 5, capA: false, f: (u) => 1 + 0.055 * Math.cos((u * N + 0.5) * TAU) }), dark);
  for (let i = 0; i < N; i++) { const a = (i + 0.5) / N * TAU; m.add(ball(0.075, 8, 5, 1, 0.75, 1), brass, { p: [Math.sin(a) * 0.615, 0.11, Math.cos(a) * 0.615] }); }
  // body: fat belly, pinched neck, flared lip; the iron is blushed by the heat towards the mouth
  const cool = new THREE.Color(IRON), hot = new THREE.Color(0xff6a1c), c = new THREE.Color();
  const body = lathe([[0.46, 0.08], [0.55, 0.13, 0.06], [0.53, 0.25, 0.08], [0.35, 0.325, 0.05], [0.37, 0.4, 0.05], [0.53, 0.435, 0.04], [0.57, 0.51, 0.04], [0.52, 0.56, 0.035], [0.43, 0.55, 0.04], [0.36, 0.42, 0.04], [0.31, 0.28]], { seg: 26, steps: 2, cos: 0.2 });
  m.add(paintBy(body, (x, y) => c.copy(cool).lerp(hot, sstep(0.36, 0.52, y) * 0.9)), iron);
  m.add(ring(0.345, 0.405, 0.405, 0.05, 0.045, { rings: 20, seg: 6 }), brass);
  const glow = m.node('heat'); m.add(ring(0.495, 0.4, 0.4, 0.04, 0.035, { rings: 24, seg: 6 }), mats.glow(0xffffff), { in: glow, tone: 0xffa01e, ao: false });
  m.add(paintBy(lathe([[0.4, 0.525], [0.352, 0.44, 0.04], [0.29, 0.32, 0.06], [0, 0.32]], { seg: 24, steps: 2 }), (x, y) => c.set(0xffd23a).lerp(cool.set(0xff5a12), sstep(0.32, 0.5, y))), mats.glow(0xffffff), { in: glow, ao: false }); // the throat fills with light
  m.add(lathe([[0.34, 0.3], [0, 0.3]], { seg: 20 }), M(0x3a2b45));
  addFire(m, 'column', { name: 'flame', p: [0, MOUTH - 0.05, 0], r: 0.6, h: (h + 0.05) * 1.02, detail: 0.85 });
  addFire(m, 'small', { name: 'sputter', detail: 0.8, p: [0, MOUTH - 0.08, 0], r: 0.4, h: 1 });
  const g = m.done(); pose(g, { on: state === 'on', warn: state === 'warn', grow: 1, t: 0.6 }); return g;
}
// The one place that turns timer state into a look. grow 0..1 = how far the column has shot up.
export function pose(group, { on, warn, grow = 1, t }) {
  const flame = group.getObjectByName('flame'), sp = group.getObjectByName('sputter'), heat = group.getObjectByName('heat'), w = t / FIRE_LOOP * TAU;
  flame.visible = !!on && grow > 0.01; flame.scale.set(mix(0.6, 1, grow), Math.max(0.01, grow), mix(0.6, 1, grow));
  const beat = 0.5 + 0.5 * Math.sin(w * 6), cough = 0.8 + 0.3 * beat + 0.12 * Math.sin(w * 11);
  sp.visible = !!warn && !on; sp.scale.set(0.8 + cough * 0.2, cough, 0.8 + cough * 0.2);
  heat.visible = !!on || (!!warn && beat > 0.25);
  animateFire(group, t);
}
export default {
  id: 'flame_jet', label: 'Flame Jet', family: 'Hazards', size: [1.4, 0.55, 1.4],
  build,
  animate(group, t, opts = {}) {
    if (opts.state === 'timed') { const k = ((t % 4.8) + 4.8) % 4.8; // 2.4 s rest (last 0.6 s sputter), 2.4 s fire
      const on = k > 2.4, q = k - 2.4; return pose(group, { on, warn: k > 1.8, grow: on ? sstep(-0.04, 0.16, q) * (1 - sstep(2.2, 2.4, q)) : 0, t }); }
    const s = opts.state || 'on'; pose(group, { on: s === 'on', warn: s === 'warn', t });
  },
  variants: [{ label: 'On', opts: { state: 'on' } }, { label: 'Warning sputter', opts: { state: 'warn' } }, { label: 'Off', opts: { state: 'off' } }, { label: 'Timed loop', opts: { state: 'timed' } }],
  hitbox: (o = {}) => [
    { type: 'cylinder', size: [0.68, 0.14], note: 'floor plate, solid' }, { type: 'cylinder', size: [0.56, 0.56], note: 'nozzle, solid, can be stood on while the fire is out' },
    ...((o.state || 'on') === 'on' ? [{ type: 'cylinder', size: [0.55, o.height ?? HEIGHT], pos: [0, 0.56, 0], sensor: true, hurts: true, note: 'fire, only while it burns' }] : [])],
  notes: 'A plump iron trumpet bolted to the floor, its lip blushed by the heat. It coughs a small flame and blinks its hot ring as a warning, then blows a tall upright column of fire, with tongues peeling off evenly on every side. The nozzle is solid and safe to stand on when the fire is out; the column hurts.',
};
