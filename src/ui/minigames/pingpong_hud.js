// fx_pingpong: the table-tennis minigame HUD (DOM, self-mounting under #ui; no-op headless).
//   const h = new PingPongHud(); h.update(s) each frame with
//     s = { you, rival, rivalSub, pts:{player,rival}, games:{player,rival}, server, gameNo, bestOf, points, status:{deuce, gamePoint, matchPoint},
//           rally, hint (glyph template), spin: null | {kind:'top'|'back'|'flat', amount}, scheme }
//   h.flash(label, kind)  hit-quality popup (PERFECT / GOOD / EARLY / LATE / EDGE + the stroke name)
//   h.banner(text, sub, side)  point call ; h.card({title, sub, lines, choices:[{label, key}], pick?, picked}) / h.card(null)
//   h.dispose()
import { mirror, units } from '../handheld/mirror.js';
import { glyphText, codeHTML } from '../../input/glyphs.js';

const CSS = `
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
body[data-ui-modal~="pingpong"] #ui > :not(.ppg),body[data-ui-modal~="pingpong"] .hud{opacity:0!important;transition:opacity .3s;pointer-events:none!important}
.ppg{position:absolute;inset:0;pointer-events:none;color:#5b3a2b;z-index:40;font-size:15u} .ppg-sb{position:absolute;top:7u;left:0;right:0;width:max-content;margin:0 auto;display:flex;gap:3u;align-items:stretch} .ppg-sb>div{display:flex;align-items:center;gap:6u;padding:4u 10u 8u} .ppg-sb .me{color:#fff;--hh:patch orange knit 9} .ppg-sb .op{flex-direction:row-reverse;color:#fff;--hh:patch #3f8cff knit 9} .ppg-sb .me *{--hh-text:rim orange} .ppg-sb .op *{--hh-text:rim #3f8cff} .ppg-sb .nm{font-size:16u} .ppg-sb .nm small{display:none} .ppg-sb .g{font-size:15u;min-width:17u;height:17u;display:grid;place-items:center;color:#5b3a2b !important;--hh:badge gold;--hh-text:plain !important} .ppg-sb .n{font-size:29u;font-weight:800;min-width:25u;text-align:center} .ppg-sb .n.bump{animation:ppbump .5s ease-out}
.ppg-sb .dot{width:11u;height:11u;visibility:hidden;--hh:badge cream} .ppg-sb .dot.on{visibility:visible} .ppg-sb .mid{flex-direction:column;justify-content:center;gap:1u !important;min-width:74u;--hh:card #fffaf0 paper 8} .ppg-sb .mid b{font-size:15.5u;font-weight:800;white-space:nowrap} .ppg-sb .mid small{font-size:12.5u;color:#8f6d5b;white-space:nowrap} .ppg-sb .mid b.hot{color:#c4283f}
.ppg-rally{position:absolute;top:48u;left:0;right:0;text-align:center;font-size:15u;color:#fff;opacity:0;transition:opacity .2s;--hh-text:bare} .ppg-rally.on{opacity:1} .ppg-rally b{font-size:20u;margin-left:5u;font-weight:800;--hh-text:bare} .ppg-spin{position:absolute;right:11u;top:44%;display:flex;flex-direction:column;align-items:center;gap:3u;color:#fff;font-size:15u;opacity:0;transition:opacity .15s} .ppg-spin.on{opacity:1} .ppg-spin *{--hh-text:bare} .ppg-spin i{width:20u;height:20u} .ppg-spin.top i{--hh-v:-90;--hh:arrow orange} .ppg-spin.back i{--hh-v:90;--hh:arrow #5fa8ff} .ppg-spin.flat i{--hh-v:0;--hh:arrow cream}
.ppg-flash{position:absolute;left:0;right:0;bottom:62u;text-align:center;opacity:0;color:#fff} .ppg-flash.on{animation:ppflash .9s ease-out forwards} .ppg-flash *{--hh-text:bare} .ppg-flash b{display:block;font-size:25u;font-weight:800} .ppg-flash small{display:block;font-size:15u;margin-top:3u} .ppg-flash.q-PERFECT b{color:#b9f08a} .ppg-flash.q-GOOD b{color:#ffe08a} .ppg-flash:is(.q-EARLY,.q-LATE,.q-EDGE) b{color:#ffc08a} .ppg-flash.q-MISS b{color:#ff9aa0}
.ppg-ban{position:absolute;left:0;right:0;top:26%;text-align:center;opacity:0;transition:opacity .2s;color:#fff} .ppg-ban.on{opacity:1} .ppg-ban.pop{animation:pppop .35s ease-out} .ppg-ban *{--hh-text:bare} .ppg-ban b{display:block;font-size:43u;font-weight:800} .ppg-ban small{display:block;font-size:18u;margin-top:7u} .ppg-ban.player b{color:#ffcf9a} .ppg-ban.rival b{color:#a8ccff}
.ppg-hint{position:absolute;bottom:8u;left:0;right:0;display:flex;gap:2u 13u;flex-wrap:wrap;justify-content:center;color:#fff;font-size:14.5u} .ppg-hint span{white-space:nowrap;--hh-text:bare} .ppg-hint .tb-key{--hh-text:plain}
.ppg-card{--u:var(--u0);position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:max-content;min-width:230u;max-width:min(360u,94vw);padding:17u 26u 18u;text-align:center;opacity:0;transition:opacity .2s;--hh:sheet teal stars 0} .ppg-card.on{opacity:1} .ppg-card h2{margin:0;font-size:26u;font-weight:800;color:#d1335b} .ppg-card .sub{font-size:15.5u;line-height:1.1;color:#8f6d5b;margin-top:5u} .ppg-card ul{list-style:none;padding:0;margin:8u 0 3u;font-size:14.5u;line-height:1.4} .ppg-card .pick{display:flex;gap:6u;justify-content:center;margin:9u 0 2u} .ppg-card .pick span{padding:5u 10u 9u;--hh:btn #f3dfb6 7} .ppg-card .pick span.on{color:#fff;--hh:btn teal 7 | chosen gold 7} .ppg-card .ch{display:flex;gap:12u;justify-content:center;margin-top:10u} .ppg-vig{display:none}
@keyframes ppbump{from{transform:translateY(-8u)}} @keyframes pppop{from{transform:translateY(14u);opacity:0}} @keyframes ppflash{0%{opacity:0;transform:translateY(5u)}15%{opacity:1;transform:none}70%{opacity:1}100%{opacity:0;transform:translateY(-6u)}}
`;
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const esc = (s) => String(s).replace(/[&<>]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[ch]);
const gt = (s) => { try { return glyphText(esc(s)).replace('{lmb}', () => codeHTML('Mouse0', { size: 'inline' })).replace('{rmb}', () => codeHTML('Mouse2', { size: 'inline' })); } catch (e) { return esc(s); } };

