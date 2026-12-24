// The small wardrobe button in play: a shirt and the key that opens the menu, there while Pip may change (ctx.wardrobe). The menu itself
// (./wardrobe.js) is loaded when it is opened.
import { h } from '../../editor/dom.js';
import { getBindings } from '../../input/Bindings.js';
import { actionKbd } from './menunav.js';
import { anyOpen } from '../../input/uiStack.js';
import { slotIcon } from '../../editor/wardrobe/slotIcons.js';

const codes = () => { try { return getBindings()?.codesFor?.('wardrobe', 'foot') || []; } catch (e) { return []; } };
export class WardrobeChip {
  constructor(root) {
    this.key = h('span', { class: 'k' }); this.el = h('button', { class: 'hx-wardrobe hx-panel empty', title: 'Change clothes', onclick: () => this.open(), html: slotIcon('top', 24) }); this.el.append(this.key); root.append(this.el);
    this.onKey = (e) => {
      if (e.repeat || !this.ctx?.wardrobe || anyOpen() || /^(INPUT|TEXTAREA)$/.test(e.target?.tagName || '') || !codes().includes(e.code) || this.ctx.player?.mounted) return;
      if (this.open()) e.preventDefault();
    };
  }
  attach(ctx) { this.ctx = ctx; this.sig = ''; globalThis.addEventListener?.('keydown', this.onKey); }
  detach() { this.ctx = null; this.el.classList.add('empty'); globalThis.removeEventListener?.('keydown', this.onKey); }
  open() {
    const W = this.ctx?.wardrobe; if (!W || this.ctx.paused) return false; if (W.mayChange()) return !!W.open();
    if (W.when === 'rooms' && W.something()) { this.ctx.game?.toast?.('He can change in a changing room'); return true; } return false;
  }
  update() {
    const W = this.ctx?.wardrobe; if (!W) return; const on = W.mayChange() && !this.ctx.paused, sig = on + codes().join();
    if (sig === this.sig) return; this.sig = sig; this.el.classList.toggle('empty', !on); this.key.innerHTML = codes().length ? actionKbd('wardrobe') : '';
  }
}
