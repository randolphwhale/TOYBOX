// The Slope and the Hill in one closed skin of grass: as planets, whose edges are as round as their pull (play/groundShapes.js), and a
// Slope that is covered in grass on every side. Metres, from the middle of the foot.
import * as THREE from 'three';
import { riseOf, domeOut, fallOf, ringUp } from '../play/groundShapes.js';
import { geometry } from './planetMesh.js';

const TAU = Math.PI * 2, Q = Math.PI / 2, SOFT = 0.22; // SOFT: how round the edges of ordinary land are
class Skin {
  constructor() { this.p = []; this.n = []; this.i = []; }
  put(x, y, z, nx, ny, nz) { const l = Math.hypot(nx, ny, nz) || 1; this.p.push(x, y, z); this.n.push(nx / l, ny / l, nz / l); return this.p.length / 3 - 1; }
  tri(a, b, c) { const P = this.p, N = this.n, e = (i, k) => P[i * 3 + k] - P[a * 3 + k], x = [e(b, 1) * e(c, 2) - e(b, 2) * e(c, 1), e(b, 2) * e(c, 0) - e(b, 0) * e(c, 2), e(b, 0) * e(c, 1) - e(b, 1) * e(c, 0)]; if (Math.hypot(...x) < 1e-9) return;
    const s = x.reduce((m, v, k) => m + v * (N[a * 3 + k] + N[b * 3 + k] + N[c * 3 + k]), 0); if (s >= 0) this.i.push(a, b, c); else this.i.push(a, c, b); }
  rows(A, B) { for (let k = 1; k < A.length; k++) { this.tri(A[k - 1], A[k], B[k]); this.tri(A[k - 1], B[k], B[k - 1]); } }
  done() { return geometry(this.p, this.n, this.p.filter((_, k) => k % 3 < 2).map((v) => v / 4), this.i); }
}
const turnBy = (from, to) => { let a = to - from; while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };

