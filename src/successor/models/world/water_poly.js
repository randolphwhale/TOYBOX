import { TAU } from '../worldkit.js';
import { poolWater, zoneBoxes, tickWater } from './_water.js';
// opts.points: the outline as [[x, z], ...] drawn inside 8 x 8 m. opts.size stretches that drawing, exactly as the game scales a lake.
const SIZE = [8, 2, 8], round = (n, f) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU, r = f(a); return [Math.cos(a) * r, Math.sin(a) * r]; });
const POND = round(40, (a) => 3.6 + 0.3 * Math.sin(2 * a + 0.5) + 0.15 * Math.cos(3 * a)); // the old default pond
const LAGOON = round(56, (a) => 3.3 + 0.45 * Math.sin(3 * a) + 0.25 * Math.cos(5 * a + 1));
const RIVER = (() => { const L = [], R = [], n = 24; for (let i = 0; i <= n; i++) { const t = i / n, z = (t - 0.5) * 8, x = Math.sin(t * TAU) * 1.6, w = 0.9 + 0.25 * Math.sin(t * 9); L.push([x - w, z]); R.push([x + w, z]); } return [...L, ...R.reverse()]; })();
const STAR = round(10, (a) => (Math.round(a / TAU * 10) % 2 ? 1.9 : 4));
const outline = ({ points = POND, size = SIZE } = {}) => points.map((p) => [p[0] * size[0] / 8, p[1] * size[2] / 8]);
export default {
  id: 'water_poly', label: 'Lake', family: 'Water', size: SIZE,
  build(opts = {}) { return poolWater({ outline: outline(opts), h: (opts.size || SIZE)[1] }); },
  animate(group, t) { tickWater(t); },
  variants: [{ label: 'Pond', opts: {} }, { label: 'Big lagoon', opts: { points: LAGOON, size: [20, 3, 16] } }, { label: 'Winding river', opts: { points: RIVER, size: [10, 1, 20] } }, { label: 'Star pool', opts: { points: STAR, size: [8, 1, 8] } }],
  hitbox: (opts = {}) => zoneBoxes(outline(opts), (opts.size || SIZE)[1]),
  notes: 'Water in any outline you draw: ponds, lagoons, winding rivers, even a star. The foam rim follows every bend and corner. You swim in it.',
};
