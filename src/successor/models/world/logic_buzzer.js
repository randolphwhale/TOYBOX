import { Model, TAU, V3, lathe, tube, ball } from '../worldkit.js';
// Second round, plain: a big gold bell swinging in a fat arch. Node `horn` (the bell, pivot at the top) swings through the arch on rotation.x.
import { shine, gold, RED } from './_plain.js';
const HANG = 1.0;
function pose(g, k, t) { const h = g.getObjectByName('horn'), c = g.getObjectByName('clapper'); h.rotation.x = Math.sin(t * TAU * 1.6) * 0.62 * k; c.rotation.x = Math.sin(t * TAU * 1.6 - 1.1) * 0.5 * k; const s = 1 + 0.05 * Math.sin(t * TAU * 6.4) * k; h.scale.set(s, 2 - s, s); }
export default {
  id: 'logic_buzzer', label: 'Buzzer', family: 'Logic', size: [0.9, 1.2, 0.5],
  build({ on } = {}) {
    const m = new Model(), red = shine(RED), h = m.node('horn', [0, HANG, 0]), c = m.node('clapper', [0, -0.1, 0], h);
    m.add(tube([[-0.42, 0, 0], [-0.42, 0.6, 0], [-0.32, 0.98, 0], [0, 1.12, 0], [0.32, 0.98, 0], [0.42, 0.6, 0], [0.42, 0, 0]], (v) => 0.075, (v) => 0.075 + 0.1 * Math.abs(2 * v - 1) ** 6, { seg: 8, rings: 14, up: V3(1, 0, 0) }), red);
    m.add(lathe([[0.3, -0.64], [0.3, -0.57], [0.2, -0.4, 0.12], [0.17, -0.16, 0.1], [0.06, -0.06], [0.06, 0.04]], { seg: 14, fillet: 0.03, steps: 1, cos: 0 }), gold(), { in: h, ao: false });
    m.add(ball(0.1, 10, 7), red, { in: c, p: [0, -0.56, 0], ao: false });
    const g = m.done({ ao: 0.35 }); pose(g, on ? 1 : 0, 0.12); return g;
  },
  pose,
  animate(g, t, { on } = {}) { pose(g, on ? 1 : 0, t); },
  variants: [{ label: 'Quiet', opts: {} }, { label: 'Ringing', opts: { on: true } }],
  hitbox: [{ type: 'box', size: [1, 1.2, 0.34], note: 'solid arch and bell' }],
  notes: 'A big gold bell in a fat red arch. When its channel turns on the bell swings hard and rings. It is one solid piece.',
};
