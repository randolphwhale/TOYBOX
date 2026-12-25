// The look of readable books in cut paper, drawn on the picture's own pixels (ui/handheld/pane.js). Everything in units; g is the canvas.
//   drawPage(g, page, number, style, side, more)   a page from 0, 0: its paper, its text, its number; more: a turned-up corner
//   drawBoards(g, book, two, left, right)      the cover lying open under the pages; left, right: how thick the pages on each side are
//   drawCover(g, book, w, h)                   the closed book from the front          drawSpine(g, book, w, h, on)   from the side
//   drawCase, drawPosts, drawPlank, drawPlant, drawTrinket   the bookcase and what else stands in it
import { PAGE, BOX, layPage, layTitle } from './layout.js';
import { bookTitle } from '../../systems/books.js';
import { C, fill, flat, face, under, edges, across, material, tone, rr, disc, poly, star, heart, turned, clipped } from '../handheld/style.js';
import { drawText, drawType, textWidth, fitText, wrapText } from '../handheld/letters.js';

const { W, H, EDGE } = PAGE;
export const LOOK = {
  old: { paper: '#f6e3b8', low: '#e6c98e', ink: '#4a2a18', head: '#8a3a1c', deco: '#b9824a' },
  fancy: { paper: '#fdf1d6', low: '#ecd6a4', ink: '#43263a', head: '#a8233a', deco: '#c98a1a' },
  modern: { paper: '#ffffff', low: '#dfe6ea', ink: '#33304c', head: '#0b6a5f', deco: C.teal },
};
const TILE = [['#2f66b3', '#a9cdf5'], ['#a8233a', '#f3b0a8'], ['#0c7468', '#9fe0cf'], ['#6c43c4', '#d3c0f7']];
const flower = (g, x, y, r, color) => { for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i * Math.PI * 2) / 5; fill(g, color, disc(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.5)); } fill(g, C.gold, disc(x, y, r * 0.42)); };
const leaf = (g, x, y, a, s, color) => turned(g, x, y, a, () => fill(g, color, (c) => { c.moveTo(0, 0); c.quadraticCurveTo(s * 0.5, -s * 0.5, s, 0); c.quadraticCurveTo(s * 0.5, s * 0.5, 0, 0); }));
const write = (g, items, x, y, look) => { for (const it of items) { const color = it.role === 'text' ? look.ink : look.head, o = { size: it.size, color, weight: it.role === 'text' ? 3 : 3.4 }; if (it.type) drawType(g, it.t, x + it.x, y + it.y, { ...o, rtl: true }); else drawText(g, it.t, x + it.x, y + it.y, o); } };
function paper(g, style, side, L) { // a page of its own kind; side 'l' is the mirror of 'r'
  g.save(); if (side === 'l') { g.translate(W, 0); g.scale(-1, 1); }
  if (style === 'old') { // worn at its three free sides
    const p = [[0, 0]], w = [2, 5, 1, 4, 2, 6, 3, 1, 5, 2, 4, 1]; for (let i = 0; i < 9; i++) p.push([(i + 0.6) * 27, w[i] * 0.7]); for (let i = 0; i < 11; i++) p.push([W - w[(i * 5) % 12], 6 + i * 26]); for (let i = 8; i >= 0; i--) p.push([(i + 0.4) * 27, H - w[(i * 7) % 12] * 0.7]); p.push([0, H]);
    const s = poly(...p); face(g, L.paper, s, 'paper'); clipped(g, s, () => { g.strokeStyle = L.low; for (const [w, a] of [[26, 0.22], [15, 0.3], [7, 0.4]]) { g.globalAlpha = a; g.lineWidth = w; g.beginPath(); p.slice(1, -1).forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(-9, 0))); g.lineTo(-9, H); g.stroke(); } g.globalAlpha = 0.4; for (const [x, y, r] of [[196, 250, 17], [60, 268, 11], [214, 60, 9]]) fill(g, L.low, disc(x, y, r)); g.globalAlpha = 1; });
  } else {
    face(g, L.paper, rr(0, 0, W, H, style === 'modern' ? 0 : 3), 'paper');
    if (style === 'fancy') { const B = BOX.fancy, l = B.inner - 9, t = B.top - 10, r = W - B.outer + 9, b = B.top + B.lines * B.pitch + 8; // a ruled frame with flowers where the bars meet
      for (const [c, d, e] of [['#a8233a', 0, 3], ['#2f66b3', 5, 2]]) { fill(g, c, (q) => { q.rect(l, t - d, r - l, e); q.rect(l, b + d - 1, r - l, e); q.rect(r + d - 1, t, e, b - t); }); }
      for (const [x, y, z, c] of [[r + 2, t - 2, 7, '#a8233a'], [r + 3, b + 3, 9, '#2f66b3'], [l, b + 3, 6, '#a8233a']]) { leaf(g, x, y, y < 99 ? 1.9 : -1.9, z * 1.7, '#5f9e47'); leaf(g, x, y, y < 99 ? 2.9 : 3.4, z * 1.5, '#5f9e47'); flower(g, x, y, z, c); } leaf(g, r + 6, 118, 1.2, 14, '#5f9e47'); leaf(g, r + 6, 130, -1.9, 14, '#5f9e47'); flower(g, r + 7, 124, 6, '#a47bf0'); }
    if (style === 'modern') fill(g, L.deco, (c) => c.rect(BOX.modern.inner, 14, 26, 4));
  }
  across(g, (c) => c.rect(0, 0, 34, H), 0, 34, 0.3, 0.12, 0.04, 0); g.restore();
}
const rule = (g, x, y, style, L) => { if (style === 'modern') { fill(g, L.deco, rr(x, y, 40, 5, 2)); return; } fill(g, L.deco, (c) => { c.rect(x - 34, y + 3, 24, 2); c.rect(x + 10, y + 3, 24, 2); }); if (style === 'fancy') flower(g, x, y + 4, 7, '#2f66b3'); else fill(g, L.deco, poly([x, y - 2], [x + 6, y + 4], [x, y + 10], [x - 6, y + 4])); };
export function drawPage(g, page, number, style, side, more) {
  const L = LOOK[style], B = BOX[style], x = side === 'l' ? B.outer : B.inner, y = B.top; paper(g, style, side, L); if (!page) return;
  if (page.kind === 'title') { const t = layTitle(page.title, page.author, page.size, style), top = Math.round(y + Math.max(0, (B.lines * B.pitch - t.h) * 0.42)); write(g, t.items, x, top, L); rule(g, style === 'modern' ? x : x + B.width / 2, top + t.rule, style, L); return; }
  const p = layPage(page.chunks, style); write(g, p.items, x, y, L);
  for (const t of p.tiles) { // the big first letter on its painted square
    const [dark, pale] = TILE[(t.letter.codePointAt(0) + (t.book ? 0 : 1)) % 4], n = t.n, tx = x + t.x, ty = y + t.y, s = n / 24; fill(g, C.goldDark, rr(tx, ty, n, n, 3)); face(g, C.gold, rr(tx, ty, n, n - 2, 3)); fill(g, dark, rr(tx + 3, ty + 3, n - 6, n - 8, 2));
    clipped(g, (c) => c.rect(tx + 3, ty + 3, n - 6, n - 8), () => { for (const [a, b, r] of [[8, 9, 0.7], [n - 9, 10, 2.4], [9, n - 12, -0.7], [n - 9, n - 12, -2.4]]) { leaf(g, tx + a, ty + b, r, n * 0.2, pale); leaf(g, tx + a, ty + b, r + 1.5, n * 0.16, pale); } });
    const w = textWidth(t.letter, { size: s }) + (t.quote ? textWidth(t.quote, { size: s * 0.6 }) + 1 : 0), k = Math.min(1, (n - 10) / w), z = s * k, ly = ty + n / 2 - 8 * z; let lx = tx + n / 2 - (w * k) / 2; if (t.quote) lx += drawText(g, t.quote, lx, ly, { size: z * 0.6, color: C.cream, weight: 3.6 }) + 1; drawText(g, t.letter, lx, ly + 1, { size: z, color: C.goldDark, weight: 3.8 }); drawText(g, t.letter, lx, ly, { size: z, color: C.cream, weight: 3.8 });
  }
  if (number > 0 && page.chunks.length) drawText(g, String(number), x + B.width / 2, H - (style === 'fancy' ? 17 : 20), { size: 0.8, color: L.head, align: 'center' });
  if (!page.chunks.length) rule(g, x + B.width / 2, H / 2, style === 'modern' ? 'old' : style, L);
  if (more) { // the corner lifts: what was there is gone, and its back lies folded over
    const s = side === 'l' ? -1 : 1, e = (side === 'l' ? 0 : W) - s * (style === 'old' ? 5 : 0), b = H - (style === 'old' ? 4 : 0), n = more, edge = poly([e - s * n, b + 9], [e - s * n, b], [e, b - n], [e + s * 9, b - n], [e + s * 9, b + 9]);
    g.save(); g.globalCompositeOperation = 'destination-out'; flat(g, '#000000', edge); g.restore(); const flap = (c) => { c.moveTo(e - s * n, b); c.quadraticCurveTo(e - s * n * 0.72, b - n * 0.5, e - s * n * 0.94, b - n * 0.94); c.quadraticCurveTo(e - s * n * 0.5, b - n * 0.72, e, b - n); c.closePath(); };
    under(g, flap, -s * 1.5, -0.5); face(g, L.low, flap);
  }
}
export function drawBoards(g, book, two, left, right, closing = 1) { // from the spine at 0, 0 = the top of the pages. closing: how much of the left side lies open
  const c = book.color, L = LOOK[book.page], y = -8, h = H + 16, l = two ? -(W + EDGE) * closing : -5, r = W + EDGE; under(g, rr(l, y, r - l, h, 7), 3, 7);
  fill(g, tone(c, -0.35), rr(l, y, r - l, h, 7)); face(g, c, rr(l, y, r - l, h - 4, 7), 'paper'); fill(g, tone(c, -0.35), (q) => q.rect(-5, y, 10, h)); if (book.page === 'fancy') for (const [x, dx] of two && closing > 0.99 ? [[l, 1], [r, -1]] : [[r, -1]]) for (const [cy, dy] of [[y, 1], [y + h - 4, -1]]) fill(g, C.gold, poly([x, cy + dy * 3], [x + dx * 3, cy], [x + dx * 18, cy], [x, cy + dy * 18]));
  const edges = (n, s) => { for (let i = n; i > 0; i--) fill(g, i % 2 ? L.low : tone(L.paper, 0.4), (q) => q.rect(s < 0 ? -W - i : 0, 1 + i * 0.4, W + i, H - 2 + i * 0.3)); }; if (two && closing > 0.99) edges(left, -1); edges(right, 1);
}
export function drawCover(g, book, w, h) { // spine on the left
  const c = book.color, dark = tone(c, -0.35), pale = tone(c, 0.35); fill(g, dark, rr(0, 0, w, h, 6)); face(g, c, rr(0, 0, w, h - 4, 6), 'paper'); across(g, (q) => q.rect(0, 0, 13, h - 4), 0, 13, 0.3, -0.1, 0.25); fill(g, dark, (q) => q.rect(13, 0, 3, h - 4));
  if (book.page === 'modern') fill(g, pale, (q) => q.rect(16, h * 0.62, w - 16, 10)); else { g.strokeStyle = book.page === 'fancy' ? C.gold : pale; g.lineWidth = 3; g.beginPath(); g.roundRect(26.5, 12.5, w - 38, h - 29, 5); g.stroke(); }
  if (book.page === 'fancy') for (const [x, y] of [[26, 12], [w - 11, 12], [26, h - 16], [w - 11, h - 16]]) flower(g, x, y, 8, C.cream);
  const mid = (w + 16) / 2, room = w - 66, name = bookTitle(book); let size = 1.6, lines = wrapText(name, room, { size }); while (size > 1 && (lines.length > 4 || name.split(/\s+/).some((x) => textWidth(x, { size }) > room))) { size -= 0.2; lines = wrapText(name, room, { size }); } if (lines.length > 5) { lines.length = 5; lines[4] = fitText(lines[4] + '...', room, { size }); }
  const p = Math.round(18 * size), author = book.author.trim(), ph = lines.length * p + (author ? 26 : 8) + 14, py = Math.round(h * 0.4 - ph / 2), pl = (d) => poly([mid - room / 2 - 8, py + 1], [mid + room / 2 + 8, py - 1], [mid + room / 2 + 7, py + ph + d], [mid - room / 2 - 9, py + ph + 1 + d]); under(g, pl(3)); fill(g, C.creamDark, pl(3)); face(g, C.cream, pl(0), 'paper');
  lines.forEach((t, i) => drawText(g, t, mid, py + 10 + i * p, { size, align: 'center', color: C.ink, weight: 3.4 })); if (author) drawText(g, fitText(author, room, { size: 0.9 }), mid, py + 14 + lines.length * p, { size: 0.9, align: 'center', color: C.soft });
}
export function drawSpine(g, book, w, h, on) {
  const c = book.color, dark = tone(c, -0.32), pale = tone(c, 0.4), light = parseInt(c.slice(1, 3), 16) * 0.3 + parseInt(c.slice(3, 5), 16) * 0.59 + parseInt(c.slice(5, 7), 16) * 0.11 > 170;
  if (on) fill(g, C.cream, rr(-3, -3, w + 6, h + 3, 6)); face(g, c, rr(0, 0, w, h, 4), 'paper'); const band = book.page === 'fancy' ? C.gold : book.page === 'old' ? dark : pale, bands = book.page === 'modern' ? [[h - 15, 7]] : [[6, 3], [h - 11, 3]]; for (const [y, d] of bands) fill(g, band, (q) => q.rect(0, y, w, d)); across(g, rr(0, 0, w, h, 4), 0, w, 0.34, 0.02, -0.2, 0, 0.12, 0.42);
  const name = book.title.trim(), room = h - 28; if (name) turned(g, w / 2 + 1, 12 + room / 2 + (book.page === 'modern' ? -4 : 0), Math.PI / 2, () => { const o = { size: 0.85 }; drawText(g, fitText(name, room, o), 0, -6, { ...o, align: 'center', weight: 3.2, color: light ? C.ink : C.cream }); });
}
export function drawPlank(g, wood, x, y, w) { fill(g, tone(wood, -0.55), (c) => c.rect(x, y + 11, w, 6)); fill(g, tone(wood, -0.25), (c) => c.rect(x, y, w, 11)); face(g, tone(wood, 0.12), (c) => c.rect(x, y, w, 7), 'wood', { rim: false }); }
export function drawCase(g, wood, x, y, w, h) { // the back and the two posts; the shelves are drawn as they scroll
  flat(g, tone(wood, -0.5), (c) => c.rect(x, y, w, h)); material(g, (c) => c.rect(x, y, w, h), 'wood'); fill(g, tone(wood, -0.56), (c) => { for (let i = x + 44; i < x + w - 10; i += 46) c.rect(i, y, 2, h); });
}
export function drawPosts(g, wood, x, y, w, h) { for (const [l, s] of [[x - 6, 1], [x + w - 10, -1]]) { flat(g, tone(wood, -0.25), (c) => c.rect(l, y, 16, h)); flat(g, tone(wood, 0.12), (c) => c.rect(l, y, 12, h)); across(g, (c) => c.rect(l, y, 12, h), l, l + 12, -0.2, 0, 0.16); if (s > 0) { g.globalAlpha = 0.25; flat(g, '#24102a', (c) => c.rect(l + 16, y, 7, h)); g.globalAlpha = 1; } } }
export function drawPlant(g, x, y) { for (const [a, s] of [[-2.5, 20], [-0.65, 20], [-2, 27], [-1.15, 26], [-1.57, 30]]) leaf(g, x, y - 18, a, s, a < -1.6 ? '#4f8f4a' : '#6cb35a'); fill(g, '#a8482a', poly([x - 12, y - 20], [x + 12, y - 20], [x + 8, y], [x - 8, y])); fill(g, '#cf6a3c', poly([x - 12, y - 20], [x + 7, y - 20], [x + 4, y], [x - 8, y])); fill(g, '#e08150', rr(x - 14, y - 24, 28, 7, 2)); }
// small things that stand where no books are. n: which one; y: the board they stand on
const TRINKETS = [
  (g, x, y) => { fill(g, '#7a4a2a', rr(x - 13, y - 5, 26, 5, 2)); fill(g, C.goldDark, (c) => c.rect(x - 2, y - 12, 4, 8)); g.strokeStyle = C.goldMid; g.lineWidth = 3; g.beginPath(); g.arc(x, y - 30, 20.5, 0.35, 2.75); g.stroke(); face(g, '#4aa8d8', disc(x, y - 31, 17)); clipped(g, disc(x, y - 31, 17), () => { fill(g, '#7cc25a', (c) => { c.moveTo(x - 17, y - 40); c.bezierCurveTo(x - 4, y - 49, x + 4, y - 38, x - 4, y - 33); c.bezierCurveTo(x - 9, y - 29, x - 6, y - 22, x - 13, y - 20); c.closePath(); }); fill(g, '#7cc25a', (c) => { c.moveTo(x + 17, y - 37); c.bezierCurveTo(x + 5, y - 36, x + 3, y - 27, x + 9, y - 23); c.lineTo(x + 17, y - 21); c.closePath(); }); }); edges(g, disc(x, y - 31, 17)); fill(g, C.gold, disc(x - 1, y - 50, 2.6)); }, // a globe
  (g, x, y) => { [['#b34a84', 56, 13], ['#2f8f83', 50, 11], ['#e2b23a', 44, 12]].reduce((b, [c, w, d], i) => { const l = x - w / 2 + [0, 3, -2][i]; face(g, c, rr(l, b - d, w, d, 3), 'paper'); fill(g, '#f6e8c8', (q) => q.rect(l + w - 6, b - d + 2, 6, d - 4)); fill(g, tone(c, 0.45), (q) => q.rect(l + 7, b - d, 3, d)); return b - d; }, y); const t = y - 36; g.strokeStyle = C.redDark; g.lineWidth = 3.4; g.beginPath(); g.arc(x + 10, t - 9, 5.5, -1.3, 1.3); g.stroke(); face(g, C.red, rr(x - 10, t - 17, 20, 17, 4)); fill(g, C.cream, heart(x, t - 8, 9)); }, // books lying down and a mug
  (g, x, y) => { face(g, '#c0703c', poly([x - 26, y - 13], [x + 26, y - 13], [x + 17, y - 2], [x - 17, y - 2]), 'wood'); fill(g, '#8a4b2a', rr(x - 14, y - 3, 28, 3, 1)); fill(g, '#7a4a2a', (c) => c.rect(x - 2, y - 55, 3, 43)); face(g, C.cream, (c) => { c.moveTo(x + 3, y - 53); c.quadraticCurveTo(x + 22, y - 32, x + 21, y - 17); c.lineTo(x + 3, y - 17); c.closePath(); }, 'paper'); face(g, C.red, (c) => { c.moveTo(x - 4, y - 47); c.quadraticCurveTo(x - 19, y - 31, x - 20, y - 17); c.lineTo(x - 4, y - 17); c.closePath(); }, 'paper'); fill(g, C.gold, poly([x + 1, y - 57], [x + 13, y - 53], [x + 1, y - 49])); }, // a toy boat
  (g, x, y) => { const j = (c) => c.roundRect(x - 14, y - 34, 28, 34, 7); g.globalAlpha = 0.35; fill(g, '#d8f3ff', j); g.globalAlpha = 1; for (const [a, b, c] of [[-7, -7, C.gold], [5, -8, C.pink], [-1, -16, C.blue], [-8, -20, C.leaf], [7, -20, C.gold]]) fill(g, c, star(x + a, y + b, 6)); g.strokeStyle = '#e9fbff'; g.lineWidth = 1.5; g.beginPath(); j(g); g.stroke(); g.lineWidth = 2.4; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - 9.5, y - 25); g.lineTo(x - 9.5, y - 13); g.stroke(); face(g, C.teal, rr(x - 12, y - 41, 24, 8, 3)); }, // a jar of paper stars
];
export const drawTrinket = (g, n, x, y) => { g.save(); g.globalAlpha = 0.2; flat(g, '#24102a', (c) => c.ellipse(x, y, 26, 2.5, 0, 0, 7)); g.restore(); TRINKETS[((n % 4) + 4) % 4](g, x, y); };
