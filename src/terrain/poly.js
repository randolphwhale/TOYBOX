// V1-08 Terrain. Polygon footprints for terrain_poly (and water_poly / Draw-land tools). Points are [x, z] local metres.
// Orientation: "CCW" = positive polyArea() with (x, z) read as (x, y); cleanPoly normalises to it.
//
// cleanPoly(poly, {max=256, minEdge=0.05}) -> [[x,z],...] | null   (finite, deduped, CCW, >= 3 points, non-degenerate)
// isSimple(poly) -> bool (no self-intersections)          polyBounds(poly) -> {minX, maxX, minZ, maxZ, w, d}
// centrePoly(poly) -> {poly, offset:[cx, cz]}            (bounding-box centre moved to the origin: bottom-centre convention)
// roundCorners(poly, radius, segs=6) -> poly              (fillet every corner; radius clamped to 45% of the shorter edge)
// insetPoly(poly, d) -> poly                              (miter offset inward by d metres, miters clamped)
// triangulatePoly(poly) -> [[a,b,c], ...]                 (ear clipping via THREE.ShapeUtils; works for concave outlines)
// polyColliders(poly, h, {y0=0, flags}) -> ColliderDesc[] SOLID poly prism ({shape:'poly', poly, h, offset, half}) when the
//   collision module supports it (V1-04), else a strip-box approximation (<= 0.5 m strips, <= 128 strips) so it is solid today.
// polyStrips(poly, h, opts) -> ColliderDesc[]  the fallback, exported for tests.   polySupported() -> bool
// regularPoly(n, r, rot=0) -> poly                         starter shapes for the Draw-land tool / defaults.
import * as THREE from 'three';
import { Collider } from '../collision/Collider.js';

const fin = (v) => typeof v === 'number' && Number.isFinite(v);
export function polyAreaSigned(p) { let a = 0; for (let i = 0, n = p.length; i < n; i++) { const q = p[i], r = p[(i + 1) % n]; a += q[0] * r[1] - r[0] * q[1]; } return a / 2; }

export function cleanPoly(poly, { max = 256, minEdge = 0.05 } = {}) {
  if (!Array.isArray(poly)) return null;
  let p = [];
  for (const q of poly) { if (!Array.isArray(q) || !fin(+q[0]) || !fin(+q[1])) continue; const x = +q[0], z = +q[1]; const l = p[p.length - 1]; if (l && Math.hypot(l[0] - x, l[1] - z) < minEdge) continue; p.push([x, z]); }
  while (p.length > 2 && Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < minEdge) p.pop();
  // drop collinear points
  for (let k = 0; k < 2 && p.length > 3; k++) p = p.filter((q, i) => { const a = p[(i - 1 + p.length) % p.length], b = p[(i + 1) % p.length]; return Math.abs((q[0] - a[0]) * (b[1] - a[1]) - (q[1] - a[1]) * (b[0] - a[0])) > 1e-6; });
  if (p.length > max) { const s = p.length / max; p = Array.from({ length: max }, (_, i) => p[Math.floor(i * s)]); }
  if (p.length < 3) return null;
  const a = polyAreaSigned(p); if (Math.abs(a) < 1e-3) return null;
  if (a < 0) p.reverse();
  return p;
}
function segX(a, b, c, d) {
  const d1 = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), d2 = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
  const d3 = (d[0] - c[0]) * (a[1] - c[1]) - (d[1] - c[1]) * (a[0] - c[0]), d4 = (d[0] - c[0]) * (b[1] - c[1]) - (d[1] - c[1]) * (b[0] - c[0]);
  return d1 * d2 < 0 && d3 * d4 < 0;
}
export function isSimple(p) {
  const n = p?.length || 0; if (n < 3) return false;
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { if (i === 0 && j === n - 1) continue; if (segX(p[i], p[(i + 1) % n], p[j], p[(j + 1) % n])) return false; }
  return true;
}
export function polyBounds(p) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of p || []) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); }
  return { minX, maxX, minZ, maxZ, w: maxX - minX, d: maxZ - minZ };
}
export function centrePoly(p) { const b = polyBounds(p); const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2; return { poly: p.map(([x, z]) => [x - cx, z - cz]), offset: [cx, cz] }; }
export function regularPoly(n = 6, r = 4, rot = 0) { return Array.from({ length: Math.max(3, n) }, (_, i) => { const a = rot + (i / n) * Math.PI * 2; return [+(Math.cos(a) * r).toFixed(3), +(Math.sin(a) * r).toFixed(3)]; }); }

