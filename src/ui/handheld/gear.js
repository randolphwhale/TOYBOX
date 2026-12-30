// Lad's clothes for what he carries and can do: wool patches for powers and spells, thin strands for meters, and the gear in hand itself with a white rim.
// xSize(...) -> { w, h } in units; x(g, ...) draws from 0, 0. Pictures (icons, the gear itself) are drawn by the caller through paint(g, x, y).
import { C, fill, face, sunk, edges, under, tone, rr, disc, clipped, bare, drawKey, keyWidth } from './style.js';
import { drawText, textWidth } from './letters.js';
export { tone } from './style.js';
const arc = (g, x, y, r, part, color, w) => { if (part <= 0) return; g.strokeStyle = color; g.lineWidth = w; g.lineCap = 'butt'; g.beginPath(); g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, part)); g.stroke(); };
const stitches = (g, path, color) => { g.save(); g.strokeStyle = color; g.lineWidth = 1.5; g.setLineDash([3, 3]); g.beginPath(); path(g); g.stroke(); g.restore(); };
const wool = (g, x, y, w, h, on) => { const r = h / 2; under(g, rr(x, y, w, h, r)); fill(g, on ? C.goldDark : C.tealDark, rr(x, y, w, h, r)); face(g, on ? C.goldMid : C.teal, rr(x, y, w, h - 3, r), 'knit'); };
// a strand with a white rim: how much is left, and hatched at its end what the next spell takes
export function bar(g, x, y, w, h, part, color, cost = 0) {
  const r = h / 2, inner = rr(x + 2, y + 2, w - 4, h - 4, r); under(g, rr(x, y, w, h, r)); face(g, C.white, rr(x, y, w, h, r)); sunk(g, '#4a4270', inner); if (part <= 0) return; const W = w - 4, full = Math.max(3, Math.round(W * part)), a = x + 2;
  clipped(g, inner, () => {
    fill(g, tone(color, -0.25), (c) => c.rect(a, y, full, h)); face(g, color, (c) => c.rect(a, y + 2, full, h - 5), '', { low: 0, rim: false });
    if (cost > 0) { const cw = Math.max(4, Math.round(W * cost)), from = a + Math.max(0, full - cw); clipped(g, (c) => c.rect(from, y, Math.min(cw, full), h), () => { fill(g, tone(color, 0.55), (c) => c.rect(from, y, cw, h)); g.strokeStyle = tone(color, -0.45); g.lineWidth = 2; g.beginPath(); for (let i = -h; i < cw + h; i += 5) { g.moveTo(from + i, y + h); g.lineTo(from + i + h, y); } g.stroke(); }); }
  });
}

