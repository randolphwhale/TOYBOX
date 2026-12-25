// Shared construction of the platform trio (moving_platform, elevator, signal_platform): a constant profile swept round a resizable
// footprint, a deck of repeating panels, a flat medallion, and mechanisms that repeat underneath. Everything keeps its size in metres.
import { THREE, TAU, M, mix, clamp, rng, metreUV, smooth, shiftUV, spread, roundPath, paint, softBlobs } from '../worldkit.js';

export const TOP = 0.5, PANEL = 0.488, FLOOR = 0.45, BELLY = -0.12; // walkable top, top of the deck panels, dark seam under them, flat underside
export const dims = (o = {}) => { const s = o.size || [3, 0.5, 3]; return [Math.max(1.2, s[0]), Math.max(1.2, s[2])]; };

// Corner shapes, seen from above. Each returns points [a, b] = metres along the two edges from the sharp corner, `ins` metres inside the outline.
const arc = (ca, cb, f, t0, t1, n) => Array.from({ length: n + 1 }, (_, i) => { const t = mix(t0, t1, i / n); return [ca + Math.cos(t) * f, cb + Math.sin(t) * f]; });
export const CORNER = {
  round: (r, n = 6) => (ins) => { const D = Math.max(r, ins), f = Math.max(r - ins, 0); return arc(D, D, f, -Math.PI / 2, -Math.PI, n); },
  cut: (c, r = 0.09, n = 2) => (ins) => { const D = Math.max(r, ins), f = Math.max(r - ins, 0), a = c + D * (Math.SQRT2 - 1), h = arc(a, D, f, -Math.PI / 2, -Math.PI * 0.75, n); return [...h, ...h.map(([x, y]) => [y, x]).reverse()]; },
  scoop: (R, r = 0.07, n = 2, k = 6) => (ins) => { const D = Math.max(r, ins), f = Math.max(r - ins, 0), a = Math.sqrt((R + D) ** 2 - D * D), t = Math.atan2(D, a), h = arc(a, D, f, -Math.PI / 2, -Math.PI + t, n), q = R + ins;
    const mid = []; for (let i = 1; i < k; i++) { const u = mix(t, Math.PI / 2 - t, i / k); mid.push([Math.cos(u) * q, Math.sin(u) * q]); } return [...h, ...mid, ...h.map(([x, y]) => [y, x]).reverse()]; },
};
// The closed loop of a w x d footprint, `ins` metres in. Extra stops along the straights give the baked shade something to hold on to.
export function loop(w, d, corner, ins) {
  const X = w / 2, Z = d / 2, L = corner(ins), n = L.length, P = [];
  for (const [a, b] of L) P.push([X - a, Z - b]); for (const [a, b] of L) P.push([X - b, -Z + a]); for (const [a, b] of L) P.push([-X + a, -Z + b]); for (const [a, b] of L) P.push([-X + b, Z - a]);
  const o = []; P.forEach((p, i) => { const q = P[(i + 1) % P.length], k = i % n === n - 1 ? clamp(Math.round(((i / n) | 0) % 2 ? w / 0.7 : d / 0.7), 2, 9) : 1; for (let j = 0; j < k; j++) o.push([mix(p[0], q[0], j / k), mix(p[1], q[1], j / k)]); });
  return o;
}
const soup = (p) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); return metreUV(g); };
// Sweep a side profile [[inset, y], ...] (outside, from the bottom up, then inwards) round the footprint. cap: close the first ring from below.
export function sweep(w, d, corner, prof, { cap = false, lid = false, cos = 0.55 } = {}) {
  const R = prof.map(([ins, y]) => loop(w, d, corner, ins).map(([x, z]) => [x, y, z])), n = R[0].length, p = [], same = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 1e-5;
  const tri = (a, b, c) => { if (!same(a, b) && !same(b, c) && !same(a, c)) p.push(...a, ...b, ...c); };
  for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < n; i++) { const a = R[j][i], b = R[j][(i + 1) % n], c = R[j + 1][i], e = R[j + 1][(i + 1) % n]; tri(a, b, e); tri(a, e, c); }
  if (cap) for (let i = 0; i < n; i++) tri([0, prof[0][1], 0], R[0][(i + 1) % n], R[0][i]);
  if (lid) { const l = R[R.length - 1]; for (let i = 0; i < n; i++) tri([0, l[0][1], 0], l[i], l[(i + 1) % n]); }
  return smooth(soup(p), cos);
}
export const soft = (prof, r = 0.03, steps = 2) => roundPath(prof, r, steps, false);