export class PingPongHud {
  constructor() {
    if (typeof document === 'undefined' || document.__qaStub) { this.root = null; return; }
    if (!document.getElementById('ppg-style')) { const s = el('style'); s.id = 'ppg-style'; s.textContent = units(CSS); document.head.appendChild(s); }
    const root = this.root = el('div', 'ppg');
    this.vig = el('div', 'ppg-vig');
    const sb = el('div', 'ppg-sb'), me = el('div', 'me'), op = el('div', 'op'), mid = el('div', 'mid');
    this.meNm = el('div', 'nm'); this.opNm = el('div', 'nm');
    this.meG = el('span', 'g', '0'); this.opG = el('span', 'g', '0'); this.meN = el('span', 'n', '0'); this.opN = el('span', 'n', '0');
    this.meDot = el('i', 'dot'); this.opDot = el('i', 'dot');
    me.append(this.meNm, this.meG, this.meN, this.meDot); op.append(this.opNm, this.opG, this.opN, this.opDot);
    this.call = el('b'); this.sub = el('small'); mid.append(this.call, this.sub); sb.append(me, mid, op);
    this.rally = el('div', 'ppg-rally'); this.rallyN = el('b', '', '0'); this.rally.append('Rally', this.rallyN);
    this.spin = el('div', 'ppg-spin'); this.spinI = el('i'); this.spinL = el('span'); this.spin.append(this.spinI, this.spinL);
    this.fl = el('div', 'ppg-flash'); this.flB = el('b'); this.flS = el('small'); this.fl.append(this.flB, this.flS);
    this.ban = el('div', 'ppg-ban'); this.banB = el('b'); this.banS = el('small'); this.ban.append(this.banB, this.banS);
    this.hint = el('div', 'ppg-hint');
    this.cardEl = el('div', 'ppg-card');
    root.append(this.vig, sb, this.rally, this.spin, this.fl, this.ban, this.hint, this.cardEl);
    (document.getElementById('ui') || document.body).appendChild(root); this.drawn = mirror(root, { hud: true });
    this.sig = ''; this.hintSig = ''; this.last = { me: -1, op: -1, rally: -1 }; this.banT = 0; this.cardSig = '';
    requestAnimationFrame?.(() => this.vig?.classList.add('on'));
  }
  update(s, dt = 0.016) {
    if (!this.root || !s) return;
    const st = s.status || {};
    const call = s.over ? 'Final' : st.matchPoint ? 'Match point' : st.gamePoint ? 'Game point' : st.deuce ? 'Deuce' : `Game ${s.gameNo}`;
    const sub = `To ${s.points}`;
    const sig = [s.you, s.rival, s.rivalSub, s.pts.player, s.pts.rival, s.games.player, s.games.rival, s.server, call, sub].join('|');
    if (sig !== this.sig) {
      this.sig = sig;
      this.meNm.innerHTML = `${esc(s.you)}<small>${esc(s.youSub || '')}</small>`; this.opNm.innerHTML = `${esc(s.rival)}<small>${esc(s.rivalSub || '')}</small>`;
      this.meN.textContent = s.pts.player; this.opN.textContent = s.pts.rival; this.meG.textContent = s.games.player; this.opG.textContent = s.games.rival;
      this.meG.style.display = this.opG.style.display = s.bestOf > 1 ? '' : 'none';
      this.call.textContent = call; this.call.className = st.matchPoint || st.gamePoint || st.deuce ? 'hot' : ''; this.sub.textContent = sub;
      this.meDot.classList.toggle('on', s.server === 'player'); this.opDot.classList.toggle('on', s.server === 'rival');
      if (s.pts.player !== this.last.me && this.last.me >= 0) bump(this.meN); if (s.pts.rival !== this.last.op && this.last.op >= 0) bump(this.opN);
      this.last.me = s.pts.player; this.last.op = s.pts.rival;
    }
    if (s.rally !== this.last.rally) {
      this.rally.classList.toggle('on', s.rally >= 2); this.rallyN.textContent = s.rally;
      if (s.rally > this.last.rally) { this.rally.classList.remove('pop'); void this.rally.offsetWidth; this.rally.classList.add('pop'); }
      this.last.rally = s.rally;
    }
    const sp = s.spin; this.spin.className = 'ppg-spin' + (sp ? ' on ' + sp.kind : '');
    if (sp) this.spinL.textContent = sp.kind === 'top' ? 'Topspin' : sp.kind === 'back' ? 'Backspin' : 'Flat';
    const hs = (s.hints || []).join('\n');
    if (hs !== this.hintSig) { this.hintSig = hs; this.hint.innerHTML = (s.hints || []).map((h) => `<span>${gt(h)}</span>`).join(''); }
    if (this.banT > 0 && (this.banT -= dt) <= 0) this.ban.className = 'ppg-ban';
  }
  flash(label, kind = '') {
    if (!this.root) return;
    const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1).toLowerCase() : ''); this.flB.textContent = cap(String(label)); this.flS.textContent = cap(String(kind || ''));
    this.fl.className = 'ppg-flash'; void this.fl.offsetWidth; this.fl.className = 'ppg-flash on q-' + label;
  }
  banner(text, sub = '', side = '', t = 1.6) {
    if (!this.root) return;
    this.banB.textContent = text; this.banS.textContent = sub; this.banT = t;
    this.ban.className = 'ppg-ban on' + (side ? ' ' + side : ''); void this.ban.offsetWidth; this.ban.classList.add('pop');
  }
  // c = {title, sub, lines:[], pick:{options:[label], index}, choices:[template]}
  card(c) {
    if (!this.root) return;
    const sig = c ? JSON.stringify(c) : '';
    if (sig === this.cardSig) return; this.cardSig = sig;
    if (!c) { this.cardEl.className = 'ppg-card'; return; }
    this.cardEl.innerHTML = `<h2>${esc(c.title)}</h2>${c.sub ? `<div class="sub">${esc(c.sub)}</div>` : ''}`
      + (c.pick ? `<div class="pick">${c.pick.options.map((o, i) => `<span class="${i === c.pick.index ? 'on' : ''}">${esc(o)}</span>`).join('')}</div>` : '')
      + (c.lines?.length ? `<ul>${c.lines.map((l) => `<li>${gt(l)}</li>`).join('')}</ul>` : '')
      + (c.choices?.length ? `<div class="ch">${c.choices.map((h) => `<span>${gt(h)}</span>`).join('')}</div>` : '');
    this.cardEl.className = 'ppg-card on';
  }
  dispose() { this.drawn?.stop(); this.root?.remove(); this.root = null; }
}
function bump(n) { n.classList.remove('bump'); void n.offsetWidth; n.classList.add('bump'); }
