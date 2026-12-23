// The Satchel Bench's one 512 px atlas, and the small shapes that are cut to fit it.
import { THREE, V3, rng, clamp, softBlobs } from '../worldkit.js';
import { WOOD, rgba, atlas, grain, timber, boards, seam, innerShade, vgrad } from './_furniture_paint.js';
export const S = 512, COLORS = { wood: '#dea75f', board: '#3bab99', leather: '#a84a26', handles: '#e2452f' };
export const R = { // [x, y, w, h] in pixels, y down
  top: [0, 0, 436, 196], gusset: [440, 0, 72, 96], strap: [440, 100, 22, 96], lining: [466, 100, 46, 30], mortise: [466, 134, 46, 28], cord: [466, 166, 46, 30],
  board: [0, 200, 252, 156], back: [256, 200, 256, 92], a: [0, 360, 252, 26], b: [0, 388, 252, 26], c: [0, 416, 252, 26], deep: [0, 444, 252, 22], end: [0, 470, 40, 40], log: [44, 470, 40, 40], bark: [88, 470, 60, 40], mat: [152, 470, 100, 40],
  flap: [256, 296, 164, 120], front: [256, 420, 164, 90], emblem: [424, 296, 88, 88], steel: [424, 388, 88, 28], brass: [424, 420, 40, 28], glow: [468, 420, 44, 40], gem: [424, 452, 40, 28], handle: [424, 484, 56, 26], iron: [484, 484, 28, 26], stone: [468, 464, 44, 16],
};
// move a designed colour by the step the maker took from `from` to `to`
const hsl = { a: { h: 0, s: 0, l: 0 }, b: { h: 0, s: 0, l: 0 }, c: { h: 0, s: 0, l: 0 } };
const shifter = (from, to) => (hex) => { if (!to || to === from) return hex; const X = new THREE.Color(), O = THREE.SRGBColorSpace, { a, b, c } = hsl; X.set(from).getHSL(a, O); X.set(to).getHSL(b, O); X.set(hex).getHSL(c, O);
  X.setHSL((c.h + b.h - a.h + 2) % 1, clamp(c.s * b.s / Math.max(0.05, a.s)), clamp(b.l > a.l ? 1 - (1 - c.l) * (1 - b.l) / (1 - a.l) : c.l * b.l / a.l), O); return '#' + X.getHexString(); };
