import { THREE, metreUV, smooth, TAU } from '../worldkit.js';
// Shared by the mechanical hazards: a plump slab with rounded corners, stacked from [inset, y] rows, bottom to top. Closed at both ends.
// Corners keep their radius r at any size. bow pushes the middle of each side outward, in metres.
export function slab(w, d, rows, { r = 0.3, seg = 3, bow = 0, cos = 0.45 } = {}) {
  const loop = [], X = w / 2 - r, Z = d / 2 - r, pos = [];
  for (const [sx, sz, q] of [[1, 1, 0], [1, -1, 1], [-1, -1, 2], [-1, 1, 3]]) {
    for (let i = 0; i <= seg; i++) { const a = (q + i / seg) * TAU / 4; loop.push([sx * X, sz * Z, Math.sin(a), Math.cos(a), 1]); }
    if (bow) loop.push([[X + r, 0], [0, -Z - r], [-X - r, 0], [0, Z + r]][q].concat([[1, 0], [0, -1], [-1, 0], [0, 1]][q], 0));
  }
  // corner points: centre + normal * (r - inset); side middles: edge + normal * (bow - inset)
  const at = ([ins, y]) => loop.map(([x, z, nx, nz, c]) => { const k = c ? r - ins : bow - ins; return [x + nx * k, y, z + nz * k]; }), R = rows.map(at), n = loop.length;
  for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < n; i++) { const a = R[j][i], b = R[j][(i + 1) % n], c = R[j + 1][i], e = R[j + 1][(i + 1) % n]; pos.push(...a, ...b, ...e, ...a, ...e, ...c); }
  const y0 = rows[0][1], y1 = rows[rows.length - 1][1];
  for (let i = 0; i < n; i++) { const k = (i + 1) % n; pos.push(0, y0, 0, ...R[0][k], ...R[0][i], 0, y1, 0, ...R[R.length - 1][i], ...R[R.length - 1][k]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return smooth(metreUV(g), cos);
}
