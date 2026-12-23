import { THREE, V3, metreUV } from '../worldkit.js';
// Shared by the level gates and portals: the finish that makes a shape look built instead of moulded.
// Why it exists: smooth() averages every face equally, so a narrow bevel bends the light across the whole flat face beside it and
// everything looks like clay. crisp() weights by area: big faces stay flat, and only the narrow bevel turns the light.
export function crisp(g, cos = 0.3) {
  if (g.index) { const h = g.toNonIndexed(); g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(h.attributes)) g.setAttribute(k, a); }
  const p = g.attributes.position, n = p.count, out = new Float32Array(n * 3), F = [], at = new Map(), A = V3(), B = V3(), C = V3();
  for (let i = 0; i < n; i += 3) {
    A.fromBufferAttribute(p, i); B.fromBufferAttribute(p, i + 1).sub(A); C.fromBufferAttribute(p, i + 2).sub(A); const f = B.clone().cross(C), area = f.length() / 2; if (area > 0) f.divideScalar(area * 2); F.push([f, area]);
    for (let j = 0; j < 3; j++) { const k = [p.getX(i + j), p.getY(i + j), p.getZ(i + j)].map((x) => Math.round(x * 2e4)).join(); (at.get(k) || at.set(k, []).get(k)).push(i / 3); }
  }
  // flat neighbours count as one face, however the triangles happen to be cut
  const big = F.map(([f, a]) => a); const plane = new Map(); F.forEach(([f, a], i) => { A.fromBufferAttribute(p, i * 3); const k = [f.x, f.y, f.z].map((x) => Math.round(x * 50)).join() + '|' + Math.round(A.dot(f) * 200); plane.set(k, (plane.get(k) || 0) + a); big[i] = k; });
  const W = big.map((k) => plane.get(k) ** 2);
  for (let i = 0; i < n; i++) {
    const me = F[(i / 3) | 0][0], k = [p.getX(i), p.getY(i), p.getZ(i)].map((x) => Math.round(x * 2e4)).join(), seen = new Set(); A.set(0, 0, 0);
    for (const t of at.get(k)) { if (seen.has(big[t])) continue; if (F[t][0].dot(me) > cos) { seen.add(big[t]); A.addScaledVector(F[t][0], W[t]); } }
    if (A.lengthSq() < 1e-20) A.copy(me); A.normalize(); out.set([A.x, A.y, A.z], i * 3);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3)); return g;
}
// Colour the vertices: fn(position, normal) -> hex. Shadows can shift in hue, which `shade` (brightness only) cannot do. Multiplies the material colour.
export function hue(g, fn) {
  if (g.index) g = g.toNonIndexed(); const p = g.attributes.position, n = g.attributes.normal, o = new Float32Array(p.count * 3), P = V3(), N = V3(), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { c.set(fn(P.fromBufferAttribute(p, i), N.fromBufferAttribute(n, i))); o.set([c.r, c.g, c.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(o, 3)); return g;
}
export const blend = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), Math.max(0, Math.min(1, t))).getHex();
// Lay a painted picture on a shape: fn(position, faceNormal) -> [u, v], both 0..1 on the picture. The normal is the face's, so a corner never smears.
export function lay(g, fn) {
  if (g.index) g = g.toNonIndexed(); const p = g.attributes.position, uv = new Float32Array(p.count * 2), A = V3(), B = V3(), C = V3();
  for (let i = 0; i < p.count; i += 3) { A.fromBufferAttribute(p, i); B.fromBufferAttribute(p, i + 1); C.fromBufferAttribute(p, i + 2); const f = B.clone().sub(A).cross(C.clone().sub(A)).normalize(); [A, B, C].forEach((q, j) => uv.set(fn(q, f), (i + j) * 2)); }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
export { metreUV };
// The sunlit faces cast the shadow. By default the far side does, and then a bright sliver shows on the shaded side wherever two solid parts meet.
export const solid = (mat) => { mat.shadowSide = THREE.FrontSide; return mat; };
