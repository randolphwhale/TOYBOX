import { M, Model, clamp, extrude, lathe, rbox, starPts } from '../worldkit.js';
import { FOOT, checkBox, golden, line, painted, pole } from './_gates_checks.js';
import { crisp } from './_gates_craft.js';
// The gates of a timed course: two poles with a hard chequered board between them. Any width works; the checks are counted, never stretched.
const H = 4.55, LOW = 3.42, CHECK = 0.45, MEDAL = 0.62, UP = LOW + CHECK * 2 + 0.1;
export const widthOf = (o = {}) => clamp(o.width ?? 6, 2, 24);
export function gate(opts, pair, { medal = false } = {}) {
  const m = new Model(), w = widthOf(opts), b = w - 0.02, n = Math.max(3, 2 * Math.round((w / CHECK - 1) / 2) + 1); // an odd number, so both ends match
  for (const s of [-1, 1]) pole(m, { p: [s * w / 2, 0, 0], h: H, foot: 0.48, high: 0.26, r: 0.13, knob: 0.24, name: s < 0 ? 'poleL' : 'poleR' });
  const board = m.node('board', [0, LOW + CHECK, 0]); m.add(checkBox(n, 2, 1, b, CHECK * 2, 0.16, pair), painted(), { in: board, ao: false });
  for (const s of [-1, 1]) m.add(rbox(b, 0.1, 0.24, 0.025, { seg: 1 }), M(FOOT, { glow: 0.12 }), { p: [0, s * (CHECK + 0.05) - 0.05, 0], in: board, ao: false });
  if (medal) { const c = m.node('medal', [0, UP + MEDAL * 0.94, 0]); m.add(crisp(lathe([[0, 0], [MEDAL - 0.04, 0], [MEDAL, 0.04], [MEDAL, 0.14], [MEDAL - 0.04, 0.18], [0, 0.18]], { seg: 36, fillet: 0 })), golden(), { p: [0, 0, -0.09], r: [Math.PI / 2, 0, 0], in: c, ao: false });
    for (const y of [0, Math.PI]) m.add(crisp(extrude(starPts(0.4, 0.21), 0.06, { bevel: 0.02, round: 0 })), M(0xfff2b8, { kind: 'gloss', reflect: 0.05, glow: 0.3 }), { p: [0, 0, y ? -0.1 : 0.1], r: [0, y, 0], in: c, ao: false }); }
  line(m, w - 1, pair); return m.done({ ao: 0.4 });
}
export const MEDAL_Y = UP + MEDAL * 0.94;
export const hits = (opts = {}, medal = false) => { const w = widthOf(opts); return [...[-1, 1].flatMap((s) => [{ type: 'cylinder', size: [0.44, 0.26], pos: [s * w / 2, 0, 0], note: 'foot' }, { type: 'cylinder', size: [0.14, H], pos: [s * w / 2, 0.26, 0], note: 'pole' }]),
  { type: 'box', size: [w, CHECK * 2 + 0.2, 0.24], pos: [0, LOW - 0.1, 0], note: 'board' }, ...(medal ? [{ type: 'box', size: [1.1, 1.2, 0.2], pos: [0, UP, 0], note: 'medal' }] : [])]; };
