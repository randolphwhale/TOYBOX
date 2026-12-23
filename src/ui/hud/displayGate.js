// Hides the displays ctx.displays says no to. Every display keeps drawing itself; this only sets <html data-hud-off="coins rpg ...">
// and one style sheet made from the selectors in game/systems.js, so it works for displays owned by kits and other systems too.
import { DISPLAYS } from '../../game/systemsList.js';

const GATED = DISPLAYS.filter((s) => !s.own);
const css = () => GATED.map((s) => s.el.map((q) => `html[data-hud-off~="${s.id}"] ${q}`).join(',') + '{display:none!important}').join('\n');
export class DisplayGate {
  constructor() { this.sig = null; this.t = 0; }
  start(ctx) {
    this.ctx = ctx; this.t = 0; this.sig = null;
    if (!document.getElementById('hud-gate')) { const s = document.createElement('style'); s.id = 'hud-gate'; s.textContent = css(); document.head.append(s); }
    this.update(1);
  }
  update(dt) {
    const D = this.ctx?.displays; if (!D) return;
    if ((this.t -= dt) > 0 && this.v === D.version) return; this.t = 0.12; this.v = D.version;
    const off = GATED.filter((s) => !D.visible(s.id)).map((s) => s.id);
    // one health display: the RPG card stands in for the hearts, and the hearts come back when it is hidden
    if (this.ctx.kits?.rpg?.ownsHearts && !off.includes('rpg') && !off.includes('hearts')) off.push('hearts');
    const sig = off.join(' '); if (sig === this.sig) return; this.sig = sig;
    document.documentElement.dataset.hudOff = sig;
  }
  stop() { this.ctx = null; this.sig = null; delete document.documentElement.dataset.hudOff; }
}
