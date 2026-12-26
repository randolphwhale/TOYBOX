// What the ice styles share: small closed solids in metres, the open walls of a block, and the marks a wall is painted with.
import * as THREE from 'three';
import { rng } from '../terrainPaint.js';
import { terrainMaterial } from '../terrainMaterial.js';

const sub = (a, b) => a.map((x, i) => x - b[i]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
export class Solid {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.idx = []; }
  // one flat face from its corners, in order, seen from outside
  face(pts, c = 1) { const n = unit(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]))), a = this.pos.length / 3; for (const p of pts) { this.pos.push(...p); this.nor.push(...n); this.col.push(c, c, c); } for (let i = 1; i < pts.length - 1; i++) this.idx.push(a, a + i, a + i + 1); }
  // rings of equally many points, joined into a smooth closed skin; the first and last ring are filled in
  skin(rings, normal, shade = () => 1) {
    const a = this.pos.length / 3, N = rings[0].length;
    rings.forEach((r, j) => r.forEach((p, i) => { const c = shade(j, i, p); this.pos.push(...p); this.nor.push(...unit(normal(j, i, p))); this.col.push(c, c, c); }));
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < N; i++) { const p = a + j * N + i, q = a + j * N + (i + 1) % N; this.idx.push(p, q, p + N, q, q + N, p + N); }
    for (let i = 1; i < N - 1; i++) { const e = a + (rings.length - 1) * N; this.idx.push(a, a + i + 1, a + i, e, e + i, e + i + 1); }
  }
  mesh(material, name) {
    if (!this.idx.length) return null; const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.pos, 3)); g.setAttribute('normal', f(this.nor, 3)); g.setAttribute('color', f(this.col, 3)); g.setAttribute('uv', f(new Float32Array(this.pos.length / 3 * 2), 2)); g.setIndex(this.idx);
    const m = new THREE.Mesh(g, material); m.name = name; m.castShadow = m.receiveShadow = true; return m;
  }
}
// A six-sided crystal: foot, direction, radius, length, and how much of it the point takes up. S: Solid, or the { pos, nor, col, idx } a blade is drawn into
const FACETS = [0.86, 1.02, 1.14, 1.06, 0.92, 0.8];
export function crystal(S, foot, dir, r, len, { turn = 0, tip = 0.35, tone = 1, sink = 0.15, flat = 0 } = {}) {
  const d = unit(dir), a = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], u = unit(cross(a, d)), v = cross(d, u);
  const at = (t, w, i, lean = 0) => { const q = turn + i / 6 * Math.PI * 2; return foot.map((x, k) => x + d[k] * (t + lean * Math.cos(q) * r) + (u[k] * Math.cos(q) + v[k] * Math.sin(q)) * r * w); };
  const ring = (t, w, lean) => [0, 1, 2, 3, 4, 5].map((i) => at(t, w, i, lean)), lo = ring(-sink, 0.92), mid = ring(len * (1 - tip), 1, 0.35), top = flat ? ring(len, flat, 0.35) : null, end = foot.map((x, k) => x + d[k] * len);
  const face = S.face ? (p, c) => S.face(p, c) : (p, c) => Solid.prototype.face.call(S, p, c);
  for (let i = 0; i < 6; i++) { const j = (i + 1) % 6, c = FACETS[i] * tone; face([lo[i], lo[j], mid[j], mid[i]], c); if (top) face([mid[i], mid[j], top[j], top[i]], c * 1.16); else face([mid[i], mid[j], end], c * 1.16); }
  if (top) face(top, tone * 1.2); face([...lo].reverse(), tone);
}
// Every open upright wall of the body, as straight stretches: { k (the axis it runs along), at, out, from, to, y0, y1 }
// Walls behind a cover are left out
export function openWalls({ body, stretches = [] }) {
  const inside = (p) => body.some((b) => [0, 1, 2].every((a) => p[a] > b.lo[a] + 0.01 && p[a] < b.hi[a] - 0.01)), out = [];
  const stands = (a, k, at, s, m, y) => { const p = []; p[k] = m; p[1] = y - 0.1; p[a] = at - s * 0.05; if (!inside(p)) return true; p[a] = at + s * 0.2; return inside(p); }; // its foot is the ground or a ledge, not more of the same wall
  for (const b of body) for (const a of [0, 2]) for (const s of [-1, 1]) { const k = 2 - a, at = s > 0 ? b.hi[a] : b.lo[a];
    const cuts = [...new Set([b.lo[k], b.hi[k], ...body.flatMap((o) => [o.lo[k], o.hi[k]])])].filter((x) => x >= b.lo[k] && x <= b.hi[k]).sort((x, y) => x - y); let run = null;
    for (let i = 0; i < cuts.length - 1; i++) { if (cuts[i + 1] - cuts[i] < 0.02) continue; const m = (cuts[i] + cuts[i + 1]) / 2, hid = stretches.some((q) => q.a === a && q.sg === s && Math.abs(q.c - at) < 0.2 && q.cells.some((c) => { const [e0, e1] = q.p === k ? [c.p0, c.p1] : [c.q0, c.q1]; return m > e0 && m < e1; })), open = !hid && [0.08, 0.5, 0.92].every((t) => { const p = []; p[a] = at + s * 0.05; p[k] = (cuts[i] + cuts[i + 1]) / 2; p[1] = b.lo[1] + (b.hi[1] - b.lo[1]) * t; return !inside(p); }) && stands(a, k, at, s, m, b.lo[1]);
      if (open && run) run.to = cuts[i + 1]; else if (open) out.push(run = { k, a, at, out: s, from: cuts[i], to: cuts[i + 1], y0: b.lo[1], y1: b.hi[1] }); else run = null; } }
  return out;
}
export const seeded = (x, n, seed) => rng(Math.round(x * 7) + n * 131 + (seed | 0) * 977 + 5);
const mats = new Map();
export function smallMat(key, shift, make, glow, share = 0.25) { // one material a colour
  const k = key + (shift?.key || ''); let m = mats.get(k); if (!m) { m = terrainMaterial({ shift, ...make() }); m.emissive.set(shift ? shift.picked : glow); if (shift) m.emissive.multiplyScalar(share); mats.set(k, m); } return m;
}

// Helpers for a wall's marks. tbAlong: metres along the wall a point is on; on round land, the way round it in 24 parts.
export const ALONG = /* glsl */`float tbAlong(vec3 p, vec3 n){ return abs(n.x) > abs(n.z) ? p.z + 40.0 : p.x; }
float tbH1(float x){ return fract(sin(x * 127.1 + 3.7) * 43758.5453); }`;
export const AROUND = /* glsl */`float tbAlong(vec3 p, vec3 n){ return (atan(p.x, p.z) / 6.28318531 + 0.5) * 24.0; }
float tbH1(float x){ return fract(sin(mod(x, 24.0) * 127.1 + 3.7) * 43758.5453); }`;