function slopeSkin(shape, planet) {
  const [w, h, d] = shape.size, r = planet ? shape.r : Math.min(SOFT, h * 0.3, d * 0.2, w * 0.2), k = shape.curve, f = riseOf(k), loop = []; // once round it, seen from the side: { q, y, nq, ny, r }
  const arc = (q, y, from, sweep, rad) => { const n = Math.max(1, Math.ceil(Math.abs(sweep) / 0.22)); for (let i = 0; i <= n; i++) { const a = from + sweep * i / n, nq = Math.cos(a), ny = Math.sin(a); loop.push({ q: q + nq * rad, y: y + ny * rad, nq, ny, r: rad }); } };
  const steps = k ? Math.max(16, Math.min(60, Math.ceil(Math.hypot(d, h) / 0.6))) : Math.max(2, Math.ceil(d / 4)), low = -Math.PI / 2;
  if (planet) { // the inner slope, grown by r
    const D = d / 2 - r, H = h - 2 * r, lean = (t) => Math.atan2(2 * D, -H * (1 + k * (6 * t * (1 - t) - 1))), at = (t) => [t * 2 * D - D, r + H * f(t)];
    arc(-D, r, low, turnBy(low, Math.PI) + turnBy(Math.PI, lean(0)), r); for (let i = 1; i < steps; i++) { const t = i / steps, a = lean(t), [q, y] = at(t); loop.push({ q: q + Math.cos(a) * r, y: y + Math.sin(a) * r, nq: Math.cos(a), ny: Math.sin(a), r }); }
    arc(D, r + H, lean(1), -lean(1), r); arc(D, r, 0, low, r);
  } else {
    const D = d / 2, slant = (t) => Math.atan2(d, -h * (1 + k * (6 * t * (1 - t) - 1))), t1 = 1 - r / d * (1 - Math.cos(slant(1))), a1 = slant(t1), q1 = t1 * d - D, y1 = h * f(t1);
    loop.push({ q: -D, y: 0, nq: 0, ny: -1, r: 0 }); for (let i = 0; i <= steps; i++) { const t = t1 * i / steps, a = slant(t), y = h * f(t); if (i < steps) loop.push({ q: t * d - D, y, nq: Math.cos(a), ny: Math.sin(a), r: Math.min(r, y * 0.4) }); }
    arc(q1 - Math.cos(a1) * r, y1 - Math.sin(a1) * r, a1, -a1, r); const off = D - loop.at(-1).q; for (const p of loop) if (p.nq > 0.999) p.q += off; arc(D - r, r, 0, low, r);
  }
  loop.push({ ...loop[0] });
  const S = new Skin(), W = w / 2, cols = [], m = Math.max(1, Math.ceil((w - 2 * r) / 4)), row = (side, a, flat) => loop.map((p) => { const sn = Math.sin(a), cs = Math.cos(a), x = flat === undefined ? side * (W - p.r * (1 - sn)) : flat * (W - p.r), back = p.r * (1 - cs); return S.put(x, p.y - p.ny * back, -(p.q - p.nq * back), side * sn, p.ny * cs, -p.nq * cs); });
  for (let i = 5; i >= 1; i--) cols.push(row(-1, i / 5 * Math.PI / 2)); for (let i = 0; i <= m; i++) cols.push(row(1, 0, 2 * i / m - 1)); for (let i = 1; i <= 5; i++) cols.push(row(1, i / 5 * Math.PI / 2));
  for (let i = 1; i < cols.length; i++) S.rows(cols[i - 1], cols[i]);
  for (const s of [-1, 1]) { // the flat of either side
    const pts = []; for (const p of loop) { const q = p.q - p.nq * p.r, y = p.y - p.ny * p.r, was = pts.at(-1); if (!was || Math.hypot(q - was.x, y - was.y) > 1e-4) pts.push(new THREE.Vector2(q, y)); } if (pts[0].distanceTo(pts.at(-1)) < 1e-4) pts.pop();
    const ids = pts.map((p) => S.put(s * W, p.y, -p.x, s, 0, 0)); for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(pts, [])) S.tri(ids[a], ids[b], ids[c]); }
  return S.done();
}
function hillSkin(shape) {
  const [w, h, d] = shape.size, r = shape.r, A = w / 2 - r, B = d / 2 - r, H = h - 2 * r, k = shape.dome, n = Math.max(12, Math.min(40, Math.ceil(Math.hypot(w, d, h) / 1.1))), cols = Math.max(32, Math.min(120, Math.ceil(Math.PI * Math.sqrt(Math.max(w, d) / 2 / 0.05)))), S = new Skin(), fall = fallOf(k), rows = [];
  const ring = (o, y, tilt) => Array.from({ length: cols + 1 }, (_, i) => { const a = i / cols * TAU, c = Math.cos(a), s = Math.sin(a), l = Math.hypot(c / A, s / B), N = tilt(c / A / l, s / B / l, l); return S.put(A * o * c + N[0] * r, r + y + N[1] * r, B * o * s + N[2] * r, ...N); });
  const lean = (s) => { const out = 1 - k + k * Math.PI / 2 * Math.cos(s * Math.PI / 2), up = (1 - k) * Math.PI / 2 * Math.sin(Math.PI * s) + k * Math.PI / 2 * Math.sin(s * Math.PI / 2); return (l) => Math.atan2(out, H * up * l); }, by = (a) => (x, z) => [x * Math.cos(a), Math.sin(a), z * Math.cos(a)];
  for (let i = 0; i <= n; i++) { const s = i / n, at = lean(s); rows.push(ring(domeOut(k, s), H * fall(domeOut(k, s)), (x, z, l) => by(at(l))(x, z))); }
  const rim = lean(1); for (let i = 1; i <= 12; i++) rows.push(ring(1, 0, (x, z, l) => { const a = rim(l); return by(a + (-Math.PI / 2 - a) * i / 12)(x, z); })); rows.push(ring(1e-6, 0, () => [0, -1, 0]));
  for (let i = 1; i < rows.length; i++) S.rows(rows[i - 1], rows[i]); return S.done();
}
// All the way round a cut through the ring: over the top, down the outline, along underneath and up the hole
function ringSkin(shape, planet) {
  const [w, h, d] = shape.size, R = shape.round, r = planet ? shape.r : Math.min(SOFT, h * 0.2, shape.band * 0.2), b = shape.band - 2 * r, A = w / 2 - shape.band + r, B = d / 2 - shape.band + r, H = h - 2 * r, brim = H * (1 - R), cut = []; // k: from the hole to the outline, y: height, a: which way it faces (0 out, 90 degrees up), all of the ring that is r smaller
  const n = R ? Math.max(14, Math.min(40, Math.ceil(b / 0.7))) : Math.max(2, Math.min(8, Math.ceil(b / 4))), face = (s) => Math.atan2(b * 0.5 * Q * Math.cos(s * Q), H * R * Q * Math.sin(s * Q)), at = (s) => 0.5 + 0.5 * Math.sin(s * Q);
  const arc = (k, y, from, to) => { const m = Math.max(1, Math.ceil(Math.abs(to - from) / 0.24)); for (let i = 0; i <= m; i++) cut.push({ k, y, a: from + (to - from) * i / m }); }, ends = R ? [face(-1), face(1)] : [Q, Q];
  arc(0, brim, Math.PI, ends[0]); for (let i = 1; i < n; i++) { const s = i / n * 2 - 1, k = R ? at(s) : i / n; cut.push({ k, y: R ? brim + H * R * Math.cos(s * Q) : brim, a: R ? face(s) : Q }); } arc(1, brim, ends[1], 0);
  arc(1, 0, 0, -Q); arc(0, 0, -Q, -Math.PI);
  const cols = Math.max(36, Math.min(140, Math.ceil(Math.PI * Math.sqrt(Math.max(w, d) / 2 / 0.05)))), S = new Skin();
  const row = ({ k, y, a }) => Array.from({ length: cols + 1 }, (_, i) => { const t = i / cols * TAU, c = Math.cos(t), s = Math.sin(t), p = A + b * k, q = B + b * k, l = Math.hypot(c / p, s / q), nx = c / p / l, nz = s / q / l, tilt = Math.cos(a), up = Math.sin(a); return S.put(p * c + nx * tilt * r, r + y + up * r, q * s + nz * tilt * r, nx * tilt, up, nz * tilt); });
  const rows = cut.map(row); rows.push(row(cut[0])); for (let i = 1; i < rows.length; i++) S.rows(rows[i - 1], rows[i]); return S.done();
}
export const groundSkin = (shape, planet) => (shape.kind === 'ring' ? ringSkin(shape, planet) : shape.kind === 'slope' ? slopeSkin(shape, planet) : hillSkin(shape));
