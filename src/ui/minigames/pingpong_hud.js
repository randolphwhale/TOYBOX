// fx_pingpong: the table-tennis minigame HUD (DOM, self-mounting under #ui; no-op headless).
//   const h = new PingPongHud(); h.update(s) each frame with
//     s = { you, rival, rivalSub, pts:{player,rival}, games:{player,rival}, server, gameNo, bestOf, points, status:{deuce, gamePoint, matchPoint},
//           rally, hint (glyph template), spin: null | {kind:'top'|'back'|'flat', amount}, scheme }
//   h.flash(label, kind)  hit-quality popup (PERFECT / GOOD / EARLY / LATE / EDGE + the stroke name)
//   h.banner(text, sub, side)  point call ; h.card({title, sub, lines, choices:[{label, key}], pick?, picked}) / h.card(null)
//   h.dispose()
import { glyphText } from '../../input/glyphs.js';

const CSS = `
body[data-ui-modal~="pingpong"] #ui > :not(.ppg), body[data-ui-modal~="pingpong"] .hud { opacity:0 !important; transition:opacity .3s; pointer-events:none !important; }
.ppg { position:absolute; inset:0; pointer-events:none; color:#fff; font-family:var(--font, system-ui, sans-serif); z-index:40; }
.ppg-sb { position:absolute; top:14px; left:50%; transform:translateX(-50%); display:flex; align-items:stretch; border-radius:16px; overflow:hidden; box-shadow:0 4px 0 rgba(0,0,0,.2); }
.ppg-sb > div { display:flex; align-items:center; gap:8px; padding:6px 12px; }
.ppg-sb .me { background:linear-gradient(180deg,#ff8a5c,#e8552f); }
.ppg-sb .op { background:linear-gradient(180deg,#5a95ff,#2f6fe6); flex-direction:row-reverse; }
.ppg-sb .nm { display:flex; flex-direction:column; line-height:1.05; font:900 14px var(--font, system-ui); }
.ppg-sb .op .nm { align-items:flex-end; }
.ppg-sb .nm small { font:800 10px var(--font, system-ui); opacity:.85; letter-spacing:.4px; text-transform:uppercase; }
.ppg-sb .g { font:900 13px/1 var(--font, system-ui); background:rgba(0,0,0,.22); border-radius:8px; padding:4px 6px; min-width:14px; text-align:center; }
.ppg-sb .n { font:900 34px/1 var(--font, system-ui); min-width:40px; text-align:center; font-variant-numeric:tabular-nums; text-shadow:0 2px 0 rgba(0,0,0,.2); }
.ppg-sb .n.bump { animation:ppbump .5s cubic-bezier(.3,1.8,.5,1); }
.ppg-sb .dot { width:10px; height:10px; border-radius:50%; background:#ffe14d; box-shadow:0 0 8px #ffe14d; visibility:hidden; }
.ppg-sb .dot.on { visibility:visible; }
.ppg-sb .mid { background:rgba(30,34,60,.9); flex-direction:column; gap:1px !important; justify-content:center; min-width:120px; padding:4px 10px !important; }
.ppg-sb .mid b { font:900 15px/1.1 var(--font, system-ui); letter-spacing:.5px; white-space:nowrap; }
.ppg-sb .mid small { font:800 10px var(--font, system-ui); opacity:.85; letter-spacing:.5px; text-transform:uppercase; white-space:nowrap; }
.ppg-sb .mid b.hot { color:#ffd23f; }
.ppg-rally { position:absolute; top:84px; left:50%; transform:translateX(-50%); font:900 13px var(--font, system-ui); letter-spacing:1px; background:rgba(30,34,60,.6); padding:3px 12px; border-radius:999px; opacity:0; transition:opacity .2s; }
.ppg-rally.on { opacity:1; }
.ppg-rally b { font-size:18px; margin-left:4px; }
.ppg-rally.pop b { display:inline-block; animation:ppbump .35s cubic-bezier(.3,1.8,.5,1); }
.ppg-spin { position:absolute; right:22px; top:50%; transform:translateY(-50%); display:flex; flex-direction:column; align-items:center; gap:4px; font:900 12px var(--font, system-ui); letter-spacing:.6px; opacity:0; transition:opacity .15s; }
.ppg-spin.on { opacity:1; }
.ppg-spin i { width:44px; height:44px; border-radius:50%; border:4px solid currentColor; border-right-color:transparent; display:block; animation:ppspin .6s linear infinite; }
.ppg-spin.back i { animation-direction:reverse; }
.ppg-spin.top { color:#ffb347; } .ppg-spin.back { color:#6fb7ff; } .ppg-spin.flat { color:#e8ecff; } .ppg-spin.flat i { animation:none; border-right-color:currentColor; }
.ppg-flash { position:absolute; left:50%; bottom:118px; transform:translateX(-50%); text-align:center; opacity:0; white-space:nowrap; }
.ppg-flash.on { animation:ppflash .9s ease-out forwards; }
.ppg-flash b { display:block; font:900 30px/1 var(--font, system-ui); text-shadow:0 3px 0 rgba(0,0,0,.3); }
.ppg-flash small { display:block; font:900 13px var(--font, system-ui); letter-spacing:1px; margin-top:2px; text-shadow:0 2px 0 rgba(0,0,0,.35); }
.ppg-flash.q-PERFECT b { color:#7dff6a; } .ppg-flash.q-GOOD b { color:#ffe14d; } .ppg-flash.q-EARLY b, .ppg-flash.q-LATE b, .ppg-flash.q-EDGE b { color:#ff9a4d; } .ppg-flash.q-MISS b { color:#ff6b6b; }
.ppg-ban { position:absolute; left:50%; top:30%; transform:translate(-50%,-50%); text-align:center; white-space:nowrap; opacity:0; transition:opacity .2s; }
.ppg-ban.on { opacity:1; }
.ppg-ban.pop { animation:pppop .45s cubic-bezier(.3,1.6,.5,1); }
.ppg-ban b { display:block; font:900 60px/1 var(--font, system-ui); text-shadow:0 5px 0 rgba(0,0,0,.25), 0 0 26px rgba(0,0,0,.2); }
.ppg-ban small { display:block; font:900 19px var(--font, system-ui); margin-top:6px; text-shadow:0 2px 0 rgba(0,0,0,.35); }
.ppg-ban.player b { color:#ffb36b; } .ppg-ban.rival b { color:#7fb0ff; }
.ppg-hint { position:absolute; bottom:14px; left:50%; transform:translateX(-50%); display:flex; gap:6px; flex-wrap:wrap; justify-content:center; max-width:94%; }
.ppg-hint span { font:800 12px var(--font, system-ui); background:rgba(30,34,60,.68); padding:4px 10px; border-radius:999px; white-space:nowrap; }
.ppg-card { position:absolute; left:50%; top:50%; transform:translate(-50%,-50%) scale(.95); min-width:380px; max-width:560px; padding:22px 28px 18px; border-radius:22px; background:linear-gradient(180deg,rgba(38,44,82,.96),rgba(22,26,52,.96)); box-shadow:0 0 0 4px rgba(255,255,255,.12), 0 18px 50px rgba(0,0,0,.45); text-align:center; opacity:0; transition:opacity .2s, transform .2s cubic-bezier(.3,1.6,.5,1); }
.ppg-card.on { opacity:1; transform:translate(-50%,-50%) scale(1); }
.ppg-card h2 { margin:0; font:900 34px/1.05 var(--font, system-ui); letter-spacing:1px; color:#ffd23f; text-shadow:0 3px 0 rgba(0,0,0,.3); }
.ppg-card .sub { font:800 15px var(--font, system-ui); opacity:.9; margin-top:6px; }
.ppg-card ul { list-style:none; padding:0; margin:12px 0 4px; font:700 13px/1.6 var(--font, system-ui); opacity:.92; }
.ppg-card .pick { display:flex; gap:8px; justify-content:center; margin:12px 0 2px; }
.ppg-card .pick span { font:900 14px var(--font, system-ui); padding:7px 12px; border-radius:12px; background:rgba(255,255,255,.08); box-shadow:inset 0 0 0 2px rgba(255,255,255,.12); }
.ppg-card .pick span.on { background:#ffd23f; color:#2a1e00; box-shadow:0 3px 0 #b88a00; }
.ppg-card .ch { display:flex; gap:12px; justify-content:center; margin-top:14px; font:800 13px var(--font, system-ui); }
.ppg-card .ch span { background:rgba(255,255,255,.1); padding:6px 12px; border-radius:999px; }
.ppg-vig { position:absolute; inset:0; background:radial-gradient(ellipse at center, transparent 55%, rgba(8,10,28,.35)); opacity:0; transition:opacity .5s; }
.ppg-vig.on { opacity:1; }
@keyframes ppbump { from { transform:scale(1.8); } }
@keyframes pppop { from { transform:translate(-50%,-50%) scale(.3); opacity:0; } }
@keyframes ppflash { 0% { opacity:0; transform:translate(-50%,8px) scale(.8); } 15% { opacity:1; transform:translate(-50%,0) scale(1.08); } 70% { opacity:1; } 100% { opacity:0; transform:translate(-50%,-10px) scale(1); } }
@keyframes ppspin { to { transform:rotate(360deg); } }
`;
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const esc = (s) => String(s).replace(/[&<>]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[ch]);
const gt = (s) => { try { return glyphText(esc(s)); } catch (e) { return esc(s); } };

