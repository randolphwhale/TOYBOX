// The end of a level in Lad's clothes: his scarf across the top with the big word, a cloth below it with what he brought home as pictures
// and numbers, and the choices as in the pause menu. Used by the editor's play (ui/Hud.js) and by a game's levels (ui/game/LevelClear.js).
//   const r = new Result(root, { title, name, stars: { got, max, fresh }, items, news: [text], buttons: [{ el, label }], hud, lost, sub })
//     root     the element that fills the screen; the drawings and the words (.hh-text) go into it, and the buttons are laid over their lines
//     items    [{ kind, text, note, tag, icon }]  kind: time, coin, star, score, race, chest, medal, or a maker's own with its icon; note: soft
//              words after it; tag: a red label ("New record!")
//     lost     no cloth, no choices: only the scarf and one line below it (sub)
//   r.show({ stars, items, news, menu, sel })    how much of it is there so far, and the chosen line. r.close()
import { Pane, grid } from './pane.js';
import { C, fill, flat, face, under, edges, rr, disc, poly, star, turned, clipped, bare } from './style.js';
import { drawText, textWidth, fitText } from './letters.js';
import { cloth, band, counterIcon } from './clothes.js';
import { mark } from './notices.js';

const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
const BIG = 2.1;
// ---- the scarf with a word on it, x its middle, y its top. sway moves the fringe, a pixel at a time
export const bannerSize = (text, size = BIG) => ({ w: Math.ceil(textWidth(text, { size, gap: 0.6 })) + 56, h: Math.round(14 * size) + 20 });
export function banner(g, text, x, y, { size = BIG, sway = 0, sad = false } = {}) {
  const { w, h } = bannerSize(text, size), l = Math.round(x - w / 2), r = l + w, dip = sad ? 11 : 5, m = h - 6;
  const shape = (c) => { c.moveTo(l, y); c.quadraticCurveTo(x, y + dip, r, y); c.lineTo(r, y + m); c.quadraticCurveTo(x, y + m + dip, l, y + m); c.closePath(); };
  const fringe = (e, s) => { for (let i = 0, n = Math.round(m / 7), p = m / n; i < n; i++) face(g, i % 2 ? C.gold : C.goldMid, rr(s < 0 ? e - 11 + (i % 2) * 2 : e - 2, y + i * p + (i % 2 ? sway : 0), 13 - (i % 2) * 2, p, 3)); };
  under(g, shape, 2, 5); fringe(l, -1); fringe(r, 1); face(g, C.red, shape, 'knit');
  clipped(g, shape, () => { fill(g, C.redDark, (c) => { c.moveTo(l, y + m - 6); c.quadraticCurveTo(x, y + m + dip - 6, r, y + m - 6); c.lineTo(r, y + m + 20); c.lineTo(l, y + m + 20); }); for (const e of [l + 8, r - 13]) fill(g, C.gold, (c) => c.rect(e, y - 2, 5, h + 20)); }); edges(g, shape);
  let at = l + 28; const mid = (at0, cw) => { const t = (at0 + cw / 2 - l) / w; return 2 * t * (1 - t) * dip; };
  for (const c of [...text]) { const cw = textWidth(c, { size }) + 1.6 * size, ty = y + 6 + Math.round(mid(at, cw)); drawText(g, c, at, ty + 2, { size, weight: 3.7, color: C.redDark }); drawText(g, c, at, ty, { size, weight: 3.7, color: C.cream }); at += cw; }
}
// ---- the pictures before the numbers (26 wide, x, y their middle)
const MEDAL = { Maker: [C.violet, C.violetDark], Gold: [C.gold, C.goldDark], Silver: ['#dfe6ee', '#94a3b4'], Bronze: ['#e39a5a', '#a35f28'] };
function picture(g, it, x, y) {
  if (it.kind === 'time' || it.kind === 'race') mark(g, x, y, 'clock', 11);
  else if (it.kind === 'medal') { const [a, b] = MEDAL[it.text] || MEDAL.Gold; fill(g, C.redDark, poly([x - 8, y - 13], [x - 1, y - 13], [x + 3, y - 2], [x - 4, y - 2])); fill(g, C.red, poly([x + 8, y - 13], [x + 1, y - 13], [x - 3, y - 2], [x + 4, y - 2])); fill(g, b, disc(x, y + 5, 9)); face(g, a, disc(x, y + 3.5, 9)); fill(g, C.cream, star(x, y + 4, 5.5)); }
  else if (it.kind === 'chest') { fill(g, '#8a4b2a', rr(x - 12, y - 8, 24, 19, 3)); fill(g, '#c0703c', rr(x - 12, y - 10, 24, 10, 5)); fill(g, '#c0703c', (c) => c.rect(x - 12, y + 2, 24, 6)); fill(g, C.gold, rr(x - 4, y - 3, 8, 8, 2)); fill(g, C.goldDark, disc(x, y + 1, 1.6)); }
  else if (it.kind === 'score') { fill(g, C.goldDark, star(x, y + 1.5, 12)); face(g, C.teal, star(x, y, 12)); }
  else if (it.icon) { const wide = textWidth(it.icon); fill(g, C.creamDark, disc(x, y + 1.5, 12)); face(g, '#ffffff', disc(x, y, 12)); drawText(g, it.icon, x, y - 7, { size: Math.min(1, 18 / Math.max(1, wide)), color: C.redDark, align: 'center' }); }
  else counterIcon(g, it.kind === 'star' ? 'star' : 'coin', x, y);
}
const NUM = 1.25, words = (it) => textWidth(it.text, { size: NUM }) + (it.note ? 7 + textWidth(it.note, { size: 0.9 }) : 0) + (it.tag ? 8 + textWidth(it.tag, { size: 0.9 }) + 12 : 0), itemW = (it) => 32 + words(it);
function item(g, it, x, y) {
  picture(g, it, x + 13, y + 13); let a = x + 32; drawText(g, it.text, a, y + 5, { size: NUM, weight: 3.3, color: C.ink }); a += textWidth(it.text, { size: NUM });
  if (it.note) { drawText(g, it.note, a + 7, y + 8, { size: 0.9, color: C.soft }); a += 7 + textWidth(it.note, { size: 0.9 }); }
  if (it.tag) { const w = textWidth(it.tag, { size: 0.9 }) + 12; turned(g, a + 8, y + 5, -0.03, () => { fill(g, C.redDark, rr(0, 0, w, 19, 3)); face(g, C.red, rr(0, 0, w, 17, 3)); drawText(g, it.tag, 6, 2, { size: 0.9, color: C.cream }); }); }
}
const wool = [C.red, C.gold, C.teal, C.cream, C.blue];
export class Result {
  constructor(root, o) {
    this.root = root; this.o = { items: [], news: [], buttons: [], ...o }; this.at = { stars: 0, items: 0, news: 0, menu: false, sel: 0 }; this.born = performance.now();
    this.rain = new Pane('result-rain', !!o.hud); this.pane = new Pane('result-pane', !!o.hud); this.dots = o.lost || calm() ? [] : Array.from({ length: 34 }, (_, i) => ({ x: ((i * 61.8) % 100) / 100, t: ((i * 37) % 34) / 10, v: 70 + (i % 5) * 14, r: 2.5 + (i % 3), c: wool[i % 5], s: i }));
    root.prepend(this.rain.el, this.pane.el); const tick = () => { if (this.gone) return; this.draw(); this.raf = requestAnimationFrame(tick); }; this.raf = requestAnimationFrame(tick);
  }
  show(at) { Object.assign(this.at, at); this.draw(); }
  close() { this.gone = true; cancelAnimationFrame(this.raf); }
  plan(G) { // everything in units, laid out once per screen
    if (this.p?.key === G.key) return this.p; const o = this.o, room = G.W - 24, stars = o.stars?.max > 0 && o.stars.max <= 8 ? o.stars : null, size = Math.min(BIG, ((room - 60) / textWidth(o.title, { size: 1, gap: 0.6 }))), top = bannerSize(o.title, size);
    if (o.lost) return (this.p = { key: G.key, size, top, x: G.W / 2, y: Math.round(G.H * 0.2) });
    const items = o.items.slice(); if (o.stars?.max > 8) items.unshift({ kind: 'star', text: `${o.stars.got}/${o.stars.max}` });
    const news = o.news.map((t) => fitText(t, Math.min(330, room - 40))), names = o.buttons.map((b) => b.label), choice = Math.max(180, ...names.map((t) => textWidth(t, { size: 1.2 }) + 60)), name = fitText(o.name || '', Math.min(300, room - 40));
    const lay = (most) => { const rows = []; for (const it of items) { const w = itemW(it), r = rows.at(-1); if (r && r.w + 20 + w <= most) { r.list.push(it); r.w += 20 + w; } else rows.push({ list: [it], w }); } return rows; };
    const build = (side) => { // side: the choices beside the results, for a screen with little height
      const inner = Math.max(top.w - 18, 236), rows = lay(side ? inner : Math.max(inner, 270)), body = Math.max(side ? 0 : choice, name ? textWidth(name) : 0, stars ? stars.max * 32 : 0, ...rows.map((r) => r.w), ...news.map((t) => textWidth(t) + 34)), w = Math.ceil(Math.max(side ? 0 : inner, body + 30 + (side ? choice + 14 : 0)));
      const results = (name ? 20 : 0) + (stars ? 38 : 0) + rows.length * 30 + news.length * 25, list = names.length * 29, h = Math.max(side ? Math.max(results, list) : results + 6 + list, 40) + 28; return { rows, body, w, h, results, side, total: top.h + h };
    };
    let p = build(false); if (p.total > G.H - 6 && names.length) { const q = build(true); if (q.w <= room) p = q; }
    // beside Lad, who stands in the middle, when the screen has the room
    const k = Math.min(1, (G.H - 4) / p.total, room / p.w), H = G.H / k, W = G.W / k; Object.assign(p, { key: G.key, k, size, top, stars, items, news, names, name, choice, x: Math.round(!p.side && W >= 600 ? W - Math.max(p.w, top.w) / 2 - 18 : W / 2), y: Math.round(Math.max(2, (H - p.total) / 2)) });
    p.cy = p.y + top.h - 12; p.left = Math.round(p.x - p.w / 2); p.mid = p.side ? p.left + Math.round((p.w - p.choice - 14) / 2) + 4 : p.x; p.from = p.cy + 22;
    p.line = (i) => p.side ? { x: p.left + p.w - p.choice - 12, y: p.from + i * 29, w: p.choice } : { x: Math.round(p.x - p.choice / 2), y: p.from + p.results + 6 + i * 29, w: p.choice }; const u = G.u * k; // the buttons over their lines
    o.buttons.forEach((b, i) => { const a = p.line(i); Object.assign(b.el.style, { left: G.ox + (a.x - 8) * u + 'px', top: G.oy + a.y * u + 'px', width: (a.w + 20) * u + 'px', height: 28 * u + 'px' }); }); return (this.p = p);
  }
  draw() {
    const G = grid(!!this.o.hud), P = this.plan(G), age = performance.now() - this.born, a = this.at, sway = Math.round(Math.sin(age / 260)), drop = age < 40 ? -34 : age < 80 ? -14 : age < 120 ? 5 : age < 160 ? 2 : 0; for (const p of [this.rain, this.pane]) Object.assign(p.el.style, { left: G.ox + 'px', top: G.oy + 'px' });
    if (this.dots.length && age < 9000) { const f = Math.floor(age / 50); this.rain.draw(G.W, G.H, f, (g) => { for (const d of this.dots) { const t = f / 20 - d.t; if (t < 0) continue; const y = Math.round(t * d.v) - 8; if (y > G.H + 8) continue; const x = Math.round(d.x * G.W + Math.sin(t * 2 + d.s) * 7); flat(g, C.shade, disc(x + 1, y + 1.5, d.r)); flat(g, d.c, disc(x, y, d.r)); } }); }
    if (this.o.lost) return this.pane.draw(G.W, G.H, [sway, drop].join(), (g) => {
      const { x, y, top, size } = P;
      banner(g, this.o.title, x, y + drop, { size, sway, sad: true }); if (this.o.sub) bare(g, fitText(this.o.sub, G.W - 30, { size: 1.2 }), x, y + top.h + 14, { size: 1.2, align: 'center' });
    });
    const pops = P.stars ? a.stars : 0, drift = calm() ? 0 : Math.floor(age / 260); this.pane.draw(G.W, G.H, [drift, sway, drop, pops, a.items, a.news, a.menu, a.sel, this.hop(age)].join(), (g) => {
      g.save(); g.scale(P.k, P.k); const { x, mid, stars } = P; cloth(g, P.left, P.cy, P.w, P.h - 4, 16, 'clear', drift); let y = P.from;
      if (P.name) { drawText(g, P.name, mid, y - 1, { color: C.soft, align: 'center' }); y += 20; }
      if (stars) { for (let i = 0; i < stars.max; i++) { const sx = mid + (i - (stars.max - 1) / 2) * 32, on = i < stars.got - (stars.fresh || 0) + pops; g.lineJoin = 'round'; g.lineWidth = 4; for (const [c, o] of on ? [[C.goldDark, 2], [C.gold, 0]] : [['#e9d2a6', 0]]) { g.beginPath(); star(sx, y + 16 + o, 13)(g); g.strokeStyle = g.fillStyle = c; g.stroke(); g.fill(); } if (on) fill(g, '#fff3b0', star(sx, y + 16, 7)); } y += 38; }
      let n = 0; for (const r of P.rows) { let ix = Math.round(mid - r.w / 2); for (const it of r.list) { if (n < a.items) item(g, it, ix, y - (n === a.items - 1 ? this.hop(age) : 0)); ix += itemW(it) + 20; n++; } y += 30; }
      P.news.forEach((t, i) => { if (i < a.news) { const w = textWidth(t) + 34, l = Math.round(mid - w / 2); fill(g, C.tealDark, rr(l, y, w, 22, 11)); face(g, C.teal, rr(l, y, w, 20, 10), 'knit'); fill(g, C.gold, star(l + 13, y + 10, 7)); drawText(g, t, l + 24, y + 3, { color: C.cream }); } y += 25; });
      if (a.menu) P.names.forEach((t, i) => { const l = P.line(i), on = i === a.sel; if (on) band(g, l.x - 6, l.y, l.w + 6, 28); drawText(g, t, l.x + l.w / 2, l.y + 3, { size: 1.2, color: on ? C.cream : C.ink, align: 'center' }); });
      g.restore(); g.save(); g.scale(P.k, P.k); banner(g, this.o.title, x, P.y + drop, { size: P.size, sway }); g.restore();
    });
  }
  hop(age) { if (this.was !== this.at.items) { this.was = this.at.items; this.hopAt = age; } const t = age - this.hopAt; return t < 60 ? 4 : t < 120 ? 2 : 0; }
}
