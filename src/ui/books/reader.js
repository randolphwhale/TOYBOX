// Readable books: the in-play reader. A bookcase opens a close-up of its shelf; a picked book slides out, turns its cover to you and
// opens. A lectern opens its one book directly. Everything is drawn here: paper, wood and ornaments are painted on small canvases and
// inline SVG, so it works offline. Page cutting lives in layout.js, the book data in systems/books.js.
//
//   openReader({ ctx, books, mode: 'shelf' | 'book', index, title, style: { wood }, onOpenBook(book, i), onClose() })
//       -> { close(), isOpen, el } or null without a DOM. A menunav panel (uiStack modal, the world waits, Esc / Backspace goes back).
//   bookPreview(el, book, { spread = 0 }) -> { update(book), pages, dispose(), spread, spreads, done, goTo(spread) }
//       the same open book, no input, laid out as on a 1280 x 720 screen and scaled to fit el. `pages` counts the pages cut so far:
//       a very long book goes on in the background until `done`.
import { panelNav, manualKeys, domLoop, hintHTML, menuCodes, MENU_ACTIONS } from '../hud/menunav.js';
import { onGlyphChange } from '../../input/glyphs.js';
import { normalizeBook, bookTitle } from '../../systems/books.js';
import { FONTS, TEXT_CSS, bookGeometry, createPaginator, createDomMeasure, fillBody, fillTitle, pageVars, graphemes } from './layout.js';

const STRIPS = 6; // a turning page bends in this many strips
const hasDom = () => typeof document !== 'undefined' && !!document.createElement && !document.__qaStub;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
const h = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
const css = (e, o) => { for (const k in o) e.style.setProperty(k, o[k]); return e; };
const PAPER = { old: '#f1deb0', fancy: '#f6ebcf', modern: '#fdfdfb' };
const INK = { old: '#2c1809', fancy: '#2c1c12', modern: '#22252b' };
const EDGE = { old: ['#d9c08a', '#a88850'], fancy: ['#f0e0b8', '#c19a4c'], modern: ['#f4f4f0', '#bfc2c4'] };

// ------------------------------------------------------------------ colour and chance
const rgb = (c) => { const n = parseInt(String(c).slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const toHex = (a) => '#' + a.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); };
const dark = (c, t) => mix(c, '#1c0d06', t), light = (c, t) => mix(c, '#fff6dc', t);
const lum = (c) => { const [r, g, b] = rgb(c).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const x = lum(a) + 0.05, y = lum(b) + 0.05; return x > y ? x / y : y / x; };
const inkOn = (c, paper, need) => { let k = c, i = 0; while (contrast(k, paper) < need && i++ < 20) k = dark(k, 0.12); return k; };
const hash = (s) => { let n = 2166136261; for (let i = 0; i < Math.min(s.length, 400); i++) n = Math.imul(n ^ s.charCodeAt(i), 16777619); return n >>> 0; };
const chance = (n) => () => { n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// ------------------------------------------------------------------ painted surfaces (cached pictures)
const cache = new Map();
function picture(key, make) {
  let v = cache.get(key); if (v) { cache.delete(key); cache.set(key, v); return v; }
  try { v = `url("${make()}")`; } catch (e) { v = 'none'; }
  cache.set(key, v); if (cache.size > 40) cache.delete(cache.keys().next().value);
  return v;
}
const canvas = (w, ht) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(ht)); return c; };
const png = (c) => c.toDataURL('image/webp', 0.9);
const svgUrl = (s) => 'data:image/svg+xml,' + encodeURIComponent(s);
function cloud(g, W, H, cell, color, max, rnd) { // soft blotches: a tiny random picture stretched smooth
  const c = canvas(W / cell + 2, H / cell + 2), q = c.getContext('2d'), im = q.createImageData(c.width, c.height), [r, gg, b] = rgb(color);
  for (let i = 0; i < im.data.length; i += 4) { const v = rnd(); im.data[i] = r; im.data[i + 1] = gg; im.data[i + 2] = b; im.data[i + 3] = 255 * max * v * v; }
  q.putImageData(im, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(c, -cell / 2, -cell / 2, c.width * cell, c.height * cell);
}
function oldPaper(W, H) { // a right-hand page: gutter on the left, worn away on the other three sides
  const q = 700 / W, w = 700, ht = Math.round(H * q), c = canvas(w, ht), g = c.getContext('2d'), rnd = chance(77);
  g.fillStyle = PAPER.old; g.fillRect(0, 0, w, ht);
  cloud(g, w, ht, 190, '#c27f35', 0.32, rnd); cloud(g, w, ht, 70, '#cf9348', 0.24, rnd); cloud(g, w, ht, 60, '#fff3cf', 0.3, rnd); cloud(g, w, ht, 9, '#a06a2c', 0.09, rnd); cloud(g, w, ht, 2, '#7a4a1a', 0.1, rnd);
  g.lineCap = 'round';
  for (let i = 0; i < 260; i++) { const x = rnd() * w, y = rnd() * ht, a = rnd() * 7; g.strokeStyle = `rgba(${rnd() < 0.5 ? '120,80,36' : '255,246,214'},${0.1 + rnd() * 0.14})`; g.lineWidth = 0.8; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * 7, y + Math.sin(a) * 7, x + Math.cos(a + 0.5) * 14, y + Math.sin(a + 0.5) * 14); g.stroke(); }
  // worn brown borders, blotchy, deepest in the corners
  const spot = (x, y, r, a, col = '118,72,24') => { const s = g.createRadialGradient(x, y, 0, x, y, r); s.addColorStop(0, `rgba(${col},${a})`); s.addColorStop(0.55, `rgba(${col},${a * 0.5})`); s.addColorStop(1, `rgba(${col},0)`); g.fillStyle = s; g.fillRect(x - r, y - r, 2 * r, 2 * r); };
  for (let i = 0; i < 95; i++) { const t = rnd(), side = i % 5, r = 22 + rnd() * 52; const [x, y] = side < 2 ? [w + 4, t * ht] : side === 2 ? [t * w, -4] : [t * w, ht + 4]; spot(x, y, r, 0.16 + rnd() * 0.2); }
  spot(w, 0, 150, 0.4); spot(w, ht, 190, 0.5); spot(0, ht, 90, 0.2);
  for (let i = 0; i < 26; i++) spot(rnd() * w, rnd() * ht, 2 + rnd() * 5, 0.2 + rnd() * 0.18); // foxing
  // an uneven torn outline, with a darker rim just inside it
  const rim = (inset) => { const r2 = chance(5); const wob = (n, amp) => { const k = []; for (let i = 0; i <= n; i++) k.push(r2()); return (t) => { const x = t * n, i = Math.min(n - 1, x | 0), f = ease(x - i); return amp * (k[i] * (1 - f) + k[i + 1] * f); }; };
    const a = wob(26, 7), a2 = wob(110, 3), b = wob(32, 8), b2 = wob(130, 3.4), d = wob(26, 8), d2 = wob(110, 3); g.beginPath(); g.moveTo(0, inset);
    for (let i = 0; i <= 240; i++) { const t = i / 240; g.lineTo(t * (w - 6), inset + a(t) + a2(t)); } for (let i = 0; i <= 260; i++) { const t = i / 260; g.lineTo(w - inset - b(t) - b2(t), 6 + t * (ht - 12)); } for (let i = 240; i >= 0; i--) { const t = i / 240; g.lineTo(t * (w - 6), ht - inset - d(t) - d2(t)); } g.closePath(); };
  rim(0); g.lineWidth = 9; g.strokeStyle = 'rgba(92,52,16,.28)'; g.stroke(); g.lineWidth = 3.5; g.strokeStyle = 'rgba(74,40,12,.55)'; g.stroke();
  g.globalCompositeOperation = 'destination-in'; g.fillStyle = '#000'; rim(0); g.fill();
  return png(c);
}
const ringPicture = () => { // the ring somebody's cup left behind
  const c = canvas(150, 150), g = c.getContext('2d'); g.translate(75, 75);
  for (let i = 0; i < 70; i++) { const a = i / 70 * 6.283, k = 0.5 + 0.5 * Math.sin(a * 1.5 + 1); g.strokeStyle = `rgba(122,68,22,${0.05 + 0.15 * k * k})`; g.lineWidth = 3 + 4 * k; g.beginPath(); g.arc(0, 0, 62 + Math.sin(a * 3) * 1.2, a, a + 0.11); g.stroke(); }
  return png(c);
};
const LEAF = ['#3f6f3a', '#2c5c96', '#a5342b', '#5d8a3e'];
function leaf(g, x, y, a, s, color) {
  g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(s * 0.2, -s * 0.62, s * 0.75, -s * 0.5, s, 0); g.bezierCurveTo(s * 0.75, s * 0.5, s * 0.2, s * 0.62, 0, 0);
  g.fillStyle = color; g.fill(); g.lineWidth = 0.9; g.strokeStyle = 'rgba(52,28,10,.85)'; g.stroke(); g.beginPath(); g.moveTo(s * 0.1, 0); g.lineTo(s * 0.8, 0); g.strokeStyle = 'rgba(255,244,200,.65)'; g.lineWidth = 0.9; g.stroke(); g.restore();
}
function berry(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = '#dba32c'; g.fill(); g.lineWidth = 0.9; g.strokeStyle = '#5b3410'; g.stroke(); g.beginPath(); g.arc(x - r * 0.3, y - r * 0.3, r * 0.32, 0, 7); g.fillStyle = '#fff2b8'; g.fill(); }
function bloom(g, x, y, r, color) { for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283 - 1.57; g.beginPath(); g.arc(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.46, 0, 7); g.fillStyle = color; g.fill(); g.lineWidth = 0.9; g.strokeStyle = '#4a2410'; g.stroke(); } berry(g, x, y, r * 0.36); }
function vine(g, ax, ay, bx, by, amp, step, seed) { // a painted stem that sways from a to b, a curl with a flower or a leaf in every bend
  const L = Math.hypot(bx - ax, by - ay), n = Math.max(2, Math.round(L / step)), rnd = chance(seed), ux = (bx - ax) / L, uy = (by - ay) / L, px = -uy, py = ux;
  const at = (d, o) => [ax + ux * d + px * o, ay + uy * d + py * o], st = L / n; const line = () => { g.beginPath(); for (let i = 0; i <= n * 14; i++) { const d = i / 14 * st, p = at(d, Math.sin(d / st * Math.PI) * amp); i ? g.lineTo(...p) : g.moveTo(...p); } };
  const curl = (i) => { const s = i % 2 ? -1 : 1, d = (i + 0.5) * st, c0 = at(d + st * 0.02, -s * amp * 0.12), r0 = amp * 0.94; g.beginPath(); for (let k = 0; k <= 22; k++) { const t = k / 22, a = t * 4.3, r = r0 * (1 - t * 0.62), q = at(d - Math.sin(a) * r * 0.85 + st * 0.02, s * (Math.cos(a) * r - amp * 0.12)); k ? g.lineTo(...q) : g.moveTo(...q); } return c0; };
  g.lineCap = g.lineJoin = 'round';
  for (const [w, c] of [[4.4, '#3b2410'], [2.6, '#5f8640']]) { g.lineWidth = w; g.strokeStyle = c; line(); g.stroke(); for (let i = 0; i < n; i++) { g.lineWidth = w * 0.72; curl(i); g.stroke(); } }
  const base = Math.atan2(uy, ux);
  for (let i = 0; i < n; i++) { const s = i % 2 ? -1 : 1, d = (i + 0.5) * st, c = at(d, -s * amp * 0.12);
    if (i % 3 === 1) bloom(g, c[0], c[1], amp * 0.42, i % 2 ? '#c9473a' : '#3f74b5'); else { leaf(g, ...at(d - st * 0.05, s * amp * 0.1), base + s * 0.9 + 2.6, amp * 0.72, LEAF[(i + seed) % 4]); berry(g, ...at(d + st * 0.12, -s * amp * 0.2), amp * 0.15); }
    leaf(g, ...at(d + st * 0.4, s * amp * 0.62), base + s * 1.05, amp * 0.62, LEAF[(i * 3 + 1 + seed) % 4]); leaf(g, ...at(d - st * 0.36, s * amp * 0.72), base + s * 2.0, amp * 0.5, LEAF[(i + 2) % 4]);
    if (rnd() < 0.8) berry(g, ...at((i + 1) * st, s * amp * 0.62), amp * 0.13); }
}
const sharp = (geo) => Math.ceil((geo.z || 1) * (globalThis.devicePixelRatio || 1) * 2) / 2;
function fancyPaper(geo) { // a right-hand page: ruled frame round the text, painted vines in the outer and lower margins
  const { W, H, u } = geo, b = geo.box.fancy, q = clamp(sharp(geo) * H, 1000, 1900) / H, c = canvas(W * q, H * q), g = c.getContext('2d'), rnd = chance(9); g.scale(q, q);
  g.fillStyle = PAPER.fancy; g.fillRect(0, 0, W, H); cloud(g, W, H, 110 * u, '#d7b871', 0.24, rnd); cloud(g, W, H, 26 * u, '#e6cf98', 0.2, rnd); cloud(g, W, H, 1.6, '#a98443', 0.07, rnd);
  const e = g.createLinearGradient(0, 0, W, 0); e.addColorStop(0, 'rgba(160,110,40,0)'); e.addColorStop(0.9, 'rgba(160,110,40,0)'); e.addColorStop(1, 'rgba(160,110,40,.3)'); g.fillStyle = e; g.fillRect(0, 0, W, H);
  const m = 11 * u, x0 = b.inner - m, x1 = b.inner + b.width + m, y0 = b.top - m * 0.7, y1 = b.top + b.height + m * 0.9;
  g.strokeStyle = 'rgba(150,60,40,.34)'; g.lineWidth = 0.8 * u; for (const x of [x0 + 5 * u, x1 - 5 * u]) { g.beginPath(); g.moveTo(x, 6 * u); g.lineTo(x, H - 6 * u); g.stroke(); } // the scribe's ruling runs off the page
  const gold = g.createLinearGradient(x0, y0, x1, y1); for (const [t, k] of [[0, '#b8791b'], [0.22, '#f6d873'], [0.45, '#c98f26'], [0.7, '#fbe48d'], [1, '#a96c16']]) gold.addColorStop(t, k);
  const bar = (x, y, w, ht, f) => { g.fillStyle = f; g.fillRect(x, y, w, ht); g.lineWidth = 1 * u; g.strokeStyle = '#4e2c0d'; g.strokeRect(x, y, w, ht); };
  bar(x0, y0 - 3 * u, x1 - x0, 3.4 * u, gold); bar(x0 - 1 * u, y0, 3.4 * u, y1 - y0, gold);
  const k = 7.5 * u, seg = (x, y, w, ht, vert) => { const n = 6; for (let i = 0; i < n; i++) vert ? bar(x, y + ht / n * i, w, ht / n, ['#2e5d99', gold, '#a8352b', gold][i % 4]) : bar(x + w / n * i, y, w / n, ht, ['#a8352b', gold, '#2e5d99', gold][i % 4]); };
  seg(x1, y0, k, y1 - y0, true); seg(x0, y1, x1 - x0, k, false);
  const out = (W - x1 - k) / 2, low = (H - y1 - k) / 2, ax = x1 + k + out - 1 * u, ay = y1 + k + low - 1 * u, amp = Math.min(out * 0.74, 21 * u), lamp = Math.min(low * 0.72, 17 * u), midx = b.inner + b.width / 2, gap = 27 * u;
  vine(g, ax, y0 + 12 * u, ax, y1 - 10 * u, amp, 46 * u, 3); vine(g, midx - gap, ay, x0 + 10 * u, ay, lamp, 38 * u, 5); vine(g, midx + gap, ay, x1 - 8 * u, ay, lamp, 38 * u, 6);
  const boss = (x, y, r) => { g.save(); g.translate(x, y); g.rotate(0.785); bar(-r, -r, 2 * r, 2 * r, gold); g.restore(); bloom(g, x, y, r * 0.92, '#a8352b'); };
  boss(x1 + k / 2, y0, 11 * u); boss(x1 + k / 2, y1 + k / 2, 15 * u); boss(x0, y1 + k / 2, 10 * u); boss(x0, y0 - 1 * u, 7 * u);
  const top = y0 / 2 - 2 * u; for (let i = -3; i <= 3; i++) { const x = midx + i * 15 * u; i ? leaf(g, x, top, i < 0 ? Math.PI : 0, 13 * u, LEAF[Math.abs(i) % 4]) : bloom(g, x, top, 9 * u, '#3f74b5'); } berry(g, midx - 62 * u, top, 2.6 * u); berry(g, midx + 62 * u, top, 2.6 * u);
  return png(c);
}
function woodPicture(color, w, ht, planks, seed) { // chunky toy wood, grain runs along x; planks lie side by side along y
  const c = canvas(w, ht), g = c.getContext('2d'), rnd = chance(seed), p = ht / planks;
  for (let i = 0; i < planks; i++) {
    const tone = mix(color, rnd() < 0.5 ? '#2a1206' : '#ffe2ae', rnd() * 0.13), y0 = i * p; g.save(); g.beginPath(); g.rect(0, y0, w, p); g.clip(); g.fillStyle = tone; g.fillRect(0, y0, w, p);
    const knot = rnd() < 0.6 ? { x: (0.2 + rnd() * 0.6) * w, y: y0 + p * (0.3 + rnd() * 0.4), r: p * (0.07 + rnd() * 0.07) } : null, n = Math.max(4, Math.round(p / 9));
    for (let j = 0; j < n; j++) { const y = y0 + (j + 0.2 + rnd() * 0.6) * p / n, a = rnd() * 6.283, k = 1 + (rnd() * 2 | 0), am = p * 0.03; g.beginPath();
      for (let x = 0; x <= w; x += 8) { let yy = y + Math.sin(x / w * 6.283 * k + a) * am; if (knot) { const d = (x - knot.x) / (knot.r * 5), s = yy < knot.y ? -1 : 1; yy += s * knot.r * 1.5 * Math.exp(-d * d) * Math.exp(-Math.abs(yy - knot.y) / (knot.r * 4)); } x ? g.lineTo(x, yy) : g.moveTo(x, yy); }
      g.strokeStyle = rnd() < 0.72 ? dark(tone, 0.32) : light(tone, 0.3); g.globalAlpha = 0.3 + rnd() * 0.32; g.lineWidth = 1 + rnd() * rnd() * 5; g.stroke(); }
    g.globalAlpha = 1; if (knot) for (const [r, t] of [[1, 0.3], [0.62, 0.45], [0.3, 0.62]]) { g.beginPath(); g.ellipse(knot.x, knot.y, knot.r * 1.7 * r, knot.r * r, 0, 0, 7); g.fillStyle = dark(tone, t); g.fill(); }
    if (planks > 1) { g.fillStyle = light(tone, 0.3); g.globalAlpha = 0.5; g.fillRect(0, y0 + 2, w, 2); g.globalAlpha = 0.85; g.fillStyle = dark(tone, 0.72); g.fillRect(0, y0 + p - 3, w, 3); }
    g.restore();
  }
  return c;
}
const turned = (c) => { const r = canvas(c.height, c.width), g = r.getContext('2d'); g.translate(c.height, 0); g.rotate(Math.PI / 2); g.drawImage(c, 0, 0); return r; };
const clothPicture = () => { const c = canvas(180, 180), g = c.getContext('2d'), rnd = chance(21); cloud(g, 180, 180, 1.5, '#000000', 0.13, rnd); cloud(g, 180, 180, 1.5, '#ffffff', 0.1, rnd); return png(c); };

