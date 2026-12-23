// Custom Decor: whatever the maker draws in the Polygon Studio, as a stack of plump stitched felt cut-outs.
// opts.art = the studio's own artwork, unchanged: { layers: [{ pts: [[x, y], ...], color, z, depth, finish? }], pivot?, hit? } (see src/parts/polygonDecor.js).
// z is the middle of a layer and depth its thickness, in metres. opts.size = [w, h, d] resizes the drawing; seams, stitches and felt keep their size.
import { Model, THREE, V2, M, tint, clamp, mix, smooth, metreUV, paint, rng, softBlobs } from '../worldkit.js';

// ------------------------------------------------------------------ sample drawings (same data as the studio's own examples)
const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const flower = (x, y, r, n = 6, ratio = 0.58) => Array.from({ length: 2 * n }, (_, i) => { const a = i * Math.PI / n, b = r * (i % 2 ? ratio : 1); return [x + b * Math.sin(a), y + b * Math.cos(a)].map((v) => +v.toFixed(3)); });
const layer = (pts, color, z = 0, depth = 0.3) => ({ pts, color, z, depth });
const SUNWHEEL = { name: 'Sunwheel', layers: [
  layer(rect(-0.11, 0, 0.22, 2.45), '#397960', 0, 0.22),
  layer([[0, 0.65], [-0.82, 0.86], [-1, 1.43], [-0.53, 1.38], [0, 0.93]], '#87ca54', 0.12, 0.11),
  layer(flower(0, 2.45, 1.29, 10, 0.65), '#ffb42f', 0.18, 0.25), layer(flower(0, 2.45, 0.58, 9, 0.97), '#a65239', 0.36, 0.18), layer(flower(-0.17, 2.64, 0.13, 6, 1), '#ffe2a9', 0.47, 0.05)] };
const HUT = { name: 'Mountain hut', layers: [
  layer(rect(-1.38, 0, 2.76, 2), '#fff2bd', 0, 2), layer([[-1.83, 1.85], [0, 3.42], [1.83, 1.85]], '#e26054', 0, 2.36),
  layer(rect(-0.44, 0, 0.88, 1.28), '#73504d', 1.04, 0.12), layer(flower(0, 2.4, 0.31, 7, 1), '#77cdeb', 1.205, 0.07), layer(rect(0.21, 0.59, 0.12, 0.12), '#ffbf49', 1.13, 0.08)] };