// A strap laid over a swept profile: `t` proud of it, `w` wide, facing +Z. Put it on a side with onSides().
export function strap(w, prof, t) {
  const n = prof.length, p = [], rows = prof.map(([ins, y], i) => { const a = prof[Math.max(0, i - 1)], b = prof[Math.min(n - 1, i + 1)], dz = a[0] - b[0], dy = b[1] - a[1], l = Math.hypot(dz, dy) || 1; return [y + dz * -t / l, -ins + dy * t / l, y, -ins]; });
  const q = (A, B, D, E) => p.push(...A, ...B, ...D, ...A, ...D, ...E), h = w / 2, e = h - Math.min(0.02, t);
  for (let i = 0; i < n - 1; i++) { const a = rows[i], b = rows[i + 1]; q([-e, a[0], a[1]], [e, a[0], a[1]], [e, b[0], b[1]], [-e, b[0], b[1]]); q([e, a[0], a[1]], [h, a[2], a[3]], [h, b[2], b[3]], [e, b[0], b[1]]); q([-h, a[2], a[3]], [-e, a[0], a[1]], [-e, b[0], b[1]], [-h, b[2], b[3]]); }
  return smooth(soup(p), 0.5);
}
// Calls fn(p, r, side, x) for every place along the four sides: `pitch` metres apart, `end` metres kept free at each corner, `out` metres outside the edge.
export function onSides(w, d, { pitch, end = 0.4, out = 0, y = 0, ends = false }, fn) {
  [[w, d], [d, w], [w, d], [d, w]].forEach(([len, off], s) => { const S = spread(Math.max(0.1, len - end * 2), pitch), a = s * Math.PI / 2, xs = ends ? [...S.map((q) => q.x - q.p / 2), S[S.length - 1].x + S[0].p / 2] : S.map((q) => q.x), z = off / 2 + out; for (const x of xs) fn([Math.cos(a) * x + Math.sin(a) * z, y, -Math.sin(a) * x + Math.cos(a) * z], [0, a, 0], s, x, S[0].p); });
}
// A deck board or tile: only its top and rounded edges. Origin at its centre, y = 0 is its walking face.
export function tile(w, d, { b = 0.03, h = 0.045, seed = 0 } = {}) {
  const R = [[0, -h], [0.004, -b * 0.75], [b * 0.32, -b * 0.22], [b, 0]].map(([i, y]) => [[-w / 2 + i, y, d / 2 - i], [w / 2 - i, y, d / 2 - i], [w / 2 - i, y, -d / 2 + i], [-w / 2 + i, y, -d / 2 + i]]), p = [];
  for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) { const a = R[j][i], c = R[j][(i + 1) % 4], e = R[j + 1][(i + 1) % 4], f = R[j + 1][i]; p.push(...a, ...c, ...e, ...a, ...e, ...f); }
  const t = R[3]; p.push(...t[0], ...t[1], ...t[2], ...t[0], ...t[2], ...t[3]); const g = smooth(soup(p), 0.7); if (seed) { const r = rng(seed * 91 + 7); shiftUV(g, r() * 3.7, r() * 5.3); } return g;
}
// Dark seam floor under the panels, and the light belly that closes the platform from below.
export const seams = (w, d, ins = 0.2) => metreUV(new THREE.PlaneGeometry(w - ins * 2, d - ins * 2).rotateX(-Math.PI / 2));
// Where the machines hang: one for every 3 metres or so, never bigger than the platform allows. [{x, z, i}], and their reach in metres.
export function machines(w, d, pitch = 3) {
  const o = []; for (const a of spread(w, pitch)) for (const b of spread(d, pitch)) o.push({ x: a.x, z: b.x, i: o.length, px: a.p, pz: b.p });
  return { at: o, k: clamp(Math.min(o[0].px, o[0].pz, 3) / 3, 0.42, 1) };
}
// Size of the sign in the middle of the deck: `need` = metres of free deck it wants at full size. Shrinks to fit a small platform, grows a little on a big one.
export const signSize = (w, d, free, need) => { const s = Math.min(w, d); return s > 3 ? Math.min(1.6, 1 + (s - 3) * 0.2) : Math.min(1, (s - free) / need); };
// Flat ring (or disc when r0 = 0) with a softly raised face: inlays on the deck. y = 0 is its foot, h its height.
export function inlay(r0, r1, h, seg = 32, b = 0.018) {
  const P = [[r1, -0.045], [r1, h - b * 0.6], [r1 - b, h], ...(r0 > 0 ? [[r0 + b, h], [r0, h - b * 0.6], [r0, -0.045]] : [[0, h]])], p = [];
  const at = (i, j) => { const a = i / seg * TAU; return [Math.sin(a) * P[j][0], P[j][1], Math.cos(a) * P[j][0]]; };
  for (let j = 0; j < P.length - 1; j++) for (let i = 0; i < seg; i++) { const a = at(i, j), c = at(i + 1, j), e = at(i + 1, j + 1), f = at(i, j + 1); p.push(...a, ...c, ...e); if (P[j + 1][0] > 0) p.push(...a, ...e, ...f); }
  return smooth(soup(p), 0.6);
}
// Flat emblem lying on the deck: outline drawn as seen from above with +Y pointing to -Z (away from the camera).
export function emblem(outline, h, { round = 0.05, steps = 3, b = 0.02 } = {}) {
  const O = roundPath(outline, round, steps), n = O.length, p = [], cx = O.reduce((s, q) => s + q[0], 0) / n, cy = O.reduce((s, q) => s + q[1], 0) / n;
  const nr = O.map((q, i) => { const a = O[(i - 1 + n) % n], c = O[(i + 1) % n], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; return [(c[1] - a[1]) / l, -(c[0] - a[0]) / l]; });
  const at = (i, ins, y) => [O[i][0] - nr[i][0] * ins, y, -(O[i][1] - nr[i][1] * ins)], R = [[0, -0.045], [0, h - b * 0.6], [b, h]];
  for (let j = 0; j < 2; j++) for (let i = 0; i < n; i++) { const k = (i + 1) % n, a = at(i, ...R[j]), c = at(k, ...R[j]), e = at(k, ...R[j + 1]), f = at(i, ...R[j + 1]); p.push(...a, ...c, ...e, ...a, ...e, ...f); }
  const top = O.map((_, i) => at(i, b, h)); for (const [a, c, e] of THREE.ShapeUtils.triangulateShape(top.map((q) => new THREE.Vector2(q[0], -q[2])), [])) p.push(...top[a], ...top[c], ...top[e]);
  return smooth(soup(p), 0.6);
}
export const each = (g, name, fn) => { let i = 0; g.traverse((o) => { if (o.name && o.name.startsWith(name)) fn(o, i++); }); };
// These hang overhead, so faces that look down or sideways get a little of the sunlight they would otherwise lose.
export const lift = (x, y, z, nx, ny) => 1 + 1.5 * Math.max(0, -ny) + 0.22 * (1 - Math.abs(ny));
// A raised band on the belly, so the underside has a finished edge too.
export const bellyBand = (w, d, corner, ins = 0.47) => sweep(w, d, corner, [[ins + 0.12, BELLY + 0.01], [ins + 0.1, BELLY - 0.02], [ins + 0.02, BELLY - 0.02], [ins, BELLY + 0.01]]);
// Scrubbed birch: calmer than the usual wood, because Lad's feet and shadow must read on it. Grain along V, 1 x 2 m.
export const birch = () => M(0xffdb9a, { tex: paint('platBirch', 128, 256, [1, 2], (g, w, h) => { g.fillStyle = '#fffaf0'; g.fillRect(0, 0, w, h); const R = rng(31); g.lineCap = 'round';
  for (let i = 0; i < 15; i++) { const x = R() * w, a = R() * 6.28, amp = 2 + R() * 4; g.strokeStyle = i % 3 ? `rgba(196,122,58,${0.1 + R() * 0.1})` : 'rgba(255,255,255,0.7)'; g.lineWidth = 2 + R() * 4; for (const o of [-w, 0, w]) { g.beginPath(); for (let y = 0; y <= h; y += 16) { const X = x + o + Math.sin(y / h * TAU + a) * amp; y ? g.lineTo(X, y) : g.moveTo(X, y); } g.stroke(); } }
  softBlobs(g, w, h, 6, 8, 20, 44, ['#e8b878', '#ffffff'], 0.14); }) });
export const enamel = () => M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.04 });
