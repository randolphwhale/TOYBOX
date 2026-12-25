// The picture of the game's own cursor: a small mitten cut from paper, in the interface's colours and on the picture's own pixels.
//   KINDS[kind] = { w, h, hot: [x, y], draw(g) }     units; hot is the point that clicks
//   kindOf(cssCursor) -> kind                        what a CSS cursor name looks like here ('' = nothing is shown)
import { C, face, flat, under, rr, turned } from './style.js';
const OUT = '#4a2a38', SKIN = C.cream, CUFF = C.red;
// a shape with its dark outline: every part is outlined first and coloured after, so parts that touch become one hand
function cut(g, parts, w = 2.6) {
  g.lineJoin = g.lineCap = 'round';
  for (const [, shape] of parts) under(g, shape, 1, 1.5);
  for (const [, shape] of parts) { g.beginPath(); shape(g); g.strokeStyle = g.fillStyle = OUT; g.lineWidth = w; g.stroke(); g.fill(); }
  for (const [color, shape] of parts) face(g, color, shape, '', { rim: false });
}
const line = (g, x, y, h) => flat(g, OUT, rr(x, y, 1, h, 0.5));
const hand = (g, down) => turned(g, 0, 0, -0.16, () => {
  const top = down ? 4 : 2;
  cut(g, [
    [CUFF, rr(4, 20, 11.5, 4.5, 2)],
    [SKIN, rr(-0.5, 11, 6, 5.5, 2.7)],
    [SKIN, (c) => { c.roundRect(2.6, 9.5, 13.4, 10.5, 4); c.roundRect(3.6, top, 4.8, 14, 2.4); }],
  ]);
  line(g, 9, 9.8, 4); line(g, 12.4, 10.2, 3.4);
});
const open = (g) => { cut(g, [[CUFF, rr(4.5, 18.5, 11, 4.5, 2)], [SKIN, (c) => { c.roundRect(3, 9, 14, 9.5, 4); c.roundRect(3.2, 3.5, 4, 11, 2); c.roundRect(7.8, 2, 4, 12, 2); c.roundRect(12.4, 3.5, 4, 11, 2); }], [SKIN, rr(0.6, 9.6, 5, 6, 2.5)]]); };
const fist = (g) => { cut(g, [[CUFF, rr(4.5, 18.5, 11, 4.5, 2)], [SKIN, rr(2.4, 7.5, 15, 11, 4.4)], [SKIN, rr(0.8, 10.5, 5.4, 5, 2.4)]]); line(g, 8, 8, 4); line(g, 11.4, 8, 4); line(g, 14.6, 8.6, 3.4); };
const beam = (g) => cut(g, [[C.cream, (c) => { c.rect(4.2, 3, 1.8, 14); c.rect(2, 2, 6.2, 1.8); c.rect(2, 16.2, 6.2, 1.8); }]], 2.2);
const cross = (g) => cut(g, [[C.cream, (c) => { c.rect(8.1, 2, 1.8, 5); c.rect(8.1, 11, 1.8, 5); c.rect(2, 8.1, 5, 1.8); c.rect(11, 8.1, 5, 1.8); }]], 2.2);
const at = (x, y, fn) => (g) => { g.save(); g.translate(x, y); fn(g); g.restore(); };
export const KINDS = {
  point: { w: 24, h: 30, hot: [6.4, 2.6], draw: at(1.6, 2.4, (g) => hand(g, false)) },
  press: { w: 24, h: 30, hot: [6.4, 2.6], draw: at(1.6, 2.4, (g) => hand(g, true)) },
  grab: { w: 21, h: 27, hot: [10, 12], draw: at(1, 1, open) },
  hold: { w: 21, h: 27, hot: [10, 12], draw: at(1, 1, fist) },
  text: { w: 11, h: 21, hot: [5, 10], draw: beam },
  aim: { w: 19, h: 19, hot: [9, 9], draw: cross },
};
export function kindOf(css, down = false) {
  const c = String(css || '');
  if (c === 'none') return '';
  if (c === 'grab' || c === 'grabbing' || c === 'move' || c.endsWith('-resize')) return down || c === 'grabbing' ? 'hold' : 'grab';
  if (c === 'text') return 'text';
  if (c === 'crosshair') return 'aim';
  return down ? 'press' : 'point';
}
