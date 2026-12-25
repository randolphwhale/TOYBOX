// A shop in cut paper: a sheet with the shop's name on a ribbon and the goods side by side, each as its picture with a price tag under it.
// Each lies in a badge; the chosen one floats over a gold one, its name and one line about it below. Sold out: an empty hollow.
//   goodsSize(o), goods(g, o, paint)   o = { title, items: [{ price, left, out, poor, hop, shake }], sel, name, about, hot, purse, color, bob, drift }
//   o.about is the line of the chosen one, o.lines are those of all of them: the sheet is wide enough for each, so it keeps its width
//   paint(g, i, x, y, size)            draws thing i around x, y
//   spot(o, i)                         { x, y, w, h } of thing i
import { C, fill, face, under, edges, tone, rr, poly, turned } from './style.js';
import { drawText, textWidth, fitText, wrapText } from './letters.js';
import { sheet, ribbon } from './paper.js';
import { counterIcon, badge } from './clothes.js';

const TAG = 82, TOP = 34, HIGH = 88, AWN = 25;
const inner = (o) => Math.max(o.items.length * TAG, 250, ...(o.lines || []).map((t) => Math.min(380, Math.ceil(textWidth(t)) + 6)), textWidth(o.title) + 60 + (o.purse ? textWidth(o.purse, { size: 1.1 }) + 50 : 0));
export const goodsSize = (o) => ({ w: inner(o) + 40, h: TOP + HIGH + 55 });
export function spot(o, i) { const w = inner(o); return { x: Math.round(20 + (w - o.items.length * TAG) / 2 + i * TAG), y: TOP, w: TAG, h: HIGH }; }
// the striped awning over a stall: cloth in the shop's colour and cream, every stripe with a round end
function awning(g, x, y, w, color) {
  const n = Math.max(5, Math.round(w / 19) | 1), a = w / n, stripe = (i) => (c) => { const l = x + i * a, k = 4 * (1 - i / n) - 4 * (i / n); c.moveTo(l + k * 0.9 + 1, y); c.lineTo(l + a + (4 - (8 * (i + 1)) / n) * 0.9 + 0.4, y); c.lineTo(l + a + 0.4, y + AWN - 8); c.arc(l + a / 2 + 0.2, y + AWN - 8, a / 2 + 0.2, 0, Math.PI); c.closePath(); };
  under(g, (c) => { for (let i = 0; i < n; i++) stripe(i)(c); }, 0, 4); for (let i = 0; i < n; i++) face(g, i % 2 ? '#fff6e0' : color, stripe(i), 'paper', { top: 0 }); const top = rr(x + 3, y - 2, w - 6, 5, 2.5); fill(g, tone(color, -0.3), top); edges(g, top);
}
export function goods(g, o, paint) { // o.color: the shop's own colour; o.bob: how far the chosen thing floats; o.drift: how far the pattern has wandered
  const { w, h } = goodsSize(o), color = o.color || C.red, dark = tone(color, -0.3); sheet(g, 11, 13, w - 23, h - 26, 0.006, { back: color, motif: 'gems', drift: o.drift }); awning(g, 4, 4, w - 9, color);
  ribbon(g, 16, 5, o.title, { color: dark, dark: tone(dark, -0.3) });
  if (o.purse) { const pw = Math.ceil(textWidth(o.purse, { size: 1.1 })) + 32, x = w - 18 - pw; under(g, rr(x, 6, pw, 21, 10)); face(g, C.cream, rr(x, 6, pw, 21, 10), 'paper'); g.save(); g.translate(x + 13, 16); g.scale(0.62, 0.62); counterIcon(g, 'spark', 0, 0); g.restore(); drawText(g, o.purse, x + pw - 9, 9, { size: 1.1, color: C.ink, align: 'right' }); }
  o.items.forEach((it, i) => {
    const s = spot(o, i), on = i === o.sel, x = s.x + s.w / 2 + (it.shake || 0), up = (on ? 2 + (o.bob || 0) : 0) + (it.hop || 0), y = s.y + 34;
    if (it.out) { badge(g, x, y, 28, '#f3dfb6', { empty: true }); return; }
    if (on) { const k = (c) => { for (let q = 0; q < 14; q++) { const a = (q * Math.PI) / 7; c.moveTo(x + Math.cos(a) * 29 + 6.2, y + Math.sin(a) * 29); c.arc(x + Math.cos(a) * 29, y + Math.sin(a) * 29, 6.2, 0, 7); } c.moveTo(x + 30, y); c.arc(x, y, 30, 0, 7); }; under(g, k, 0, 3); fill(g, C.red, k); badge(g, x, y, 28, '#ffc93c'); } else badge(g, x, y, 28, '#6fd3c9');
    g.save(); g.globalAlpha = 0.16; g.fillStyle = '#3a1c10'; g.beginPath(); g.ellipse(x, y + 19, 15 - up * 0.7, 3.4, 0, 0, 7); g.fill(); g.restore(); paint(g, i, x, y - 1 - up, on ? 46 : 42);
    if (it.left) { const lw = textWidth(it.left) + 10; fill(g, C.redDark, rr(x + 36 - lw, s.y + 1, lw, 19, 9)); face(g, C.red, rr(x + 36 - lw, s.y + 1, lw, 17, 8)); drawText(g, it.left, x + 36 - lw / 2, s.y + 3, { color: C.cream, align: 'center' }); }
    const pw = textWidth(it.price, { size: 1.15 }), tw = pw + 36; turned(g, x, s.y + 74, i % 2 ? 0.03 : -0.03, () => { // the tag: a slip with a hole, hung a little crooked
      const p = (d) => poly([-tw / 2 + 5, -11], [tw / 2, -11], [tw / 2, 10 + d], [-tw / 2 + 5, 10 + d], [-tw / 2 - 1, d / 2]); under(g, p(2)); fill(g, C.creamDark, p(2)); face(g, '#ffffff', p(0), 'paper');
      g.save(); g.translate(-tw / 2 + 15, 0); g.scale(0.62, 0.62); counterIcon(g, 'spark', 0, 0); g.restore(); drawText(g, it.price, tw / 2 - 7, -8, { size: 1.15, weight: 3.3, color: it.poor ? C.red : C.ink, align: 'right' });
    });
  });
  const y = TOP + HIGH + 5, room = w - 44; if (o.hot) { const l = wrapText(o.hot, room, { size: 1.1 }); if (l.length > 2) l.splice(1, l.length, fitText(l.slice(1).join(' '), room, { size: 1.1 })); l.forEach((t, i) => drawText(g, t, w / 2, y + (l.length > 1 ? -2 + i * 19 : 7), { size: 1.1, color: C.redDark, align: 'center' })); return; }
  drawText(g, fitText(o.name, room, { size: 1.1 }), w / 2, y - 1, { size: 1.1, weight: 3.4, color: C.ink, align: 'center' }); if (o.about) drawText(g, fitText(o.about, room), w / 2, y + 18, { color: C.soft, align: 'center' });
}
