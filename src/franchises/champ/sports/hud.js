// champ sports league: the minigame HUD (DOM, one per open minigame). Scoreboard (you vs the rival, tier, extra line), a centre
// banner (GOAL! / SAVE! / ...), a meter (power / weight needle with its sweet zone), a hint bar with {action} key tokens, and the
// intro / result card (title, lines, a picker, choices). Nothing here touches the game state.
//   const h = new SportsHud(); h.board({...}); h.banner(text, sub, side, secs); h.meter({label, value, zone:[a,b], show});
//   h.hints([...]); h.card({title, sub, lines, pick:{options, index}, choices} | null); h.frame(dt); h.dispose()
import { glyphText } from '../../../input/glyphs.js';

const CSS = `
.csp { position:absolute; inset:0; pointer-events:none; font-family:var(--font, system-ui, sans-serif); color:#fff; z-index:40; }
.csp .sb { position:absolute; top:118px; left:50%; transform:translateX(-50%); display:flex; align-items:stretch; gap:0; border-radius:16px; overflow:hidden; box-shadow:0 0 0 3px #ffc61a, 0 6px 18px rgba(0,0,0,.35); }
.csp .sb > div { padding:6px 14px; display:flex; flex-direction:column; align-items:center; justify-content:center; min-width:120px; }
.csp .sb .me { background:linear-gradient(180deg,#e0453a,#a72a22); } .csp .sb .them { background:linear-gradient(180deg,#2d3c8a,#1b2455); }
.csp .sb .mid { background:#14182e; min-width:110px; } .csp .sb b { font:900 15px var(--font, system-ui); letter-spacing:.5px; } .csp .sb small { font:800 11px var(--font, system-ui); opacity:.8; }
.csp .sb .pts { font:900 34px var(--font, system-ui); line-height:1; letter-spacing:2px; } .csp .sb .ex { font:800 11px var(--font, system-ui); opacity:.85; margin-top:2px; }
.csp .bn { position:absolute; top:34%; left:50%; transform:translate(-50%,-50%) scale(.6); opacity:0; transition:opacity .18s, transform .25s cubic-bezier(.3,1.6,.5,1); text-align:center; text-shadow:0 4px 0 rgba(0,0,0,.35); }
.csp .bn.on { opacity:1; transform:translate(-50%,-50%) scale(1); } .csp .bn b { display:block; font:900 64px var(--font, system-ui); letter-spacing:2px; } .csp .bn small { font:800 18px var(--font, system-ui); }
.csp .mt { position:absolute; left:50%; bottom:118px; transform:translateX(-50%); width:360px; display:none; } .csp .mt.on { display:block; }
.csp .mt .lb { font:900 13px var(--font, system-ui); letter-spacing:1px; text-align:center; margin-bottom:4px; text-shadow:0 2px 0 rgba(0,0,0,.4); }
.csp .mt .bar { position:relative; height:20px; border-radius:10px; background:#14182ecc; box-shadow:0 0 0 3px #fff; overflow:hidden; }
.csp .mt .zone { position:absolute; top:0; bottom:0; background:linear-gradient(90deg,#3fc75a,#9dff6a); opacity:.85; } .csp .mt .hot { position:absolute; top:0; bottom:0; right:0; background:linear-gradient(90deg,transparent,#ff5040); opacity:.7; }
.csp .mt .nd { position:absolute; top:-4px; bottom:-4px; width:6px; margin-left:-3px; background:#ffe14d; border-radius:3px; box-shadow:0 0 0 2px #000a; }
.csp .ht { position:absolute; left:50%; bottom:22px; transform:translateX(-50%); display:flex; gap:10px; flex-wrap:wrap; justify-content:center; max-width:92%; }
.csp .ht span { background:rgba(20,24,46,.82); padding:5px 11px; border-radius:12px; font:800 13px var(--font, system-ui); box-shadow:0 0 0 2px rgba(255,255,255,.16); white-space:nowrap; }
.csp .cd { position:absolute; left:50%; top:50%; transform:translate(-50%,-50%); width:min(520px,92%); padding:20px 24px 18px; border-radius:22px; background:linear-gradient(180deg,rgba(31,107,44,.96),rgba(18,64,28,.96)); box-shadow:0 0 0 4px #ffc61a, 0 12px 32px rgba(0,0,0,.45); text-align:center; display:none; pointer-events:none; }
.csp .cd.on { display:block; } .csp .cd h2 { margin:0; font:900 30px var(--font, system-ui); letter-spacing:1px; } .csp .cd .sub { font:800 14px var(--font, system-ui); opacity:.9; margin:4px 0 12px; }
.csp .cd ul { list-style:none; margin:0 0 12px; padding:0; text-align:left; } .csp .cd li { font:700 14px var(--font, system-ui); margin:5px 0; padding-left:18px; position:relative; } .csp .cd li:before { content:''; position:absolute; left:2px; top:6px; width:8px; height:8px; border-radius:50%; background:#ffc61a; }
.csp .cd .pk { display:flex; gap:8px; justify-content:center; margin:6px 0 12px; } .csp .cd .pk span { padding:6px 12px; border-radius:12px; background:rgba(0,0,0,.3); font:900 14px var(--font, system-ui); } .csp .cd .pk span.sel { background:#ffc61a; color:#1a1a1a; }
.csp .cd .ch { display:flex; gap:14px; justify-content:center; font:900 15px var(--font, system-ui); }
`;
const esc = (s) => String(s ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const tok = (s) => { try { return glyphText(String(s ?? '')); } catch (e) { return esc(s); } };

export class SportsHud {
  constructor() {
    if (typeof document === 'undefined' || document.__qaStub) { this.root = null; return; }
    if (!document.getElementById('csp-style')) { const s = document.createElement('style'); s.id = 'csp-style'; s.textContent = CSS; document.head.appendChild(s); }
    const r = this.root = document.createElement('div'); r.className = 'csp';
    r.innerHTML = '<div class="sb"><div class="me"><b data-k="you">YOU</b><span class="pts" data-k="mp">0</span><small data-k="ms"></small></div><div class="mid"><b data-k="title">MATCH</b><small data-k="mid"></small><span class="ex" data-k="ex"></span></div><div class="them"><b data-k="riv">RIVAL</b><span class="pts" data-k="rp">0</span><small data-k="rs"></small></div></div>'
      + '<div class="bn"><b data-k="bt"></b><small data-k="bs"></small></div>'
      + '<div class="mt"><div class="lb" data-k="ml"></div><div class="bar"><div class="zone"></div><div class="hot"></div><div class="nd"></div></div></div>'
      + '<div class="ht"></div><div class="cd"></div>';
    (document.getElementById('ui') || document.body).appendChild(r);
    this.q = (k) => r.querySelector(`[data-k="${k}"]`); this.bn = r.querySelector('.bn'); this.mt = r.querySelector('.mt'); this.ht = r.querySelector('.ht'); this.cd = r.querySelector('.cd');
    this.bnT = 0; this.sig = {};
  }
  _set(k, v, html = false) { if (!this.root || this.sig[k] === v) return; this.sig[k] = v; const el = this.q(k); if (el) { if (html) el.innerHTML = v; else el.textContent = v; } }
  board(o) { if (!this.root) return; this._set('you', o.you || 'YOU'); this._set('riv', o.rival || 'RIVAL'); this._set('mp', String(o.mine ?? 0)); this._set('rp', String(o.theirs ?? 0)); this._set('ms', o.mineSub || ''); this._set('rs', o.theirSub || ''); this._set('title', o.title || ''); this._set('mid', o.mid || ''); this._set('ex', o.extra || ''); }
  banner(text, sub = '', side = '', secs = 1.4) { if (!this.root) return; this.q('bt').textContent = text; this.q('bs').textContent = sub; this.q('bt').style.color = side === 'player' ? '#ffe14d' : side === 'rival' ? '#9fb4ff' : '#fff'; this.bn.classList.add('on'); this.bnT = secs; }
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
  dispose() { this.root?.remove(); this.root = null; }
}
