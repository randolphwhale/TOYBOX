// Cut paper: a cream flag for the interact key, a sheet laid over a yellow one for talking, a red ribbon for names and choices.
import { C, fill, face, under, edges, material, tone, rr, poly, turned, scallops, drawKey, keyWidth } from './style.js';
import { drawText, textWidth, chars } from './letters.js';

// ---- the flag over a thing Lad can use: the key and one word. The point of the flag is at the bottom middle of the drawing
export const flagSize = (key, word) => ({ w: Math.ceil(keyWidth(key) + textWidth(word, { size: 1.1 }) + 34), h: 44 });
export function flag(g, key, word, near = 0) {
  const { w } = flagSize(key, word), W = w - 6, kw = keyWidth(key);
  turned(g, w / 2, 17 - near, -0.03, () => {
    const a = W / 2, h = 14, s = poly([-a, -h], [a, -h + 1], [a - 6, 1], [a, h], [6, h], [0, h + 8], [-6, h], [-a, h - 1]);
    under(g, s); face(g, C.cream, s, 'paper'); drawKey(g, key, -a + 5, -10); drawText(g, word, -a + 11 + kw, -8, { size: 1.1, color: C.ink });
  });
}
// ---- what somebody says or feels in passing: a torn-off note
export function noteSize(lines, big) { const size = big ? 1.4 : 1; return { w: Math.ceil(Math.max(12, ...lines.map((l) => textWidth(l, { size })))) + 24, h: lines.length * (big ? 24 : 18) + 27 }; }
export function note(g, lines, { big = false, color = C.ink } = {}) {
  const { w, h } = noteSize(lines, big), W = w - 4, H = h - 12, m = w / 2, s = poly([2, 3], [W - 1, 1], [W, H], [m + 6, H], [m, H + 8], [m - 5, H], [0, H + 1]);
  under(g, s); face(g, C.cream, s, 'paper'); lines.forEach((l, i) => drawText(g, l, m - 1, 9 + i * 18, { size: big ? 1.4 : 1, color, align: 'center', weight: big ? 3.4 : 3 }));
}

