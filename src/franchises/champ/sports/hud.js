// champ sports league: the minigame HUD (DOM, one per open minigame). Scoreboard (you vs the rival, tier, extra line), a centre
// banner (GOAL! / SAVE! / ...), a meter (power / weight needle with its sweet zone), a hint bar with {action} key tokens, and the
// intro / result card (title, lines, a picker, choices). Nothing here touches the game state.
//   const h = new SportsHud(); h.board({...}); h.banner(text, sub, side, secs); h.meter({label, value, zone:[a,b], show});
//   h.hints([...]); h.card({title, sub, lines, pick:{options, index}, choices} | null); h.frame(dt); h.dispose()
import { mirror, units } from '../../../ui/handheld/mirror.js';
import { glyphText } from '../../../input/glyphs.js';

const CSS = `
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.csp{position:absolute;inset:0;pointer-events:none;color:#5b3a2b;z-index:40;font-size:15u} .csp .sb{position:absolute;top:7u;left:0;right:0;width:max-content;margin:0 auto;display:flex;align-items:stretch;gap:3u} .csp .sb>div{padding:4u 11u 8u;display:grid;grid-template-columns:auto auto;align-items:center;column-gap:8u;min-width:0} .csp .sb .me{color:#fff;--hh:patch red knit 9} .csp .sb .me *{--hh-text:rim red} .csp .sb .them{color:#fff;--hh:patch #3f63c8 knit 9} .csp .sb .them *{--hh-text:rim #3f63c8} .csp .sb .them .pts{order:-1} .csp .sb .mid{grid-template-columns:1fr;text-align:center;--hh:card #fffaf0 paper 8} .csp .sb b{font-size:16u;font-weight:400} .csp .sb .mid b{font-weight:800} .csp .sb small{font-size:13u;grid-column:1/-1} .csp .sb small:empty,.csp .sb .ex:empty{display:none} .csp .sb .mid small,.csp .sb .ex{color:#8f6d5b;font-size:13u} .csp .sb .pts{font-size:29u;font-weight:800}
.csp .bn{position:absolute;top:27%;left:0;right:0;opacity:0;transform:translateY(12u);transition:opacity .18s,transform .25s ease-out;text-align:center;color:#fff} .csp .bn *{--hh-text:bare} .csp .bn.on{opacity:1;transform:none} .csp .bn b{display:block;font-size:46u;font-weight:800} .csp .bn small{display:block;font-size:18u;margin-top:7u}
.csp .mt{position:absolute;left:0;right:0;margin:0 auto;bottom:52u;width:200u;display:none} .csp .mt.on{display:block} .csp .mt .lb{font-size:16u;color:#fff;text-align:center;margin-bottom:5u;--hh-text:bare} .csp .mt .bar{position:relative;height:17u;--hh:sunk #ecd8ae 8} .csp .mt .zone{position:absolute;top:0;bottom:0;--hh:plain leaf 8} .csp .mt .hot{position:absolute;top:0;bottom:0;right:0;--hh:plain #f08a7a 8} .csp .mt .nd{position:absolute;top:-3u;bottom:-5u;width:6u;margin-left:-3u;--hh:btn gold 3}
.csp .ht{position:absolute;left:0;right:0;bottom:8u;display:flex;gap:2u 13u;flex-wrap:wrap;justify-content:center;color:#fff;font-size:14.5u} .csp .ht span{white-space:nowrap;--hh-text:bare} .csp .ht .tb-key{--hh-text:plain}
.csp .cd{--u:var(--u0);position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:max-content;min-width:230u;max-width:min(370u,94vw);padding:17u 26u 18u;text-align:center;display:none;--hh:sheet leaf stars 0} .csp .cd.on{display:block} .csp .cd h2{margin:0;font-size:25u;font-weight:800;color:#d1335b} .csp .cd .sub{font-size:15.5u;line-height:1.1;color:#8f6d5b;margin:5u 0 8u} .csp .cd ul{list-style:none;margin:0 0 9u;padding:0} .csp .cd li{font-size:14.5u;line-height:1.35} .csp .cd .pk{display:flex;gap:6u;justify-content:center;margin:4u 0 9u} .csp .cd .pk span{padding:5u 10u 9u;--hh:btn #f3dfb6 7} .csp .cd .pk span.sel{color:#fff;--hh:btn teal 7 | chosen gold 7} .csp .cd .ch{display:flex;gap:9u;justify-content:center}
`;
const esc = (s) => String(s ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const tok = (s) => { try { return glyphText(String(s ?? '')); } catch (e) { return esc(s); } };

export class SportsHud {
  constructor() {
    if (typeof document === 'undefined' || document.__qaStub) { this.root = null; return; }
    if (!document.getElementById('csp-style')) { const s = document.createElement('style'); s.id = 'csp-style'; s.textContent = units(CSS); document.head.appendChild(s); }
    const r = this.root = document.createElement('div'); r.className = 'csp';
    r.innerHTML = '<div class="sb"><div class="me"><b data-k="you">You</b><span class="pts" data-k="mp">0</span><small data-k="ms"></small></div><div class="mid"><b data-k="title">Match</b><small data-k="mid"></small><span class="ex" data-k="ex"></span></div><div class="them"><b data-k="riv">Rival</b><span class="pts" data-k="rp">0</span><small data-k="rs"></small></div></div>'
      + '<div class="bn"><b data-k="bt"></b><small data-k="bs"></small></div>'
      + '<div class="mt"><div class="lb" data-k="ml"></div><div class="bar"><div class="zone"></div><div class="hot"></div><div class="nd"></div></div></div>'
      + '<div class="ht"></div><div class="cd"></div>';
    (document.getElementById('ui') || document.body).appendChild(r); this.drawn = mirror(r, { hud: true });
    this.q = (k) => r.querySelector(`[data-k="${k}"]`); this.bn = r.querySelector('.bn'); this.mt = r.querySelector('.mt'); this.ht = r.querySelector('.ht'); this.cd = r.querySelector('.cd');
    this.bnT = 0; this.sig = {};
  }
  _set(k, v, html = false) { if (!this.root || this.sig[k] === v) return; this.sig[k] = v; const el = this.q(k); if (el) { if (html) el.innerHTML = v; else el.textContent = v; } }
  board(o) { if (!this.root) return; this._set('you', o.you || 'You'); this._set('riv', o.rival || 'Rival'); this._set('mp', String(o.mine ?? 0)); this._set('rp', String(o.theirs ?? 0)); this._set('ms', o.mineSub || ''); this._set('rs', o.theirSub || ''); this._set('title', o.title || ''); this._set('mid', o.mid || ''); this._set('ex', o.extra || ''); }
  banner(text, sub = '', side = '', secs = 1.4) { if (!this.root) return; this.q('bt').textContent = text; this.q('bs').textContent = sub; this.q('bt').style.color = side === 'player' ? '#ffe08a' : side === 'rival' ? '#a8ccff' : '#fff'; this.bn.classList.add('on'); this.bnT = secs; }
  meter(o) {
    if (!this.root) return; if (!o || !o.show) { this.mt.classList.remove('on'); return; } this.mt.classList.add('on');
    this._set('ml', o.label || ''); const z = this.mt.querySelector('.zone'), h = this.mt.querySelector('.hot'), n = this.mt.querySelector('.nd');
    const key = (o.zone || []).join(',') + '|' + (o.hot ?? ''); if (this.sig.mz !== key) { this.sig.mz = key; if (o.zone) { z.style.left = (o.zone[0] * 100) + '%'; z.style.width = ((o.zone[1] - o.zone[0]) * 100) + '%'; z.style.display = ''; } else z.style.display = 'none'; h.style.width = o.hot != null ? ((1 - o.hot) * 100) + '%' : '0'; }
    n.style.left = (Math.max(0, Math.min(1, o.value)) * 100) + '%';
  }
  hints(list) { if (!this.root) return; const v = (list || []).join('\u0001'); if (this.sig.hints === v) return; this.sig.hints = v; this.ht.innerHTML = (list || []).map((s) => `<span>${tok(s)}</span>`).join(''); }
  card(o) {
    if (!this.root) return; const v = o ? JSON.stringify(o) : ''; if (this.sig.card === v) return; this.sig.card = v;
    if (!o) { this.cd.classList.remove('on'); return; }
    const pick = o.pick ? `<div class="pk">${o.pick.options.map((x, i) => `<span class="${i === o.pick.index ? 'sel' : ''}">${esc(x)}</span>`).join('')}</div>` : '';
    this.cd.innerHTML = `<h2>${esc(o.title)}</h2><div class="sub">${esc(o.sub || '')}</div>${pick}<ul>${(o.lines || []).map((l) => `<li>${tok(l)}</li>`).join('')}</ul><div class="ch">${(o.choices || []).map((c) => `<span>${tok(c)}</span>`).join('<span>·</span>')}</div>`;
    this.cd.classList.add('on');
  }
  frame(dt) { if (!this.root) return; if (this.bnT > 0) { this.bnT -= dt; if (this.bnT <= 0) this.bn.classList.remove('on'); } }
  dispose() { this.drawn?.stop(); this.root?.remove(); this.root = null; }
}