export function picture(colors = {}) {
  const C = { ...COLORS, ...colors }; return atlas('satchel_bench2:' + Object.values(C).join(), S, S, (g) => draw(g, C));
}
function draw(g, C) {
  const w = shifter(COLORS.wood, C.wood), p = shifter(COLORS.board, C.board), l = shifter(COLORS.leather, C.leather), k = shifter(COLORS.handles, C.handles);
  const W = Object.fromEntries(Object.entries(WOOD).map(([n, o]) => [n, { base: w(o.base), dark: w(o.dark), light: w(o.light) }]));
  const PAINT = { base: p('#3bab99'), dark: p('#175866'), light: p('#7fd6bd') }, L = { base: l('#a84a26'), dark: l('#571d1e'), light: l('#e88a4e') };
  g.fillStyle = W.frame.base; g.fillRect(0, 0, S, S);
  const fill = (r, c) => { g.fillStyle = c; g.fillRect(...r); }, line = (pts, c, lw, dash = []) => { g.strokeStyle = c; g.lineWidth = lw; g.lineJoin = g.lineCap = 'round'; g.setLineDash(dash); g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); g.setLineDash([]); };
  const clip = (r, fn) => { g.save(); g.beginPath(); g.rect(...r); g.clip(); g.translate(r[0], r[1]); fn(r[2], r[3]); g.restore(); };
  // worktop: four broad planed boards, worn pale where the work happens, shaded along the wall and under the bag
  boards(g, ...R.top, { n: 4, wood: W.panel, along: 'x', seed: 5 });
  clip(R.top, (a, b) => { const q = g.createRadialGradient(a * 0.5, b * 0.74, 8, a * 0.5, b * 0.74, a * 0.5); q.addColorStop(0, rgba(W.pale.light, 0.6)); q.addColorStop(1, rgba(W.pale.light, 0)); g.fillStyle = q; g.fillRect(0, 0, a, b);
    for (const x of [0.105, 0.895]) for (const y of [0.62, 0.86]) { g.fillStyle = W.panel.dark; g.beginPath(); g.arc(a * x, b * y, 4.6, 0, 7); g.fill(); g.strokeStyle = rgba(W.panel.light, 0.8); g.lineWidth = 1.2; g.beginPath(); g.arc(a * x, b * y, 5.2, 0.3, 2.8); g.stroke(); } });
  clip(R.top, (a, b) => { g.filter = 'blur(6px)'; g.fillStyle = rgba(W.panel.dark, 0.55); g.fillRect(a * 0.055, b * 0.06, a * 0.36, b * 0.36); g.filter = 'none'; });
  innerShade(g, ...R.top, { sides: 't', size: 44, color: W.panel.dark, a: 0.6 }); g.fillStyle = rgba(W.panel.light, 0.75); g.fillRect(0, R.top[3] - 2.5, R.top[2], 2.5);
  // milk-painted matchboard: beaded joints, darker under the crest and beside the posts
  boards(g, ...R.board, { n: 7, wood: PAINT, along: 'y', seed: 3 }); innerShade(g, ...R.board, { sides: 't', size: 26, color: PAINT.dark, a: 0.65 }); innerShade(g, ...R.board, { sides: 'lrb', size: 16, color: PAINT.dark, a: 0.55 });
  clip(R.board, (a, b) => { const q = g.createRadialGradient(a * 0.96, b * 0.36, 4, a * 0.96, b * 0.36, 62); q.addColorStop(0, 'rgba(255,214,120,0.5)'); q.addColorStop(1, 'rgba(255,214,120,0)'); g.fillStyle = q; g.fillRect(0, 0, a, b); });
  boards(g, ...R.back, { n: 7, wood: W.deep, along: 'y', seed: 9 }); innerShade(g, ...R.back, { size: 12, color: W.deep.dark, a: 0.5 });
  // members
  timber(g, ...R.a, { wood: W.frame, seed: 2, edge: 0.4 }); timber(g, ...R.b, { wood: W.panel, seed: 4, edge: 0.5 }); timber(g, ...R.c, { wood: W.frame, seed: 7, edge: 0.4 }); timber(g, ...R.deep, { wood: W.deep, seed: 8, edge: 0.35 });
  clip(R.end, (a, b) => { fill([0, 0, a, b], W.panel.base); for (let i = 5; i > 0; i--) { g.strokeStyle = rgba(W.panel.dark, 0.34); g.lineWidth = 1.6; g.beginPath(); g.arc(a * 0.2, b * 1.15, i * 9, 0, 7); g.stroke(); } g.strokeStyle = rgba(W.panel.dark, 0.4); g.lineWidth = 3; g.strokeRect(0, 0, a, b); });
  clip(R.log, (a, b) => { fill([0, 0, a, b], W.deep.dark); for (const [r, c] of [[18.4, W.pale.base], [13.5, W.panel.base], [11.8, W.pale.base], [8, W.panel.base], [6.4, W.pale.base], [3, W.panel.base]]) { g.fillStyle = c; g.beginPath(); g.arc(a / 2, b / 2, r, 0, 7); g.fill(); } });
  clip(R.bark, (a, b) => { fill([0, 0, a, b], W.deep.base); }); grain(g, ...R.bark, { wood: W.deep, n: 6, k: 2.6, seed: 12 });
  clip(R.mat, (a, b) => { fill([0, 0, a, b], PAINT.base); softBlobs(g, a, b, 6, 8, 12, 26, [PAINT.light, PAINT.dark], 0.2); g.strokeStyle = PAINT.dark; g.lineWidth = 3; g.strokeRect(0, 0, a, b); g.strokeStyle = rgba(PAINT.light, 0.7); g.lineWidth = 1.4; g.strokeRect(2.6, 2.6, a - 5.2, b - 5.2); }); // leather work mat, stitched like the bag: see below
  // leather
  const hide = (r, seed) => clip(r, (a, b) => { fill([0, 0, a, b], L.base); softBlobs(g, a, b, seed, 9, a * 0.12, a * 0.3, [L.light, L.dark], 0.22); }), stitch = (r, pts) => clip(r, () => { line(pts, rgba(L.dark, 0.55), 3.4); line(pts.map(([x, y]) => [x, y - 0.6]), '#ffdf9c', 1.7, [4.5, 4]); });
  hide(R.flap, 2); clip(R.flap, (a, b) => { vgrad(g, 0, 0, a, b, [[0, rgba(L.dark, 0.55)], [0.24, rgba(L.light, 0.1)], [0.4, rgba(L.light, 0.8)], [0.56, rgba(L.light, 0.12)], [0.86, rgba(L.dark, 0.05)], [1, rgba(L.dark, 0.5)]]); });
  { const [, , a, b] = R.flap, m = 8; clip(R.flap, () => { line([[2, 0], [2, b * 0.8], [a * 0.1, b - 3], [a * 0.9, b - 3], [a - 2, b * 0.8], [a - 2, 0]], rgba(L.light, 0.85), 3); }); stitch(R.flap, [[m, 0], [m, b * 0.79], [a * 0.125, b - m - 2], [a * 0.875, b - m - 2], [a - m, b * 0.79], [a - m, 0]]); }
  hide(R.front, 5); innerShade(g, ...R.front, { sides: 't', size: 62, color: L.dark, a: 0.85 }); innerShade(g, ...R.front, { sides: 'lrb', size: 13, color: L.dark, a: 0.5 }); { const [, , a, b] = R.front; stitch(R.front, [[9, 0], [9, b - 9], [a - 9, b - 9], [a - 9, 0]]); }
  hide(R.gusset, 7); innerShade(g, ...R.gusset, { sides: 'trbl', size: 16, color: L.dark, a: 0.6 }); { const [, , a, b] = R.gusset; clip(R.gusset, () => { const q = g.createLinearGradient(0, 0, a, 0); q.addColorStop(0.36, rgba(L.dark, 0)); q.addColorStop(0.5, rgba(L.dark, 0.5)); q.addColorStop(0.53, rgba(L.light, 0.4)); q.addColorStop(0.7, rgba(L.light, 0)); g.fillStyle = q; g.fillRect(0, 0, a, b); }); }
  clip(R.strap, (a, b) => { fill([0, 0, a, b], l('#7a2f20')); g.fillStyle = rgba(L.light, 0.8); g.fillRect(0, 0, 2, b); g.fillRect(a - 2, 0, 2, b); g.fillStyle = rgba(L.light, 0.16); g.fillRect(6, 0, a - 12, b); for (let i = 0; i < 3; i++) { g.fillStyle = l('#3d1218'); g.beginPath(); g.arc(a / 2, b * (0.76 + i * 0.075), 1.7, 0, 7); g.fill(); } });
  fill(R.lining, L.dark); fill(R.mortise, W.deep.dark); clip(R.cord, (a, b) => { fill([0, 0, a, b], l('#7a2f20')); g.fillStyle = rgba(L.light, 0.75); g.fillRect(0, 0, a, 4); g.fillRect(0, b - 4, a, 4); });
  { const [, , a, b] = R.mat; clip(R.mat, () => line([[6.5, 6.5], [a - 6.5, 6.5], [a - 6.5, b - 6.5], [6.5, b - 6.5], [6.5, 6.5]], '#ffdf9c', 1.3, [3.6, 3.4])); }
  // sign: a satchel on cream
  clip(R.emblem, (a) => { fill([0, 0, a, a], '#fbeccb'); const c = a / 2, q = g.createRadialGradient(c, c, 24, c, c, 45); q.addColorStop(0, 'rgba(214,150,70,0)'); q.addColorStop(1, 'rgba(190,112,50,0.6)'); g.fillStyle = q; g.fillRect(0, 0, a, a);
    const box = (x, y, bw, bh, r, col) => { g.fillStyle = col; g.beginPath(); g.roundRect(c + x - bw / 2, c + y, bw, bh, r); g.fill(); };
    g.strokeStyle = L.dark; g.lineWidth = 5; g.beginPath(); g.arc(c, c - 9, 14, Math.PI, 0); g.stroke(); box(0, -13, 52, 38, 6, L.dark); box(0, -10.5, 47, 33, 5, L.base); box(0, -13, 52, 23, [6, 6, 11, 11], L.dark); box(0, -10.5, 47, 18, [4, 4, 9, 9], L.light); for (const x of [-12, 12]) { box(x, -11, 6.5, 26, 2, L.dark); box(x, 4, 10, 8.5, 1.5, '#ffd45a'); } });
  // metal, glass, stone, paint
  const sheen = (r, stops) => vgrad(g, r[0], r[1], r[2], r[3], stops);
  sheen(R.steel, [[0, '#ffffff'], [0.16, '#c6d5e8'], [0.5, '#e9f1fa'], [0.62, '#b3c3da'], [1, '#8d9dbb']]); clip(R.steel, (a, b) => { const r = rng(4); for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,0.35)' : 'rgba(80,96,140,0.12)'; g.fillRect(r() * a * 0.6, r() * b, 20 + r() * 40, 1); } });
  sheen(R.brass, [[0, '#fff0a8'], [0.3, '#ffd050'], [0.7, '#eba52c'], [1, '#b56a1c']]); sheen(R.iron, [[0, '#7f93b8'], [0.4, '#53648c'], [1, '#353d63']]); sheen(R.handle, [[0, k('#ff9a7a')], [0.22, k('#f0573c')], [0.6, k('#e2452f')], [1, k('#93202c')]]);
  sheen(R.gem, [[0, '#d8fffb'], [0.4, '#4fe3ee'], [1, '#1787c4']]); sheen(R.stone, [[0, '#d3d3e0'], [0.5, '#a3a4bc'], [1, '#6f6b90']]);
  clip(R.glow, (a, b) => { fill([0, 0, a, b], '#ffb63a'); vgrad(g, 0, 0, a, b, [[0, '#ff9f2a'], [0.35, '#ffd25c'], [0.62, '#fff6c4'], [0.8, '#ffe07a'], [1, '#ffa630']]); });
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
export function beam(w, h, d, rect, { r = 0.014, face = {}, end = R.end, long = null, skip = '' } = {}) {
  const H = [w / 2, h / 2, d / 2], L = long ?? H.indexOf(Math.max(...H)), pos = [], nor = [], uv = [], NM = 'xyz'; r = Math.min(r, ...H.map((q) => q * 0.8)); // r = 0: a plain box (12 triangles) for members seen from afar. skip: hidden faces, e.g. '-y+x'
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
// A sheet of leather with a cut edge. rows: [y, z, half width]; it runs over the rows from first (top) to last. puff lifts the middle.
export function hide(rows, th, rect, { cols = 2, puff = 0, edge = R.lining, x0 = 0, under = false } = {}) {
  const n = rows.length, len = [0], W = Math.max(...rows.map((q) => q[2])); for (let i = 1; i < n; i++) len.push(len[i - 1] + Math.hypot(rows[i][0] - rows[i - 1][0], rows[i][1] - rows[i - 1][1]));
  const nrm = rows.map((_, i) => { const a = rows[Math.max(0, i - 1)], b = rows[Math.min(n - 1, i + 1)]; let y = b[1] - a[1], z = -(b[0] - a[0]); const l = Math.hypot(y, z) || 1; return V3(0, y / l, z / l); });
  const pos = [], uv = [], nor = [], pt = (i, j, inn = 0) => { const f = j / cols * 2 - 1, [y, z, w] = rows[i]; return V3(x0 + f * w, y, z).addScaledVector(nrm[i], puff * (1 - f * f) - inn); };
  const put = (P, T, N) => { for (const k of [0, 1, 2]) { pos.push(...P[k]); uv.push(...T[k]); nor.push(...(Array.isArray(N) ? N[k] : N)); } }, U = (i, j) => at(rect, 0.5 + (j / cols - 0.5) * rows[i][2] / W, 1 - len[i] / len[n - 1]);
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < cols; j++) { const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], P = c.map((q) => pt(...q)), T = c.map((q) => U(...q)), N = c.map((q) => nrm[q[0]]); put([P[0], P[1], P[2]], [T[0], T[1], T[2]], [N[0], N[1], N[2]]); put([P[0], P[2], P[3]], [T[0], T[2], T[3]], [N[0], N[2], N[3]]);
    if (under) { const I = c.map((q) => pt(...q, th)), e = at(edge, 0.5, 0.5), M = N.map((v) => v.clone().negate()); put([I[0], I[2], I[1]], [e, e, e], [M[0], M[2], M[1]]); put([I[0], I[3], I[2]], [e, e, e], [M[0], M[3], M[2]]); } }
  const rim = []; for (let i = 0; i < n; i++) rim.push([i, 0]); for (let j = 1; j <= cols; j++) rim.push([n - 1, j]); for (let i = n - 2; i >= 0; i--) rim.push([i, cols]);
  const e = at(edge, 0.5, 0.5); for (let q = 0; q < rim.length - 1; q++) { const a = pt(...rim[q]), b = pt(...rim[q + 1]), a1 = pt(...rim[q], th), b1 = pt(...rim[q + 1], th), N = a1.clone().sub(a).cross(b1.clone().sub(a)).normalize(); put([a, a1, b1], [e, e, e], N); put([a, b1, b], [e, e, e], N); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g;
}
