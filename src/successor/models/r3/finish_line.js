import { Model } from '../worldkit.js';
import { BLACK, cloth, line, pole, sway } from './_gates_checks.js';
// The end of a race: one long chequered cloth tied between two poles, and the same checks painted across the road.
const PX = 3, TOP = 4.5, TIE = 3.98, LEN = PX * 2 - 0.06, HIGH = 0.99;
export function pose(g, t = 0, wind = 1) { const c = g.getObjectByName('canvas'); if (c) sway(c, { t, wind }); }
export default {
  id: 'finish_line', label: 'Finish Line', family: 'Racing', size: [7.1, 4.8, 1.1], pose,
  build() {
    const m = new Model(); for (const s of [-1, 1]) pole(m, { p: [s * PX, 0, 0], h: TOP, foot: 0.52, high: 0.26, r: 0.12, knob: 0.24, name: s < 0 ? 'poleL' : 'poleR' });
    line(m, 5, BLACK); const b = m.node('banner', [0, TIE, 0]), g = m.done({ ao: 0.4 });
    cloth(b, { cols: 12, rows: 2, sub: 3, half: 0.025, len: LEN, high: HIGH, sag: 0.3, on: BLACK }); pose(g); return g;
  },
  // opts.state 'won': the cloth billows for a moment after somebody crosses
  animate(g, t, { state } = {}) { const u = t % 3; pose(g, t, state === 'won' ? 1 + 1.6 * Math.exp(-1.6 * u) * Math.sin(Math.min(1, u * 3) * Math.PI / 2) : 1); },
  variants: [{ label: 'Waiting', opts: {} }, { label: 'Somebody crossed', opts: { state: 'won' } }],
  hitbox: [-1, 1].flatMap((s) => [{ type: 'cylinder', size: [0.48, 0.26], pos: [s * PX, 0, 0], note: 'foot' }, { type: 'cylinder', size: [0.14, TOP], pos: [s * PX, 0.26, 0], note: 'pole' }]),
  blurb: 'The end of a race: a black and white cloth between two poles, with the same checks across the road.',
  notes: 'The same foot, white pole and gold ball as the Checkpoint, twice, with one long black and white cloth tied between them. The checks are painted across the road as well, so the line shows from above. Only the poles are solid.',
};
