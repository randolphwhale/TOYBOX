// Whirlpool, second round: a turning bowl of water with big white spiral arms that grow out of a fat foam lip.
import { THREE, Model, TAU, paint, clamp, sstep, smooth } from '../worldkit.js';
import { shine } from './_plain.js';
import { poolSlab, seeThrough, WATER, LIGHT, FOAM, DEEP } from './_p_flow.js';
const SIZE = [8, 3, 8];
const plan = ({ size = SIZE, turn = 1.1, dir = 1 } = {}) => { const [w, h, d] = size, R = Math.max(w, d) / 2; return { R, h, turn, dir, arms: clamp(Math.round(R * 0.75), 2, 5) }; };
// One arm of the spiral: across = round the bowl, up = from the eye to the lip. The bowl repeats it.
const armTex = () => paint('whirl2', 256, 256, [1, 1], (g, W, H) => {
  const im = g.createImageData(W, H), rgb = (c) => [c >> 16 & 255, c >> 8 & 255, c & 255], base = rgb(WATER), deep = rgb(DEEP), pale = rgb(LIGHT), white = rgb(FOAM);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const v = 1 - j / H, p = (((i / W - 1.5 * v) % 1) + 1) % 1, half = 0.17 * sstep(0.04, 0.6, v) - 0.012 + 0.7 * sstep(0.78, 0.95, v), a = Math.abs(p - 0.5), b = Math.abs(p - 0.5 - 0.09 - 0.1 * v), s = 0.012;
    const kw = 1 - sstep(half - s, half + s, a), kp = 1 - sstep(half - s, half + s, b), kd = 1 - sstep(0.1, 0.3, v), o = (j * W + i) * 4; for (let k = 0; k < 3; k++) { let c = base[k] + (deep[k] - base[k]) * kd; c += (pale[k] - c) * kp; im.data[o + k] = c + (white[k] - c) * kw; } im.data[o + 3] = 255; }
  g.putImageData(im, 0, 0);
});
// [radius, height, v]: the eye, the bowl, over the fat lip, and down the outside.
function bowl(R, h, arms, dir) {
  const L = clamp(R * 0.1, 0.17, 0.62), r = R - L * 2, P = [[0, h * 0.1, 0], [r * 0.1, h * 0.12, 0.03]];
  for (const [a, b, v] of [[0.2, 0.42, 0.18], [0.36, 0.62, 0.35], [0.58, 0.77, 0.55], [0.8, 0.85, 0.72]]) P.push([r * a, h * b, v]);
  P.push([r, h - L * 0.5, 0.86], [R - L * 1.65, h + L * 0.2, 0.97], [R - L, h + L * 0.5, 0.985], [R - L * 0.3, h + L * 0.2, 0.985], [R, h - L * 0.45, 0.97], [R - L * 0.5, h - L * 1.1, 0.86], [r * 0.62, h * 0.58, 0.5], [r * 0.36, h * 0.3, 0.3], [r * 0.22, 0, 0.08], [0, 0, 0]);
  const seg = Math.round(clamp(R * 6, 20, 32) / arms) * arms, pos = [], uv = [], idx = [], W = seg + 1;
  P.forEach(([q, y, v], j) => { for (let i = 0; i <= seg; i++) { const u = i / seg, a = (i % seg) / seg * TAU * dir, wave = Math.max(0, 1 - Math.abs(v - 0.985) * 9) * L * 0.25 * Math.cos(u * arms * TAU); pos.push(Math.cos(a) * q, y + wave, Math.sin(a) * q); uv.push(u * arms, v);
    if (j && i < seg) { const o = (j - 1) * W + i, e = o + W; if (dir < 0) idx.push(o, e, o + 1, o + 1, e, e + 1); else idx.push(o, o + 1, e, o + 1, e + 1, e); } } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return smooth(g, 0.2);
}
export default {
  id: 'whirl', label: 'Whirlpool', family: 'Water', size: SIZE,
  build(opts = {}) {
    const { R, h, arms, dir } = plan(opts), m = new Model();
    m.add(bowl(R, h, arms, dir), shine(0xffffff, { tex: armTex(), reflect: 0.03, glow: 0.3 }), { in: m.node('funnel'), ao: false });
    if (opts.water) m.add(poolSlab(R * 2 + 3, h, R * 2 + 3, R * 0.93), seeThrough(0.45), { ao: false, shadow: false });
    return m.done({ ao: 0 });
  },
  animate(group, t, opts = {}) { const { turn, dir } = plan(opts), f = group.getObjectByName('funnel'); if (f) f.rotation.y = -((t * turn) % TAU) * dir; }, // the arms screw inwards as it turns
  variants: [{ label: 'Normal, 8 x 3 x 8 m', opts: {} }, { label: 'In a pool (how it looks in a level)', opts: { water: true } }, { label: 'Little plughole', opts: { size: [3, 1.5, 3] } }, { label: 'Giant maelstrom, turning the other way', opts: { size: [16, 5, 16], dir: -1, turn: 0.8 } }],
  hitbox: (opts = {}) => { const { R, h } = plan(opts); return [{ type: 'cylinder', size: [R, h], pos: [0, 0, 0], sensor: true, note: 'whirlpool: it spins you round, pulls you in and sucks you down' }]; },
  notes: 'A turning bowl of water with a fat foam lip. Big white arms grow out of the lip and screw down into the eye, so you can see from far away which way it drags you. Put its top at the water surface. Bigger ones gain more arms. Nothing in it is solid.',
};
