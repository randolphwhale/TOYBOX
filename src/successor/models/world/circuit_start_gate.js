import { Model, clamp, lathe, tube, extrude, smooth, rectPts, V3 } from '../worldkit.js';
// Second round, plain: a giant yellow traffic light held over the road by two blue posts.
import { shine, YELLOW, BLUE } from './_plain.js';
import { paint, lamps, setLamps, countdown, line } from './_p_race.js';
const plan = (o) => { const W = clamp(o.width ?? 8, 4, 24); return { W, X: W / 2 + 0.36 }; }, Y = 4.25;
export function pose(g, state, pop = 0) { setLamps(g, state, pop); }
export default {
  id: 'circuit_start_gate', label: 'Race Start Gate', family: 'Racing', size: [9.6, 5, 1.24],
  build(opts = {}) {
    const { W, X } = plan(opts), m = new Model(), blue = shine(BLUE), pill = (w, h, d, b) => smooth(extrude(rectPts(w, h).map((q) => [...q, h * 0.48]), d, { bevel: b, steps: 4, bseg: 1 }), 0.4);
    for (const s of [-1, 1]) m.add(lathe([[0.46, 0], [0.42, 0.2], [0.26, 0.55], [0.24, 3.86], [0.38, 4.1], [0.38, 4.4], [0.22, 4.62], [0, 4.68]], { seg: 12, fillet: 0, cos: -0.2 }), blue, { p: [s * X, 0, 0] });
    m.add(tube([[-X, Y, 0], [X, Y, 0]], 0.21, 0.21, { seg: 8, rings: 1, caps: false }), blue);
    m.add(pill(3.8, 1.5, 0.84, 0.2), shine(YELLOW), { p: [0, Y, 0], ao: false }); m.add(pill(3.35, 1.05, 0.94, 0.04), blue, { p: [0, Y, 0], ao: false });
    lamps(m, Y, 0.62, 0.43, 1.08); line(m, W - 0.2, 0.6, paint());
    const g = m.done({ ao: 0.35 }); pose(g, opts.state === 'count' ? 0 : opts.state ?? 0); return g;
  },
  pose, setLamps,
  animate(g, t, opts = {}) { if (opts.state === 'count') { const c = countdown(t); pose(g, c.state, c.pop); } else pose(g, opts.state ?? 0); },
  variants: [{ label: 'Waiting', opts: {} }, { label: 'Countdown, moving', opts: { state: 'count' } }, { label: 'Go!', opts: { state: 'go' } }, { label: 'Narrow road, 4 m', opts: { width: 4 } }, { label: 'Wide road, 16 m', opts: { width: 16 } }],
  hitbox: (opts = {}) => { const { X } = plan(opts); return [
    ...[-1, 1].map((s) => ({ type: 'cylinder', size: [0.32, 4.6], pos: [s * X, 0, 0], note: 'post' })),
    { type: 'box', size: [X * 2, 0.42, 0.42], pos: [0, Y - 0.21, 0], note: 'beam' },
    { type: 'box', size: [3.8, 1.5, 0.9], pos: [0, Y - 0.75, 0], note: 'traffic light, can be stood on' },
  ]; },
  notes: 'A giant yellow traffic light held over the road by two blue posts. Three big lamps turn red one by one and then all go green, swelling with every beep. Both faces look the same. A wider road only gets a longer beam.',
};
