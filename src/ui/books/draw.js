// The look of readable books in cut paper, drawn on the picture's own pixels (ui/handheld/pane.js). Everything in units; g is the canvas.
//   drawPage(g, page, number, style, side, more)   a page from 0, 0: its paper, its text, its number; more: a turned-up corner
//   drawBoards(g, book, two, left, right)      the cover lying open under the pages; left, right: how thick the pages on each side are
//   drawCover(g, book, w, h)                   the closed book from the front          drawSpine(g, book, w, h, out)   its back, in a shelf
//   drawCase, drawShelf, drawFloorShadow, drawLip, drawFrame, carve, drawPips   the bookcase, from the back to the front
import { PAGE, BOX, layPage, layTitle } from './layout.js';
import { bookTitle } from '../../systems/books.js';
import { C, fill, flat, face, sunk, under, across, down, tone, rr, disc, poly, turned, clipped } from '../handheld/style.js';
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
// ---- the bookcase, seen from a little above: every book shows its top, every board some of its upper side. Plain wood and books, nothing else
// (w, 29 Dec 2026: "sparser (without the decor objects) and less-stickery")
export const CASE = { head: 46, foot: 13, side: 13, floor: 12, lip: 9, bay: 130 }; // the top board with the name; the plinth; a side board; a board's upper side and its front edge; from one shelf to the next
const lum = (c) => parseInt(c.slice(1, 3), 16) * 0.3 + parseInt(c.slice(3, 5), 16) * 0.59 + parseInt(c.slice(5, 7), 16) * 0.11;
const BOW = 2.5; // how far a round back comes forward
export function drawSpine(g, book, w, h, out = 0) { // from 0, 0 = the top of its back. out: 0 in the row .. 1 pulled out towards the reader, so that more of its top is seen
  const c = book.color, dark = tone(c, -0.34), pale = tone(c, 0.42), light = lum(c) > 165, d = 4 + out * 8, t = Math.max(3, w * 0.13), x1 = w - 1, L = LOOK[book.page];
  const back = (q) => { q.moveTo(0, 0); q.quadraticCurveTo(w / 2, BOW * 2, w, 0); q.lineTo(w, h - BOW); q.quadraticCurveTo(w / 2, h + BOW, 0, h - BOW); q.closePath(); };
  const band = (y, n) => (q) => { q.moveTo(0, y); q.quadraticCurveTo(w / 2, y + BOW * 2, w, y); q.lineTo(w, y + n); q.quadraticCurveTo(w / 2, y + n + BOW * 2, 0, y + n); q.closePath(); };
  // its top: the two boards and the pages between them, going back into the shelf
  flat(g, tone(c, -0.18), (q) => { q.moveTo(1, -d); q.lineTo(x1, -d); q.lineTo(w, 0); q.quadraticCurveTo(w / 2, BOW * 2, 0, 0); q.closePath(); });
  const pages = (q) => { q.moveTo(t, -d); q.lineTo(w - t, -d); q.lineTo(w - t, 0.4); q.quadraticCurveTo(w / 2, BOW * 1.5, t, 0.4); q.closePath(); }; flat(g, L.paper, pages); down(g, pages, -d, 2, 0.3, 0.1, 0.02);
  if (out) { g.save(); g.globalAlpha = 0.35; flat(g, L.low, (q) => { for (const k of [0.25, 0.5, 0.75]) q.rect(t + (w - t * 2) * k - 0.5, -d, 1, d); }); g.restore(); }
  flat(g, tone(c, 0.12), (q) => { q.moveTo(0, -0.4); q.quadraticCurveTo(w / 2, BOW * 2 - 0.4, w, -0.4); q.lineTo(w, 1.4); q.quadraticCurveTo(w / 2, BOW * 2 + 1.4, 0, 1.4); q.closePath(); });
  flat(g, c, back);
  // its binding: raised cords, gilt lines or a broad band
  if (book.page === 'fancy') for (const [y, n] of [[7, 3], [12, 1], [h - 19, 1], [h - 16, 3]]) flat(g, C.goldMid, band(y, n));
  else if (book.page === 'old') for (const y of [9, h - 20]) { flat(g, dark, band(y + 2, 4)); flat(g, tone(c, 0.1), band(y, 4)); flat(g, pale, band(y, 1)); }
  else flat(g, pale, band(h - 27, 11));
  across(g, back, 0, w, 0.42, 0.06, -0.24, -0.08, 0.06, 0.2, 0.5); down(g, back, 0, h, 0, 0, 0.16);
  const name = book.title.trim(), top = book.page === 'modern' ? 12 : 18, room = h - top - (book.page === 'modern' ? 32 : 24);
  if (name) turned(g, w / 2 + 1, top + room / 2 + 2, Math.PI / 2, () => { // a long name takes smaller letters, then two lines
    let o = { size: 0.85 }, lines = [name]; if (textWidth(name, o) > room) { o = { size: 0.72 }; if (textWidth(name, o) > room && w > 28) { lines = wrapText(name, room, o); if (lines.length > 2) lines = [lines[0], lines.slice(1).join(' ')]; } }
    lines.forEach((t, i) => drawText(g, fitText(t, room, o), 0, -7 * o.size + (i - (lines.length - 1) / 2) * 12, { ...o, align: 'center', weight: 3.2, color: light ? C.ink : C.cream }));
  });
  if (!out) { flat(g, '#2a143026', back); }
}
export function drawFloorShadow(g, x, y, w, out) { // where a book stands: dark close to it, soft further off
  g.save(); for (const [n, a] of out ? [[5, 0.1], [2, 0.16]] : [[2, 0.16], [0.5, 0.2]]) { g.globalAlpha = a; flat(g, '#24102a', (q) => q.ellipse(x + w / 2 + 1, y + (out ? 2 : 0), w / 2 + n, 2 + n * 0.6, 0, 0, 7)); } g.restore();
}
export function drawCase(g, wood, inner, x, y, w, h) { // what lies behind the books. x, y, w, h: the whole case. Inside it the shelves are drawn as they scroll
  under(g, rr(x, y, w, h, 4), 3, 6); fill(g, wood, rr(x, y, w, h, 3)); const S = CASE.side, l = x + S, iw = w - S * 2, t = y + CASE.head, ih = h - CASE.head - CASE.foot;
  flat(g, inner, (c) => c.rect(l, t, iw, ih)); flat(g, tone(inner, -0.16), (c) => { for (let i = 1; i < Math.round(iw / 90); i++) c.rect(Math.round(l + (iw * i) / Math.round(iw / 90)), t, 1.5, ih); });
}
export function drawShelf(g, wood, inner, x, y, w) { // one bay: y = the front edge of its board, x, w = between the side boards
  const F = CASE.floor, top = y + CASE.lip - CASE.bay, wall = (c) => c.rect(x, top, w, CASE.bay - CASE.lip - F);
  down(g, wall, top, y - F, 0.5, 0.2, 0.06, 0, 0, 0.12); // the dark under the board above
  across(g, wall, x, x + w, 0.34, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.34);
  flat(g, tone(wood, -0.2), (c) => c.rect(x, y - F, w, F)); down(g, (c) => c.rect(x, y - F, w, F), y - F, y, 0.5, 0.14, 0);
}
export function drawLip(g, wood, x, y, w) { // the front edge of a board, before the books
  face(g, tone(wood, 0.06), (c) => c.rect(x, y, w, CASE.lip), 'wood', { rim: false });
}
export function drawFrame(g, wood, x, y, w, h) { // the top board, the side boards and the plinth, over the shelves
  const S = CASE.side, H = CASE.head, F = CASE.foot, t = y + H - 5;
  for (const [l, s] of [[x, 1], [x + w - S, -1]]) { const q = (c) => c.rect(l, t, S, h - H + 5 - 1); fill(g, wood, q); across(g, q, l, l + S, ...(s > 0 ? [-0.16, 0, 0, 0.16] : [0.16, 0, 0, 0.1])); flat(g, tone(wood, 0.3), (c) => c.rect(s > 0 ? l + S - 1.5 : l, t, 1.5, h - H - F + 5)); }
  face(g, tone(wood, -0.08), rr(x + 3, y + h - F, w - 6, F, 2), 'wood');
  g.save(); g.globalAlpha = 0.28; flat(g, '#24102a', (c) => c.rect(x + S, y + H, w - S * 2, 4)); g.restore();
  under(g, rr(x - 6, y, w + 12, H, 6), 0, 3); fill(g, tone(wood, -0.26), rr(x - 6, y, w + 12, H, 6)); face(g, tone(wood, 0.08), rr(x - 6, y, w + 12, H - 5, 6), 'wood');
}
export function carve(g, wood, text, x, y, o) { // letters cut into the wood: dark, with light on their lower edge. On dark wood they are inlaid in cream
  const pale = lum(wood) > 110; const n = parseInt(wood.slice(1), 16), warm = n >> 16 > (n & 255) + 30; drawText(g, text, x, y + 1.2, { ...o, color: pale ? tone(wood, 0.5) : tone(wood, -0.5) }); drawText(g, text, x, y, { ...o, color: pale ? (warm ? '#4a2616' : tone(wood, -0.7)) : C.cream });
}
export function drawPips(g, wood, x, y, h, n, from, shown) { // which shelves are in view, on the right side board
  const p = Math.min(11, (h - 8) / n), t = y + (h - p * n) / 2; for (let i = 0; i < n; i++) { const on = i >= from - 0.5 && i < from + shown - 0.5, s = disc(x, t + p * (i + 0.5), Math.min(3, p * 0.34)); if (on) fill(g, C.gold, s); else sunk(g, tone(wood, -0.4), s); }
}
