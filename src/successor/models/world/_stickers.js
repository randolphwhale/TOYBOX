// Shared by the Sticker Book and the Sticker Board: puffy die-cut stickers with a white border, empty dashed places, a peeling
// sticker and washi tape. Every sticker is one coloured geometry about 1 unit big, lying on z = 0 and facing +Z.
import { THREE, V3, TAU, C, roundPath, starPts, circlePts, heartPts, mergeGeos, smooth, metreUV, clamp } from '../worldkit.js';

const WHITE = 0xffffff;
export const colour = (g, tone) => { const c = new THREE.Color(tone), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const soup = (pos, cos = 0.8) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); metreUV(g); return smooth(g, cos); };
const area = (P) => P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
const path = (o, r = 0.04, steps = 1) => { const P = roundPath(o, r, steps); return area(P) < 0 ? P.reverse() : P; };
// Push a closed outline outwards by d (inwards when negative).
export const grow = (P, d) => P.map((p, i) => { const a = P[(i - 1 + P.length) % P.length], b = P[(i + 1) % P.length], u = V3(p[0] - a[0], p[1] - a[1]).normalize(), v = V3(b[0] - p[0], b[1] - p[1]).normalize(); const nx = u.y + v.y, ny = -u.x - v.x, l = Math.hypot(nx, ny) || 1, k = Math.min(1.5, 1 / Math.max(0.4, (nx * u.y - ny * u.x) / l)); return [p[0] + nx / l * d * k, p[1] + ny / l * d * k]; });
// Raised flat shape with a sloped rim, from z0 up to z0 + h. No back: it lies on something.
export function puff(P, z0, h, slope = h) {
  const T = grow(P, -slope), n = P.length, pos = [];
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(T.map((p) => new THREE.Vector2(p[0], p[1])), [])) for (const i of [a, b, c]) pos.push(T[i][0], T[i][1], z0 + h);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, A = [P[i][0], P[i][1], z0], B = [P[j][0], P[j][1], z0], D = [...T[i], z0 + h], E = [...T[j], z0 + h]; pos.push(...A, ...B, ...E, ...A, ...E, ...D); }
  return soup(pos);
}
const flat = (P, z) => { const pos = []; for (const t of THREE.ShapeUtils.triangulateShape(P.map((p) => new THREE.Vector2(p[0], p[1])), [])) for (const i of t) pos.push(P[i][0], P[i][1], z); return soup(pos); };

const blobs = (n, R, r, a0 = Math.PI / 2, k = 4, w = 3.1) => { const o = []; for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU; for (let j = 0; j < k; j++) { const q = a + (j / (k - 1) - 0.5) * w; o.push([Math.cos(a) * R + Math.cos(q) * r, Math.sin(a) * R + Math.sin(q) * r, 0]); } } return o; };
const arc = (R, r, a0, a1, n, cy = 0) => { const o = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; o.push([Math.cos(a) * R, Math.sin(a) * R + cy, 0]); } for (let i = n; i >= 0; i--) { const a = a0 + (a1 - a0) * i / n; o.push([Math.cos(a) * r, Math.sin(a) * r + cy, 0]); } return o; };
const cloud = (x, y, s) => [[-0.2, -0.09, 0.05], [0.2, -0.09, 0.05], [0.23, 0.03, 0.06], [0.11, 0.06, 0.02], [0.06, 0.15, 0.06], [-0.08, 0.15, 0.06], [-0.12, 0.05, 0.02], [-0.24, 0.04, 0.06]].map(([a, b, r]) => [x + a * s, y + b * s, r * s]);

