// Shared shapes for the side view land pieces (Side Block, Ledge Platform, Dungeon Wall): rounded footprints, rings swept round them,
// cushion-faced stones, and a small sampler that keeps every texture at its size in metres inside one shared picture.
import { THREE, V3, clamp, smooth, metreUV, rng } from '../worldkit.js';

// Points round a rounded rectangle, starting at the front left corner and going counter-clockwise seen from above.
// cuts(L) -> sorted positions 0..L along a side of length L. Each point: x, z on the outline, outward nx, nz, side 0..3, u along that side, s = metres so far.
export function outline(w, d, r, cuts) {
  const out = []; let s0 = 0;
  for (let k = 0; k < 4; k++) {
    const L = k % 2 ? d : w, D = k % 2 ? w : d, a = k * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a);
    for (const u of cuts(L)) {
      if (u >= L - 1e-6) continue; const x = u - L / 2, e = L / 2 - r, over = clamp((Math.abs(x) - e) / r, 0, 1) * Math.sign(x) * Math.PI / 4;
      const nx = Math.sin(over), nz = Math.cos(over), px = clamp(x, -e, e) + nx * r, pz = D / 2 - r + nz * r;
      out.push({ x: px * ca + pz * sa, z: -px * sa + pz * ca, nx: nx * ca + nz * sa, nz: -nx * sa + nz * ca, side: k, u, L, s: s0 + u });
    }
    s0 += L;
  }
  out.total = s0; return out;
}
export const cornerCuts = (r, n = 2) => (L) => [...Array.from({ length: n + 1 }, (_, i) => r * i / n), ...Array.from({ length: n + 1 }, (_, i) => L - r + r * i / n)];
// Skin round an outline. prof(p) -> [{ o: metres outward, y, v?, k?: brightness }...] from bottom to top; uv = [metres round, v ?? y].
export function wrap(P, prof, { uv = null, cos = 0.35 } = {}) {
  const pos = [], tx = [], col = [], idx = [], n = P.length; let m = 0;
  for (let i = 0; i <= n; i++) { const p = P[i % n], s = i === n ? P.total : p.s, q = prof(p, i % n); m = q.length;
    for (const { o, y, v, k = 1 } of q) { pos.push(p.x + p.nx * o, y, p.z + p.nz * o); const t = uv ? uv(s, v ?? y) : [s, v ?? y]; tx.push(...t); col.push(k, k, k); } }
  for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + m, c = b + 1, d = a + 1; idx.push(a, b, c, a, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(tx, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return smooth(g, cos);
}
// Height field over a rectangle: cuts in x and z, f(x, z) -> [y, brightness], uv(x, z). Faces up (or down).
export function sheet(X, Z, f, uv, { down = false } = {}) {
  const pos = [], tx = [], col = [], idx = [], m = X.length;
  for (const z of Z) for (const x of X) { const [y, k = 1] = f(x, z); pos.push(x, y, z); tx.push(...uv(x, z)); col.push(k, k, k); }
  for (let j = 0; j < Z.length - 1; j++) for (let i = 0; i < m - 1; i++) { const a = j * m + i, b = a + 1, c = a + m, d = c + 1; down ? idx.push(a, b, d, a, d, c) : idx.push(a, d, b, a, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(tx, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// A fat stone face looking along +Z: flat middle, two rolled rings, back edge at z = 0. Only what can be seen (38 triangles, 22 when lite).
export function cushion(w, h, out = 0.07, r = 0.09, { seed = 0, lip = 0.62, lite = false } = {}) {
  r = Math.min(r, w * 0.3, h * 0.3); const R = rng(seed * 37 + 11), j = Array.from({ length: 4 }, () => [R() * 0.018, R() * 0.018]);
  const ring = (inset, z, cut) => { const X = w / 2 - inset, Y = h / 2 - inset, c = Math.min(cut, X * 0.8, Y * 0.8); return [[-X + c, -Y], [X - c, -Y], [X, -Y + c], [X, Y - c], [X - c, Y], [-X + c, Y], [-X, Y - c], [-X, -Y + c]].map(([x, y], i) => { const q = j[i >> 1]; return V3(x - Math.sign(x) * q[0], y - Math.sign(y) * q[1], z); }); };
  const L = lite ? [ring(0, 0, r * 0.75), ring(r * 0.7, out, r * 0.5)] : [ring(0, 0, r * 0.75), ring(r * 0.25, out * 0.72, r * 0.72), ring(r, out, r * 0.45)], K = lite ? [lip, 1] : [lip, 0.95, 1], e = L.length - 1, pos = [], col = [], put = (a, b, c) => { for (const [l, i] of [a, b, c]) { const p = L[l][i % 8]; pos.push(p.x, p.y, p.z); col.push(K[l], K[l], K[l]); } };
  for (let l = 0; l < e; l++) for (let i = 0; i < 8; i++) { put([l, i], [l, i + 1], [l + 1, i + 1]); put([l, i], [l + 1, i + 1], [l + 1, i]); }
  for (let i = 1; i < 7; i++) put([e, 0], [e, i], [e, i + 1]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return smooth(metreUV(g), 0.2);
}
export const hash = (...a) => { let h = 2166136261; for (const v of a) { h ^= Math.round(v * 16) + 0x9e37; h = Math.imul(h, 16777619); h ^= h >>> 13; } h = Math.imul(h ^ (h >>> 15), 2246822519); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
// Every face of a box piece: fn(place(x, y, out) -> p, r) for front, right, back, left
export function faces(w, d, fn) { for (let k = 0; k < 4; k++) { const L = k % 2 ? d : w, D = k % 2 ? w : d, a = k * Math.PI / 2, c = Math.cos(a), s = Math.sin(a); fn((x, y, o = 0) => ({ p: [x * c + (D / 2 + o) * s, y, -x * s + (D / 2 + o) * c], r: [0, a, 0] }), L, k); } }
