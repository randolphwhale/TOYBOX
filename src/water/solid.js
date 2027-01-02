// A body of water as one closed shape: a flat top, sides and an underside that run into each other over rounded edges, for any outline.
//
//   waterSolid(outline, { sx, sz, height }) -> { geometry, round }     outline: [[x, z]...] in the piece's own units; height: world metres
//
// Every point knows two places: the sharp one (position, normal), which fits exactly against land or against more water, and how far to move for the
// rounded one (aSoft, in world metres) with its own normal (aRound). The shader rounds an edge only where it stands open in the air (look.js), so a pool sunk in
// the ground closes on its banks, a cube in mid-air is a cushion, and a pool half over a cliff is both. A corner of the outline is rounded only where both its
// sides stand open; aBend and aTurned are the further move and the normal for that. aRim is the place on the outline to ask about, aOut the two ways out from there
// (the second is longer than 1 by how far the corner is).
import * as THREE from 'three';
import { polyArea, polyContains } from './render.js';

const len = Math.hypot, STEPS = 5;

// the outline in world metres, counter to nothing in particular: [{ s: sharp, r: rounded, n: outward }]
function rim(pts, R) {
  const P = pts.filter((p, i) => { const q = pts[(i + pts.length - 1) % pts.length]; return len(p[0] - q[0], p[1] - q[1]) > 1e-4; }); if (polyArea(P) < 0) P.reverse(); const n = P.length, out = [];
  const total = P.reduce((a, p, i) => a + len(P[(i + 1) % n][0] - p[0], P[(i + 1) % n][1] - p[1]), 0), step = Math.max(0.8, total / 260);
  const dir = (a, b) => { const l = len(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l, l]; }, side = (d) => [d[1], -d[0]];
  const corner = P.map((p, i) => { const a = dir(P[(i + n - 1) % n], p), b = dir(p, P[(i + 1) % n]), turn = Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]);
    const cut = Math.abs(turn) < 0.3 ? 0 : Math.min(R * Math.tan(Math.min(Math.abs(turn), 2.6) / 2), a[2] * 0.45, b[2] * 0.45); return { a, b, turn, cut }; });
  for (let i = 0; i < n; i++) {
    const p = P[i], c = corner[i], na = side(c.a), nb = side(c.b);
    if (c.cut) { // the corner as an arc
      const r = c.cut / Math.tan(Math.abs(c.turn) / 2), sg = Math.sign(c.turn), A = [p[0] - c.a[0] * c.cut, p[1] - c.a[1] * c.cut], O = [A[0] - na[0] * r * sg, A[1] - na[1] * r * sg], k = Math.max(3, Math.ceil(Math.abs(c.turn) / 0.26));
      for (let j = 0; j <= k; j++) { const t = j / k, w = c.turn * t, m = [na[0] * Math.cos(w) - na[1] * Math.sin(w), na[0] * Math.sin(w) + na[1] * Math.cos(w)], u = t * 2 - 1;
        const s = u < 0 ? [p[0] + c.a[0] * c.cut * u, p[1] + c.a[1] * c.cut * u] : [p[0] + c.b[0] * c.cut * u, p[1] + c.b[1] * c.cut * u]; out.push({ s, r: [O[0] + m[0] * r * sg, O[1] + m[1] * r * sg], n: m, f: u < 0 ? na : nb, g: (u < 0 ? nb : na).map((v) => v * (1 + Math.abs(u) * c.cut)) }); }
    } else { const m = [na[0] + nb[0], na[1] + nb[1]], l = len(...m) || 1; m[0] /= l; m[1] /= l; out.push({ s: p, r: p, n: m, f: m, g: m }); }
    const q = P[(i + 1) % n], e = corner[(i + 1) % n], L = c.b[2] - c.cut - e.cut, k = Math.ceil(L / step); void q;
    for (let j = 1; j < k; j++) { const d = c.cut + (L * j) / k, s = [p[0] + c.b[0] * d, p[1] + c.b[1] * d]; out.push({ s, r: s, n: nb, f: nb, g: nb }); }
  }
  return out;
}