// the painted ground behind a big first letter: a gilded frame, one deep colour, pale vines curling in from the corners
function initialPicture(seed) {
  const rnd = chance(seed), [ground, vineC, accent] = [['#1f4a86', '#6f9bd0', '#c8463a'], ['#8f2420', '#d98a6c', '#3f74b5'], ['#24603f', '#7cb487', '#c8463a'], ['#5a3178', '#ab86c8', '#d08a2a']][seed % 4];
  const f = (v) => v.toFixed(1); let v = '', deco = '';
  const lf = (x, y, a, s, c) => `<path transform="translate(${f(x)} ${f(y)}) rotate(${f(a)})" d="M0 0C${f(s * 0.2)} ${f(-s * 0.6)} ${f(s * 0.8)} ${f(-s * 0.5)} ${s} 0C${f(s * 0.8)} ${f(s * 0.5)} ${f(s * 0.2)} ${f(s * 0.6)} 0 0Z" fill="${c}" stroke="#1d1008" stroke-width=".5"/>`;
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { // four spirals, one per corner
    const cx = 60 + sx * 21.5, cy = 60 + sy * 21.5; let d = ''; for (let k = 0; k <= 34; k++) { const t = k / 34, a = t * 8.4, r = 14.5 * (1 - t * 0.86); d += (k ? 'L' : 'M') + f(cx + sx * Math.cos(a) * r) + ' ' + f(cy + sy * Math.sin(a) * r); }
    v += `<path d="${d}" fill="none" stroke="${vineC}" stroke-width="2.1" stroke-linecap="round"/>`;
    for (const t of [0.09, 0.24, 0.4]) { const a = t * 8.4, r = 14.5 * (1 - t * 0.86); v += lf(cx + sx * Math.cos(a) * r, cy + sy * Math.sin(a) * r, Math.atan2(sy * Math.sin(a), sx * Math.cos(a)) * 57.3 + sx * sy * 50, 6 + rnd() * 1.5, vineC); }
    v += `<circle cx="${f(cx)}" cy="${f(cy)}" r="2.7" fill="#f0c552" stroke="#1d1008" stroke-width=".5"/>`;
    const X = 60 + sx * 46, Y = 60 + sy * 46; deco += `<circle cx="${X}" cy="${Y}" r="5.2" fill="url(#g)" stroke="#4e2c0d" stroke-width="1"/><circle cx="${X}" cy="${Y}" r="2.2" fill="${accent}" stroke="#4e2c0d" stroke-width=".6"/>`;
  }
  return svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#b8791b"/><stop offset=".25" stop-color="#fbe48d"/><stop offset=".5" stop-color="#cf952a"/><stop offset=".75" stop-color="#fff0ae"/><stop offset="1" stop-color="#a5670f"/></linearGradient><radialGradient id="r"><stop stop-color="${dark(ground, 0.28)}"/><stop offset="1" stop-color="${ground}"/></radialGradient></defs><rect x="13" y="13" width="94" height="94" rx="2" fill="url(#g)" stroke="#4e2c0d" stroke-width="1.4"/><rect x="19" y="19" width="82" height="82" fill="url(#r)" stroke="#4e2c0d" stroke-width="1.2"/><rect x="21.5" y="21.5" width="77" height="77" fill="none" stroke="#f0c552" stroke-width=".8"/>${v}${deco}</svg>`);
}
const paintInitial = (tile, letter, c) => { const seed = c.book ? hash(letter) : hash(letter + c.b); const g = h('em', 'bk-inib'); g.style.backgroundImage = picture('ini' + seed % 64, () => initialPicture(seed % 64)); tile.appendChild(g); };
const FLEURON = (c) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 28"><g fill="none" stroke="${c}" stroke-width="1.8" stroke-linecap="round"><path d="M4 14H50C60 14 62 5 70 5S78 14 72 15M156 14H110C100 14 98 23 90 23S82 14 88 13"/></g><path d="M80 4C86 9 86 19 80 24C74 19 74 9 80 4Z" fill="${c}"/><circle cx="4" cy="14" r="2.4" fill="${c}"/><circle cx="156" cy="14" r="2.4" fill="${c}"/></svg>`;
const GILT = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 28"><g stroke="#4e2c0d" stroke-width="1"><path d="M8 12.5H152V15.5H8Z" fill="#dba32c"/><g fill="#4f7d3c"><path d="M62 14C56 2 44 2 38 14C46 11 54 11 62 14Z"/><path d="M98 14C104 26 116 26 122 14C114 17 106 17 98 14Z"/></g><g fill="#2e5d99"><path d="M62 14C56 26 44 26 38 14C46 17 54 17 62 14Z"/><path d="M98 14C104 2 116 2 122 14C114 11 106 11 98 14Z"/></g><path d="M80 1L93 14L80 27L67 14Z" fill="#f0c552"/><circle cx="80" cy="14" r="6" fill="#a8352b"/><circle cx="80" cy="14" r="2.2" fill="#fbe48d"/><circle cx="8" cy="14" r="4" fill="#a8352b"/><circle cx="152" cy="14" r="4" fill="#a8352b"/></g></svg>`;

