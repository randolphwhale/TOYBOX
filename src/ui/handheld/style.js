// The two looks of the interface (w's rule, docs/successor/PIECE-CHECKLIST.md section 8) and what they share.
//   Lad's clothes   his scarf, hat and pompom: whatever is about Lad himself or is always there (hearts, counters, pause and its pages)
//   cut paper       ribbons, sheets and flags: everything else (prompts, talking, signs, and anything met now and then)
// Both use the same lettering (letters.js), the same colours, and the same finish: light, edges, shadow, knit and paper all come from
// finish.js, softly and never glossy. Everything is drawn in units of one picture pixel (pane.js).
import { drawText, textWidth } from './letters.js';
import { fill, flat, face, under } from './finish.js';
import { CUT, MOUSE, MOUSE_W, SHIFT_ROOM, pressed } from '../../input/mouseShape.js';
export const C = {
  cream: '#fff6e0', creamDark: '#e4c08c', ink: '#5b3a2b', soft: '#8f6d5b', mark: '#54323c',
  red: '#f0394a', redDark: '#c4213f', teal: '#1fb8a4', tealMid: '#17a08f', tealDark: '#0c7468',
  gold: '#ffd23f', goldMid: '#f7b51e', goldDark: '#c97a00', white: '#ffffff', shade: '#24305a55',
  blue: '#4aa8f0', blueDark: '#1f6cc0', violet: '#a47bf0', violetDark: '#6c43c4', grey: '#cbbfb4', greyDark: '#a3948c',
  leaf: '#5fb648', leafDark: '#2f7f3a', pink: '#f06ca6', pinkDark: '#b83d78', orange: '#f7893b', orangeDark: '#c2561a',
};
export { fill, flat, face, sunk, under, edges, across, down, material, dashes, tone, calm, FINISH, MOTIFS } from './finish.js';
export const rr = (x, y, w, h, r) => (g) => g.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2)));
export const disc = (x, y, r) => (g) => { g.moveTo(x + r, y); g.arc(x, y, r, 0, 7); };
export const poly = (...p) => (g) => { p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
export const heart = (x, y, s) => (g) => {
  const k = s / 20, m = (a, b) => [x + a * k, y + b * k]; g.moveTo(...m(0, 9)); g.bezierCurveTo(...m(-5, 5.5), ...m(-10.5, 1.5), ...m(-10, -4)); g.bezierCurveTo(...m(-9.5, -9.5), ...m(-2.5, -10), ...m(0, -5));
  g.bezierCurveTo(...m(2.5, -10), ...m(9.5, -9.5), ...m(10, -4)); g.bezierCurveTo(...m(10.5, 1.5), ...m(5, 5.5), ...m(0, 9)); g.closePath();
};
// a rectangle whose edges are scalloped, a bump every r * 2 or so: the coloured sheet behind a paper, the hem of a cloth
export const scallops = (x, y, w, h, r = 3.5) => (g) => {
  const n = Math.max(2, Math.round(w / (r * 2))), m = Math.max(2, Math.round(h / (r * 2))), a = w / n, b = h / m; g.moveTo(x, y);
  for (let i = 0; i < n; i++) g.quadraticCurveTo(x + (i + 0.5) * a, y - r, x + (i + 1) * a, y); for (let i = 0; i < m; i++) g.quadraticCurveTo(x + w + r, y + (i + 0.5) * b, x + w, y + (i + 1) * b);
  for (let i = n; i > 0; i--) g.quadraticCurveTo(x + (i - 0.5) * a, y + h + r, x + (i - 1) * a, y + h); for (let i = m; i > 0; i--) g.quadraticCurveTo(x - r, y + (i - 0.5) * b, x, y + (i - 1) * b); g.closePath();
};
export const star = (x, y, r) => (g) => { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.52 : r; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); };
// words with nothing behind them: white with a dark shadow, readable over sky and grass alike
export const bare = (g, str, x, y, o = {}) => { const w = (o.weight || 3.2) + 3 / (o.size || 1); for (const d of [2.5, 1]) drawText(g, str, x + (d > 2 ? 1 : 0), y + d, { ...o, weight: w, color: '#2b2b52' }); return drawText(g, str, x, y, { weight: 3.2, color: C.white, ...o }); };
export const turned = (g, x, y, a, fn) => { g.save(); g.translate(x, y); g.rotate(a); fn(); g.restore(); };
export const clipped = (g, shape, fn) => { g.save(); g.beginPath(); shape(g); g.clip(); fn(); g.restore(); };

// a key of the keyboard, the mouse or a gamepad. info = glyphInfo(...) or { label }. Returns its width; height is always 19 (+2 below)
const ARROW = { '←': 2, '→': 0, '↑': 3, '↓': 1 };
const mouse = (i) => i.kind === 'mouse' && /^(Mouse[012]|Wheel|MouseMove)/.test(i.code || '');
const shapes = {}, shape = (k) => (shapes[k] ??= new Path2D(MOUSE[k]));
export function keyWidth(i) { return mouse(i) ? MOUSE_W + (i.code === 'MouseMove' ? 10 : i.shift ? SHIFT_ROOM : 0) : Math.max(19, Math.round(textWidth(i.label)) + 9); }
export function drawKey(g, i, x, y, { face: top = C.teal, edge = C.tealDark, color = C.cream } = {}) {
  const w = keyWidth(i), arrow = ARROW[i.label];
  if (mouse(i)) { // the shapes of w's drawing (input/mouseShape.js): pale with dark lines, the pressed one filled in
    const on = pressed(i.code), part = (k) => { const p = shape(k); g.fillStyle = on === k ? C.red : '#bfe6e0'; g.fill(p); g.stroke(p); };
    g.save(); g.translate(x + (i.code === 'MouseMove' ? 5 : i.shift ? SHIFT_ROOM : 0), y - 1); g.strokeStyle = C.mark; g.lineWidth = 1.6; g.lineJoin = 'round'; if (i.shift) { g.fillStyle = C.mark; g.fill(shape('shift')); g.save(); g.clip(shapes.cut ??= new Path2D(CUT), 'evenodd'); } for (const k of ['left', 'right', 'wheel', 'body']) part(k); if (i.shift) g.restore();
    if (i.code === 'WheelUp') flat(g, C.red, poly([5.5, 17.5], [11.5, 17.5], [8.5, 13.5])); if (i.code === 'WheelDown') flat(g, C.red, poly([5.5, 14], [11.5, 14], [8.5, 18]));
    if (i.code === 'MouseMove') { flat(g, C.mark, poly([-5, 11], [-1, 7.5], [-1, 14.5])); flat(g, C.mark, poly([22, 11], [18, 7.5], [18, 14.5])); }
    g.restore(); return w;
  }
  fill(g, edge, rr(x, y, w, 21, 5)); face(g, top, rr(x, y, w, 19, 5));
  if (arrow !== undefined) turned(g, x + w / 2, y + 9.5, (arrow * Math.PI) / 2, () => fill(g, color, poly([5, 0], [-3.5, -5], [-3.5, 5])));
  else drawText(g, i.label, x + w / 2, y + 3, { color, align: 'center' });
  return w;
}
