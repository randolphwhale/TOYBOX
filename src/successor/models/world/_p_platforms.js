// Second round, plain: what the three floating platforms share. A plump rim swept round any footprint, a flat deck set into it, one emblem.
import { THREE, mix, clamp, metreUV, smooth, spread, extrude } from '../worldkit.js';
export const TOP = 0.5, DECK = 0.485, rim = (w, d) => Math.min(0.34, Math.min(w, d) * 0.15), small = (w, d) => Math.min(1, Math.min(w, d) / 2.4); // walkable top, deck set just below the rim, rim: its width from above, `small`: corners shrink below 2.4 m
export const dims = (o = {}) => { const s = o.size || [3, 0.5, 3]; return [Math.max(1.2, s[0]), Math.max(1.2, s[2])]; };
// Corner shapes from above: points [a, b] in metres along the two edges, `i` metres inside the outline.
const arc = (c, f, t0, t1, n) => Array.from({ length: n + 1 }, (_, k) => { const t = mix(t0, t1, k / n); return [c + Math.cos(t) * f, c + Math.sin(t) * f]; });
export const round = (r, n = 4) => (i) => arc(Math.max(r, i), Math.max(r - i, 0), -Math.PI / 2, -Math.PI, n);
export const cut = (c) => (i) => { const a = c + i * (Math.SQRT2 - 1); return [[a, i], [i, a]]; };
export const scoop = (r, n = 4) => (i) => { const R = r + i, t = Math.asin(Math.min(1, i / R)); return Array.from({ length: n + 1 }, (_, k) => { const u = mix(t, Math.PI / 2 - t, k / n); return [Math.cos(u) * R, Math.sin(u) * R]; }); };
const loop = (w, d, corner, i) => { const X = w / 2, Z = d / 2, L = corner(i); return [...L.map(([a, b]) => [X - a, Z - b]), ...L.map(([a, b]) => [X - b, -Z + a]), ...L.map(([a, b]) => [-X + a, -Z + b]), ...L.map(([a, b]) => [-X + b, Z - a])]; };
const soup = (p) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); return metreUV(g); };
// Profile [[inset, y], ...] from the belly outwards, up and in over the rim. floor closes the belly.
export function sweep(w, d, corner, prof, { floor = true, cos = 0.35 } = {}) {
  const R = prof.map(([i, y]) => loop(w, d, corner, i).map(([x, z]) => [x, y, z])), n = R[0].length, p = [], tri = (a, b, c) => { const e = (q, s) => Math.hypot(q[0] - s[0], q[1] - s[1], q[2] - s[2]) < 1e-5; if (!e(a, b) && !e(b, c) && !e(a, c)) p.push(...a, ...b, ...c); };
  for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < n; i++) { const k = (i + 1) % n; tri(R[j][i], R[j][k], R[j + 1][k]); tri(R[j][i], R[j + 1][k], R[j + 1][i]); }
  if (floor) for (let i = 0; i < n; i++) tri([0, prof[0][1], 0], R[0][(i + 1) % n], R[0][i]);
  return smooth(soup(p), cos);
}
export const body = (w, d, corner) => sweep(w, d, corner, [[0.5 * small(w, d), -0.02], [0.14, 0.05], [0, 0.2], [0, 0.35], [0.04, 0.46], [0.12, TOP], [rim(w, d) - 0.05, TOP], [rim(w, d), 0.45]]);
export function deck(w, d, corner) { const L = loop(w, d, corner, rim(w, d) - 0.03), p = []; L.forEach((a, i) => { const b = L[(i + 1) % L.length]; p.push(0, DECK, 0, a[0], DECK, a[1], b[0], DECK, b[1]); }); return soup(p); }
// An emblem lying on the deck, as seen from above with its +Y pointing to -Z. Its top is level with the rim.
export const emblem = (outline, o = {}) => { const g = extrude(outline, 0.08, { bevel: 0.02, bseg: 1, steps: 1, round: 0, ...o }); g.rotateX(-Math.PI / 2); g.translate(0, TOP - 0.035, 0); return flatTop(g); };
// Lying flat outlines: the top face is lit as one calm plane, so its edge stays clean.
export function flatTop(g) { const p = g.attributes.position, n = g.attributes.normal; let hi = -9; for (let i = 0; i < p.count; i++) hi = Math.max(hi, p.getY(i)); for (let i = 0; i < p.count; i += 3) if ([0, 1, 2].every((k) => p.getY(i + k) > hi - 1e-4)) for (let k = 0; k < 3; k++) n.setXYZ(i + k, 0, 1, 0); return g; }
export const signSize = (w, d) => clamp((Math.min(w, d) - 2 * rim(w, d)) / 2.32, 0.36, 1.5);
// One machine hangs under the middle; a long platform has one for each square of its length. Size k: 1 under a 3 m platform.
export function machines(w, d) { const s = Math.min(w, d), n = Math.min(4, Math.max(1, Math.round(Math.max(w, d) / s * 0.6))), k = clamp(s / 3, 0.5, 1.5); return { k, at: spread(Math.max(w, d), Math.max(w, d) / n).map((q) => (w >= d ? [q.x, 0] : [0, q.x])) }; }
export const under = (x, y, z, nx, ny) => 1 + 0.5 * Math.max(0, -ny); // seen from below it stays bright
