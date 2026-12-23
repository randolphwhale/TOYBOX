import { THREE, paint, css, clamp } from '../worldkit.js';
import { crisp, blend } from './_gates_craft.js';
// Level Door helpers: cut stone blocks that carry their own painted face, and the painted sheets.
const S = 512;
// A cell of a sheet, in pixels from the top left: (u, v) 0..1 with v up -> texture uv. Half a pixel is kept free so neighbours never bleed.
export const cell = (x, y, w, h, W = S, H = W) => (u, v) => [(x + 1 + clamp(u) * (w - 2)) / W, 1 - (y + 1 + (1 - clamp(v)) * (h - 2)) / H];
class Soup { constructor() { this.p = []; this.t = []; } quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); } tri(...v) { for (const [p, t] of v) { this.p.push(...p); this.t.push(...t); } }
  geo(cos = 0.3) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.t, 2)); return crisp(g, cos); } }
const inset = (P, d) => P.map((p, i) => { const a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length], n = (q, r) => { const x = r[0] - q[0], y = r[1] - q[1], l = Math.hypot(x, y); return [-y / l, x / l]; }, A = n(a, p), B = n(p, b), k = d / (1 + A[0] * B[0] + A[1] * B[1]); return [p[0] + (A[0] + B[0]) * k, p[1] + (A[1] + B[1]) * k]; });
// A cut block: outline (counter-clockwise) from z0 to z1, `ch` = chamfer round both faces. uv(x, y) -> 0..1 on the block's face, at(u, v) the sheet cell,
// skip: outline edges that touch another block and are never seen.
export function cut(P, z0, z1, ch, uv, at, { skip = [], back = true, side = at } = {}) {
  const s = new Soup(), Q = inset(P, ch), n = P.length, F = (p, z) => [[p[0], p[1], z], at(...uv(p[0], p[1]))], M = (p, z) => { const [u, v] = uv(p[0], p[1]); return [u, v, (z - z0) / (z1 - z0)]; };
  const c = [Q.reduce((a, q) => a + q[0], 0) / n, Q.reduce((a, q) => a + q[1], 0) / n];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = P[i], b = P[j], qa = Q[i], qb = Q[j];
    if (n === 4) { if (i === 0) { s.quad(F(Q[0], z1), F(Q[1], z1), F(Q[2], z1), F(Q[3], z1)); if (back) s.quad(F(Q[1], z0), F(Q[0], z0), F(Q[3], z0), F(Q[2], z0)); } }
    else { s.tri(F(c, z1), F(qa, z1), F(qb, z1)); if (back) s.tri(F(c, z0), F(qb, z0), F(qa, z0)); }
    s.quad(F(a, z1 - ch), F(b, z1 - ch), F(qb, z1), F(qa, z1)); if (back) s.quad(F(b, z0 + ch), F(a, z0 + ch), F(qa, z0), F(qb, z0));
    if (skip.includes(i)) continue; const A = M(a), B = M(b), flat = Math.abs(A[0] - B[0]) > Math.abs(A[1] - B[1]), G = (p, z) => { const [u, v, w] = M(p, z); return [[p[0], p[1], z], flat ? side(u, w) : side(w, v)]; };
    s.quad(G(b, z1 - ch), G(a, z1 - ch), G(a, z0 + (back ? ch : 0)), G(b, z0 + (back ? ch : 0))); }
  return s.geo();
}
// A moulded block (base, capital, step): levels [y, x0, x1, z0, z1] from bottom to top, painted by a strip whose v follows the height.
export function mould(L, at, { top = null, bottom = false, vs = null } = {}) {
  const s = new Soup(), y0 = L[0][0], y1 = L[L.length - 1][0], V = (i) => (vs ? vs[i] : (L[i][0] - y0) / (y1 - y0)), C = ([y, a, b, c, d]) => [[a, y, d], [b, y, d], [b, y, c], [a, y, c]];
  for (let i = 0; i < L.length - 1; i++) { const A = C(L[i]), B = C(L[i + 1]); for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; s.quad([A[k], at(0, V(i))], [A[j], at(1, V(i))], [B[j], at(1, V(i + 1))], [B[k], at(0, V(i + 1))]); } }
  const T = C(L[L.length - 1]), tp = top || at; if (top !== false) s.quad([T[0], tp(0, 0)], [T[1], tp(1, 0)], [T[2], tp(1, 1)], [T[3], tp(0, 1)]);
  if (bottom) { const B = C(L[0]); s.quad([B[3], at(0, 0)], [B[2], at(1, 0)], [B[1], at(1, 0.1)], [B[0], at(0, 0.1)]); }
  return s.geo(0.6);
}
// A many-sided turned piece with flat sides: profile [r, y, v], each side carries the whole strip.
export function facets(P, n, at, cos = 0.8) {
  const s = new Soup(); for (let i = 0; i < n; i++) { const a = (i - 0.5) / n * Math.PI * 2, b = (i + 0.5) / n * Math.PI * 2, Q = (g, [r, y, v], u) => [[Math.sin(g) * r, y, Math.cos(g) * r], at(u, v)];
    for (let j = 0; j < P.length - 1; j++) { const A = P[j], B = P[j + 1]; if (A[0] > 1e-4) s.tri(Q(a, A, 0), Q(b, A, 1), Q(b, B, 1)); if (B[0] > 1e-4) s.tri(Q(a, A, 0), Q(b, B, 1), Q(a, B, 0)); } }
  return s.geo(cos);
}
// A band that follows the doorway: path [[x, y], ...] with outward normals, section [[out, z, v], ...]
export function band(path, sec, at) {
  const s = new Soup(); let L = [0]; for (let i = 1; i < path.length; i++) L.push(L[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y)); const T = L[L.length - 1];
  const Q = (i, [o, z, v]) => [[path[i].x + path[i].nx * o, path[i].y + path[i].ny * o, z], at(L[i] / T, v)];
  for (let i = 0; i < path.length - 1; i++) for (let j = 0; j < sec.length - 1; j++) s.quad(Q(i, sec[j]), Q(i + 1, sec[j]), Q(i + 1, sec[j + 1]), Q(i, sec[j + 1]));
  return s.geo(0.3);
}
// The front half of an upright round bar: u runs across the visible side, so a painted vertical sheen stays where it is painted.
export function rod(r, y0, y1, at, n = 5, half = 1.75) {
  const s = new Soup(), Q = (i, v) => { const a = (i / n * 2 - 1) * half; return [[Math.sin(a) * r, y0 + (y1 - y0) * v, Math.cos(a) * r], at(i / n, v)]; };
  for (let i = 0; i < n; i++) s.quad(Q(i, 0), Q(i + 1, 0), Q(i + 1, 1), Q(i, 1)); return s.geo(0.3);
}
// Round iron: the painted ball of light is picked by the direction the surface faces.
export function sheen(g, at) { const n = g.attributes.normal, u = new Float32Array(n.count * 2); for (let i = 0; i < n.count; i++) u.set(at(0.5 + n.getX(i) * 0.48, 0.5 + n.getY(i) * 0.48), i * 2); g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); return g; }
// The keystone: a tapered block with a panel sunk into both faces. Every border is a true offset of the outline, so all margins are even
// and the bevels join at the corners. One picture runs across the whole block; `T` brightens or dims each kind of face.
export function keystone(P, z0, z1, { ch, rim, step, sink, at, T }) {
  const s = new Soup(), col = [], A = inset(P, ch), B = inset(P, ch + rim), D = inset(P, ch + rim + step), y0 = P[0][1], h = P[2][1] - y0, w = P[2][0] - P[3][0];
  const face = (a, b, c, d, t, side) => { const V = (p) => [p, at(side ? (p[2] - z0) / (z1 - z0) : p[0] / w + 0.5, (p[1] - y0) / h)]; s.quad(V(a), V(b), V(c), V(d)); const k = Array.isArray(t[0]) ? t : [t, t, t, t]; for (const i of [0, 1, 2, 0, 2, 3]) col.push(...k[i]); };
  for (const [z, d] of [[z1, 1], [z0, -1]]) { const O = (p, k) => [p[0], p[1], z - d * k], F = (a, b, c, e, t) => (d > 0 ? face(a, b, c, e, t) : face(b, a, e, c, Array.isArray(t[0]) ? [t[1], t[0], t[3], t[2]] : t));
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; F(O(P[i], ch), O(P[j], ch), O(A[j], 0), O(A[i], 0), T.edge[i]); F(O(A[i], 0), O(A[j], 0), O(B[j], 0), O(B[i], 0), T.rim); F(O(B[i], 0), O(B[j], 0), O(D[j], sink), O(D[i], sink), T.step[i]); }
    F(O(D[0], sink), O(D[1], sink), O(D[2], sink), O(D[3], sink), [T.low, T.low, T.high, T.high]); }
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; face([...P[j], z1 - ch], [...P[i], z1 - ch], [...P[i], z0 + ch], [...P[j], z0 + ch], T.side[i], true); }
  const g = s.geo(0.9); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
}
// ---------------------------------------------------------------- stone
const LIGHT = '#fff8e2', FACE = '#fde6b8', LOW = '#f2cb98', SHADE = '#b98873', JOINT = '#7f564e';
const soft = (g, px, fn) => { g.save(); g.filter = `blur(${px}px)`; fn(); g.restore(); };
// one dressed block: lit top edge, rosy lower edge, two or three broad chisel strokes, sometimes a chipped corner
function block(g, x, y, w, h, { chip = 0, strokes = 0, base = FACE, low = LOW, e = 5, joint = JOINT } = {}) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  const q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, css(blend(base, LIGHT, 0.5))); q.addColorStop(0.45, base); q.addColorStop(1, low); g.fillStyle = q; g.fillRect(x, y, w, h);
  // broad matt tool marks: flat dabs a shade warmer or paler than the face, lying nearly level, so stone never looks polished
  const T = [[[0.34, 0.36, 0.24, 1], [0.66, 0.66, 0.26, 0]], [[0.62, 0.34, 0.26, 0], [0.32, 0.62, 0.2, 1]], [[0.3, 0.6, 0.22, 0], [0.7, 0.42, 0.2, 1]], [[0.4, 0.3, 0.2, 0], [0.6, 0.7, 0.27, 1]]][strokes];
  soft(g, 2.4, () => { for (const [a, b, r, l] of T) { g.fillStyle = l ? 'rgba(255,246,218,0.42)' : 'rgba(226,170,122,0.17)'; const X = x + a * w, Y = y + b * h, R = r * w, H = h * 0.1; g.beginPath(); g.moveTo(X - R, Y + H * 0.4); g.lineTo(X - R * 0.55, Y - H); g.lineTo(X + R * 0.3, Y - H * 0.75); g.lineTo(X + R, Y - H * 0.1); g.lineTo(X + R * 0.5, Y + H * 0.9); g.lineTo(X - R * 0.4, Y + H); g.closePath(); g.fill(); } });
  // edges: thin light above and left, hue-shifted shade below and right, then the joint
  soft(g, 1.6, () => { g.fillStyle = 'rgba(204,146,116,0.7)'; g.fillRect(x - 4, y + h - e * 1.7, w + 8, e * 2); g.fillRect(x + w - e * 1.4, y - 4, e * 2, h + 8); });
  soft(g, 0.8, () => { g.fillStyle = '#fffbe8'; g.fillRect(x + 3, y + 3, w - 8, e * 0.8); g.fillRect(x + 3, y + 3, e * 0.7, h - 10); });
  if (chip) { const [cx, cy, sx, sy] = [[x, y, 1, 1], [x + w, y, -1, 1], [x + w, y + h, -1, -1], [x, y + h, 1, -1]][chip - 1], k = Math.min(w, h) * 0.2; g.fillStyle = '#cf9f80'; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + sx * k * 1.5, cy); g.lineTo(cx + sx * k * 0.9, cy + sy * k * 0.55); g.lineTo(cx + sx * k * 0.35, cy + sy * k); g.lineTo(cx, cy + sy * k * 1.1); g.fill(); g.strokeStyle = '#fff6da'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(cx + sx * k * 1.5, cy + sy); g.lineTo(cx + sx * k * 0.9, cy + sy * k * 0.6); g.lineTo(cx + sx * k * 0.38, cy + sy * k * 1.05); g.stroke(); }
  g.strokeStyle = joint; g.lineWidth = 3; g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); g.restore();
}
export const ST = { block: [cell(256, 0, 128, 128), cell(384, 0, 128, 128), cell(256, 128, 128, 128), cell(384, 128, 128, 128)], wall: cell(0, 0, 256, 256), step: cell(0, 256, 512, 48), floor: cell(0, 304, 320, 208), cap: cell(320, 304, 192, 80), base: cell(320, 384, 192, 64), plain: cell(320, 448, 128, 64) };
export const stoneTex = () => paint('progress_door:stone', S, S, 0, (g) => {
  g.fillStyle = JOINT; g.fillRect(0, 0, S, S);
  // back wall: seven courses in a running bond, a little deeper in colour than the frame
  const W = [[0.42, 0.58], [0.26, 0.44, 0.3], [0.5, 0.5], [0.3, 0.38, 0.32], [0.56, 0.44], [0.24, 0.46, 0.3]]; let k = 0; W.forEach((r, j) => { let x = 0; const y0 = Math.round(j * 256 / 6), y1 = Math.round((j + 1) * 256 / 6); for (const w of r) { block(g, x * 256, y0, w * 256, y1 - y0, { strokes: k % 4, base: ['#f3d6a6', '#f7dcae', '#ecc99a'][k % 3], low: '#e0b289', e: 3, joint: '#b0826c', chip: k === 4 ? 2 : k === 9 ? 4 : 0 }); x += w; k++; } });
  [[256, 0, 0, 0], [384, 0, 2, 1], [256, 128, 0, 2], [384, 128, 4, 3]].forEach(([x, y, chip, strokes]) => block(g, x, y, 128, 128, { chip, strokes }));
  // step fronts
  let x = 0; [0.2, 0.17, 0.26, 0.17, 0.2].forEach((w, i) => { block(g, x * 512, 256, w * 512, 48, { strokes: i % 4, base: '#e4c194', low: '#c8967a', e: 4 }); x += w; });
  // paving on the plinth: a big slab in the middle, smaller ones round it
  for (const [i, [a, b, w, h]] of [[0, 0, 70, 104], [0, 104, 70, 104], [70, 0, 180, 70], [70, 70, 90, 138], [160, 70, 90, 138], [250, 0, 70, 104], [250, 104, 70, 104]].entries()) block(g, a, 304 + b, w, h, { strokes: i % 4, base: '#e8cb9e', low: '#dcb58c', e: 3 });
  // capital: astragal, hollow in shade, thick lit abacus
  const strip = (x, y, w, h, st) => { const q = g.createLinearGradient(0, y + h, 0, y); for (const [t, c] of st) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(125,88,80,0.55)'; g.fillRect(x, y, 2, h); g.fillRect(x + w - 2, y, 2, h); };
  strip(320, 304, 192, 80, [[0, '#a87866'], [0.05, '#e8c59a'], [0.17, '#fff0cc'], [0.24, '#c58f78'], [0.3, '#a87468'], [0.46, '#cf9f82'], [0.58, '#a06f66'], [0.62, '#d9ae86'], [0.7, '#e9c898'], [0.9, '#f0d5a6'], [0.94, '#fff8e0'], [1, '#fffbe8']]);
  strip(320, 384, 192, 64, [[0, '#b07c6c'], [0.12, '#dcae88'], [0.6, '#eccb9c'], [0.66, '#fff6da'], [0.72, '#e8c59a'], [0.86, '#d6a884'], [1, '#fff2d0']]);
  block(g, 320, 448, 128, 64, { strokes: 1, base: '#e9cc9f', low: '#e2bd92', e: 3 });
}, { repeat: false });
// ---------------------------------------------------------------- the level's colour
// l: -1 dark .. 1 light, h: hue turn. Dark leans toward violet, light toward warm white.
export const shade = (c, l) => { const h = { h: 0, s: 0, l: 0 }, k = new THREE.Color(c); k.getHSL(h, THREE.SRGBColorSpace); if (l < 0) { const d = ((0.77 - h.h + 1.5) % 1) - 0.5; k.setHSL((h.h + d * 0.4 * -l + 1) % 1, clamp(h.s * (1 - 0.72 * -l)), h.l * (1 + l * 0.8), THREE.SRGBColorSpace); return k.getHex(); } return blend(k.getHex(), 0xfff4e6, l); };
export const CO = { rug: cell(0, 0, 128, 256, 256), key: cell(128, 0, 128, 128, 256), frame: cell(128, 128, 128, 32, 256), plain: cell(132, 170, 24, 24, 256) };
export const colourTex = (c) => paint('progress_door:colour:' + c.toString(16), 256, 256, 0, (g) => {
  const d = (l) => css(shade(c, l)); g.fillStyle = d(0); g.fillRect(0, 0, 256, 256);
  // carpet: dark selvedge, cream line, calm field with a wide soft nap; its far end runs into the light of the doorway
  g.fillStyle = d(-0.42); g.fillRect(0, 0, 128, 256); g.fillStyle = '#ffe9b0'; g.fillRect(10, 0, 108, 246); g.fillStyle = d(-0.3); g.fillRect(17, 0, 94, 239);
  let q = g.createLinearGradient(19, 0, 109, 0); q.addColorStop(0, d(-0.16)); q.addColorStop(0.5, d(0.1)); q.addColorStop(1, d(-0.16)); g.fillStyle = q; g.fillRect(19, 0, 90, 237);
  q = g.createLinearGradient(0, 0, 0, 96); q.addColorStop(0, css(shade(c, 0.85), 0.95)); q.addColorStop(0.3, css(shade(c, 0.7), 0.5)); q.addColorStop(1, css(shade(c, 0.6), 0)); g.fillStyle = q; g.fillRect(0, 0, 128, 96);
  // keystone: polished stone. Deep body, soft clouds of a lighter tone inside it, one broad vein and a faint band of reflected sky
  g.save(); g.beginPath(); g.rect(128, 0, 128, 128); g.clip(); q = g.createLinearGradient(140, 0, 190, 128); q.addColorStop(0, d(0.18)); q.addColorStop(0.55, d(-0.04)); q.addColorStop(1, d(-0.28)); g.fillStyle = q; g.fillRect(128, 0, 128, 128);
  for (const [x, y, r, l, a] of [[156, 98, 34, 0.36, 0.6], [232, 34, 36, 0.3, 0.5], [214, 106, 28, -0.42, 0.5], [150, 40, 26, -0.34, 0.45]]) { q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, css(shade(c, l), a)); q.addColorStop(1, css(shade(c, l), 0)); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
  const vein = (l, a, P) => { g.fillStyle = css(shade(c, l), a); g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.fill(); }; // a vein is a sliver that swells and thins, never a line
  g.filter = 'blur(1.4px)'; vein(0.55, 0.5, [[120, 74], [150, 82], [178, 66], [210, 60], [262, 34], [262, 48], [214, 72], [184, 80], [156, 97], [120, 92]]); vein(-0.5, 0.4, [[120, 92], [156, 97], [184, 80], [214, 72], [186, 90], [158, 108], [120, 102]]);
  g.filter = 'blur(4px)'; g.fillStyle = 'rgba(240,242,255,0.16)'; g.beginPath(); g.moveTo(172, -8); g.lineTo(206, -8); g.lineTo(156, 136); g.lineTo(122, 136); g.fill(); g.restore();
  // inner frame: v follows the section from the stone to the light
  q = g.createLinearGradient(0, 160, 0, 128); for (const [t, l] of [[0, -0.6], [0.12, -0.35], [0.2, 0.55], [0.3, 0.1], [0.62, -0.1], [0.68, 0.6], [0.76, 0], [1, -0.35]]) q.addColorStop(t, d(l)); g.fillStyle = q; g.fillRect(128, 128, 128, 32);
}, { repeat: false });
// ---------------------------------------------------------------- the view through the door
// A bank of cloud from [x, y, r] puffs: one clean scalloped outline over one flat body. The light is painted by distance from the outline,
// so it is equally wide everywhere and simply turns the corner in the valleys. `wrap`: the bank tiles from left to right.
function bank(g, w, h, puffs, [top, mid, body, foot], wrap = false, band = 20) {
  const Y = (x) => { let y = h; for (const [a, b, r] of puffs) for (const o of wrap ? [-w, 0, w] : [0]) { const e = r * r - (x - a - o) ** 2; if (e > 0) y = Math.min(y, b - Math.sqrt(e)); } return y; }, T = []; for (let x = -band - 1; x <= w + band + 1; x++) T.push(Y(x + 0.5));
  const c = document.createElement('canvas'); c.width = w; c.height = h; const k = c.getContext('2d'), I = k.createImageData(w, h), C = [top, mid, body, foot].map((q) => { const n = new THREE.Color(q).getHex(); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }), hi = Math.min(...T), S = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  for (let x = 0; x < w; x++) for (let y = Math.max(0, Math.floor(hi) - 2); y < h; y++) { const at = y + 0.5, i = x + band + 1; if (at < T[i] - 3) continue; let d = band * band;
    for (let j = i - band; j < i + band; j++) { const dx = T[j + 1] - T[j], px = i - j, py = at - T[j], t = clamp((px + py * dx) / (1 + dx * dx)); d = Math.min(d, (px - t) ** 2 + (py - dx * t) ** 2); }
    d = Math.sqrt(d) * (at < T[i] ? -1 : 1); const e = (y * w + x) * 4, u = S(2.5, band * 0.42, d), v = S(band * 0.3, band, d), f = S(hi + (h - hi) * 0.25, h, y); for (let n = 0; n < 3; n++) I.data[e + n] = lerp3(C[0][n], C[1][n], C[2][n], C[3][n], u, v, f); I.data[e + 3] = clamp(d + 0.5) * 255; }
  k.putImageData(I, 0, 0); g.drawImage(c, 0, 0);
}
const lerp3 = (a, b, c, d, u, v, f) => { const x = a + (b - a) * u, y = x + (c - x) * v; return y + (d - y) * f; };
const hex = (c) => '#' + new THREE.Color(c).getHexString();
export const SUN = 1.52, VIEW_H = 3.71; // height of the sun over the ground, and of the whole picture
export const viewTex = (c) => paint('progress_door:view:' + c.toString(16), 256, 384, 0, (g, w, h) => {
  const d = (l) => hex(shade(c, l)), sy = (1 - (SUN - 0.18) / VIEW_H) * h; let q = g.createLinearGradient(0, 0, 0, h); for (const [t, l] of [[0, -0.46], [0.2, -0.26], [0.42, -0.02], [0.56, 0.16], [0.7, 0.42], [1, 0.5]]) q.addColorStop(t, d(l)); g.fillStyle = q; g.fillRect(0, 0, w, h);
  q = g.createRadialGradient(128, sy, 0, 128, sy, 150); q.addColorStop(0, 'rgba(255,226,180,0.7)'); q.addColorStop(0.3, 'rgba(255,226,190,0.4)'); q.addColorStop(1, 'rgba(255,226,210,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.fillStyle = '#fffdf0'; g.beginPath(); g.arc(128, sy, 34, 0, 7); g.fill();
  // two still banks open like a gateway round the sun
  bank(g, w, h, [[-8, 270, 46], [56, 292, 32], [102, 314, 24], [264, 266, 48], [198, 292, 34], [154, 314, 24], [128, 330, 26]], [d(0.98), d(0.86), d(0.72), d(0.55)]);
  bank(g, w, h, [[-4, 336, 44], [62, 344, 36], [124, 350, 32], [188, 344, 36], [256, 334, 46]], [d(0.9), d(0.62), d(0.42), d(0.2)]);
}, { repeat: false });
// Both moving layers: 3 m long, 0.75 m high. The empty part keeps a trace of white so its edge never filters to grey.
const drift = (key, c, puffs, L) => { const t = paint(`progress_door:${key}:` + c.toString(16), 512, 128, 0, (g, w, h) => { g.fillStyle = 'rgba(255,255,255,0.004)'; g.fillRect(0, 0, w, h); bank(g, w, h, puffs, L.map((l) => hex(shade(c, l))), true); }, { repeat: false }); if (t) t.wrapS = THREE.RepeatWrapping; return t; };
export const cloudTex1 = (c) => drift('clouds1', c, [[40, 66, 56], [118, 78, 40], [196, 70, 52], [288, 74, 48], [360, 80, 38], [434, 68, 54], [500, 82, 34]], [0.94, 0.66, 0.46, 0.28]);
export const cloudTex2 = (c) => drift('clouds2', c, [[20, 98, 58], [104, 104, 46], [176, 98, 50], [268, 96, 62], [350, 106, 40], [418, 98, 54], [476, 108, 36]], [0.88, 0.42, 0.16, -0.1]);
// halo of the sun (left; it fades toward the clouds, which stand in front of it) and one four-pointed star (right)
export const lightTex = () => paint('progress_door:light', 256, 128, 0, (g) => {
  let q = g.createRadialGradient(64, 64, 0, 64, 64, 62); for (const [t, c] of [[0, '255,248,222,0.95'], [0.36, '255,240,196,0.85'], [0.5, '255,230,180,0.55'], [0.8, '255,216,184,0.36'], [0.97, '255,212,190,0.04'], [1, '255,212,190,0']]) q.addColorStop(t, `rgba(${c})`); g.fillStyle = q; g.fillRect(0, 0, 128, 128);
  g.globalCompositeOperation = 'destination-in'; q = g.createLinearGradient(0, 58, 0, 92); q.addColorStop(0, '#000'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 256, 128); g.globalCompositeOperation = 'source-over';
  q = g.createRadialGradient(192, 64, 0, 192, 64, 44); q.addColorStop(0, 'rgba(255,244,220,0.5)'); q.addColorStop(1, 'rgba(255,244,220,0)'); g.fillStyle = q; g.fillRect(130, 0, 126, 128);
  g.fillStyle = '#fffdf2'; g.beginPath(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, b = a + Math.PI / 4; if (!i) g.moveTo(192, 64 - 58); const e = a + Math.PI / 2; g.quadraticCurveTo(192 + Math.sin(b) * 9, 64 - Math.cos(b) * 9, 192 + Math.sin(e) * 58, 64 - Math.cos(e) * 58); } g.fill();
}, { repeat: false });
export const LI = { halo: cell(0, 0, 128, 128, 256, 128), star: cell(130, 0, 124, 128, 256, 128) };
let LM; export const lightMat = () => LM || (LM = new THREE.MeshBasicMaterial({ map: lightTex(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
// ---------------------------------------------------------------- gold: lanterns, padlock, star
export const GO = { lit: cell(0, 0, 64, 128, 256), out: cell(64, 0, 64, 128, 256), lock: cell(128, 0, 128, 128, 256), side: cell(128, 128, 64, 64, 256), star: cell(192, 128, 64, 64, 256) };
export const FE = { rod: cell(0, 128, 48, 128, 256), strap: cell(48, 128, 80, 40, 256), socket: cell(48, 168, 80, 16, 256), ball: cell(48, 184, 72, 72, 256) }; // iron, on the same sheet
export const goldTex = () => paint('progress_door:gold', 256, 256, 0, (g) => {
  const metal = (x, y, w, h) => { const q = g.createLinearGradient(0, y, 0, y + h); for (const [t, c] of [[0, '#fff3a8'], [0.3, '#ffd23c'], [0.52, '#f0a51e'], [0.58, '#c9751c'], [0.74, '#f2ac28'], [1, '#ffdf66']]) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(x, y, w, h); };
  metal(0, 0, 256, 256);
  // lantern strip, top to bottom: finial and roof 0..0.42, glass 0.42..0.84, foot. The frame is a deep old gold so the panes stand out
  const brass = (x, y, w, h) => { const q = g.createLinearGradient(0, y, 0, y + h); for (const [t, c] of [[0, '#ffdc66'], [0.35, '#f0ae2c'], [0.7, '#c87a1e'], [1, '#a85a1c']]) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(x, y, w, h); };
  for (const [x, st] of [[0, [[0, '#ffffff'], [0.42, '#fffbe2'], [0.7, '#ffd873'], [1, '#ff9124']]], [64, [[0, '#56618c'], [0.5, '#454e78'], [1, '#2f3459']]]]) { brass(x, 0, 64, 22); brass(x, 22, 64, 32); g.fillStyle = '#8f4a1c'; g.fillRect(x, 20, 64, 3); g.fillRect(x, 50, 64, 57); brass(x, 107, 64, 21); g.fillStyle = '#d8902a'; g.fillRect(x, 54, 5, 53); g.fillRect(x + 59, 54, 5, 53);
    const q = g.createRadialGradient(x + 32, 82, 2, x + 32, 82, 33); for (const [t, c] of st) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(x + 8, 57, 48, 47); if (x) { g.fillStyle = 'rgba(170,184,226,0.35)'; g.beginPath(); g.moveTo(x + 14, 57); g.lineTo(x + 28, 57); g.lineTo(x + 14, 86); g.fill(); } }
  // iron: an upright bar (u across it, one soft stripe of light), a flat strap, the dark hole it enters, and a ball of light for round parts
  let r = g.createLinearGradient(0, 0, 48, 0); for (const [t, c] of [[0, '#23284a'], [0.18, '#434c74'], [0.33, '#c3cfee'], [0.42, '#b4c0e4'], [0.58, '#4d567f'], [0.84, '#262b4d'], [1, '#4a5380']]) r.addColorStop(t, c); g.fillStyle = r; g.fillRect(0, 128, 48, 128);
  r = g.createLinearGradient(0, 128, 0, 256); for (const [t, a] of [[0, 0.85], [0.2, 0.2], [0.4, 0], [0.72, 0], [1, 0.8]]) r.addColorStop(t, `rgba(34,32,62,${a})`); g.fillStyle = r; g.fillRect(0, 128, 48, 128);
  r = g.createLinearGradient(0, 128, 0, 168); for (const [t, c] of [[0, '#a9b6dc'], [0.26, '#97a4cd'], [0.5, '#56618b'], [0.82, '#363d63'], [1, '#262b4d']]) r.addColorStop(t, c); g.fillStyle = r; g.fillRect(48, 128, 80, 40);
  r = g.createLinearGradient(48, 0, 128, 0); for (const [t, a] of [[0, 0.75], [0.16, 0], [0.84, 0], [1, 0.75]]) r.addColorStop(t, `rgba(34,32,62,${a})`); g.fillStyle = r; g.fillRect(48, 128, 80, 40);
  g.fillStyle = '#3b2733'; g.fillRect(48, 168, 80, 16);
  r = g.createRadialGradient(74, 208, 2, 84, 220, 44); for (const [t, c] of [[0, '#e4ebff'], [0.25, '#a9b6da'], [0.55, '#5d6890'], [0.85, '#32385c'], [1, '#454d78']]) r.addColorStop(t, c); g.fillStyle = r; g.fillRect(48, 184, 80, 72);
  // padlock face: raised rim, inset plate, keyhole
  metal(128, 0, 128, 128); g.lineJoin = 'round'; g.strokeStyle = '#b5651c'; g.lineWidth = 5; g.strokeRect(143, 15, 98, 98); g.strokeStyle = '#fff3a8'; g.lineWidth = 2.5; g.strokeRect(147, 19, 91, 91);
  g.fillStyle = '#ffe06a'; g.beginPath(); g.arc(192, 62, 26, 0, 7); g.fill(); g.strokeStyle = '#b5651c'; g.lineWidth = 3; g.stroke(); g.fillStyle = '#4a2f3e'; g.beginPath(); g.arc(192, 55, 10, 0, 7); g.fill(); g.beginPath(); g.moveTo(188, 58); g.lineTo(196, 58); g.lineTo(200, 80); g.lineTo(184, 80); g.fill();
  const q = g.createLinearGradient(192, 128, 256, 192); q.addColorStop(0, '#fff6b8'); q.addColorStop(0.5, '#ffd23c'); q.addColorStop(1, '#f0a020'); g.fillStyle = q; g.fillRect(192, 128, 64, 64);
}, { repeat: false });
