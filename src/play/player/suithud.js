// W3-10 Power suit HUD chip (top-right column, above the powerup chips; HudLayout slot 'suit'). Installed on
// PlayerController.prototype as SuitHudMixin; driven from frameUpdate (player._suitFrame). Shows the suit badge in its colours,
// its name, the Action verb with the live key glyph (input/glyphs.js), a gauge when the suit has one (def.gauge(p) -> 0..1),
// hit pips (hitsToLose), the time left for timed suits and the reserve slot. On gain it opens wide for 3 s with the suit's
// one-line description, then folds to the compact chip. The generic powerup chip of a suit is hidden (this chip replaces it).
import { glyphHTML } from '../../input/glyphs.js';
import { HudLayout } from '../../ui/hud/layout.js';
import { SUITS } from './suits.js';

const hex = (c) => '#' + ((+c || 0) & 0xffffff).toString(16).padStart(6, '0');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let styled = false, registered = false;
function style(d) {
  if (styled || d.getElementById('tb-suit-css')) { styled = true; return; }
  styled = true;
  const s = d.createElement('style'); s.id = 'tb-suit-css';
  s.textContent = `
.hud-puitem[data-id^="suit_"]{display:none!important}
#ui .tb-suitchip{position:absolute;right:16px;top:var(--hz-suit,16px);display:none;align-items:center;gap:10px;padding:7px 12px 7px 7px;border-radius:16px;
 background:rgba(255,255,255,.94);box-shadow:0 4px 0 rgba(30,34,60,.18),0 8px 22px rgba(30,34,60,.18);font:600 13px/1.2 system-ui,sans-serif;color:#1e223c;
 pointer-events:none;z-index:6;max-width:340px;transform-origin:100% 0}
#ui .tb-suitchip.on{display:flex}
#ui .tb-suitchip.pop{animation:tbSuitPop .45s cubic-bezier(.2,1.6,.4,1)}
#ui .tb-suitchip.hit{animation:tbSuitHit .4s}
@keyframes tbSuitPop{0%{transform:scale(.4);opacity:0}100%{transform:scale(1);opacity:1}}
@keyframes tbSuitHit{0%,100%{transform:none}25%{transform:translateX(-6px) rotate(-3deg)}75%{transform:translateX(5px) rotate(2deg)}}
#ui .tb-suitchip .bd{position:relative;width:42px;height:42px;border-radius:50%;flex:none;background:radial-gradient(circle at 35% 30%,rgba(255,255,255,.55),rgba(255,255,255,0) 45%),var(--sc);
 box-shadow:inset 0 -4px 0 rgba(0,0,0,.18),0 0 0 3px var(--sa);display:grid;place-items:center;color:#fff;font:900 17px/1 system-ui,sans-serif;text-shadow:0 2px 0 rgba(0,0,0,.25)}
#ui .tb-suitchip .bd svg{position:absolute;inset:-5px;width:52px;height:52px;transform:rotate(-90deg)}
#ui .tb-suitchip .bd .arc{fill:none;stroke:var(--sa);stroke-width:4;stroke-linecap:round;transition:stroke-dashoffset .12s linear}
#ui .tb-suitchip .tx{display:flex;flex-direction:column;gap:2px;min-width:0}
#ui .tb-suitchip .nm{font-weight:800;font-size:14px;display:flex;align-items:center;gap:6px;white-space:nowrap}
#ui .tb-suitchip .pips{display:inline-flex;gap:3px}
#ui .tb-suitchip .pips i{width:8px;height:8px;border-radius:50%;background:var(--sc);box-shadow:inset 0 -2px 0 rgba(0,0,0,.2)}
#ui .tb-suitchip .pips i.off{background:#d4d7e2;box-shadow:none}
#ui .tb-suitchip .pips.never i{background:#ffd23f}
#ui .tb-suitchip .act{font-weight:600;font-size:12px;color:#454a66;white-space:nowrap;display:flex;align-items:center;gap:5px}
#ui .tb-suitchip .vb{font-weight:500;font-size:12px;color:#5a5f7a;white-space:normal;max-height:0;overflow:hidden;transition:max-height .3s}
#ui .tb-suitchip.wide .vb{max-height:14em;overflow-wrap:anywhere}
#ui .tb-suitchip .tm{font:700 12px/1 ui-monospace,monospace;color:#7a3f1d}
#ui .tb-suitchip .rs{margin-left:4px;width:22px;height:22px;border-radius:50%;background:var(--rc);box-shadow:0 0 0 2px #fff,0 0 0 3px rgba(30,34,60,.25);display:none;
 color:#fff;font:900 10px/22px system-ui;text-align:center}
#ui .tb-suitchip .rs.on{display:block}
#ui .tb-suitchip .ga{height:5px;border-radius:3px;background:#e3e5ee;overflow:hidden;width:120px;display:none}
#ui .tb-suitchip .ga.on{display:block}
#ui .tb-suitchip .ga b{display:block;height:100%;background:var(--sc);border-radius:3px}
#ui .tb-suitchip .ga.low b{background:#ff5a5a}
`;
  d.head.appendChild(s);
}
const mono = (def) => (def?.label || '?').slice(0, 2);

