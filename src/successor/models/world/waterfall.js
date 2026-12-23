// Waterfall: fused, rounded strands of water that roll over a lip and land in a heap of foam. The craft of the paint is in _flow.js.
import { THREE, rng, mix, clamp, TAU, smooth, skinGrid, V3 } from '../worldkit.js';
import { tickWater } from './_water.js';
import { fallMat, motes, puff, drop, ribbonGeo } from './_flow.js';
const SIZE = [2, 4, 0.6];

// The path of the water seen from the side, as [z, y]: out of the cliff at the back, over the lip, and down.
function fallPath(h, d, T) {
  const z0 = -d / 2, z1 = d / 2 - T / 2 - 0.09, r = Math.min(z1 - z0, 1.1, h * 0.5), y0 = h - T / 2 - 0.05, P = [[z0, y0], [z0 + 0.07, y0]], zc = z1 - r;
  if (zc - z0 > 0.18) P.push([zc, y0]);
  for (let i = 1; i <= 6; i++) { const a = i / 6 * Math.PI / 2; P.push([zc + Math.sin(a) * r, y0 - (1 - Math.cos(a)) * r]); }
  const lipZ = P.findIndex((p) => p[0] > zc + r * 0.45), yb = y0 - r, n = clamp(Math.round(yb / 0.8), 3, 14); for (let i = 1; i <= n; i++) P.push([z1 + 0.05 * (i / n), yb * (1 - i / n)]);
  let s = 0; const S = P.map((p, i) => (i ? (s += Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1])) : 0)), s0 = S[lipZ];
  return P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return { z: p[0], y: p[1], nz: -(b[1] - a[1]) / l, ny: (b[0] - a[0]) / l, s: S[i] - s0 }; });
}
// strands about half a metre wide, each a little different; more width means more strands
function strands(w) { const R = rng(17), n = Math.max(2, Math.round(w / 0.5)), k = Array.from({ length: n }, () => 0.62 + R() ** 1.5 * 0.95), sum = k.reduce((a, b) => a + b), out = []; let x = -w / 2; for (const q of k) { const l = q / sum * w; out.push({ x0: x, x1: x + l, amp: 0.65 + R() * 0.45, ph: R() * TAU }); x += l; } return out; }

