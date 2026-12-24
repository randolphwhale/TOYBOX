// W3-10 Power suit HUD chip (top-right column, above the powerup chips; HudLayout slot 'suit'). Installed on
// PlayerController.prototype as SuitHudMixin; driven from frameUpdate (player._suitFrame). Shows the suit badge in its colours,
// its name, the Action verb with the live key glyph (input/glyphs.js), a gauge when the suit has one (def.gauge(p) -> 0..1),
// hit pips (hitsToLose), the time left for timed suits and the reserve slot. On gain it opens wide for 3 s with the suit's
// one-line description, then folds to the compact chip. The generic powerup chip of a suit is hidden (this chip replaces it).
import { mirror, units } from '../../ui/handheld/mirror.js';
import { glyphHTML } from '../../input/glyphs.js';
import { partPicture } from '../../ui/handheld/gearPicture.js';
import { HudLayout } from '../../ui/hud/layout.js';
import { SUITS } from './suits.js';

const hex = (c) => '#' + ((+c || 0) & 0xffffff).toString(16).padStart(6, '0');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let styled = false, registered = false;
function style(d) {
  if (styled || d.getElementById('tb-suit-css')) { styled = true; return; }
  styled = true;
  const s = d.createElement('style'); s.id = 'tb-suit-css';
  s.textContent = units(`
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.hud-puitem[data-id^="suit_"]{display:none!important} .tb-suitall{position:fixed;inset:0;pointer-events:none;z-index:6}
#ui .tb-suitchip{position:absolute;right:8u;top:var(--hz-suit,16px);display:none;align-items:center;gap:7u;padding:4u 10u 8u 5u;font-size:14u;color:#5b3a2b;max-width:200u;--hh:card #fffaf0 paper 9} #ui .tb-suitchip.on{display:flex} #ui .tb-suitchip.pop{animation:tbSuitPop .35s ease-out} #ui .tb-suitchip.hit{animation:tbSuitHit .4s} @keyframes tbSuitPop{0%{transform:translateX(40u);opacity:0}} @keyframes tbSuitHit{0%,100%{transform:none}25%{transform:translateX(-4u)}75%{transform:translateX(4u)}}
#ui .tb-suitchip .bd{position:relative;width:32u;height:32u;flex:none;display:grid;place-items:center;color:#fff;font-size:16u;font-weight:800;background:var(--sc);--hh:badge bg} #ui .tb-suitchip .bd .mo{background:var(--sc);--hh-text:rim bg} #ui .tb-suitchip .bd svg{display:none} #ui .tb-suitchip .bd img{width:27u;height:27u;object-fit:contain;display:block} #ui .tb-suitchip .rs img{width:15u;height:15u;object-fit:contain;display:block} #ui .tb-suitchip .bd.timed{--hh:ring gold} #ui .tb-suitchip .bd.timed .mo{width:22u;height:22u;display:grid;place-items:center;--hh:badge bg}
#ui .tb-suitchip .tx{display:flex;flex-direction:column;gap:2u;min-width:0} #ui .tb-suitchip .nm{font-size:15u;display:flex;align-items:center;gap:5u;white-space:nowrap} #ui .tb-suitchip:not(.wide) .n{display:none} #ui .tb-suitchip .pips{display:inline-flex;gap:2u} #ui .tb-suitchip .pips i{width:12u;height:12u;--hh:icon heart} #ui .tb-suitchip .pips i.off{--hh:badge #e2c998} #ui .tb-suitchip .pips.never i{--hh:star on} #ui .tb-suitchip .act{white-space:nowrap;display:flex;align-items:center;gap:3u} #ui .tb-suitchip .vb{display:none;font-size:13u;line-height:1.08;color:#8f6d5b} #ui .tb-suitchip.wide .vb{display:block} #ui .tb-suitchip .tm{font-size:14u}
#ui .tb-suitchip .rs{width:19u;height:19u;display:none;place-items:center;color:#fff;font-size:12u;background:var(--rc);--hh:badge bg;--hh-text:rim bg} #ui .tb-suitchip .rs.on{display:grid} #ui .tb-suitchip .ga{height:8u;width:72u;display:none;--hh:sunk #ecd8ae 4} #ui .tb-suitchip .ga.on{display:block} #ui .tb-suitchip .ga b{display:block;height:100%;background:var(--sc);--hh:plain bg 4} #ui .tb-suitchip .ga.low b{background:#e8394a}
`);
  d.head.appendChild(s);
}
const mono = (def) => (def?.label || '?').slice(0, 2);