// ------------------------------------------------------------------ outline helpers
const area = (P) => { let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
const inside = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
const edgeDist = (P, x, y) => { let d = 1e9; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], u = b[0] - a[0], v = b[1] - a[1], t = clamp(((x - a[0]) * u + (y - a[1]) * v) / (u * u + v * v || 1)); d = Math.min(d, Math.hypot(a[0] + u * t - x, a[1] + v * t - y)); } return d; };
const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const simple = (P) => { const n = P.length; for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { if (!i && j === n - 1) continue; const a = P[i], b = P[i + 1], c = P[j], d = P[(j + 1) % n]; if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return false; } return true; };
// Scissors never leave a needle point: every corner is rounded as far as its edges allow, long edges get a few extra points.
function outlineOf(src, maxEdge) {
  const P = area(src) < 0 ? [...src].reverse() : src, n = P.length, make = (R) => {
    const out = []; for (let i = 0; i < n; i++) { const p = P[i], a = P[(i - 1 + n) % n], b = P[(i + 1) % n], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), turn = Math.abs(Math.atan2(side(a, p, b), (p[0] - a[0]) * (b[0] - p[0]) + (p[1] - a[1]) * (b[1] - p[1])));
      const k = Math.min(R, la * 0.47, lb * 0.47), st = clamp(Math.ceil(turn / 0.36), 1, 6), A = [mix(p[0], a[0], k / la), mix(p[1], a[1], k / la)], B = [mix(p[0], b[0], k / lb), mix(p[1], b[1], k / lb)];
      if (R <= 0) out.push([p[0], p[1]]); else for (let j = 0; j <= st; j++) { const t = j / st, u = 1 - t; out.push([u * u * A[0] + 2 * u * t * p[0] + t * t * B[0], u * u * A[1] + 2 * u * t * p[1] + t * t * B[1]]); } }
    const fine = []; out.forEach((p, i) => { const q = out[(i + 1) % out.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 0.004) return; const k = Math.ceil(l / maxEdge); for (let j = 0; j < k; j++) fine.push([mix(p[0], q[0], j / k), mix(p[1], q[1], j / k)]); }); return fine; };
  for (const R of [0.16, 0.06]) { const o = make(R); if (simple(o)) return o; } return make(0);
}
// Shrink an outline by b metres; b drops until the result is a clean loop. Returns [loop, b] with one point per outline point.
const offset = (P, b) => { const n = P.length; return P.map((p, i) => { const a = P[(i - 1 + n) % n], c = P[(i + 1) % n], l1 = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, l2 = Math.hypot(c[0] - p[0], c[1] - p[1]) || 1; let x = -(p[1] - a[1]) / l1 - (c[1] - p[1]) / l2, y = (p[0] - a[0]) / l1 + (c[0] - p[0]) / l2; const l = Math.hypot(x, y) || 1, k = Math.min(1.8, 2 / l) * b / l; return [p[0] + x * k, p[1] + y * k]; }); };
function inset(P, b, least = 0.004) {
  for (; b > least; b *= 0.75) {
    const Q = offset(P, b);
    if (area(Q) > 0 && Q.every((q) => inside(P, q[0], q[1]) && edgeDist(P, q[0], q[1]) > b * 0.7) && simple(Q)) return [Q, b];
  } return null;
}
// How a stuffed cushion of this outline would swell: solve a soap film on a small grid. 0 at the seam, 1 at the fullest spot.
function cushion(P) {
  const X = P.map((p) => p[0]), Yy = P.map((p) => p[1]), x0 = Math.min(...X), y0 = Math.min(...Yy), W = Math.max(...X) - x0, H = Math.max(...Yy) - y0, c = Math.max(W, H) / 60, nx = Math.ceil(W / c) + 3, ny = Math.ceil(H / c) + 3, u = new Float32Array(nx * ny), cells = [];
  for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) if (inside(P, x0 + (i - 1) * c, y0 + (j - 1) * c)) cells.push(j * nx + i);
  for (let k = 0; k < 110; k++) for (const i of cells) u[i] += 1.85 * ((u[i - 1] + u[i + 1] + u[i - nx] + u[i + nx] + 1) / 4 - u[i]);
  let top = 1e-6; for (const i of cells) top = Math.max(top, u[i]); const reach = Math.sqrt(top * 4) * c; // reach: about the half width of the fullest part
  return { reach, at: (x, y) => { const a = clamp((x - x0) / c + 1, 0, nx - 1.001), b = clamp((y - y0) / c + 1, 0, ny - 1.001), i = Math.floor(a), j = Math.floor(b), s = a - i, t = b - j, k = j * nx + i; return Math.pow(Math.max(0, mix(mix(u[k], u[k + 1], s), mix(u[k + nx], u[k + nx + 1], s), t) / top), 0.8); } };
}
// Fill a loop with evenly sized triangles: ear clipping, then split long inner edges and flip to the rounder pair.
function fill(P, size) {
  const V = P.map((p) => [p[0], p[1]]); let T = THREE.ShapeUtils.triangulateShape(P.map((p) => V2(p[0], p[1])), []).map((t) => (side(V[t[0]], V[t[1]], V[t[2]]) < 0 ? [t[0], t[2], t[1]] : [...t])); if (!size) return [V, T];
  const n = P.length, seam = (a, b) => a < n && b < n && (Math.abs(a - b) === 1 || Math.abs(a - b) === n - 1), key = (a, b) => (a < b ? a * 1e5 + b : b * 1e5 + a), len = (a, b) => Math.hypot(V[a][0] - V[b][0], V[a][1] - V[b][1]);
  const flip = () => { for (let pass = 0; pass < 6; pass++) { const E = new Map(); let hit = 0; T.forEach((t, k) => { for (let e = 0; e < 3; e++) { const q = key(t[e], t[(e + 1) % 3]); (E.get(q) || E.set(q, []).get(q)).push([k, e]); } }); const used = new Set();
    for (const l of E.values()) { if (l.length !== 2 || used.has(l[0][0]) || used.has(l[1][0])) continue; const [[k, e], [m, f]] = l, a = T[k][e], b = T[k][(e + 1) % 3], c = T[k][(e + 2) % 3], d = T[m][(f + 2) % 3]; if (side(V[c], V[a], V[d]) <= 1e-9 || side(V[d], V[b], V[c]) <= 1e-9) continue;
      const ang = (p, q, r) => { const x = V[q][0] - V[p][0], y = V[q][1] - V[p][1], z = V[r][0] - V[p][0], w = V[r][1] - V[p][1]; return Math.atan2(Math.abs(x * w - y * z), x * z + y * w); }; if (ang(c, a, b) + ang(d, a, b) <= Math.PI + 1e-4) continue; T[k] = [c, a, d]; T[m] = [d, b, c]; used.add(k); used.add(m); hit++; } if (!hit) break; } };
  flip(); for (let pass = 0; pass < 7; pass++) { const mid = new Map(), get = (a, b) => { if (seam(a, b) || len(a, b) <= size) return -1; const k = key(a, b); if (!mid.has(k)) { mid.set(k, V.length); V.push([(V[a][0] + V[b][0]) / 2, (V[a][1] + V[b][1]) / 2]); } return mid.get(k); }, N = [];
    for (const [a, b, c] of T) { // only the longest edge of the neighbourhood matters; 1, 2 or 3 cuts, always matching the neighbour
      const x = get(a, b), y = get(b, c), z = get(c, a), k = (x >= 0) + (y >= 0) + (z >= 0); if (!k) N.push([a, b, c]); else if (k === 3) N.push([a, x, z], [x, b, y], [z, y, c], [x, y, z]);
      else if (k === 1) x >= 0 ? N.push([a, x, c], [x, b, c]) : y >= 0 ? N.push([b, y, a], [y, c, a]) : N.push([c, z, b], [z, a, b]);
      else x < 0 ? N.push([a, b, y], [a, y, z], [z, y, c]) : y < 0 ? N.push([a, x, z], [x, b, c], [x, c, z]) : N.push([b, y, x], [x, y, a], [y, c, a]); }
    T = N; if (!mid.size) break; flip(); }
  return [V, T];
}

