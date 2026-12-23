// Waterfall, second round: one fat curtain of water that rolls over the edge and lands in a row of white puffs.
import { THREE, Model, smooth, clamp, spread } from '../worldkit.js';
import { shine } from './_plain.js';
import { flowTex, runFlow, foamMat, puff } from './_p_flow.js';
const SIZE = [2, 4, 0.6], SPEED = 2.6;
// Side view as [z, y], from the cliff at the back, round the shoulder and down. Only the shoulder and the foot need rows.
function side(h, d, T) {
  const z0 = -d / 2, z1 = d / 2 - T, r = Math.min(z1 - z0, h * 0.4, 0.9), y0 = h - T, P = [[z0, y0]];
  if (z1 - r - z0 > 0.1) P.push([z1 - r, y0]);
  for (let i = 1; i <= 4; i++) { const a = i / 4 * Math.PI / 2; P.push([z1 - r + Math.sin(a) * r, y0 - (1 - Math.cos(a)) * r]); }
  P.push([z1 + 0.02, (y0 - r) * 0.5], [z1 + 0.04, 0]); return P;
}
// Cross-section: soft fat folds in front, flat behind.
function curtain(w, h, d) {
  const T = Math.min(0.26, d * 0.4), P = side(h, d, T), n = Math.max(1, Math.round(w / 0.68)), per = w > 6 ? 3 : 4, sec = [];
  for (let i = 0; i <= n * per; i++) { const u = i / (n * per), f = (i % per) / per, end = Math.min(u, 1 - u) * w; sec.push([(u - 0.5) * w, T * (end < 0.01 ? 0 : 0.55 + 0.45 * Math.sin(Math.PI * f))]); }
  sec.push([w / 2 - 0.06, -T * 0.6], [-w / 2 + 0.06, -T * 0.6], sec[0]);
  const pos = [], uv = [], idx = [], W = sec.length; let s = 0;
  P.forEach((p, j) => { const a = P[Math.max(0, j - 1)], b = P[Math.min(P.length - 1, j + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nz = (a[1] - b[1]) / l, ny = (b[0] - a[0]) / l;
    if (j) s += Math.hypot(p[0] - P[j - 1][0], p[1] - P[j - 1][1]);
    for (const [x, o] of sec) { pos.push(x, p[1] + ny * o, p[0] + nz * o); uv.push(x, -s); } });
  for (let j = 0; j < P.length - 1; j++) for (let i = 0; i < W - 1; i++) { const a = j * W + i, b = a + W; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const o = pos.length / 3; for (let i = 0; i < W - 1; i++) { pos.push(...pos.slice(i * 3, i * 3 + 3)); uv.push(sec[i][0], 0); } for (let i = 1; i < W - 2; i++) idx.push(o, o + i, o + i + 1); // end that meets the cliff
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return smooth(g, 0.3);
}
export default {
  id: 'waterfall', label: 'Waterfall', family: 'Water', size: SIZE,
  build({ size = SIZE, speed = SPEED, foot = 0 } = {}) { // foot: lifts the foam to the surface of a pool when the fall reaches down to its floor
    const [w, h, d] = size, m = new Model(), z = d / 2 - 0.05, y = Math.min(foot, h * 0.8), wide = w > 6;
    m.add(curtain(w, h, d), shine(0xffffff, { tex: flowTex(speed), reflect: 0.03, glow: 0.3 }), { in: m.node('fall'), ao: false });
    const A = [m.node('foam0', [0, y, z]), m.node('foam1', [0, y, z])];
    spread(w + 0.2, 0.72, 2).forEach(({ x, i }) => { const r = [0.46, 0.38, 0.5, 0.4][i % 4] * clamp(w / 1.6, 0.72, 1); m.add(puff(r, wide ? 7 : 12), foamMat(), { in: A[i % 2], p: [x, 0, i % 2 ? 0.12 : 0], ao: false }); });
    return m.done({ ao: 0 });
  },
  animate(group, t, { speed = SPEED } = {}) { // the streaks run down; the puffs swell in turn
    runFlow(t, speed); for (let i = 0; i < 2; i++) { const f = group.getObjectByName('foam' + i), k = Math.sin(t * 5 + i * Math.PI); if (f) f.scale.set(1, 1 + 0.16 * k, 1 + 0.06 * k); }
  },
  variants: [{ label: 'Normal, 2 x 4 m', opts: {} }, { label: 'Little spout', opts: { size: [1, 1.8, 0.6] } }, { label: 'Wide, 8 x 4 m', opts: { size: [8, 4, 0.6] } }, { label: 'Tall, 4 x 10 m', opts: { size: [4, 10, 1.2] } }],
  hitbox: ({ size: [w, h, d] = SIZE } = {}) => [{ type: 'box', size: [w, h, d], pos: [0, 0, 0], sensor: true, note: 'falling water: you can walk through it' }, { type: 'box', size: [w * 1.1, 1.2, 1.4], pos: [0, 0, 0.7], sensor: true, note: 'foam: swimmers here are pushed away from the fall' }],
  notes: 'One fat curtain of water rolls over the edge and lands in a row of white puffs. A few big white streaks slide down it. A wider fall gets more folds and more puffs, and nothing stretches. You can walk through it.',
};
