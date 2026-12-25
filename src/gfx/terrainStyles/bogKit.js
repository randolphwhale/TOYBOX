// What the bog styles share: closed little models put together from rings, where the edges of the land are, and one material for plants.
// Decoration only: none of it is solid. Everything is in metres, and sits on a lattice fixed to the land, so resizing a block leaves
// what is still there where it was.
import * as THREE from 'three';
import { rng } from '../terrainPaint.js';
import { terrainMaterial } from '../terrainMaterial.js';

export const lin = (hex, k = 1) => { const c = new THREE.Color(hex); return [c.r * k, c.g * k, c.b * k]; };
export const mixed = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
export const smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const hash = (...a) => { let t = 0x9e3779b9; for (const v of a) { t = Math.imul(t ^ (v | 0), 0x5bd1e995); t ^= t >>> 13; t = Math.imul(t, 0x2c1b3c6d); t ^= t >>> 15; } return t >>> 0; };

// Closed shapes, each a row of rings (lists of points; a ring of one point is a tip). Which way is out is worked out from the volume.
export class Shapes {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.idx = []; }
  // cols: a colour for each ring, or for each point of each ring. Open ends are closed flat.
  add(rings, cols) {
    const first = this.pos.length / 3, at = [], tri = []; let n = first;
    rings.forEach((r, j) => { at.push(r.map(() => n++)); r.forEach((p, i) => { this.pos.push(...p); const c = cols[j]; this.col.push(...(Array.isArray(c[0]) ? c[i] : c)); }); });
    for (let j = 0; j + 1 < at.length; j++) { const A = at[j], B = at[j + 1], m = Math.max(A.length, B.length); for (let i = 0; i < m; i++) { const k = (i + 1) % m; if (A.length > 1) tri.push(A[i], A[k], B[B.length > 1 ? i : 0]); if (B.length > 1) tri.push(A[A.length > 1 ? k : 0], B[k], B[i]); } }
    const cap = (r, turn) => { for (let i = 1; i + 1 < r.length; i++) tri.push(r[0], ...(turn ? [r[i + 1], r[i]] : [r[i], r[i + 1]])); }; cap(at[0], true); cap(at[at.length - 1], false);
    const P = (i, k) => this.pos[i * 3 + k] - this.pos[first * 3 + k]; let vol = 0;
    for (let i = 0; i < tri.length; i += 3) { const [a, b, c] = [tri[i], tri[i + 1], tri[i + 2]]; vol += P(a, 0) * (P(b, 1) * P(c, 2) - P(b, 2) * P(c, 1)) - P(a, 1) * (P(b, 0) * P(c, 2) - P(b, 2) * P(c, 0)) + P(a, 2) * (P(b, 0) * P(c, 1) - P(b, 1) * P(c, 0)); }
    if (vol < 0) for (let i = 0; i < tri.length; i += 3) [tri[i + 1], tri[i + 2]] = [tri[i + 2], tri[i + 1]];
    const N = new Float32Array((n - first) * 3);
    for (let i = 0; i < tri.length; i += 3) { const [a, b, c] = [tri[i], tri[i + 1], tri[i + 2]], u = [0, 1, 2].map((k) => P(b, k) - P(a, k)), v = [0, 1, 2].map((k) => P(c, k) - P(a, k)), q = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const w of [a, b, c]) for (let k = 0; k < 3; k++) N[(w - first) * 3 + k] += q[k]; }
    for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; this.nor.push(N[i] / l, N[i + 1] / l, N[i + 2] / l); }
    for (const i of tri) this.idx.push(i);
  }
  // a round stem along points, [radius, colour] at each; the last may be a tip (radius 0)
  tube(pts, prof, sides = 5) {
    this.add(pts.map((p, j) => { const [r] = prof[j]; if (!r) return [p]; const a = pts[Math.max(0, j - 1)], b = pts[Math.min(pts.length - 1, j + 1)], d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), u = new THREE.Vector3(1, 0, 0).addScaledVector(d, -d.x); if (u.lengthSq() < 0.05) u.set(0, 0, 1).addScaledVector(d, -d.z); u.normalize(); const v = d.clone().cross(u);
      return Array.from({ length: sides }, (_, i) => { const q = i / sides * 6.2832, c = Math.cos(q) * r, s = Math.sin(q) * r; return [p[0] + u.x * c + v.x * s, p[1] + u.y * c + v.y * s, p[2] + u.z * c + v.z * s]; }); }), prof.map((q) => q[1]));
  }
  // a leaf from the ground up: bends over the way it leans, three points round
  leaf([x, y, z], turn, tall, wide, bend, low, high) {
    const c = Math.cos(turn), s = Math.sin(turn), rings = [], cols = [];
    for (const [t, w] of [[-0.06, 0.8], [0.35, 1], [0.72, 0.72], [1, 0]]) { const o = bend * tall * t * Math.abs(t), h = tall * t * (1 - 0.2 * bend * Math.max(0, t)), k = w * wide / 2, p = (a, b) => [x + c * (o + b) - s * a, y + h, z + s * (o + b) + c * a]; rings.push(w ? [p(-k, 0), p(0, -k * 0.5), p(k, 0)] : [p(0, 0)]); cols.push(mixed(low, high, smooth(t))); }
    this.add(rings, cols);
  }
  // a rounded body on y: prof = [[height, radius, colour], ...]; radius 0 = a tip
  turned([x, y, z], prof, sides = 7, turn = 0) { this.add(prof.map(([h, r]) => (r ? Array.from({ length: sides }, (_, i) => { const q = turn + i / sides * 6.2832; return [x + Math.cos(q) * r, y + h, z + Math.sin(q) * r]; }) : [[x, y + h, z]])), prof.map((q) => q[2])); }
  mesh(material, name) {
    if (!this.idx.length) return null; const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.pos, 3)); g.setAttribute('normal', f(this.nor, 3)); g.setAttribute('color', f(this.col, 3)); g.setAttribute('uv', f(new Array(this.pos.length / 3 * 2).fill(0), 2)); g.setIndex(this.idx);
    const m = new THREE.Mesh(g, material); m.name = name; m.castShadow = m.receiveShadow = true; return m;
  }
}
// draw() for bladesFor (grassBlades.js): make(shapes, R) builds one plant round the origin, y up, and it is stood on the spot. soft: how far
// its light follows the ground's instead of its own shape.
export const stand = (make, soft = 0.5) => (B, { p, n, R }) => {
  const S = new Shapes(); make(S, R); const a = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; let s = [a[1] * n[2] - a[2] * n[1], a[2] * n[0] - a[0] * n[2], a[0] * n[1] - a[1] * n[0]]; const l = Math.hypot(...s); s = s.map((x) => x / l);
  const t = [s[1] * n[2] - s[2] * n[1], s[2] * n[0] - s[0] * n[2], s[0] * n[1] - s[1] * n[0]], first = B.pos.length / 3;
  for (let i = 0; i < S.pos.length; i += 3) { const [x, y, z] = [S.pos[i], S.pos[i + 1], S.pos[i + 2]], [u, v, w] = [S.nor[i] * (1 - soft), S.nor[i + 1] * (1 - soft) + soft, S.nor[i + 2] * (1 - soft)], m = Math.hypot(u, v, w) || 1;
    for (let k = 0; k < 3; k++) { B.pos.push(p[k] + s[k] * x + n[k] * y + t[k] * z); B.nor.push((s[k] * u + n[k] * v + t[k] * w) / m); } }
  for (const c of S.col) B.col.push(c); for (const i of S.idx) B.idx.push(first + i);
};

