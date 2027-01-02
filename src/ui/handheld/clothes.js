// Lad's clothes: his red scarf with the yellow stripe and fringe, his teal hat with the rolled brim, the white stripe and the pompom.
import { C, fill, face, sunk, under, edges, tone, rr, disc, heart, star, clipped, poly, bare } from './style.js';
import { drawText, textWidth } from './letters.js';

// ---- the scarf with the hearts. a = { hurt, low, pop: [per heart 0..1], sway }: all already rounded to whole pixels by the caller
const STEP = 29;
export const scarfSize = (n) => ({ w: 26 + n * STEP + 18, h: 44 });
// the scarf itself, w long: the band, its fringe and its stripe
function wool(g, w, a) {
  const band = (c) => { c.moveTo(-6, 5); c.quadraticCurveTo(w * 0.45, 10, w, 4); c.lineTo(w + 2, 32); c.quadraticCurveTo(w * 0.45, 39, -6, 33); c.closePath(); };
  under(g, band, 1, 4);
  for (let i = 0; i < 4; i++) face(g, i % 2 ? C.gold : C.goldMid, rr(w - 2, 4.5 + i * 7 + (a.sway || 0) * (i % 2 ? 1 : 0), 13 - (i % 2) * 2, 7, 3));
  face(g, C.red, band, 'knit');
  clipped(g, band, () => { fill(g, C.redDark, (c) => { c.moveTo(-6, 27); c.quadraticCurveTo(w * 0.45, 33, w + 4, 26); c.lineTo(w + 4, 46); c.lineTo(-6, 46); }); fill(g, C.gold, (c) => c.rect(w - 9, 0, 5, 46)); }); edges(g, band);
}
const beating = (g, a, x = 20, y = 19.5) => { fill(g, C.redDark, heart(x, y + 1.5, 23)); face(g, C.cream, heart(x, y, 23 + (a.beat || 0))); };
export function scarf(g, n, full, a = {}) {
  const w = 26 + n * STEP, dx = a.shake || 0; g.save(); g.translate(dx, 0); wool(g, w, a);
  for (let i = 0; i < n; i++) {
    const x = 20 + i * STEP, y = Math.round(19 + 2.4 * Math.sin((Math.PI * (i + 0.5)) / n)) + 0.5, p = a.pop?.[i] ?? 1, last = a.beat && i === full - 1;
    fill(g, C.redDark, heart(x, y + 1.5, 23)); if (i < full) face(g, C.cream, heart(x, y, 23 * p + (last ? a.beat : 0)));
    else if (p < 1) { const q = 1 - p; g.save(); g.globalAlpha = q; for (const s of [-1, 1]) clipped(g, (c) => c.rect(s < 0 ? x - 16 : x, y - 16, 16, 40), () => fill(g, C.cream, heart(x + s * p * 5, y + p * 9, 22))); g.restore(); } // a lost heart comes apart and falls
  }
  g.restore();
}

// health in points (core/health.js): a heart, then the number, with how many there can be small behind it. As long as the longest number needs
const BIG = { size: 1.4, weight: 3.4 }, numberWidth = (max) => 38 + Math.ceil(textWidth(String(max).replace(/\d/g, '0'), BIG)), ofWidth = (max) => Math.ceil(textWidth('/' + max));
export const scarfNumberSize = (max) => ({ w: numberWidth(max) + ofWidth(max) + 18 + 18, h: 44 });
export function scarfNumber(g, max, cur, a = {}) {
  const x = numberWidth(max), w = x + ofWidth(max) + 18, t = String(cur), o = { ...BIG, align: 'right' }; g.save(); g.translate(a.shake || 0, 0); wool(g, w, a); beating(g, a);
  drawText(g, t, x, 11.5, { ...o, color: C.redDark }); drawText(g, t, x, 10, { ...o, color: C.cream }); drawText(g, '/' + max, x + 3, 16, { weight: 3, color: '#ffc2b8' }); g.restore();
}
// ... or a heart and a bar: a hollow in the wool with cream in it. was: how full it still looks, in gold, while what a hit took drains away
const LONG = 112;
export const scarfBarSize = () => ({ w: 38 + LONG + 18 + 18, h: 44 });
export function scarfBar(g, part, was, a = {}) {
  const x = 37, y = 12.5, tall = 15; g.save(); g.translate(a.shake || 0, 0); wool(g, x + LONG + 19, a); beating(g, a); fill(g, C.redDark, rr(x - 2, y - 2, LONG + 4, tall + 4, 9)); sunk(g, '#8f1730', rr(x, y, LONG, tall, 7.5));
  clipped(g, rr(x, y, LONG, tall, 7.5), () => { if (was > part) fill(g, C.gold, (c) => c.rect(x, y, LONG * was, tall)); if (part > 0) face(g, C.cream, rr(x, y, Math.max(4, LONG * part), tall, part < 1 ? 3 : 7.5)); }); g.restore();
}