// ------------------------------------------------------------------ one cut-out
function shapeOf(q, i, all) {
  const lite = all.reduce((n, l) => n + l.pts.length, 0) > 320; // very busy drawings get simpler edges
  const X = q.pts.map((p) => p[0]), Yy = q.pts.map((p) => p[1]), big = Math.max(Math.max(...X) - Math.min(...X), Math.max(...Yy) - Math.min(...Yy)), size = clamp(big / 9, 0.09, 0.6) * (lite ? 2 : 1);
  let P = outlineOf(q.pts, size); const hair = inset(P, 0.0015 * (i + 1), 0.0005); if (hair) P = hair[0]; // a hair smaller per layer: shared edges never flicker
  const [In, b] = inset(P, Math.min(0.085, q.depth * 0.46)) || [P, 0], c = cushion(In), dome = Math.min(0.11, c.reach * 0.24, 0.03 + q.depth * 0.35);
  return { lite, q, P, In, b, dome, size, swell: (x, y) => dome * c.at(x, y), front: q.z + q.depth / 2, back: q.z - q.depth / 2, reach: c.reach };
}
// Neat stack: a layer drawn in front of another always clears its cushion, and level backs step apart.
function stack(S) {
  const order = S.map((s, i) => [s, i]).sort((a, b) => a[0].front - b[0].front || a[1] - b[1]).map((a) => a[0]);
  order.forEach((s, i) => { let lift = 0; const mine = [...s.In.filter((_, k) => k % 2 === 0), centre(s.In)];
    for (let j = 0; j < i; j++) { const o = order[j], gap = clamp((s.front - o.front) * 0.6, 0.02, 0.05); for (const [x, y] of [...mine, ...o.In.filter((_, k) => k % 2 === 0), centre(o.In)]) if (inside(s.P, x, y) && inside(o.P, x, y)) lift = Math.max(lift, o.front + o.swell(x, y) + gap - s.front - s.swell(x, y)); }
    s.front += lift; });
  const rear = [...S].sort((a, b) => a.back - b.back); rear.forEach((s, i) => { for (let j = 0; j < i; j++) if (s.back - rear[j].back < 0.014) s.back = rear[j].back + 0.014; s.back = Math.min(s.back, s.front - 0.03); });
}
const centre = (P) => { let x = 0, y = 0; for (const p of P) { x += p[0]; y += p[1]; } return [x / P.length, y / P.length]; };
function cutout(s) {
  const pos = [], tri = (a, b, c) => pos.push(...a, ...b, ...c), n = s.P.length, bz = Math.min(s.b, (s.front - s.back) * 0.48), R = [];
  const loop = (k, z) => s.P.map((p, i) => [mix(p[0], s.In[i][0], k), mix(p[1], s.In[i][1], k), z]);
  for (const a of s.b ? [90] : [0]) R.push(loop(1 - Math.cos(a * Math.PI / 180), s.back + bz * (1 - Math.sin(a * Math.PI / 180)))); if (s.b) { R[0] = loop(1, s.back); R.push(loop(0, s.back + bz)); }
  if (s.b) for (const a of s.lite ? [0, 90] : [0, 45, 90]) R.push(loop(1 - Math.cos(a * Math.PI / 180), s.front - bz * (1 - Math.sin(a * Math.PI / 180)))); else R.push(loop(0, s.front));
  for (let r = 0; r < R.length - 1; r++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = R[r][i], b = R[r][j], c = R[r + 1][i], d = R[r + 1][j]; tri(a, b, d); tri(a, d, c); }
  const [V, T] = fill(s.In, s.size); V.forEach((v, i) => { v[2] = s.front + (i < n ? 0 : s.swell(v[0], v[1])); }); for (const [a, b, c] of T) tri(V[a], V[b], V[c]);
  const [B, U] = fill(s.In, 0); for (const [a, b, c] of U) tri([...B[a], s.back], [...B[c], s.back], [...B[b], s.back]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); metreUV(g); return smooth(g, 0.35);
}
// Running stitch just inside the seam: fat little thread dashes, always the same size and evenly spaced.
function stitches(s, rear = false) {
  if (s.reach < 0.16) return null; const z0 = clamp(s.reach / 0.5, 0.62, 1), P = offset(s.In, 0.055 * z0), n = P.length, S = [0]; for (let i = 0; i < n; i++) S.push(S[i] + Math.hypot(P[(i + 1) % n][0] - P[i][0], P[(i + 1) % n][1] - P[i][1]));
  const L = S[n]; if (L < 1.5 * z0) return null; const k = Math.round(L / Math.max(0.21 * z0, L / 72)), pos = [], at = (d) => { d = (d + L) % L; let i = 0; while (i < n - 1 && S[i + 1] < d) i++; const t = (d - S[i]) / (S[i + 1] - S[i] || 1), a = P[i], b = P[(i + 1) % n]; return [mix(a[0], b[0], t), mix(a[1], b[1], t)]; };
  for (let i = 0; i < k; i++) { const c = i / k * L, a = at(c - 0.062 * z0), b = at(c + 0.062 * z0), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; if (l < 0.07 * z0 || [a, b].some((p) => !inside(s.In, p[0], p[1]) || edgeDist(s.In, p[0], p[1]) < 0.04 * z0)) continue; const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], z = (p) => (rear ? s.back : s.front + s.swell(p[0], p[1]));
    const p = (e, w, h) => { const q = [mix(a[0], b[0], e) - u[1] * w, mix(a[1], b[1], e) + u[0] * w]; return [...q, rear ? z(q) - h : z(q) + h]; }, W = 0.026 * z0, A = p(0, 0, -0.004), B = p(1, 0, -0.004), C1 = p(0.2, -W, -0.006), C2 = p(0.8, -W, -0.006), D1 = p(0.2, W, -0.006), D2 = p(0.8, W, -0.006), E = p(0.25, 0, 0.026 * z0), F = p(0.75, 0, 0.026 * z0);
    for (const t of [[C1, C2, F], [C1, F, E], [E, F, D2], [E, D2, D1], [A, C1, E], [A, E, D1], [C2, B, F], [F, B, D2]]) for (const v of rear ? [t[0], t[2], t[1]] : t) pos.push(...v); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); metreUV(g); return smooth(g, 0.2);
}

