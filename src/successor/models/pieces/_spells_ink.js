// The picture on the paper scrolls: old parchment, and a rune drawn on it flat, with a brush, in one colour of ink. All of it is painted here; nothing is loaded.
//   parchment(key, ink, paper) -> canvas texture, WIDE x TALL. The flat part of the sheet is its middle FLATV, the two loops share the rest
//     paper    another colour of paper: { key, dye(hex) }, dye giving the new shade of each of the paper's own
//   hasRune(key)      key: a spell id, a school, or 'mystery'
import * as K from '../kit.js';
const { THREE, TAU, clamp, mix, sstep } = K;
export const WIDE = 384, TALL = 768, FLATV = 0.5, LOOP = 2.1, RUNE = 0.8, SQUASH = 0.78, RAGGED = 0.45; // LOOP: how much longer a loop is than its share of the picture. RUNE: the rune's size against the width of the sheet. RAGGED: how much its sides have worn away. SQUASH: a square on the sheet is this much lower in the picture

export const PAPER = '#fff1cb';
const A = { light: PAPER, dark: '#f0cf92', stain: '#d8a45e', edge: '#b97a3a', blot: 0.35, rim: 15, crease: 0.35, fade: 0.02 }; // lightly worn: w chose this over an older and an ancient one

// ---------- soft noise, 0..1, w x h values
const rng = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function noise(w, h, step, seed, octaves = 3) {
  const out = new Float32Array(w * h); let amp = 1, sum = 0; for (let o = 0; o < octaves; o++, step /= 2, amp /= 2) {
    const r = rng(seed + o * 101), gw = Math.ceil(w / step) + 2, gh = Math.ceil(h / step) + 2, g = Float32Array.from({ length: gw * gh }, r); sum += amp;
    for (let y = 0; y < h; y++) { const fy = y / step, iy = fy | 0, ty = sstep(0, 1, fy - iy); for (let x = 0; x < w; x++) { const fx = x / step, ix = fx | 0, tx = sstep(0, 1, fx - ix), i = iy * gw + ix; out[y * w + x] += amp * mix(mix(g[i], g[i + 1], tx), mix(g[i + gw], g[i + gw + 1], tx), ty); } }
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum; return out;
}
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; };
const rgb = (c) => { const q = new THREE.Color(c).convertLinearToSRGB(); return [q.r * 255, q.g * 255, q.b * 255]; };

