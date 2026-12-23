import { THREE, V3, metreUV, smooth, spread, sstep } from '../worldkit.js';
// Shared by the Side Block, the Ledge Platform and the Dungeon Wall: shapes swept round a rounded rectangle, and a cheap soft-edged stone.
// Everything is in metres; a bigger piece gets more of it, never stretched.
export function outline(w, d, r, pitch = 0) { // [x, z, normal x, normal z, q] anticlockwise seen from above; q runs 0..1 across each scallop
  const o = [], X = w / 2 - r, Z = d / 2 - r, side = [[1, 0, d, Z], [0, -1, w, X], [-1, 0, d, Z], [0, 1, w, X]];
  side.forEach(([nx, nz, , half], s) => { const tx = nz, tz = -nx, cx = nx * X, cz = nz * Z, n = pitch ? Math.max(1, Math.round(half * 2 / pitch)) : 1, Q = pitch ? [0, 0.16, 0.5, 0.84] : [0];
    for (let i = 0; i < n; i++) for (const q of Q) { const u = -half + (i + q) / n * half * 2; o.push([cx + nx * r + tx * u, cz + nz * r + tz * u, nx, nz, q]); } o.push([cx + nx * r + tx * half, cz + nz * r + tz * half, nx, nz, 1]);
    const [mx, mz] = side[(s + 1) % 4], k = Math.SQRT1_2, ex = (nx + mx) * k, ez = (nz + mz) * k; o.push([cx + tx * half + ex * r, cz + tz * half + ez * r, ex, ez, 0]); });
  return o;
}
// prof(point) -> [[out, y, k], ...] from the bottom up; k shrinks the whole outline towards the middle (roofs). lid closes the top flat, floor the bottom.
export function sweep(P, prof, { lid = true, floor = false, cos = 0.3 } = {}) {
  const R = P.map((p) => prof(p).map(([o, y, k = 1]) => V3(p[0] * k + p[2] * o, y, p[1] * k + p[3] * o))), n = P.length, m = R[0].length, pos = [], tri = (...l) => l.forEach((v) => pos.push(v.x, v.y, v.z)), mid = (j) => V3(0, R[0][j].y, 0);
  for (let i = 0; i < n; i++) { const a = R[i], b = R[(i + 1) % n]; for (let j = 0; j < m - 1; j++) tri(a[j], b[j], b[j + 1], a[j], b[j + 1], a[j + 1]); if (lid) tri(mid(m - 1), a[m - 1], b[m - 1]); if (floor) tri(mid(0), b[0], a[0]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); smooth(metreUV(g), cos); const N = g.attributes.normal, Y = g.attributes.position, hi = R[0][m - 1].y, lo = R[0][0].y; // lid and floor are lit as calm planes
  for (let i = 0; i < N.count; i += 3) for (const [on, y, s] of [[lid, hi, 1], [floor, lo, -1]]) if (on && [0, 1, 2].every((k) => Math.abs(Y.getY(i + k) - y) < 1e-4)) for (let k = 0; k < 3; k++) N.setXYZ(i + k, 0, s, 0);
  return g;
}
export const stone = (w, h, d, r = 0.12) => sweep(outline(w, d, r), () => [[-r * 0.8, 0], [0, r], [0, h - r], [-r * 0.8, h]], { floor: true, cos: 0.25 });
export { spread, sstep };