// ------------------------------------------------------------------ styles
const UI = 'ui-rounded,"SF Pro Rounded","Nunito","Varela Round","Segoe UI",system-ui,sans-serif';
const CSS = `
.bk-root,.bk-root *,.bk-view,.bk-view *{box-sizing:border-box}
.bk-root{position:fixed;inset:0;z-index:70;overflow:hidden;pointer-events:auto;user-select:none;-webkit-user-select:none;touch-action:none;cursor:default;font:800 16px/1.2 ${UI};color:#fff4da;text-align:start;-webkit-tap-highlight-color:transparent}
.bk-veil{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 46%,#2a140899 0,#160a04d9 75%);animation:bk-in .22s ease-out}
.bk-calm *{animation:none!important;transition:none!important}
@keyframes bk-in{from{opacity:0}}
.bk-book{position:absolute;perspective:calc(2300px*var(--u));font-size:0}
.bk-book>div,.bk-half>div{position:absolute}
.bk-board{top:calc(var(--pad)*-1);bottom:calc(var(--pad)*-1);width:var(--bw);background:var(--cloth),linear-gradient(100deg,var(--c1),var(--c) 30%,var(--c2));box-shadow:inset 0 0 0 calc(1.5px*var(--u)) var(--c3),inset 0 calc(3px*var(--u)) calc(2px*var(--u)) #ffffff40,inset 0 calc(-4px*var(--u)) calc(3px*var(--u)) #00000038}
.bk-board.l{right:50%;border-radius:calc(13px*var(--u)) 0 0 calc(13px*var(--u))}.bk-board.r{left:50%;border-radius:0 calc(13px*var(--u)) calc(13px*var(--u)) 0}
.bk-one .bk-board.r{left:calc(var(--pad)*-1.1);width:calc(var(--bw) + var(--pad)*1.1);border-radius:calc(7px*var(--u)) calc(13px*var(--u)) calc(13px*var(--u)) calc(7px*var(--u))}
.bk-under{left:var(--ul);right:var(--ur);top:calc(var(--pad)*-1);bottom:calc(var(--pad)*-1);border-radius:calc(14px*var(--u));box-shadow:0 calc(20px*var(--u)) calc(42px*var(--u)) #0b0502b0,0 calc(6px*var(--u)) calc(9px*var(--u)) #0b0502a0}
.bk-spinebar{left:50%;width:calc(44px*var(--u));margin-left:calc(-22px*var(--u));top:calc(var(--pad)*-1.35);bottom:calc(var(--pad)*-1.35);border-radius:calc(9px*var(--u));background:linear-gradient(90deg,var(--c2),var(--c1) 35%,var(--c1) 65%,var(--c2));box-shadow:inset 0 0 0 calc(1.5px*var(--u)) var(--c3)}
.bk-one .bk-spinebar{display:none}
.bk-corner{position:absolute;width:calc(50px*var(--u));height:calc(50px*var(--u));background:linear-gradient(135deg,#fff0ae,#d49a2c 45%,#8f5a12);border-radius:calc(12px*var(--u)) 0 0 0;clip-path:polygon(0 0,100% 0,0 100%)}
.bk-corner.tl{left:0;top:0}.bk-corner.bl{left:0;bottom:0;transform:scaleY(-1)}.bk-corner.tr{right:0;top:0;transform:scaleX(-1)}.bk-corner.br{right:0;bottom:0;transform:scale(-1)}
.bk-b-old .bk-corner{background:linear-gradient(135deg,var(--c3),var(--c2))}.bk-b-modern .bk-corner{display:none}
.bk-stack{top:0;width:var(--w);height:var(--h);background:var(--e2)}
.bk-stack.l{left:0;border-radius:calc(6px*var(--u)) 0 0 calc(8px*var(--u))}.bk-stack.r{right:0;border-radius:0 calc(6px*var(--u)) calc(8px*var(--u)) 0}
.bk-slot{top:0;width:var(--w);height:var(--h)}.bk-slot.l{left:0}.bk-slot.r{right:0}
.bk-page{position:absolute;left:0;top:0;width:var(--w);height:var(--h);overflow:hidden}
.bk-page.l{border-radius:calc(5px*var(--u)) calc(46px*var(--u)) calc(46px*var(--u)) calc(6px*var(--u))/calc(5px*var(--u)) calc(6px*var(--u)) calc(6px*var(--u)) calc(6px*var(--u))}
.bk-page.r{border-radius:calc(46px*var(--u)) calc(5px*var(--u)) calc(6px*var(--u)) calc(46px*var(--u))/calc(6px*var(--u)) calc(5px*var(--u)) calc(6px*var(--u)) calc(6px*var(--u))}
.bk-one .bk-page.r{border-radius:calc(4px*var(--u))}
.bk-paper{position:absolute;inset:0;background-size:100% 100%}.bk-page.l>.bk-paper{transform:scaleX(-1)}.bk-page.r>.bk-paper.bk-turned{transform:scaleY(-1)}.bk-page.l>.bk-paper.bk-turned{transform:scale(-1)}.bk-ring{position:absolute;width:calc(120px*var(--u));height:calc(120px*var(--u));background:center/contain no-repeat}
.bk-page.bk-modern>.bk-paper{background-color:#fdfdfb}
.bk-gut{position:absolute;inset:0;pointer-events:none}
.bk-page.l>.bk-gut{background:linear-gradient(270deg,#28140680 0,#2814063d 2.4%,#28140617 7%,#28140600 13%,#fff0 60%,#0000000a 100%)}
.bk-page.r>.bk-gut{background:linear-gradient(90deg,#28140680 0,#2814063d 2.4%,#28140617 7%,#28140600 13%,#fff0 60%,#0000000a 100%)}
.bk-one .bk-page.r>.bk-gut{background:linear-gradient(90deg,#28140659 0,#28140626 2%,#28140600 8%)}
.bk-tpage{display:flex;flex-direction:column;justify-content:center;align-items:stretch}
.bk-num{position:absolute;font-family:var(--bk-ff);font-weight:700;line-height:1;text-align:center;color:var(--bk-ink)}
.bk-old .bk-num{left:0;right:0;font-size:calc(var(--bk-f)*.86);font-style:italic;font-weight:400}
.bk-old .bk-num::before{content:'~ '}.bk-old .bk-num::after{content:' ~'}
.bk-fancy .bk-num{width:calc(38px*var(--u));height:calc(26px*var(--u));line-height:calc(26px*var(--u));font-size:calc(var(--bk-f)*.84);color:#8a1d18}
.bk-modern .bk-num{font-size:calc(var(--bk-f)*.76);letter-spacing:.04em;color:#4a4f58}
.bk-modern.l .bk-num{text-align:left}.bk-modern.r .bk-num{text-align:right}
.bk-modern .bk-num::before{content:'';position:absolute;top:calc(-9px*var(--u));width:calc(22px*var(--u));height:calc(3px*var(--u));border-radius:9px;background:var(--bk-rub)}.bk-modern.l .bk-num::before{left:0}.bk-modern.r .bk-num::before{right:0}
.bk-tail{position:absolute;left:0;right:0;top:46%;height:calc(34px*var(--u));background:center/contain no-repeat;opacity:.55}
.bk-inib{position:absolute;inset:-12.5%;background:center/100% 100% no-repeat}
.bk-ini>b{color:#ffe9ab;text-shadow:0 0 calc(2px*var(--u)) #1d0d05,0 calc(1.5px*var(--u)) 0 #1d0d05,calc(1.2px*var(--u)) 0 0 #1d0d05,calc(-1.2px*var(--u)) 0 0 #1d0d05,0 calc(-1.2px*var(--u)) 0 #1d0d05,0 0 calc(9px*var(--u)) #1d0d0590}
.bk-orn{width:100%;background:center/contain no-repeat}.bk-modern .bk-orn{background:var(--bk-rub);width:3.2em;border-radius:9px;font-size:calc(var(--bk-f)*1.1)}
.bk-cast{top:0;width:var(--w);height:var(--h);opacity:0;pointer-events:none}.bk-cast.l{left:0;background:linear-gradient(270deg,#1a0b02 10%,#1a0b0280)}.bk-cast.r{right:0;background:linear-gradient(90deg,#1a0b02 10%,#1a0b0280)}
.bk-ribbon{left:calc(50% + 7px*var(--u));bottom:calc(var(--pad)*-1 - 15px*var(--u));width:calc(15px*var(--u));height:calc(40px*var(--u));background:linear-gradient(90deg,#0003,#fff3 40%,#0002),var(--rib);clip-path:polygon(0 0,100% 0,100% 100%,50% 78%,0 100%)}
.bk-one .bk-ribbon{left:14%}
.bk-leaf{left:50%;top:0;height:var(--h);width:0;transform-style:preserve-3d;pointer-events:none}.bk-one .bk-leaf{left:0}
.bk-strip{position:absolute;left:0;top:0;height:var(--h);transform-style:preserve-3d;transform-origin:0 50%}
.bk-face{position:absolute;left:0;top:0;height:100%;overflow:hidden;backface-visibility:hidden;-webkit-backface-visibility:hidden}.bk-face.b{transform:rotateY(180deg)}
.bk-face>u{position:absolute;inset:0;opacity:0;text-decoration:none}.bk-face>u.a{background:linear-gradient(90deg,#1a0b02,#1a0b0200)}.bk-face>u.z{background:linear-gradient(270deg,#1a0b02,#1a0b0200)}
.bk-peel{width:0;height:0;bottom:0;transition:width .16s ease-out,height .16s ease-out;pointer-events:none}
.bk-peel.r{right:0;background:linear-gradient(135deg,#0000 0,#0000 30%,#00000040 48%,#0000 50%),linear-gradient(135deg,var(--paper) 50%,var(--next) 50.5%);border-radius:calc(9px*var(--u)) 0 0 0;box-shadow:calc(-3px*var(--u)) calc(-3px*var(--u)) calc(7px*var(--u)) #0004}
.bk-peel.l{left:0;background:linear-gradient(225deg,#0000 0,#0000 30%,#00000040 48%,#0000 50%),linear-gradient(225deg,var(--paper) 50%,var(--next) 50.5%);border-radius:0 calc(9px*var(--u)) 0 0;box-shadow:calc(3px*var(--u)) calc(-3px*var(--u)) calc(7px*var(--u)) #0004}
.bk-hovr .bk-peel.r,.bk-hovl .bk-peel.l{width:calc(44px*var(--u));height:calc(44px*var(--u))}
.bk-hovr .bk-slot.r,.bk-hovl .bk-slot.l{cursor:pointer}
.bk-lid{left:50%;top:0;width:0;height:var(--h);transform-style:preserve-3d;transform-origin:0 50%}.bk-one .bk-lid{left:0}
.bk-lid>div{position:absolute;backface-visibility:hidden;-webkit-backface-visibility:hidden}
.bk-lidded>.l,.bk-lidded>.bk-spinebar{visibility:hidden}
.bk-half{right:0;top:0;width:var(--bw);height:var(--h);transform:rotateY(180deg);transform-origin:100% 50%}
.bk-half .bk-board.l{right:0}.bk-half .bk-stack.l,.bk-half .bk-slot.l{left:auto;right:0}
.bk-cover{background:var(--cloth),linear-gradient(100deg,var(--c2) 0,var(--c1) 7%,var(--c) 9%,var(--c1) 40%,var(--c) 100%);border-radius:calc(5px*var(--u)) calc(13px*var(--u)) calc(13px*var(--u)) calc(5px*var(--u));box-shadow:inset 0 0 0 calc(1.5px*var(--u)) var(--c3),inset 0 calc(3px*var(--u)) calc(2px*var(--u)) #ffffff40,inset 0 calc(-4px*var(--u)) calc(3px*var(--u)) #00000038;overflow:hidden}
.bk-cover>div{position:absolute}
.bk-cframe{inset:6% 6.5% 6% 13%;border:calc(3px*var(--u)) solid var(--gilt);border-radius:calc(8px*var(--u));box-shadow:inset 0 0 0 calc(5px*var(--u)) #0000,inset 0 0 0 calc(6.5px*var(--u)) var(--gilt)}
.bk-ctitle{inset:14% 14% 14% 20%;display:flex;flex-direction:column;justify-content:center;gap:calc(16px*var(--u));text-align:center;color:var(--gilt);font-weight:700;font-family:${FONTS.fancy};overflow:hidden;overflow-wrap:anywhere;text-shadow:0 calc(1.5px*var(--u)) 0 #0005}
.bk-b-modern .bk-ctitle{font-family:${FONTS.modern};text-align:start}.bk-b-modern .bk-cframe{border-width:0 0 0 calc(9px*var(--u));border-radius:0;box-shadow:none}
.bk-ctitle span{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:5;overflow:hidden;line-height:1.15;flex:none}
.bk-tome{position:absolute;left:0;top:0;width:0;height:0;transform-style:preserve-3d}.bk-tome>div{position:absolute}
.bk-stage{position:absolute;left:0;top:0;transform-origin:0 0;pointer-events:none}.bk-stage>*{pointer-events:auto}
.bk-case{position:absolute;top:0;bottom:0;left:50%;overflow:hidden;isolation:isolate;box-shadow:0 0 calc(50px*var(--u)) #000a;background:var(--back);animation:bk-rise .26s cubic-bezier(.2,1.1,.4,1)}
@keyframes bk-rise{from{transform:translateY(calc(46px*var(--u)));opacity:0}}
.bk-post{position:absolute;top:0;bottom:0;width:calc(30px*var(--u));background:var(--post);background-size:100% auto;box-shadow:inset calc(3px*var(--u)) 0 0 #fff3,inset calc(-4px*var(--u)) 0 0 #0004;z-index:3}
.bk-post.l{left:0}.bk-post.r{right:0}.bk-post::after{content:'';position:absolute;top:0;bottom:0;width:calc(26px*var(--u))}
.bk-post.l::after{left:100%;background:linear-gradient(90deg,#0a0301a6,#0a030100)}.bk-post.r::after{right:100%;background:linear-gradient(270deg,#0a0301a6,#0a030100)}
.bk-scroll{position:absolute;left:calc(30px*var(--u));right:calc(30px*var(--u));top:0;will-change:transform}
.bk-row{position:absolute;left:0;right:0}
.bk-row::before{content:'';position:absolute;inset:0 0 auto;height:calc(90px*var(--u));background:linear-gradient(#0a0301b8,#0a030100)}
.bk-plank{position:absolute;left:0;right:0;height:calc(30px*var(--u));background:linear-gradient(#ffffff38 0,#fff0 14%,#0000 74%,#0000004d),var(--plank);background-size:auto,auto 100%;box-shadow:0 calc(3px*var(--u)) 0 var(--w3),0 calc(12px*var(--u)) calc(14px*var(--u)) #0007;z-index:2}
.bk-plank::before{content:'';position:absolute;left:0;right:0;bottom:100%;height:calc(9px*var(--u));background:linear-gradient(#0a030180,#0a030130),var(--plank);clip-path:polygon(calc(8px*var(--u)) 0,calc(100% - 8px*var(--u)) 0,100% 100%,0 100%)}
.bk-books{position:absolute;left:calc(24px*var(--u));right:calc(24px*var(--u));bottom:calc(33px*var(--u));display:flex;align-items:flex-end;gap:calc(2px*var(--u))}
.bk-spine{position:relative;flex:none;cursor:pointer;border-radius:calc(7px*var(--u)) calc(7px*var(--u)) calc(3px*var(--u)) calc(3px*var(--u))/calc(5px*var(--u)) calc(5px*var(--u)) calc(3px*var(--u)) calc(3px*var(--u));background:linear-gradient(90deg,#0000006b 0,#0000 17%,#ffffff57 31%,#ffffff1f 45%,#0000 62%,#00000073 100%),var(--cloth),var(--c);box-shadow:inset 0 calc(2px*var(--u)) 0 #fff5,inset 0 0 0 calc(1.2px*var(--u)) var(--c3),calc(3px*var(--u)) 0 calc(5px*var(--u)) #0006;transform-origin:50% 100%;transition:transform .17s cubic-bezier(.2,1.7,.5,1),box-shadow .12s}
.bk-spine>i{position:absolute;left:0;right:0;display:block}
.bk-rib{height:calc(9px*var(--u));margin:0 calc(-1.5px*var(--u));border-radius:calc(4px*var(--u));background:linear-gradient(90deg,#0007 0,#0000 18%,#fff8 32%,#0000 60%,#0008 100%),linear-gradient(var(--c1),var(--c2));box-shadow:0 calc(2px*var(--u)) calc(2px*var(--u)) #0006}
.bk-fancy>.bk-rib{background:linear-gradient(90deg,#4a2806b0 0,#0000 18%,#fffbd8 32%,#0000 60%,#3a1c04c0 100%),#dba32c}
.bk-line{height:calc(3px*var(--u));background:linear-gradient(90deg,#0006,#0000 20%,#fff6 32%,#0000 60%,#0006),var(--gilt)}
.bk-patch{background:linear-gradient(90deg,#0007 0,#0000 18%,#ffffff2e 32%,#0000 60%,#0007 100%),var(--label);box-shadow:inset 0 calc(1.5px*var(--u)) 0 var(--gilt),inset 0 calc(-1.5px*var(--u)) 0 var(--gilt)}
.bk-gem{height:calc(13px*var(--u));background:center/contain no-repeat}
.bk-st{position:absolute;left:0;right:0;display:flex;align-items:center;justify-content:center;writing-mode:vertical-rl;white-space:pre;font-weight:800;line-height:1.14;color:var(--tc);overflow:hidden;text-shadow:0 0 calc(1.5px*var(--u)) var(--ts)}
.bk-st{text-orientation:sideways}.bk-stacked{writing-mode:horizontal-tb}.bk-stacked>div{display:flex;flex-direction:row-reverse;align-items:flex-start}.bk-stacked span{width:1.16em}.bk-stacked b{display:block;height:1.08em;line-height:1.08em;font-weight:inherit}.bk-st span{display:block;text-align:center}
.bk-spine.bk-old .bk-st{font-family:${FONTS.old};font-weight:700}.bk-spine.bk-fancy .bk-st{font-family:${FONTS.fancy};font-weight:700}
.bk-spine.bk-on{z-index:6;transform:translateY(calc(-17px*var(--u))) rotate(var(--lean,-3deg)) scale(1.07);box-shadow:inset 0 0 0 calc(1.2px*var(--u)) var(--c3),0 0 0 calc(4px*var(--u)) #fff6d2,0 0 0 calc(7px*var(--u)) #f2a71b,0 calc(12px*var(--u)) calc(16px*var(--u)) #000a}
.bk-spine.bk-out{visibility:hidden}
.bk-prop{flex:none;margin-left:auto;align-self:flex-end;background:center bottom/contain no-repeat;filter:drop-shadow(calc(4px*var(--u)) calc(1px*var(--u)) calc(4px*var(--u)) #0007)}
.bk-prop+.bk-prop{margin-left:calc(14px*var(--u))}
.bk-sign{position:absolute;left:50%;top:0;transform:translateX(-50%);width:var(--sw);height:var(--sh);z-index:8;transition:translate .26s ease-in;pointer-events:none}
.bk-swing{position:absolute;inset:0;transform-origin:50% -60px}
.bk-rope{position:absolute;top:-10px;height:calc(var(--rp) + 16px);width:calc(8px*var(--u));background:repeating-linear-gradient(155deg,#e3bf7d 0 calc(4px*var(--u)),#a87a3a calc(4px*var(--u)) calc(6px*var(--u)));border-radius:4px;box-shadow:0 0 0 calc(1.2px*var(--u)) #5a3714}
.bk-sboard{position:absolute;left:0;right:0;top:var(--rp);bottom:0;border-radius:calc(16px*var(--u));background:linear-gradient(#ffffff3d,#fff0 16%,#0000 80%,#0004),var(--plank);background-size:auto,auto 100%;box-shadow:inset 0 0 0 calc(3px*var(--u)) var(--w3),0 calc(5px*var(--u)) 0 var(--w3),0 calc(14px*var(--u)) calc(20px*var(--u)) #0008}
.bk-label{position:absolute;inset:calc(11px*var(--u)) calc(15px*var(--u));border-radius:calc(8px*var(--u));background:linear-gradient(#fffaea,#f7e6bf);box-shadow:inset 0 0 0 calc(2px*var(--u)) #c79a55,inset 0 0 0 calc(4px*var(--u)) #fff8e2,inset 0 0 0 calc(5px*var(--u)) #dcb878;color:#43260f;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:calc(5px*var(--u)) calc(20px*var(--u));text-shadow:none}
.bk-label b{display:block;max-width:100%;font-weight:900;line-height:1.12;white-space:pre}.bk-label small{display:block;max-width:100%;font-weight:700;line-height:1.2;font-size:calc(16px*var(--u));color:#7a4c20;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:calc(2px*var(--u))}
.bk-reading .bk-sign{translate:0 -110%}
.bk-dim{position:absolute;inset:0;background:radial-gradient(ellipse,#150802b3,#0b0401eb);opacity:0;pointer-events:none}
.bk-foot{position:absolute;left:50%;bottom:calc(9px*var(--k));transform:translateX(-50%);z-index:9;max-width:calc(100vw - 16px);padding:calc(8px*var(--k)) calc(20px*var(--k)) calc(9px*var(--k));border-radius:calc(15px*var(--k));background:linear-gradient(#ffffff2e,#fff0 20%,#0000 76%,#0005),linear-gradient(var(--fd),var(--fd)),var(--plank);background-size:auto,auto,auto 100%;box-shadow:inset 0 0 0 calc(2.5px*var(--k)) var(--w3),inset 0 0 0 calc(4px*var(--k)) var(--fl),0 calc(4px*var(--k)) 0 var(--w3),0 calc(9px*var(--k)) calc(14px*var(--k)) #0008;color:#fff4da;white-space:nowrap}
.bk-foot .tb-hintbar{font:800 calc(15px*var(--k))/1.1 ${UI};flex-wrap:nowrap;gap:calc(20px*var(--k));justify-content:center;text-shadow:0 1px 0 #0009}
.bk-foot .tb-hintbar>span{cursor:pointer}.bk-foot kbd.tb-key.tb-key{text-shadow:none;height:calc(21px*var(--k));min-width:calc(21px*var(--k));padding:0 calc(6px*var(--k));border-radius:calc(6px*var(--k));font-size:calc(12px*var(--k));background:#fff1cc;color:#43260f;box-shadow:0 calc(2.5px*var(--k)) 0 #b98c4e}.bk-foot kbd .tb-key-ico{transform:scale(var(--k))}
.bk-arrow{position:absolute;width:calc(60px*var(--k));height:calc(67px*var(--k));z-index:9;cursor:pointer;background:center/contain no-repeat;filter:drop-shadow(0 calc(4px*var(--k)) calc(5px*var(--k)) #0009);transition:opacity .15s,scale .12s;animation:bk-bob 1.3s ease-in-out infinite alternate}
.bk-arrow.l{animation-name:bk-bobl}.bk-arrow:hover{scale:1.12}.bk-arrow:active{scale:.94}
.bk-arrow.bk-off{opacity:0;pointer-events:none}
@keyframes bk-bob{to{translate:calc(6px*var(--k)) 0}}@keyframes bk-bobl{to{translate:calc(-6px*var(--k)) 0}}
.bk-view{position:relative;width:100%;height:100%;overflow:hidden;user-select:none;-webkit-user-select:none}
.bk-scale{position:absolute;left:50%;top:50%;width:0;height:0;transform-origin:0 0}
${TEXT_CSS}`;
function ensureCss() {
  if (document.getElementById('bk-css')) return;
  const s = document.createElement('style'); s.id = 'bk-css'; s.textContent = CSS; document.head.appendChild(s);
}
const ARROW = (d) => picture('arrow' + d, () => svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 70 78"><g transform="${d < 0 ? 'matrix(-1 0 0 1 70 0)' : ''}"><path d="M17 11C17 5 23 3 28 6L59 33C64 37 64 41 59 45L28 72C23 75 17 73 17 67Z" fill="#5c2f0b" stroke="#5c2f0b" stroke-width="9" stroke-linejoin="round"/><path d="M17 11C17 5 23 3 28 6L59 33C64 37 64 41 59 45L28 72C23 75 17 73 17 67Z" fill="#ffc22e"/><path d="M17 39H63C63 41 61 43 59 45L28 72C23 75 17 73 17 67Z" fill="#f29a16"/><path d="M23 14L48 36" stroke="#fff3bd" stroke-width="6" stroke-linecap="round"/></g></svg>`));
const PLANT = () => svgUrl('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 170"><g stroke="#1f3a1c" stroke-width="3" stroke-linejoin="round"><g fill="#4f9a45"><path d="M58 108C30 96 12 74 14 46C40 54 58 78 60 108Z"/><path d="M62 108C90 96 108 74 106 46C80 54 62 78 60 108Z"/></g><g fill="#6fbf57"><path d="M60 110C38 84 40 40 60 10C80 40 82 84 60 110Z"/><path d="M58 112C36 112 14 102 6 84C28 78 50 90 60 112Z"/><path d="M62 112C84 112 106 102 114 84C92 78 70 90 60 112Z"/></g></g><g fill="none" stroke="#c9ee9f" stroke-width="3" stroke-linecap="round"><path d="M60 98V34M50 98C38 88 28 76 24 62M70 98C82 88 92 76 96 62"/></g><g stroke="#5a2411" stroke-width="3.4" stroke-linejoin="round"><path d="M28 122H92L84 167H36Z" fill="#d0673a"/><path d="M22 106H98V124H22Z" fill="#e58450"/></g><path d="M34 128L40 163" stroke="#f6b184" stroke-width="5" stroke-linecap="round"/><path d="M28 111H70" stroke="#f9c39c" stroke-width="4" stroke-linecap="round"/></svg>');
const CANDLE = () => svgUrl('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 170"><defs><radialGradient id="g"><stop stop-color="#ffe9a0" stop-opacity=".85"/><stop offset="1" stop-color="#ffb52e" stop-opacity="0"/></radialGradient></defs><circle cx="42" cy="34" r="34" fill="url(#g)"/><path d="M42 8C54 24 56 34 50 42C46 47 38 47 34 42C28 34 34 22 42 8Z" fill="#ffb02a" stroke="#b9560c" stroke-width="2.5"/><path d="M42 24C48 33 48 39 42 42C36 39 37 33 42 24Z" fill="#fff6c9"/><g stroke="#5c3a10" stroke-width="3.2" stroke-linejoin="round"><path d="M29 54C32 48 52 48 55 54V122H29Z" fill="#fbf1d8" stroke="#a88a58"/><path d="M29 54C33 60 30 78 35 78S37 62 42 62S46 92 50 90S50 60 55 54C50 49 34 49 29 54Z" fill="#fffdf3" stroke="none"/><circle cx="68" cy="140" r="11" fill="none" stroke-width="10"/><circle cx="68" cy="140" r="11" fill="none" stroke="#e0a933" stroke-width="5"/><path d="M22 118H62L58 136H26Z" fill="#e0a933"/><path d="M6 146H78C76 162 64 167 42 167S8 162 6 146Z" fill="#cf942a"/></g><path d="M16 152H50" stroke="#ffe9a0" stroke-width="4" stroke-linecap="round"/><path d="M35 88V114" stroke="#fff" stroke-width="4" stroke-linecap="round"/></svg>');

// ------------------------------------------------------------------ fitting short text into a small place
let pen; const widthOf = (t, font) => { pen ||= document.createElement('canvas').getContext('2d'); pen.font = font; return pen.measureText(t).width; };
const WIDE = /[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uff60]/;
function fitLines(text, L, room, max, min, weight, family, most = 4) {
  text = text.replace(/\s+/g, ' ').trim().slice(0, 240); if (!text) return { size: min, lines: [] };
  const words = text.split(' ').flatMap((w, i) => { const sp = i ? ' ' : ''; return WIDE.test(w) ? graphemes(w).map((g, j) => (j ? '' : sp) + g) : [sp + w]; });
  const wrap = (s, hard) => { // hard: cut words that are longer than a line
    const font = `${weight} ${s}px ${family}`, out = []; let cur = '';
    for (const w of words) {
      if (widthOf(cur + w, font) <= L) { cur += w; continue; }
      if (cur.trim()) out.push(cur.trim()); cur = w.trimStart();
      if (widthOf(cur, font) > L) { if (!hard) return null; let part = ''; for (const g of graphemes(cur)) { if (part && widthOf(part + g, font) > L) { out.push(part); part = g; } else part += g; } cur = part; }
    }
    if (cur.trim()) out.push(cur.trim()); return out;
  };
  for (const hard of [false, true]) for (let s = max; s >= min; s -= 0.5) { const l = wrap(s, hard); if (l && l.length <= most && l.length * s * 1.14 <= room) return { size: s, lines: l }; }
  const lines = wrap(min, true), n = clamp(Math.floor(room / (min * 1.14)), 1, most), out = lines.slice(0, n); let last = graphemes(out[n - 1]);
  while (last.length && widthOf(last.join('') + '\u2026', `${weight} ${min}px ${family}`) > L) last = last.slice(0, -1);
  out[n - 1] = last.join('').trimEnd() + '\u2026'; return { size: min, lines: out };
}

// ------------------------------------------------------------------ covers and spines
const giltOn = (c) => (lum(c) > 0.34 ? '#5a2f0c' : '#ffdf86');
function coverVars(e, book) {
  const c = book.color, gilt = giltOn(c);
  return css(e, { '--c': c, '--c1': light(c, 0.2), '--c2': dark(c, 0.36), '--c3': dark(c, 0.62), '--gilt': gilt, '--cloth': picture('cloth', clothPicture), '--rib': lum(c) > 0.09 && rgb(c)[0] > rgb(c)[2] * 1.4 ? '#2f66b3' : '#c0342c' });
}
function makeSpine(book, w, ht, u) {
  const e = coverVars(h('div', 'bk-spine bk-' + book.page), book); css(e, { width: w + 'px', height: ht + 'px' });
  const style = book.page, bit = (cls, top, hh) => { const i = h('i', cls); i.style.top = top * 100 + '%'; if (hh) i.style.height = hh * 100 + '%'; e.appendChild(i); return i; };
  let a = 0.13, z = 0.84, on = book.color;
  if (style === 'old') { on = lum(book.color) < 0.05 ? light(book.color, 0.16) : dark(book.color, 0.55); e.style.setProperty('--label', on); bit('bk-patch', a = 0.15, 0.62); z = 0.77; for (const t of [0.045, 0.115, 0.775, 0.9]) bit('bk-rib', t); }
  else if (style === 'fancy') { for (const t of [0.04, 0.13, 0.8, 0.92]) bit('bk-rib', t); for (const t of [0.076, 0.85]) bit('bk-gem', t).style.backgroundImage = picture('gem', () => svgUrl('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 26 26"><path d="M13 1L25 13L13 25L1 13Z" fill="#f0c552" stroke="#4e2c0d" stroke-width="2"/><circle cx="13" cy="13" r="4.4" fill="#b8352b" stroke="#4e2c0d" stroke-width="1.4"/></svg>')); a = 0.175; z = 0.79; }
  else { bit('bk-line', 0.05); bit('bk-line', 0.075); bit('bk-line', 0.9); a = 0.11; z = 0.87; }
  const tc = lum(on) > 0.3 ? '#33190a' : style === 'modern' ? '#ffffff' : '#ffe7a3'; css(e, { '--tc': tc, '--ts': lum(on) > 0.3 ? '#fff6' : '#000a' });
  const family = style === 'old' ? FONTS.old : style === 'fancy' ? FONTS.fancy : UI, L = (z - a) * ht - 10 * u, big = Math.min(w * 0.46, ht * 0.115), small = Math.max(9.5, 11.5 * u), stacked = WIDE.test(book.title); let size, text;
  if (stacked) { // Chinese, Japanese, Korean: upright signs one under the other, columns from right to left
    const g = graphemes(book.title.trim().slice(0, 240)); size = big; const per = () => Math.max(1, Math.floor(L / (size * 1.08))), fits = () => { const n = Math.ceil(g.length / per()); return n <= 3 && n * size * 1.16 <= w * 0.84; }; while (size > small && !fits()) size -= 0.5;
    const n = clamp(Math.floor(w * 0.84 / (size * 1.16)), 1, 3), k = per(), cut = g.length > n * k ? [...g.slice(0, n * k - 1), '\u22ee'] : g; text = h('div', ''); for (let c = 0; c * k < cut.length; c++) text.append(h('span', '', ...cut.slice(c * k, c * k + k).map((x) => h('b', '', x))));
  } else { const f = fitLines(book.title, L, w * 0.8, big, small, style === 'modern' ? 800 : 700, family, 6); size = f.size; text = h('div', '', ...f.lines.map((l) => h('span', '', l))); }
  const t = css(h('div', 'bk-st' + (stacked ? ' bk-stacked' : ''), text), { top: a * 100 + '%', height: (z - a) * 100 + '%', 'font-size': size + 'px' }); e.appendChild(t);
  return e;
}
function makeCover(book, w, ht, u) {
  const e = coverVars(h('div', 'bk-cover'), book); css(e, { width: w + 'px', height: ht + 'px' });
  const f = fitLines(book.title || ' ', w * 0.62, ht * 0.5, 58 * u, 17 * u, 700, FONTS[book.page === 'modern' ? 'modern' : 'fancy'], 6);
  const t = h('div', 'bk-ctitle', h('span', '', ...f.lines.flatMap((l, i) => (i ? [' ', l] : [l])))); t.firstChild.style.fontSize = f.size + 'px';
  if (book.author.trim()) { const a = h('span', '', book.author.trim().slice(0, 120)); a.style.fontSize = 21 * u + 'px'; a.style.webkitLineClamp = 2; t.append(a); }
  e.append(h('div', 'bk-cframe'), t, ...['tr', 'br'].map((k) => h('div', 'bk-corner ' + k))); return e;
}

// ------------------------------------------------------------------ the open book (shared by play and the editor's preview)
function createBook(book, geo) {
  const { W, H, u, two, per } = geo, style = book.page, box = geo.box[style], max = { thin: 9, medium: 15, thick: 24 }[book.spine] * u, pad = 13 * u, bw = W + max + pad * 1.15;
  const measure = createDomMeasure(document, geo, style), cut = createPaginator({ book, measure, lines: box.lines });
  const root = coverVars(h('div', `bk-book bk-b-${style}${two ? '' : ' bk-one'}`), book), paper = PAPER[style], rub = style === 'modern' ? inkOn(book.color, '#fdfdfb', 7) : style === 'fancy' ? '#8a1d18' : '#5a2410';
  css(root, { width: W * per + 'px', height: H + 'px', '--u': u, '--w': W + 'px', '--h': H + 'px', '--bw': bw + 'px', '--pad': pad + 'px', '--ul': two ? W - bw + 'px' : -pad + 'px', '--ur': W - bw + 'px', '--e2': EDGE[style][1], '--paper': style === 'modern' ? '#e6e6e3' : mix(paper, '#b0702a', 0.22), '--next': style === 'modern' ? '#f3f3f0' : mix(paper, '#b0702a', 0.07), '--bk-ink': INK[style], '--bk-rub': rub, '--bk-tink': style === 'modern' ? '#15171c' : style === 'fancy' ? '#8a1d18' : '#42210d' });
  const sheet = picture(`${style}:${style === 'fancy' ? W + 'x' + H + ':' + sharp(geo) : (H / W).toFixed(1)}`, () => (style === 'old' ? oldPaper(W, H) : style === 'fancy' ? fancyPaper(geo) : svgUrl('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#fdfdfb"/></svg>')));
  const part = (cls, ...k) => { const e = h('div', cls, ...k); return e; };
  const board = (s) => part('bk-board ' + s, ...(s === 'l' ? ['tl', 'bl'] : ['tr', 'br']).map((k) => part('bk-corner ' + k)));
  const stack = { l: part('bk-stack l'), r: part('bk-stack r') }, slot = { l: part('bk-slot l'), r: part('bk-slot r') }, cast = { l: part('bk-cast l'), r: part('bk-cast r') }; slot.l.dataset.act = 'prev'; slot.r.dataset.act = 'next';
  const both = two ? ['l', 'r'] : ['r'];
  root.append(part('bk-under'), ...both.map(board), part('bk-spinebar'), ...(style === 'modern' ? [] : [part('bk-ribbon')]), ...both.map((s) => stack[s]), ...both.map((s) => slot[s]), ...both.map((s) => part('bk-peel ' + s)), ...both.map((s) => cast[s]));

  function makePage(i, side) {
    const p = i == null ? null : cut.ensure(i), e = part(`bk-page bk-${style} ${side}`); pageVars(e, geo, style);
    const bg = part('bk-paper'); if (style !== 'modern') bg.style.backgroundImage = sheet; e.append(bg);
    if (style === 'old') { const n = hash('p' + (i ?? 1) + book.id); if (n & 1) bg.classList.add('bk-turned'); if (n % 5 === 2) { const r = css(part('bk-ring'), { left: 12 + (n >> 4) % 50 + '%', top: (n >> 9) % 3 ? '70%' : '6%', transform: `rotate(${n % 360}deg)`, 'background-image': picture('ring', ringPicture) }); e.append(r); } }
    const x = { left: (side === 'l' ? W - box.inner - box.width : box.inner) + 'px', top: box.top + 'px', width: box.width + 'px', height: box.height + 'px' };
    if (p?.kind === 'title') { const t = css(part('bk-tpage'), x); fillTitle(t, p.title, p.author, p.size, (o) => { if (style !== 'modern') o.style.backgroundImage = picture('fl' + style, () => svgUrl(style === 'fancy' ? GILT : FLEURON('#6b3d18'))); }); e.append(t); }
    else if (p && p.chunks.length) { const t = css(part('bk-body'), x); e.append(t); fillBody(t, p.chunks, geo, style, paintInitial); }
    else if (i != null && style !== 'modern') { const t = part('bk-tail'); t.style.backgroundImage = picture('fl' + style, () => svgUrl(style === 'fancy' ? GILT : FLEURON('#6b3d18'))); e.append(t); }
    if (p) {
      e.dataset.page = i; const n = i + (cut.titled ? 0 : 1);
      if (n > 0 && p.chunks.length) { const t = part('bk-num'); t.append(String(n)); const y = style === 'fancy' ? (H + box.top + box.height + 17.4 * u) / 2 - 14 * u : style === 'old' ? box.top + box.height + (H - box.top - box.height) * 0.42 : H - box.lh * 1.75;
        css(t, style === 'fancy' ? { left: (side === 'l' ? W - box.inner - box.width / 2 : box.inner + box.width / 2) - 19 * u + 'px', top: y + 'px' } : style === 'old' ? { top: y + 'px' } : { left: x.left, width: x.width, top: y + 'px' }); e.append(t); }
    }
    e.append(part('bk-gut')); return e;
  }
  const put = (s, e) => { slot[s].replaceChildren(e); };
  const edges = (el2, side, t) => { const d = side === 'l' ? -1 : 1, n = Math.max(1, Math.round(t / (1.7 * u))), s = []; for (let i = 1; i <= n; i++) s.push(`${(d * i * t / n).toFixed(1)}px ${(i * t / n * 0.36).toFixed(1)}px 0 ${i % 2 ? EDGE[style][0] : EDGE[style][1]}`); s.push(`${(d * t).toFixed(1)}px ${(t * 0.4 + 2 * u).toFixed(1)}px ${(4 * u).toFixed(1)}px #0007`); el2.style.boxShadow = s.join(','); };
  let at = 0, turn = null, lid = null, shown = -1;
  const rest = () => { const p = cut.progress(at); edges(stack.l, 'l', 1.7 * u + (max - 1.7 * u) * p); edges(stack.r, 'r', 1.7 * u + (max - 1.7 * u) * (1 - (cut.done && at + per >= cut.pages.length ? 1 : p))); };
  function show(i) { at = i; if (two) { put('l', makePage(at, 'l')); put('r', makePage(at + 1, 'r')); } else put('r', makePage(at, 'r')); shown = at; rest(); }
  const has = (d) => (d < 0 ? at > 0 : !!cut.ensure(at + per));

  // ---- a turning page: the sheet bends in strips, its free edge leading
  function makeLeaf(front, back) {
    const w = W / STRIPS, leafEl = part('bk-leaf'), strips = []; let parent = leafEl;
    for (let k = 0; k < STRIPS; k++) {
      const s = part('bk-strip'), f = part('bk-face f', front.cloneNode(true)), b = part('bk-face b', back.cloneNode(true)), over = k < STRIPS - 1 ? 0.7 : 0; s.style.width = w + 'px'; f.style.width = b.style.width = w + over + 'px'; if (over) b.style.left = '0px';
      f.firstChild.style.left = -k * w + 'px'; b.firstChild.style.left = -(W - (k + 1) * w - over) + 'px'; const sh = [f, b].map((x) => { const a = h('u', 'a'), z = h('u', 'z'); x.append(a, z); return [a, z]; });
      s.append(f, b); parent.appendChild(s); parent = s; strips.push({ s, sh });
    }
    return { el: leafEl, strips, w };
  }
  function bend(p) { // p 0..1 of the way over, always counted from the side it started on
    const { leaf: lf, dir } = turn, lag = 0.42, ang = []; let mean = 0;
    for (let k = 0; k < STRIPS; k++) { const a = 180 * ease(clamp(p * (1 + lag) - lag * (1 - (k + 0.5) / STRIPS))); ang.push(dir > 0 ? a : 180 - a); mean += ang[k] / STRIPS; }
    const shade = (a, back) => (back ? (a < 90 ? 0.45 : 0.45 * (1 - (a - 90) / 90) ** 1.25) : a > 90 ? 0.3 : 0.3 * (a / 90) ** 1.6);
    for (let k = 0; k < STRIPS; k++) {
      const { s, sh } = lf.strips[k], a0 = k ? (ang[k] + ang[k - 1]) / 2 : ang[0], a1 = k < STRIPS - 1 ? (ang[k] + ang[k + 1]) / 2 : ang[k]; s.style.transform = `translateX(${k ? lf.w : 0}px) rotateY(${(-(ang[k] - (k ? ang[k - 1] : 0))).toFixed(2)}deg)`;
      sh[0][0].style.opacity = shade(a0, false); sh[0][1].style.opacity = shade(a1, false); sh[1][0].style.opacity = shade(a1, true); sh[1][1].style.opacity = shade(a0, true);
    }
    cast.r.style.opacity = 0.42 * (1 - mean / 180); cast.l.style.opacity = 0.38 * ease((mean - 55) / 95); if (!two) lf.el.style.opacity = clamp((178 - mean) / 30);
  }
  function endTurn() { if (!turn) return; const t = turn; turn = null; t.leaf.el.remove(); cast.l.style.opacity = cast.r.style.opacity = 0; show(t.to); }
  function startTurn(dir, dur) {
    endTurn(); if (!has(dir)) return false; const to = at + dir * per; if (!dur) { show(to); return true; }
    const blank = () => makePage(null, 'l'), cur = at; let leafEl;
    if (two) { leafEl = dir > 0 ? makeLeaf(slot.r.firstChild, makePage(to, 'l')) : makeLeaf(makePage(to + 1, 'r'), slot.l.firstChild); if (dir > 0) put('r', makePage(to + 1, 'r')); else put('l', makePage(to, 'l')); }
    else { leafEl = makeLeaf(dir > 0 ? slot.r.firstChild : makePage(to, 'r'), blank()); if (dir > 0) put('r', makePage(to, 'r')); else put('r', makePage(cur, 'r')); }
    turn = { dir, to, t: 0, dur, leaf: leafEl }; root.append(leafEl.el); bend(0); return true;
  }

  // ---- the cover, for opening and closing
  function setLid(q) { // 0 closed .. 1 open
    if (q >= 1) { if (lid) { lid.remove(); lid = null; root.classList.remove('bk-lidded'); } return; }
    if (!lid) {
      const hc = H + pad * 2, front = css(makeCover(book, two ? bw : bw + pad * 1.1, hc, u), { left: two ? '0' : -pad * 1.1 + 'px', top: -pad + 'px' }), back = part('bk-half', board('l'), ...(two ? [stack.l.cloneNode(true), part('bk-slot l', slot.l.firstChild.cloneNode(true))] : []));
      lid = part('bk-lid', back, front); root.append(lid); root.classList.add('bk-lidded');
    }
    lid.style.transform = `rotateY(${(-180 * q).toFixed(2)}deg)`;
  }
  return {
    el: root, cut, geo, bw, pad, book, show, setLid, startTurn, endTurn, has, get at() { return at; }, get turning() { return !!turn; }, get shown() { return shown; },
    tick(dt) { if (!turn) return; turn.t += dt; const p = turn.t / turn.dur; if (p >= 1) endTurn(); else bend(0.35 * p + 0.65 * (2 * p - p * p)); },
    bendTo(p) { if (turn) { turn.t = p * turn.dur; bend(p); } },
    work(ms) { if (cut.done) return false; const t = performance.now(); while (!cut.done && performance.now() - t < ms) cut.next(); if (cut.done && !turn) rest(); return !cut.done; }, // determinism-ok: ui time slice
    dispose() { turn = null; measure.dispose(); root.remove(); },
  };
}

export function bookPreview(el, book, { spread = 0 } = {}) {
  if (!hasDom() || !el) return { update() {}, pages: 0, spreads: 0, spread: 0, done: true, goTo() {}, dispose() {} };
  ensureCss(); const geo = bookGeometry(1280, 720), view = h('div', 'bk-view'), scale = h('div', 'bk-scale'); view.append(scale); el.append(view);
  let bk = null, timer = 0, dead = false, want = Math.max(0, spread | 0);
  const fit = () => { if (!bk || dead) return; const bw = bk.bw * 2 + 12, bh = geo.H + bk.pad * 2 + 36; view.style.height = ''; if (el.clientWidth && view.clientHeight < 24) view.style.height = el.clientWidth * bh / bw + 'px'; const k = Math.min(view.clientWidth / bw, view.clientHeight / bh); if (k > 0) scale.style.transform = `scale(${k})`; };
  const work = () => { timer = 0; if (!dead && bk?.work(6)) timer = setTimeout(work, 16); };
  const go = (s) => { want = Math.max(0, s | 0); let i = want * 2; if (!bk.cut.ensure(i)) i = Math.max(0, bk.cut.pages.length - 1 >> 1) * 2; bk.show(i); };
  const update = (b) => { if (dead) return; clearTimeout(timer); timer = 0; bk?.dispose(); bk = createBook(normalizeBook(b || {}), geo); css(bk.el, { left: -geo.W + 'px', top: -geo.H / 2 + 'px' }); scale.append(bk.el); go(want); fit(); if (bk.work(8)) timer = setTimeout(work, 16); };
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null; update(book); ro?.observe(el);
  return {
    update, get pages() { return bk ? bk.cut.pages.length : 0; }, get spreads() { return Math.ceil(this.pages / 2); }, get spread() { return bk ? bk.at / 2 : 0; }, get done() { return !bk || bk.cut.done; },
    goTo(s) { if (!dead) go(s); }, dispose() { if (dead) return; dead = true; clearTimeout(timer); ro?.disconnect(); bk?.dispose(); view.remove(); bk = null; },
  };
}

// ------------------------------------------------------------------ the reader
export function openReader(o = {}) {
  if (!hasDom()) return null;
  ensureCss(); const { ctx } = o, given = Array.isArray(o.books) ? o.books : [], books = given.map((b, i) => normalizeBook(b || {}, i)), shelf = o.mode !== 'book', wood = /^#[0-9a-f]{6}$/i.test(o.style?.wood) ? o.style.wood : '#a4693a', still = calm();
  if (!shelf && !books.length) return null;
  const play = (name, pitch = 1, volume = 0.5) => { try { ctx?.audio?.play?.(name, { pitch, volume }); } catch (e) {} };
  let sel = clamp(o.index | 0, 0, Math.max(0, books.length - 1)), view = null, state = shelf ? 'shelf' : 'book', open = 0, want = 0, from = null, tome = null, anchor = null, closed = false, scrollY = 0, scrollTo = 0, rows = [], geo, sw = 0, sh = 0, resizeT = -1, wheelT = 0, hover = '', mouse = null, geoKey = '';

  const root = h('div', 'bk-root' + (still ? ' bk-calm' : '')); root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', o.title || (shelf ? 'Bookcase' : bookTitle(books[sel])));
  const plank = picture('plank' + wood, () => png(woodPicture(light(wood, 0.16), 900, 64, 1, 4)));
  const w3 = dark(wood, 0.62), foot = h('div', 'bk-foot'), arrows = { l: h('div', 'bk-arrow l bk-off'), r: h('div', 'bk-arrow r bk-off') }, stage = h('div', 'bk-stage'), dim = h('div', 'bk-dim'), sign = h('div', 'bk-sign'), box = h('div', 'bk-case'), scroll = h('div', 'bk-scroll');
  arrows.l.dataset.act = 'prev'; arrows.r.dataset.act = 'next'; arrows.l.style.backgroundImage = ARROW(-1); arrows.r.style.backgroundImage = ARROW(1);
  css(root, { '--plank': plank, '--w3': w3, '--fd': dark(wood, 0.66) + 'd0', '--fl': light(wood, 0.3) + '70' });
  if (shelf) { css(root, { '--back': picture('back' + wood, () => png(turned(woodPicture(dark(wood, 0.5), 720, 960, 7, 12)))), '--post': picture('post' + wood, () => png(turned(woodPicture(light(wood, 0.08), 900, 64, 1, 8)))) }); box.append(scroll, h('div', 'bk-post l'), h('div', 'bk-post r')); }
  root.append(h('div', 'bk-veil'), ...(shelf ? [box, sign] : []), dim, stage, arrows.l, arrows.r, foot);

  // ---- shelf
  function buildShelf() {
    const w = sw, ht = sh, u = clamp(Math.min(ht / 720, w / 640), 0.62, 3), su = clamp(Math.min(ht / 720, w / 520), 0.6, 2.4), signH = 118 * su, footH = 62 * clamp(su, 0.8, 2); root.style.setProperty('--u', u);
    const post = 30 * u, side = 24 * u, gap = 2 * u, maxIn = Math.min(w * (w < 700 ? 0.96 : 0.9), 1240 * u) - 2 * post - 2 * side, region = ht - signH - footH;
    const ratio = { thin: 0.175, medium: 0.25, thick: 0.35 }, sum = books.reduce((a, b) => a + ratio[b.spine], 0), plate = 66 * u; let bh = Math.min(region - plate, 400 * u, 480);
    if (sum * bh + gap * books.length > maxIn) bh = Math.min(228 * u, (region - 40 * u) * 0.62 + 40 * u); // more than one shelf: smaller books, so the next row peeks in
    bh = Math.max(110, bh); const rowH = bh + plate, wide = books.map((b) => Math.round(ratio[b.spine] * bh)), tall = books.map((b, i) => Math.round(bh * (0.86 + (hash(b.id + b.title + i) % 1000) / 1000 * 0.13)));
    rows = []; let row = [], used = 0; books.forEach((b, i) => { if (row.length && used + wide[i] + gap > maxIn) { rows.push(row); row = []; used = 0; } row.push(i); used += wide[i] + gap; }); rows.push(row);
    const propH = bh * 0.62, inner = rows.length > 1 ? maxIn : Math.min(maxIn, Math.max(used + bh * 0.55 + 26 * u, 560 * u)), caseW = inner + 2 * post + 2 * side; css(box, { width: caseW + 'px', 'margin-left': -caseW / 2 + 'px' });
    scroll.textContent = ''; const y0 = signH + Math.max(0, rows.length === 1 ? (region - rowH) / 2 : 0), n = rows.length + 3; box.spines = [];
    for (let r = -1; r < n; r++) {
      const e = css(h('div', 'bk-row'), { top: y0 + r * rowH + 'px', height: rowH + 'px' }), list = rows[r] || [];
      if (list.length) {
        const line = h('div', 'bk-books'); let room = inner;
        list.forEach((i, k) => { const s = makeSpine(books[i], wide[i], tall[i], u); s.dataset.act = 'spine'; s.dataset.i = i; if (!k) s.style.setProperty('--lean', '2.4deg'); box.spines[i] = s; line.append(s); room -= wide[i] + gap; });
        if (r === rows.length - 1) for (const [make, key, k, wh] of [[PLANT, 'plant', 0.62, 0.706], [CANDLE, 'candle', 0.56, 0.53]]) { const pw = propH * wh * (k / 0.62), need = pw + (key === 'plant' ? 24 : 70) * u; if (room > need) { const p = css(h('div', 'bk-prop'), { width: pw + 'px', height: bh * k + 'px', 'background-image': picture(key, make) }); line.append(p); room -= need; } }
        e.append(line);
      }
      const p = h('div', 'bk-plank'); p.style.top = rowH - 30 * u + 'px'; e.append(p); scroll.append(e);
    }
    box.m = { rowH, y0, signH, region, max: Math.max(0, y0 + rows.length * rowH - (ht - footH) + 6 * u) };
    css(sign, { '--sw': Math.min(w * 0.92, 660 * su) + 'px', '--sh': signH - 8 * su + 'px', '--rp': 14 * su + 'px', '--u': su }); sign.su = su; pick(sel, true, true);
  }
  const rowOf = (i) => Math.max(0, rows.findIndex((r) => r.includes(i)));
  function aim(snap) { const m = box.m; scrollTo = clamp(m.y0 + (rowOf(sel) + 0.5) * m.rowH - (m.signH + m.region / 2), 0, m.max); if (snap || still) scrollY = scrollTo; paintScroll(); }
  const paintScroll = () => { scroll.style.transform = `translateY(${-scrollY.toFixed(1)}px)`; };
  function pick(i, follow = true, quiet = false) {
    if (!books.length) { drawSign('Nothing to read here', ''); return; }
    const moved = i !== sel; box.spines[sel]?.classList.remove('bk-on'); sel = i; const b = books[i]; box.spines[i]?.classList.add('bk-on'); if (follow) aim(quiet); if (moved || quiet) drawSign(bookTitle(b, i), b.author.trim(), !quiet); if (moved && !quiet) play('ui_hover', 0.92 + (i % 6) * 0.05, 0.5);
  }
  function drawSign(title, author, swing) {
    const su = sign.su, wd = parseFloat(sign.style.getPropertyValue('--sw')) - 78 * su, f = fitLines(title, wd, (author ? 45 : 62) * su, 36 * su, 15 * su, 900, UI, 3), rope = (k) => css(h('div', 'bk-rope'), { [k]: '13%' });
    const small = author ? [h('small', '', author.slice(0, 160))] : [], label = h('div', 'bk-label', ...f.lines.map((l) => css(h('b', '', l), { 'font-size': f.size + 'px' })), ...small), sw = h('div', 'bk-swing', rope('left'), rope('right'), h('div', 'bk-sboard', label)); sign.replaceChildren(sw);
    if (swing && !still) sw.animate?.([{ transform: 'rotate(1.1deg)' }, { transform: 'rotate(-.8deg)' }, { transform: 'rotate(.35deg)' }, { transform: 'none' }], { duration: 420, easing: 'ease-out' });
  }

  // ---- book
  const leftOf = () => (geo.two ? geo.cx - geo.W : (geo.w - view.bw + view.pad * 1.1) / 2); // one page: centre the page with its cover and edges
  function place() { css(view.el, { left: leftOf() + 'px', top: geo.cy - geo.H / 2 + 'px' }); stage.append(view.el); css(stage, { width: geo.w + 'px', height: geo.h + 'px', transform: geo.z === 1 ? 'none' : `scale(${geo.z})`, perspective: 2300 * geo.u + 'px', 'perspective-origin': `${geo.cx}px ${geo.cy}px` }); }
  const rectOf = (s) => { const r = s.getBoundingClientRect(), z = geo.z; return { x: r.right / z, y: (r.top + r.height / 2) / z, h: s.offsetHeight / z, w: s.offsetWidth / z }; }; // on the scaled stage
  function fly() { // the closed book on its way between shelf and hands
    const b = books[sel], hc = geo.H + view.pad * 2, w0 = from.w / from.h * hc, sp = css(makeSpine(b, w0, hc, geo.u), { left: -w0 + 'px', top: -hc / 2 + 'px', transform: 'rotateY(-90deg)', 'transform-origin': '100% 50%', transition: 'none', position: 'absolute' });
    tome = css(h('div', 'bk-tome', css(makeCover(b, view.bw, hc, geo.u), { left: '0', top: -hc / 2 + 'px' }), sp), { '--u': geo.u }); stage.append(tome);
  }
  function openBook(i) {
    sel = i; const s = shelf ? box.spines[i] : null; from = s ? rectOf(s) : null;
    view?.dispose(); view = createBook(books[i], geo); view.show(0); anchor = null; place(); state = 'book'; want = 1; open = still ? 1 : 0; root.classList.add('bk-reading');
    if (from && !still) fly();
    s?.classList.add('bk-out'); play('ui_open', 0.95, 0.5); play('whoosh', 1.25, 0.3); pose(); hints(); try { o.onOpenBook?.(given[i], i); } catch (e) { console.error('[book reader]', e); }
  }
  function pose() { // open: 0 on the shelf .. 1 lying open
    const split = from ? 0.46 : 0, hc = geo.H + view.pad * 2, shift = geo.two ? -view.bw / 2 : 0, gx = geo.two ? geo.cx : leftOf(), flying = from && tome && open < split; if (shelf) dim.style.opacity = ease(open * 1.6);
    if (tome) { tome.style.display = flying ? '' : 'none'; if (flying) { const q = open / split, m = ease(q), lift = Math.sin(q * Math.PI) * 26 * geo.u, k = from.h / hc + (1 - from.h / hc) * m; tome.style.transform = `translate3d(${from.x + (gx + shift - from.x) * m}px,${from.y + (geo.cy - from.y) * m - lift}px,0) scale(${k}) rotateY(${90 * (1 - ease(q * 1.25 - 0.2))}deg)`; } }
    view.el.style.visibility = flying ? 'hidden' : ''; if (flying) return;
    const q = ease((open - split) / (1 - split)); view.setLid(q); view.el.style.transform = q >= 1 ? '' : `translate(${shift * (1 - q)}px,${from ? 0 : (1 - q) * 46 * geo.u}px)`; view.el.style.opacity = from ? '' : clamp(open * 5);
    if (open >= 1 && tome) { tome.remove(); tome = null; }
  }
  function shut() { // the book goes back: to its shelf, or away
    if (!view || want === 0) return; view.endTurn(); want = 0; play('ui_back', 0.9, 0.5); hints();
    if (still) { open = 0; stowed(); return; }
    if (shelf && !tome) { from = rectOf(box.spines[sel]); fly(); }
  }
  function stowed() { view.dispose(); view = null; tome?.remove(); tome = null; if (!shelf) { close(); return; } state = 'shelf'; dim.style.opacity = 0; root.classList.remove('bk-reading'); box.spines[sel]?.classList.remove('bk-out'); play('furniture_place', 1.3, 0.35); hints(); }
  function turnPage(d, repeat) {
    if (!view || want === 0) return; if (open < 1) { open = 1; pose(); }
    const busy = view.turning; view.endTurn();
    if (view.startTurn(d, still ? 0 : repeat ? 0.17 : busy ? 0.34 : 0.62)) { anchor = view.cut.pages[view.at + d * (still ? 0 : geo.per)]?.pos || null; play('ui_page', 0.92 + (view.at % 5) * 0.04, 0.7); hints(); return; }
    if (!repeat) { play('ui_error', 1.2, 0.18); if (!still) view.el.animate?.([{ translate: '0' }, { translate: d * -9 * geo.u + 'px' }, { translate: d * 4 * geo.u + 'px' }, { translate: '0' }], { duration: 210 }); }
  }
  let hintKey = '';
  function hints(force) {
    const reading = state === 'book' && want === 1, key = reading ? 'b' : 's';
    if (force || key !== hintKey) { hintKey = key; foot.innerHTML = reading || !shelf ? hintHTML([[['left', 'right'], 'Turn page'], ['back', shelf ? 'Back to shelf' : 'Close']]) : hintHTML([books.length > 1 ? [rows.length > 1 ? ['up', 'down', 'left', 'right'] : ['left', 'right'], 'Choose'] : null, books.length ? ['confirm', 'Read'] : null, ['back', 'Leave']]); const acts = reading || !shelf ? ['', 'back'] : [books.length > 1 ? '' : null, books.length ? 'read' : null, 'back'].filter((x) => x !== null); [...foot.querySelectorAll('.tb-hintbar>span')].forEach((e, i) => { if (acts[i]) e.dataset.act = acts[i]; else e.style.cursor = 'default'; }); }
    const live = reading && open >= 1 && !view.turning; if (live || !reading || open < 1) { arrows.l.classList.toggle('bk-off', !live || !view.has(-1)); arrows.r.classList.toggle('bk-off', !live || !view.has(1)); }
  }
  function layout() {
    sw = root.clientWidth || innerWidth; sh = root.clientHeight || innerHeight; geo = bookGeometry(sw, sh); const k = clamp(Math.min(sh / 720, sw / 420), 0.7, 2.2), z = geo.z; root.style.setProperty('--k', k); if (shelf) buildShelf();
    const aw = 60 * k, ah = 67 * k, edge = (geo.cx - geo.W - 40 * geo.u) * z; for (const s of ['l', 'r']) { const far = s === 'l' ? 'left' : 'right'; arrows[s].style.left = arrows[s].style.right = ''; css(arrows[s], geo.two ? { [far]: Math.max(8, (edge - aw) / 2.4) + 'px', top: geo.cy * z - ah / 2 + 'px' } : { [far]: '7%', top: sh - geo.foot + 2 * k + 'px', width: 58 * k + 'px', height: 58 * k + 'px' }); if (geo.two) { arrows[s].style.width = arrows[s].style.height = ''; } }
    if (view) { const b = view.book; view.dispose(); tome?.remove(); tome = null; view = createBook(b, geo); let i = view.cut.indexOf(anchor); i -= i % geo.per; view.show(i); place(); if (shelf) { box.spines[sel].classList.add('bk-out'); from = null; } open = want ? 1 : 0; if (want) pose(); }
    hints(true);
  }
  const back = () => { if (state === 'book') shut(); else { play('ui_back', 0.85, 0.5); close(); } };

  // ---- input
  const keys = manualKeys(), nav = panelNav({ keys, id: 'book-reader', pause: true, el: root }), codes = new Set(MENU_ACTIONS.flatMap((a) => menuCodes(a)));
  const onKey = (e) => { if (codes.has(e.code)) { e.preventDefault(); if (!e.repeat) keys.feed(e.code, e.type === 'keydown'); } e.stopPropagation(); e.stopImmediatePropagation(); };
  const onBlur = () => keys.clear(), onResize = () => { const k = innerWidth + 'x' + innerHeight; if (k !== geoKey) { geoKey = k; resizeT = 0.12; } };
  // the paused world does not read the gamepad, so the reader does: d-pad or stick to move, A or X to read, B or Start to go back
  const PAD = { 0: 'Enter', 1: 'Escape', 2: 'Enter', 4: 'ArrowLeft', 5: 'ArrowRight', 9: 'Escape', 12: 'ArrowUp', 13: 'ArrowDown', 14: 'ArrowLeft', 15: 'ArrowRight' };
  let padWas = null; // null: whatever is held as the reader opens does not count until it is let go
  function readPad() {
    let pads = []; try { pads = [...(navigator.getGamepads?.() || [])].filter((g) => g && g.connected !== false); } catch (e) {}
    const now = new Set();
    for (const g of pads) {
      for (const b in PAD) if (g.buttons[b]?.pressed) now.add(PAD[b]);
      const [x = 0, y = 0] = g.axes || []; if (Math.abs(x) > 0.55) now.add(x > 0 ? 'ArrowRight' : 'ArrowLeft'); else if (Math.abs(y) > 0.55) now.add(y > 0 ? 'ArrowDown' : 'ArrowUp');
    }
    if (!padWas) { padWas = new Map([...now].map((c) => [c, false])); return; }
    for (const c of now) if (!padWas.has(c)) { padWas.set(c, true); if (c !== 'Escape') keys.feed(c, true); }
    for (const [c, live] of [...padWas]) if (!now.has(c)) { padWas.delete(c); if (live && c === 'Escape') keys.feed(c, true); if (live) keys.feed(c, false); } // going back waits for the button to be let go, so the game underneath never sees it held
  }
  function steer(k) {
    if (k.back) { back(); return; }
    if (state === 'book') { const d = k.dx || (k.tabNext ? 1 : k.tabPrev ? -1 : k.confirm ? 1 : 0); if (d) turnPage(d, k.rx && !!k.dx); return; }
    if (!books.length) return; const n = books.length; if (k.confirm) { openBook(sel); return; }
    const d = k.dx || (k.tabNext ? 1 : k.tabPrev ? -1 : 0); if (d) { const j = sel + d; pick(k.rx && k.dx ? clamp(j, 0, n - 1) : (j + n) % n); return; }
    if (k.dy && rows.length > 1) { const r = rowOf(sel), rr = k.ry ? clamp(r + k.dy, 0, rows.length - 1) : (r + k.dy + rows.length) % rows.length, mid = (i) => box.spines[i].offsetLeft + box.spines[i].offsetWidth / 2, x = mid(sel); if (rr !== r) pick(rows[rr].reduce((a, b) => (Math.abs(mid(b) - x) < Math.abs(mid(a) - x) ? b : a))); }
  }
  const actOf = (e) => e.target.closest?.('[data-act]');
  const onClick = (e) => {
    e.stopPropagation(); const t = actOf(e), a = t?.dataset.act;
    if (a === 'back') back(); else if (a === 'read') { if (state === 'shelf') openBook(sel); } else if (a === 'prev') turnPage(-1); else if (a === 'next') turnPage(1);
    else if (a === 'spine' && state === 'shelf') { pick(+t.dataset.i, false); openBook(sel); }
    else if (state === 'book' ? !e.target.closest('.bk-book,.bk-foot,.bk-tome') : !e.target.closest('.bk-case,.bk-foot,.bk-sign')) back();
  };
  const onMove = (e) => {
    if (mouse && Math.abs(e.clientX - mouse[0]) + Math.abs(e.clientY - mouse[1]) <= 4) return; const first = !mouse; mouse = [e.clientX, e.clientY]; const t = actOf(e), a = t?.dataset.act;
    if (state === 'shelf') { if (a === 'spine' && !first && +t.dataset.i !== sel) pick(+t.dataset.i, false); return; }
    hover = a === 'next' ? 'r' : a === 'prev' ? 'l' : ''; peel();
  };
  const peel = () => { if (!view) return; view.el.classList.toggle('bk-hovr', hover === 'r' && !view.turning && view.has(1)); view.el.classList.toggle('bk-hovl', hover === 'l' && !view.turning && view.has(-1)); };
  const onWheel = (e) => { e.preventDefault(); e.stopPropagation(); if (state === 'shelf') { if (box.m) scrollTo = clamp(scrollTo + e.deltaY, 0, box.m.max); } else if (wheelT <= 0 && Math.abs(e.deltaY) > 4) { wheelT = 0.24; turnPage(Math.sign(e.deltaY)); } };
  const hold = (e) => e.stopPropagation(), noMenu = (e) => { e.preventDefault(); e.stopPropagation(); };

  // ---- every frame
  let wasTurning = false;
  function tick(dt) {
    if (closed) return; if (!nav.isOpen) { close(); return; } // the world was torn down under us
    if (resizeT > 0 && (resizeT -= dt) <= 0) { view?.endTurn(); layout(); }
    wheelT -= dt; readPad(); steer(nav.update(dt)); if (closed) return;
    if (Math.abs(scrollTo - scrollY) > 0.3) { scrollY += (scrollTo - scrollY) * Math.min(1, dt * 13); paintScroll(); }
    if (view && open !== want) { open = want ? Math.min(1, open + dt / (from ? 0.95 : 0.6)) : Math.max(0, open - dt / (from ? 0.62 : 0.34)); if (!open && !want) { stowed(); return; } pose(); if (open === 1) hints(); }
    if (view) { view.tick(dt); if (view.turning !== wasTurning) { wasTurning = view.turning; hints(); peel(); } if (!view.turning && open === want) view.work(5); }
  }
  let loop = null; const offGlyphs = onGlyphChange(() => { if (!closed) hints(true); });
  function close() {
    if (closed) return; closed = true; loop?.stop(); offGlyphs();
    globalThis.removeEventListener('keydown', onKey, true); globalThis.removeEventListener('keyup', onKey, true); globalThis.removeEventListener('blur', onBlur); globalThis.removeEventListener('resize', onResize);
    try { nav.dispose(); } catch (e) {} keys.clear(); view?.dispose(); view = null; root.remove(); try { o.onClose?.(); } catch (e) { console.error('[book reader]', e); }
  }
  (document.getElementById('ui') || document.body).appendChild(root);
  globalThis.addEventListener('keydown', onKey, true); globalThis.addEventListener('keyup', onKey, true); globalThis.addEventListener('blur', onBlur); globalThis.addEventListener('resize', onResize);
  root.addEventListener('click', onClick); root.addEventListener('mousemove', onMove); root.addEventListener('wheel', onWheel, { passive: false }); root.addEventListener('pointerdown', hold); root.addEventListener('mousedown', hold); root.addEventListener('contextmenu', noMenu);
  geoKey = innerWidth + 'x' + innerHeight; nav.open(); layout(); if (!shelf) openBook(sel); else play('ui_open', 1, 0.5);
  loop = domLoop(tick);
  return { close, get isOpen() { return !closed; }, el: root, __qa: { get view() { return view; }, get state() { return state; }, get sel() { return sel; }, get open() { return open; } } };
}
