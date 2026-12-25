import { THREE, V3, rng } from '../worldkit.js';
// Cut blocks for the Crusher Block. A solid is given as its big flat faces; every edge between them is then cut by a plane of its own,
// so edges stay flat, narrow and sharp, as a chisel (uneven widths, chipped corners) or a mill (even widths) leaves them.
const norm = (n) => { const l = Math.hypot(...n); return n.map((x) => x / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const meet = (a, b, c) => { const bc = cross(b.n, c.n), k = dot(a.n, bc); if (Math.abs(k) < 1e-3) return null; const ca = cross(c.n, a.n), ab = cross(a.n, b.n); return [0, 1, 2].map((i) => (a.d * bc[i] + b.d * ca[i] + c.d * ab[i]) / k); };
export const plane = (n, p, key = '') => { n = norm(n); return { n, d: dot(n, p), key }; };
const clip = (q, n, d) => { const r = []; for (let i = 0; i < q.length; i++) { const A = q[i], B = q[(i + 1) % q.length], x = dot(n, A) - d, y = dot(n, B) - d; if (x <= 1e-7) r.push(A); if ((x < -1e-7 && y > 1e-7) || (x > 1e-7 && y < -1e-7)) { const t = x / (x - y); r.push(A.map((v, k) => v + (B[k] - v) * t)); } } return r; };
// planes -> flat-shaded solid. uv(key, x, y, z, normal) -> [u, v]; tone(key, x, y, z) -> brightness, or [r, g, b]
// skip: keys of faces that nobody can see. They still cut the others but are not built
export function hull(planes, uv, tone = () => 1, skip = []) {
  const P = [], N = [], T = [], C = [];
  for (const f of planes) {
    if (skip.includes(f.key)) continue;
    const a = norm(Math.abs(f.n[1]) < 0.8 ? cross([0, 1, 0], f.n) : cross([0, 0, 1], f.n)), b = cross(f.n, a), o = f.n.map((x) => x * f.d);
    let q = [[-9, -9], [9, -9], [9, 9], [-9, 9]].map(([s, t]) => o.map((x, i) => x + a[i] * s + b[i] * t));
    for (const g of planes) { if (g === f || !q.length) continue; q = clip(q, g.n, g.d); }
    q = q.filter((p, i) => { const r = q[(i + 1) % q.length]; return Math.hypot(p[0] - r[0], p[1] - r[1], p[2] - r[2]) > 1e-4; });
    for (let i = 1; i < q.length - 1; i++) for (const p of [q[0], q[i], q[i + 1]]) { P.push(...p); N.push(...f.n); T.push(...uv(f.key, ...p, f.n)); const c = tone(f.key, ...p); C.push(...(Array.isArray(c) ? c : [c, c, c])); }
  }
  const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(P, 3)); g.setAttribute('normal', new F(N, 3)); g.setAttribute('uv', new F(T, 2)); g.setAttribute('color', new F(C, 3)); return g;
}
// cut every outer edge. w = width set back from the edge, rough = how uneven (0..1), chip = extra bite out of the corners
export function cut(faces, w, { rough = 0, chip = 0, seed = 1 } = {}) {
  const out = faces.slice(), R = rng(seed);
  for (let i = 0; i < faces.length; i++) for (let j = i + 1; j < faces.length; j++) { const a = faces[i], b = faces[j], c = dot(a.n, b.n); if (c > 0.85 || c < -0.5) continue; const p = meet(a, b, { n: norm(cross(a.n, b.n)), d: 0 }); if (!p) continue;
    const t = rough * (R() - 0.5) * 0.5, n = norm(a.n.map((x, k) => x * (1 + t) + b.n[k] * (1 - t))); out.push({ n, d: dot(n, p) - w * (1 + rough * (R() - 0.4)), key: 'edge' }); }
  if (chip) for (let i = 0; i < faces.length; i++) for (let j = i + 1; j < faces.length; j++) for (let k = j + 1; k < faces.length; k++) { const F = [faces[i], faces[j], faces[k]], p = meet(...F); if (!p || Math.abs(dot(F[0].n, cross(F[1].n, F[2].n))) < 0.6) continue; if (faces.some((f) => dot(f.n, p) > f.d + 1e-6)) continue;
    const n = norm([0, 1, 2].map((q) => F.reduce((s, f) => s + f.n[q] * (0.7 + R() * 0.7), 0))); out.push({ n, d: dot(n, p) - chip * (0.55 + R() * 0.9), key: 'edge' }); }
  return out;
}
// six faces of a block standing on y0, half widths at the foot and at the top. Faces are keyed front back right left top bottom
export function block(y0, y1, [ax, az], [bx, bz] = [ax, az], z0 = 0) {
  const h = y1 - y0; return [plane([0, az - bz, h], [0, y0, z0 + az], 'front'), plane([0, az - bz, -h], [0, y0, z0 - az], 'back'), plane([h, ax - bx, 0], [ax, y0, 0], 'right'), plane([-h, ax - bx, 0], [-ax, y0, 0], 'left'), plane([0, 1, 0], [0, y1, 0], 'top'), plane([0, -1, 0], [0, y0, 0], 'bottom')];
}
// drop triangles that are empty or that hide(nx, ny, nz, x, y, z) says nobody can see (face normal and middle)
export function trim(g, hide = () => false) {
  g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, keep = [], A = V3(), B = V3(), D = V3(), n = V3();
  for (let i = 0; i < p.count; i += 3) { A.fromBufferAttribute(p, i); B.fromBufferAttribute(p, i + 1); D.fromBufferAttribute(p, i + 2); n.copy(B).sub(A).cross(V3().copy(D).sub(A)); if (n.length() < 1e-7) continue; n.normalize(); A.add(B).add(D).divideScalar(3); if (!hide(n.x, n.y, n.z, A.x, A.y, A.z)) keep.push(i, i + 1, i + 2); }
  const o = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) { const s = a.itemSize, v = new Float32Array(keep.length * s); keep.forEach((i, j) => { for (let c = 0; c < s; c++) v[j * s + c] = a.array[i * s + c]; }); o.setAttribute(k, new THREE.BufferAttribute(v, s)); } return o;
}
