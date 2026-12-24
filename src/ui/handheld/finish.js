// The finish of the whole interface: how the light falls on it, what it is made of and how thick its letters are. Every drawn screen takes
// its surfaces from here and nowhere else, so that one number changes all of them (w, 2026-12-24: a tiny bit of bevel and material, thinner
// letters, never glossy). dev/qa/successor/finish.test.mjs checks that no screen draws its own shadow, gradient or letter weight.
//   setFinish('soft' | 'medium' | 'strong' | 'flat' | number)    how strong; DEFAULT is what the game uses. ?finish=strong in the address tries another
//   fill(g, color, shape)         a coloured shape in the soft light: a little paler at the top, a little deeper at the bottom
//   flat(g, color, shape)         the bare colour: only for the pictures of moves, keys' signs and things seen through a hole
//   face(g, color, shape, mat)    the front of a thing that stands up: fill, its material and its edges. mat: 'knit', 'hats', 'paper', 'wood' or none
//   sunk(g, color, shape)         the opposite: something pressed in (an empty slot, a track)
//   across(g, shape, x0, x1, ...) light from the side: a fold, a round back
//   under(g, shape, x, y)         the soft shadow a thing throws. Draw it first
//   dashes(g, x, y, w, color)     a sewn or perforated line between two rows
//   LETTERS                       letters.js multiplies every weight by weight; big: how much finer the strokes of enlarged letters are
export const PRESETS = { flat: 0, soft: 0.7, medium: 1, strong: 1.6 }, DEFAULT = 'medium';
export const FINISH = { strength: 1, key: '' }, LETTERS = { weight: 2 / 3, shift: 0.5, big: 0.3 };
export function setFinish(v) { FINISH.strength = Math.max(0, Math.min(2, typeof v === 'number' ? v : PRESETS[v] ?? PRESETS[DEFAULT])); FINISH.key = '^' + FINISH.strength; tiles.clear(); }
export const tone = (c, k) => { const n = parseInt(String(c).slice(1), 16) || 0, f = (v) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k))); return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, '0')).join(''); };
const LIGHT = '#fffdf0', DARK = '#4a2230', SHADOW = '#2a2350';
// how high a shape is: the shape is drawn into this instead of a canvas
let lo = 0, hi = 0; const y1 = (y) => { if (y < lo) lo = y; if (y > hi) hi = y; };
const ruler = { moveTo: (x, y) => y1(y), lineTo: (x, y) => y1(y), quadraticCurveTo: (a, b, x, y) => { y1((b + y) / 2); y1(y); }, bezierCurveTo: (a, b, c, d, x, y) => { y1((b + d) / 2); y1(y); }, arc: (x, y, r) => { y1(y - r); y1(y + r); }, ellipse: (x, y, a, b) => { y1(y - b); y1(y + b); }, rect: (x, y, w, h) => { y1(y); y1(y + h); }, roundRect: (x, y, w, h) => { y1(y); y1(y + h); }, closePath() {} };
const tall = (shape) => { lo = Infinity; hi = -Infinity; shape(ruler); return hi - lo; };
const bright = (c) => { const n = parseInt(c.slice(1), 16); return (((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) / 255); };
const SOLID = /^#[0-9a-f]{6}$/i;
const path = (g, shape) => { g.beginPath(); shape(g); };
export const flat = (g, color, shape) => { path(g, shape); g.fillStyle = color; g.fill(); };
export function fill(g, color, shape) {
  const k = FINISH.strength; if (!k || !SOLID.test(color) || !g.createLinearGradient) return flat(g, color, shape); const h = tall(shape), b = bright(color); if (h < 7 || b < 0.3) return flat(g, color, shape);
  const l = g.createLinearGradient(0, lo, 0, hi); l.addColorStop(0, tone(color, 0.17 * k)); l.addColorStop(0.45, color); l.addColorStop(1, tone(color, (b > 0.9 ? -0.035 : -0.085) * k)); path(g, shape); g.fillStyle = l; g.fill();
}
const inside = (g, shape, fn) => { g.save(); path(g, shape); g.clip(); fn(); g.restore(); };
const lip = (g, shape, dy, color, alpha) => { g.globalAlpha = Math.min(1, alpha); g.beginPath(); g.rect(-4000, -4000, 8000, 8000); g.save(); g.translate(0, dy); shape(g); g.restore(); g.fillStyle = color; g.fill('evenodd'); }; // what is left of the shape when it moves by dy
export function edges(g, shape, { top = 1, low = 1, rim = true } = {}) { // a lit upper edge, a deeper lower one, and a faint line all round
  const k = FINISH.strength; if (!k) return; inside(g, shape, () => { if (rim) { g.globalAlpha = 0.13 * k; g.strokeStyle = DARK; g.lineWidth = 2; path(g, shape); g.stroke(); } if (low) lip(g, shape, -1.5 * low, DARK, 0.12 * k); if (top) lip(g, shape, 1.2 * top, LIGHT, 0.55 * Math.min(1.4, k)); });
}
export function face(g, color, shape, mat = '', o) { fill(g, color, shape); if (mat) material(g, shape, mat); edges(g, shape, o); }
export function sunk(g, color, shape) { const k = FINISH.strength; flat(g, color, shape); if (k) inside(g, shape, () => { lip(g, shape, 2, DARK, 0.2 * k); lip(g, shape, -1, LIGHT, 0.3 * k); }); }
export function under(g, shape, x = 2, y = 3) { // two thin layers instead of one hard one
  const k = Math.min(1, FINISH.strength); if (!k) { g.save(); g.translate(x, y); flat(g, SHADOW + '55', shape); g.restore(); return; }
  g.save(); g.translate(x * 0.6, y); g.fillStyle = g.strokeStyle = SHADOW; g.lineJoin = 'round'; path(g, shape); g.globalAlpha = 0.2; g.fill(); g.globalAlpha = 0.1; g.lineWidth = 3; g.stroke(); g.fill(); g.restore();
}
// ---- light across a thing instead of down it: the fold of a book, a round back. from, to: how dark (or, below 0, how light) the sides are
export function across(g, shape, x0, x1, ...stops) { const k = Math.min(1.3, FINISH.strength); if (!k || !g.createLinearGradient) return; const l = g.createLinearGradient(x0, 0, x1, 0); stops.forEach((a, i) => l.addColorStop(i / (stops.length - 1), (a < 0 ? LIGHT : DARK) + Math.round(Math.min(1, Math.abs(a) * k) * 255).toString(16).padStart(2, '0'))); path(g, shape); g.fillStyle = l; g.fill(); }
export function dashes(g, x, y, w, color = '#d9b98a') { g.save(); g.beginPath(); g.setLineDash([4, 3]); g.moveTo(x, y); g.lineTo(x + w, y); g.lineWidth = 1; g.strokeStyle = color; g.stroke(); g.restore(); }
// ---- materials: small tiles, tone on tone, made once for every size of the picture
const tiles = new Map();
const MAKE = {
  knit: [6, 5, 1, (g) => { g.lineWidth = 1.5; g.lineCap = 'round'; for (const [c, a, d] of [[DARK, 0.13, 0.9], [LIGHT, 0.17, 0]]) { g.strokeStyle = c; g.globalAlpha = a; for (const y of [-5, 0, 5]) { g.beginPath(); g.moveTo(0.8, y + 0.6 + d); g.lineTo(3, y + 3.4 + d); g.lineTo(5.2, y + 0.6 + d); g.stroke(); } } }],
  hats: [50, 48, 0.85, (g) => { const hat = (x, y, c, a) => { g.globalAlpha = a; g.fillStyle = g.strokeStyle = c; g.beginPath(); g.arc(x, y - 16, 3.6, 0, 7); g.moveTo(x - 8, y); g.bezierCurveTo(x - 8, y - 9, x - 5, y - 12.4, x, y - 12.4); g.bezierCurveTo(x + 5, y - 12.4, x + 8, y - 9, x + 8, y); g.closePath(); g.roundRect(x - 10, y + 1, 20, 5.4, 2.7); g.fill(); g.globalAlpha = a * 0.8; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x - 7.6, y - 4); g.quadraticCurveTo(x, y - 7.4, x + 7.6, y - 4); g.stroke(); }; for (const [x, y] of [[13, 21], [38, 45]]) { hat(x, y + 1, '#ffffff', 0.55); hat(x, y, '#d08a48', 0.13); } }],
  paper: [72, 72, 1, (g) => { let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; g.lineWidth = 1; g.lineCap = 'butt'; for (let i = 0; i < 74; i++) { const x = r() * 72, y = r() * 72, a = r() * 6.3, l = 1 + r() * 3.5, light = i % 3 === 0; g.globalAlpha = light ? 0.5 : 0.085 + r() * 0.05; g.strokeStyle = light ? '#ffffff' : '#a5642c'; for (const [dx, dy] of [[0, 0], [72, 0], [-72, 0], [0, 72], [0, -72]]) { g.beginPath(); g.moveTo(x + dx, y + dy); g.lineTo(x + dx + Math.cos(a) * l, y + dy + Math.sin(a) * l * 0.6); g.stroke(); } } }],
  wood: [96, 24, 1, (g) => { g.lineWidth = 1; for (const [y, d, c, a] of [[4, 2, DARK, 0.12], [11, -2, DARK, 0.09], [12, -2, LIGHT, 0.1], [19, 1.5, DARK, 0.12], [20, 1.5, LIGHT, 0.09]]) { g.globalAlpha = a; g.strokeStyle = c; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(32, y + d * 2, 64, y - d * 2, 96, y); g.stroke(); } }],
};
export function material(g, shape, mat) {
  const k = FINISH.strength, make = MAKE[mat]; if (!k || !make || !g.createPattern || !globalThis.document) return; const [w, h, a, draw] = make, m = g.getTransform(), K = Math.max(0.5, Math.hypot(m.a, m.b)), id = mat + K.toFixed(3); let t = tiles.get(id);
  if (!t) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * K)); c.height = Math.max(1, Math.round(h * K)); const q = c.getContext('2d'); if (!q?.scale) return; q.scale(c.width / w, c.height / h); draw(q); if (tiles.size > 40) tiles.clear(); tiles.set(id, t = c); }
  const p = g.createPattern(t, 'repeat'); if (!p) return; p.setTransform?.(new DOMMatrix([w / t.width, 0, 0, h / t.height, 0, 0])); g.save(); g.globalAlpha *= Math.min(1, a * k * 0.8); path(g, shape); g.fillStyle = p; g.fill(); g.restore();
}
let first = DEFAULT; try { first = new URLSearchParams(globalThis.location?.search || '').get('finish') || DEFAULT; } catch (e) { /* no address: tests */ } setFinish(first);