function sheet(w, h, d) {
  const T = Math.min(0.34, d * 0.5), path = fallPath(h, d, T), L = strands(w), cols = [], per = w > 6 ? 4 : 6, e = Math.min(T * 0.6, w * 0.2);
  const end = (x) => { const q = clamp((Math.abs(x) - (w / 2 - e)) / e); return Math.sqrt(Math.max(0, 1 - q * q)); };
  L.forEach((s, j) => { for (let i = 0; i < per + (j === L.length - 1 ? 1 : 0); i++) { const q = -Math.cos(i / per * Math.PI), x = mix(s.x0, s.x1, q * 0.5 + 0.5); cols.push({ x, f: 1, k: Math.pow(Math.max(0, 1 - q * q), 0.55), s, e: end(x) }); } });
  const nb = L.length * 2; for (let i = 1; i < nb; i++) { const x = w / 2 - i / nb * w; cols.push({ x, f: -1, k: 0.5 - 0.5 * Math.cos(i * Math.PI), s: L[Math.min(L.length - 1, i >> 1)], e: end(x) }); } cols.push(cols[0]);
  const pos = [], A = [], idx = [], uv = [], W = cols.length;
  path.forEach((p, r) => cols.forEach((c) => {
    const roll = Math.exp(-(((p.s - 0.1) / 0.32) ** 2)), sway = 1 + 0.22 * Math.sin(p.s * 1.5 + c.s.ph), flat = r === 0 ? 0.75 : 1;
    const o = c.f > 0 ? c.e * flat * (T * (0.34 + 0.12 * roll) + c.k * c.s.amp * sway * (0.085 + 0.06 * roll)) : -c.e * flat * T * (0.42 + 0.1 * c.k);
    pos.push(c.x, p.y + p.ny * o, p.z + p.nz * o); A.push(c.x + (c.f < 0 ? 0.77 : 0), p.s, p.y, c.f > 0 ? c.k * Math.min(1, c.e * 1.3) : 0.3); uv.push(c.x, p.s); }));
  for (let r = 0; r < path.length - 1; r++) for (let i = 0; i < W - 1; i++) { const a = r * W + i, b = a + 1, c = a + W, e2 = c + 1; idx.push(a, c, b, b, c, e2); }
  const nF = cols.filter((c) => c.f > 0).length; // close the end that comes out of the cliff
  { const o = pos.length / 3; for (let i = 0; i < W; i++) { pos.push(...pos.slice(i * 3, i * 3 + 3)); A.push(0, 0, 9, -1); uv.push(0, 0); } let i = 0, j = W - 1; while (i < j - 1) { if (i < nF - 1 && (cols[i + 1].x <= cols[j].x || j < nF)) { idx.push(o + i, o + i + 1, o + j); i++; } else { idx.push(o + i, o + j - 1, o + j); j--; } } }
  const g = ribbonGeo({ position: [pos, 3], uv: [uv, 2], aA: [A, 4] }, idx); smooth(g, 0.2); return { g, front: path[path.length - 1].z + T * 0.4 };
}
// The scalloped mat of foam the water lands on: thick rounded edge, aqua in the middle
function collar(w, z0, z1) {
  const hw = w / 2 + 0.1, rz = (z1 - z0) / 2, cz = (z0 + z1) / 2, r = Math.min(rz, hw), per = 2 * (2 * (hw - r)) + TAU * r, n = Math.max(8, Math.round(per / 0.36)), seg = n * (n > 24 ? 4 : 6);
  const edge = (u) => { let s = u * per; const a = 2 * (hw - r); if (s < a) return [-(hw - r) + s, rz, 0, 1]; s -= a; if (s < Math.PI * r) { const q = s / r; return [hw - r + Math.sin(q) * r, Math.cos(q) * rz, Math.sin(q), Math.cos(q)]; } s -= Math.PI * r; if (s < a) return [hw - r - s, -rz, 0, -1]; s -= a; const q = s / r; return [-(hw - r) - Math.sin(q) * r, -Math.cos(q) * rz, -Math.sin(q), -Math.cos(q)]; };
  const rows = [[0, 0.004], [-0.01, 0.055], [-0.09, 0.07], [-0.4, 0.04]];
  return skinGrid(seg, rows.length - 1, (u, v) => { const [x, z, nx, nz] = edge(u), [o, y] = rows[Math.round(v * (rows.length - 1))], k = Math.abs(Math.sin(u * n * Math.PI)), q = Math.max(-r * 0.9, o + (k - 0.75) * 0.13 * (1 - Math.min(1, -o * 2.2))); return V3(x + nx * q, y, cz + z + nz * q); }, { capB: true });
}
function foam(w, front, h, foot) {
  const R = rng(5), list = [], seg = w > 5 ? 8 : 10, big = (x) => 1 + 0.22 * Math.sin(x * 1.15 + 2 + 1.6 * Math.sin(x * 0.43)), n = Math.max(2, Math.round(w / 0.52)), at = (i, m) => -w / 2 + (i + 0.5) / m * w; list.push({ geo: collar(w, -0.36, front + 0.46), c: [0, 0, 0], tint: (p) => (p.y < 0.045 && p.y > 0.03 ? 0.75 : 0.0), ph: 0.1 });
  for (let i = 0; i < n; i++) list.push({ geo: puff((0.29 + R() * 0.11) * big(at(i, n)), { seg }), c: [at(i, n) + (R() - 0.5) * 0.08, 0.1, front + 0.03 + R() * 0.05], ph: R() });
  for (let i = 0; i <= n; i++) list.push({ geo: puff(0.15 + R() * 0.07, { seg: 8 }), c: [clamp(at(i - 0.5, n), -w / 2 - 0.02, w / 2 + 0.02) + (R() - 0.5) * 0.1, 0.06, front + 0.24 + R() * 0.06], ph: R() });
  for (let i = 0; i < n; i++) if (i % 2 === 0 || n < 4) list.push({ geo: puff(0.17 + R() * 0.05, { seg: 8 }), c: [at(i, n), 0.06, -0.16], ph: R() });
  // puffs that well up at the foot and roll away
  for (let i = 0; i < n; i++) list.push({ geo: puff(0.15 + R() * 0.07, { seg: 8 }), c: [at((i * 7 + 2) % n, n) + 0.2 * (R() - 0.5), 0.2, front], v: [(R() - 0.5) * 0.3, 0.02, 0.32], life: 1.5 + R() * 0.7, ph: R(), ease: 0.35 });
  // spray
  for (let i = 0; i < n * 2; i++) { const up = 1.9 + R() * 1.1; list.push({ geo: drop(0.04 + R() * 0.034), c: [at(i / 2, n), 0.2, front + 0.05], v: [(R() - 0.5) * 0.9, up, 0.35 + R() * 0.4], g: 6.5, life: (up + Math.sqrt(up * up + 1.6)) / 6.5, ph: R(), ease: 0.12 }); }
  const m = motes(list, { name: 'foam' }); m.position.y = Math.min(foot, h * 0.8); return m;
}
export default {
  id: 'waterfall', label: 'Waterfall', family: 'Water', size: SIZE,
  build({ size = SIZE, speed = 2.6, foot = 0 } = {}) { // foot: raise the foam to the surface of a pool when the fall reaches down to the pool's floor
    const [w, h, d] = size, g = new THREE.Group(); g.userData.node = true; const { g: geo, front } = sheet(w, h, d), m = new THREE.Mesh(geo, fallMat(speed)); m.name = 'fall'; m.renderOrder = 2.5; m.castShadow = true; m.receiveShadow = false; g.add(m, foam(w, front, h, foot)); return g;
  },
  animate(group, t) { tickWater(t); },
  variants: [{ label: 'Normal, 2 x 4 m', opts: {} }, { label: 'Little spout', opts: { size: [1, 1.8, 0.6] } }, { label: 'Wide, 8 x 4 m', opts: { size: [8, 4, 0.6] } }, { label: 'Tall, 4 x 10 m', opts: { size: [4, 10, 1.2] } }],
  hitbox: ({ size: [w, h, d] = SIZE } = {}) => [{ type: 'box', size: [w, h, d], pos: [0, 0, 0], sensor: true, note: 'falling water: you can walk through it' }, { type: 'box', size: [w * 1.1, 1.2, 1.4], pos: [0, 0, 0.7], sensor: true, note: 'foam: swimmers here are pushed away from the fall' }],
  notes: 'A thick sheet of water made of plump strands that roll over a foaming lip and crash into a heap of white puffs. Painted streaks slide down it, puffs well up and roll away, and little drops hop out. The flat back edge fits against a cliff top. Make it wider and it gains more strands and more foam; nothing stretches. You can walk through it.',
};