// kind -> { base: silhouette, tone, parts: [outline, tone, raised?] , shine: [x, y, turn] }
const KIND = {
  star: { base: starPts(0.47, 0.26), r: 0.09, tone: 0xffc81f, parts: [[starPts(0.23, 0.125), 0xffe873]], shine: null },
  heart: { base: heartPts(0.88, 22), r: 0, tone: 0xff4568, shine: [-0.23, 0.17, 0.6] },
  flower: { base: blobs(5, 0.285, 0.165, Math.PI / 2, 5), r: 0, tone: 0xff86c0, parts: [[circlePts(0.15, 12), 0xffd43a, 1]], shine: null },
  fish: { base: [[-0.44, 0.0, 0.1], [-0.24, -0.25, 0.14], [0.08, -0.22, 0.12], [0.2, -0.07, 0.05], [0.44, -0.24, 0.07], [0.38, 0, 0.05], [0.44, 0.24, 0.07], [0.2, 0.07, 0.05], [0.08, 0.24, 0.12], [-0.24, 0.27, 0.14]], r: 0.1, steps: 2, tone: 0x3fb6ff,
    parts: [[[[-0.04, -0.205, 0.02], [0.07, -0.19, 0.02], [0.07, 0.2, 0.02], [-0.04, 0.225, 0.02]], 0xfff3a8], [circlePts(0.065, 8, -0.25, 0.07), 0x2b2a55]], shine: null },
  berry: { base: [[0, -0.44, 0.14], [0.36, 0.0, 0.16], [0.28, 0.3, 0.12], [0, 0.34, 0.1], [-0.28, 0.3, 0.12], [-0.36, 0.0, 0.16]], r: 0.1, steps: 2, tone: 0xff4a4a,
    parts: [[[[0, 0.14, 0.02], [0.13, 0.22, 0.02], [0.3, 0.17, 0.03], [0.2, 0.34, 0.03], [0.05, 0.42, 0.03], [-0.05, 0.42, 0.03], [-0.2, 0.34, 0.03], [-0.3, 0.17, 0.03], [-0.13, 0.22, 0.02]], 0x4cc83f, 1], ...[[-0.14, 0.02], [0.13, 0.03], [0, -0.16]].map(([x, y]) => [circlePts(0.036, 5, x, y, 0.05), 0xffe37a])], shine: null },
  rainbow: { base: [...arc(0.46, 0.46, 0, Math.PI, 12, -0.12).slice(0, 13), [-0.46, -0.3, 0.09], [-0.08, -0.3, 0.06], [0, -0.16, 0.05], [0.08, -0.3, 0.06], [0.46, -0.3, 0.09]], r: 0.05, tone: 0xff5a5a,
    parts: [[arc(0.355, 0.12, 0, Math.PI, 9, -0.12), 0xffd23a], [arc(0.24, 0.12, 0, Math.PI, 8, -0.12), 0x4fb8ff, 0.5], [cloud(-0.27, -0.19, 0.95), WHITE, 1], [cloud(0.27, -0.19, 0.95), WHITE, 1]], shine: null },
  rocket: { base: [[0, 0.48, 0.1], [0.19, 0.2, 0.14], [0.18, -0.08, 0.04], [0.36, -0.28, 0.05], [0.31, -0.42, 0.05], [0.1, -0.32, 0.03], [0, -0.46, 0.05], [-0.1, -0.32, 0.03], [-0.31, -0.42, 0.05], [-0.36, -0.28, 0.05], [-0.18, -0.08, 0.04], [-0.19, 0.2, 0.14]], r: 0.05, tone: 0xff6a4a,
    parts: [[[[0, 0.27, 0.1], [0.14, 0.12, 0.1], [0.12, -0.26, 0.04], [-0.12, -0.26, 0.04], [-0.14, 0.12, 0.1]], 0xeaf4ff], [circlePts(0.075, 9, 0, 0.05), 0x3aa0ff, 1]], shine: null },
  cone: { base: [[0, -0.48, 0.06], [0.2, 0.0, 0.04], [0.31, 0.06, 0.05], [0.29, 0.3, 0.14], [0.1, 0.47, 0.12], [-0.1, 0.47, 0.12], [-0.29, 0.3, 0.14], [-0.31, 0.06, 0.05], [-0.2, 0.0, 0.04]], r: 0.05, steps: 2, tone: 0x7fe3c2,
    parts: [[[[0, -0.45, 0.04], [0.19, 0.03, 0.03], [-0.19, 0.03, 0.03]], 0xf2ab52], [circlePts(0.075, 8, 0.05, 0.38), 0xff4568, 1]], shine: [-0.17, 0.27, 0.5] },
  bolt: { base: [[0.12, 0.48, 0.04], [-0.3, -0.06, 0.04], [-0.05, -0.06, 0.02], [-0.14, -0.48, 0.03], [0.31, 0.1, 0.04], [0.06, 0.1, 0.02], [0.27, 0.48, 0.04]], r: 0.04, tone: 0xb070ff, shine: [0.05, 0.31, -0.65] },
  moon: { base: (() => { const o = []; for (let i = 0; i <= 11; i++) { const a = 0.95 + i / 11 * 4.4; o.push([Math.cos(a) * 0.45 + 0.05, Math.sin(a) * 0.45, 0]); } for (let i = 7; i >= 0; i--) { const a = 1.25 + i / 7 * 3.8; o.push([Math.cos(a) * 0.32 + 0.21, Math.sin(a) * 0.32, 0]); } return o; })(), r: 0, tone: 0x8f7dff, parts: [[starPts(0.13, 0.065).map(([x, y]) => [x + 0.2, y + 0.02]), 0xffd23a, 0, 'own']], shine: null },
  crown: { base: [[-0.36, -0.3, 0.06], [0.36, -0.3, 0.06], [0.45, 0.24, 0.05], [0.2, 0.02, 0.03], [0, 0.38, 0.05], [-0.2, 0.02, 0.03], [-0.45, 0.24, 0.05]], r: 0.05, tone: 0xffbe22, parts: [[[[-0.33, -0.27, 0.02], [0.33, -0.27, 0.02], [0.35, -0.13, 0.02], [-0.35, -0.13, 0.02]], 0xff6a3d], [circlePts(0.065, 8, 0, 0.06), 0xff4568, 1]], shine: null },
  butterfly: { base: (() => { const R = [[0.1, -0.4, 0.05], [0.33, -0.36, 0.1], [0.27, -0.05, 0.04], [0.46, 0.08, 0.08], [0.42, 0.42, 0.12], [0.1, 0.24, 0.04]]; return [[0, -0.22, 0.03], ...R, [0, 0.3, 0.05], ...R.map(([x, y, r]) => [-x, y, r]).reverse()]; })(), r: 0.05, tone: 0x4fd046,
    parts: [[circlePts(0.09, 8, 0.27, 0.2), 0xfff07a], [circlePts(0.09, 8, -0.27, 0.2), 0xfff07a], [circlePts(0.065, 7, 0.19, -0.24), 0xfff07a], [circlePts(0.065, 7, -0.19, -0.24), 0xfff07a], [circlePts(0.055, 8, 0, 0, 0.25), 0x5a48a8, 1]], shine: null },
};
export const KINDS = Object.keys(KIND);
const cache = new Map();
const outline = (k) => path(KIND[k].base, KIND[k].r, KIND[k].steps || 1);
// The whole sticker: white border, coloured picture, a few raised parts and one gloss mark.
export function sticker(kind, { tone, border = 0.065, h = 0.05 } = {}) {
  const key = kind + tone + border + h; if (cache.has(key)) return cache.get(key);
  const K = KIND[kind], P = outline(kind), L = [colour(puff(grow(P, border), 0, h, h * 0.6), WHITE), colour(puff(P, h, h * 0.75, h * 0.7), tone ?? K.tone)], top = h * 1.75;
  for (const [o, c, up = 0, own] of K.parts || []) { const Q = path(o, 0.04); if (own) L.push(colour(puff(grow(Q, border * 0.8), 0, h, h * 0.5), WHITE)); L.push(colour(up ? puff(Q, top - 0.01, h * 0.6 * up + 0.01, h * 0.5 * up) : flat(Q, top + (own ? 0 : 0.012)), c)); }
  if (K.shine) { const [x, y, a] = K.shine, e = circlePts(0.05, 7, 0, 0, 0.11).map(([p, q]) => [x + p * Math.cos(-a) - q * Math.sin(-a), y + p * Math.sin(-a) + q * Math.cos(-a)]); L.push(colour(flat(e, top + 0.012), WHITE)); }
  const g = mergeGeos(L); cache.set(key, g); return g;
}
const tint3 = (c) => new THREE.Color(0xfff0d2).lerp(new THREE.Color(c), 0.3).getHex(); // a hint of the missing sticker's colour
// An empty place: a pale patch in the same shape with a dashed line round it.
export function emptySpot(kind, { fill = tint3(KIND[kind].tone), line = 0xffffff, w = 0.05, z = 0.012 } = {}) {
  const P = grow(outline(kind), 0.05); return mergeGeos([colour(flat(P, z), fill), colour(dashes(P, { w, z: z * 2 }), line)]);
}
// Dashed line along a closed outline (stitches, cut-out lines), flat at height z.
export function dashes(P, { w = 0.05, z = 0.02, pitch = 0.2, fill = 0.62, cut = 2 } = {}) {
  const len = [0]; for (let i = 0; i < P.length; i++) { const q = P[(i + 1) % P.length]; len.push(len[i] + Math.hypot(q[0] - P[i][0], q[1] - P[i][1])); }
  const S = len[P.length], n = Math.round(S / pitch), at = (s) => { s = ((s % S) + S) % S; let i = 0; while (len[i + 1] < s) i++; const t = (s - len[i]) / (len[i + 1] - len[i] || 1), a = P[i], b = P[(i + 1) % P.length], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [a[0] + dx * t, a[1] + dy * t, dy / l, -dx / l]; }, pos = [], q = ([x, y, nx, ny], d) => [x + nx * d, y + ny * d, z];
  for (let i = 0; i < n; i++) for (let k = 0; k < cut; k++) { const a = at((i + k * fill / cut) * S / n), b = at((i + (k + 1) * fill / cut) * S / n); pos.push(...q(a, -w / 2), ...q(a, w / 2), ...q(b, w / 2), ...q(a, -w / 2), ...q(b, w / 2), ...q(b, -w / 2)); }
  return soup(pos);
}
// A round sticker whose edge rolls up off the page, towards direction `a`. curl: how much of it has come loose (0..1).
export function peelSticker(tone, tone2, { a = Math.PI / 4, curl = 0.42, h = 0.05 } = {}) {
  const R = 0.5, seg = 20, bands = [[0, 0.16, tone2], [0.16, 0.3, tone2], [0.3, 0.42, tone], [0.42, 0.5, WHITE]], line = R - curl, rad = 0.13, L = [], ca = Math.cos(a), sa = Math.sin(a);
  const roll = (x, y, z) => { const u = x * ca + y * sa, v = -x * sa + y * ca; if (u <= line) return [x, y, z]; const q = Math.min(3.4, (u - line) / rad), U = line + Math.sin(q) * (rad - z), Z = rad - Math.cos(q) * (rad - z); return [U * ca - v * sa, U * sa + v * ca, Z]; };
  for (const back of [0, 1]) for (const [r0, r1, c] of back ? [[0, 0.17, 0xf3ead6], [0.17, 0.34, 0xf3ead6], [0.34, 0.5, 0xf3ead6]] : bands) { const pos = [], cut = r1 - r0 > 0.13 ? 2 : 1;
    for (let k = 0; k < cut; k++) { const p = r0 + (r1 - r0) * k / cut, s = r0 + (r1 - r0) * (k + 1) / cut; for (let i = 0; i < seg; i++) { const A = i / seg * TAU, B = (i + 1) / seg * TAU, z = back ? 0.004 : h, f = (r, t) => roll(Math.cos(t) * r, Math.sin(t) * r, z), w = [f(p, A), f(s, A), f(s, B), f(p, B)]; const T = back ? [[0, 2, 1], [0, 3, 2]] : [[0, 1, 2], [0, 2, 3]]; for (const t of T) if (p > 0 || !(t.includes(0) && t.includes(3))) for (const j of t) pos.push(...w[j]); } }
    L.push(colour(soup(pos, -0.2), c)); }
  const pos = []; for (let i = 0; i < seg; i++) { const A = i / seg * TAU, B = (i + 1) / seg * TAU, f = (t, z) => roll(Math.cos(t) * R, Math.sin(t) * R, z), w = [f(A, 0.004), f(B, 0.004), f(B, h), f(A, h)]; pos.push(...w[0], ...w[1], ...w[2], ...w[0], ...w[2], ...w[3]); } L.push(colour(soup(pos, 0.3), WHITE));
  return mergeGeos(L);
}
// Washi tape: a paper strip along x with zigzag ends and slanted stripes; bend(x, y, z) may wrap it round something.
export function washi(len, w, c1, c2, { pitch = 0.11, z = 0.012, bend = null } = {}) {
  const n = Math.max(2, Math.round(len / pitch)), L = [], sl = w * 0.35;
  for (let i = 0; i < n; i++) { const p = len / n, x0 = -len / 2 + i * p, x1 = x0 + p, pos = [], K = 4; for (let k = 0; k < K; k++) { const y0 = -w / 2 + w * k / K, y1 = y0 + w / K, zz = (x, y, end) => (end === 0 || end === n ? x + (Math.round((y + w / 2) / (w / K)) % 2 ? 0.028 : 0) * (end ? -1 : 1) : x + sl * (y / w)), v = (x, y, e) => { const q = [zz(x, y, e), y, z]; return bend ? bend(...q) : q; }, a = v(x0, y0, i), b = v(x1, y0, i + 1), c = v(x1, y1, i + 1), d = v(x0, y1, i); pos.push(...a, ...b, ...c, ...a, ...c, ...d); } L.push(colour(soup(pos, -0.5), i % 2 ? c2 : c1)); }
  return mergeGeos(L);
}
