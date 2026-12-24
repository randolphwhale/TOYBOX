// Lad's clothes: his red scarf with the yellow stripe and fringe, his teal hat with the rolled brim, the white stripe and the pompom.
import { C, fill, rr, disc, heart, star, clipped, poly } from './style.js';
import { drawText, textWidth } from './letters.js';

// ---- the scarf with the hearts. a = { hurt, low, pop: [per heart 0..1], sway }: all already rounded to whole pixels by the caller
const STEP = 29;
export const scarfSize = (n) => ({ w: 26 + n * STEP + 18, h: 44 });
export function scarf(g, n, full, a = {}) {
  const w = 26 + n * STEP, dx = a.shake || 0; g.save(); g.translate(dx, 0);
  const band = (c) => { c.moveTo(-6, 5); c.quadraticCurveTo(w * 0.45, 10, w, 4); c.lineTo(w + 2, 32); c.quadraticCurveTo(w * 0.45, 39, -6, 33); c.closePath(); };
  g.save(); g.translate(1, 4); fill(g, C.shade, band); g.restore();
  for (let i = 0; i < 4; i++) fill(g, i % 2 ? C.gold : C.goldMid, rr(w - 2, 4.5 + i * 7 + (a.sway || 0) * (i % 2 ? 1 : 0), 13 - (i % 2) * 2, 7, 3));
  fill(g, C.red, band);
  clipped(g, band, () => { fill(g, C.redDark, (c) => { c.moveTo(-6, 27); c.quadraticCurveTo(w * 0.45, 33, w + 4, 26); c.lineTo(w + 4, 46); c.lineTo(-6, 46); }); fill(g, C.gold, (c) => c.rect(w - 9, 0, 5, 46)); });
  for (let i = 0; i < n; i++) {
    const x = 20 + i * STEP, y = Math.round(19 + 2.4 * Math.sin((Math.PI * (i + 0.5)) / n)) + 0.5, p = a.pop?.[i] ?? 1, last = a.beat && i === full - 1;
    fill(g, C.redDark, heart(x, y + 1.5, 23)); if (i < full) fill(g, C.cream, heart(x, y, 23 * p + (last ? a.beat : 0)));
    else if (p < 1) { const q = 1 - p; g.save(); g.globalAlpha = q; for (const s of [-1, 1]) clipped(g, (c) => c.rect(s < 0 ? x - 16 : x, y - 16, 16, 40), () => fill(g, C.cream, heart(x + s * p * 5, y + p * 9, 22))); g.restore(); } // a lost heart comes apart and falls
  }
  g.restore();
}

// ---- counters: a strip of the hat's teal wool with the thing on its left end. kind: coin, spark, key, star, lives, or a maker's own
const ICON = {
  coin(g, x, y, k) { const r = 13, q = Math.max(0.12, k); g.save(); g.translate(x, y); g.scale(q, 1); fill(g, C.goldDark, disc(0, 1.5, r)); fill(g, C.gold, disc(0, 0, r)); fill(g, C.goldMid, disc(0, 0, 9)); fill(g, '#fff3b0', rr(-2, -6, 4, 12, 2)); g.restore(); },
  spark(g, x, y, k) { const s = (c, o) => { c.moveTo(x, y - 14 + o); c.lineTo(x + 11 * k, y - 2 + o); c.lineTo(x, y + 13 + o); c.lineTo(x - 11 * k, y - 2 + o); c.closePath(); }; fill(g, C.blueDark, (c) => s(c, 1.5)); fill(g, C.blue, (c) => s(c, 0)); fill(g, '#b7ecff', poly([x, y - 14], [x + 4 * k, y - 2], [x, y + 13], [x - 11 * k, y - 2])); },
  key(g, x, y, k) { const d = (c, o) => { fill(g, c, disc(x, y - 6 + o, 8)); fill(g, c, rr(x - 2.5, y - 2 + o, 5, 16, 2)); fill(g, c, rr(x, y + 4 + o, 7 * k, 4, 1.5)); fill(g, c, rr(x, y + 10 + o, 6 * k, 4, 1.5)); }; d(C.violetDark, 1.5); d(C.violet, 0); fill(g, C.tealDark, disc(x, y - 6, 3)); },
  star(g, x, y, k) { g.save(); g.translate(x, y); g.scale(k, 1); g.lineJoin = 'round'; g.lineWidth = 4; for (const [c, o] of [[C.goldDark, 1.5], [C.gold, 0]]) { g.beginPath(); star(0, o + 0.5, 11.5)(g); g.strokeStyle = g.fillStyle = c; g.stroke(); g.fill(); } fill(g, '#fff3b0', star(0, 0.5, 6)); g.restore(); },
  lives(g, x, y) { cap(g, x, y + 11, 27, 16); }, // tries: one hat each
};
export const counterText = (c) => (c.kind === 'lives' ? '×' : '') + c.text;
// room: how wide the strip itself is (what the row leaves for it); w also holds the "+12" that shows for a moment beside it
export function counterSize(c) { const room = Math.ceil(46 + (c.label ? textWidth(c.label) + 6 : 0) + textWidth(counterText(c), { size: 1.3 })) + 3; return { room, w: room + (c.gain ? Math.ceil(textWidth(c.gain)) + 14 : 0), h: 32 }; }
export function counter(g, c) { // c = { kind, text, label, gain, spin 0..1, hop, icon(g, x, y), full }
  const t = counterText(c), lw = c.label ? textWidth(c.label) + 6 : 0, w = 46 + lw + textWidth(t, { size: 1.3 }), top = c.full ? C.goldMid : C.teal, low = c.full ? C.goldDark : C.tealDark;
  fill(g, C.shade, rr(2, 6, w, 25, 12.5)); fill(g, low, rr(1, 3, w, 25, 12.5)); fill(g, top, rr(1, 3, w, 21.5, 11));
  const k = c.spin ? Math.abs(Math.cos(c.spin * Math.PI)) : 1; if (ICON[c.kind]) ICON[c.kind](g, 15, 15.5, k); else { fill(g, C.redDark, disc(15, 16.5, 12.5)); fill(g, C.cream, disc(15, 15, 12.5)); c.icon?.(g, 15, 15); }
  if (c.label) drawText(g, c.label, 34, 7, { color: C.cream }); drawText(g, t, 34 + lw, 5 - (c.hop || 0), { size: 1.3, weight: 3.2, color: c.full ? C.ink : C.white });
  if (c.gain) { const gw = textWidth(c.gain) + 14, x = w - 4; fill(g, C.shade, rr(x + 1, 9, gw, 20, 10)); fill(g, C.goldDark, rr(x, 6, gw, 20, 10)); fill(g, C.gold, rr(x, 6, gw, 18, 9)); drawText(g, c.gain, x + 7, 8, { color: C.ink }); }
}

