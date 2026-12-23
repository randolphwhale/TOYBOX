import { Model, V3, THREE, extrude, tube, sstep, TAU } from '../worldkit.js';
// Latch: a padlock that remembers. The white lamp input shuts it, the one with the red collar opens it again.
import { logicBody, logicHitbox, setLit, LAMP, LOGIC } from './_p_logic.js';
const LOOP = 6, OPEN = 0.12, INK = 0x4a3b52;
export default {
  id: 'logic_latch', label: 'Latch box (set and reset)', family: 'Logic', size: [1.4, 0.6, 1.3],
  build(o = {}) {
    const m = new Model(), B = logicBody(m, { color: LOGIC.latch, inputs: 2, inColors: [null, 0xf0464f], invert: o.invert, spread: 0.92 });
    const hoop = m.node('hoop', [0, -0.1, 0.08], B.face);
    B.put(extrude([[-0.25, -0.2, 0.09], [0.25, -0.2, 0.09], [0.3, 0.17, 0.08], [-0.3, 0.17, 0.08]], 0.24, { bevel: 0.06, bseg: 1, steps: 2 }), { p: [0, -0.2, 0.03], tone: 0xffffff, ao: false });
    const key = new THREE.Shape(); key.moveTo(-0.075, -0.14); key.lineTo(-0.035, 0); key.absarc(0, 0.045, 0.075, -2, -1.14, true); key.lineTo(0.075, -0.14);
    B.put(new THREE.ShapeGeometry(key, 4), { p: [0, -0.2, 0.154], tone: INK, ao: false });
    m.add(tube([[-0.17, -0.04, 0], [-0.17, 0.16, 0], [0, 0.34, 0], [0.17, 0.16, 0], [0.17, -0.04, 0]], 0.065, 0.065, { seg: 6, rings: 8, caps: true, up: V3(0, 0, 1) }), LAMP.off(), { in: hoop, ao: false });
    return m.done({ ao: 0.35 });
  },
  // a = set input, b = reset input, on = what the latch remembers. With none given it plays a demo.
  animate(g, t, o = {}) {
    const free = o.a == null && o.b == null && o.on == null, q = ((t % LOOP) + LOOP) % LOOP, a = free ? q > 0.6 && q < 1.4 : !!o.a, b = free ? q > 3.6 && q < 4.4 : !!o.b;
    const shut = free ? sstep(0.6, 0.75, q) * (1 - sstep(3.6, 3.75, q)) : +(o.on ?? 0), on = shut > 0.5, hit = (k) => (k > 0 && k < 1 ? Math.exp(-6 * k) * Math.sin(k * TAU * 3) : 0), w = free ? hit(q - 0.7) + hit(q - 3.7) : 0;
    const h = g.getObjectByName('hoop'); h.position.y = -0.1 + OPEN * (1 - shut) + 0.05 * w;
    setLit(g, 'in0', a); setLit(g, 'in1', b); setLit(g, 'hoop', on); setLit(g, 'out0', on !== !!o.invert);
  },
  variants: [{ label: 'Open, output off', opts: { on: false } }, { label: 'Set arrives, snaps shut', opts: { a: true, on: true } }, { label: 'Set is gone, stays shut', opts: { on: true } }, { label: 'Reset arrives, opens', opts: { b: true, on: false } }, { label: 'Inverted, open', opts: { on: false, invert: true } }],
  hitbox: () => logicHitbox({ symbol: [0.62, 0.15, 0.8], cy: -0.02 }),
  notes: 'A padlock that remembers. A signal on the left shuts it and the arrow stays lit, even after the signal ends. A signal on the red side opens it again.',
};