// ---------- the parchment, painted once and shared
const PLAIN = { key: '', dye: (c) => c }, sheets = new Map();
function paper({ key, dye }) {
  if (sheets.has(key)) return sheets.get(key); const light = dye(A.light), dark = dye(A.dark), stained = dye(A.stain), brown = dye(A.edge), shine = dye('#fff4d2'), [c, g] = canvas(WIDE, TALL), im = g.createImageData(WIDE, TALL), d = im.data, L = rgb(light), D = rgb(dark), S = rgb(stained), E = rgb(brown);
  const y0 = TALL * (1 - FLATV) / 2, y1 = TALL - y0, H = Math.ceil(TALL + 2 * y0 * (LOOP - 1)), big = noise(WIDE, H, 150, 7), mid = noise(WIDE, H, 46, 21), fine = noise(WIDE, H, 11, 5, 2);
  const row = (y) => Math.min(H - 1, (y < y0 ? y * LOOP : y > y1 ? y0 * LOOP + y1 - y0 + (y - y1) * LOOP : y0 * LOOP + y - y0) | 0); // the loops are squeezed in the picture, so that they come out right on the sheet
  for (let y = 0; y < TALL; y++) for (let x = 0; x < WIDE; x++) {
    const i = row(y) * WIDE + x, o = (y * WIDE + x) * 4, cloud = sstep(0.34, 0.72, big[i] * 0.6 + mid[i] * 0.4), stain = A.blot * sstep(0.58, 0.7, big[(H - 1) * WIDE + x - row(y) * WIDE] * 0.62 + mid[i] * 0.38); // broad clouds of tone, and a few stains with a firmer edge
    const e = Math.min(x, WIDE - 1 - x, y * 1.4, (TALL - 1 - y) * 1.4) + (mid[i] - 0.5) * A.rim * 1.8 + (fine[i] - 0.5) * 11, worn = 1 - sstep(0, A.rim * 1.7, e), burnt = 1 - sstep(-3, A.rim * 0.42, e); // brown creeps in from the edges
    const under = 0.5 * Math.exp(-(((y < TALL / 2 ? y - y0 : y1 - y) / 46) ** 2)); // the shade under each loop
    for (let k = 0; k < 3; k++) { let v = mix(L[k], D[k], cloud * 0.75); v = mix(v, S[k], stain * 0.5); v = mix(v, S[k], worn * 0.62); v = mix(v, E[k], burnt * 0.85); v = mix(v, S[k], under * 0.8); d[o + k] = v * (0.965 + 0.07 * fine[i]); } d[o + 3] = 255;
  }
  g.putImageData(im, 0, 0); g.lineCap = 'round'; const r = rng(12);
  for (let i = 0; i < 70; i++) { const x = r() * WIDE, y = r() * TALL, l = 14 + r() * 34, up = (r() - 0.5) * 9; g.strokeStyle = K.hex(r() < 0.5 ? brown : shine, 0.1 + r() * 0.1); g.lineWidth = 1 + r(); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y + up, x + l, y + up * 0.4); g.stroke(); } // fibres
  for (const [y, a] of [[0.3, 0.7], [0.365, 1], [0.475, 0.5], [0.605, 1], [0.67, 0.8]]) { // creases from years of being rolled: a dark line with light on its lower lip, that comes and goes
    const wob = [r() * 9, r() * 9]; for (let x = 0; x < WIDE; x += 5) { const f = (q) => y * TALL + 3.5 * Math.sin(q * 0.021 + wob[0]) + 2 * Math.sin(q * 0.057 + wob[1]), k = A.crease * a * sstep(0.32, 0.62, mid[row(y * TALL) * WIDE + x]); if (k < 0.03) continue; for (const [dy, col, w, m] of [[0, brown, 2.4, 0.6], [2.6, shine, 2.2, 0.55]]) { g.strokeStyle = K.hex(col, k * m); g.lineWidth = w; g.lineCap = 'butt'; g.beginPath(); g.moveTo(x, f(x) + dy); g.lineTo(x + 5, f(x + 5) + dy); g.stroke(); } } }
  for (let i = 0; i < 9 * RAGGED; i++) { const left = r() < 0.5, y = y0 + r() * (y1 - y0), l = (9 + r() * 22) * (0.6 + RAGGED * 0.4), h = 2 + r() * 3, s = left ? 1 : -1, x = left ? 0 : WIDE; g.fillStyle = K.hex(brown, 0.85); g.beginPath(); g.moveTo(x, y - h); g.lineTo(x + s * l * 0.5, y + (r() - 0.5) * 5); g.lineTo(x + s * l, y + (r() - 0.5) * 9); g.lineTo(x + s * l * 0.45, y + h * 0.8); g.lineTo(x, y + h); g.fill(); } // splits in the edge
  sheets.set(key, c); if (sheets.size > 8) sheets.delete(sheets.keys().next().value); return c;
}

