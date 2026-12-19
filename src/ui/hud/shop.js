// W3-22 (stream W3-npc). Vendor buy card: 4 slots (glyph, name, blurb, price in Sparks, sold-out), wallet, message line.
// Reads ctx._npcHub.shop (systems/shop.js); clicks set shop.click (slot index, -1 = close) for the hub to act on.
import { h } from '../../editor/dom.js';
import { hintHTML, menuGlyph } from './menunav.js';

const hex = (c) => '#' + ((+c >>> 0) & 0xffffff).toString(16).padStart(6, '0');
export const SPARK_SVG = '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M12 2l2.6 6.9L22 12l-7.4 3.1L12 22l-2.6-6.9L2 12l7.4-3.1z" fill="currentColor"/></svg>';

export class ShopHud {
  constructor(root) {
    this.el = h('div', { class: 'hn-shop tb-hidden' });
    this.title = h('div', { class: 'hn-shop-title' }); this.wallet = h('div', { class: 'hn-wallet' });
    this.closeB = h('button', { class: 'hn-shop-x', 'aria-label': 'Leave the shop', 'data-tip': 'Leave the shop', 'data-key': menuGlyph('back'), html: '✕' });
    this.slots = h('div', { class: 'hn-slots' }); this.msg = h('div', { class: 'hn-shop-msg' });
    this.hint = h('div', { class: 'hn-hint', html: hintHTML([[['left', 'right'], 'choose'], ['confirm', 'buy'], ['#1-4', 'quick buy'], ['back', 'leave']]) });
    this.el.append(h('div', { class: 'hn-shop-head' }, this.title, this.wallet, this.closeB), this.slots, this.msg, this.hint);
    this.el.addEventListener('click', (e) => { const S = this.ctx?._npcHub?.shop; if (!S) return; if (e.target.closest?.('.hn-shop-x')) { S.click = -1; return; } const b = e.target.closest?.('[data-i]'); if (b) S.click = +b.dataset.i; });
    // V1-12: hover focuses a slot when the pointer is free (after a few px of real travel)
    let hx = null, hy = null;
    this.el.addEventListener('mousemove', (e) => {
      if (hx !== null && Math.abs(e.clientX - hx) + Math.abs(e.clientY - hy) <= 4) return; hx = e.clientX; hy = e.clientY;
      const S = this.ctx?._npcHub?.shop; const b = e.target.closest?.('[data-i]'); if (S && b) S.hover = +b.dataset.i;
    });
    root.append(this.el); this.L = {};
  }
  attach(ctx) { this.ctx = ctx; this.L = {}; this.el.classList.add('tb-hidden'); }
  detach() { this.ctx = null; this.el.classList.add('tb-hidden'); }
  update() {
    const ctx = this.ctx; if (!ctx) return; const hub = ctx._npcHub, L = this.L;
    const S = hub && hub.panel?.kind === 'shop' ? hub.shop : null;
    if (!S) { if (L.open) { this.el.classList.add('tb-hidden'); L.open = false; L.S = null; } return; }
    if (L.S !== S) {
      L.S = S; L.open = true; L.sig = ''; L.msg = null; L.sp = null;
      this.el.classList.remove('tb-hidden'); this.el.classList.remove('pop'); void this.el.offsetWidth; this.el.classList.add('pop');
      this.el.style.setProperty('--sc', hex(S.color)); this.title.textContent = S.title;
    }
    const sp = ctx.game?.sparks ?? 0;
    if (L.sp !== sp) { if (L.sp != null) { this.wallet.classList.remove('bump'); void this.wallet.offsetWidth; this.wallet.classList.add('bump'); } L.sp = sp; this.wallet.innerHTML = `<i>${SPARK_SVG}</i><b>${sp}</b>`; }
    const fl = S.flash && ctx.time - S.flash.t < 0.5 ? S.flash : null;
    const sig = S.sel + '|' + sp + '|' + S.items.map((it) => it.sold).join(',') + '|' + (fl ? fl.i + (fl.ok ? 'y' : 'n') + fl.t : '');
    if (L.sig !== sig) {
      L.sig = sig;
      this.slots.replaceChildren(...S.items.map((it, i) => {
        const out = it.sold >= it.qty, poor = sp < it.price;
        const left = Number.isFinite(it.qty) ? `<em>${Math.max(0, it.qty - it.sold)} left</em>` : '';
        return h('button', { class: 'hn-slot' + (i === S.sel ? ' sel' : '') + (out ? ' out' : '') + (poor && !out ? ' poor' : '') + (fl && fl.i === i ? (fl.ok ? ' ok' : ' no') : ''), 'data-i': i, style: { '--ic': hex(it.color) } },
          h('kbd', {}, String(i + 1)), h('div', { class: 'ic' }, it.glyph || '★'), h('div', { class: 'nm' }, it.label), h('div', { class: 'bl', html: (it.blurb || '') + left }),
          h('div', { class: 'pr', html: out ? 'SOLD OUT' : `<i>${SPARK_SVG}</i>${it.price}` }));
      }));
    }
    const m = S.msgT > 0 ? S.msg : (S.items[S.sel] ? `${S.items[S.sel].label} — ${S.items[S.sel].blurb || ''}` : '');
    if (L.msg !== m) { L.msg = m; this.msg.textContent = m; this.msg.classList.toggle('hot', S.msgT > 0); }
  }
}
