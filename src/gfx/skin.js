// Turns a set of overlapping smooth solids into ONE closed surface (surface nets), for terrain that joins up.
//   skin({ prims, lines, sharp }) -> { pos, nor, prim, quads }        soft everywhere, exact on flat faces. sharp: for solids with cut edges, points that
//          belong on an edge or a corner are put exactly there
//   prims: [{ lo:[x,y,z], hi:[x,y,z], d(x,y,z) -> signed distance, a?, wide?(p, q), join?(wide, h) }]   the solid is their union; lo/hi
//          bound each one. A solid that is one outline pulled along an axis also gives a (that axis), wide (its distance in the outline's
//          plane, p and q being the two axes after a) and join(wide, height) = d: the grid is then filled from one flat table.
//   lines: [xs, ys, zs]   grid lines (sorted). Close together where something curves, far apart over flat stretches: one long cell
//                         costs the same as a short one. No line may lie on a flat face (see gridLines).
//   gridLines(features, avoid)  builds one axis of them: features = [{ at, into: +1 | -1, steps: [distances into the solid] }]
// skinGeometry(net, { group, vertex }) -> BufferGeometry: rounded parts keep smooth normals; flat faces get their own vertices with
//   exact normals. Straight stretches drop the points that add nothing, on both sides of every edge at once (no T-junctions, so no
//   pinholes): a big shape costs about what its corners cost.
//   group(axis, sign, x, y, z) -> key   flat squares with different keys are never merged (shading that bends inside a flat face)
//   vertex(x, y, z, nx, ny, nz, flat, prim) -> { uv:[u,v], c: brightness }
import * as THREE from 'three';

//   Anything longer than SPAN is also cut every SPAN metres (lines.cuts). Triangles hundreds of metres long get so inexact when they pass
//   right under the camera that two of them can come apart along their shared edge: the grass showed a strip of bare earth.
const SPAN = 300;
export function gridLines(features, avoid = features.map((f) => f.at)) {
  let L = [], from = Infinity, to = -Infinity; for (const { at } of features) { from = Math.min(from, at); to = Math.max(to, at); }
  const parts = Math.max(1, Math.ceil((to - from) / SPAN)) || 1, cuts = Array.from({ length: parts - 1 }, (_, i) => from + (to - from) * (i + 1) / parts); L.push(...cuts);
  // two lines outside each face: where another solid carries on past it, the crease between them stays this narrow instead of its
  // slanted light spreading over the whole wall
  for (const { at, into, steps } of features) { L.push(at - into * 0.047, at - into * 0.1); for (const s of steps) L.push(at + into * s); }
  const spots = [...new Set(avoid)].sort((a, b) => a - b);
  L = L.map((x) => { for (const s of spots) if (Math.abs(x - s) < 0.007) return s + (x < s ? -0.0095 : 0.0095); return x; }).sort((a, b) => a - b);
  const out = []; // drop crowded lines, but never the last one between two faces
  for (const x of L) { const p = out[out.length - 1]; if (p !== undefined && x - p < 0.016 && !spots.some((s) => s > p && s < x)) continue; if (p === undefined || x > p + 1e-6) out.push(x); }
  out.cuts = cuts; return out;
}

