// Lad's clothes for what he carries and can do: wool patches for powers and spells, strands of wool for meters, a strip for the gear in hand.
// xSize(...) -> { w, h } in units; x(g, ...) draws from 0, 0. Pictures (icons, the gear itself) are drawn by the caller through paint(g, x, y).
import { C, fill, rr, disc, clipped, drawKey, keyWidth } from './style.js';
import { drawText, textWidth } from './letters.js';
export const tone = (c, k) => { const n = parseInt(String(c).slice(1), 16) || 0, f = (v) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k))); return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, '0')).join(''); };
const under = (g, shape) => { g.save(); g.translate(2, 3); fill(g, C.shade, shape); g.restore(); };
const arc = (g, x, y, r, part, color, w) => { if (part <= 0) return; g.strokeStyle = color; g.lineWidth = w; g.lineCap = 'butt'; g.beginPath(); g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, part)); g.stroke(); };
const stitches = (g, path, color) => { g.save(); g.strokeStyle = color; g.lineWidth = 1.5; g.setLineDash([3, 3]); g.beginPath(); path(g); g.stroke(); g.restore(); };
const wool = (g, x, y, w, h, on) => { const r = h / 2; under(g, rr(x, y, w, h, r)); fill(g, on ? C.goldDark : C.tealDark, rr(x, y, w, h, r)); fill(g, on ? C.goldMid : C.teal, rr(x, y, w, h - 3, r)); };
const track = (g, x, y, w, h, part, color) => { fill(g, C.tealDark, rr(x, y, w, h, h / 2)); fill(g, C.cream, rr(x + 1, y + 1, w - 2, h - 2, h / 2)); if (part > 0) clipped(g, rr(x + 1, y + 1, w - 2, h - 2, h / 2), () => { const W = Math.max(4, Math.round((w - 2) * part)); fill(g, color, (c) => c.rect(x + 1, y + 1, W, h - 2)); fill(g, tone(color, -0.22), (c) => c.rect(x + 1, y + h - 4, W, 3)); }); };

