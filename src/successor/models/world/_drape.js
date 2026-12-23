// Shared by md_spawner, md_guard_target and md_bumper_scorer: lay flat shapes on a curved body so nothing floats or cuts in.
import { THREE, V3, smooth, extrude, clamp } from '../worldkit.js';
// surf(x, y) -> Vector3 on the body. x = metres sideways (or an angle, the body decides), y = height.
export const normalOf = (surf, x, y, e = 0.01) => { const a = surf(x + e, y).sub(surf(x - e, y)), b = surf(x, y + e).sub(surf(x, y - e)); return a.cross(b).normalize(); };
// flat geometry (front view, z = thickness) wrapped onto the body, its z = 0 plane lying `lift` above the surface
export function drape(geo, surf, { x = 0, y = 0, rot = 0, lift = 0 } = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, c = Math.cos(rot), s = Math.sin(rot);
  for (let i = 0; i < p.count; i++) { const X = p.getX(i), Y = p.getY(i), u = x + X * c - Y * s, v = y + X * s + Y * c, q = surf(u, v).addScaledVector(normalOf(surf, u, v), p.getZ(i) + lift); p.setXYZ(i, q.x, q.y, q.z); }
  return smooth(g, 0.55);
}
// Open grid sheet: pt(u, v) -> Vector3, u left to right and v bottom to top seen from the front. uv in metres (w x h). flip = seen from the other side.
export function sheet(nu, nv, pt, { w = 1, h = 1, flip = false } = {}) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = pt(i / nu, j / nv); pos.push(q.x, q.y, q.z); uv.push(i / nu * w, j / nv * h); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; if (flip) idx.push(a, d, b, a, c, d); else idx.push(a, b, d, a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return smooth(g);
}
// Cloth patch: a rounded, slightly puffed rectangle laid on the body (its edge tucks under the surface)
export function patch(surf, x, y, w, h, { rot = 0, lift = 0.03, n = 6 } = {}) {
  const c = Math.cos(rot), s = Math.sin(rot), sq = (t) => clamp(t * 1.18, -1, 1);
  return sheet(n, n, (u, v) => { const a = u * 2 - 1, b = v * 2 - 1, edge = Math.max(Math.abs(a), Math.abs(b)) > 0.99, X = sq(a) * w / 2 * (1 - 0.04 * b * b), Y = sq(b) * h / 2 * (1 - 0.04 * a * a), U = x + X * c - Y * s, V = y + X * s + Y * c; return surf(U, V).addScaledVector(normalOf(surf, U, V), edge ? -0.02 : lift); }, { w, h });
}
// Zigzag crack drawn as one tapering outline: pts = [[x, y, halfWidth], ...]
export function crackPts(pts) {
  const L = [], R = []; pts.forEach(([x, y, w], i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; L.push([x - dy / l * w, y + dx / l * w, 0]); R.push([x + dy / l * w, y - dx / l * w, 0]); });
  return [...R, ...L.reverse()];
}
export const crack = (pts, d = 0.03) => extrude(crackPts(pts), d, { bevel: 0, round: 0, steps: 1 });
export const seat = (surf, x, y, lift = 0) => { const p = surf(x, y), n = normalOf(surf, x, y); return { p: p.addScaledVector(n, lift).toArray(), r: [-Math.asin(clamp(n.y, -1, 1)), Math.atan2(n.x, n.z), 0] }; }; // position + turn for a part whose +Z should point out of the body