const SOFT = 0.04, T = 24; // the grid is walked in tiles of T cells, so empty space costs nothing
const S = T + 1, SS = S * S;
const lower = (a, v) => { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < v) lo = m + 1; else hi = m; } return lo; };
// The work is split into small functions on purpose: browsers never got round to compiling it well as one long one.
// one solid that is an outline pulled along an axis, into the tile's grid. One table over the outline, made once per solid
function fillPulled(F, P, s, o, e, lines) {
  const a = P.a, u = (a + 1) % 3, w = (a + 2) % 3, [U0, U1] = s[u], [W0, W1] = s[w], nu = U1 - U0 + 1; if (!P.tab) P.tab = table(P, lines[u], lines[w], U0, U1, W0, W1);
  const st = [1, S, SS], tab = P.tab, H = lines[a], x0 = Math.max(o[u], U0), x1 = Math.min(e[u], U1), h0 = Math.max(o[a], s[a][0]), h1 = Math.min(e[a], s[a][1]), step = st[a];
  for (let y = Math.max(o[w], W0); y <= Math.min(e[w], W1); y++) for (let x = x0; x <= x1; x++) { const t = tab[x - U0 + nu * (y - W0)]; let c = (x - o[u]) * st[u] + (y - o[w]) * st[w] + (h0 - o[a]) * step; for (let h = h0; h <= h1; h++, c += step) { const v = P.join(t, H[h]); if (v < F[c]) F[c] = v; } }
}
function table(P, A, B, U0, U1, W0, W1) { const nu = U1 - U0 + 1, tab = new Float64Array(nu * (W1 - W0 + 1)); for (let y = W0; y <= W1; y++) for (let x = U0; x <= U1; x++) tab[x - U0 + nu * (y - W0)] = P.wide(A[x], B[y]); return tab; }
function fillAny(F, d, s, o, e, [X, Y, Z]) {
  for (let k = Math.max(o[2], s[2][0]); k <= Math.min(e[2], s[2][1]); k++) for (let j = Math.max(o[1], s[1][0]); j <= Math.min(e[1], s[1][1]); j++) for (let i = Math.max(o[0], s[0][0]); i <= Math.min(e[0], s[0][1]); i++) {
    const c = i - o[0] + S * (j - o[1] + S * (k - o[2])); if (F[c] <= -0.5) continue; const v = d(X[i], Y[j], Z[k]); if (v < F[c]) F[c] = v; }
}
// the cells of a tile that the surface passes through: which there are, in order
const hits = new Int32Array(T * T * T);
function crossed(F, nx, ny, nz) {
  let n = 0;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) { let c = S * (j + S * k), c2 = c + SS, back = (F[c] < 0 ? 1 : 0) + (F[c + S] < 0 ? 1 : 0) + (F[c2] < 0 ? 1 : 0) + (F[c2 + S] < 0 ? 1 : 0); // corners on this side that are inside: the next cell shares them
    for (let i = 0; i < nx; i++, c++, c2++) { const fore = (F[c + 1] < 0 ? 1 : 0) + (F[c + S + 1] < 0 ? 1 : 0) + (F[c2 + 1] < 0 ? 1 : 0) + (F[c2 + S + 1] < 0 ? 1 : 0), inn = back + fore; back = fore; if (inn !== 0 && inn !== 8) hits[n++] = c; } }
  return n;
}
// distance to the solids round the point in hand, and which way the surface faces there
function sdf(by, x, y, z) { let m = 1; for (let q = 0; q < by.length; q++) { const v = by[q].d(x, y, z); if (v < m) m = v; } return m; }
const H4 = 0.004;
function grad(by, x, y, z) { const h = H4, a = sdf(by, x + h, y, z) - sdf(by, x - h, y, z), b = sdf(by, x, y + h, z) - sdf(by, x, y - h, z), c = sdf(by, x, y, z + h) - sdf(by, x, y, z - h), l = Math.hypot(a, b, c); return l > 1e-9 ? [a / l, b / l, c / l] : null; }
const slopeOf = ({ d }, x, y, z) => { const h = H4; return [d(x + h, y, z) - d(x - h, y, z), d(x, y + h, z) - d(x, y - h, z), d(x, y, z + h) - d(x, y, z - h)]; };
const EDGES = [[0, 1], [2, 1], [4, 1], [6, 1], [0, 2], [1, 2], [4, 2], [5, 2], [0, 4], [1, 4], [2, 4], [3, 4]]; // the twelve edges of a cell: [corner, step to the other corner]
const V8 = new Float64Array(8), MID = [0, 0, 0], cuts = (a, b) => (V8[a] < 0) !== (V8[b] < 0), part = (a, b) => V8[a] / (V8[a] - V8[b]);
// the middle of the places where the surface crosses the cell's edges
function middle(x0, x1, y0, y1, z0, z1) {
  let sx = 0, sy = 0, sz = 0, m = 0;
  if (cuts(0, 1)) { sx += x0 + (x1 - x0) * part(0, 1); sy += y0; sz += z0; m++; } if (cuts(2, 3)) { sx += x0 + (x1 - x0) * part(2, 3); sy += y1; sz += z0; m++; } if (cuts(4, 5)) { sx += x0 + (x1 - x0) * part(4, 5); sy += y0; sz += z1; m++; } if (cuts(6, 7)) { sx += x0 + (x1 - x0) * part(6, 7); sy += y1; sz += z1; m++; }
  if (cuts(0, 2)) { sy += y0 + (y1 - y0) * part(0, 2); sx += x0; sz += z0; m++; } if (cuts(1, 3)) { sy += y0 + (y1 - y0) * part(1, 3); sx += x1; sz += z0; m++; } if (cuts(4, 6)) { sy += y0 + (y1 - y0) * part(4, 6); sx += x0; sz += z1; m++; } if (cuts(5, 7)) { sy += y0 + (y1 - y0) * part(5, 7); sx += x1; sz += z1; m++; }
  if (cuts(0, 4)) { sz += z0 + (z1 - z0) * part(0, 4); sx += x0; sy += y0; m++; } if (cuts(1, 5)) { sz += z0 + (z1 - z0) * part(1, 5); sx += x1; sy += y0; m++; } if (cuts(2, 6)) { sz += z0 + (z1 - z0) * part(2, 6); sx += x0; sy += y1; m++; } if (cuts(3, 7)) { sz += z0 + (z1 - z0) * part(3, 7); sx += x1; sy += y1; m++; }
  MID[0] = sx / m; MID[1] = sy / m; MID[2] = sz / m;
}
// cut edges: the spot that lies best on all the faces that cross this cell (dual contouring); null = no edge here
function cutSpot(by, x0, x1, y0, y1, z0, z1) {
  const Q = [], N = [];
  for (const [a, d] of EDGES) { if (!cuts(a, a + d)) continue; const b = a + d;
    const ax = a & 1 ? x1 : x0, ay = a & 2 ? y1 : y0, az = a & 4 ? z1 : z0, dx = (b & 1 ? x1 : x0) - ax, dy = (b & 2 ? y1 : y0) - ay, dz = (b & 4 ? z1 : z0) - az, s0 = V8[a] < 0; let lo = 0, hi = 1, t = part(a, b);
    for (let it = 0; it < 14; it++) { const w = sdf(by, ax + dx * t, ay + dy * t, az + dz * t); if (Math.abs(w) < 1e-6) break; if ((w < 0) === s0) lo = t; else hi = t; t = (lo + hi) / 2; }
    const p = [ax + dx * t, ay + dy * t, az + dz * t], n = grad(by, p[0], p[1], p[2]); if (n) { Q.push(p); N.push(n); } }
  if (Q.length < 2) return null; let bent = false; for (const n of N) if (n[0] * N[0][0] + n[1] * N[0][1] + n[2] * N[0][2] < 0.985) { bent = true; break; } if (!bent) return null;
  const M = [0, 0, 0], R = [0, 0, 0]; for (const p of Q) { M[0] += p[0]; M[1] += p[1]; M[2] += p[2]; } M[0] /= Q.length; M[1] /= Q.length; M[2] /= Q.length;
  let a = 0.004, b = 0, c = 0, d = 0.004, e = 0, h = 0.004;
  for (let q = 0; q < Q.length; q++) { const p = Q[q], n = N[q], w = n[0] * (p[0] - M[0]) + n[1] * (p[1] - M[1]) + n[2] * (p[2] - M[2]); a += n[0] * n[0]; b += n[0] * n[1]; c += n[0] * n[2]; d += n[1] * n[1]; e += n[1] * n[2]; h += n[2] * n[2]; R[0] += n[0] * w; R[1] += n[1] * w; R[2] += n[2] * w; }
  const A = d * h - e * e, B = c * e - b * h, C = b * e - c * d, D = a * A + b * B + c * C; if (!(Math.abs(D) > 1e-12)) return null;
  const X = M[0] + (A * R[0] + B * R[1] + C * R[2]) / D, Y = M[1] + (B * R[0] + (a * h - c * c) * R[1] + (b * c - a * e) * R[2]) / D, Z = M[2] + (C * R[0] + (b * c - a * e) * R[1] + (a * d - b * b) * R[2]) / D;
  let x = Math.min(x1, Math.max(x0, X)), y = Math.min(y1, Math.max(y0, Y)), z = Math.min(z1, Math.max(z0, Z));
  for (let it = 0; it < 6; it++) { const w = sdf(by, x, y, z); if (Math.abs(w) < 1e-6) break; const n = grad(by, x, y, z); if (!n) break; x -= n[0] * w; y -= n[1] * w; z -= n[2] * w; } // a spot past the cell's border comes back onto the surface inside it
  return Math.abs(sdf(by, x, y, z)) < 0.003 ? [x, y, z] : null;
}
// where two solids cross, the point belongs on the crease itself: straight and clean instead of a ragged line; null = no crease here
function creaseSpot(by, x, y, z, x0, x1, y0, y1, z0, z1) {
  let P = null, Q = null, dp = Infinity, dq = Infinity; const reach = Math.max(0.03, Math.min(0.12, Math.max(x1 - x0, y1 - y0, z1 - z0)));
  for (const q of by) { const v = q.d(x, y, z); if (v < dp) { dq = dp; Q = P; dp = v; P = q; } else if (v < dq) { dq = v; Q = q; } }
  if (!(dq < reach && dq > 1e-5)) return null; let c = [x, y, z];
  for (let it = 0; it < 12; it++) for (const S of [P, Q]) { const v = S.d(c[0], c[1], c[2]), n = slopeOf(S, c[0], c[1], c[2]), l = Math.hypot(n[0], n[1], n[2]); if (l < 1e-9) return null; c = [c[0] - n[0] / l * v, c[1] - n[1] / l * v, c[2] - n[2] / l * v]; }
  return Math.abs(P.d(...c)) < 2e-4 && Math.abs(Q.d(...c)) < 2e-4 && Math.abs(sdf(by, ...c)) < 3e-4 && c[0] >= x0 && c[0] <= x1 && c[1] >= y0 && c[1] <= y1 && c[2] >= z0 && c[2] <= z1 ? c : null;
}
// beside a crease the light on a rounded edge turns from one side to the other within SOFT: picking a side point by point gave a ragged edge. Flat faces keep their own light
function softLight(by, g, x, y, z) {
  const m = sdf(by, x, y, z), n = [0, 0, 0]; let c = 0;
  for (const q of by) { const w = 1 - (q.d(x, y, z) - m) / SOFT; if (w <= 0) continue; const v = slopeOf(q, x, y, z), l = Math.hypot(v[0], v[1], v[2]); if (l < 1e-9) continue; c++; for (let a = 0; a < 3; a++) n[a] += v[a] / l * w; }
  const l = Math.hypot(n[0], n[1], n[2]); return c > 1 && l > 0.2 ? [n[0] / l, n[1] / l, n[2] / l] : g;
}
// the point of the surface for one cell: [x, y, z, light x, y, z, the solid it belongs to]
function pointFor(near, sharp, x0, x1, y0, y1, z0, z1) {
  middle(x0, x1, y0, y1, z0, z1); let [x, y, z] = MID, g = null, by = near;
  if (near.length > 1) { const f = near.filter(({ lo, hi }) => x > lo[0] - 0.2 && x < hi[0] + 0.2 && y > lo[1] - 0.2 && y < hi[1] + 0.2 && z > lo[2] - 0.2 && z < hi[2] + 0.2); if (f.length) by = f; }
  for (let it = 0; it < 4; it++) { const d = sdf(by, x, y, z); if (Math.abs(d) < 1e-6) break; g = grad(by, x, y, z); if (!g) break; x -= g[0] * d; y -= g[1] * d; z -= g[2] * d; }
  const spot = sharp ? cutSpot(by, x0, x1, y0, y1, z0, z1) : by.length > 1 ? creaseSpot(by, x, y, z, x0, x1, y0, y1, z0, z1) : null; if (spot) [x, y, z] = spot;
  // stay in the cell: a point pulled over a border would fold the surface
  x = Math.min(x1, Math.max(x0, x)); y = Math.min(y1, Math.max(y0, y)); z = Math.min(z1, Math.max(z0, z));
  g = grad(by, x, y, z) || g || [0, 1, 0];
  if (by.length > 1 && Math.max(Math.abs(g[0]), Math.abs(g[1]), Math.abs(g[2])) < 0.9995) g = softLight(by, g, x, y, z);
  let who = by[0], best = Infinity; for (const q of by) { const d = q.d(x, y, z); if (d < best) { best = d; who = q; } }
  return [x, y, z, g[0], g[1], g[2], who];
}
export function skin({ prims, lines, sharp = false }) {
  const [X, Y, Z] = lines, n = lines.map((l) => l.length), pos = [], nor = [], prim = [], quads = [], cell = new Map(), F = new Float32Array(S * S * S), number = new Map(prims.map((p, i) => [p, i]));
  const id = (i, j, k) => i + n[0] * (j + n[1] * k);
  // the range of grid lines each solid can touch, one spare line each side
  const span = prims.map((p) => lines.map((l, a) => [Math.max(0, lower(l, p.lo[a]) - 1), Math.min(l.length - 1, lower(l, p.hi[a]) + 1)]));
  for (let tk = 0; tk < n[2] - 1; tk += T) for (let tj = 0; tj < n[1] - 1; tj += T) for (let ti = 0; ti < n[0] - 1; ti += T) {
    const o = [ti, tj, tk], e = o.map((v, a) => Math.min(v + T, n[a] - 1)), near = [];
    F.fill(1);
    for (let q = 0; q < prims.length; q++) if (span[q].every(([a, b], x) => a <= e[x] && b >= o[x])) { const P = prims[q]; near.push(P); if (P.wide) fillPulled(F, P, span[q], o, e, lines); else fillAny(F, P.d, span[q], o, e, lines); }
    if (!near.length) continue;
    const found = crossed(F, e[0] - ti, e[1] - tj, e[2] - tk);
    for (let h = 0; h < found; h++) { const c = hits[h], c2 = c + SS, i = ti + c % S, j = tj + ((c / S) | 0) % S, k = tk + ((c / SS) | 0);
      V8[0] = F[c]; V8[1] = F[c + 1]; V8[2] = F[c + S]; V8[3] = F[c + S + 1]; V8[4] = F[c2]; V8[5] = F[c2 + 1]; V8[6] = F[c2 + S]; V8[7] = F[c2 + S + 1];
      const p = pointFor(near, sharp, X[i], X[i + 1], Y[j], Y[j + 1], Z[k], Z[k + 1]);
      cell.set(id(i, j, k), prim.length); prim.push(number.get(p[6])); pos.push(p[0], p[1], p[2]); nor.push(p[3], p[4], p[5]);
      // squares round the three grid edges that start at this cell's first corner; their other cells may lie in tiles still to come
      const way = V8[0] < 0 ? 1 : -1;
      if (j > 0 && k > 0 && cuts(0, 1)) quads.push([0, way, i, j, k]);
      if (i > 0 && k > 0 && cuts(0, 2)) quads.push([1, way, i, j, k]);
      if (i > 0 && j > 0 && cuts(0, 4)) quads.push([2, way, i, j, k]);
    }
  }
  // corners in the order (u-1,v-1) (u,v-1) (u,v) (u-1,v), with u, v = the next two axes after the edge's own
  for (const q of quads) { const a = q[0], step = [1, n[0], n[0] * n[1]], here = id(q[2], q[3], q[4]), du = step[(a + 1) % 3], dw = step[(a + 2) % 3]; q.v = [cell.get(here - du - dw), cell.get(here - dw), cell.get(here), cell.get(here - du)]; }
  return { pos, nor, prim, quads, cuts: lines.map((l) => l.cuts || []) };
}