// ---- counters: the thing itself and a white number, nothing behind them (w, 2026-12-24). kind: coin, spark, key, star, lives, or a maker's own
const ICON = {
  coin(g, x, y, k) { const r = 13, q = Math.max(0.12, k); g.save(); g.translate(x, y); g.scale(q, 1); fill(g, C.goldDark, disc(0, 1.5, r)); face(g, C.gold, disc(0, 0, r)); sunk(g, C.goldMid, disc(0, 0, 9.4)); fill(g, '#d98a10', rr(-2, -5, 4, 12, 2)); fill(g, '#fff3b0', rr(-2, -6, 4, 12, 2)); g.lineCap = 'round'; g.lineWidth = 1.8; g.strokeStyle = '#fffbe0'; g.beginPath(); g.arc(0, 0, 11.2, 3.5, 4.4); g.stroke(); g.restore(); },
  spark(g, x, y, k) { const s = (c, o) => { c.moveTo(x, y - 14 + o); c.lineTo(x + 11 * k, y - 2 + o); c.lineTo(x, y + 13 + o); c.lineTo(x - 11 * k, y - 2 + o); c.closePath(); }; fill(g, C.blueDark, (c) => s(c, 1.5)); face(g, C.blue, (c) => s(c, 0)); const q = (c, ...p) => fill(g, c, poly(...p.map(([a, b]) => [x + a * k, y + b]))); q('#b7ecff', [0, -14], [4, -2], [0, 13], [-11, -2]); q('#e6fbff', [0, -14], [4, -2], [-4, -2], [-11, -2]); q('#7cc9f7', [4, -2], [0, 13], [-4, -2]); q('#2f86dc', [11, -2], [0, 13], [4, -2]); if (k > 0.6) { g.fillStyle = '#ffffff'; g.fillRect(x - 6, y - 5, 2, 2); } },
  key(g, x, y, k) { const d = (c, o) => { fill(g, c, disc(x, y - 6 + o, 8)); fill(g, c, rr(x - 2.5, y - 2 + o, 5, 16, 2)); fill(g, c, rr(x, y + 4 + o, 7 * k, 4, 1.5)); fill(g, c, rr(x, y + 10 + o, 6 * k, 4, 1.5)); }; d(C.violetDark, 1.5); d(C.violet, 0); edges(g, disc(x, y - 6, 8)); fill(g, C.violetDark, disc(x, y - 6, 3.6)); fill(g, '#efe6ff', disc(x, y - 5.4, 2.6)); g.lineCap = 'round'; g.lineWidth = 1.8; g.strokeStyle = '#e2d3ff'; g.beginPath(); g.arc(x, y - 6, 6, 3.4, 4.6); g.stroke(); },
  star(g, x, y, k) { g.save(); g.translate(x, y); g.scale(k, 1); g.lineJoin = 'round'; g.lineWidth = 4; for (const [c, o] of [[C.goldDark, 1.5], [C.gold, 0]]) { g.beginPath(); star(0, o + 0.5, 11.5)(g); g.strokeStyle = g.fillStyle = c; g.stroke(); g.fill(); } fill(g, '#fff3b0', star(0, 0.5, 6)); g.restore(); },
  lives(g, x, y) { cap(g, x, y + 11, 27, 16); }, // tries: one hat each
};
export const counterIcon = (g, kind, x, y, k = 1) => ICON[kind](g, x, y, k);
// the level: a felt patch with its number, and a gold thread that goes round as XP comes in. part: 0..1 of the way to the next
function levelPatch(g, x, y, n, part, hop, points) {
  fill(g, C.tealDark, disc(x, y + 1.5, 14)); face(g, C.teal, disc(x, y, 14)); g.save(); g.lineCap = 'butt'; g.lineWidth = 3.4; g.strokeStyle = C.tealDark; g.beginPath(); g.arc(x, y, 11.4, 0, Math.PI * 2); g.stroke();
  if (part > 0) { g.lineCap = part < 1 ? 'round' : 'butt'; g.strokeStyle = C.gold; g.beginPath(); g.arc(x, y, 11.4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * part); g.stroke(); } g.restore();
  const size = n.length > 1 ? 1.05 : 1.3; bare(g, n, x - textWidth(n, { size }) / 2, y - 5.5 * size - 1.5 - (hop || 0), { size, weight: 3, color: C.white });
  if (points) { fill(g, C.redDark, disc(x + 10.5, y - 8, 5.6)); face(g, C.red, disc(x + 10.5, y - 9, 5.6)); fill(g, C.white, rr(x + 7.5, y - 9.9, 6, 1.9, 0.9)); fill(g, C.white, rr(x + 9.55, y - 12, 1.9, 6, 0.9)); } // points to spend
}
export const counterText = (c) => (c.kind === 'level' ? '' : (c.kind === 'lives' ? '×' : '') + c.text);
// room: how wide the counter itself is; w also holds the "+12" that shows for a moment beside it
export function counterSize(c) { const room = Math.ceil(32 + (c.label ? textWidth(c.label) + 6 : 0) + textWidth(counterText(c), { size: 1.4 })) + 4; return { room, w: room + (c.gain ? Math.ceil(textWidth(c.gain)) + 10 : 0), h: 30 }; }
export function counter(g, c) { // c = { kind, text, label, gain, spin 0..1, hop, icon(g, x, y), full }
  const t = counterText(c), lw = c.label ? textWidth(c.label) + 6 : 0, k = c.spin ? Math.abs(Math.cos(c.spin * Math.PI)) : 1;
  if (c.kind === 'level') levelPatch(g, 15, 14.5, c.text, c.part || 0, c.hop, c.full); else if (ICON[c.kind]) ICON[c.kind](g, 15, 14.5, k); else { fill(g, C.redDark, disc(15, 15.5, 12.5)); face(g, C.cream, disc(15, 14, 12.5)); c.icon?.(g, 15, 14); }
  if (c.label) bare(g, c.label, 32, 7); bare(g, t, 32 + lw, 4 - (c.hop || 0), { size: 1.4, weight: 3.4, color: c.full ? C.gold : C.white });
  if (c.gain) bare(g, c.gain, 32 + lw + textWidth(t, { size: 1.4 }) + 7, 7, { color: c.gain[0] === '+' ? C.gold : '#ff8a94' });
}

