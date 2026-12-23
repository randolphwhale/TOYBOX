import { Model, extrude, clamp } from '../worldkit.js';
// SEQUENCER: a row of fat keys that go down one after another. The key that is down is the arrow that is lit.
import { logicBody, logicHitbox, setLit, LAMP, LOGIC, Z0 } from './_p_logic.js';
const W = 1.8, D = 1, SLOPE = 0.2166, count = (o) => clamp(Math.round(o.steps ?? 4), 1, 6), pitch = (n) => Math.min(0.42, 1.6 / n);
export default {
  id: 'logic_sequencer', label: 'Sequencer', family: 'Logic', size: [1.8, 0.6, 1.3],
  build(o = {}) {
    const n = count(o), p = pitch(n), w = p * 0.8, m = new Model(); logicBody(m, { color: LOGIC.sequencer, w: W, inputs: 0, outputs: 0 });
    for (let i = 0; i < n; i++) { // one long lamp, pointed at the front, lying down the slope
      const k = m.node('out' + i, [(i - (n - 1) / 2) * p, 0.43, Z0], m.root, [SLOPE - Math.PI / 2, 0, 0]);
      m.add(extrude([[-w / 2, 0.36, 0.07], [-w / 2, -0.46, 0.04], [0, -0.66, 0.05], [w / 2, -0.46, 0.04], [w / 2, 0.36, 0.07]], 0.22, { bevel: 0.055, steps: 2, bseg: 1 }), LAMP.off(), { in: k, p: [0, 0, 0.03], ao: false });
    }
    return m.done({ ao: 0.35 });
  },
  // opts.step = which key is down (-1 = none yet). Without it, it plays a demo.
  animate(g, t, o = {}) {
    const n = count(o), T = 0.8, i = Math.floor(t / T), f = t - i * T, on = o.step != null ? Math.round(o.step) : ((i % n) + n) % n, was = (on + n - 1) % n, e = o.step != null ? 1 : 1 - Math.exp(-f * 16) * Math.cos(f * 26);
    for (let j = 0; j < n; j++) { const d = j === on ? e : j === was && n > 1 && o.step == null ? 1 - e : 0; g.getObjectByName('out' + j).position.y = 0.43 - 0.075 * d; setLit(g, 'out' + j, j === on); }
  },
  variants: [{ label: 'Not started', opts: { step: -1 } }, { label: 'Second step', opts: { step: 1 } }, { label: 'Last step', opts: { step: 3 } }, { label: 'Two steps', opts: { steps: 2, step: 0 } }, { label: 'Six steps, third on', opts: { steps: 6, step: 2 } }],
  hitbox: (o = {}) => logicHitbox({ w: W, outputs: 0, symbol: [count(o) * pitch(count(o)), 0.15, 1], cy: -0.14 }),
  notes: 'A row of fat keys. Each signal, or each tick of its own timer, presses the next key: it sinks and lights while the last one pops up again. One key for each step, up to six.',
};
