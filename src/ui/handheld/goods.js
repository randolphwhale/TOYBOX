// A shop in cut paper: a sheet with the shop's name on a ribbon and the goods side by side, each as its picture with a price tag under it.
// The chosen one stands on red paper; its name and one line about it are below. Sold out: the picture pales and the tag is torn off.
//   goodsSize(o), goods(g, o, paint)   o = { title, items: [{ price, left, out, poor, hop, shake }], sel, name, about, hot, purse }
//   paint(g, i, x, y, size)            draws thing i around x, y
//   spot(o, i)                         { x, y, w, h } of thing i
import { C, fill, rr, poly, turned } from './style.js';
import { drawText, textWidth, fitText } from './letters.js';
import { sheet, ribbon } from './paper.js';
import { counterIcon } from './clothes.js';

const TAG = 82, TOP = 26, HIGH = 88, under = (g, shape) => { g.save(); g.translate(2, 3); fill(g, C.shade, shape); g.restore(); };
const inner = (o) => Math.max(o.items.length * TAG, 250, textWidth(o.title) + 50 + (o.purse ? textWidth(o.purse, { size: 1.2 }) + 34 : 0));
export const goodsSize = (o) => ({ w: inner(o) + 40, h: TOP + HIGH + 55 });
export function spot(o, i) { const w = inner(o); return { x: Math.round(20 + (w - o.items.length * TAG) / 2 + i * TAG), y: TOP, w: TAG, h: HIGH }; }
export function goods(g, o, paint) {
  const { w, h } = goodsSize(o); sheet(g, 9, 11, w - 19, h - 24, 0.008); ribbon(g, 14, 2, o.title);
  if (o.purse) { const pw = textWidth(o.purse, { size: 1.2 }); drawText(g, o.purse, w - 20, 16, { size: 1.2, weight: 3.3, color: C.ink, align: 'right' }); g.save(); g.translate(w - 32 - pw, 25); g.scale(0.7, 0.7); counterIcon(g, 'spark', 0, 0); g.restore(); }
  o.items.forEach((it, i) => {
    const s = spot(o, i), on = i === o.sel, x = s.x + s.w / 2 + (it.shake || 0), y = s.y + 34 - (on ? 3 : 0) - (it.hop || 0);
    if (on) { const p = (d) => poly([s.x + 4, s.y + 1], [s.x + s.w - 5, s.y - 1], [s.x + s.w - 3, s.y + 70 + d], [s.x + 3, s.y + 71 + d]); under(g, p(3)); fill(g, C.redDark, p(3)); fill(g, C.red, p(0)); }
    g.save(); if (it.out) g.globalAlpha = 0.3; paint(g, i, x, y, on ? 58 : 52); g.restore();
    if (it.left) { const lw = textWidth(it.left) + 10; fill(g, C.tealDark, rr(x + 32 - lw, s.y + 2, lw, 19, 9)); fill(g, C.teal, rr(x + 32 - lw, s.y + 2, lw, 17, 8)); drawText(g, it.left, x + 32 - lw / 2, s.y + 4, { color: C.cream, align: 'center' }); }
    if (it.out) return; // the tag: a slip with a hole, hung a little crooked
    const pw = textWidth(it.price, { size: 1.15 }), tw = pw + 36; turned(g, x, s.y + 74, i % 2 ? 0.03 : -0.03, () => {
      const p = (d) => poly([-tw / 2 + 5, -11], [tw / 2, -11], [tw / 2, 10 + d], [-tw / 2 + 5, 10 + d], [-tw / 2 - 1, d / 2]); under(g, p(2)); fill(g, C.creamDark, p(2)); fill(g, '#ffffff', p(0));
      g.save(); g.translate(-tw / 2 + 15, 0); g.scale(0.62, 0.62); counterIcon(g, 'spark', 0, 0); g.restore(); drawText(g, it.price, tw / 2 - 7, -8, { size: 1.15, weight: 3.3, color: it.poor ? C.red : C.ink, align: 'right' });
    });
  });
  const y = TOP + HIGH + 5, room = w - 44; if (o.hot) { drawText(g, fitText(o.hot, room, { size: 1.1 }), w / 2, y + 7, { size: 1.1, color: C.redDark, align: 'center' }); return; }
  drawText(g, fitText(o.name, room, { size: 1.1 }), w / 2, y - 1, { size: 1.1, weight: 3.4, color: C.ink, align: 'center' }); if (o.about) drawText(g, fitText(o.about, room), w / 2, y + 18, { color: C.soft, align: 'center' });
}