class Build {
  constructor(sx, sz) { this.sx = sx; this.sz = sz; this.y = 0; this.i = []; this.a = { position: [3, []], normal: [3, []], aSoft: [3, []], aRound: [3, []], aBend: [3, []], aTurned: [3, []], aRim: [2, []], aOut: [4, []] }; }
  // at: sharp place (world metres), y, n: its normal, v: [soft move, its normal, soft move at a round corner, its normal, place on the rim, ways out]
  add(at, y, n, v) { const A = this.a, p = (k, l) => { for (const x of l) A[k][1].push(x); }; p('position', [at[0] / this.sx, this.y + y, at[1] / this.sz]); p('normal', n); p('aSoft', v[0]); p('aRound', v[1]); p('aBend', v[2].map((x, i) => x - v[0][i])); p('aTurned', v[3]); p('aRim', [v[4][0] / this.sx, v[4][1] / this.sz]); p('aOut', v[5]); return A.position[1].length / 3 - 1; }
  get size() { return this.a.position[1].length / 3; }
  strip(a, b, n) { for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.i.push(a + i, b + j, b + i, a + i, a + j, b + j); } } // a lies above b
  done() { const g = new THREE.BufferGeometry(); for (const [k, [n, l]] of Object.entries(this.a)) g.setAttribute(k, new THREE.Float32BufferAttribute(l, n)); g.setIndex(this.i); return g; }
}

// a flat sheet inside a loop: a grid, its cells cut to the loop. Points on the loop move with it
function sheet(B, loop, up, cell) {
  const xs = loop.map((q) => q.at[0]), zs = loop.map((q) => q.at[1]), x0 = Math.min(...xs), z0 = Math.min(...zs), w = Math.max(...xs) - x0, d = Math.max(...zs) - z0, nx = Math.max(1, Math.min(90, Math.ceil(w / cell))), nz = Math.max(1, Math.min(90, Math.ceil(d / cell)));
  const cx = w / nx, cz = d / nz, ring = loop.map((q) => q.at), seen = new Map(), N = [0, up, 0], n = loop.length;
  const onLoop = (x, z) => { let best = 1e-4, hit = null; for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n], ex = b[0] - a[0], ez = b[1] - a[1], L = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / L)), D = (a[0] + ex * t - x) ** 2 + (a[1] + ez * t - z) ** 2; if (D < best) { best = D; hit = [i, t]; } } return hit; };
  const point = (x, z, edge) => { const key = Math.round(x * 2000) + ',' + Math.round(z * 2000); if (seen.has(key)) return seen.get(key); let v = [[0, 0, 0], N, [0, 0, 0], N, [x, z], [0, 0, 0, 0]]; const h = edge && onLoop(x, z);
    if (h) { const a = loop[h[0]], b = loop[(h[0] + 1) % n], t = h[1], mid = (k) => a.v[k].map((q, c) => q + (b.v[k][c] - q) * t); v = [mid(0), N, mid(2), N, mid(4), (t < 0.5 ? a : b).v[5]]; } const i = B.add([x, z], 0, N, v); seen.set(key, i); return i; };
  const tri = (a, b, c) => { const A = [a, b, c].map((i) => [B.a.position[1][i * 3] * B.sx, B.a.position[1][i * 3 + 2] * B.sz]), k = (A[1][0] - A[0][0]) * (A[2][1] - A[0][1]) - (A[1][1] - A[0][1]) * (A[2][0] - A[0][0]); if (Math.abs(k) < 1e-8) return; if (k * up > 0) B.i.push(a, c, b); else B.i.push(a, b, c); };
  const cut = (poly, ax, at, sg) => { const out = []; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length], a = (p[ax] - at) * sg, b = (q[ax] - at) * sg; if (a >= 0) out.push(p); if ((a > 0 && b < 0) || (a < 0 && b > 0)) { const t = a / (a - b), m = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; m[ax] = at; out.push(m); } } return out; };
  const inside = Array.from({ length: (nx + 1) * (nz + 1) }, (_, k) => polyContains(ring, x0 + (k % (nx + 1)) * cx, z0 + ((k / (nx + 1)) | 0) * cz)), busy = new Set();
  for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n], i0 = Math.floor((Math.min(a[0], b[0]) - x0) / cx - 1e-6), i1 = Math.floor((Math.max(a[0], b[0]) - x0) / cx + 1e-6), j0 = Math.floor((Math.min(a[1], b[1]) - z0) / cz - 1e-6), j1 = Math.floor((Math.max(a[1], b[1]) - z0) / cz + 1e-6); for (let j = j0; j <= j1; j++) for (let q = i0; q <= i1; q++) busy.add(j * nx + q + (q < 0 || q >= nx ? 1e9 : 0)); }
  for (let j = 0; j < nz; j++) { let strip = null; for (let i = 0; i < nx; i++) {
    const X = x0 + i * cx, Z = z0 + j * cz;
    if (!busy.has(j * nx + i)) { strip = null; if (inside[j * (nx + 1) + i]) { const a = point(X, Z), b = point(X + cx, Z), c = point(X, Z + cz), e = point(X + cx, Z + cz); tri(a, c, b); tri(b, c, e); } continue; }
    strip ||= cut(cut(ring, 1, Z, 1), 1, Z + cz, -1); const poly = cut(cut(strip, 0, X, 1), 0, X + cx, -1); if (poly.length < 3) continue;
    const V = poly.map((p) => new THREE.Vector2(p[0], p[1])), id = poly.map((p) => point(p[0], p[1], true)); for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(V, [])) tri(id[a], id[b], id[c]);
  } }
}

