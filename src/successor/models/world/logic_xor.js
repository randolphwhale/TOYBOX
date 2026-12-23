import { Model, tube, extrude, ball } from '../worldkit.js';
// XOR: a seesaw. One lit ball tips it and the signal goes on; two lit balls balance and nothing happens.
import { logicBody, logicHitbox, signals, applySignals, LAMP, LOGIC, toy } from './_p_logic.js';
const count = (o) => (o.inputs === 3 || o.c != null ? 3 : 2), TIP = 0.2, PIV = 0.17, odd = (v) => v.filter(Boolean).length % 2 === 1;
export default {
  id: 'logic_xor', label: 'XOR box', family: 'Logic', size: [1.4, 0.6, 1.3],
  build(o = {}) {
    const n = count(o), m = new Model(), B = logicBody(m, { color: LOGIC.xor, inputs: 0, invert: o.invert });
    const hump = [[-0.24, -0.06, 0.03], [0.24, -0.06, 0.03], [0.05, PIV, 0.05], [-0.05, PIV, 0.05]], up = [Math.PI / 2, 0, 0];
    B.put(extrude(hump, 0.36, { bevel: 0.04, steps: 2, bseg: 1 }), { r: up, tone: 0xffffff });
    const beam = m.node('beam', [0, 0, PIV], B.face, up);
    m.add(tube([[-0.56, 0.05, 0], [-0.25, 0, 0], [0.25, 0, 0], [0.56, 0.05, 0]], 0.17, 0.05, { seg: 8, rings: 6, square: 4 }), toy(), { in: beam, tone: 0xffffff, ao: false });
    (n === 3 ? [-0.4, 0, 0.4] : [-0.4, 0.4]).forEach((x, i) => m.add(ball(0.16, 12, 8), LAMP.off(), { in: m.node('in' + i, [x, 0.17, 0], beam), ao: false }));
    return m.done({ ao: 0.35 });
  },
  animate(g, t, o = {}) {
    const n = count(o), s = signals(t, o, { inputs: n, fn: odd }); applySignals(g, s);
    const v = s.in, side = v[n - 1] - v[0]; // the middle ball of three sits on the hump and tips nothing by itself
    g.getObjectByName('beam').rotation.set(Math.PI / 2, 0, -TIP * side * (s.since < 1.2 ? 1 + 0.35 * Math.exp(-5 * s.since) * Math.sin(16 * s.since) : 1));
  },
  variants: [{ label: 'Both off', opts: { a: false, b: false } }, { label: 'One on', opts: { a: true, b: false } }, { label: 'Both on', opts: { a: true, b: true } }, { label: 'Three inputs, one on', opts: { a: false, b: false, c: true } }, { label: 'Inverted, both off', opts: { a: false, b: false, invert: true } }],
  hitbox: () => logicHitbox({ symbol: [1.15, 0.45, 0.36] }),
  notes: 'A seesaw with two balls. One lit ball tips it and lights the arrow. Two lit balls balance, so the arrow stays dark.',
};
