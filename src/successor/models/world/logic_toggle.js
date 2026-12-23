import { Model, extrude, lathe, sstep } from '../worldkit.js';
// Toggle: one big slide switch. Every signal pushes the knob across to the other side.
import { logicBody, logicHitbox, setLit, LAMP, LOGIC } from './_p_logic.js';
const BOX = { w: 1.2, d: 0.94, inputs: 1 }, LOOP = 4.8, X = 0.2;
export default {
  id: 'logic_toggle', label: 'Toggle box (flip-flop)', family: 'Logic', size: [1.3, 0.6, 1.2],
  build(o = {}) {
    const m = new Model(), B = logicBody(m, { ...BOX, color: LOGIC.toggle, invert: o.invert }), pill = (w, h) => Array.from({ length: 14 }, (_, i) => { const a = (i < 7 ? i : i - 1) / 6 * Math.PI - Math.PI / 2; return [(i < 7 ? 1 : -1) * (w - h) + Math.cos(a) * h, Math.sin(a) * h, 0]; });
    const at = [0, B.cy, 0.02];
    B.put(extrude(pill(0.45, 0.23), 0.16, { bevel: 0.04, bseg: 1, holes: [pill(0.37, 0.15)] }), { p: at, tone: 0xffffff, ao: false });
    B.put(extrude(pill(0.4, 0.18), 0.06, { bevel: 0 }), { p: at, tone: 0x2b4f86, ao: false });
    m.add(lathe([[0.16, 0], [0.175, 0.1], [0.14, 0.16], [0, 0.18]], { seg: 14, fillet: 0.04, steps: 1, cos: 0.1 }), LAMP.off(), { in: m.node('knob', [-X, B.cy, 0.05], B.face), r: [Math.PI / 2, 0, 0], ao: false });
    return m.done({ ao: 0.35 });
  },
  // a = input, on = which side the knob is on (0..1 while it slides). With none given it plays a demo.
  animate(g, t, o = {}) {
    const free = o.a == null && o.on == null, q = ((t % LOOP) + LOOP) % LOOP, half = LOOP / 2, k = q % half, f = sstep(0.6, 0.8, k), v = free ? (q < half ? f : 1 - f) : +(o.on ?? 0), n = g.getObjectByName('knob'), w = free ? Math.sin(Math.PI * f) : 0;
    n.position.x = -X + 2 * X * v; n.scale.set(1 + 0.25 * w, 1 - 0.12 * w, 1);
    setLit(g, 'in0', free ? k > 0.55 && k < 1.2 : !!o.a); setLit(g, 'knob', v > 0.5); setLit(g, 'out0', v > 0.5 !== !!o.invert);
  },
  variants: [{ label: 'Off', opts: { on: false } }, { label: 'First signal, slides on', opts: { a: true, on: true } }, { label: 'Signal is gone, stays on', opts: { on: true } }, { label: 'Next signal, slides back', opts: { a: true, on: false } }, { label: 'Inverted, off', opts: { on: false, invert: true } }],
  hitbox: () => logicHitbox({ ...BOX, symbol: [0.9, 0.12, 0.46], cy: -0.12 }),
  notes: 'One big slide switch. Every signal pushes the knob across to the other side, and it stays there. Yellow on the right means on.',
};