export function waterSolid(outline, { sx = 1, sz = 1, height = 1, cell = 0.7 } = {}) {
  const W = outline.map(([x, z]) => [x * sx, z * sz]), xs = W.map((p) => p[0]), zs = W.map((p) => p[1]), thin = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs));
  const R = Math.max(0.04, Math.min(0.6, thin * 0.14, height * 0.42)), Q = rim(W, R), n = Q.length;
  // one rounded edge. dir 1: from the side up to the flat top; -1: down to the flat underside. Returns the loop the flat part starts from
  const edge = (B, dir) => { const rows = []; let loop;
    for (let j = 0; j <= STEPS; j++) { const a = (j / STEPS) * Math.PI / 2, c = Math.cos(a), s = Math.sin(a), up = a > Math.PI / 4 + 1e-3, inset = up ? R * (a / (Math.PI / 4) - 1) : 0; rows.push(B.size); loop = [];
      for (const q of Q) { const at = [q.s[0] - q.n[0] * inset, q.s[1] - q.n[1] * inset], y = -dir * R * (1 - s), to = (r, m) => [r[0] - m[0] * R * (1 - c) - at[0], y, r[1] - m[1] * R * (1 - c) - at[1]], v = [to(q.s, q.f), [q.f[0] * c, dir * s, q.f[1] * c], to(q.r, q.n), [q.n[0] * c, dir * s, q.n[1] * c], q.s, [...q.f, ...q.g]];
        B.add(at, 0, up || dir < 0 ? [0, dir, 0] : [q.f[0], 0, q.f[1]], v); loop.push({ at, v }); } }
    for (let j = 0; j < STEPS; j++) if (dir > 0) B.strip(rows[j + 1], rows[j], n); else B.strip(rows[j], rows[j + 1], n); return loop; };
  const S = new Build(sx, sz); S.y = 1; sheet(S, edge(S, 1), 1, Math.max(cell, thin / 48)); S.y = 0; // 1: the surface, 0: the underside (a pool that drains is scaled down)
  const k = Math.max(1, Math.min(10, Math.ceil(height / 0.9))), at = [];
  for (let j = 0; j <= k; j++) { at.push(S.size); const y = 1 - j / k, d = R * (1 - 2 * y); for (const q of Q) S.add(q.s, y, [q.f[0], 0, q.f[1]], [[0, d, 0], [q.f[0], 0, q.f[1]], [q.r[0] - q.s[0], d, q.r[1] - q.s[1]], [q.n[0], 0, q.n[1]], q.s, [...q.f, ...q.g]]); }
  for (let j = 0; j < k; j++) S.strip(at[j], at[j + 1], n); sheet(S, edge(S, -1), -1, Math.max(cell, 1.4, thin / 24));
  return { geometry: S.done(), round: R };
}