// ---------- the brush. A stroke is [width, how, x, y, x, y, ...] in a box of 100 x 100, y down.
// how: 'o' round at both ends, 'e' runs out thin at its end, 'b' thin at both ends, with 'z' for straight lines between the points in place of a curve, and 'x' to leave bare paper instead
export const PX = 300;
const SC = PX / 116;
function trail(p, straight) { const out = [], n = p.length - 1, at = (i) => p[clamp(i, 0, n)]; for (let i = 0; i < n; i++) { const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], m = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) * 1.6)); for (let k = 0; k < m; k++) { const t = k / m; out.push(straight ? [mix(b[0], c[0], t), mix(b[1], c[1], t)] : [0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t))); } } out.push(p[n]); return out; }
function stroke(to, [thick, how, ...q], seed) {
  const w = thick * (how.includes('x') ? 1 : 1.14);
  const r = rng(seed * 977 + 3), pts = []; for (let i = 0; i < q.length; i += 2) pts.push([q[i], q[i + 1]]); const [c, g] = canvas(PX, PX), way = trail(pts, how.includes('z')), n = way.length - 1, a = r() * 9; g.translate(PX / 2, PX / 2); g.scale(SC, SC); g.translate(-50, -50);
  const size = (t) => { let k = 1 + 0.05 * Math.sin(t * 7 + a); if (/[eb]/.test(how)) k *= mix(1.08, 0.3, Math.pow(sstep(0.45, 1, t), 1.5)); if (how.includes('b')) k *= mix(0.2, 1, sstep(0, 0.4, t)); return w / 2 * k; };
  way.forEach(([x, y], i) => { g.beginPath(); g.arc(x, y, size(i / n), 0, TAU); g.fill(); });
  g.globalCompositeOperation = 'destination-out'; g.lineCap = 'round'; const long = n / 1.6, hairs = !/[eb]/.test(how) || w < 9 || long < 40 ? 0 : long < 110 ? 1 : 2; for (let k = 0; k < hairs; k++) { // where the brush runs dry, a clean line or two of paper shows. Only in the long strokes: the rune should stay calm
    const side = (k ? -0.35 : 0.3) + (r() - 0.5) * 0.2, from = mix(0.58, 0.68, r()) + k * 0.1, till = 0.93 - k * 0.06; g.lineWidth = 1.5; g.beginPath(); for (let i = Math.ceil(from * n), first = true; i <= till * n; i++, first = false) { const u = way[Math.max(0, i - 1)], v = way[Math.min(n, i + 1)], l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1, s = side * size(i / n); g[first ? 'moveTo' : 'lineTo'](way[i][0] - (v[1] - u[1]) / l * s, way[i][1] + (v[0] - u[0]) / l * s); } g.stroke();
  }
  to.globalCompositeOperation = how.includes('x') ? 'destination-out' : 'source-over'; to.drawImage(c, 0, 0);
}
const twin = (...s) => [s, [s[0], s[1], ...s.slice(2).map((v, i) => (i % 2 ? v : 100 - v))]]; // the same on the right
const round = (w, x, y, r, a = 0.4, turn = 6.15) => [w, 'e', ...Array.from({ length: 13 }, (_, i) => { const q = a + i / 12 * turn, k = r * (1 + 0.03 * Math.sin(q * 2 + 1)); return [x + Math.sin(q) * k, y - Math.cos(q) * k]; }).flat()]; // one sweep of the brush, not quite closed
const spin = (w, x, y, r, a, turn, small = 0.3) => Array.from({ length: 14 }, (_, i) => { const q = a + i / 13 * turn, k = mix(r, r * small, i / 13); return [x + Math.sin(q) * k, y - Math.cos(q) * k]; }).flat();
const rays = (n, w, r0, r1, r2 = r1, a0 = 0) => Array.from({ length: n }, (_, i) => { const a = a0 + i * TAU / n, r = i % 2 ? r2 : r1; return [w, 'e', 50 + Math.sin(a) * r0, 50 - Math.cos(a) * r0, 50 + Math.sin(a) * r, 50 - Math.cos(a) * r]; });
const DRAWN = {
  fireball: [[14, 'b', 56, 0, 47, 21, 24, 42, 13, 66, 26, 90, 50, 97, 75, 90, 88, 67, 82, 45, 72, 28], [11, 'e', 50, 80, 38, 72, 40, 58, 53, 40], [9, 'e', 60, 78, 67, 68, 64, 55]],
  ice_bolt: [[11, 'z', 50, 0, 30, 28, 36, 76, 50, 100], [11, 'z', 50, 0, 70, 28, 64, 76, 50, 100], [8, 'ez', 50, 32, 50, 82], [8, 'z', 30, 28, 50, 34, 70, 28], ...twin(9, 'ez', 17, 40, 7, 56, 15, 84)],
  chain_lightning: [[15, 'z', 52, 2, 20, 52, 50, 49], [15, 'ez', 50, 49, 18, 99], [11, 'z', 85, 20, 66, 55, 86, 53], [11, 'ez', 86, 53, 65, 90]],
  heal: [[15, 'e', 50, 30, 40, 11, 20, 8, 7, 26, 14, 52, 32, 74, 51, 94], [15, 'e', 50, 30, 61, 10, 80, 8, 93, 27, 86, 52, 69, 73, 50, 92]],
  shield_bubble: [round(11, 50, 50, 46, 0.5), [10, 'o', 50, 25, 38, 32, 27, 33, 30, 54, 50, 76], [10, 'o', 50, 25, 62, 32, 73, 33, 70, 54, 50, 76]],
  blink: [[16, 'z', 60, 12, 92, 50, 60, 88], [12, 'z', 34, 22, 57, 50, 34, 78], [8, 'z', 13, 32, 27, 50, 13, 68]],
  levitate: [[7, 'e', 90, 4, 66, 28, 38, 60, 10, 99], ...[[78, 14, 54, 10], [68, 25, 38, 22], [57, 38, 25, 37], [46, 51, 18, 54]].map(([a, b, c, d]) => [11, 'e', a, b, (a + c) / 2, (b + d) / 2 - 3, c, d]), ...[[83, 14, 90, 36], [73, 25, 82, 52], [61, 38, 68, 67], [49, 53, 52, 79]].map(([a, b, c, d]) => [11, 'e', a, b, (a + c) / 2 + 3, (b + d) / 2, c, d])],
  gust: [[13, 'e', 4, 50, 30, 52, 56, 51, ...spin(0, 68, 27, 24, 3.2, -4.9, 0.4)], [12, 'e', 12, 70, 34, 69, 56, 70, ...spin(0, 66, 84, 14, 0, 4.3, 0.5)]],
  quake: [[14, 'z', 2, 86, 22, 46, 42, 12], [14, 'z', 60, 14, 80, 46, 98, 86], [12, 'z', 51, 24, 40, 44, 60, 60, 44, 78], [12, 'ez', 44, 78, 54, 99], [10, 'o', 12, 94, 30, 93], [10, 'o', 88, 94, 72, 93]],
  time_slow: [[12, 'o', 14, 6, 86, 5], [12, 'o', 14, 95, 86, 94], [10, 'o', 24, 10, 28, 32, 50, 50, 72, 68, 76, 90], [10, 'o', 76, 10, 72, 32, 50, 50, 28, 68, 24, 90], [13, 'o', 42, 82, 58, 82], [9, 'o', 45, 28, 56, 28]],
  summon_sprite: [[13, 'e', 50, 24, 52, 52, 49, 98], [15, 'o', 50, 13, 50.5, 14], ...twin(11, 'e', 43, 46, 30, 18, 8, 8, 4, 30, 18, 50, 40, 54), ...twin(10, 'e', 43, 60, 22, 62, 14, 80, 26, 88, 42, 70)],
  star_rain: [[11, 'z', 36, 28, 45, 52, 70, 54, 50, 69, 56, 94, 35, 80, 14, 94, 21, 69, 2, 54, 27, 52, 36, 28], [11, 'e', 50, 34, 74, 4], [11, 'e', 68, 42, 98, 12], [10, 'e', 78, 62, 100, 40]],
  bubble_trap: [round(12, 38, 40, 34, 0.6), round(10, 78, 80, 17, 2), round(8, 88, 34, 10, 1), [8, 'b', 22, 38, 26, 27, 36, 23]],
  spring_leap: [[15, 'z', 14, 40, 50, 6, 86, 40], [15, 'o', 50, 12, 50, 50], [12, 'o', 26, 62, 50, 69, 74, 62], [11, 'o', 30, 78, 50, 84, 70, 78], [9, 'o', 35, 92, 50, 97, 65, 92]],
  treasure_magnet: [[21, 'o', 46.5, 8.2, 30.5, 28.7, 17.8, 46.6, 14.6, 67.0, 24.5, 83.6, 42.9, 89.1, 61.9, 81.1, 76.2, 64.4, 92.2, 43.9], [6, 'xz', 22.4, 14.7, 46.0, 33.2], [6, 'xz', 68.1, 50.4, 91.8, 68.9], [8, 'e', 53.4, 46.5, 73.1, 21.3]],
  sparkle_nova: [...rays(8, 13, 9, 52, 36)],
  ember: [[15, 'b', 56, 0, 47, 21, 24, 42, 13, 66, 26, 90, 50, 97, 75, 90, 88, 67, 80, 44], [13, 'e', 50, 82, 40, 70, 46, 54, 60, 38]],
  rime: [...rays(6, 11, 0, 51), ...[0, 1, 2, 3, 4, 5].flatMap((i) => [-1, 1].map((s) => { const a = i * TAU / 6, b = a + s * 0.75, x = 50 + Math.sin(a) * 25, y = 50 - Math.cos(a) * 25; return [8, 'e', x, y, x + Math.sin(b) * 17, y - Math.cos(b) * 17]; }))],
  tempest: [[18, 'z', 61, 6, 27, 53, 64, 49], [18, 'ez', 64, 49, 30, 100]],
  tide: [[14, 'b', 0, 88, 8, 46, 34, 14, 66, 12, 90, 34, 82, 56, 64, 54, 62, 40], [12, 'e', 22, 92, 48, 80, 72, 88, 100, 78]],
  grove: [[13, 'b', 94, 4, 50, 8, 16, 36, 14, 74, 26, 82, 62, 72, 88, 42, 94, 6], [9, 'e', 6, 99, 30, 68, 66, 34], [7, 'e', 42, 57, 42, 38], [7, 'e', 42, 58, 60, 57]],
  dawn: [round(12, 50, 50, 21, 0.5), ...rays(8, 12, 33, 52)],
  dusk: [[17, 'b', 66, 2, 30, 8, 8, 38, 16, 74, 46, 95, 80, 88, 95, 72], [11, 'b', 66, 2, 46, 24, 48, 54, 68, 70, 95, 72], ...rays(4, 8, 0, 14).map(([w, h, a, b, c, d]) => [w, h, a + 30, b - 17, c + 30, d - 17])],
  clockwork: [round(13, 50, 50, 29, 0.3), ...rays(8, 14, 38, 47).map(([w, , ...p]) => [w, 'o', ...p]), [13, 'o', 50, 49, 50, 51]],
  mystery: [[16, 'o', 22, 27, 32, 8, 56, 4, 76, 18, 74, 38, 56, 50, 50, 70], [17, 'o', 50, 92, 50.5, 93]],
};
export const hasRune = (key) => !!DRAWN[key], RUNES = Object.keys(DRAWN);

