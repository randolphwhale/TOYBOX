// XOR box: a seesaw. One lit weight tips it and the nose lights; two lit weights balance, so nothing happens.
// Nodes: beam (pivot on the hump, turns about Z), weight0, weight1 (weight2) riding on it. Lamps as in _logic.js.
import { Model, V3, mix, extrude, lathe, tube, cyl } from '../worldkit.js';
import { logicBase, logicHitbox, signals, applySignals, setLit, LAMP, LIDS, paint, pop, TRIM } from './_logic.js';

const BOX = { lid: LIDS.xor, w: 1.3, d: 1.1, outputs: 1 }, count = (o) => (o.inputs === 3 || o.c != null ? 3 : 2);
const PIV = 0.2, TIP = 0.3, odd = (v) => v.filter(Boolean).length % 2 === 1, spots = (n) => (n === 3 ? [-0.36, 0, 0.36] : [-0.35, 0.35]);
export default {
  id: 'logic_xor', label: 'XOR box', family: 'Logic', size: [1.4, 0.6, 1.3],
  build(o = {}) {
    const n = count(o), m = new Model(), P = paint(), B = logicBase(m, { ...BOX, ...o, inputs: n });
    m.add(extrude([[-0.2, 0, 0.03], [0.2, 0, 0.03], [0.05, PIV + 0.01, 0.05], [-0.05, PIV + 0.01, 0.05]], 0.34, { bevel: 0.035 }), P, { p: [0, B.top - 0.01, B.cz], tone: 0xff9a2e });
    const beam = m.node('beam', [0, B.top + PIV, B.cz]);
    m.add(tube([[-0.52, 0.07, 0], [-0.3, 0.02, 0], [0, 0, 0], [0.3, 0.02, 0], [0.52, 0.07, 0]], 0.17, 0.035, { seg: 12, rings: 8, square: 4 }), P, { in: beam, tone: TRIM });
    m.add(cyl(0.06, 0.06, 0.42, { seg: 10 }), P, { in: beam, p: [0, 0, -0.21], r: [Math.PI / 2, 0, 0], tone: 0xff9a2e });
    spots(n).forEach((x, i) => { // shop scale weights: wide at the foot, a ring to lift them by
      const w = m.node('weight' + i, [x, x ? 0.055 : 0.03, 0], beam, [0, 0, x ? Math.sign(x) * 0.18 : 0]);
      m.add(lathe([[0, 0], [0.16, 0], [0.165, 0.05], [0.105, 0.19], [0, 0.2]], { seg: 12, fillet: 0.035, steps: 2 }), LAMP.off(), { in: w, ao: false });
      m.add(tube([[0, -0.07, 0], [-0.07, 0, 0], [0, 0.07, 0], [0.07, 0, 0]], 0.028, 0.028, { closed: true, seg: 6, rings: 10, up: V3(0, 0, 1) }), LAMP.off(), { in: w, p: [0, 0.235, 0], ao: false });
    });
    return m.done();
  },
  animate(g, t, o = {}) {
    const n = count(o), s = signals(t, o, { inputs: n, fn: odd }); applySignals(g, s);
    const v = s.in, side = n === 3 ? v[2] - v[0] + (v[0] * v[2] * v[1]) - v[1] * (1 - v[0]) * (1 - v[2]) - Math.sign(v[2] - v[0]) * v[1] * Math.abs(v[2] - v[0]) : v[1] - v[0];
    g.getObjectByName('beam').rotation.z = -side * TIP;
    v.forEach((k, i) => { g.getObjectByName('weight' + i).scale.setScalar(mix(0.78, 1.05, pop(k))); setLit(g, 'weight' + i, s.on[i]); });
  },
  variants: [
    { label: 'Both off', opts: { a: false, b: false } }, { label: 'Only A', opts: { a: true, b: false } }, { label: 'Only B', opts: { a: false, b: true } }, { label: 'Both on', opts: { a: true, b: true } },
    { label: 'Three inputs, two on', opts: { a: true, b: true, c: false } }, { label: 'Three inputs, all on', opts: { a: true, b: true, c: true } }, { label: 'Inverted, both off', opts: { a: false, b: false, invert: true } },
  ],
  hitbox: (o = {}) => logicHitbox({ ...BOX, inputs: count(o), symbol: [1.0, 0.4, 0.36] }),
  notes: 'A seesaw with two weights. One lit weight tips it and lights the nose. Light both and they balance, so the nose stays dark. The box and seesaw are solid.',
};