// ---- the text box. Text comes as segments { t, fx, color }; every letter knows where it stands, so the box never moves while it is typed
export function layoutText(segs, width, size, keyOf) {
  const words = []; let cur = null, n = 0; const add = (it) => { (cur ??= { items: [], w: 0 }).items.push(it); cur.w += it.w; };
  for (const [si, s] of segs.entries()) {
    if (s.fx === 'key') { const key = s.key || keyOf(s.t), w = keyWidth(key) + 3; add({ key, w, n, si }); n += s.t.length; continue; }
    const z = size * (s.fx === 'big' ? 1.35 : s.fx === 'small' ? 0.85 : 1);
    for (const c of chars(s.t)) { if (c === '\n') { words.push(cur ?? { items: [], w: 0 }, 'br'); cur = null; } else if (/\s/.test(c)) { if (cur) words.push(cur); cur = null; words.push({ space: 5.5 * z + z }); } else add({ c, w: (textWidth(c, { size: z }) + z), n, si, z, s }); n += c.length; }
  }
  if (cur) words.push(cur);
  const out = []; let x = 0, line = 0, gap = 0;
  for (const w of words) {
    if (w === 'br') { line++; x = gap = 0; continue; } if (w.space) { gap = x ? w.space : 0; continue; }
    if (x && x + gap + w.w > width) { line++; x = 0; } else x += gap; gap = 0;
    for (const it of w.items) { if (x && x + it.w > width) { line++; x = 0; } it.x = Math.round(x); it.line = line; x += it.w; out.push(it); }
  }
  out.lines = line + 1; out.w = Math.ceil(out.reduce((m, it) => Math.max(m, it.x + it.w), 0)); return out;
}
const PLAY = { wave: (i, t) => [0, Math.round(Math.sin(t * 7 - i * 0.55) * 2)], shake: (i, t) => { const k = Math.floor(t * 14) + i * 7; return [((k * 13) % 3) - 1, ((k * 29) % 3) - 1]; } };
export const moves = (segs) => segs.some((s) => PLAY[s.fx]);
export function drawWords(g, items, x, y, pitch, shown, t) {
  for (const it of items) {
    if (it.n >= shown) continue; const Y = y + it.line * pitch; if (it.key) { drawKey(g, it.key, x + it.x, Y - 2); continue; }
    const [dx, dy] = PLAY[it.s.fx]?.(it.n, t) ?? [0, 0], bold = it.s.fx === 'bold';
    drawText(g, it.c, x + it.x + dx, Y + dy - Math.round((it.z - 1) * 7), { size: it.z, weight: bold || it.s.fx === 'big' ? 3.6 : 3, color: it.s.color || (bold ? C.redDark : C.ink) });
  }
}
// the sheet: x, y, w, h of the cream paper; tilt turns the yellow sheet behind it
export function sheet(g, x, y, w, h, tilt = 0.018, { back = C.goldMid, motif = 'paper', drift = 0 } = {}) { // back: the scalloped sheet behind; motif: what is pressed into the front
  const s = poly([x + 4, y + 2], [x + w - 3, y - 2], [x + w + 1, y + h - 1], [x, y + h + 2]);
  turned(g, x + w / 2, y + h / 2, tilt, () => { const b = scallops(-w / 2 - 3.5, -h / 2 - 2.5, w + 7, h + 6, 3.6); under(g, b, 2, 4); face(g, back, b, 'paper'); });
  fill(g, tone(back, -0.22), poly([x + 2, y + h + 3], [x + w + 1, y + h], [x + w + 1, y + h + 2], [x + 2, y + h + 5])); face(g, C.cream, s, 'paper'); if (motif !== 'paper') material(g, s, motif, drift, C.cream);
}
// a name on a ribbon with a notched end. Returns its width
export function ribbon(g, x, y, text, { color = C.red, dark = C.redDark, size = 1, left = 11, tilt = -0.02 } = {}) {
  const w = Math.ceil(textWidth(text, { size })) + left + 23, h = 23, s = (o) => poly([o, 0], [w, 0], [w - 9, h / 2], [w, h], [o, h]);
  turned(g, x, y, tilt, () => { under(g, s(0)); fill(g, dark, s(0)); g.save(); g.beginPath(); s(0)(g); g.clip(); fill(g, color, (c) => c.rect(0, 0, w, h - 3)); g.restore(); edges(g, s(0)); drawText(g, text, left, 4, { size, color: C.cream }); });
  return w;
}
// a round scrap beside the name for a feeling; the smile is a little yellow face
export function scrap(g, x, y, sign, color = C.red) { const w = Math.max(24, textWidth(sign, { size: 1.1 }) + 14), s = (c) => c.roundRect(-w / 2, -12, w, 24, 12); turned(g, x + w / 2, y, 0.08, () => { under(g, s); const smile = sign === '\u263a'; face(g, smile ? C.gold : C.cream, s, 'paper'); drawText(g, sign, 0, smile ? -7 : -8, { size: 1.1, color: smile ? C.ink : color, align: 'center', weight: 3.4 }); }); }
// answers: a small sheet of its own, the chosen one on a ribbon
export const CHOICE_H = 27;
export function choices(g, x, y, w, list, at, key) {
  const h = list.length * CHOICE_H + 11; sheet(g, x, y, w, h, -0.02);
  list.forEach((label, i) => {
    const Y = y + 6 + i * CHOICE_H, on = i === at, s = poly([x - 8, Y], [x + w + 9, Y], [x + w, Y + CHOICE_H / 2 - 1], [x + w + 9, Y + CHOICE_H - 2], [x - 8, Y + CHOICE_H - 2]);
    if (on) { under(g, s); fill(g, C.redDark, s); g.save(); g.beginPath(); s(g); g.clip(); fill(g, C.red, (c) => c.rect(x - 8, Y, w + 18, CHOICE_H - 5)); g.restore(); edges(g, s); }
    drawText(g, label, x + 14, Y + 5, { size: 1.05, color: on ? C.cream : C.ink });
  });
}
// more to read: a teal corner that nods
export const more = (g, x, y, up) => { fill(g, C.tealDark, poly([x, y + 2 - up], [x + 16, y + 2 - up], [x + 8, y + 13 - up])); face(g, C.teal, poly([x, y - up], [x + 16, y - up], [x + 8, y + 11 - up])); };
