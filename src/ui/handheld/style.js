// The two looks of the interface (w's rule, docs/successor/PIECE-CHECKLIST.md section 8) and what they share.
//   Lad's clothes   his scarf, hat and pompom: whatever is about Lad himself or is always there (hearts, counters, pause and its pages)
//   cut paper       ribbons, sheets and flags: everything else (prompts, talking, signs, and anything met now and then)
// Both use the same lettering (letters.js), the same colours, the same soft shadow and the light from above. Flat colour with one darker
// tone, no gloss, no gradients, no outlines round plates. Everything is drawn in units of one picture pixel (pane.js).
import { drawText, textWidth } from './letters.js';
export const C = {
  cream: '#fff6e0', creamDark: '#e4c08c', ink: '#54323c', soft: '#a08474',
  red: '#f0394a', redDark: '#c4213f', teal: '#1fb8a4', tealMid: '#17a08f', tealDark: '#0c7468',
  gold: '#ffd23f', goldMid: '#f7b51e', goldDark: '#c97a00', white: '#ffffff', shade: '#24305a55',
  blue: '#4aa8f0', blueDark: '#1f6cc0', violet: '#a47bf0', violetDark: '#6c43c4', grey: '#cbbfb4', greyDark: '#a3948c',
};
export const fill = (g, color, fn) => { g.beginPath(); fn(g); g.fillStyle = color; g.fill(); };
export const rr = (x, y, w, h, r) => (g) => g.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2)));
export const disc = (x, y, r) => (g) => g.arc(x, y, r, 0, 7);
export const poly = (...p) => (g) => { p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
export const heart = (x, y, s) => (g) => {
  const k = s / 20, m = (a, b) => [x + a * k, y + b * k]; g.moveTo(...m(0, 9)); g.bezierCurveTo(...m(-5, 5.5), ...m(-10.5, 1.5), ...m(-10, -4)); g.bezierCurveTo(...m(-9.5, -9.5), ...m(-2.5, -10), ...m(0, -5));
  g.bezierCurveTo(...m(2.5, -10), ...m(9.5, -9.5), ...m(10, -4)); g.bezierCurveTo(...m(10.5, 1.5), ...m(5, 5.5), ...m(0, 9)); g.closePath();
};
export const star = (x, y, r) => (g) => { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.52 : r; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); };
export const turned = (g, x, y, a, fn) => { g.save(); g.translate(x, y); g.rotate(a); fn(); g.restore(); };
export const clipped = (g, shape, fn) => { g.save(); g.beginPath(); shape(g); g.clip(); fn(); g.restore(); };

// a key of the keyboard, the mouse or a gamepad. info = glyphInfo(...) or { label }. Returns its width; height is always 19 (+2 below)
const ARROW = { '←': 2, '→': 0, '↑': 3, '↓': 1 };
const mouse = (i) => i.kind === 'mouse' && /^(Mouse[012]|Wheel|MouseMove)/.test(i.code || '');
export function keyWidth(i) { return mouse(i) ? (i.code === 'MouseMove' ? 27 : 19) : Math.max(19, Math.round(textWidth(i.label)) + 9); }
export function drawKey(g, i, x, y, { face = C.teal, edge = C.tealDark, color = C.cream } = {}) {
  const w = keyWidth(i), arrow = ARROW[i.label];
  if (mouse(i)) {
    const cx = x + w / 2, l = cx - 7, on = (n) => i.code === 'Mouse' + n; fill(g, edge, rr(l, y, 14, 21, 7)); fill(g, face, rr(l, y, 14, 19, 7));
    clipped(g, rr(l, y, 14, 19, 7), () => { fill(g, color, (c) => { if (on(0)) c.rect(l, y, 6.5, 8); if (on(2)) c.rect(cx + 0.5, y, 7, 8); }); fill(g, edge, (c) => { c.rect(l, y + 8, 14, 1.5); c.rect(cx - 0.75, y, 1.5, 8); }); });
    if (/Mouse1|Wheel/.test(i.code)) fill(g, color, rr(cx - 1.5, y + 2, 3, 6, 1.5));
    if (i.code === 'WheelUp') fill(g, color, poly([cx - 3.5, y + 15], [cx + 3.5, y + 15], [cx, y + 11])); if (i.code === 'WheelDown') fill(g, color, poly([cx - 3.5, y + 11.5], [cx + 3.5, y + 11.5], [cx, y + 15.5]));
    if (i.code === 'MouseMove') { fill(g, face, poly([x, y + 10], [x + 4, y + 6.5], [x + 4, y + 13.5])); fill(g, face, poly([x + w, y + 10], [x + w - 4, y + 6.5], [x + w - 4, y + 13.5])); }
    return w;
  }
  fill(g, edge, rr(x, y, w, 21, 5)); fill(g, face, rr(x, y, w, 19, 5));
  if (arrow !== undefined) turned(g, x + w / 2, y + 9.5, (arrow * Math.PI) / 2, () => fill(g, color, poly([5, 0], [-3.5, -5], [-3.5, 5])));
  else drawText(g, i.label, x + w / 2, y + 3, { color, align: 'center' });
  return w;
}