export class PingPongHud {
  constructor() {
    if (typeof document === 'undefined' || document.__qaStub) { this.root = null; return; }
    if (!document.getElementById('ppg-style')) { const s = el('style'); s.id = 'ppg-style'; s.textContent = CSS; document.head.appendChild(s); }
    const root = this.root = el('div', 'ppg');
    this.vig = el('div', 'ppg-vig');
    const sb = el('div', 'ppg-sb'), me = el('div', 'me'), op = el('div', 'op'), mid = el('div', 'mid');
    this.meNm = el('div', 'nm'); this.opNm = el('div', 'nm');
    this.meG = el('span', 'g', '0'); this.opG = el('span', 'g', '0'); this.meN = el('span', 'n', '0'); this.opN = el('span', 'n', '0');
    this.meDot = el('i', 'dot'); this.opDot = el('i', 'dot');
    me.append(this.meNm, this.meG, this.meN, this.meDot); op.append(this.opNm, this.opG, this.opN, this.opDot);
    this.call = el('b'); this.sub = el('small'); mid.append(this.call, this.sub); sb.append(me, mid, op);
    this.rally = el('div', 'ppg-rally'); this.rallyN = el('b', '', '0'); this.rally.append('RALLY', this.rallyN);
    this.spin = el('div', 'ppg-spin'); this.spinI = el('i'); this.spinL = el('span'); this.spin.append(this.spinI, this.spinL);
    this.fl = el('div', 'ppg-flash'); this.flB = el('b'); this.flS = el('small'); this.fl.append(this.flB, this.flS);
    this.ban = el('div', 'ppg-ban'); this.banB = el('b'); this.banS = el('small'); this.ban.append(this.banB, this.banS);
    this.hint = el('div', 'ppg-hint');
    this.cardEl = el('div', 'ppg-card');
    root.append(this.vig, sb, this.rally, this.spin, this.fl, this.ban, this.hint, this.cardEl);
    (document.getElementById('ui') || document.body).appendChild(root);
    this.sig = ''; this.hintSig = ''; this.last = { me: -1, op: -1, rally: -1 }; this.banT = 0; this.cardSig = '';
    requestAnimationFrame?.(() => this.vig?.classList.add('on'));
  }
  update(s, dt = 0.016) {
    if (!this.root || !s) return;
    const st = s.status || {};
    const call = s.over ? 'FINAL' : st.matchPoint ? 'MATCH POINT' : st.gamePoint ? 'GAME POINT' : st.deuce ? 'DEUCE' : `GAME ${s.gameNo}`;
    const sub = `to ${s.points} · best of ${s.bestOf}`;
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
    if (sp) this.spinL.textContent = sp.kind === 'top' ? 'TOPSPIN' : sp.kind === 'back' ? 'BACKSPIN' : 'FLAT';
    const hs = (s.hints || []).join('\n');
    if (hs !== this.hintSig) { this.hintSig = hs; this.hint.innerHTML = (s.hints || []).map((h) => `<span>${gt(h)}</span>`).join(''); }
    if (this.banT > 0 && (this.banT -= dt) <= 0) this.ban.className = 'ppg-ban';
  }
  flash(label, kind = '') {
    if (!this.root) return;
    this.flB.textContent = label; this.flS.textContent = kind ? String(kind).toUpperCase() : '';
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
  dispose() { this.root?.remove(); this.root = null; }
}
function bump(n) { n.classList.remove('bump'); void n.offsetWidth; n.classList.add('bump'); }
