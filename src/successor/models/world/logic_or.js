import { Model, extrude } from '../worldkit.js';
// OR: two roads that join into one. A signal on either road gets through to the arrow.
import { logicBody, logicHitbox, signals, applySignals, setLit, LAMP, LOGIC } from './_p_logic.js';
const count = (o) => (o.inputs === 3 || o.c != null ? 3 : 2), W = 0.125;
// a fat straight road from a to b, round at the far end
function road([ax, ay], [bx, by]) { const l = Math.hypot(bx - ax, by - ay), x = (by - ay) / l * W, y = -(bx - ax) / l * W; return [[bx - x, by - y, 0.1], [ax - x, ay - y, 0.02], [ax + x, ay + y, 0.02], [bx + x, by + y, 0.1]]; }
export default {
  id: 'logic_or', label: 'OR box', family: 'Logic', size: [1.4, 0.6, 1.3],
  build(o = {}) {
    const n = count(o), m = new Model(), B = logicBody(m, { color: LOGIC.or, inputs: 0, invert: o.invert });
    const bar = (pts, node, h) => m.add(extrude(pts, h, { bevel: 0.04, steps: 2, bseg: 1 }), LAMP.off(), { in: node, p: [0, 0, 0.04], ao: false });
    (n === 3 ? [[-0.48, 0.3], [0, 0.42], [0.48, 0.3]] : [[-0.36, 0.36], [0.36, 0.36]]).forEach(([x, y], i) => bar(road([x * 0.2, -0.05], [x, y]), m.node('in' + i, [0, 0, 0], B.face), 0.18));
    const out = m.node('stem', [0, 0, 0], B.face); bar([[-0.14, -0.46, 0.03], [0.14, -0.46, 0.03], [0.15, -0.16, 0.06], [0.27, 0.0, 0.06], [0.1, 0.13, 0.06], [-0.1, 0.13, 0.06], [-0.27, 0.0, 0.06], [-0.15, -0.16, 0.06]], out, 0.2);
    return m.done({ ao: 0.35 });
  },
  animate(g, t, o = {}) {
    const s = signals(t, o, { inputs: count(o), fn: (v) => v.some(Boolean) }); applySignals(g, s); setLit(g, 'stem', s.on.some(Boolean));
    s.in.forEach((k, i) => { g.getObjectByName('in' + i).position.z = 0.24 * k * (1 - k); }); // a road hops as it changes
  },
  variants: [{ label: 'Both off', opts: { a: false, b: false } }, { label: 'One on', opts: { a: true, b: false } }, { label: 'Both on', opts: { a: true, b: true } }, { label: 'Three inputs, one on', opts: { a: false, b: true, c: false } }, { label: 'Inverted, both off', opts: { a: false, b: false, invert: true } }],
  hitbox: () => logicHitbox({ symbol: [0.95, 0.13, 0.8] }),
  notes: 'Two roads that join into one. A signal on either road runs down to the arrow and lights it.',
};
