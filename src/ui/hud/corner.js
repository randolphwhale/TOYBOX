// The top-left corner of the play screen: the hearts on Lad's scarf and what he has collected (drawing: ui/handheld/clothes.js).
// Hud owns the numbers; this only draws them, on the picture's own pixels. Each part is its own element, so "Systems & displays" can hide one.
//   const c = new Corner(); c.el; c.counter(kind, tip) -> { el, v, ... }; c.rule() -> { el, ... }; c.update(hud, dt); c.reset()
import { h } from '../../editor/dom.js';
import { Pane, grid } from '../handheld/pane.js';
import { C } from '../handheld/style.js';
import { pic } from '../handheld/icons.js';
import { scarf, scarfSize, scarfNumber, scarfNumberSize, scarfBar, scarfBarSize, counter, counterSize, counterIcon } from '../handheld/clothes.js';
import { calm } from '../handheld/finish.js';
import { drawText, textWidth } from '../handheld/letters.js';

export class Corner {
  constructor() {
    this.hearts = h('div', { class: 'hud-hearts', role: 'img' }); this.pane = new Pane('', true); this.hearts.append(this.pane.el);
    this.counters = h('div', { class: 'hud-counters' }); this.el = h('div', { class: 'hud-top' }, this.hearts, this.counters); this.list = []; this.reset();
  }
  reset() { this.pop = []; this.shake = this.sway = this.t = 0; this.max = this.cur = this.show = this.was = undefined; for (const c of this.list) { c.spinT = c.hopT = 0; if (c.falls?.length) { c.falls = []; this._falling(c, 0); } } }
  counter(kind, tip, hidden = false) {
    const v = h('b', { class: 'hx-num' }, '0'), pane = new Pane('', true), el = h('div', { class: 'hud-count ' + kind + (hidden ? ' tb-hidden' : ''), 'data-tip': tip || null }, h('span', { class: 'hh-text' }, v), pane.el);
    const c = { kind, el, v, pane, shown: 0, target: 0, gain: 0, gainT: 0, spinT: 0, hopT: 0 }; this.list.push(c); return c;
  }
  rule() { const i = h('i'), b = h('b', { class: 'hx-num' }), pane = new Pane('', true); return { kind: 'rule', el: h('div', { class: 'hud-count rule' }, h('span', { class: 'hh-text' }, i, ' ', b), pane.el), i, b, pane, spinT: 0, hopT: 0 }; }
  setHearts(max, cur) {
    if (this.show) this.show = this.cur = undefined; const was = this.cur; if (this.max === max && was === cur) return; this.max = max; this.cur = cur; this.hearts.setAttribute('aria-label', cur + ' of ' + max + ' hearts'); if (was === undefined) return;
    for (let i = 0; i < max; i++) if ((i < cur && i >= was) || (i >= cur && i < was)) this.pop[i] = 0;
    if (cur < was) this.shake = 0.35; this.sway = 0.5;
  }
  // health in points: show is 'number' or 'bar', low = one more ordinary hit is the last
  setPoints(show, max, cur, low) {
    const was = this.cur; if (this.show === show && this.max === max && was === cur) return; const first = this.show !== show; this.show = show; this.max = max; this.cur = cur; this.low = low; this.hearts.setAttribute('aria-label', cur + ' of ' + max + ' health');
    if (first) { this.was = cur / max; return; } if (cur < was) { this.shake = 0.35; this.wait = 0.35; } this.sway = 0.5;
  }
  _points(a, dt) {
    const n = this.max, cur = this.cur, part = cur / n, st = (x) => Math.round(x * 112) / 112; a.beat = this.low && cur > 0 && this.t % 0.9 < 0.16 ? 3 : 0;
    if (this.was > part) { if ((this.wait -= dt) <= 0) this.was = Math.max(part, this.was - dt * 0.9); } else this.was = part;
    if (this.show === 'number') { const s = scarfNumberSize(n); this.pane.draw(s.w, s.h, `#${n}/${cur}/${a.shake}/${a.sway}/${a.beat}`, (g) => scarfNumber(g, n, cur, a)); return; }
    const s = scarfBarSize(), full = st(part), was = st(this.was); this.pane.draw(s.w, s.h, `=${full}/${was}/${a.shake}/${a.sway}/${a.beat}`, (g) => scarfBar(g, full, was, a));
  }
  update(rules, dt) {
    const G = grid(true); this.t += dt; if (this._k !== G.key) { this._k = G.key; Object.assign(this.el.style, { left: G.ox + 'px', top: G.oy + 'px' }); Object.assign(this.counters.style, { columnGap: `${Math.round(6 * G.K) * G.px}px`, padding: `0 0 0 ${Math.round(5 * G.K) * G.px}px` }); }
    const n = this.max || 1, cur = this.cur, st = (v, k = 6) => Math.round(v * k) / k; this.shake = Math.max(0, this.shake - dt); this.sway = Math.max(0, this.sway - dt);
    const pop = this.show ? [] : Array.from({ length: n }, (_, i) => { if (this.pop[i] === undefined) return 1; const p = this.pop[i] = this.pop[i] + dt / 0.4; if (p >= 1) { this.pop[i] = undefined; return 1; } return i < this.cur ? st(Math.sin(p * Math.PI * 0.66) * 1.16, 8) : st(p, 8); });
    const a = { pop, shake: this.shake ? [2, -2, 1, -1][Math.floor(this.shake * 20) % 4] : 0, sway: this.sway ? Math.round(Math.sin(this.sway * 22)) : 0, beat: this.cur === 1 && n > 1 && this.t % 0.9 < 0.16 ? 3 : 0 }, s = scarfSize(n);
    if (this.show) this._points(a, dt); else this.pane.draw(s.w, s.h, `${n}/${cur}/${pop}/${a.shake}/${a.sway}/${a.beat}`, (g) => scarf(g, n, cur, a)); // cur, not this.cur: the pane may draw this again later, when a new play has cleared it
    for (const c of this.list) if (!c.el.classList.contains('tb-hidden')) this._draw(c, dt); for (const c of rules || []) this._draw(c, dt);
  }
  // n of what c counts fall out of it (coins that a death costs)
  drop(c, n = 1) {
    if (calm() || !c.pane) return; if (!c.fall) { c.fall = new Pane('hud-fall', true); c.fall.el.style.cssText = 'position:absolute;left:0;top:0;z-index:2'; c.el.append(c.fall.el); }
    for (let i = 0; i < n && (c.falls ||= []).length < 14; i++) { const k = (c.fallN = (c.fallN || 0) + 1); c.falls.push({ t: -i * 0.05, x: 15, vx: 14 + ((k * 23) % 34), vy: -50 - ((k * 31) % 40) }); }
  }
  _falling(c, dt) {
    for (const f of c.falls) f.t += dt; c.falls = c.falls.filter((f) => f.t < 0.75); const t = this._ft = (this._ft || 0) + 1;
    c.fall.draw(64, 130, c.falls.length ? t : '', (g) => { for (const f of c.falls) if (f.t > 0) { g.globalAlpha = Math.min(1, (0.75 - f.t) * 6); g.save(); g.translate(f.x + f.vx * f.t, 14 + f.vy * f.t + 230 * f.t * f.t); g.scale(0.62, 0.62); counterIcon(g, c.kind, 0, 0, Math.abs(Math.cos(f.t * 11 + f.vx))); g.restore(); } g.globalAlpha = 1; });
  }
  _draw(c, dt) {
    if (c.falls?.length) this._falling(c, dt);
    c.spinT = Math.max(0, c.spinT - dt); c.hopT = Math.max(0, c.hopT - dt);
    const o = { kind: c.kind, text: c.v ? String(c.shown) : c.txt || '', label: c.label || '', full: !!c.full, gain: c.gainT > 0 && (c.gain > 1 || c.gain < 0 || (c.gain && (c.kind === 'lives' || c.unit))) ? (c.gain < 0 ? '\u2212' : '+') + Math.abs(c.gain) + (c.unit || '') : '', part: c.kind === 'level' ? Math.round((c.part || 0) * 60) / 60 : undefined, spin: Math.round((c.spinT / 0.3) * 8) / 8, hop: c.hopT > 0 ? (c.hopT > 0.06 ? 2 : 1) : 0 };
    if (c.kind === 'rule') { const ic = c.icv || '#', p = /^[a-z]+$/i.test(ic) ? pic(ic, () => { c.pane.redraw(); }) : null; o.icon = (g, x, y) => (p ? g.drawImage(p, x - 8.5, y - 8.5, 17, 17) : /^[a-z]{2,}$/i.test(ic) ? null : drawText(g, ic, x - textWidth(ic) / 2, y - 7, { color: C.tealDark })); }
    const s = counterSize(o); c.pane.draw(s.w, s.h, JSON.stringify(o) + (c.icv || ''), (g, G) => { c.el.style.width = Math.ceil(s.room * G.K) * G.px + 'px'; c.el.style.zIndex = o.gain ? 1 : ''; counter(g, o); });
  }
}