// the suit itself as a picture (its own piece, photographed); its first two letters until that is ready
function face(box, id, def, ctx) {
  box.textContent = mono(def); const part = id && ctx?.registry?.getDef?.('suit_' + id); if (!part) return;
  partPicture(part, (p) => { if (p && box.dataset.id === id) { const i = new Image(); i.onload = () => { if (box.dataset.id === id) box.replaceChildren(i); }; i.src = p.top.toDataURL(); } });
}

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
      const all = document.createElement('div'); all.className = 'tb-suitall'; all.append(el); host.appendChild(all);
      H = this._sh = { el, all, drawn: mirror(all, { hud: true }), bd: el.querySelector('.bd'), q: (s) => el.querySelector(s), id: null, key: '', wideT: 0, hits: -1, glyph: '' };
      H.arc = H.q('.arc'); H.C = 2 * Math.PI * 23; H.arc.style.strokeDasharray = H.C;
    }
    const el = H.el;
    if (!el.isConnected) { const host = document.getElementById('ui'); if (host) host.appendChild(H.all); }
    el.classList.add('on');
    const def = S?.def || SUITS[R];
    if ((S?.id || null) !== H.id) {
      H.id = S?.id || null; H.hits = -1;
      el.style.setProperty('--sc', hex(def?.color)); el.style.setProperty('--sa', hex(def?.accent ?? 0xffffff));
      H.q('.mo').dataset.id = H.id || R || ''; face(H.q('.mo'), H.id || R, def, this.ctx);
      H.q('.n').textContent = S ? '' : 'No suit'; // the message at the top says which suit it is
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
    H.arc.style.strokeDashoffset = timed ? H.C * (1 - Math.max(0, S.t / S.dur)) : 0; H.bd.classList.toggle('timed', !!timed); if (timed) H.bd.style.setProperty('--hh-v', Math.max(0, S.t / S.dur).toFixed(2));
    const tm = timed ? Math.ceil(S.t) + 's' : '';
    if (tm !== H.tm) { H.tm = tm; H.q('.tm').textContent = tm; }
    let gv = null; if (S?.def.gauge) { try { gv = S.def.gauge(this); } catch (e) { gv = null; } }
    const ga = H.q('.ga'), on = gv != null && Number.isFinite(gv);
    ga.classList.toggle('on', on);
    if (on) { const v = Math.max(0, Math.min(1, gv)); ga.firstChild.style.width = (v * 100).toFixed(1) + '%'; ga.classList.toggle('low', v < 0.25); }
    // reserve
    const rs = H.q('.rs'), rOn = !!(S && R);
    rs.classList.toggle('on', rOn);
    if (rOn && rs.dataset.id !== R) { rs.dataset.id = R; rs.style.setProperty('--rc', hex(SUITS[R]?.color)); face(rs, R, SUITS[R], this.ctx); rs.title = 'Reserve: ' + (SUITS[R]?.label || ''); }
    if (H.wideT > 0) { H.wideT -= dt; if (H.wideT <= 0) el.classList.remove('wide'); }
  },
  _suitHudToast(def) {
    if (typeof document === 'undefined') return;
    this._suitHud(0);
    const H = this._sh; if (!H) return;
    H.el.classList.remove('pop'); void H.el.offsetWidth; H.el.classList.add('pop', 'wide'); H.wideT = 3.2;
  },
  _suitHudDispose() { try { this._sh?.drawn?.stop(); this._sh?.all?.remove(); } catch (e) {} this._sh = null; },
};
