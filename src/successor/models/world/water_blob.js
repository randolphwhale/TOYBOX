import { Model, ball, sstep, TAU } from '../worldkit.js';
import { shine } from './_plain.js';
import { skinWater, ballSkin, tickWater } from './_p_water.js';
const dims = ({ size, shape } = {}) => { const s = size || (shape === 'pill' ? [8, 4, 4] : [4, 4, 4]); return [s, shape === 'pill' ? Math.max(0, s[0] - s[1]) : 0]; };
const BUBBLES = [[-0.42, 0.2, 0.1], [0.36, 0.3, 0.15], [0.1, -0.4, 0.12]]; // across, front to back, size as a share of the ball
export default {
  id: 'water_blob', label: 'Water Blob', family: 'Water', size: [4, 4, 4],
  build(opts = {}) {
    const [[w, h, d], long] = dims(opts), r = Math.min(w, h, d) / 2, m = new Model(); // three fat air bubbles say: full of water, not glass
    BUBBLES.forEach(([x, z, s], i) => m.add(ball(r * s, 8, 6), shine(0xe6fffb, { opacity: 0.7, glow: 0.3 }), { in: m.node('bubble' + i, [x * (w / 2 - r * 0.2), h / 2, z * d / 2]), ao: false, shadow: false }));
    const g = m.done({ ao: 0 }); g.traverse((o) => { if (o.isMesh) o.renderOrder = 1.5; }); // between the far and the near side of the water
    g.add(skinWater(ballSkin(w, h, d, long), 0.06 * r)); return g;
  },
  animate(group, t, opts = {}) {
    tickWater(t); const h = dims(opts)[0][1];
    BUBBLES.forEach((_, i) => { const b = group.getObjectByName('bubble' + i), k = (t / 6 + i * 0.37 + 0.3) % 1; if (b) { b.position.y = h / 2 + (k - 0.5) * h * 0.8; b.scale.setScalar(Math.max(0.001, sstep(0, 0.12, k) * (1 - sstep(0.88, 1, k))) * (1 + 0.06 * Math.sin(k * TAU * 5))); } });
  },
  variants: [{ label: 'Ball', opts: {} }, { label: 'Small', opts: { size: [2.4, 2.4, 2.4] } }, { label: 'Pill', opts: { shape: 'pill' } }, { label: 'Big egg', opts: { size: [9, 6, 7] } }],
  hitbox: (opts = {}) => { const [[w, h, d], long] = dims(opts), z = { sensor: true, note: 'water: swim in any direction' };
    if (w - long === h && h === d) { const n = long ? Math.ceil(long / (h * 0.3)) + 1 : 1; return Array.from({ length: n }, (_, i) => ({ type: 'sphere', size: [h / 2], pos: [n > 1 ? (i / (n - 1) - 0.5) * long : 0, h / 2, 0], ...z })); }
    return Array.from({ length: 6 }, (_, i) => { const y = (i + 0.5) / 3 - 1, k = Math.sqrt(1 - y * y) * 0.86; return { type: 'box', size: [w * k, h / 6, d * k], pos: [0, i * h / 6, 0], ...z }; }); },
  notes: 'A wobbling ball of clear water that hangs in the air, with one big shine, a pale edge and three fat air bubbles. You leap in, swim in any direction and jump out again. It also comes as a long pill or an egg.',
};
