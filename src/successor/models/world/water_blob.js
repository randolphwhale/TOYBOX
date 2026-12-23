import { rng, TAU, mix } from '../worldkit.js';
import { skinWater, ballSkin, addBubbles, poseBubbles, tickWater } from './_water.js';
const dims = ({ size, shape } = {}) => { const s = size || (shape === 'pill' ? [8, 4, 4] : [4, 4, 4]); return [s, shape === 'pill' ? Math.max(0, s[0] - s[1]) : 0]; };
export default {
  id: 'water_blob', label: 'Water Blob', family: 'Water', size: [4, 4, 4],
  build(opts = {}) {
    const [[w, h, d], long] = dims(opts), g = skinWater(ballSkin(w, h, d, long), 0.03 * Math.min(w, h, d) / 2), R = rng(7), n = Math.min(24, Math.round(5 + w * d * 0.12)), P = Array.from({ length: n }, () => [R() * TAU, Math.sqrt(R()) * 0.55]);
    addBubbles(g, { n, life: 7, path: (i, k) => { const [a, r] = P[i], x = Math.cos(a + k) * r, z = Math.sin(a + k) * r, y = Math.sqrt(1 - r * r) * 0.84; return [x * (w - long) / 2 + long * (((i * 0.618) % 1) - 0.5), h / 2 + mix(-y, y, k) * h / 2, z * d / 2]; } });
    return g;
  },
  animate(group, t) { tickWater(t); poseBubbles(group, t); },
  variants: [{ label: 'Ball', opts: {} }, { label: 'Small', opts: { size: [2.4, 2.4, 2.4] } }, { label: 'Pill', opts: { shape: 'pill' } }, { label: 'Big egg', opts: { size: [9, 6, 7] } }],
  hitbox: (opts = {}) => { const [[w, h, d], long] = dims(opts), z = { sensor: true, note: 'water: swim in any direction' };
    if (w - long === h && h === d) { const n = long ? Math.ceil(long / (h * 0.3)) + 1 : 1; return Array.from({ length: n }, (_, i) => ({ type: 'sphere', size: [h / 2], pos: [n > 1 ? (i / (n - 1) - 0.5) * long : 0, h / 2, 0], ...z })); }
    return Array.from({ length: 6 }, (_, i) => { const y = (i + 0.5) / 3 - 1, k = Math.sqrt(1 - y * y) * 0.86; return { type: 'box', size: [w * k, h / 6, d * k], pos: [0, i * h / 6, 0], ...z }; }); },
  notes: 'A wobbling ball of water that hangs in the air. You leap in, swim in any direction and jump out again. Air bubbles rise inside it, so you can tell it is full of water and not glass. It also comes as a long pill or any egg shape.',
};
