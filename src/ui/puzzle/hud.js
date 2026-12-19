// k3_puzzle HUD (kit chunk): the puzzle-room bar (top centre) while the hero is inside a room: room name, Moves / Par, the star
// preview, the undo / reset keys (player's own glyphs), a context hint (grab / turn / hint), and the "Solved!" banner.
import { actionKbd } from '../hud/menunav.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CSS = `.pz-hud{position:absolute;left:50%;top:12px;transform:translateX(-50%);z-index:30;pointer-events:none;font:700 14px/1.25 system-ui,sans-serif;color:#fff;display:flex;flex-direction:column;align-items:center;gap:6px}
.pz-hud .bar{display:none;align-items:center;gap:14px;padding:7px 16px;border-radius:14px;background:rgba(22,28,48,.82);box-shadow:0 3px 0 rgba(0,0,0,.25);border:2px solid #d9a63a}
.pz-hud.on .bar{display:flex}
.pz-hud .nm{font-weight:900;color:#ffe9a8;letter-spacing:.02em}.pz-hud .mv b{font-size:20px}.pz-hud .mv small{opacity:.8;margin-left:6px}
.pz-hud .st{display:flex;gap:2px}.pz-hud .st i{width:16px;height:16px;display:inline-block;background:#3b4560;clip-path:polygon(50% 0,61% 35%,98% 35%,68% 57%,79% 91%,50% 70%,21% 91%,32% 57%,2% 35%,39% 35%)}
.pz-hud .st i.on{background:#ffd23f}.pz-hud .keys{font-size:12px;opacity:.9;display:flex;gap:10px}.pz-hud .keys span{display:inline-flex;gap:4px;align-items:center}
.pz-hud .ctx{display:none;padding:5px 12px;border-radius:10px;background:rgba(22,28,48,.78);font-size:13px}.pz-hud .ctx.on{display:block}
.pz-hud .ban{opacity:0;transform:scale(.8);transition:opacity .25s,transform .25s;padding:12px 26px;border-radius:18px;background:linear-gradient(#ffd23f,#f0a020);color:#3a2400;text-align:center;box-shadow:0 5px 0 rgba(0,0,0,.25)}
.pz-hud .ban.on{opacity:1;transform:scale(1)}.pz-hud .ban b{display:block;font-size:26px;font-weight:900}.pz-hud .ban span{font-size:14px}
.pz-hud .flash{font-size:13px;padding:4px 12px;border-radius:10px;background:rgba(120,30,40,.85);opacity:0;transition:opacity .2s}.pz-hud .flash.on{opacity:1}`;
function ensureCss() { if (document.getElementById('pz-hud-css')) return; const s = document.createElement('style'); s.id = 'pz-hud-css'; s.textContent = CSS; document.head.appendChild(s); }
export const starsFor = (moves, par) => (!par ? 0 : moves <= par ? 3 : moves <= Math.ceil(par * 1.5) ? 2 : 1);
export function createPuzzleHud(ctx) {
  ensureCss();
  const host = document.getElementById('ui') || document.body;
  const root = document.createElement('div'); root.className = 'pz-hud';
  root.innerHTML = '<div class="bar"><span class="nm"></span><span class="mv"></span><span class="st"><i></i><i></i><i></i></span><span class="keys"></span></div><div class="ctx"></div><div class="flash"></div><div class="ban"><b></b><span></span></div>';
  host.appendChild(root);
  const $ = (s) => root.querySelector(s); const el = { nm: $('.nm'), mv: $('.mv'), st: [...root.querySelectorAll('.st i')], keys: $('.keys'), ctx: $('.ctx'), flash: $('.flash'), ban: $('.ban') };
  let banT = 0, flashT = 0, last = '';
  const H = {
    show(on) { root.classList.toggle('on', !!on); if (!on) { el.ctx.classList.remove('on'); } },
    update(o) { // {name, moves, par, solved, best, undo}
      const key = JSON.stringify(o); if (key === last) return; last = key;
      el.nm.textContent = o.name; el.mv.innerHTML = `Moves <b>${o.moves}</b><small>${o.par ? 'Par ' + o.par : 'No par yet'}${o.best ? ' · Best ' + o.best : ''}</small>`;
      const s = o.solved ? starsFor(o.bestNow ?? o.moves, o.par) : o.par ? starsFor(o.moves, o.par) : 0;
      el.st.forEach((x, k) => x.classList.toggle('on', k < s));
      el.keys.innerHTML = o.undo ? `<span>${actionKbd('swap')} Undo</span><span>hold ${actionKbd('swap')} Reset</span>` : '';
    },
    hint(text) { if (!text) { el.ctx.classList.remove('on'); return; } const h = text.replace(/\{(\w+)\}/g, (m, a) => actionKbd(a)); if (el.ctx.innerHTML !== h) el.ctx.innerHTML = h; el.ctx.classList.add('on'); },
    flash(text) { el.flash.textContent = text; el.flash.classList.add('on'); flashT = 1.6; },
    banner(title, sub) { el.ban.querySelector('b').textContent = title; el.ban.querySelector('span').innerHTML = esc(sub || ''); el.ban.classList.add('on'); banT = 3.2; },
    frame(dt) { if (banT > 0 && (banT -= dt) <= 0) el.ban.classList.remove('on'); if (flashT > 0 && (flashT -= dt) <= 0) el.flash.classList.remove('on'); },
    dispose() { root.remove(); },
  };
  return H;
}