// ---- hat, brim, pompom and the cloth card that hangs below
export const pom = (g, x, y, r) => { fill(g, '#d98a00', disc(x, y + 1.5, r)); fill(g, C.goldMid, disc(x, y, r)); fill(g, '#ffe05a', disc(x - r * 0.18, y - r * 0.2, r * 0.72)); };
export const brim = (g, x, y, w, h) => { fill(g, C.tealDark, rr(x, y, w, h, h / 2)); fill(g, C.teal, rr(x, y, w, h - 4, (h - 4) / 2)); };
export function dome(g, mid, bottom, w, h) { // the crown: x middle, bottom edge, width, height
  const l = mid - w / 2, r = mid + w / 2, t = bottom - h, k = w / 210; const hat = (c) => { c.moveTo(l, bottom); c.bezierCurveTo(l + 6 * k, bottom - h * 0.62, mid - 34 * k, t, mid, t); c.bezierCurveTo(mid + 34 * k, t, r - 6 * k, bottom - h * 0.62, r, bottom); };
  fill(g, C.teal, hat);
  clipped(g, hat, () => { fill(g, C.tealMid, (c) => { c.moveTo(mid + 6 * k, t - 4); c.quadraticCurveTo(mid + 46 * k, bottom - h * 0.55, mid + 44 * k, bottom + 8); c.lineTo(r + 9, bottom + 8); c.lineTo(r + 9, t - 4); }); g.strokeStyle = C.white; g.lineWidth = Math.max(2, 5 * Math.min(1, k * 1.6)); g.beginPath(); g.moveTo(l - 4, bottom - h * 0.24); g.quadraticCurveTo(mid, bottom - h * 0.72, r + 4, bottom - h * 0.24); g.stroke(); });
}
function cap(g, x, bottom, w, h) { dome(g, x, bottom - 3, w * 0.86, h); pom(g, x, bottom - h - 4, 4); brim(g, x - w / 2, bottom - 8, w, 9); }
export const cloth = (g, x, y, w, h, r = 18) => { fill(g, C.shade, rr(x + 2, y + 6, w, h, r)); fill(g, C.creamDark, rr(x, y + 4, w, h, r)); fill(g, C.cream, rr(x, y, w, h, r)); };
// the end of the scarf, laid over the chosen line
export function band(g, x, y, w, h) {
  fill(g, C.shade, rr(x + 2, y + 4, w, h, 4)); for (let k = 0, n = Math.round(h / 6.8), s = h / n; k < n; k++) fill(g, k % 2 ? C.gold : C.goldMid, rr(x + w - 2, y + k * s, 13 - (k % 2) * 2, s, 3));
  fill(g, C.redDark, rr(x, y, w, h, 4)); fill(g, C.red, rr(x, y, w, h - 5, 4)); fill(g, C.gold, (c) => c.rect(x + w - 12, y, 5, h));
}
// a wool button: done up (on) or empty (off)
export const button = (g, x, y, on, ring = C.greyDark) => { if (on) pom(g, x, y, 8); else { fill(g, ring, disc(x, y, 8)); fill(g, C.cream, disc(x, y, 5.5)); } };
// a strand of scarf with the pompom to slide
export function slider(g, x, y, w, v, on) { fill(g, on ? C.redDark : C.greyDark, rr(x, y - 3, w, 8, 4)); fill(g, on ? C.cream : C.grey, rr(x, y - 3, w, 6, 3)); fill(g, on ? C.gold : C.teal, rr(x, y - 3, Math.max(6, w * v), 6, 3)); pom(g, x + 8 + (w - 16) * v, y, 8); }