// ---- hat, brim, pompom and the cloth card that hangs below
export const pom = (g, x, y, r) => { fill(g, '#d98a00', disc(x, y + 1.5, r)); face(g, C.goldMid, disc(x, y, r)); fill(g, '#ffe05a', disc(x - r * 0.18, y - r * 0.2, r * 0.72)); };
export const brim = (g, x, y, w, h) => { fill(g, C.tealDark, rr(x, y, w, h, h / 2)); face(g, C.teal, rr(x, y, w, h - 4, (h - 4) / 2), h > 20 ? 'knit' : ''); };
export function dome(g, mid, bottom, w, h) { // the crown: x middle, bottom edge, width, height
  const l = mid - w / 2, r = mid + w / 2, t = bottom - h, k = w / 210; const hat = (c) => { c.moveTo(l, bottom); c.bezierCurveTo(l + 6 * k, bottom - h * 0.62, mid - 34 * k, t, mid, t); c.bezierCurveTo(mid + 34 * k, t, r - 6 * k, bottom - h * 0.62, r, bottom); };
  face(g, C.teal, hat, w > 60 ? 'knit' : '');
  clipped(g, hat, () => { face(g, C.tealMid, (c) => { c.moveTo(mid + 6 * k, t - 4); c.quadraticCurveTo(mid + 46 * k, bottom - h * 0.55, mid + 44 * k, bottom + 8); c.lineTo(r + 9, bottom + 8); c.lineTo(r + 9, t - 4); c.closePath(); }, w > 60 ? 'knit' : '', { top: 0, low: 0, rim: false }); g.strokeStyle = C.white; g.lineWidth = Math.max(2, 5 * Math.min(1, k * 1.6)); g.beginPath(); g.moveTo(l - 4, bottom - h * 0.24); g.quadraticCurveTo(mid, bottom - h * 0.72, r + 4, bottom - h * 0.24); g.stroke(); }); edges(g, hat);
}
function cap(g, x, bottom, w, h) { dome(g, x, bottom - 3, w * 0.86, h); pom(g, x, bottom - h - 4, 4); brim(g, x - w / 2, bottom - 8, w, 9); }
// a page's own colours: its cloth, its hem and the pattern knitted into it (finish.js MOTIFS)
export const PAGES = {
  main: ['#ffeec9', C.gold, 'hats'], options: ['#d8edf9', C.blue, 'cogs'], sound: ['#ffe2d0', C.orange, 'notes'], extras: ['#eadffa', C.violet, 'gifts'], muts: ['#fde0ec', C.pink, 'stars'], moves: ['#def2d3', C.leaf, 'boots'], attacks: ['#ffe0d4', C.red, 'gloves'], clear: ['#fff0c4', C.gold, 'stars'],
};
export function cloth(g, x, y, w, h, r = 18, page = 'main', drift = 0) {
  const [color, trim, motif] = PAGES[page], hem = (c) => { const n = Math.max(3, Math.round((w - r) / 11)), a = (w - r) / n; c.roundRect(x, y, w, h, r); for (let i = 0; i < n; i++) { const m = x + r / 2 + (i + 0.5) * a; c.moveTo(m + a / 2 + 0.5, y + h - 2); c.arc(m, y + h - 2, a / 2 + 0.5, 0, Math.PI); c.closePath(); } }; // a scalloped hem in the page's colour
  under(g, hem, 2, 5); face(g, trim, hem, '', { rim: false }); const s = rr(x, y, w, h - 1, r); face(g, color, s, motif, { drift });
  g.save(); g.setLineDash([5, 4]); g.lineCap = 'round'; g.lineWidth = 1.5; g.strokeStyle = tone(color, -0.16); g.beginPath(); rr(x + 5, y + 5, w - 10, h - 11, r - 5)(g); g.stroke(); g.restore();
}
// the end of the scarf, laid over the chosen line
export function band(g, x, y, w, h) {
  under(g, rr(x, y, w, h, 4), 2, 4); for (let k = 0, n = Math.round(h / 6.8), s = h / n; k < n; k++) face(g, k % 2 ? C.gold : C.goldMid, rr(x + w - 2, y + k * s, 13 - (k % 2) * 2, s, 3));
  fill(g, C.redDark, rr(x, y, w, h, 4)); face(g, C.red, rr(x, y, w, h - 5, 4), 'knit'); fill(g, C.gold, (c) => c.rect(x + w - 12, y, 5, h));
}
// a wool button: done up (on) or empty (off)
export const button = (g, x, y, on, ring = C.greyDark) => { if (on) pom(g, x, y, 8); else { fill(g, ring, disc(x, y, 8)); sunk(g, C.cream, disc(x, y, 5.5)); } };
// a strand of scarf with the pompom to slide
export function slider(g, x, y, w, v, on) { fill(g, on ? C.redDark : C.greyDark, rr(x, y - 3, w, 8, 4)); sunk(g, on ? C.cream : C.grey, rr(x, y - 3, w, 6, 3)); face(g, on ? C.gold : C.teal, rr(x, y - 3, Math.max(6, w * v), 6, 3)); pom(g, x + 8 + (w - 16) * v, y, 8); }

// a badge a thing lies in: a domed disc with a pale rim, or an empty hollow. x, y its middle
export function badge(g, x, y, r, color, { empty = false, motif = '' } = {}) {
  if (empty) { sunk(g, tone(color, -0.12), disc(x, y, r - 1)); return; } under(g, disc(x, y, r), 0, 3); fill(g, tone(color, -0.3), disc(x, y + 1.5, r)); face(g, tone(color, 0.62), disc(x, y, r)); face(g, color, disc(x, y, r - 2.6), motif, { top: 0, rim: false }); edges(g, disc(x, y, r - 2.6), { top: -0.9, low: -0.7, rim: false });
}
