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

// a key of its own if the player gave it one; otherwise the Change gear key, held (play/Input.js onChangeClothes)
const codes = () => { try { return getBindings()?.codesFor?.('wardrobe', 'foot') || []; } catch (e) { return []; } };
export class WardrobeChip {
  constructor(root) {
    this.sign = new Sign('hx-wardrobe empty', 'button'); this.el = this.sign.el; this.el.title = 'Change clothes'; this.el.onclick = () => this.open(); root.append(this.el);
    this.onKey = (e) => {
      if (e.repeat || !this.ctx?.wardrobe || anyOpen() || /^(INPUT|TEXTAREA)$/.test(e.target?.tagName || '') || !codes().includes(e.code) || this.ctx.player?.mounted) return;
      if (this.open()) e.preventDefault();
    };
  }
  attach(ctx) { this.ctx = ctx; this.sig = ''; if (ctx?.input) ctx.input.onChangeClothes = () => !anyOpen() && !this.ctx?.player?.mounted && this.open(); globalThis.addEventListener?.('keydown', this.onKey); }
  detach() { if (this.ctx?.input) this.ctx.input.onChangeClothes = null; this.ctx = null; this.el.classList.add('empty'); globalThis.removeEventListener?.('keydown', this.onKey); }
  open() {
    const W = this.ctx?.wardrobe; if (!W || this.ctx.paused) return false; if (W.mayChange()) return !!W.open();
    if (W.when === 'rooms' && W.something()) { this.ctx.game?.toast?.('He can change in a changing room'); return true; } return false;
  }
  update() {
    const W = this.ctx?.wardrobe; if (!W) return; const on = W.mayChange() && !this.ctx.paused, own = codes().length > 0, k = glyphInfo(own ? 'wardrobe' : 'swap'), key = k.unbound || k.kind === 'pad' ? null : k, hold = key && !own ? 'Hold' : '', sig = on + hold + (key?.label || '');
    if (sig === this.sig) return; this.sig = sig; this.el.classList.toggle('empty', !on); const z = chipSize(key, hold), paint = (g) => chip(g, key, (c, x, y) => { const p = pic('slot-top', () => this.sign.pane.again(), C.redDark, slotIcon('top', 68)); if (p) c.drawImage(p, x - 9, y - 9, 18, 18); }, hold); this.sign.draw(z.w, z.h, sig, paint, 'Clothes' + (key ? ' ' + (hold ? 'hold ' : '') + key.label : ''));
  }
}
