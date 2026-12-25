// The Forest style's paintings: cushion moss, dark forest earth (for Stepped), layered leaf mould (for Strata) and root bark.
// All tile, and carry fine detail only: the broad tint comes from world noise in the shader (terrainMaterial.js).
import * as THREE from 'three';
import { canvas, rng, soften } from '../terrainPaint.js';
const css = (c, a = 1) => `rgba(${(c.r * 255) | 0},${(c.g * 255) | 0},${(c.b * 255) | 0},${a})`;
const paint = (hex) => { const c = new THREE.Color(); c.setStyle(hex, THREE.LinearSRGBColorSpace); return c; }; // plain sRGB numbers, for the canvas

// Moss: a plush of very short strokes over soft swells of uneven size. The swells run into one another (no outline round any of them), light
// and yellower on their crowns, deep and cooler between. No light from one side: the ground is sampled turned as well as straight.
export const MOSS = { base: '#2ea83c', deep: '#1c8c47', crown: '#86cf3c', swells: 46, r: [36, 92], strokes: 30000 };
export function moss(o = MOSS) {
  return canvas(512, 512, (g, S) => {
    const R = rng(17), deep = paint(o.deep), base = paint(o.base), crown = paint(o.crown), tmp = new THREE.Color(), N = 128, H = new Float32Array(N * N), wrap = (d) => d - S * Math.round(d / S);
    const list = Array.from({ length: o.swells }, () => ({ x: R() * S, y: R() * S, r: o.r[0] + (o.r[1] - o.r[0]) * R() * R(), k: 0.55 + 0.45 * R(), a: R() * 6.28, q: 2 + (R() * 3 | 0) }));
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let sum = 0; for (const c of list) { const x = wrap(i * S / N - c.x), y = wrap(j * S / N - c.y), d = Math.hypot(x, y) / (c.r * (1 + 0.13 * Math.sin(Math.atan2(y, x) * c.q + c.a))); if (d < 1) sum += Math.pow(c.k * Math.pow(1 - d * d, 0.7), 4); } H[j * N + i] = Math.pow(sum, 0.25); } // a soft "highest of them"
    const at = (x, y) => { const u = ((x / S * N) % N + N) % N, v = ((y / S * N) % N + N) % N, i = u | 0, j = v | 0, a = u - i, b = v - j, q = (m, n) => H[(n % N) * N + (m % N)]; return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b; };
    g.fillStyle = css(tmp.copy(deep).lerp(base, 0.6)); g.fillRect(0, 0, S, S); g.lineCap = 'round';
    for (let k = 0; k < o.strokes; k++) { const x = R() * S, y = R() * S, h = at(x, y), a = R() * 6.2832, l = 3 + R() * 5, j = (R() - 0.5) * 0.17;
      tmp.copy(deep).lerp(base, Math.min(1, 0.38 + h * 1.15)); if (h > 0.2) tmp.lerp(crown, Math.min(0.32, (h - 0.2) * 0.42)); tmp.setRGB(...[tmp.r + j, tmp.g + j, tmp.b + j * 0.6].map((v) => Math.min(1, Math.max(0, v))));
      g.strokeStyle = css(tmp, 0.6); g.lineWidth = 1.3 + R() * 1.1; const dx = Math.cos(a) * l, dy = Math.sin(a) * l; for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { const X = x + ox, Y = y + oy; if (X < -10 || X > S + 10 || Y < -10 || Y > S + 10) continue; g.beginPath(); g.moveTo(X, Y); g.lineTo(X + dx, Y + dy); g.stroke(); } }
    soften(g, S, S, 0.6);
  });
}
// Stepped earth: a quiet, slightly crumbly loam. White changes nothing: each layer brings its own colour.
export function loam() {
  return canvas(256, 256, (g, S) => {
    const R = rng(71); g.fillStyle = '#f4f0ee'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 150; i++) { const x = R() * S, y = R() * S, w = 9 + R() * 16, h = 6 + R() * 9, up = R() < 0.5; g.fillStyle = up ? 'rgba(255,255,255,0.4)' : 'rgba(140,112,120,0.07)'; for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { g.beginPath(); g.ellipse(x + ox, y + oy, w, h, (R() - 0.5) * 0.1, 0, 6.2832); g.fill(); } }
    soften(g, S, S, 1.6);
  });
}
export const LOAM_LAYERS = [ // [thickness m, inset m, colour], as in the meadow: few thick layers, close tones
  [1.55, 0.0, '#96603c'], [1.05, 0.1, '#a56e46'], [1.95, 0.03, '#8a563a'], [1.25, 0.12, '#9e6842'], [1.75, 0.05, '#915b3c'],
];
// Strata: leaf mould over clay: gently sagging bands, dark and red-brown, with a thin pale one now and then. plain: the same bands, level.
export const MOULD = '#96603c';
export function mould(plain = false) {
  return canvas(plain ? 8 : 256, 1024, (g, S, H) => {
    const R = rng(83), tones = ['#9a633d', '#8b573a', '#a26b43', '#855238', '#935d3b', '#a97248']; let y = 0, prev = -1; const bands = []; while (y < H) { const h = 14 + R() * 30; bands.push([y, h]); y += h; } const sc = H / y;
    g.fillStyle = MOULD; g.fillRect(0, 0, S, H);
    bands.forEach(([y0, h], i) => { let c; do { c = (R() * tones.length) | 0; } while (c === prev || (i === bands.length - 1 && c === bands[0].c)); prev = bands[i].c = c; const ph = R() * 6.28, p2 = R() * 6.28, amp = 1.6 + R() * 2.4, Y = y0 * sc; g.fillStyle = tones[c];
      if (plain) { g.fillRect(0, Y, S, h * sc + 2); return; } for (const oy of [0, -H]) { g.beginPath(); g.moveTo(0, Y + oy + h * sc + 8); for (let x = 0; x <= S; x += 4) g.lineTo(x, Y + oy + (Math.sin(x / S * 6.2832 + ph) + 0.5 * Math.sin(x / S * 12.566 + p2)) * amp); g.lineTo(S, Y + oy + h * sc + 8); g.closePath(); g.fill(); } });
    if (!plain) for (let i = 0; i < 420; i++) { const x = R() * S, yy = R() * H, l = 10 + R() * 34; g.strokeStyle = R() < 0.5 ? 'rgba(214,160,116,0.13)' : 'rgba(52,26,24,0.14)'; g.lineWidth = 1.2 + R(); for (const ox of [-S, 0, S]) { g.beginPath(); g.moveTo(x + ox, yy); g.quadraticCurveTo(x + ox + l / 2, yy + 1.5, x + ox + l, yy); g.stroke(); } }
    soften(g, S, H, 1.1);
  });
}
// Root bark: long soft grooves that run with the root (v)
export const BARK = '#c08a56';
export function bark() {
  return canvas(128, 256, (g, S, H) => {
    const R = rng(97); g.fillStyle = BARK; g.fillRect(0, 0, S, H);
    for (let i = 0; i < 34; i++) { const x = R() * S, y = R() * H, l = 50 + R() * 90, dark = R() < 0.6; g.strokeStyle = dark ? 'rgba(98,56,34,0.42)' : 'rgba(214,164,112,0.36)'; g.lineWidth = 2 + R() * 4; g.lineCap = 'round'; for (const ox of [-S, 0, S]) for (const oy of [-H, 0, H]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + 5, y + oy + l / 2, x + ox, y + oy + l); g.stroke(); } }
    soften(g, S, H, 1.2);
  });
}
