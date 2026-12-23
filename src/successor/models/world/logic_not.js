// NOT box: a day and night wheel half sunk in the lid. Input asleep = the sun is up and the nose is lit; input lit = the sun goes down.
// Nodes: wheel (turns about Z, 0 = sun up, PI = moon up), sun (its lamp, lit whenever it is above the horizon). Lamps as in _logic.js.
import { Model, C, extrude, starPts, ball, rbox } from '../worldkit.js';
import { logicBase, logicHitbox, signals, applySignals, setLit, LAMP, LIDS, paint, TOP, STAGE } from './_logic.js';

const BOX = { lid: LIDS.not, w: 1.1, d: 1.0, inputs: 1, outputs: 1 }, PIV = 0.02;
const arc = (R, a0, a1, n, cx = 0, cy = 0) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + Math.cos(a) * R, cy + Math.sin(a) * R, 0]; });
const moon = () => [...arc(0.12, 0.8, Math.PI * 2 - 0.8, 10), ...arc(0.092, Math.PI * 2 - 1.2, 1.2, 6, 0.05, 0)];
export default {
  id: 'logic_not', label: 'NOT box', family: 'Logic', size: [1.2, 0.6, 1.1],
  build(o = {}) {
    const m = new Model(), P = paint(), B = logicBase(m, { ...BOX, ...o });
    const wheel = m.node('wheel', [0, B.top + PIV, B.cz]), sun = m.node('sun', [0, 0, 0], wheel), opt = { ao: false };
    m.add(extrude(arc(0.26, 0, Math.PI, 12), 0.24, { bevel: 0.05, steps: 1 }), LAMP.off(), { in: sun, ...opt }); // a fat half disc with five blunt rays
    for (let i = 0; i < 5; i++) m.add(extrude([[-0.075, 0.2, 0.01], [0.075, 0.2, 0.01], [0.02, 0.385, 0.025], [-0.02, 0.385, 0.025]], 0.13, { bevel: 0.03, bseg: 1, steps: 1 }), LAMP.off(), { in: sun, r: [0, 0, (i - 2) * 0.62], ...opt });
    m.add(extrude(arc(0.33, Math.PI, Math.PI * 2, 16), 0.2, { bevel: 0.04 }), P, { in: wheel, tone: 0x2f45b0, ...opt });
    for (const s of [-1, 1]) {
      m.add(extrude(moon(), 0.05, { bevel: 0.015, bseg: 1, steps: 1 }), P, { in: wheel, p: [0.06, -0.185, s * 0.105], r: [0, 0, Math.PI + 0.3], tone: C.cream, ...opt });
      m.add(extrude(starPts(0.06, 0.032), 0.04, { bevel: 0.01, round: 0, bseg: 1 }), P, { in: wheel, p: [-0.13, -0.17, s * 0.105], r: [0, 0, Math.PI], tone: C.cream, ...opt });
    }
    // the horizon: two rounded bars either side of the wheel, with a cloud at each end
    for (const s of [-1, 1]) {
      m.add(rbox(0.84, 0.1, 0.1, 0.045, { seg: 1 }), P, { p: [0, TOP, B.cz + s * 0.165], tone: 0xffa62e });
      for (const [x, y, r] of [[0.37, 0.08, 0.1], [0.27, 0.06, 0.065], [0.45, 0.05, 0.065]]) m.add(ball(r, 9, 6), P, { p: [s * x, STAGE + y, B.cz + s * 0.13], tone: C.white });
    }
    return m.done();
  },
  animate(g, t, o = {}) {
    const s = signals(t, o, { inputs: 1, fn: (v) => !v[0], hold: 2 }); applySignals(g, s);
    g.getObjectByName('wheel').rotation.z = -Math.PI * s.in[0]; setLit(g, 'sun', s.in[0] < 0.5);
  },
  variants: [{ label: 'Input off, output lit', opts: { a: false } }, { label: 'Input lit, output off', opts: { a: true } }],
  hitbox: () => logicHitbox({ ...BOX, symbol: [0.76, 0.36, 0.4] }),
  notes: 'A day and night wheel. While the input is off the sun is up and the nose is lit. Light the input and the sun sets, the moon comes up and the nose goes dark. The box and wheel are solid.',
};
