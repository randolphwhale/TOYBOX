// The top-left corner of the play screen: the hearts on Lad's scarf and the counters on strips of his hat (drawing: ui/handheld/clothes.js).
// Hud owns the numbers; this only draws them, on the picture's own pixels. Each part is its own element, so "Systems & displays" can hide one.
//   const c = new Corner(); c.el; c.counter(kind, tip) -> { el, v, ... }; c.rule() -> { el, ... }; c.update(hud, dt); c.reset()
import { h } from '../../editor/dom.js';
import { icon } from '../../editor/icons.js';
import { Pane, grid } from '../handheld/pane.js';
import { C } from '../handheld/style.js';
import { scarf, scarfSize, counter, counterSize } from '../handheld/clothes.js';
import { drawText, textWidth } from '../handheld/letters.js';

const pics = new Map(); // a named icon of the editor as a small picture for a maker's own counter
function named(ic, done) {
  let p = pics.get(ic); if (p) return p.ok ? p.img : null;
  p = { img: new Image(), ok: false }; pics.set(ic, p); p.img.onload = () => { p.ok = true; done(); };
  p.img.src = 'data:image/svg+xml,' + encodeURIComponent(icon(ic, 68).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ').replace(/currentColor/g, C.tealDark).replace('stroke-width="2"', 'stroke-width="2.6"')); return null;
}
export class Corner {
  constructor() {
    this.hearts = h('div', { class: 'hud-hearts', role: 'img' }); this.pane = new Pane('', true); this.hearts.append(this.pane.el);
    this.counters = h('div', { class: 'hud-counters' }); this.el = h('div', { class: 'hud-top' }, this.hearts, this.counters); this.list = []; this.reset();
  }
  reset() { this.pop = []; this.shake = this.sway = this.t = 0; this.max = this.cur = undefined; for (const c of this.list) c.spinT = c.hopT = 0; }
  counter(kind, tip, hidden = false) {
    const v = h('b', { class: 'hx-num' }, '0'), pane = new Pane('', true), el = h('div', { class: 'hud-count ' + kind + (hidden ? ' tb-hidden' : ''), 'data-tip': tip || null }, h('span', { class: 'hh-text' }, v), pane.el);
    const c = { kind, el, v, pane, shown: 0, target: 0, gain: 0, gainT: 0, spinT: 0, hopT: 0 }; this.list.push(c); return c;
  }
  rule() { const i = h('i'), b = h('b', { class: 'hx-num' }), pane = new Pane('', true); return { kind: 'rule', el: h('div', { class: 'hud-count rule' }, h('span', { class: 'hh-text' }, i, ' ', b), pane.el), i, b, pane, spinT: 0, hopT: 0 }; }
  setHearts(max, cur) {
    const was = this.cur; if (this.max === max && was === cur) return; this.max = max; this.cur = cur; this.hearts.setAttribute('aria-label', cur + ' of ' + max + ' hearts'); if (was === undefined) return;
    for (let i = 0; i < max; i++) if ((i < cur && i >= was) || (i >= cur && i < was)) this.pop[i] = 0;
    if (cur < was) this.shake = 0.35; this.sway = 0.5;
  }
  update(rules, dt) {
    const G = grid(true), u = G.u; this.t += dt; if (this._k !== G.key) { this._k = G.key; Object.assign(this.el.style, { left: G.ox + 'px', top: G.oy + 'px' }); Object.assign(this.counters.style, { gap: `${Math.round(3 * G.K) * G.px}px`, padding: `${Math.round(2 * G.K) * G.px}px 0 0 ${Math.round(8 * G.K) * G.px}px`, maxWidth: Math.max(180, G.W * 0.44) * u + 'px' }); }
    const n = this.max || 1, st = (v, k = 6) => Math.round(v * k) / k; this.shake = Math.max(0, this.shake - dt); this.sway = Math.max(0, this.sway - dt);
    const pop = Array.from({ length: n }, (_, i) => { if (this.pop[i] === undefined) return 1; const p = this.pop[i] = this.pop[i] + dt / 0.4; if (p >= 1) { this.pop[i] = undefined; return 1; } return i < this.cur ? st(Math.sin(p * Math.PI * 0.66) * 1.16, 8) : st(p, 8); });
    const a = { pop, shake: this.shake ? [2, -2, 1, -1][Math.floor(this.shake * 20) % 4] : 0, sway: this.sway ? Math.round(Math.sin(this.sway * 22)) : 0, beat: this.cur === 1 && n > 1 && this.t % 0.9 < 0.16 ? 3 : 0 }, s = scarfSize(n);
    this.pane.draw(s.w, s.h, `${n}/${this.cur}/${pop}/${a.shake}/${a.sway}/${a.beat}`, (g) => scarf(g, n, this.cur, a));
    for (const c of this.list) if (!c.el.classList.contains('tb-hidden')) this._draw(c, dt); for (const c of rules || []) this._draw(c, dt);
  }
  _draw(c, dt) {
    c.spinT = Math.max(0, c.spinT - dt); c.hopT = Math.max(0, c.hopT - dt);
    const o = { kind: c.kind, text: c.v ? String(c.shown) : c.txt || '', label: c.label || '', full: !!c.full, gain: c.gainT > 0 && c.gain > 1 ? '+' + c.gain : '', spin: Math.round((c.spinT / 0.3) * 8) / 8, hop: c.hopT > 0 ? (c.hopT > 0.06 ? 2 : 1) : 0 };
    if (c.kind === 'rule') { const ic = c.icv || '#', p = /^[a-z]+$/i.test(ic) ? named(ic, () => { c.pane.redraw(); }) : null; o.icon = (g, x, y) => (p ? g.drawImage(p, x - 8.5, y - 8.5, 17, 17) : /^[a-z]{2,}$/i.test(ic) ? null : drawText(g, ic, x - textWidth(ic) / 2, y - 7, { color: C.tealDark })); }
    const s = counterSize(o); c.pane.draw(s.w, s.h, JSON.stringify(o) + (c.icv || ''), (g, G) => { c.el.style.width = Math.ceil(s.room * G.K) * G.px + 'px'; c.el.style.zIndex = o.gain ? 1 : ''; counter(g, o); });
  }
}
