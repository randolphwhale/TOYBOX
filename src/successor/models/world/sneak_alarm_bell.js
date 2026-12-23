import { Model, TAU, V3, lathe, tube, ball, circlePts, extrude } from '../worldkit.js';
// Second round, plain: a big red bell with a white "!" hanging from a tall blue crook. Node `bell` swings on rotation.z, front to back.
import { shine, gold, RED, BLUE } from './_plain.js';
const X = 0.2, HANG = 2.72;
function pose(g, k, t) { g.getObjectByName('bell').rotation.z = Math.sin(t * 14) * 0.6 * k; g.getObjectByName('clapper').rotation.z = Math.sin(t * 14 - 1.1) * 0.5 * k; }
export default {
  id: 'sneak_alarm_bell', label: 'Alarm Bell', family: 'Cards, arcade, stealth and crafting', size: [1.4, 3.2, 1.4],
  build({ state } = {}) {
    const m = new Model(), blue = shine(BLUE), P = -0.42;
    m.add(lathe([[0.32, 0], [0.32, 0.1], [0.14, 0.34], [0.115, 2.75, 0]], { seg: 10, fillet: 0.1, steps: 1, cos: 0 }), blue, { p: [P, 0, 0] });
    const R = (X - P) / 2; m.add(tube([[P, 2.6, 0], ...[1, 0.8, 0.6, 0.4, 0.2, 0].map((a) => [P + R + Math.cos(a * Math.PI) * R, 2.76 + Math.sin(a * Math.PI) * R, 0]), [X, 2.6, 0]], 0.115, 0.115, { seg: 10, rings: 11, up: V3(0, 0, 1), caps: false }), blue);
    const b = m.node('bell', [0, 0, 0], m.node('swing', [X, HANG, 0], null, [0, Math.PI / 2, 0])), c = m.node('clapper', [0, -0.3, 0], b), F = -Math.PI / 2;
    m.add(lathe([[0.36, -0.86], [0.44, -0.86], [0.44, -0.76], [0.36, -0.64, 0], [0.315, -0.46, 0], [0.3, -0.28, 0], [0.25, -0.12, 0], [0.13, -0.03, 0], [0, -0.01]], { seg: 14, fillet: 0.03, steps: 1, cos: 0 }), shine(RED), { in: b, ao: false });
    m.add(ball(0.13, 8, 6), gold(), { in: c, p: [0, -0.6, 0], ao: false });
    for (const [pts, y, r, a] of [[[[-0.05, -0.11], [0.05, -0.11], [0.08, 0.14], [-0.08, 0.14]], -0.4, 0.3, -0.12], [circlePts(0.065, 8), -0.64, 0.35, -0.3]]) m.add(extrude(pts, 0.1, { bevel: 0.02, round: 0, bseg: 1 }), shine(0xffffff), { in: b, p: [-r, y, 0], r: [a, F, 0], ao: false, shadow: false });
    const g = m.done({ ao: 0.35 }); pose(g, state === 'ringing' ? 1 : 0, 0.11); return g;
  },
  animate(g, t, { state } = {}) { pose(g, state === 'ringing' ? 1 : state === 'alert' ? 0.2 : 0.06, state === 'ringing' ? t : t * 0.2); },
  variants: [{ label: 'Quiet', opts: { state: 'asleep' } }, { label: 'Ringing', opts: { state: 'ringing' } }],
  hitbox: [{ type: 'cylinder', size: [0.3, 0.3], pos: [-0.42, 0, 0], note: 'foot' }, { type: 'cylinder', size: [0.13, 2.7], pos: [-0.42, 0.3, 0], note: 'post' }, { type: 'cylinder', size: [0.42, 0.86], pos: [X, HANG - 0.86, 0], note: 'the bell: hit it to make a noise' }],
  notes: 'A big red bell with a white exclamation mark, hanging from a tall blue crook. When a guard spots you it swings hard. You can also hit it yourself to lure guards over.',
};