export function skinGeometry(net, { group = () => 0, vertex, attributes }) {
  const p = net.pos, N0 = net.nor, count = net.prim.length, looks = new Array(count);
  const near = (x, y, tol) => Math.abs(x - y) < tol, same = (m, o, a) => { for (let k = 0; k < 3; k++) if ((k !== a && !near(p[m * 3 + k], p[o * 3 + k], 2e-5)) || !near(N0[m * 3 + k], N0[o * 3 + k], 2e-3)) return false; return true; };
  const shaded = (v, a) => { if (net.shade) a.c *= net.shade[v]; return a; }; // painted-in shade that a style's relief brings: darker in its grooves
  const look = (v) => (looks[v] ||= shaded(v, vertex(p[v * 3], p[v * 3 + 1], p[v * 3 + 2], N0[v * 3], N0[v * 3 + 1], N0[v * 3 + 2], false, net.prim[v])));
  const tileOf = (at, a) => { let n = 0; for (const c of net.cuts?.[a] || []) if (c < at) n++; return n; }; // which stretch between two cuts
  // 1. what each square is: flat, or straight along one axis (a rounded edge), or neither
  const flats = new Map(), used = new Uint8Array(count), runs = [0, 1, 2].map(() => new Uint8Array(count)), prev = [0, 1, 2].map(() => new Int32Array(count).fill(-1)), next = [0, 1, 2].map(() => new Int32Array(count).fill(-1)), soft = [], strips = new Map(), tilt = [0, 1, 2].map(() => new Float64Array(count)); // tilt: 0 when the flat faces before and after a point along an axis are the same ones
  for (const q of net.quads) {
    const [a, sg, ...c] = q, u = (a + 1) % 3, w = (a + 2) % 3, V = q.v, h = p[V[0] * 3 + a]; for (const v of V) used[v]++;
    next[u][V[0]] = V[1]; next[u][V[3]] = V[2]; prev[u][V[1]] = V[0]; prev[u][V[2]] = V[3]; next[w][V[0]] = V[3]; next[w][V[1]] = V[2]; prev[w][V[3]] = V[0]; prev[w][V[2]] = V[1];
    if (V.every((v) => near(p[v * 3 + a], h, 1e-4))) {
      const tile = [u, w].map((x) => tileOf(p[V[2] * 3 + x], x)); // by its far corner: points lie between two cuts, never on one
      const key = a + '|' + sg + '|' + c[a] + '|' + tile + '|' + group(a, sg, (p[V[0] * 3] + p[V[2] * 3]) / 2, (p[V[0] * 3 + 1] + p[V[2] * 3 + 1]) / 2, (p[V[0] * 3 + 2] + p[V[2] * 3 + 2]) / 2);
      let f = flats.get(key); if (!f) flats.set(key, f = { a, sg, u, w, cells: new Map(), mark: Math.sqrt(flats.size + 2) }); f.cells.set(c[u] * 65536 + c[w], q);
      for (const v of V) { runs[u][v]++; runs[w][v]++; }
      const [A, B, D, E] = V, m = f.mark; tilt[u][A] += m; tilt[u][E] += m; tilt[u][B] -= m; tilt[u][D] -= m; tilt[w][A] += m; tilt[w][B] += m; tilt[w][D] -= m; tilt[w][E] -= m;
    } else if (same(V[0], V[1], u) && same(V[3], V[2], u)) { for (const v of V) runs[u][v]++; strips.set(q, u); } else if (same(V[0], V[3], w) && same(V[1], V[2], w)) { for (const v of V) runs[w][v]++; strips.set(q, w); } else soft.push(q);
  }
  // 2. a point in the middle of a straight stretch adds nothing: every square round it runs along that axis, and shape and shade carry on evenly
  const spare = new Uint8Array(count);
  for (let v = 0; v < count; v++) if (used[v] === 4) for (const a of [0, 1, 2]) { if (runs[a][v] !== 4 || Math.abs(tilt[a][v]) > 1e-9) continue; const m = prev[a][v], o = next[a][v]; if (m < 0 || o < 0 || !same(m, v, a) || !same(o, v, a) || tileOf(p[v * 3 + a], a) !== tileOf(p[o * 3 + a], a)) continue;
    const t = (p[v * 3 + a] - p[m * 3 + a]) / (p[o * 3 + a] - p[m * 3 + a]), A = look(m), B = look(o), C = look(v), mid = (x, y) => x + (y - x) * t;
    if (near(mid(A.c, B.c), C.c, 0.004) && near(mid(A.uv[0], B.uv[0]), C.uv[0], 2e-3) && near(mid(A.uv[1], B.uv[1]), C.uv[1], 2e-3)) { spare[v] = 1; break; } }
  // 3. triangles
  const P = [], N = [], U = [], C = [], idx = [], made = new Map();
  const put = (v, n, a) => { P.push(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]); N.push(n[0], n[1], n[2]); U.push(a.uv[0], a.uv[1]); C.push(a.c, a.c, a.c); return P.length / 3 - 1; };
  const softly = (v) => { let i = made.get(v); if (i === undefined) made.set(v, i = put(v, [N0[v * 3], N0[v * 3 + 1], N0[v * 3 + 2]], look(v))); return i; };
  const d2 = (m, o) => (p[m * 3] - p[o * 3]) ** 2 + (p[m * 3 + 1] - p[o * 3 + 1]) ** 2 + (p[m * 3 + 2] - p[o * 3 + 2]) ** 2;
  for (const { v: V, 1: sg } of soft) { const [i, j, k, l] = V.map(softly), tri = d2(V[0], V[2]) <= d2(V[1], V[3]) ? [i, j, k, i, k, l] : [i, j, l, j, k, l]; // cut along the shorter diagonal
    if (sg < 0) for (let t = 0; t < 6; t += 3) [tri[t + 1], tri[t + 2]] = [tri[t + 2], tri[t + 1]]; idx.push(...tri); }
  const lane = new Map(); for (const [q, r] of strips) { const [a, sg, ...c] = q, o = 3 - a - r, key = [a, sg, r, c[a], c[o]].join(); if (!lane.has(key)) lane.set(key, []); lane.get(key).push([c[r], q, r]); }
  for (const list of lane.values()) { list.sort((x, y) => x[0] - y[0]);
    for (let s = 0; s < list.length;) { let e = s; while (e + 1 < list.length && list[e + 1][0] === list[e][0] + 1) e++;
      const [, q0, r] = list[s], [a, sg] = q0, alongU = r === (a + 1) % 3, lo = [q0.v[0]], hi = [alongU ? q0.v[3] : q0.v[1]];
      for (let t = s; t <= e; t++) { const V = list[t][1].v, l = alongU ? V[1] : V[3], h = V[2]; if (t === e || !spare[l]) lo.push(l); if (t === e || !spare[h]) hi.push(h); }
      const ccw = (sg > 0) === alongU, at = (v) => p[v * 3 + r], tri = (m, o, n) => (ccw ? idx.push(softly(m), softly(o), softly(n)) : idx.push(softly(m), softly(n), softly(o)));
      let x = 0, y = 0; while (x < lo.length - 1 || y < hi.length - 1) { if (y >= hi.length - 1 || (x < lo.length - 1 && at(lo[x + 1]) <= at(hi[y + 1]))) { tri(lo[x], lo[x + 1], hi[y]); x++; } else { tri(lo[x], hi[y + 1], hi[y]); y++; } }
      s = e + 1; } }
  for (const f of flats.values()) flatFace(f, p, spare, (v) => { const n = [0, 0, 0]; n[f.a] = f.sg; return put(v, n, vertex(p[v * 3], p[v * 3 + 1], p[v * 3 + 2], n[0], n[1], n[2], true, net.prim[v])); }, idx);
  const G = new THREE.BufferGeometry(), f3 = (a, k) => new THREE.Float32BufferAttribute(a, k);
  G.setAttribute('position', f3(P, 3)); G.setAttribute('normal', f3(N, 3)); G.setAttribute('uv', f3(U, 2)); G.setAttribute('color', f3(C, 3)); G.setIndex(idx);
  if (attributes) { G.setAttribute('tbL', f3(P, 3)); G.setAttribute('tbN', f3(N, 3)); }
  return G;
}