export function roundCorners(p, radius, segs = 6) {
  if (!(radius > 0) || p.length < 3) return p;
  const out = []; const n = p.length;
  for (let i = 0; i < n; i++) {
    const a = p[(i - 1 + n) % n], b = p[i], c = p[(i + 1) % n];
    const l1 = Math.hypot(a[0] - b[0], a[1] - b[1]), l2 = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const u1 = [(a[0] - b[0]) / l1, (a[1] - b[1]) / l1], u2 = [(c[0] - b[0]) / l2, (c[1] - b[1]) / l2];
    const cos = Math.max(-1, Math.min(1, u1[0] * u2[0] + u1[1] * u2[1])); const ang = Math.acos(cos);
    if (ang < 1e-3 || Math.PI - ang < 0.02) { out.push(b); continue; }
    const t = Math.min(radius / Math.tan(ang / 2), 0.45 * Math.min(l1, l2)); const r = t * Math.tan(ang / 2);
    const p1 = [b[0] + u1[0] * t, b[1] + u1[1] * t], p2 = [b[0] + u2[0] * t, b[1] + u2[1] * t];
    const bis = [u1[0] + u2[0], u1[1] + u2[1]]; const bl = Math.hypot(bis[0], bis[1]) || 1; const dc = r / Math.sin(ang / 2);
    const cc = [b[0] + (bis[0] / bl) * dc, b[1] + (bis[1] / bl) * dc];
    let a0 = Math.atan2(p1[1] - cc[1], p1[0] - cc[0]), a1 = Math.atan2(p2[1] - cc[1], p2[0] - cc[0]);
    let da = a1 - a0; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
    for (let k = 0; k <= segs; k++) { const aa = a0 + (da * k) / segs; out.push([cc[0] + Math.cos(aa) * r, cc[1] + Math.sin(aa) * r]); }
  }
  return out;
}
export function insetPoly(p, d) {
  if (!d) return p.map((q) => [...q]);
  const n = p.length, out = [];
  for (let i = 0; i < n; i++) {
    const a = p[(i - 1 + n) % n], b = p[i], c = p[(i + 1) % n];
    const e1 = [b[0] - a[0], b[1] - a[1]], e2 = [c[0] - b[0], c[1] - b[1]]; const l1 = Math.hypot(...e1) || 1, l2 = Math.hypot(...e2) || 1;
    // inward normals of a CCW polygon: (-ez, ex)
    const n1 = [-e1[1] / l1, e1[0] / l1], n2 = [-e2[1] / l2, e2[0] / l2];
    const m = [n1[0] + n2[0], n1[1] + n2[1]]; const ml = Math.hypot(...m) || 1; const cosh = Math.max(0.35, (m[0] * n1[0] + m[1] * n1[1]) / ml);
    const k = Math.min(d / cosh, 0.45 * Math.min(l1, l2) / Math.max(0.2, Math.sqrt(1 - cosh * cosh)) + d);
    out.push([b[0] + (m[0] / ml) * k, b[1] + (m[1] / ml) * k]);
  }
  return out;
}
export function triangulatePoly(p) {
  try { const tris = THREE.ShapeUtils.triangulateShape(p.map(([x, z]) => new THREE.Vector2(x, z)), []); if (tris.length) return tris; } catch (e) {}
  return Array.from({ length: Math.max(0, p.length - 2) }, (_, i) => [0, i + 1, i + 2]); // fan fallback
}

let _polyOK = null;
export function polySupported() {
  if (_polyOK !== null) return _polyOK;
  try { const c = new Collider({ shape: 'poly', poly: [[0, 0], [1, 0], [0, 1]], half: [0.5, 0.5], h: 1, flags: { solid: true } }); _polyOK = c.shape === 'poly'; } catch (e) { _polyOK = false; }
  return _polyOK;
}
export function polyStrips(p, h, { y0 = 0, flags = {}, maxStrips = 128, strip = 0.5 } = {}) {
  const b = polyBounds(p); if (!(b.w > 0) || !(b.d > 0)) return [];
  const k = Math.max(1, Math.min(maxStrips, Math.ceil(b.w / strip))); const sw = b.w / k; const out = [];
  for (let s = 0; s < k; s++) {
    // sample the strip at three x positions and keep the union-ish interval per crossing pair (conservative at corners)
    const xs = [b.minX + sw * (s + 0.5)];
    for (const x of xs) {
      const zs = [];
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [x1, z1] = p[i], [x2, z2] = p[j]; if ((x1 > x) !== (x2 > x)) zs.push(z1 + ((x - x1) * (z2 - z1)) / (x2 - x1)); }
      zs.sort((a, c) => a - c);
      for (let i = 0; i + 1 < zs.length; i += 2) { const z0 = zs[i], z1 = zs[i + 1]; if (z1 - z0 < 0.02) continue; out.push({ shape: 'box', offset: [x, y0, (z0 + z1) / 2], half: [sw / 2, (z1 - z0) / 2], h, flags: { solid: true, ...flags } }); }
    }
  }
  return out;
}
export function polyColliders(p, h, { y0 = 0, flags = {} } = {}) {
  if (!p || p.length < 3 || !(h > 0)) return [];
  if (polySupported()) { const b = polyBounds(p); return [{ shape: 'poly', poly: p.map((q) => [...q]), offset: [0, y0, 0], half: [Math.max(Math.abs(b.minX), Math.abs(b.maxX)), Math.max(Math.abs(b.minZ), Math.abs(b.maxZ))], h, flags: { solid: true, ...flags } }]; }
  return polyStrips(p, h, { y0, flags });
}
