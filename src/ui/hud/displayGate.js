// Hides the displays ctx.displays says no to. Every display keeps drawing itself; this only sets <html data-hud-off="coins rpg ...">
// (not there) and data-hud-rest (Only when it matters: faded out, so nothing around it moves) and one style sheet made from the selectors in
// game/systemsList.js, so it works for displays owned by kits and other systems too.
import { DISPLAYS } from '../../game/systemsList.js';

const all = (attr, look) => DISPLAYS.map((s) => s.el.map((q) => `html[data-hud-${attr}~="${s.id}"] ${q}`).join(',') + look).join('\n');
const css = () => all('off', '{display:none!important}') + '\n' + all('fades', '{transition:opacity .25s!important}') + '\n' + all('rest', '{opacity:0!important;pointer-events:none!important}');
// what a display says, without the parts that never stand still: clocks, seconds, and numbers with a decimal point
const still = (t) => t.replace(/\d+:\d\d(\.\d+)?|\d+\.\d+|\d+ ?(s|sec|km\/h)\b/g, '');
const words = (s) => s.el.map((q) => [...document.querySelectorAll(q)].map((e) => (s.html ? e.innerHTML : still(e.textContent)) + e.className).join('|')).join('|');
export class DisplayGate {
  constructor() { this.sig = null; this.t = 0; }
  start(ctx) {
    this.ctx = ctx; this.t = 0; this.sig = null;
    if (!document.getElementById('hud-gate')) { const s = document.createElement('style'); s.id = 'hud-gate'; s.textContent = css(); document.head.append(s); }
    this.update(0);
  }
  update(dt) {
    const D = this.ctx?.displays; if (!D) return; D.tick(dt, words);
    if ((this.t -= dt) > 0 && this.v === D.version) return; this.t = 0.12; this.v = D.version;
    const by = { off: [], rest: [], on: [] }; for (const s of DISPLAYS) by[D.state(s.id)].push(s.id);
    // one health display: the RPG card stands in for the hearts, and the hearts come back when it is hidden
    if (this.ctx.kits?.rpg?.ownsHearts && !by.off.includes('rpg') && !by.off.includes('hearts')) by.off.push('hearts');
    const fades = DISPLAYS.filter((s) => D.row(s.id).show === 'matters' || D.ruled.get(s.id) === false).map((s) => s.id);
    const sig = [by.off.join(' '), by.rest.join(' '), fades.join(' ')]; if (String(sig) === this.sig) return; this.sig = String(sig);
    const set = document.documentElement.dataset; [set.hudOff, set.hudRest, set.hudFades] = sig;
  }
  stop() { this.ctx = null; this.sig = null; const set = document.documentElement.dataset; delete set.hudOff; delete set.hudRest; delete set.hudFades; }
}