// ------------------------------------------------------------------ whole drawing
const bounds = (L) => { const b = [[1e9, 1e9, 1e9], [-1e9, -1e9, -1e9]]; for (const q of L) { for (const p of q.pts) for (const k of [0, 1]) { b[0][k] = Math.min(b[0][k], p[k]); b[1][k] = Math.max(b[1][k], p[k]); } b[0][2] = Math.min(b[0][2], q.z - q.depth / 2); b[1][2] = Math.max(b[1][2], q.z + q.depth / 2); } return b; };
function drawing(o = {}) { // scaled copy: the artwork itself is never changed
  const art = o.art || SUNWHEEL, src = art.layers.filter((q) => q.pts?.length > 2).map((q) => ({ ...q, z: q.z ?? 0, depth: q.depth ?? 0.3, color: q.color || '#43bbaa' })), pv = art.pivot || [0, 0, 0], b = bounds(src), k = o.size ? [0, 1, 2].map((i) => o.size[i] / (b[1][i] - b[0][i] || 1)) : [1, 1, 1];
  return { k, pv, art, layers: src.map((q) => ({ ...q, pts: q.pts.map(([x, y]) => [(x - pv[0]) * k[0], (y - pv[1]) * k[1]]), z: (q.z - pv[2]) * k[2], depth: q.depth * k[2] })) };
}
// pressed wool: soft clouds of tone and a few short curly fibres, 1 m
const wool = () => paint('decorFelt', 256, 256, 1, (g, w, h) => {
  g.fillStyle = '#f8f6f3'; g.fillRect(0, 0, w, h); softBlobs(g, w, h, 11, 60, 10, 30, ['#a79db4', '#ffffff'], 0.08); const R = rng(4); g.lineCap = 'round'; g.lineWidth = 1.6;
  for (let i = 0; i < 420; i++) { const x = R() * w, y = R() * h, a = R() * 6.28, l = 5 + R() * 9, b = a + 0.9; g.strokeStyle = R() < 0.45 ? 'rgba(90,70,110,0.1)' : 'rgba(255,255,255,0.6)'; for (const X of [x - w, x, x + w]) for (const Y of [y - h, y, y + h]) { if (X < -16 || X > w + 16 || Y < -16 || Y > h + 16) continue; g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + Math.cos(a) * l * 0.6, Y + Math.sin(a) * l * 0.6, X + Math.cos(b) * l, Y + Math.sin(b) * l); g.stroke(); } }
});
const FELT = { matte: () => M(0xffffff, { tex: wool() }), enamel: () => M(0xffffff, { tex: 'paint', kind: 'gloss' }), alloy: () => M(0xffffff, { tex: 'metal', kind: 'metal' }), glow: (c) => M(c, { tex: wool(), glow: 0.7 }) };

