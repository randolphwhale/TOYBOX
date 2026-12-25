import { Model, extrude, clamp, sstep } from '../worldkit.js';
// PULSE: one heart, one beat. However long the signal lasts, it thumps once and the arrow flashes once.
import { logicBody, logicHitbox, setLit, toy, LAMP, LOGIC } from './_p_logic.js';
// a plump heart with a blunt tip and a soft notch
const HALF = [[0.12, -0.26, 0], [0.33, -0.03, 0], [0.37, 0.12, 0], [0.31, 0.25, 0], [0.18, 0.29, 0], [0.07, 0.25, 0]], HEART = [[0, -0.32, 0.1], ...HALF, [0, 0.17, 0], ...HALF.map(([x, y]) => [-x, y, 0]).reverse()];
export default {
  id: 'logic_pulse', label: 'Pulse box', family: 'Logic', size: [1.3, 0.6, 1.2],
  build(o = {}) {
    const m = new Model(), B = logicBody(m, { color: LOGIC.pulse, inputs: 1, invert: o.invert });
    const h = m.node('heart', [0, B.cy - 0.03, 0], B.face);
    m.add(extrude(HEART, 0.26, { bevel: 0.08, bseg: 2, steps: 2 }), toy(), { in: h, p: [0, 0, 0.07], tone: 0xffffff, ao: false });
    return m.done({ ao: 0.35 });
  },
  // opts.a = input, opts.hit = 1 at the beat, fading to 0 over the length of the pulse. Without them it plays a demo.
  animate(g, t, o = {}) {
    let a, hit;
    if (o.a != null || o.hit != null) { a = !!o.a; hit = clamp(o.hit ?? 0); } else { const q = ((t % 3.4) + 3.4) % 3.4; a = q < 2.2; hit = q < 0.55 ? 1 - q / 0.55 : 0; }
    const f = 1 - hit, s = hit > 0 ? 1 + 0.24 * sstep(0, 0.14, f) * Math.exp(-3.5 * f) * Math.cos(f * 9) * 1.5 : 1; g.getObjectByName('heart').scale.set(s, s, 1 + (s - 1) * 1.6);
    setLit(g, 'in0', a); setLit(g, 'out0', hit > 0 !== !!o.invert);
  },
  variants: [{ label: 'Waiting', opts: { a: false, hit: 0 } }, { label: 'The beat, one short flash', opts: { a: true, hit: 0.85 } }, { label: 'Signal still on, quiet again', opts: { a: true, hit: 0 } }, { label: 'Inverted, waiting', opts: { a: false, hit: 0, invert: true } }],
  hitbox: () => logicHitbox({ symbol: [0.68, 0.18, 0.6], cy: -0.12 }),
  notes: 'A plump heart. When a signal arrives it beats once and the arrow gives one short flash, however long the signal stays on.',
};
