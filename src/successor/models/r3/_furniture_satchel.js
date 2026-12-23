// The Satchel Bench's one 256 px picture, and the small shapes that are cut to fit it.
import { THREE, V3, clamp } from '../worldkit.js';
import { WOOD, rgba, atlas, vgrad } from './_furniture_paint.js';
export const S = 256, COLORS = { wood: '#dea75f', board: '#46bba8', leather: '#a84a26' };
export const R = { // [x, y, w, h] in pixels, y down
  oak: [[0, 0, 256, 34], [0, 36, 256, 34], [0, 72, 256, 34]], frame: [0, 108, 256, 20], deep: [0, 130, 256, 20], paint: [[0, 152, 160, 32], [0, 186, 160, 32]],
  flap: [164, 152, 92, 46], bag: [164, 200, 92, 30], end: [0, 222, 20, 20], dark: [24, 222, 20, 20], mat: [48, 222, 20, 20], brass: [72, 222, 20, 20], steel: [96, 222, 20, 20], shade: [120, 222, 20, 20], glow: [144, 234, 20, 20],
};
// move a designed colour by the step the maker took from `from` to `to`
const hsl = { a: { h: 0, s: 0, l: 0 }, b: { h: 0, s: 0, l: 0 }, c: { h: 0, s: 0, l: 0 } };
const shifter = (from, to) => (hex) => { if (!to || to === from) return hex; const X = new THREE.Color(), O = THREE.SRGBColorSpace, { a, b, c } = hsl; X.set(from).getHSL(a, O); X.set(to).getHSL(b, O); X.set(hex).getHSL(c, O);
  X.setHSL((c.h + b.h - a.h + 2) % 1, clamp(c.s * b.s / Math.max(0.05, a.s)), clamp(b.l > a.l ? 1 - (1 - c.l) * (1 - b.l) / (1 - a.l) : c.l * b.l / a.l), O); return '#' + X.getHexString(); };
