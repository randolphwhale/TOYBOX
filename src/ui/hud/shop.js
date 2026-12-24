// W3-22 (stream W3-npc). A vendor's goods in cut paper (ui/handheld/goods.js): up to four things as pictures with their price in Sparks, the
// chosen one named below. Reads ctx._npcHub.shop (systems/shop.js); clicks set shop.click (slot index, -1 = close) for the hub to act on.
// The purse is the Sparks counter of the play screen; the sheet shows it only when that counter is not there.
import { h } from '../../editor/dom.js';
import { menuGlyph } from './menunav.js';
import { Sign, say } from '../handheld/sign.js';
import { grid } from '../handheld/pane.js';
import { C, fill, face, tone, disc, heart } from '../handheld/style.js';
import { drawText, textWidth } from '../handheld/letters.js';
import { counterIcon } from '../handheld/clothes.js';
import { goods, goodsSize, spot } from '../handheld/goods.js';
import { strip, stripSize } from '../handheld/notices.js';
import { gearPicture, partPicture, cutout } from '../handheld/gearPicture.js';
import { getWeapon } from '../../systems/api.js';

const hex = (c) => '#' + ((+c >>> 0) & 0xffffff).toString(16).padStart(6, '0');

const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };

export class ShopHud {
  constructor(root) {
    this.sheet = new Sign('hn-goods'); this.keys = new Sign('hn-shop-keys');
    this.slots = h('div', { class: 'hn-slots' }); this.closeB = h('button', { class: 'hn-shop-x', 'aria-label': 'Leave the shop' });
    this.el = h('div', { class: 'hn-shop tb-hidden' }, this.sheet.el, this.keys.el, this.slots, this.closeB);
    this.el.addEventListener('click', (e) => { const S = this.ctx?._npcHub?.shop; if (!S) return; if (e.target.closest?.('.hn-shop-x')) { S.click = -1; return; } const b = e.target.closest?.('[data-i]'); if (b) S.click = +b.dataset.i; });
    // V1-12: hover focuses a slot when the pointer is free (after a few px of real travel)
    let hx = null, hy = null;
    this.el.addEventListener('mousemove', (e) => {
      if (hx !== null && Math.abs(e.clientX - hx) + Math.abs(e.clientY - hy) <= 4) return; hx = e.clientX; hy = e.clientY;
      const S = this.ctx?._npcHub?.shop; const b = e.target.closest?.('[data-i]'); if (S && b) S.hover = +b.dataset.i;
    });
    root.append(this.el); this.root = root; this.pics = new Map(); this.S = null;
  }
  attach(ctx) { this.ctx = ctx; this.S = null; this.el.classList.add('tb-hidden'); }
  detach() { this.ctx = null; this.el.classList.add('tb-hidden'); }
  // the picture of a thing for sale: its own model when it has one. undefined: not there yet, null: none (a mark instead)
  picture(it) {
    const id = it.give; if (this.pics.has(id)) return this.pics.get(id); this.pics.set(id, undefined);
    const done = (p) => { this.pics.set(id, p || null); }, def = this.ctx.registry?.getDef?.(id);
    if (it.kind === 'gear') gearPicture(getWeapon(id.slice(5)), (p) => (p || !def ? done(p) : partPicture(def, done))); else if (it.kind === 'part' && def) partPicture(def, done); else done(null); return undefined;
  }
  paint(g, it, x, y, size) {
    const p = this.picture(it), k = size / 30; if (p) { cutout(g, p, x, y, size); return; }
    g.save(); g.translate(x, y); g.scale(k, k);
    if (it.kind === 'heart') { fill(g, C.cream, heart(0, 0, 30)); fill(g, C.redDark, heart(0, 1.2, 24)); face(g, C.red, heart(0, 0, 24)); g.strokeStyle = '#ffd0cc'; g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); g.arc(-4.4, -4, 4.4, 3.4, 4.7); g.stroke(); } else if (it.kind === 'key') counterIcon(g, 'key', 0, 0);
    else if (p === null || !/^(gear|part)$/.test(it.kind)) { const mark = it.glyph || '\u2605'; fill(g, C.cream, disc(0, 0, 14.5)); face(g, hex(it.color), disc(0, 0, 12.4)); g.strokeStyle = tone(hex(it.color), 0.65); g.lineWidth = 1.6; g.lineCap = 'round'; g.beginPath(); g.arc(0, 0, 10, 3.5, 4.5); g.stroke(); drawText(g, mark, 0, -8, { size: Math.min(1.15, 19 / Math.max(1, textWidth(mark))), align: 'center', color: C.white, weight: 3.4 }); }
    g.restore();
  }
  update() {
    const ctx = this.ctx; if (!ctx) return; const hub = ctx._npcHub, S = hub && hub.panel?.kind === 'shop' ? hub.shop : null;
    if (!S) { if (this.S) { this.el.classList.add('tb-hidden'); this.S = null; } return; }
    if (this.S !== S) { this.S = S; this.lay = ''; this.el.classList.remove('tb-hidden'); this.purse = !this.root.querySelector('.hud-count.spark')?.getClientRects().length; }
    const still = calm(), G = grid(true), sp = ctx.game?.sparks ?? 0, now = S.flash ? ctx.time - S.flash.t : 9, it = S.items[S.sel], hot = S.msgT > 0 ? S.msg : '';
    const items = S.items.map((x, i) => ({ price: String(x.price), left: Number.isFinite(x.qty) && x.sold < x.qty ? '\u00d7' + (x.qty - x.sold) : '', out: x.sold >= x.qty, poor: sp < x.price, hop: S.flash?.ok && S.flash.i === i ? (now < 0.07 ? 6 : now < 0.14 ? 9 : now < 0.24 ? 4 : 0) : 0, shake: S.flash && !S.flash.ok && S.flash.i === i && now < 0.3 ? (Math.floor(now * 16) % 2 ? 2 : -2) : 0 }));
    const o = { title: S.title, items, sel: S.sel, name: it?.label || '', about: it?.blurb || '', hot, purse: this.purse ? String(sp) : '', color: S.color ? hex(S.color) : C.red, bob: still ? 0 : [0, 1, 2, 1][Math.floor(ctx.time * 3) % 4], drift: still ? 0 : Math.floor(ctx.time * 4) }, size = goodsSize(o);
    this.sheet.draw(size.w, size.h, JSON.stringify(o) + S.items.map((x) => x.give + (this.pics.get(x.give) ? 1 : 0)), (g) => goods(g, o, (q, i, x, y, z) => this.paint(q, S.items[i], x, y, z)), `${S.title}. ${S.items.map((x, i) => `${x.label} ${items[i].out ? 'sold out' : x.price}`).join(', ')}. ${hot || o.about}`);
    const strips = [[menuGlyph('confirm'), 'Buy'], [menuGlyph('back'), 'Leave']].map(([label, word]) => say([{ t: label, fx: 'key', key: { label } }, { t: ' ' + word }], 1e4, { color: C.ink })), ks = stripSize(strips);
    this.keys.draw(ks.w, ks.h, strips.map((s) => s.w).join() + menuGlyph('confirm') + menuGlyph('back'), (g) => strip(g, strips, ks), '');
    const x = Math.round((G.W - size.w) / 2), y = Math.round(G.H - size.h - ks.h + 2), lay = [G.key, x, y, size.w, ks.w, S.items.length].join(); if (lay === this.lay) return; this.lay = lay;
    const put = (el, a, b, w, hh) => Object.assign(el.style, { left: G.ox + a * G.u + 'px', top: G.oy + b * G.u + 'px', ...(w ? { width: w * G.u + 'px', height: hh * G.u + 'px' } : {}) });
    put(this.sheet.el, x, y); const kx = x + size.w - ks.w - 8, ky = y + size.h - 8, cut = 10 + strips[0].w + 6; put(this.keys.el, kx, ky); put(this.closeB, kx + cut, ky, ks.w - cut, ks.h);
    this.slots.replaceChildren(...S.items.map((q, i) => { const a = spot(o, i), b = h('button', { class: 'hn-slot', 'data-i': i, 'aria-label': q.label }); put(b, x + a.x, y + a.y, a.w, a.h); return b; }));
  }
}
