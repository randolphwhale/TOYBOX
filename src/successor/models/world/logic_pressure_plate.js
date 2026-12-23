import { Model, mix } from '../worldkit.js';
// Second round, plain: one big square button with two footprints, in a white frame that lights up.
import { shine, WHITE, RED } from './_plain.js';
import { squareTurn, decal, lit, show, press } from './_p_logicio.js';
const FRAME = [[1.1, 0], [1.1, 0.07], [1.05, 0.12], [0.95, 0.12], [0.9, 0.05]], TOP = 0.2;
const BOOT = [[-0.13, -0.5, 0.12], [0.13, -0.5, 0.12], [0.12, -0.14, 0.1], [0.21, 0.18, 0.14], [0.13, 0.5, 0.16], [-0.12, 0.5, 0.16], [-0.18, 0.18, 0.14], [-0.12, -0.14, 0.1]]; // one print: a heel, a waist and a wide toe
export function posePlate(g, k) { const b = g.getObjectByName('button'); if (b) b.scale.y = mix(1, 0.52, k); show(g, 'rimLit', k > 0.5); show(g, 'rimOff', k <= 0.5); }
export default {
  id: 'logic_pressure_plate', label: 'Pressure Plate', family: 'Logic', size: [2.2, 0.24, 2.2],
  build({ state, color = RED } = {}) {
    const m = new Model(), b = m.node('button');
    m.add(squareTurn(FRAME, { cap: false }), shine(WHITE), { in: m.node('rimOff'), ao: false }); m.add(squareTurn(FRAME, { cap: false }), lit(), { in: m.node('rimLit'), ao: false });
    m.add(squareTurn([[0.94, 0], [0.93, 0.09], [0.84, 0.17], [0.66, TOP], [0.3, TOP + 0.005]], { corner: 0.32 }), shine(color), { in: b, ao: false, shade: (x, y) => mix(0.72, 1, Math.min(1, y / 0.14)) });
    for (const s of [-1, 1]) m.add(decal(s > 0 ? BOOT : BOOT.map(([x, y, r]) => [-x, y, r]).reverse(), 0.05, { steps: 2 }), shine(WHITE), { in: b, p: [s * 0.26, TOP, 0], r: [0, -s * 0.12, 0], ao: false, shadow: false });
    const g = m.done({ ao: 0.35 }); posePlate(g, state === 'pressed' ? 1 : 0); return g;
  },
  animate(g, t, { state } = {}) { posePlate(g, state === 'pressed' ? 1 : state === 'up' ? 0 : press(t)); },
  variants: [{ label: 'Waiting', opts: { state: 'up' } }, { label: 'Pressed (lit)', opts: { state: 'pressed' } }, { label: 'Another colour', opts: { state: 'up', color: 0x9a63e0 } }],
  hitbox: [{ type: 'box', size: [2.2, 0.1, 2.2], note: 'low step, same height as before; the button sinks to this height' }],
  notes: 'One big shiny square button with two white footprints. It sinks when Pip or something heavy stands on it, and the white frame lights up yellow. The button can take any colour.',
};