// ---- a power for a while: a round patch; the time runs out around its rim. o = { color, left 0..1 (-1: no end), secs, blink }
export const patchSize = (o) => ({ w: 42, h: o.secs ? 54 : 44 });
export function patch(g, o, paint) {
  const x = 20, y = 20; under(g, disc(x, y, 18)); fill(g, tone(o.color, -0.45), disc(x, y, 18)); fill(g, C.cream, disc(x, y, 18)); if (o.left >= 0) { fill(g, tone(o.color, -0.45), disc(x, y, 18)); arc(g, x, y, 16.2, o.left, o.blink ? C.red : C.cream, 3.6); }
  fill(g, tone(o.color, -0.25), disc(x, y + 0.5, 14)); fill(g, o.color, disc(x, y - 0.5, 13.5)); stitches(g, disc(x, y, 11.2), tone(o.color, 0.45)); paint(g, x, y);
  if (o.secs) { const w = Math.max(22, textWidth(o.secs) + 12); fill(g, C.tealDark, rr(x - w / 2, 33, w, 18, 9)); fill(g, o.blink ? C.red : C.teal, rr(x - w / 2, 33, w, 16, 8)); drawText(g, o.secs, x, 34, { align: 'center', color: C.white }); }
}
// ---- stamina, fuel, throwing: o = { label, color, part 0..1, pips: [n, max] or null, warn }
const TRACK = 92; export const meterSize = (o) => ({ w: Math.ceil(TRACK + textWidth(o.label) + 52), h: 31 });
export function meter(g, o, paint) {
  const w = meterSize(o).w - 4; wool(g, 1, 3, w, 24); fill(g, C.redDark, disc(14, 15.5, 12)); fill(g, C.cream, disc(14, 14, 12)); paint(g, 14, 14);
  if (o.pips) { const [n, max] = o.pips, s = Math.min(15, TRACK / max); for (let i = 0; i < max; i++) { fill(g, C.tealDark, rr(31 + i * s, 8, s - 2, 12, 3)); fill(g, i < n ? o.color : C.tealMid, rr(31 + i * s, 8, s - 2, 10, 3)); } }
  else track(g, 31, 8, TRACK, 12, o.part, o.warn ? C.red : o.color); drawText(g, o.label, 31 + TRACK + 7, 7, { color: C.white });
}
// ---- breath: a bubble that empties; the last seconds are counted
export const AIR = { w: 40, h: 42 };
export function air(g, part, secs) {
  const x = 19, y = 19, low = !!secs; under(g, disc(x, y, 17)); fill(g, low ? C.redDark : C.blueDark, disc(x, y, 17)); arc(g, x, y, 14.5, part, C.cream, 4); fill(g, low ? C.red : C.blue, disc(x, y, 11));
  if (low) drawText(g, secs, x, y - 8, { size: 1.15, weight: 3.4, color: C.white, align: 'center' }); else { fill(g, '#b7ecff', disc(x, y, 8.5)); fill(g, C.blue, disc(x + 1.5, y + 1.5, 7.5)); fill(g, C.white, disc(x - 3.5, y - 3.5, 2.5)); }
}
// ---- the gear in hand: its picture on a cream patch at the right end of a wool strip. o = { name, ammo, more, out, reload -1..1, charge, slots: [{ on, back }] }
export function gearSize(o) { const n = Math.max(textWidth(o.name), textWidth(o.ammo, { size: 1.35 }) + (o.more ? textWidth(o.more) + 6 : 0), o.reload >= 0 ? 60 : 0); return { w: Math.ceil(Math.max(n + 78, o.slots.length * 25 + 6)), h: 63 + (o.slots.length ? 27 : 0), n }; }
export function gear(g, o, paint) {
  const { w, h } = gearSize(o), tall = o.ammo || o.reload >= 0, H = tall && o.name ? 52 : 28, X = w - 28, top = 3 + (52 - H) / 2, r = X - 28;
  under(g, rr(1, top, w - 24, H, 12)); fill(g, C.tealDark, rr(1, top, w - 24, H, 12)); fill(g, C.teal, rr(1, top, w - 24, H - 3, 12)); clipped(g, rr(1, top, w - 24, H - 3, 12), () => fill(g, C.white, (c) => c.rect(0, top + H - 8, w, 2)));
  drawText(g, o.name, r, top + (tall ? 4 : 5), { align: 'right', color: C.white }); const m = o.more ? textWidth(o.more) + 6 : 0;
  if (o.reload >= 0) track(g, r - 60, top + (o.name ? 26 : 7), 60, 11, o.reload, C.gold); else if (o.ammo) { drawText(g, o.ammo, r - m, top + (o.name ? 23 : 3), { size: 1.25, weight: 3.3, align: 'right', color: o.out ? '#ffd9c9' : C.gold }); if (m) drawText(g, o.more, r, top + (o.name ? 26 : 6), { align: 'right', color: C.cream }); }
  under(g, disc(X, 29, 25)); fill(g, C.redDark, disc(X, 30, 25)); fill(g, C.red, disc(X, 28.5, 25)); if (o.charge > 0) arc(g, X, 28.5, 23, o.charge, C.gold, 4); fill(g, C.cream, disc(X, 28.5, 20.5)); paint(g, X, 28.5, 48, -1);
  o.slots.forEach((s, i) => { const x = w - 16 - (o.slots.length - 1 - i) * 25, y = h - 14; under(g, disc(x, y, 11)); fill(g, s.on ? C.goldDark : C.tealDark, disc(x, y + 1, 11)); fill(g, s.on ? C.gold : C.teal, disc(x, y, 11)); fill(g, C.cream, disc(x, y, 8.8)); paint(g, x, y, 22, i); });
}
// ---- spells: square patches sewn on a strip, mana below. o = { cards: [{ color, glyph, key, level, cool 0..1, wait, poor, armed, last, flash, shake }], small (narrow screens: smaller patches, no empty ones), line, bad, buffs, mana, cost, text, free }
const buffW = (b) => textWidth(b.text) + 26;
const deck = (o) => ({ CARD: o.small ? 28 : 35, n: o.small ? o.cards.length : 5, W: o.small ? 122 : 180 });
export function spellsSize(o) { const { CARD, n: slots, W } = deck(o), cards = o.cards.length ? slots * (CARD + 4) + 10 : 0, buffs = o.buffs.reduce((n, b) => n + buffW(b) + 4, 0); return { w: Math.ceil(Math.max(cards, o.free ? 0 : W + 4, buffs, o.line ? textWidth(o.line) + 30 : 0)) + 4, h: 22 + (o.cards.length ? CARD + 19 : 0) + (o.free ? 0 : 27) }; }
export function spells(g, o) {
  const { w } = spellsSize(o), { CARD, n: slots, W } = deck(o), mid = (w - 2) / 2; let y = 22;
  if (o.line) { const lw = textWidth(o.line) + 24; under(g, rr(mid - lw / 2, 0, lw, 19, 9)); fill(g, o.bad ? C.redDark : C.tealDark, rr(mid - lw / 2, 0, lw, 19, 9)); fill(g, o.bad ? C.red : C.teal, rr(mid - lw / 2, 0, lw, 17, 8.5)); drawText(g, o.line, mid, 1, { align: 'center', color: C.white }); }
  else { let x = mid - o.buffs.reduce((n, b) => n + buffW(b) + 4, -4) / 2; for (const b of o.buffs) { const bw = buffW(b); fill(g, C.tealDark, rr(x, 0, bw, 19, 9)); fill(g, C.teal, rr(x, 0, bw, 17, 8.5)); fill(g, b.color, disc(x + 9, 8.5, 5.5)); drawText(g, b.text, x + 18, 1, { color: C.white }); x += bw + 4; } }
  if (o.cards.length) {
    const L = mid - (slots * (CARD + 4) - 4) / 2; under(g, rr(L - 5, y + CARD - 10, slots * (CARD + 4) + 6, 20, 6)); fill(g, C.tealDark, rr(L - 5, y + CARD - 10, slots * (CARD + 4) + 6, 20, 6)); fill(g, C.teal, rr(L - 5, y + CARD - 10, slots * (CARD + 4) + 6, 17, 6));
    for (let i = 0; i < slots; i++) {
      const c = o.cards[i], x = L + i * (CARD + 4) + (c?.shake || 0), Y = y + 7 - (c?.armed ? 6 : 0); if (!c) { stitches(g, rr(x + 2, Y + 3, CARD - 4, CARD - 2, 6), '#ffffffaa'); continue; }
      const col = c.poor ? '#a9a19d' : c.color; under(g, rr(x, Y, CARD, CARD + 4, 7)); if (c.armed) fill(g, C.gold, rr(x - 2.5, Y - 2.5, CARD + 5, CARD + 9, 9)); fill(g, tone(col, -0.35), rr(x, Y, CARD, CARD + 4, 7)); fill(g, c.flash ? C.cream : col, rr(x, Y, CARD, CARD + 1, 7)); stitches(g, rr(x + 3, Y + 3, CARD - 6, CARD - 5, 5), tone(col, 0.5));
      const cx = x + CARD / 2, big = CARD > 30 ? 1.35 : 1.1; drawText(g, c.glyph, cx, Y + CARD / 2 - 8.5, { size: big, weight: 3.4, align: 'center', color: tone(col, -0.45) }); drawText(g, c.glyph, cx, Y + CARD / 2 - 10.5, { size: big, weight: 3.4, align: 'center', color: C.white });
      if (c.cool > 0) clipped(g, rr(x, Y, CARD, CARD + 1, 7), () => { g.fillStyle = '#24305aa8'; g.fillRect(x, Y, CARD, Math.round((CARD + 1) * c.cool)); }); if (c.wait) drawText(g, c.wait, cx, Y + 9, { size: 1.3, weight: 3.4, align: 'center', color: C.white });
      fill(g, C.tealDark, disc(x + 5, Y + 4, 8)); fill(g, C.cream, disc(x + 5, Y + 3, 7.5)); drawText(g, c.key, x + 5, Y - 3, { size: 0.85, align: 'center', color: C.ink });
      for (let k = 0; k < c.level; k++) fill(g, C.gold, disc(cx - (c.level - 1) * 4 + k * 8, Y + CARD - 1, 2.8)); if (c.last && !c.armed) fill(g, C.cream, rr(cx - 8, y + CARD + 13, 16, 3, 1.5));
    }
    y += CARD + 19;
  }
  if (!o.free) { const x = mid - W / 2; wool(g, x, y + 1, W, 21); fill(g, C.redDark, disc(x + 11, y + 12, 10.5)); fill(g, C.cream, disc(x + 11, y + 11, 10.5)); fill(g, C.blue, (c) => { c.moveTo(x + 11, y + 3.5); c.bezierCurveTo(x + 20, y + 12, x + 16.5, y + 18, x + 11, y + 18); c.bezierCurveTo(x + 5.5, y + 18, x + 2, y + 12, x + 11, y + 3.5); }); const tw = W - 62; track(g, x + 26, y + 5, tw, 11, o.mana, o.dry ? C.red : C.blue); if (o.cost > 0) clipped(g, rr(x + 27, y + 6, tw - 2, 9, 4.5), () => fill(g, '#ffffff99', (c) => c.rect(x + 27 + (tw - 2) * (o.mana - o.cost), y + 5, (tw - 2) * o.cost, 11))); drawText(g, o.text, x + W - 18, y + 3, { align: 'center', color: C.white }); }
}
// ---- the wardrobe: a patch with the shirt and its key beside it
export const chipSize = (key) => ({ w: 40 + (key ? keyWidth(key) + 10 : 0), h: 42 });
export function chip(g, key, paint) { const { w } = chipSize(key); if (key) { wool(g, 1, 6, w - 20, 27); drawKey(g, key, 8, 9, { face: C.cream, edge: C.creamDark, color: C.ink }); } under(g, disc(w - 21, 19, 17)); fill(g, C.redDark, disc(w - 21, 20, 17)); fill(g, C.red, disc(w - 21, 18.5, 17)); fill(g, C.cream, disc(w - 21, 18.5, 13.5)); paint(g, w - 21, 18.5); }
