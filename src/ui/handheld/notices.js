// Cut paper for what comes and goes during play: messages, the clock, the new-move badge, big words, goals, key strips, scores.
// Every maker comes with its size: xSize(...) -> { w, h } in units, x(g, ...) draws it from 0, 0. Words come laid out (sign.js say()).
import { C, fill, face, sunk, under, dashes, rr, disc, poly, star, turned, clipped, bare, drawKey, keyWidth } from './style.js';
import { drawText, textWidth, chars } from './letters.js';
import { drawWords, sheet, ribbon } from './paper.js';
import { movePicture, PIC } from './movePictures.js';

const PITCH = 19;
// a round scrap with a mark: star (good news), ! (no), i (to know), clock
export function mark(g, x, y, kind, r = 10) {
  const [top, low] = { good: [C.gold, C.goldDark], bad: [C.red, C.redDark], clock: [C.teal, C.tealDark], low: [C.cream, C.creamDark] }[kind] || [C.teal, C.tealDark];
  fill(g, low, disc(x, y + 1.5, r)); face(g, top, disc(x, y, r));
  if (kind === 'good') fill(g, C.cream, star(x, y + 0.5, r * 0.72));
  else if (kind === 'clock' || kind === 'low') { fill(g, kind === 'low' ? C.red : C.cream, disc(x, y, r - 3)); g.strokeStyle = kind === 'low' ? C.cream : C.ink; g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y - 4); g.lineTo(x, y); g.lineTo(x + 3, y + 2); g.stroke(); }
  else drawText(g, kind === 'bad' ? '!' : 'i', x, y - 7, { color: C.cream, align: 'center' });
}
// ---- a message: a cream strip with a coloured one peeking out behind it
const BACK = { good: C.goldMid, bad: C.red, info: C.teal };
export const messageSize = (words, kind) => ({ w: words.w + (kind ? 52 : 30), h: words.lines * PITCH + 18 });
export function message(g, words, kind) {
  const { w, h } = messageSize(words, kind), W = w - 6, H = h - 8, x = kind ? 34 : 13, s = poly([3, 4], [W - 1, 2], [W + 1, H], [2, H + 1]);
  under(g, poly([0, 5], [W + 4, 3], [W + 3, H + 2], [1, H + 3])); face(g, BACK[kind] || C.goldMid, poly([0, 2], [W + 4, 5], [W + 2, H + 3], [1, H + 1])); face(g, C.cream, s, 'paper');
  if (kind) mark(g, 18, 3 + (H - 2) / 2, kind); drawWords(g, words, x, 3 + (H - 2 - words.lines * PITCH) / 2 + 3, PITCH, 1e9, 0);
}
// ---- the clock: a paper tag. Every digit has its own place, so the tag never changes width while it runs
const cell = (c) => (/\d/.test(c) ? 14 : 6.5), run = (t) => [...t].reduce((n, c) => n + cell(c), 0);
export const clockSize = (text, label = '') => ({ w: Math.ceil(run(text) + (label ? textWidth(label) + 8 : 0)) + 50, h: 37 });
export function clock(g, text, { label = '', low = false, left = -1 } = {}) {
  const { w } = clockSize(text, label), W = w - 4, s = poly([2, 2], [W - 1, 1], [W, 30], [1, 31]), ink = low ? C.cream : C.ink;
  under(g, s); fill(g, low ? C.redDark : C.creamDark, s); face(g, low ? C.red : C.cream, poly([2, 2], [W - 1, 1], [W, 27], [1, 28]), 'paper'); mark(g, 17, 14, low ? 'low' : 'clock', 10);
  let x = 33; if (label) { drawText(g, label, x, 8, { color: ink }); x += textWidth(label) + 8; }
  for (const c of text) { drawText(g, c, x + cell(c) / 2, 6, { size: 1.25, weight: 3.2, color: ink, align: 'center' }); x += cell(c); }
  if (left >= 0) clipped(g, s, () => fill(g, low ? C.gold : C.teal, (c) => c.rect(1, 27, Math.round((W - 1) * left), 5)));
}
// ---- big words cut out of paper letter by letter: "Time's up!", "Oops!"
export const shoutSize = (text, size = 3.2) => ({ w: Math.ceil(textWidth(text, { size, gap: 1.4 })) + 28, h: Math.ceil(17 * size) + 26 });
export function shout(g, text, size = 3.2, kind = '') {
  const [top, low] = { bad: [C.red, C.redDark], good: [C.gold, C.goldDark], day: [C.gold, C.goldDark] }[kind] || [C.teal, C.tealDark], o = { size, weight: 3.6, align: 'center' };
  const list = chars(text); let x = 14; const at = list.map((c) => { const w = textWidth(c, { size }), m = x + w / 2; x += w + 2.4 * size; return m; });
  const each = (fn) => list.forEach((c, i) => c.trim() && turned(g, at[i], 12 + 7 * size + (i % 2 ? 2 : -2), i % 2 ? 0.05 : -0.05, () => fn(c, -7 * size)));
  each((c, y) => { g.save(); g.translate(3, 5); drawText(g, c, 0, y, { ...o, color: C.shade, weight: 3.6 + 12 / size }); g.restore(); });
  each((c, y) => drawText(g, c, 0, y, { ...o, color: C.cream, weight: 3.6 + 12 / size })); each((c, y) => { drawText(g, c, 0, y + 2, { ...o, color: low }); drawText(g, c, 0, y, { ...o, color: top }); });
}
// ---- a badge: a sheet with a ribbon across its top, a big name and a line below ("New move")
export const badgeSize = (tag, name, how) => ({ w: Math.max(how ? how.w : 0, textWidth(name, { size: 1.7 }), textWidth(tag) + 50) + 56, h: 62 + (how ? how.lines * 21 + 4 : 0) });
export function badge(g, tag, name, how, o = {}) {
  const { w, h } = badgeSize(tag, name, how), rw = textWidth(tag) + 34; sheet(g, 9, 13, w - 18, h - 24, 0.012, { back: o.color || C.teal, motif: 'stars' }); ribbon(g, (w - rw) / 2, 3, tag, { color: o.color || C.teal, dark: o.dark || C.tealDark });
  drawText(g, name, w / 2, 30, { size: 1.7, weight: 3.4, color: C.ink, align: 'center' }); if (how) drawWords(g, how, (w - how.w) / 2, 60, 21, 1e9, 0);
  for (const [x, y, r] of [[13, 16, 7], [w - 13, h - 14, 8]]) { fill(g, C.goldDark, star(x, y + 1.5, r)); face(g, C.gold, star(x, y, r)); }
}
// ---- a new move, on one line: its name, what to press and a picture of it (movePictures.js). keys: laid out words or null
export const moveSize = (name, keys, picture) => ({ w: Math.ceil(textWidth(name, { size: 1.5 })) + (keys ? keys.w + 12 : 0) + (picture ? PIC + 12 : 0) + 40, h: 66 });
export function move(g, name, keys, picture) {
  const { w, h } = moveSize(name, keys, picture), tag = 'New move', rw = textWidth(tag) + 34, y = 34; sheet(g, 7, 12, w - 15, h - 22, 0.012, { back: C.teal, motif: 'stars' }); ribbon(g, (w - rw) / 2, 2, tag, { color: C.teal, dark: C.tealDark });
  let x = 18; x += drawText(g, name, x, y - 7 + 4, { size: 1.5, weight: 3.4, color: C.ink }) + 12; if (keys) { drawWords(g, keys, x, y + 1, 20, 1e9, 0); x += keys.w + 12; } if (picture) movePicture(g, picture, x - 2, 20);
}
// ---- a new sticker: the sticker itself on a strip and its name. paint(g, x, y, size)
export const stickerSize = (name) => ({ w: Math.max(textWidth(name), textWidth('New sticker!', { size: 0.9 })) + 58, h: 48 });
export function sticker(g, name, paint) {
  const { w } = stickerSize(name), W = w - 5, s = poly([12, 5], [W, 3], [W - 1, 39], [11, 38]); under(g, s); fill(g, C.goldMid, poly([12, 5], [W, 3], [W - 1, 41], [11, 40])); face(g, C.cream, s, 'paper');
  drawText(g, 'New sticker!', 45, 7, { size: 0.9, color: C.redDark }); drawText(g, name, 45, 21, { color: C.ink, weight: 3.3 }); turned(g, 22, 22, -0.1, () => paint(g, 0, 0, 40));
}
// ---- goals. rows = [{ words, done, count, part 0..1 or -1 }]; small: only the current one on a strip
const tick = (g, x, y, done) => { fill(g, done ? C.tealDark : C.greyDark, rr(x, y, 14, 14, 3)); (done ? face : sunk)(g, done ? C.teal : '#ffffff', rr(x + (done ? 0 : 2), y + (done ? 0 : 2), done ? 14 : 10, done ? 12.5 : 10, done ? 3 : 1.5)); if (done) { g.strokeStyle = C.cream; g.lineWidth = 2.6; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(x + 3.5, y + 6.5); g.lineTo(x + 6, y + 9); g.lineTo(x + 10.5, y + 3.5); g.stroke(); } };
const gap = (r) => r.words.lines * 18 + 5, numW = (rows) => Math.max(0, ...rows.map((r) => (r.count ? textWidth(r.count) + 8 : 0)));
function row(g, r, x, y, right) {
  tick(g, x, y, r.done); drawWords(g, r.words, x + 20, y, 18, 1e9, 0); if (r.done) fill(g, C.soft, (c) => { for (let i = 0; i < r.words.lines; i++) { const line = r.words.filter((it) => it.line === i), e = line.at(-1); if (e) c.rect(x + 18, y + 7 + i * 18, e.x + e.w + 3, 1); } });
  if (r.count) drawText(g, r.count, right, y, { align: 'right', color: r.done ? C.soft : C.redDark, weight: 3.3 });
}
export function goalsSize(rows, small, note = '') { return { w: Math.ceil(Math.max(...rows.map((r) => r.words.w)) + numW(rows) + (small ? 42 : 46)), h: small ? rows[0].words.lines * 18 + 16 : rows.reduce((n, r) => n + gap(r), 0) + (note ? 16 : 0) + 19 }; }
export function goals(g, rows, small, note = '') {
  const { w, h } = goalsSize(rows, small, note);
  if (small) { const s = poly([2, 3], [w - 5, 2], [w - 4, h - 7], [1, h - 6]); under(g, s); fill(g, C.creamDark, s); face(g, C.cream, poly([2, 3], [w - 5, 2], [w - 4, h - 9], [1, h - 8]), 'paper'); row(g, rows[0], 9, 7, w - 13); return; }
  sheet(g, 5, 4, w - 13, h - 13, -0.012); let y = 10; if (note) { drawText(g, note, 14, y - 1, { size: 0.9, color: C.soft }); y += 16; } for (const r of rows) { row(g, r, 13, y, w - 16); y += gap(r); }
}
// ---- a quest in full: its name on a ribbon and its steps ticked off. o = { name, color, dark, rows, note, key }; the strip with only the current step is goals(small)
export function questSize(o) { const rows = o.rows.length ? goalsSize(o.rows, false, '') : { w: 0, h: 14 }; return { w: Math.ceil(Math.max(rows.w, textWidth(o.name) + (o.key ? keyWidth(o.key) + 8 : 0) + 58, textWidth(o.note, { size: 0.9 }) + 46)) + 2, h: rows.h + 25 + (o.note ? 17 : 0) }; }
export function quest(g, o) {
  const { w, h } = questSize(o); sheet(g, 6, 12, w - 14, h - 21, -0.01, { back: o.color, motif: 'stars' }); ribbon(g, 2, 3, o.name, { color: o.color, dark: o.dark }); if (o.key) drawKey(g, o.key, w - 14 - keyWidth(o.key), 7);
  let y = 31; for (const r of o.rows) { row(g, r, 14, y, w - 17); y += gap(r); } if (o.note) drawText(g, o.note, 34, y, { size: 0.9, color: C.soft });
}
// ---- a boss: a strip of paper that is torn away as its health goes, its name on a ribbon above. o = { name, sub, color, dark, part, trail, trailColor, pips, marks: [0..1], flash, gone 0..1 }
export const BOSS_BAR = 18, bossSize = (o) => ({ w: o.w, h: 45 + (o.sub ? 15 : 0) });
export function boss(g, o) {
  const x = 5, y = 20, W = o.w - 12, H = BOSS_BAR, inside = W - 6, edge = (at, top, low) => { const p = [], n = 5; for (let i = 0; i <= n; i++) p.push([at + (i % 2 ? -2.5 : 2) * (at >= x + 3 + inside - 1 ? 0 : 1), top + ((low - top) * i) / n]); return p; };
  const plate = poly([x, y + 1], [x + W, y - 1], [x + W + 1, y + H + 5], [x - 1, y + H + 6]); under(g, plate); fill(g, C.creamDark, plate); face(g, C.cream, poly([x, y + 1], [x + W, y - 1], [x + W + 1, y + H + 3], [x - 1, y + H + 4]), 'paper'); const l = x + 3, t = y + 4, b = y + H; sunk(g, '#5a4650', (c) => c.rect(l, t, inside, b - t));
  const piece = (part, color, low) => { if (part <= 0) return; const s = poly([l, t], ...edge(l + Math.max(3, inside * part), t, b), [l, b]); fill(g, low, s); clipped(g, s, () => face(g, color, (c) => c.rect(l - 4, t, inside + 8, b - t - 4), 'paper', { rim: false })); };
  if (!o.gone) {
    if (o.trail > o.part) piece(o.trail, o.trailColor, o.trailColor); piece(o.part, o.flash ? C.white : o.color, o.flash ? C.creamDark : o.dark); g.globalAlpha = 0.45; for (let i = 1; i < o.pips; i++) fill(g, C.ink, (c) => c.rect(Math.round(l + (inside * i) / o.pips) - 1, t, 2, b - t)); g.globalAlpha = 1;
  }
  for (const m of o.marks) { const mx = Math.round(l + inside * m), past = o.part <= m, col = past ? C.soft : C.gold; fill(g, past ? C.ink : C.goldDark, (c) => c.rect(mx - 1.5, t, 3, b - t)); fill(g, col, poly([mx - 5, y + H + 7], [mx + 5, y + H + 7], [mx, y + H - 1])); }
  ribbon(g, 14, 1, o.name, { color: '#7a5260', dark: C.ink, size: 1, tilt: -0.012 }); if (o.sub) bare(g, o.sub, 24, y + H + 7);
}
// ---- a strip of keys and words. items = laid out words, side by side; they go on to a new row when the width is used up
export function stripSize(items, width = 1e4) { let x = 0, row = 0, w = 0; const at = items.map((it) => { if (x && x + it.w > width) { row++; x = 0; } const p = [x, row]; x += it.w + 13; w = Math.max(w, x - 13); return p; }); return { w: Math.ceil(w) + 24, h: (row + 1) * 23 + 14, at }; }
export function strip(g, items, size, edge = C.creamDark) {
  const { w, h, at } = size, s = (d) => poly([2, 3], [w - 5, 2], [w - 4, h - 8 + d], [1, h - 7 + d]); under(g, s(2)); fill(g, edge, s(2)); face(g, C.cream, s(0), 'paper');
  items.forEach((it, i) => drawWords(g, it, 10 + at[i][0], 8 + at[i][1] * 23, 19, 1e9, 0));
}
// ---- the first look at the controls: a sheet with two columns. rows = [[keys laid out, words laid out]]
export function cardSize(rows, foot, title) {
  const n = Math.ceil(rows.length / 2), cols = [rows.slice(0, n), rows.slice(n)].filter((c) => c.length).map((c) => ({ c, k: Math.max(...c.map((r) => r[0].w)), t: Math.max(...c.map((r) => r[1].w)) }));
  return { w: Math.max(cols.reduce((s, c) => s + c.k + c.t + 24, 0) + 26, foot.w + 44, textWidth(title) + 70), h: n * 23 + 73, cols };
}
export function card(g, size, foot, title) {
  const { w, h, cols } = size; sheet(g, 7, 14, w - 16, h - 24, 0.01, { motif: 'boots' }); ribbon(g, 13, 4, title); let x = 20;
  for (const { c, k, t } of cols) { c.forEach((r, i) => { drawWords(g, r[0], x + k - r[0].w, 36 + i * 23, 19, 1e9, 0); drawWords(g, r[1], x + k + 8, 36 + i * 23, 19, 1e9, 0); }); x += k + t + 24; }
  dashes(g, 18, h - 37.5, w - 38); drawWords(g, foot, 20, h - 32, 19, 1e9, 0);
}
// ---- two scores beside each other, and the time of a run through rings
export const scoreSize = (list) => ({ w: list.reduce((n, s) => n + Math.max(textWidth(s.name, { size: 0.9 }), textWidth(s.text, { size: 1.8 })) + 26, 0) + 6, h: 56 });
export function score(g, list) {
  let x = 2; list.forEach((s, i) => { const w = Math.max(textWidth(s.name, { size: 0.9 }), textWidth(s.text, { size: 1.8 })) + 26, y = i % 2 ? 4 : 2, p = (d) => poly([x, y + 1], [x + w - 2, y], [x + w, y + 44 + d], [x + 1, y + 45 + d]); under(g, p(2)); fill(g, s.dark, p(2)); face(g, s.color, p(0), 'paper'); drawText(g, s.name, x + w / 2, y + 4, { size: 0.9, align: 'center', color: C.cream }); drawText(g, s.text, x + w / 2, y + 17 - (s.hop || 0), { size: 1.8, weight: 3.3, align: 'center', color: C.cream }); x += w; });
}
export const raceSize = (o) => ({ w: Math.max(run(o.time) * 1.2 + textWidth(o.tag) + 50, ...o.splits.map((s) => textWidth(s[0]) + textWidth(s[1]) + 44)) + 14, h: 52 + o.splits.length * 18 });
export function race(g, o) {
  const { w, h } = raceSize(o); sheet(g, 6, 5, w - 13, h - 15, -0.01); let x = 15; const ink = o.low ? C.red : o.done ? C.tealDark : o.wait ? C.soft : C.ink;
  for (const c of o.time) { drawText(g, c, x + cell(c) * 0.6, 11, { size: 1.4, weight: 3.2, color: ink, align: 'center' }); x += cell(c) * 1.2; }
  const tw = textWidth(o.tag) + 14; face(g, o.done ? C.teal : C.gold, rr(w - 13 - tw, 10, tw, 20, 4)); drawText(g, o.tag, w - 13 - tw / 2, 13, { align: 'center', color: o.done ? C.cream : C.ink });
  if (o.left >= 0) { fill(g, C.creamDark, (c) => c.rect(12, h - 16 - o.splits.length * 18, w - 26, 3)); fill(g, o.low ? C.red : C.teal, (c) => c.rect(12, h - 16 - o.splits.length * 18, (w - 26) * o.left, 3)); }
  o.splits.forEach((s, i) => { const y = h - 11 - (o.splits.length - i) * 18; drawText(g, s[0], 15, y, { color: C.soft }); drawText(g, s[1], w - 15, y, { color: C.ink, align: 'right' }); });
}