// The colours of a plant are in its points. A maker's colour for the ground leaves them alone.
let plants = null; export const plantMaterial = () => { if (!plants) { plants = terrainMaterial({ shade: [1, 1, 1] }); plants.emissive.set(0x141210); plants.userData.mapColor = true; } return plants; };
// Something made of the ground itself (a run of mud, a fringe): the points hold only light and dark, and the maker's colour carries over
export const groundMaterial = (make) => { const kept = new Map(); return (shift) => { const k = shift?.key || ''; if (!kept.has(k)) kept.set(k, make(shift)); return kept.get(k); }; };

// Every free top edge with open wall below it. pt(along, out, y): a point `out` metres in front of the wall. a..b: clear of the round corners.
// rim(along, out, y): the same measured from the cover's own outline, and it follows a round corner: start..end reaches half way round each
// (turns: whether there is one), where the next edge takes over.
export function edges(runs, K, seed = 0, room = 0.5) {
  return runs.filter((q) => q.face === 'top' && q.kind === 'free' && q.drop >= room).map((q) => {
    const x = q.out[0] ? 0 : 2, k = 2 - x, sg = q.out[x], wall = q.from[x] - sg * K.overhang, turns = q.round.map((r) => r > 0.14), [r0, r1] = q.round.map((r, i) => (turns[i] ? r : 0)), lo = q.from[k] + r0, hi = q.to[k] - r1, at = (s, out, y) => { const p = [0, y, 0]; p[x] = q.from[x] + sg * out; p[k] = s; return p; };
    return { a: q.from[k] + Math.max(0.12, q.round[0]), b: q.to[k] - Math.max(0.12, q.round[1]), top: q.top, lip: q.lip, drop: q.drop, line: hash(x, sg, Math.round(wall * 16), Math.round(q.top * 16), seed), pt: (s, out, y) => at(s, K.overhang * -1 + out, y),
      turns, start: turns[0] ? lo - r0 * 0.7854 : lo, end: turns[1] ? hi + r1 * 0.7854 : hi,
      rim: (s, out, y) => { const d = s < lo ? s - lo : s > hi ? s - hi : 0, r = d < 0 ? r0 : r1; if (!d || !r) return at(s, out, y); const t = d / r; return at((d < 0 ? lo : hi) + Math.sin(t) * (r + out), Math.cos(t) * (r + out) - r, y); } }; });
}
// Uneven places along an edge, about one per `cell` metres: fn(place, random source)
export function along(e, cell, pad, salt, fn) {
  for (let i = Math.floor((e.a + pad) / cell); i * cell < e.b - pad; i++) { const R = rng(hash(e.line, salt, i)), s = (i + 0.12 + 0.76 * R()) * cell; if (s > e.a + pad && s < e.b - pad) fn(s, R); }
}
