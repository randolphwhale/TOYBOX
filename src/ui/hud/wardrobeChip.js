// The small wardrobe button in play: a shirt and the key that opens the menu, there while Lad may change (ctx.wardrobe). The menu itself
// (./wardrobe.js) is loaded when it is opened.
import { getBindings } from '../../input/Bindings.js';
import { glyphInfo } from '../../input/glyphs.js';
import { Sign } from '../handheld/sign.js';
import { chip, chipSize } from '../handheld/gear.js';
import { pic } from '../handheld/icons.js';
import { C } from '../handheld/style.js';
import { anyOpen } from '../../input/uiStack.js';
import { slotIcon } from '../../editor/wardrobe/slotIcons.js';

const codes = () => { try { return getBindings()?.codesFor?.('wardrobe', 'foot') || []; } catch (e) { return []; } };
export class WardrobeChip {
  constructor(root) {
    this.sign = new Sign('hx-wardrobe empty', 'button'); this.el = this.sign.el; this.el.title = 'Change clothes'; this.el.onclick = () => this.open(); root.append(this.el);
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
    const W = this.ctx?.wardrobe; if (!W) return; const on = W.mayChange() && !this.ctx.paused, key = codes().length ? glyphInfo('wardrobe') : null, sig = on + (key?.label || '');
    if (sig === this.sig) return; this.sig = sig; this.el.classList.toggle('empty', !on); const z = chipSize(key), paint = (g) => chip(g, key, (c, x, y) => { const p = pic('slot-top', () => this.sign.pane.again(), C.redDark, slotIcon('top', 68)); if (p) c.drawImage(p, x - 9, y - 9, 18, 18); }); this.sign.draw(z.w, z.h, sig, paint, 'Clothes' + (key ? ' ' + key.label : ''));
  }
}
