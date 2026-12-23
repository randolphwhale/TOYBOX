import { Model, THREE, TAU, extrude, rng, spread } from '../worldkit.js';
// Second round, plain: toy theatre scenery. Three big cut-outs stand one behind another, pale at the back and bright in front.
import { plain } from './_plain.js';
const SIZE = [24, 10, 0.5], TOP = [0.86, 0.6, 0.34]; // how high each cut-out reaches
const LOOK = { hills: [0xb4e8d8, 0x92e07c, 0x4fc24a], forest: [0xb4e6d2, 0x66c894, 0x2fa564], castle: [0xe6d6fa, 0xc0a8f0, 0x967ae0], city: [0xffe0c0, 0xffb48a, 0xf58668], cave: [0xc8b4ec, 0x9c84d4, 0x7460b8], clouds: [0xdcebff, 0xf0f7ff, 0xffffff] };
// top edge from left to right, in metres. Shapes keep their size; a wider backdrop gets more of them.
const humps = (list, w, step, f) => { const n = Math.round(w / step), o = []; for (let i = 0; i <= n; i++) { const x = -w / 2 + i / n * w; let y = 0; for (const [c, r, h] of list) { const t = Math.abs(x - c) / r; if (t < 1) y = Math.max(y, h * f(t)); } o.push([x, y]); } return o; };
const DRAW = {
  round(w, H, R, r, lo, f = (t) => Math.sqrt(1 - t * t)) { return humps(spread(w, r).map(({ x, p }) => [x + (R() - 0.5) * p * 0.3, p * 1.02, H * (lo + (1 - lo) * R())]).concat([[-w / 2, r, H * lo], [w / 2, r, H * lo]]), w, r / 9, f); },
  hills: (w, H, R, k, s) => DRAW.round(w, H, R, [6.4, 5.2, 4.2][k] * s, 0.5), clouds: (w, H, R, k, s) => DRAW.round(w, H, R, [3.4, 2.9, 2.5][k] * s, 0.66),
  forest: (w, H, R, k, s) => { const o = []; for (const { x, p } of spread(w, [3.4, 3, 2.7][k] * s)) { const h = H * (0.72 + 0.28 * R()), q = p / 2; o.push([x - q + 0.01, h * 0.42], [x - q * 0.72, h * 0.66, 0.5], [x, h, 0.7], [x + q * 0.72, h * 0.66, 0.5], [x + q - 0.01, h * 0.42]); } return o; }, // a row of plump firs
  cave: (w, H, R, k) => { const o = []; for (const { x, p } of spread(w, [4.6, 3.8, 3.2][k])) { const h = H * (0.55 + 0.45 * R()), q = p / 2, T = Math.min(q * 0.36, 0.7); o.push([x - q, H * 0.16, 0.8], [x - q * 0.56, h * 0.42, 0.9], [x - T, h, T * 0.9], [x + T, h, T * 0.9], [x + q * 0.56, h * 0.42, 0.9]); } o.push([w / 2, H * 0.15]); return o; },
  castle: (w, H, R, k) => { const o = [], W = H * 0.55; for (const { i, x, p } of spread(w, [6, 5, 4.4][k])) { const t = p * 0.21, h = H * (i % 2 ? 0.62 : 0.72 + 0.04 * R()); o.push([x - p / 2, W], [x - t, W], [x - t, h], [x - t * 1.5, h], [x, h + H * 0.28, 0.1], [x + t * 1.5, h], [x + t, h], [x + t, W], [x + p / 2 - 0.01, W]); } return o; }, // walls and towers with pointed roofs
  city: (w, H, R, k) => { const o = []; for (const { i, x, p } of spread(w, [3.8, 3.3, 2.8][k])) { const h = H * ([0.95, 0.6, 0.8, 0.5, 0.7][(i + k * 2) % 5] + 0.05 * R()); const q = p / 2 - 0.22, y = H * 0.36; o.push([x - p / 2 + 0.01, y], [x - q, y], [x - q, h, 0.4], [x + q, h, 0.4], [x + q, y]); } return o; },
};
const lookOf = (o) => (LOOK[o.look] ? o.look : 'hills'), NAMES = ['far', 'mid', 'near'];
export default {
  id: 'vw_backdrop', label: 'Backdrop', family: 'Side view kit', size: SIZE,
  build(opts = {}) {
    const m = new Model(), [w, h, d] = opts.size || SIZE, look = lookOf(opts), T = d * 0.24;
    LOOK[look].forEach((c, k) => { const edge = DRAW[look](w, h * TOP[k], rng(look.length * 7 + k * 13), k, Math.min(1, Math.max(0.45, h / 10))), o = [[-w / 2, 0, 0], [w / 2, 0, 0], ...edge.reverse().map(([x, y, r = 0]) => [Math.max(-w / 2, Math.min(w / 2, x)), Math.max(0.05, y), r])];
      m.add(extrude(o, T, { bevel: 0, round: 0, steps: 2 }), plain(c, { glow: 0.35 }), { in: m.node(NAMES[k], [0, 0, (k - 1) * (d - T) / 2]), ao: false }); });
    return m.done({ ao: 0 });
  },
  animate(g, t, opts = {}) { const a = lookOf(opts) === 'clouds' ? 0.2 : 0; NAMES.forEach((n, k) => { const q = g.getObjectByName(n); if (q) { q.position.x = a * Math.sin(t * TAU / 12 + k * 2); q.position.y = 0; } }); },
  variants: [{ label: 'Hills, 24 x 10 m', opts: {} }, { label: 'Forest', opts: { look: 'forest' } }, { label: 'Castle', opts: { look: 'castle' } }, { label: 'City', opts: { look: 'city' } }, { label: 'Cave', opts: { look: 'cave' } }, { label: 'Clouds', opts: { look: 'clouds' } }, { label: 'Small, 8 x 5 m, hills', opts: { size: [8, 5, 0.5], parallax: 0 } }],
  hitbox: (opts = {}) => { const [w, h, d] = opts.size || SIZE; return opts.parallax === 0 ? [{ type: 'box', size: [w, h * 0.55, d], pos: [0, 0, 0], note: 'solid, because it never moves' }] : []; },
  notes: 'Toy theatre scenery: three big cut-outs one behind another, pale at the back and bright in front. Hills, forest, castle, city, cave and clouds. A wider one gets more hills or houses, never stretched ones. It slides with the camera, so it is not solid; with parallax at 0 it stays put and is.',
};
