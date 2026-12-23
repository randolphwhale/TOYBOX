// Pressure Plate, second round: a fat domed button in a cream collar. The white dots count the weight it needs.
// Nodes: top (sinks 9 cm), lit (glowing ring in the collar).
import { Model, TAU, lathe, ball, sstep, mix } from '../worldkit.js';
import { shine, WHITE } from './_plain.js';
import { CREAM, paintAll } from './_p_puzzle.js';
const SINK = 0.09, REST = 0.05;
export function posePlate(g, k) { const b = g.getObjectByName('top'), l = g.getObjectByName('lit'); if (b) b.position.y = REST - SINK * k; if (l) l.visible = k > 0.55; }
const press = (t) => { const c = t % 3.4; if (c < 1.1) return 0; if (c < 2.5) { const u = (c - 1.1) / 0.14; return u < 1 ? u * u : 1 + Math.exp(-(u - 1) * 1.3) * Math.sin((u - 1) * 3) * 0.07; } const u = c - 2.5; return u < 0.2 ? 1 - sstep(0, 0.2, u) : -Math.exp(-(u - 0.2) * 9) * Math.sin((u - 0.2) * 24) * 0.1; };
export default {
  id: 'pz_plate', label: 'Pressure Plate', family: 'Puzzle', size: [2, 0.25, 2],
  build({ state, color = 0xff6a3d, weight = 1 } = {}) {
    const m = new Model(), b = m.node('top', [0, REST, 0]), l = m.node('lit'), P = paintAll(), rim = [[0.98, 0], [0.95, 0.1], [0.87, 0.13], [0.8, 0.12]];
    m.add(lathe([...rim, [0.74, 0.03], [0.6, 0.03]], { seg: 16, fillet: 0, cos: 0.2 }), P, { tone: CREAM });
    m.add(lathe([[0.89, 0.125], [0.88, 0.145], [0.78, 0.135], [0.75, 0.03]], { seg: 16, fillet: 0, cos: 0.2 }), shine(0xffd21f, { emissive: 0xffc414, glow: 0.6 }), { in: l, ao: false, shadow: false });
    m.add(lathe([[0.73, 0], [0.73, 0.1], [0.62, 0.17], [0.3, 0.205], [0, 0.21]], { seg: 16, fillet: 0, cos: 0.2 }), P, { in: b, tone: color, ao: false, shade: (x, y) => 0.82 + 0.18 * sstep(0.05, 0.17, y) });
    const n = Math.max(1, Math.min(6, Math.round(weight))), R = n === 1 ? 0 : n < 4 ? 0.27 : 0.34, q = n === 1 ? 0.32 : n < 4 ? 0.18 : 0.145;
    for (let i = 0; i < n; i++) { const a = (i / n + (n === 4 ? 0.125 : 0)) * TAU; m.add(ball(q, 10, 4, 1, 0.16, 1), P, { in: b, p: [Math.sin(a) * R, mix(0.205, 0.195, R / 0.34), Math.cos(a) * R], tone: WHITE, ao: false }); }
    const g = m.done({ ao: 0.35 }); posePlate(g, state === 'pressed' ? 1 : 0); return g;
  },
  animate(g, t, { state } = {}) { posePlate(g, state === 'pressed' ? 1 : state === 'up' ? 0 : press(t)); },
  variants: [{ label: 'Waiting', opts: { state: 'up' } }, { label: 'Pressed, ring lit', opts: { state: 'pressed' } }, { label: 'Channel B, needs weight 2', opts: { state: 'up', color: 0x3d9bff, weight: 2 } }, { label: 'Channel C, needs weight 4', opts: { state: 'up', color: 0x5fd24a, weight: 4 } }],
  hitbox: [{ type: 'cylinder', size: [0.98, 0.13], pos: [0, 0, 0], note: 'low step you walk onto; the button sinks to about this height. Pushed blocks must ignore it.' }],
  notes: 'One big button to stand on, or to push a block onto. Its colour is its channel, and the white dots count how much weight it needs. It sinks 9 cm with a small bounce and the collar round it lights up yellow.',
};