export default {
  id: 'polygon_decor', label: 'Custom Decor', family: 'Scenery', size: [2.58, 3.74, 0.61],
  build(opts = {}) {
    const m = new Model(), S = drawing(opts).layers.map(shapeOf); stack(S);
    for (const s of S) { const f = Object.hasOwn(FELT, s.q.finish || '') ? s.q.finish : 'matte', mat = FELT[f](s.q.color), tone = f === 'glow' ? 0xffffff : tint(s.q.color, 0.01, 0.07), shade = f === 'glow' ? 1 : (x, y, z, nx, ny, nz) => (nz < -0.6 ? 1.65 : 1.38); // felt is lit a touch brighter than the ground: it faces away from the sun
     
      m.add(cutout(s), mat, { tone, shade }); if (f !== 'matte') continue; const l = new THREE.Color(s.q.color).getHSL({}).l, thread = l > 0.75 ? tint(s.q.color, -0.24, -0.45) : tint(s.q.color, 0.24);
      for (const rear of [false, true]) { const st = (!rear || s.reach > 0.4) && stitches(s, rear); if (st) m.add(st, mat, { tone: thread, ao: false, shade: rear ? 1.7 : 1.4 }); } }
    return m.done({ ao: 0.6 });
  },
  variants: [
    { label: 'Sunflower (the default drawing)', opts: {} },
    { label: 'Mountain hut', opts: { art: HUT } },
    { label: 'Small sunflower', opts: { size: [1.1, 1.6, 0.4] } },
    { label: 'Big wide sunflower', opts: { size: [5.2, 5.6, 1] } },
  ],
  hitbox: (opts = {}) => {
    const { layers, art, k, pv } = drawing(opts), h = art.hit; // a hitbox chosen in the studio wins
    if (h && h.kind !== 'none' && h.kind) { const pos = [(h.x - pv[0]) * k[0], (h.y - pv[1]) * k[1], (h.z - pv[2]) * k[2]]; return [h.kind === 'box' ? { type: 'box', size: [h.w * k[0], h.h * k[1], h.d * k[2]], pos } : { type: 'cylinder', size: [h.w / 2 * Math.max(k[0], k[2]), h.h * k[1]], pos }]; }
    // otherwise the biggest layers are solid; the very biggest, if far from square, is cut into three bands that follow its outline
    const L = layers.map((q) => { const b = bounds([q]), w = b[1][0] - b[0][0], t = b[1][1] - b[0][1]; return { q, b, t, v: w * t, full: Math.abs(area(q.pts)) / (w * t) }; }).sort((a, b) => b.v - a.v), out = [], note = 'fitted to a drawn layer';
    for (const { q, b, t, v, full } of L) { const n = full > 0.85 || out.length ? 1 : 3; if (v < L[0].v * 0.05 || out.length + n > 7) continue; const inBig = out.length && L[0].b[0][0] <= b[0][0] && L[0].b[1][0] >= b[1][0] && L[0].b[0][1] <= b[0][1] && L[0].b[1][1] >= b[1][1]; if (inBig && b[1][2] - L[0].b[1][2] < 0.2) continue;
      for (let i = 0; i < n; i++) { const y0 = b[0][1] + t * i / n, xs = []; for (const f of [0.25, 0.5, 0.75]) { const y = y0 + t * f / n, c = []; q.pts.forEach((p, k) => { const e = q.pts[(k + 1) % q.pts.length]; if ((p[1] > y) !== (e[1] > y)) c.push(mix(p[0], e[0], (y - p[1]) / (e[1] - p[1]))); }); if (c.length) xs.push([Math.min(...c), Math.max(...c)]); }
        if (!xs.length) continue; const lo = xs.reduce((a, x) => a + x[0], 0) / xs.length, hi = xs.reduce((a, x) => a + x[1], 0) / xs.length; out.push({ type: 'box', size: [Math.max(0.05, hi - lo), t / n * (n > 1 && i === n - 1 ? 0.8 : 1), q.depth], pos: [(lo + hi) / 2, y0, q.z], note }); } }
    return out;
  },
  notes: 'Whatever you draw in the Polygon Studio becomes a stack of plump felt cut-outs with soft edges, a cushioned front and a line of fat stitches round each big piece. It reads the drawing exactly as the studio saves it, so old designs all work. Nothing moves. The big layers are solid, unless the maker picked a hitbox in the studio, which then wins.',
};
