// Shared by climb_rope and swing_rope: real twisted rope, big tied knots, whipping bands and a frayed tassel. All hang down from y = 0.
import { V3, TAU, mix, clamp, skinGrid, tube, loft, mergeGeos } from '../worldkit.js';

export const ROPE = 0xffd488, RAD = Math.PI / 180;
// Three-strand laid rope from y0 down to y1. The rows turn with the lay, so the grooves stay crisp with few triangles.
export function laidRope(y0, y1, R = 0.1, { lay = R * 7, seg = 9, step = lay / (Math.abs(y1 - y0) > 7 ? 6 : 7.5) } = {}) {
  const rings = Math.max(4, Math.ceil(Math.abs(y1 - y0) / step));
  return skinGrid(seg, rings, (u, v) => { const y = mix(y0, y1, v), k = Math.abs(Math.sin(u * 3 * Math.PI)), a = u * TAU + y / lay * TAU, r = R * (0.76 + 0.3 * k); return V3(Math.sin(a) * r, y, Math.cos(a) * r); });
}
export const laidShade = (R) => (x, y, z) => mix(0.7, 1.08, clamp((Math.hypot(x, z) / R - 0.76) / 0.24)); // dark grooves, bright strands
// A true trefoil tied round the rope: the strand passes over and under itself. r = overall size.
export function tiedKnot(r = 0.27, { rings = 30, seg = 6, tall = 1 } = {}) {
  const w = r * 0.3, c = r * 0.5, a = r * 0.22, at = (t) => { const q = c + a * Math.cos(3 * t); return V3(Math.sin(2 * t) * q, Math.sin(3 * t) * r * 0.33 * tall, Math.cos(2 * t) * q); };
  return skinGrid(seg, rings, (u, v) => { const t = (v % 1) * TAU, p = at(t), T = at(t + 0.01).sub(at(t - 0.01)).normalize(), n = V3(Math.sin(2 * t) * Math.cos(3 * t), Math.sin(3 * t), Math.cos(2 * t) * Math.cos(3 * t)); // frame leans on the ring the strand winds round, so it never kinks
    n.addScaledVector(T, -n.dot(T)).normalize(); const b = T.clone().cross(n), k = u * TAU; return p.addScaledVector(n, Math.cos(k) * w).addScaledVector(b, Math.sin(k) * w); });
}
export const knotShade = (r) => (x, y, z) => mix(0.66, 1.08, clamp((Math.hypot(x, z) / r - 0.35) / 0.5));
// n turns of cord bound round a rope of radius R, centred on y
export function whipping(y, R, n = 3, w = 0.035, seg = 10) {
  const S = []; for (let i = 0; i <= n * 2; i++) S.push([y + (i / (n * 2) - 0.5) * n * w * 2, i % 2 ? R + w * 0.8 : R + w * 0.15, i % 2 ? R + w * 0.8 : R + w * 0.15]);
  return loft(S, { seg, rings: n * 2 });
}
// Loose frayed ends fanning out from y = 0 down to about -h
export function tassel(h = 0.4, r = 0.2, n = 8) {
  const L = [loft([[-h * 0.72, r * 0.5, r * 0.5], [-h * 0.4, r * 0.62, r * 0.62], [0, r * 0.42, r * 0.42]], { seg: 8, rings: 3 })];
  for (let i = 0; i < n; i++) { const a = (i + 0.3 * (i % 2)) / n * TAU, s = Math.sin(a), c = Math.cos(a), l = h * (i % 3 === 1 ? 0.84 : i % 3 ? 1 : 0.93), q = r * (i % 2 ? 1 : 0.86);
    L.push(tube([[s * r * 0.3, 0.01, c * r * 0.3], [s * r * 0.62, -l * 0.4, c * r * 0.62], [s * q, -l * 0.8, c * q], [s * q * 1.18, -l, c * q * 1.18]], (v) => r * (0.34 - 0.24 * v * v * v), undefined, { seg: 5, rings: 3 })); }
  return mergeGeos(L);
}
// Sweep a round-cornered section along a flat (x, y) curve, with rows packed where the curve bends. rad(s, L) = half thickness at arc length s.
export function sweepXY(curve, rad, { seg = 12, rings = 24, square = 3, from = 0, to = 1 } = {}) {
  const N = 240, P = [], A = [0]; for (let i = 0; i <= N; i++) P.push(curve.getPointAt(mix(from, to, i / N)));
  const T = (i) => { const d = P[Math.min(N, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize(); return d; }, Q = P.map((_, i) => T(i)), L = curve.getLength();
  for (let i = 1; i <= N; i++) A.push(A[i - 1] + Q[i].distanceTo(Q[i - 1]) * 2.2 + P[i].distanceTo(P[i - 1]) * 0.5);
  const pick = Array.from({ length: rings + 1 }, (_, j) => { const w = j / rings * A[N]; let i = 0; while (i < N && A[i] < w - 1e-9) i++; return i; });
  return skinGrid(seg, rings, (u, v) => { const i = pick[Math.round(v * rings)], p = P[i], t = Q[i], a = u * TAU, x = Math.cos(a), y = Math.sin(a), k = rad(mix(from, to, i / N) * L, L) / Math.pow(Math.abs(x) ** square + Math.abs(y) ** square, 1 / square); return V3(p.x - t.y * x * k, p.y + t.x * x * k, y * k); }, { capA: true, capB: true });
}
