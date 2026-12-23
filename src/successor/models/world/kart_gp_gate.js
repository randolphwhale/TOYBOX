import { Model, clamp, lathe, tube, extrude, smooth, sstep, V3 } from '../worldkit.js';
// Second round, plain: a fat purple arch with a big gold cup on top.
import { gold, shine, GRAPE } from './_plain.js';
import { paint, lamps, setLamps, countdown, line } from './_p_race.js';
const plan = (o) => { const W = clamp(o.width ?? 12, 6, 40); return { W, X: W / 2 + 0.5 }; }, N = 12, LAMP = 4.72, CY = 5.14, BIG = 1.26;
const curve = (w, a, b) => Array.from({ length: N + 1 }, (_, i) => { const t = Math.PI * (1 - i / N), c = Math.cos(t), s = Math.sin(t); return [Math.sign(c) * Math.abs(c) ** 0.6 * w, a + (b - a) * s ** 0.6, 0]; });
const CUP = [[0, 0], [0.4, 0], [0.36, 0.14], [0.13, 0.24], [0.13, 0.38], [0.42, 0.56], [0.56, 0.86], [0.6, 1.2], [0.48, 1.2], [0.4, 0.86], [0, 0.72]];
export function pose(g, state, pop = 0, go = -1) {
  setLamps(g, state, pop); const c = g.getObjectByName('cup'), k = go >= 0 && go < 1 ? Math.sin(go * Math.PI) : 0; c.position.y = CY + k * 0.7; c.rotation.y = go >= 0 && go < 1 ? sstep(0, 1, go) * Math.PI * 2 : 0;
}
export default {
  id: 'kart_gp_gate', label: 'Kart Grand Prix Gate', family: 'Racing', size: [14, 6.65, 1.2],
  build(opts = {}) {
    const { W, X } = plan(opts), m = new Model();
    m.add(smooth(extrude([[-X - 0.55, 0, 0], [-X + 0.5, 0, 0], [-X + 0.32, 1, 0], ...curve(X - 0.28, 3.1, 4.2), [X - 0.32, 1, 0], [X - 0.5, 0, 0], [X + 0.55, 0, 0], [X + 0.38, 1, 0], ...curve(X + 0.36, 3.5, 5.24).reverse(), [-X - 0.38, 1, 0]], 0.9, { bevel: 0.2, round: 0, bseg: 2 }), 0.3), shine(GRAPE), { shade: (x, y) => 0.86 + 0.14 * sstep(0, 3, y) });
    const cup = m.node('cup', [0, CY, 0]); m.add(lathe(CUP, { seg: 12, fillet: 0, cos: 0.3 }), gold(), { in: cup, s: BIG, ao: false });
    for (const s of [-1, 1]) m.add(tube([[s * 0.5, 1.02, 0], [s * 0.86, 1.02, 0], [s * 0.82, 0.68, 0], [s * 0.4, 0.58, 0]], 0.09, 0.09, { seg: 6, rings: 5, caps: false, up: V3(0, 0, 1) }), gold(), { in: cup, s: BIG, ao: false });
    lamps(m, LAMP, 0.62, 0.45, 1.2); line(m, W - 0.2, 0.7, paint());
    const g = m.done({ ao: 0.35 }); pose(g, opts.state === 'count' ? 0 : opts.state ?? 0); return g;
  },
  pose, setLamps,
  animate(g, t, opts = {}) { if (opts.state === 'count') { const c = countdown(t); pose(g, c.state, c.pop, c.go); } else pose(g, opts.state ?? 0); },
  variants: [{ label: 'Waiting', opts: {} }, { label: 'Countdown, moving', opts: { state: 'count' } }, { label: 'Go!', opts: { state: 'go' } }, { label: 'Narrow road, 6 m', opts: { width: 6 } }, { label: 'Wide road, 20 m', opts: { width: 20 } }],
  hitbox: (opts = {}) => { const { X } = plan(opts); return [
    ...[-1, 1].map((s) => ({ type: 'box', size: [0.8, 4.4, 0.9], pos: [s * X, 0, 0], note: 'leg' })),
    { type: 'box', size: [X * 1.74, 0.94, 0.9], pos: [0, 4.22, 0], note: 'top of the arch, can be stood on' },
    { type: 'cylinder', size: [0.75, 1.5], pos: [0, CY, 0], note: 'cup' },
  ]; },
  notes: 'A fat purple arch with a big gold cup on top, so it says Grand Prix from far away. Three lamps turn red one by one and all go green, and on go the cup hops and spins. Both faces look the same. The arch keeps its thickness at any road width.',
};