export const picture = (colors = {}) => { const C = { ...COLORS, ...colors }; return atlas('satchel_bench3:' + Object.values(C).join(), S, S, (g) => draw(g, C)); };
function draw(g, C) {
  const w = shifter(COLORS.wood, C.wood), p = shifter(COLORS.board, C.board), l = shifter(COLORS.leather, C.leather), fill = ([x, y, a, b], c) => { g.fillStyle = c; g.fillRect(x - 1, y - 1, a + 2, b + 2); };
  // a board: one colour, a dark line where it meets the next, and a few long strokes [start, height, length, thickness] in parts of the board
  const board = (r, base, dark, strokes, a = 0.3, edge = 0.55) => { const [x, y, W, H] = r; fill(r, base); g.fillStyle = rgba(dark, a);
    for (const [s, v, n, t] of strokes) { const x0 = x + s * W, x1 = x0 + n * W, c = y + v * H; g.beginPath(); g.moveTo(x0, c); g.quadraticCurveTo((x0 + x1) / 2, c - t * 2, x1, c + 0.5); g.quadraticCurveTo((x0 + x1) / 2, c + t, x0, c); g.fill(); }
    if (edge) { g.fillStyle = rgba(dark, edge); g.fillRect(x, y - 1, W, 2.4); g.fillRect(x, y + H - 1.4, W, 2.4); } };
  const P = WOOD.panel, F = WOOD.frame, D = WOOD.deep, oak = w(P.base), od = w(P.dark);
  board(R.oak[0], oak, od, [[0.06, 0.4, 0.36, 1.6], [0.55, 0.66, 0.38, 1.6]]); board(R.oak[1], w('#e3ae67'), od, [[0.3, 0.34, 0.42, 1.6], [0.04, 0.7, 0.24, 1.4]]); board(R.oak[2], w('#daa15a'), od, [[0.1, 0.62, 0.4, 1.6], [0.62, 0.36, 0.3, 1.5]]);
  board(R.frame, w(F.base), w(F.dark), [[0.12, 0.55, 0.5, 1.2]], 0.22, 0); board(R.deep, w(D.base), w(D.dark), [], 0, 0.5);
  board(R.paint[0], p('#46bba8'), p('#175866'), [[0.1, 0.4, 0.4, 1.4]], 0.22, 0.6); board(R.paint[1], p('#41b19f'), p('#175866'), [[0.5, 0.62, 0.36, 1.4]], 0.22, 0.6);
  vgrad(g, 163, 151, 94, 48, [[0, l('#a04422')], [0.4, l('#bd5a2e')], [1, l('#ab4e29')]]); vgrad(g, 163, 199, 94, 32, [[0, l('#702d1d')], [0.5, l('#944025')], [1, l('#883a22')]]);
  fill(R.end, w('#c98d4a')); fill(R.dark, l('#6e2a1c')); fill(R.mat, '#f6e4bd'); fill(R.brass, '#ffc83f'); fill(R.steel, '#c3cfe0'); fill(R.shade, p('#2f978b')); fill(R.glow, '#ffe27a');
}
// ---- light: flat faces stay flat, only the narrow bevel turns the light (from the gates' crisp)
export function crisp(g, cos = 0.3) {
  if (g.index) { const h = g.toNonIndexed(); g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(h.attributes)) g.setAttribute(k, a); }
  const p = g.attributes.position, n = p.count, out = new Float32Array(n * 3), F = [], at = new Map(), A = V3(), B = V3(), C = V3();
  for (let i = 0; i < n; i += 3) {
    A.fromBufferAttribute(p, i); B.fromBufferAttribute(p, i + 1).sub(A); C.fromBufferAttribute(p, i + 2).sub(A); const f = B.clone().cross(C), area = f.length() / 2; if (area > 0) f.divideScalar(area * 2); F.push([f, area]);
    for (let j = 0; j < 3; j++) { const k = [p.getX(i + j), p.getY(i + j), p.getZ(i + j)].map((x) => Math.round(x * 2e4)).join(); (at.get(k) || at.set(k, []).get(k)).push(i / 3); }
  }
  // flat neighbours count as one face, however the triangles happen to be cut
  const big = F.map(([f, a]) => a); const plane = new Map(); F.forEach(([f, a], i) => { A.fromBufferAttribute(p, i * 3); const k = [f.x, f.y, f.z].map((x) => Math.round(x * 50)).join() + '|' + Math.round(A.dot(f) * 200); plane.set(k, (plane.get(k) || 0) + a); big[i] = k; });
  const W = big.map((k) => plane.get(k) ** 2);
  for (let i = 0; i < n; i++) {
    const me = F[(i / 3) | 0][0], k = [p.getX(i), p.getY(i), p.getZ(i)].map((x) => Math.round(x * 2e4)).join(), seen = new Set(); A.set(0, 0, 0);
    for (const t of at.get(k)) { if (seen.has(big[t])) continue; if (F[t][0].dot(me) > cos) { seen.add(big[t]); A.addScaledVector(F[t][0], W[t]); } }
    if (A.lengthSq() < 1e-20) A.copy(me); A.normalize(); out.set([A.x, A.y, A.z], i * 3);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3)); return g;
}
// ---- shapes
const at = ([x, y, w, h], u, v) => [(x + 0.7 + clamp(u) * (w - 1.4)) / S, 1 - (y + 0.7 + (1 - clamp(v)) * (h - 1.4)) / S];
// choose a rectangle and a planar mapping per triangle: fn(cx, cy, cz, nx, ny, nz) -> [rect, (x, y, z) => [u, v]]
export function wrap(geo, fn) {
  const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, uv = new Float32Array(P.count * 2), a = V3(), b = V3(), c = V3(), n = V3();
  for (let i = 0; i < P.count; i += 3) { a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1); c.fromBufferAttribute(P, i + 2); n.copy(b).sub(a).cross(c.clone().sub(a)).normalize();
    const [r, m] = fn((a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3, (a.z + b.z + c.z) / 3, n.x, n.y, n.z); [a, b, c].forEach((q, j) => { const t = at(r, ...m(q.x, q.y, q.z)); uv[(i + j) * 2] = t[0]; uv[(i + j) * 2 + 1] = t[1]; }); }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
// Sawn member with one narrow chamfer (44 triangles), standing on y = 0. Grain (u) follows its longest side; the two short ends show end grain.
// face: { '+y': rect } gives one face its own picture.
export function beam(w, h, d, rect, { r = 0.014, face = {}, end = R.end, skip = '' } = {}) {
  const H = [w / 2, h / 2, d / 2], L = H.indexOf(Math.max(...H)), pos = [], nor = [], uv = [], NM = 'xyz'; r = Math.min(r, ...H.map((q) => q * 0.8)); // r = 0: a plain box (12 triangles) for members seen from afar. skip: hidden faces, e.g. '-y+x'
  const V = (s, ax) => ({ p: s.map((q, i) => q * (i === ax ? H[i] : H[i] - r)), n: s.map((q, i) => (i === ax ? q : 0)) });
  const map = (p, ax, s) => { const f = face[(s > 0 ? '+' : '-') + NM[ax]], [x, y, z] = p.map((q, i) => q / H[i] / 2 + 0.5); if (f) return at(f, ...(ax === 0 ? [s > 0 ? 1 - z : z, y] : ax === 1 ? [x, 1 - z] : [s > 0 ? x : 1 - x, y]));
    if (ax === L) return at(end, ...(ax === 0 ? [z, y] : ax === 1 ? [x, z] : [x, y])); const o = 3 - ax - L, q = [x, y, z]; return at(rect, q[L], o === 1 || ax !== 1 ? q[o] : 1 - q[o]); };
  const tri = (a, b, c, ax, s) => { const u = V3(...b.p).sub(V3(...a.p)).cross(V3(...c.p).sub(V3(...a.p))); if (u.dot(V3(...a.p).add(V3(...b.p)).add(V3(...c.p))) < 0) [b, c] = [c, b]; for (const q of [a, b, c]) { pos.push(q.p[0], q.p[1] + h / 2, q.p[2]); nor.push(...q.n); uv.push(...map(q.p, ax, s)); } };
  const quad = (a, b, c, e, ax, s) => { tri(a, b, c, ax, s); tri(a, c, e, ax, s); };
  for (let ax = 0; ax < 3; ax++) { const a = (ax + 1) % 3, b = (ax + 2) % 3, Q = (x, y, z) => { const o = [0, 0, 0]; o[ax] = x; o[a] = y; o[b] = z; return o; };
    for (const s of [-1, 1]) { if (!skip.includes((s > 0 ? '+' : '-') + NM[ax])) quad(V(Q(s, -1, -1), ax), V(Q(s, 1, -1), ax), V(Q(s, 1, 1), ax), V(Q(s, -1, 1), ax), ax, s); if (!r) continue;
      for (const t of [-1, 1]) { const [m, ms] = a === L ? [b, t] : b === L ? [a, s] : a === 1 ? [b, t] : [a, s]; quad(V(Q(-1, s, t), a), V(Q(1, s, t), a), V(Q(1, s, t), b), V(Q(-1, s, t), b), m, ms); } } }
  if (r) for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) { const m = (L + 1) % 3; tri(V([x, y, z], 0), V([x, y, z], 1), V([x, y, z], 2), m, [x, y, z][m]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g;
}
// keep only the triangles fn(normal, centre) says yes to: nothing is spent on faces that lie against another part
export function keep(geo, fn) {
  const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, a = V3(), b = V3(), c = V3(), ok = [];
  for (let i = 0; i < P.count; i += 3) { a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1); c.fromBufferAttribute(P, i + 2); const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize(); if (fn(n, a.add(b).add(c).divideScalar(3))) ok.push(i, i + 1, i + 2); }
  const o = new THREE.BufferGeometry(); for (const [k, t] of Object.entries(g.attributes)) { const z = t.itemSize, d = new Float32Array(ok.length * z); ok.forEach((i, j) => { for (let q = 0; q < z; q++) d[j * z + q] = t.array[i * z + q]; }); o.setAttribute(k, new THREE.BufferAttribute(d, z)); } return o;
}
export const front = (g, z = -0.3) => keep(g, (n) => n.z > z); // for things that hang against the wall
// A sheet of leather with a cut edge. rows: [y, z, half width]; it runs over the rows from first to last.
export function hide(rows, th, rect) {
  const cols = 1, edge = R.dark, n = rows.length, len = [0], W = Math.max(...rows.map((q) => q[2])); for (let i = 1; i < n; i++) len.push(len[i - 1] + Math.hypot(rows[i][0] - rows[i - 1][0], rows[i][1] - rows[i - 1][1]));
  const nrm = rows.map((_, i) => { const a = rows[Math.max(0, i - 1)], b = rows[Math.min(n - 1, i + 1)]; let y = b[1] - a[1], z = -(b[0] - a[0]); const l = Math.hypot(y, z) || 1; return V3(0, y / l, z / l); });
  const pos = [], uv = [], nor = [], pt = (i, j, inn = 0) => { const f = j / cols * 2 - 1, [y, z, w] = rows[i]; return V3(f * w, y, z).addScaledVector(nrm[i], -inn); };
  const put = (P, T, N) => { for (const k of [0, 1, 2]) { pos.push(...P[k]); uv.push(...T[k]); nor.push(...(Array.isArray(N) ? N[k] : N)); } }, U = (i, j) => at(rect, 0.5 + (j / cols - 0.5) * rows[i][2] / W, 1 - len[i] / len[n - 1]);
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < cols; j++) { const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], P = c.map((q) => pt(...q)), T = c.map((q) => U(...q)), N = c.map((q) => nrm[q[0]]); put([P[0], P[1], P[2]], [T[0], T[1], T[2]], [N[0], N[1], N[2]]); put([P[0], P[2], P[3]], [T[0], T[2], T[3]], [N[0], N[2], N[3]]);
    { const I = c.map((q) => pt(...q, th)), e = at(edge, 0.5, 0.5), M = N.map((v) => v.clone().negate()); put([I[0], I[2], I[1]], [e, e, e], [M[0], M[2], M[1]]); put([I[0], I[3], I[2]], [e, e, e], [M[0], M[3], M[2]]); } }
  const rim = []; for (let i = 0; i < n; i++) rim.push([i, 0]); for (let j = 1; j <= cols; j++) rim.push([n - 1, j]); for (let i = n - 2; i >= 0; i--) rim.push([i, cols]); rim.push([0, 0]); // all the way round
  const e = at(edge, 0.5, 0.5); for (let q = 0; q < rim.length - 1; q++) { const a = pt(...rim[q]), b = pt(...rim[q + 1]), a1 = pt(...rim[q], th), b1 = pt(...rim[q + 1], th), N = a1.clone().sub(a).cross(b1.clone().sub(a)).normalize(); put([a, a1, b1], [e, e, e], N); put([a, b1, b], [e, e, e], N); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g;
}
