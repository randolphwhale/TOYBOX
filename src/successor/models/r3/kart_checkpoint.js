import { Model, clamp } from '../worldkit.js';
import { RED, cloth, fly, line, pole } from './_gates_checks.js';
// A checkpoint on a race track: a red and white flag on each side of the road, and the same checks across it.
const widthOf = (o = {}) => clamp(o.width ?? 12, 4, 40), H = 3;
export function pose(g, t = 0) { for (const s of ['L', 'R']) { const c = g.getObjectByName('canvas' + s); if (c) fly(c, { t: t + (s === 'L' ? 0.4 : 0), droop: 0.07 }); } }
export default {
  id: 'kart_checkpoint', label: 'Kart Checkpoint', family: 'Racing', size: [12, 3.2, 1], pose, animate: pose,
  build(o = {}) { const m = new Model(), w = widthOf(o), n = [];
    for (const s of [-1, 1]) { const k = s < 0 ? 'L' : 'R', p = pole(m, { p: [s * w / 2, 0, 0], h: H, foot: 0.46, high: 0.24, r: 0.09, knob: 0.18, name: 'pole' + k }); n.push([m.node('flag' + k, [0, 2.4 - 0.24, 0], p), k]); }
    line(m, w - 1, RED); const g = m.done({ ao: 0.4 }); for (const [q, k] of n) cloth(q, { cols: 4, rows: 3, len: 1.32, high: 0.99, on: RED }, 'canvas' + k); pose(g); return g; },
  variants: [{ label: 'Road of 12 m', opts: {} }, { label: 'Road of 6 m', opts: { width: 6 } }],
  hitbox: (o) => [-1, 1].flatMap((s) => [{ type: 'cylinder', size: [0.44, 0.24], pos: [s * widthOf(o) / 2, 0, 0], note: 'foot' }, { type: 'cylinder', size: [0.1, H], pos: [s * widthOf(o) / 2, 0.24, 0], note: 'pole' }]),
  blurb: 'A checkpoint on a race track: a red and white flag on each side of the road, and the same checks across it.',
  notes: 'Two Checkpoint poles, one on each side of the road, with a red and white line between them. The checks are counted, so any road width works.',
};
