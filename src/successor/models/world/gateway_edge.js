import { Model, extrude, lathe, clamp, spread, sstep, TAU } from '../worldkit.js';
// Second round, plain: two plump blue posts with a white line between them, and fat arrows that show which way you may cross.
// Nodes: `arrowA` (towards the front, +Z), `arrowB` (towards the back).
import { shine, WHITE, YELLOW } from './_plain.js';
const SIZE = [4, 3, 2], PR = 0.4, plan = (o) => { const [w, h, d] = o.size || SIZE; return { w, h, d, x: w / 2 - PR, ph: clamp(h * 0.6, 1.2, 2.2), L: w - 4 * PR }; };
export default {
  id: 'gateway_edge', label: 'Crossing Gate', family: 'Zones and markers', size: SIZE,
  build(opts = {}) {
    const m = new Model(), { d, x, ph, L } = plan(opts), way = opts.direction || 'both', blue = shine(0x3f7df5), yellow = shine(YELLOW), white = shine(WHITE), q = ph - 0.52;
    for (const s of [-1, 1]) {
      m.add(lathe([[0, 0], [PR, 0], [PR - 0.03, 0.16], [0.26, 0.34], [0.2, q], [0, q]], { seg: 10, fillet: 0.08, steps: 1, cos: 0.1 }), blue, { p: [s * x, 0, 0], shade: (a, y) => 0.84 + 0.16 * sstep(0, 0.9, y) });
      m.add(lathe([[0, -0.02], [0.17, 0.02], [0.31, 0.15], [0.31, 0.32], [0.18, 0.47], [0, 0.52]], { seg: 10, fillet: 0, steps: 1, cos: -1 }), yellow, { p: [s * x, q - 0.02, 0], ao: false });
    }
    m.add(extrude([[-L / 2 - 0.4, -0.14], [L / 2 + 0.4, -0.14], [L / 2 + 0.4, 0.14], [-L / 2 - 0.4, 0.14]], 0.08, { bevel: 0.03, bseg: 1, steps: 1 }), white, { p: [0, 0.04, 0], r: [-Math.PI / 2, 0, 0] });
    const ln = clamp(d / 2 - 0.3, 0.45, 0.85), dirs = way === 'forward' ? [1] : way === 'backward' ? [-1] : [1, -1], n = Math.max(1, Math.round(L / (dirs.length * 1.6))) * dirs.length, A = m.node('arrowA'), B = m.node('arrowB');
    for (const { i, x: ax } of spread(L, L / n)) { const s = dirs[i % dirs.length], a = Math.min(0.5, L / n * 0.44), c = a * 0.42; // the shaft starts at the line, the head points the way out
      m.add(extrude([[-c, 0], [c, 0], [c, ln * 0.45], [a, ln * 0.45], [0, ln], [-a, ln * 0.45], [-c, ln * 0.45]], 0.1, { bevel: 0.035, bseg: 1, steps: 1, round: 0.04 }), yellow, { in: s > 0 ? A : B, p: [ax, 0.05, s * 0.2], r: [-Math.PI / 2, s > 0 ? Math.PI : 0, 0], ao: false }); }
    return m.done({ ao: 0.35 });
  },
  animate(group, t) { const k = Math.max(0, Math.sin(t * TAU / 1.2)); for (const [n, s] of [['arrowA', 1], ['arrowB', -1]]) { const a = group.getObjectByName(n); a.position.z = s * 0.12 * k; } },
  variants: [{ label: 'Both ways', opts: {} }, { label: 'One way, to the front', opts: { direction: 'forward' } }, { label: 'One way, to the back', opts: { direction: 'backward' } }, { label: 'Small', opts: { size: [2.2, 2.4, 2], direction: 'forward' } }, { label: 'Wide', opts: { size: [9, 3, 3] } }],
  hitbox: (opts = {}) => { const { h, x, ph, L } = plan(opts); return [...[-1, 1].map((s) => ({ type: 'cylinder', size: [0.36, ph], pos: [s * x, 0, 0], note: 'post' })), { type: 'box', size: [L, h, 0.2], pos: [0, 0, 0], sensor: true, note: 'cross this line to travel' }]; },
  notes: 'Two plump blue posts with yellow heads and a white line on the ground between them: cross the line and off you go. The yellow arrows show which way counts, both or only one, and they nudge forward. A wider gate gets more arrows, never stretched ones.',
};