// One flat face (squares of the grid, any outline, holes too) as few triangles, using exactly the outline's points that are not spare
function flatFace(f, p, spare, make, idx) {
  const { u, w, sg, cells } = f, out = new Map(), at = (i, j) => cells.has(i * 65536 + j);
  const edge = (m, o, q) => { if (!out.has(m)) out.set(m, []); out.get(m).push({ m, o, q }); };
  for (const [key, q] of cells) { const j = key % 65536, i = (key - j) / 65536, V = q.v; if (!at(i, j - 1)) edge(V[0], V[1], q); if (!at(i + 1, j)) edge(V[1], V[2], q); if (!at(i, j + 1)) edge(V[2], V[3], q); if (!at(i - 1, j)) edge(V[3], V[0], q); }
  const loops = [];
  for (const list of out.values()) while (list.length) { const first = list[0], loop = []; let e = first;
    do { const l = out.get(e.m); l.splice(l.indexOf(e), 1); loop.push(e.m); const n = out.get(e.o); if (!n?.length) break; e = n.find((x) => x.q === e.q) || n[0]; } while (e !== first && loop.length < 1e5);
    const kept = loop.filter((v) => !spare[v]); if (kept.length < 3) continue;
    const xy = kept.map((v) => new THREE.Vector2(p[v * 3 + u], p[v * 3 + w])); loops.push({ v: kept, xy, area: THREE.ShapeUtils.area(xy) }); }
  const inside = (pt, xy) => { let c = false; for (let i = 0, j = xy.length - 1; i < xy.length; j = i++) if ((xy[i].y > pt.y) !== (xy[j].y > pt.y) && pt.x < (xy[j].x - xy[i].x) * (pt.y - xy[i].y) / (xy[j].y - xy[i].y) + xy[i].x) c = !c; return c; };
  const fold = (l) => { const ids = l.v.map(make); for (let i = 2; i < ids.length; i++) if (sg > 0) idx.push(ids[0], ids[i - 1], ids[i]); else idx.push(ids[0], ids[i], ids[i - 1]); }; // a sliver no wider than nothing: only keeps the surface closed
  const outer = loops.filter((l) => l.area > 0).map((l) => ({ ...l, holes: [] })).sort((a, b) => a.area - b.area);
  for (const h of loops) if (h.area < 0) { const pt = h.xy[0].clone().lerp(h.xy[1], 0.5); const o = outer.find((q) => q.area > -h.area && inside(pt, q.xy)); if (o) o.holes.push(h); else fold(h); } else if (!h.area) fold(h);
  for (const o of outer) {
    const V = [o, ...o.holes].flatMap((l) => l.v), xy = [o, ...o.holes].flatMap((l) => l.xy), tris = THREE.ShapeUtils.triangulateShape(o.xy, o.holes.map((h) => h.xy)).map((t) => [...t]);
    if (!tris.length && !o.holes.length) { fold(o); continue; }
    // points that lie on a straight edge get left out by the triangulation: split the triangle beside them, so the neighbours still meet there
    const seen = new Uint8Array(V.length); for (const t of tris) for (const i of t) seen[i] = 1;
    for (let i = 0; i < V.length; i++) { if (seen[i]) continue; const q = xy[i]; let done = false;
      for (let t = 0; t < tris.length && !done; t++) for (let k = 0; k < 3; k++) { const [A, B, D] = [tris[t][k], tris[t][(k + 1) % 3], tris[t][(k + 2) % 3]], x = xy[A], y = xy[B], len = x.distanceTo(y); if (V[A] === V[i] || V[B] === V[i]) { done = true; break; } if (len < 1e-9) continue;
        const s = ((q.x - x.x) * (y.x - x.x) + (q.y - x.y) * (y.y - x.y)) / len, off = Math.abs((y.x - x.x) * (q.y - x.y) - (y.y - x.y) * (q.x - x.x)) / len; if (off < 1e-4 && s > 1e-6 && s < len - 1e-6) { tris[t] = [A, i, D]; tris.push([i, B, D]); done = true; break; } } }
    // outlines that touch themselves, or lean by a hair, can leave a point halfway along another triangle's edge: join up what doesn't meet
    const shut = [], meet = new Map(), name = (m, o) => (V[m] < V[o] ? V[m] + '_' + V[o] : V[o] + '_' + V[m]), count = (m, o, k) => { if (V[m] !== V[o]) { const key = name(m, o); meet.set(key, (meet.get(key) || 0) + (V[m] < V[o] ? k : -k)); } };
    const turn = (t) => { const [x, y, z] = t; if ((xy[y].x - xy[x].x) * (xy[z].y - xy[x].y) < (xy[y].y - xy[x].y) * (xy[z].x - xy[x].x)) t.reverse(); };
    for (const t of tris) { turn(t); for (let k = 0; k < 3; k++) count(t[k], t[(k + 1) % 3], 1); }
    let from = 0; for (const l of [o, ...o.holes]) { l.v.forEach((_, i) => count(from + i, from + (i + 1) % l.v.length, -1)); from += l.v.length; }
    if ([...meet.values()].some((x) => x)) { // what is missing is itself a set of closed, hair-thin loops: close each with its own triangles
      const go = new Map(), first = new Map(); V.forEach((v, m) => { if (!first.has(v)) first.set(v, m); });
      for (const [key, x] of meet) { if (!x) continue; const [m, q] = key.split('_').map((v) => first.get(+v)), [a, b] = x > 0 ? [q, m] : [m, q]; for (let k = Math.abs(x); k > 0; k--) { if (!go.has(a)) go.set(a, []); go.get(a).push(b); } }
      for (const [start, list] of go) while (list.length) { const loop = [start]; let e = list.pop(); while (e !== start && go.get(e)?.length && loop.length < 1e4) { loop.push(e); e = go.get(e).pop(); } for (let i = 2; i < loop.length; i++) shut.push([loop[0], loop[i - 1], loop[i]]); } }
    const own = V.map(() => -1), g = (i) => (own[i] < 0 ? (own[i] = make(V[i])) : own[i]);
    for (const [x, y, z] of [...tris, ...shut]) if (sg > 0) idx.push(g(x), g(y), g(z)); else idx.push(g(x), g(z), g(y));
  }
}
