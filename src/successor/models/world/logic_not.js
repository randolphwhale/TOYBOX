import { Model, extrude, circlePts, rbox } from '../worldkit.js';
// NOT: a big "no" sign. A signal in presses the sign down and the arrow goes dark.
import { logicBody, logicHitbox, signals, applySignals, LOGIC, toy } from './_p_logic.js';
const BOX = { w: 1.1, d: 0.9, inputs: 1 };
export default {
  id: 'logic_not', label: 'NOT box', family: 'Logic', size: [1.2, 0.6, 1.1],
  build(o = {}) {
    const m = new Model(), B = logicBody(m, { ...BOX, color: LOGIC.not }), sign = m.node('sign', [0, B.cy, 0.07], B.face), p = { in: sign, tone: 0xffffff, ao: false };
    m.add(extrude(circlePts(0.31, 16), 0.16, { bevel: 0.04, round: 0, bseg: 1, holes: [circlePts(0.19, 12)] }), toy(), p);
    m.add(rbox(0.11, 0.46, 0.12, 0.03, { seg: 1 }), toy(), { ...p, p: [-0.163, -0.163, 0], r: [0, 0, -Math.PI / 4] });
    return m.done({ ao: 0.35 });
  },
  animate(g, t, o = {}) {
    const s = signals(t, o, { inputs: 1, fn: (v) => !v[0] }); applySignals(g, s);
    g.getObjectByName('sign').position.z = 0.07 - 0.07 * s.in[0];
  },
  variants: [{ label: 'Input off, output lit', opts: { a: false } }, { label: 'Input lit, output off', opts: { a: true } }],
  hitbox: () => logicHitbox({ ...BOX, symbol: [0.62, 0.15, 0.62], cy: -0.11 }),
  notes: 'A big "no" sign. The arrow is lit while nothing comes in. A signal in presses the sign down and the arrow goes dark.',
};
