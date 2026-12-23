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
// ---------------------------------------------------------------- stone
const LIGHT = '#fff8e2', FACE = '#fde6b8', LOW = '#f2cb98', SHADE = '#b98873', JOINT = '#94695c';
const soft = (g, px, fn) => { g.save(); g.filter = `blur(${px}px)`; fn(); g.restore(); };
// one dressed block: lit top edge, rosy lower edge, two or three broad chisel strokes, sometimes a chipped corner
function block(g, x, y, w, h, { chip = 0, strokes = 0, base = FACE, low = LOW, e = 5, joint = JOINT } = {}) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  const q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, css(blend(base, LIGHT, 0.5))); q.addColorStop(0.45, base); q.addColorStop(1, low); g.fillStyle = q; g.fillRect(x, y, w, h);
  // broad matt tool marks: flat dabs a shade warmer or paler than the face, lying nearly level, so stone never looks polished
  const T = [[[0.34, 0.36, 0.24, 1], [0.66, 0.66, 0.26, 0]], [[0.62, 0.34, 0.26, 0], [0.32, 0.62, 0.2, 1]], [[0.3, 0.6, 0.22, 0], [0.7, 0.42, 0.2, 1]], [[0.4, 0.3, 0.2, 0], [0.6, 0.7, 0.27, 1]]][strokes];
  soft(g, 1.5, () => { for (const [a, b, r, l] of T) { g.fillStyle = l ? 'rgba(255,246,218,0.5)' : 'rgba(226,170,122,0.22)'; const X = x + a * w, Y = y + b * h, R = r * w, H = h * 0.1; g.beginPath(); g.moveTo(X - R, Y + H * 0.4); g.lineTo(X - R * 0.55, Y - H); g.lineTo(X + R * 0.3, Y - H * 0.75); g.lineTo(X + R, Y - H * 0.1); g.lineTo(X + R * 0.5, Y + H * 0.9); g.lineTo(X - R * 0.4, Y + H); g.closePath(); g.fill(); } });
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
  // carpet: dark selvedge, cream line, calm field with a wide soft nap
  g.fillStyle = d(-0.42); g.fillRect(0, 0, 128, 256); g.fillStyle = '#ffe9b0'; g.fillRect(11, 0, 106, 245); g.fillStyle = d(-0.34); g.fillRect(16, 0, 96, 240);
  let q = g.createLinearGradient(18, 0, 110, 0); q.addColorStop(0, d(-0.14)); q.addColorStop(0.5, d(0.1)); q.addColorStop(1, d(-0.14)); g.fillStyle = q; g.fillRect(19, 0, 90, 237);
  g.save(); g.beginPath(); g.rect(19, 0, 90, 237); g.clip(); g.filter = 'blur(1.2px)'; for (let y = 6; y < 240; y += 14) { g.fillStyle = 'rgba(255,255,255,0.09)'; g.fillRect(19, y, 90, 6); } g.restore();
  q = g.createLinearGradient(0, 0, 0, 90); q.addColorStop(0, css(shade(c, -0.7), 0.75)); q.addColorStop(1, css(shade(c, -0.7), 0)); g.fillStyle = q; g.fillRect(0, 0, 128, 90);
  // keystone: a cut and polished block
  q = g.createLinearGradient(128, 0, 200, 128); q.addColorStop(0, d(0.42)); q.addColorStop(0.42, d(0.12)); q.addColorStop(0.43, d(0)); q.addColorStop(1, d(-0.3)); g.fillStyle = q; g.fillRect(128, 0, 128, 128);
  g.strokeStyle = d(-0.55); g.lineWidth = 3; g.strokeRect(129, 1, 126, 126); g.save(); g.filter = 'blur(1px)'; g.fillStyle = d(0.75); g.fillRect(133, 5, 116, 5); g.fillRect(133, 5, 4, 112); g.restore();
  // its sunk panel: a dark line on the lit side, a light one opposite
  g.lineWidth = 4; g.strokeStyle = d(-0.35); g.strokeRect(157, 29, 70, 68); q = g.createLinearGradient(157, 29, 227, 97); q.addColorStop(0, d(-0.12)); q.addColorStop(1, d(0.3)); g.fillStyle = q; g.fillRect(159, 31, 66, 64); g.strokeStyle = d(0.7); g.lineWidth = 3; g.beginPath(); g.moveTo(228, 30); g.lineTo(228, 98); g.lineTo(158, 98); g.stroke();
  // inner frame: v follows the section from the stone to the light
  q = g.createLinearGradient(0, 160, 0, 128); for (const [t, l] of [[0, -0.6], [0.12, -0.35], [0.2, 0.55], [0.3, 0.1], [0.62, -0.1], [0.68, 0.6], [0.76, 0], [1, -0.35]]) q.addColorStop(t, d(l)); g.fillStyle = q; g.fillRect(128, 128, 128, 32);
}, { repeat: false });
// ---------------------------------------------------------------- the view through the door
// clouds: [x, y, r] puffs share one flat-lit body; the top edge is light, the foot melts into the next layer
function bank(g, w, h, puffs, top, body, foot, y0, y1, wrap = false) {
  const path = (dy) => { g.beginPath(); for (const o of wrap ? [-w, 0, w] : [0]) for (const [x, y, r] of puffs) { g.moveTo(x + o + r, y + dy); g.arc(x + o, y + dy, r, 0, 7); } const m = Math.max(...puffs.map((p) => p[1])); g.rect(-2, m + dy, w + 4, h - m + 4); };
  g.fillStyle = top; path(0); g.fill(); const c = document.createElement('canvas'); c.width = w; c.height = h; const k = c.getContext('2d'), q = k.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, body); q.addColorStop(1, foot); k.fillStyle = q; k.fillRect(0, 0, w, h);
  k.globalCompositeOperation = 'destination-in'; const e = document.createElement('canvas'); e.width = w; e.height = h; const f = e.getContext('2d'); f.filter = 'blur(2.5px)'; f.beginPath(); for (const o of wrap ? [-w, 0, w] : [0]) for (const [x, y, r] of puffs) { f.moveTo(x + o + r, y + 7); f.arc(x + o, y + 7, r - 1, 0, 7); } f.rect(-20, Math.max(...puffs.map((p) => p[1])) + 7, w + 40, h); f.fill(); k.drawImage(e, 0, 0);
  g.save(); g.globalCompositeOperation = 'source-atop'; g.drawImage(c, 0, 0); g.restore();
}
export const viewTex = (c) => paint('progress_door:view:' + c.toString(16), 256, 384, 0, (g, w, h) => {
  const d = (l) => css(shade(c, l)); let q = g.createLinearGradient(0, 0, 0, h); for (const [t, l] of [[0, -0.46], [0.2, -0.26], [0.4, 0.04], [0.58, 0.42], [0.7, 0.8], [1, 0.9]]) q.addColorStop(t, d(l)); g.fillStyle = q; g.fillRect(0, 0, w, h);
  // light low in the middle: where the carpet leads
  q = g.createRadialGradient(128, 262, 0, 128, 262, 170); q.addColorStop(0, 'rgba(255,252,236,1)'); q.addColorStop(0.24, 'rgba(255,250,232,0.92)'); q.addColorStop(0.3, 'rgba(255,248,230,0.55)'); q.addColorStop(1, 'rgba(255,248,230,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  bank(g, w, h, [[-4, 268, 34], [38, 276, 24], [66, 290, 18], [262, 262, 36], [220, 274, 26], [190, 290, 18], [92, 300, 16], [112, 306, 12], [134, 308, 14], [160, 302, 16]], d(0.94), d(0.66), d(0.46), 236, 330);
  bank(g, w, h, [[0, 316, 30], [44, 322, 24], [84, 330, 18], [256, 312, 32], [212, 322, 25], [170, 330, 19], [106, 334, 15], [128, 338, 17], [148, 336, 15]], d(0.85), d(0.4), d(0.18), 286, 370);
}, { repeat: false });
export const cloudTex = (c) => paint('progress_door:cloud:' + c.toString(16), 256, 64, 1, (g, w, h) => { const d = (l) => css(shade(c, l)); bank(g, w, h, [[10, 34, 24], [52, 40, 18], [84, 36, 22], [128, 42, 17], [166, 32, 25], [210, 40, 19], [236, 42, 16]], d(0.8), d(0.24), d(-0.05), 10, 64, true); });
export const moteTex = () => paint('progress_door:mote', 128, 256, 1, (g, w, h) => { for (const [x, y, r, a] of [[30, 40, 7, 0.95], [88, 84, 4.5, 0.8], [52, 140, 5, 0.85], [100, 186, 7, 0.95], [22, 222, 4, 0.7]]) { const q = g.createRadialGradient(x, y, 0, x, y, r * 2.2); q.addColorStop(0, `rgba(255,250,230,${a * 0.45})`); q.addColorStop(1, 'rgba(255,250,230,0)'); g.fillStyle = q; g.fillRect(x - 20, y - 20, 40, 40); g.fillStyle = `rgba(255,252,240,${a})`; g.beginPath(); for (let i = 0; i < 8; i++) { const R = i % 2 ? r * 0.36 : r, t = i * Math.PI / 4; g.lineTo(x + Math.sin(t) * R, y + Math.cos(t) * R * 1.25); } g.fill(); } });
// ---------------------------------------------------------------- gold: lanterns, padlock, star
export const GO = { lit: cell(0, 0, 64, 128, 256), out: cell(64, 0, 64, 128, 256), lock: cell(128, 0, 128, 128, 256), side: cell(128, 128, 64, 64, 256), star: cell(192, 128, 64, 64, 256) };
export const goldTex = () => paint('progress_door:gold', 256, 256, 0, (g) => {
  const metal = (x, y, w, h) => { const q = g.createLinearGradient(0, y, 0, y + h); for (const [t, c] of [[0, '#fff3a8'], [0.3, '#ffd23c'], [0.52, '#f0a51e'], [0.58, '#c9751c'], [0.74, '#f2ac28'], [1, '#ffdf66']]) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(x, y, w, h); };
  metal(0, 0, 256, 256);
  // lantern strip, top to bottom: finial and roof 0..0.42, glass 0.42..0.84, foot
  for (const [x, a, b, c] of [[0, '#fffdf0', '#ffe48a', '#ffb02e'], [64, '#a9a2c4', '#8780a8', '#655d88']]) { metal(x, 0, 64, 22); metal(x, 22, 64, 32); g.fillStyle = '#c9751c'; g.fillRect(x, 20, 64, 3); g.fillRect(x, 50, 64, 4); metal(x, 107, 64, 21); g.fillStyle = '#b5651c'; g.fillRect(x, 54, 64, 53);
    const q = g.createRadialGradient(x + 32, 84, 2, x + 32, 82, 34); q.addColorStop(0, a); q.addColorStop(0.45, b); q.addColorStop(1, c); g.fillStyle = q; g.fillRect(x + 9, 58, 46, 45); g.fillStyle = '#ffdf66'; g.fillRect(x, 54, 5, 53); g.fillRect(x + 59, 54, 5, 53); g.fillStyle = '#fff0a0'; g.fillRect(x, 107, 64, 3); }
  // padlock face: raised rim, inset plate, keyhole
  metal(128, 0, 128, 128); g.lineJoin = 'round'; g.strokeStyle = '#b5651c'; g.lineWidth = 5; g.strokeRect(143, 15, 98, 98); g.strokeStyle = '#fff3a8'; g.lineWidth = 2.5; g.strokeRect(147, 19, 91, 91);
  g.fillStyle = '#ffe06a'; g.beginPath(); g.arc(192, 62, 26, 0, 7); g.fill(); g.strokeStyle = '#b5651c'; g.lineWidth = 3; g.stroke(); g.fillStyle = '#4a2f3e'; g.beginPath(); g.arc(192, 55, 10, 0, 7); g.fill(); g.beginPath(); g.moveTo(188, 58); g.lineTo(196, 58); g.lineTo(200, 80); g.lineTo(184, 80); g.fill();
  const q = g.createLinearGradient(192, 128, 256, 192); q.addColorStop(0, '#fff6b8'); q.addColorStop(0.5, '#ffd23c'); q.addColorStop(1, '#f0a020'); g.fillStyle = q; g.fillRect(192, 128, 64, 64);
}, { repeat: false });