// ---- a power for a while: a round patch; the time runs out around its rim. o = { color, left 0..1 (-1: no end), secs, blink }
export const patchSize = (o) => ({ w: 42, h: o.secs ? 54 : 44 });
export function patch(g, o, paint) {
  const x = 20, y = 20; under(g, disc(x, y, 18)); fill(g, tone(o.color, -0.45), disc(x, y, 18)); face(g, C.cream, disc(x, y, 18)); if (o.left >= 0) { fill(g, tone(o.color, -0.45), disc(x, y, 18)); arc(g, x, y, 16.2, o.left, o.blink ? C.red : C.cream, 3.6); }
  fill(g, tone(o.color, -0.25), disc(x, y + 0.5, 14)); face(g, o.color, disc(x, y - 0.5, 13.5), 'knit'); stitches(g, disc(x, y, 11.2), tone(o.color, 0.45)); paint(g, x, y);
  if (o.secs) { const w = Math.max(22, textWidth(o.secs) + 12); fill(g, C.tealDark, rr(x - w / 2, 33, w, 18, 9)); face(g, o.blink ? C.red : C.teal, rr(x - w / 2, 33, w, 16, 8)); drawText(g, o.secs, x, 34, { align: 'center', color: C.white }); }
}
// ---- stamina, fuel, throwing: a picture and a strand. o = { label (only when the picture does not say what it is), color, part 0..1, pips: [n, max] or null, warn }
const TRACK = 92; export const meterSize = (o) => ({ w: Math.ceil(TRACK + (o.label ? textWidth(o.label) + 8 : 0) + 28), h: 27 });
export function meter(g, o, paint) {
  under(g, disc(13, 12, 11.5)); face(g, C.white, disc(13, 12, 11.5)); paint(g, 13, 12);
  if (o.pips) { const [n, max] = o.pips, s = Math.min(15, TRACK / max); under(g, rr(22, 6, max * s + 4, 13, 4)); face(g, C.white, rr(22, 6, max * s + 4, 13, 4)); for (let i = 0; i < max; i++) (i < n ? face : sunk)(g, i < n ? o.color : '#4a4270', rr(25 + i * s, 8, s - 2, 9, 2)); }
  else bar(g, 22, 6, TRACK, 13, o.part, o.warn ? C.red : o.color); if (o.label) bare(g, o.label, 22 + TRACK + 6, 5);
}
// ---- breath: a bubble that empties; the last seconds are counted
export const AIR = { w: 40, h: 42 };
export function air(g, part, secs) {
  const x = 19, y = 19, low = !!secs; under(g, disc(x, y, 17)); fill(g, low ? C.redDark : C.blueDark, disc(x, y, 17)); arc(g, x, y, 14.5, part, C.cream, 4); face(g, low ? C.red : C.blue, disc(x, y, 11));
  if (low) drawText(g, secs, x, y - 8, { size: 1.15, weight: 3.4, color: C.white, align: 'center' }); else { fill(g, '#b7ecff', disc(x, y, 8.5)); fill(g, C.blue, disc(x + 1.5, y + 1.5, 7.5)); fill(g, C.white, disc(x - 3.5, y - 3.5, 2.5)); }
}
// ---- how much of a thing that wears out is left: a strand laid in a circle around its picture, from the top clockwise as far as it still goes. d: across, with the white rim
export function ring(g, x, y, d, part) {
  const w = Math.max(3, d * 0.085), rim = d > 40 ? 2 : 1.5, r = d / 2 - rim - w / 2, color = part > 0.25 ? C.leaf : C.red, loop = (q, dy = 0) => q.arc(x, y + dy, r, 0, Math.PI * 2);
  const line = (c, lw, dy = 0) => { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); loop(g, dy); g.stroke(); };
  g.save(); g.globalAlpha = 0.16; line(C.ink, w + rim * 2, 2); g.restore(); line(C.white, w + rim * 2); line('#4a4270', w);
  const show = part > 0 ? Math.max(0.03, part) : 0; arc(g, x, y, r, show, tone(color, -0.25), w); arc(g, x, y, r + w * 0.12, show, color, w * 0.7);
}
export const inRing = (img, d) => d * (img ? Math.min(0.76, (0.9 * Math.max(img.w, img.h)) / Math.hypot(img.w, img.h)) : 0.64); // how large a picture (gearPicture.js) fits in a ring: corner to corner
// ---- the gear in hand, with nothing behind it: big, and whatever else he carries small beside it. o = { ammo, more, out, part (reload or charge, -1: none), color, n: how many small ones, small (narrow screens), rings: for each, in hand first, how much is left, 0..1 (-1: it never wears out) }
const worn = (o, i) => o.rings?.[i] >= 0, beside = (o) => (o.rings?.some((p, i) => i && p >= 0) ? 32 : 28), room = (o) => (o.small ? 46 : 54) + (worn(o, 0) ? 6 : 0), tall = (o) => (worn(o, 0) ? room(o) + 6 : 56), NUM = (o) => ({ size: o.small ? 1.7 : 2 });
export function gearSize(o) { const num = o.ammo ? textWidth(o.ammo, NUM(o)) : 0, x = num ? num + (o.more ? Math.max(20, textWidth(o.more, { size: 1.1 }) + 1) : 5) : 0; return { w: Math.ceil(x + room(o) + 6 + o.n * beside(o)), h: tall(o), x }; }
// where the gear of a rank stands: 0 in hand, 1.. the small ones. { x, y middle, size (its ring's, if it has one) }
export function gearSpot(o, rank) { const { x } = gearSize(o), BIG = room(o), S = beside(o); return rank ? { x: x + BIG + 1 + (rank - 0.5) * S, y: tall(o) - S / 2 - 4, size: S - (worn(o, rank) ? 2 : S - 24) } : { x: x + BIG / 2 + 1, y: worn(o, 0) ? BIG / 2 : 26, size: BIG - (worn(o, 0) ? 2 : 4) }; }
export function gear(g, o, paint) {
  const { x } = gearSize(o), BIG = room(o); paint(g); const num = o.ammo ? textWidth(o.ammo, NUM(o)) : 0;
  if (o.ammo) bare(g, o.ammo, 1, 2, { ...NUM(o), weight: 3.4, color: o.out ? '#ff8f8f' : C.white }); if (o.more) bare(g, o.more, num - 3, o.small ? 24 : 28, { size: 1.1 }); if (o.part >= 0) bar(g, x + 3, tall(o) - 11, BIG - 4, 9, o.part, o.color);
}
// ---- spells: only the patches he has, their keys on the corners, and one thin strand of mana. o = { cards: [{ color, glyph, key, level, cool 0..1, wait, poor, armed, last, flash, shake }], small (narrow screens), line, buffs, mana, cost, dry, free }
const buffW = (b) => textWidth(b.text) + 26, STEP = 3;
const deck = (o) => { const CARD = o.small ? 28 : 34, n = o.cards.length, cards = n ? n * (CARD + STEP) - STEP : 0; return { CARD, cards, W: Math.max(o.small ? 90 : 110, cards + 22) }; };
export function spellsSize(o) { const { CARD, cards, W } = deck(o), buffs = o.buffs.reduce((n, b) => n + buffW(b) + 4, 0); return { w: Math.ceil(Math.max(cards + 12, o.free ? 0 : W, buffs, o.line ? textWidth(o.line) : 0)) + 6, h: (o.line || o.buffs.length ? 20 : 0) + (cards ? CARD + 9 : 0) + (o.free ? 0 : 13) }; }
export function spells(g, o) {
  const { w } = spellsSize(o), { CARD, cards, W } = deck(o), mid = (w - 2) / 2; let y = 0;
  if (o.line) { bare(g, o.line, mid, 2, { align: 'center', color: C.white }); y = 20; }
  else if (o.buffs.length) { let x = mid - o.buffs.reduce((n, b) => n + buffW(b) + 4, -4) / 2; for (const b of o.buffs) { fill(g, b.color, disc(x + 9, 9, 5.5)); bare(g, b.text, x + 18, 2); x += buffW(b) + 4; } y = 20; }
  if (cards) {
    o.cards.forEach((c, i) => {
      const x = Math.round(mid - cards / 2) + i * (CARD + STEP) + (c.shake || 0), Y = y + 5, col = c.poor ? '#a9a19d' : c.color, ringed = c.armed ? C.gold : c.last ? C.white : null; under(g, rr(x, Y, CARD, CARD, 7));
      fill(g, tone(col, -0.35), rr(x, Y, CARD, CARD, 7)); face(g, c.flash ? C.cream : col, rr(x, Y, CARD, CARD - 3, 7), 'knit'); if (!ringed) stitches(g, rr(x + 3, Y + 3, CARD - 6, CARD - 8, 5), tone(col, 0.5));
      const cx = x + CARD / 2, big = CARD > 30 ? 1.5 : 1.2, gy = Y + CARD / 2 - 7 * big; drawText(g, c.glyph, cx, gy + 1, { size: big, weight: 3.4, align: 'center', color: tone(col, -0.45) }); drawText(g, c.glyph, cx, gy - 1, { size: big, weight: 3.4, align: 'center', color: C.white });
      if (c.cool > 0) clipped(g, rr(x, Y, CARD, CARD, 7), () => { g.fillStyle = '#24305aa8'; g.fillRect(x, Y, CARD, Math.round(CARD * c.cool)); }); if (c.wait) drawText(g, c.wait, cx, Y + CARD / 2 - 9, { size: 1.3, weight: 3.4, align: 'center', color: C.white });
      if (ringed) { g.strokeStyle = ringed; g.lineWidth = c.armed ? 4 : 2.5; g.beginPath(); rr(x + 0.5, Y + 0.5, CARD - 1, CARD - 1, 7)(g); g.stroke(); }
      if (c.level > 1) for (let k = 0; k < c.level; k++) fill(g, C.gold, disc(cx - (c.level - 1) * 4 + k * 8, Y + CARD - 5, 2.6)); fill(g, C.tealDark, disc(x + 3, Y + 4, 7.5)); face(g, C.cream, disc(x + 3, Y + 3, 7.5)); drawText(g, c.key, x + 3, Y - 3, { size: 0.85, align: 'center', color: C.ink });
    }); y += CARD + 9;
  }
  if (!o.free) bar(g, Math.round(mid - W / 2), y, W, 10, o.mana, o.dry ? C.red : C.blue, o.cost);
}
// ---- the wardrobe: a patch with the shirt and its key beside it
const lead = (hold) => (hold ? Math.ceil(textWidth(hold)) + 5 : 0);
export const chipSize = (key, hold = '') => ({ w: 40 + (key ? keyWidth(key) + 10 + lead(hold) : 0), h: 42 });
export function chip(g, key, paint, hold = '') { const { w } = chipSize(key, hold); if (key) { wool(g, 1, 6, w - 20, 27); if (hold) drawText(g, hold, 8, 11, { color: C.cream }); drawKey(g, key, 8 + lead(hold), 9, { face: C.cream, edge: C.creamDark, color: C.ink }); } under(g, disc(w - 21, 19, 17)); fill(g, C.redDark, disc(w - 21, 20, 17)); face(g, C.red, disc(w - 21, 18.5, 17), 'knit'); fill(g, C.cream, disc(w - 21, 18.5, 13.5)); paint(g, w - 21, 18.5); }
