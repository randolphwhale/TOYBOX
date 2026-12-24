// k3_puzzle HUD (kit chunk): the puzzle-room bar (top centre) while the hero is inside a room: room name, Moves / Par, the star
// preview, the undo / reset keys (player's own glyphs), a context hint (grab / turn / hint), and the "Solved!" banner.
import { mirror, units } from '../handheld/mirror.js';
import { HudLayout } from '../hud/layout.js';
import { actionKbd } from '../hud/menunav.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CSS = `
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.pz-hud{position:fixed;inset:0;z-index:30;pointer-events:none;color:#5b3a2b;display:flex;flex-direction:column;align-items:center;gap:5u;padding-top:7u;font-size:15u} .pz-hud .bar{display:none;align-items:center;gap:9u;padding:4u 12u 8u;--hh:card #fffaf0 paper 9} .pz-hud.on .bar{display:flex} .pz-hud .nm{font-weight:800;font-size:16u} .pz-hud .mv{display:flex;align-items:baseline;gap:5u} .pz-hud .mv b{font-size:19u;font-weight:800} .pz-hud .mv small{color:#8f6d5b;font-size:14u}
.pz-hud .st{display:flex;gap:1u} .pz-hud .st i{width:16u;height:16u;--hh:star} .pz-hud .st i.on{--hh:star on} .pz-hud .keys{display:flex;gap:9u;font-size:14u;color:#fff;--hh-text:none} .pz-hud .keys span{display:inline-flex;gap:3u;align-items:center;color:#5b3a2b} .pz-hud .ctx{display:none;padding:4u 11u 8u;--hh:card #fffaf0 paper 8} .pz-hud .ctx.on{display:block}
.pz-hud .ban{order:9;opacity:0;transition:opacity .25s;padding:16u 30u 18u;text-align:center;margin-top:20u;--hh:sheet gold stars 0} .pz-hud .ban.on{opacity:1} .pz-hud .ban b{display:block;font-size:27u;font-weight:800;color:#d1335b} .pz-hud .ban span{display:block;font-size:15u;margin-top:5u;color:#8f6d5b} .pz-hud .flash{padding:3u 11u 7u;color:#c4283f;opacity:0;transition:opacity .2s;--hh:card #ffe3ee paper 7} .pz-hud .flash.on{opacity:1}`;
function ensureCss() { if (document.getElementById('pz-hud-css')) return; const s = document.createElement('style'); s.id = 'pz-hud-css'; s.textContent = units(CSS); document.head.appendChild(s); }
export const starsFor = (moves, par) => (!par ? 0 : moves <= par ? 3 : moves <= Math.ceil(par * 1.5) ? 2 : 1);
export function createPuzzleHud(ctx) {
  ensureCss();
  const host = document.getElementById('ui') || document.body;
  const root = document.createElement('div'); root.className = 'pz-hud';
  root.innerHTML = '<div class="bar"><span class="nm"></span><span class="mv"></span><span class="st"><i></i><i></i><i></i></span><span class="keys"></span></div><div class="ctx"></div><div class="flash"></div><div class="ban"><b></b><span></span></div>';
  host.appendChild(root); const drawn = mirror(root, { hud: true });
  const slots = [HudLayout.register('tc', 'pzbar', '.pz-hud.on .bar'), HudLayout.register('tc', 'pzhint', '.pz-hud .ctx.on')]; // messages wait below them
  const $ = (s) => root.querySelector(s); const el = { nm: $('.nm'), mv: $('.mv'), st: [...root.querySelectorAll('.st i')], keys: $('.keys'), ctx: $('.ctx'), flash: $('.flash'), ban: $('.ban') };
  let banT = 0, flashT = 0, last = '', room = '', nameT = 0;
  const H = {
    show(on) { root.classList.toggle('on', !!on); if (!on) { el.ctx.classList.remove('on'); room = ''; last = ''; } },
    update(o) { // {name, moves, par, solved, best, undo}
      const key = JSON.stringify(o); if (key === last) return; last = key;
      if (o.name !== room) { room = o.name; el.nm.textContent = o.name; nameT = 5; el.nm.style.display = ''; }
      el.mv.innerHTML = `<b>${o.moves}</b>${o.par ? `<small>/ ${o.par}</small>` : ''}`;
      const s = o.solved ? starsFor(o.bestNow ?? o.moves, o.par) : o.par ? starsFor(o.moves, o.par) : 0;
      el.st.forEach((x, k) => x.classList.toggle('on', k < s));
      el.keys.innerHTML = o.undo ? `<span>${actionKbd('swap')} Undo</span>${nameT > 0 ? '<span>Hold to reset</span>' : ''}` : '';
    },
    hint(text) { if (!text) { el.ctx.classList.remove('on'); return; } const h = text.replace(/\{(\w+)\}/g, (m, a) => actionKbd(a)); if (el.ctx.innerHTML !== h) el.ctx.innerHTML = h; el.ctx.classList.add('on'); },
    flash(text) { el.flash.textContent = text; el.flash.classList.add('on'); flashT = 1.6; },
    banner(title, sub) { el.ban.querySelector('b').textContent = title; el.ban.querySelector('span').innerHTML = esc(sub || ''); el.ban.classList.add('on'); banT = 3.2; },
    frame(dt) { if (nameT > 0 && (nameT -= dt) <= 0) { el.nm.style.display = 'none'; el.keys.lastElementChild?.previousElementSibling && el.keys.lastElementChild.remove(); }
      if (banT > 0 && (banT -= dt) <= 0) el.ban.classList.remove('on'); if (flashT > 0 && (flashT -= dt) <= 0) el.flash.classList.remove('on'); },
    dispose() { drawn.stop(); slots.forEach((off) => off()); root.remove(); },
  };
  return H;
}