const runes = new Map(); // how much ink lies where, 0..1
export function inked(key) {
  if (runes.has(key)) return runes.get(key); const [, g] = canvas(PX, PX); DRAWN[key].forEach((s, i) => stroke(g, s, key.length * 31 + i)); const a = g.getImageData(0, 0, PX, PX).data, m = new Float32Array(PX * PX); for (let i = 0; i < m.length; i++) m[i] = a[i * 4 + 3] / 255; runes.set(key, m); return m;
}
export function parchment(key, ink, tint = PLAIN) {
  const size = Math.round(WIDE * RUNE * 1.16), sy = Math.round(size * SQUASH), I = rgb(ink), grain = noise(size, size, 7, 41, 2), pool = noise(size, size, 60, 17), m = inked(key);
  return K.paint(WIDE, TALL, (g) => {
    g.drawImage(paper(tint), 0, 0); const x0 = Math.round((WIDE - size) / 2), y0 = Math.round((TALL - sy) / 2), im = g.getImageData(x0, y0, size, sy), d = im.data;
    const at = (x, y) => { const fx = clamp(x / size * PX, 0, PX - 1.01), fy = clamp(y / sy * PX, 0, PX - 1.01), ix = fx | 0, iy = fy | 0, i = iy * PX + ix; return mix(mix(m[i], m[i + 1], fx - ix), mix(m[i + PX], m[i + PX + 1], fx - ix), fy - iy); };
    for (let y = 0; y < sy; y++) for (let x = 0; x < size; x++) { const i = y * size + x, a = at(x, y); if (a < 0.01) continue;
      const rim = 1 - (at(x - 5, y) + at(x + 5, y) + at(x, y - 5) + at(x, y + 5)) / 4, rub = A.fade * sstep(0.5, 0.66, grain[i] * 0.55 + pool[i] * 0.45), k = a * (0.97 - 0.07 * pool[i] - 0.85 * rub); // ink gathers at the rim of a stroke, and has rubbed off the high spots
      for (let c = 0; c < 3; c++) { const p = d[i * 4 + c], soak = I[c] * (0.62 + 0.38 * p / 255) * (1 - 0.12 * rim); d[i * 4 + c] = mix(p, soak, k); } }
    g.putImageData(im, x0, y0);
  });
}
