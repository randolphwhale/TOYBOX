import { M, Model, clamp, rbox } from '../worldkit.js';
import { checkBox, cloth, ends, painted, pole, rise, RISE_SECONDS } from './_checks.js';
export { RISE_SECONDS };
// A place to reach: a chequered mat between two poles with black and white flags. Step on it and both flags shoot to the top.
const dims = (o = {}) => ({ w: clamp(o.width ?? 4, 2, 24), d: clamp(o.depth ?? 4, 2, 24) }), H = 3.4, FH = 0.24, FOOT_R = 0.42;
export const POLE_OUT = 0.12 + FOOT_R; // how far outside the mat each pole stands
// won: 0 to 1, the rise. held: 0 to 1, how far up the flags still are before it (they sink again when the place is used more than once)
export function pose(g, { won = 0, held = 0, t = 0 } = {}) { for (const s of ['L', 'R']) { const [f, c, p] = ['flag', 'canvas', 'pole'].map((n) => g.getObjectByName(n + s)); if (c) rise(f, c, p, won, { low: 2.0 + 0.82 * held - FH, high: 2.82 - FH, t, hang: 0.07 }); } }
export default {
  id: 'md_finish_zone', old: 'md_goal_zone', label: 'Finish Zone', family: 'Mode kit', size: [6, 3.6, 4.4], pose,
  build(opts = {}) {
    const m = new Model(), { w, d } = dims(opts), c = ends(opts.colors), nodes = [];
    for (const s of [-1, 1]) { const k = s < 0 ? 'L' : 'R', p = pole(m, { p: [s * (w / 2 + POLE_OUT), 0, 0], h: H, ...c.pole, foot: FOOT_R, high: FH, r: 0.09, knob: 0.18, name: 'pole' + k }); nodes.push([m.node('flag' + k, [0, 0, 0], p), k]); }
    m.add(rbox(w + 0.24, 0.04, d + 0.24, 0.015, { seg: 1 }), M(c.pole.footColor, { glow: 0.12 }), { ao: false });
    m.add(checkBox(Math.max(2, Math.round(w / 0.8)), 1, Math.max(2, Math.round(d / 0.8)), w, 0.03, d, c.checks, true), painted(), { p: [0, 0.04, 0], ao: false, shadow: false });
    const g = m.done({ ao: 0.4 }); for (const [n, k] of nodes) cloth(n, { cols: 4, rows: 3, len: 1.32, high: 0.99, on: c.checks, off: c.checks }, 'canvas' + k); pose(g); return g;
  },
  animate(g, t, { won } = {}) { const u = t % 4; pose(g, { won: won ? (u - 0.8) / RISE_SECONDS : 0, t }); },
  variants: [{ label: 'Waiting', opts: {} }, { label: 'You made it!', opts: { won: true } }, { label: 'Small (2.5 m)', opts: { width: 2.5, depth: 2.5 } }, { label: 'Wide (9 x 4 m)', opts: { width: 9 } }],
  hitbox: (o = {}) => { const { w, d } = dims(o), x = w / 2 + POLE_OUT; return [...[-1, 1].flatMap((s) => [{ type: 'cylinder', size: [0.4, FH], pos: [s * x, 0, 0], note: 'foot' }, { type: 'cylinder', size: [0.1, H], pos: [s * x, FH, 0], note: 'pole' }]), { type: 'box', size: [w, 2.4, d], pos: [0, 0.05, 0], sensor: true, note: 'the place to reach' }]; },
  blurb: 'A place to reach: a black and white mat between two black and white flags. Step on it and both flags shoot to the top.',
  notes: 'A chequered mat with the Checkpoint\'s pole and flag on each side, in black and white because it is an ending. The mat is the place to reach. When somebody arrives, both flags dip and shoot up to the gold balls. Any size works: the mat gets more squares.',
};
