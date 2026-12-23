import { THREE, V3, TAU } from '../worldkit.js';
import { skinWater, tubeSkin, tickWater } from './_p_water.js';
// opts.points: the middle line [[x, y, z], ...] in metres; opts.radius; opts.closed (a ring). As before, the tube rests on y = 0.
const line = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
const ARCH = line(10, (t) => [0, Math.sin(t * Math.PI) * 4, (t - 0.5) * 12]); // the old default: 12 m long, 4 m rise
const WAVE = line(12, (t) => [(t - 0.5) * 14, t * 2, Math.sin(t * TAU) * 3]);
const RING = line(15, (t) => { const a = t * 15 / 16 * TAU; return [Math.cos(a) * 5, 0, Math.sin(a) * 5]; });
const SPIRAL = line(32, (t) => [Math.cos(t * 2 * TAU) * 4, t * 7.5, Math.sin(t * 2 * TAU) * 4]);
function spec({ points = ARCH, radius = 1.6, closed = false } = {}) {
  const low = Math.min(...points.map((p) => p[1])), v = points.map((p) => V3(p[0], p[1] - low + radius, p[2])); if (v.length === 2) v.splice(1, 0, v[0].clone().lerp(v[1], 0.5));
  return { curve: new THREE.CatmullRomCurve3(v, closed, 'centripetal'), radius, closed };
}
export default {
  id: 'water_tube', label: 'Water Tube', family: 'Water', size: [4, 6, 12],
  build(opts = {}) { const { curve, radius, closed } = spec(opts); return skinWater(tubeSkin(curve, radius, closed), 0.045); },
  animate(group, t) { tickWater(t); },
  variants: [{ label: 'Arch', opts: {} }, { label: 'Wave', opts: { points: WAVE } }, { label: 'Ring', opts: { points: RING, closed: true, radius: 1.2 } }, { label: 'Spiral', opts: { points: SPIRAL, radius: 1.4 } }],
  hitbox: (opts = {}) => { const { curve, radius: r, closed } = spec(opts), n = Math.max(3, Math.ceil(curve.getLength() / (r * 0.8))); return Array.from({ length: n }, (_, i) => { const p = curve.getPointAt(closed ? i / n : i / (n - 1)); return { type: 'sphere', size: [r], pos: [p.x, p.y, p.z], sensor: true, note: 'water: swim along it' }; }); },
  notes: 'A fat tube of clear water bent through the air: swim in at one end and out at the other. The path is free, so it can be an arch, a wave, a ring or a spiral.',
};