export const SuitHudMixin = {
  _suitHud(dt) {
    if (typeof document === 'undefined') return;
    const S = this.suit, R = this.suitReserve;
    let H = this._sh;
    if (!S && !R) { if (H?.el) H.el.classList.remove('on'); return; }
    if (!H) {
      const host = document.getElementById('ui'); if (!host) return;
      style(document);
      if (!registered) { registered = true; try { HudLayout.register('tr', 'suit', '#ui .tb-suitchip.on', { before: 'pu' }); } catch (e) {} }
      const el = document.createElement('div'); el.className = 'tb-suitchip';
      el.innerHTML = '<div class="bd"><svg viewBox="0 0 52 52"><circle class="arc" cx="26" cy="26" r="23"/></svg><span class="mo"></span></div>'
        + '<div class="tx"><div class="nm"><span class="n"></span><span class="pips"></span><span class="tm"></span><span class="rs"></span></div>'
        + '<div class="act"></div><div class="ga"><b></b></div><div class="vb"></div></div>';
      host.appendChild(el);
      H = this._sh = { el, q: (s) => el.querySelector(s), id: null, key: '', wideT: 0, hits: -1, glyph: '' };
      H.arc = H.q('.arc'); H.C = 2 * Math.PI * 23; H.arc.style.strokeDasharray = H.C;
    }
    const el = H.el;
    if (!el.isConnected) { const host = document.getElementById('ui'); if (host) host.appendChild(el); }
    el.classList.add('on');
    const def = S?.def || SUITS[R];
    if ((S?.id || null) !== H.id) {
      H.id = S?.id || null; H.hits = -1;
      el.style.setProperty('--sc', hex(def?.color)); el.style.setProperty('--sa', hex(def?.accent ?? 0xffffff));
      H.q('.mo').textContent = mono(def);
      H.q('.n').textContent = S ? def.label : 'No suit';
      H.q('.vb').textContent = S ? def.modeHint || def.verb || '' : '';
      H.glyph = '';
      el.style.opacity = S ? '1' : '0.75';
    }
    // action line with the live glyph (re-rendered only when the binding label changes)
    const g = S && def.action ? glyphHTML('action', { size: 'inline', noUnboundNote: true }) : '';
    if (g + (S?.id || '') !== H.glyph) { H.glyph = g + (S?.id || ''); H.q('.act').innerHTML = S && def.action ? `${g}<span>${esc(String(def.action).split(/[:(]/)[0].trim())}</span>` : R ? `${glyphHTML('swap', { size: 'inline', noUnboundNote: true })}<span>Wear ${esc(SUITS[R]?.label || '')}</span>` : ''; }
    // hit pips
    const mh = S ? S.maxHits : 0, hits = S ? S.hits : 0;
    if (S && (hits !== H.hits)) {
      if (H.hits > hits && H.hits >= 0) { el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit'); }
      H.hits = hits;
      const pe = H.q('.pips'); pe.className = 'pips' + (mh === 0 ? ' never' : '');
      pe.innerHTML = mh === 0 ? '<i title="never lost on a hit"></i>' : Array.from({ length: mh }, (_, i) => `<i class="${i < hits ? '' : 'off'}"></i>`).join('');
    }
    // timer arc / gauge
    const timed = S && S.t !== Infinity && S.dur > 0;
    H.arc.style.strokeDashoffset = timed ? H.C * (1 - Math.max(0, S.t / S.dur)) : 0;
    const tm = timed ? Math.ceil(S.t) + 's' : '';
    if (tm !== H.tm) { H.tm = tm; H.q('.tm').textContent = tm; }
    let gv = null; if (S?.def.gauge) { try { gv = S.def.gauge(this); } catch (e) { gv = null; } }
    const ga = H.q('.ga'), on = gv != null && Number.isFinite(gv);
    ga.classList.toggle('on', on);
    if (on) { const v = Math.max(0, Math.min(1, gv)); ga.firstChild.style.width = (v * 100).toFixed(1) + '%'; ga.classList.toggle('low', v < 0.25); }
    // reserve
    const rs = H.q('.rs'), rOn = !!(S && R);
    rs.classList.toggle('on', rOn);
    if (rOn && rs.dataset.id !== R) { rs.dataset.id = R; rs.style.setProperty('--rc', hex(SUITS[R]?.color)); rs.textContent = mono(SUITS[R]); rs.title = 'Reserve: ' + (SUITS[R]?.label || ''); }
    if (H.wideT > 0) { H.wideT -= dt; if (H.wideT <= 0) el.classList.remove('wide'); }
  },
  _suitHudToast(def) {
    if (typeof document === 'undefined') return;
    this._suitHud(0);
    const H = this._sh; if (!H) return;
    H.el.classList.remove('pop'); void H.el.offsetWidth; H.el.classList.add('pop', 'wide'); H.wideT = 3.2;
  },
  _suitHudDispose() { try { this._sh?.el?.remove(); } catch (e) {} this._sh = null; },
};
