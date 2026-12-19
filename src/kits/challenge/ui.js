// W3-09 Challenge kit HUD: course timer + medal target (top centre, stacked by HudLayout), split flash, 3-2-1 countdown,
// challenge bar (bell / ring / hoop timers) and the results card. Key hints only through the glyph helpers (both control
// modes, rebinding). Inert without a DOM (node tests): every method is a no-op.
import { glyphHTML } from '../../input/glyphs.js';
import { HudLayout } from '../../ui/hud/layout.js';
import { fmtT } from './parts.js';

const hasDom = () => typeof document !== 'undefined' && !!document.createElement && !document.__qaStub && !!document.body;
const MC = { maker: '#76ffe8', gold: '#ffcf3a', silver: '#d8e0ea', bronze: '#d08a4a' };
const CSS = `
.ch-hud { position: fixed; left: 50%; top: var(--hz-chtimer, 64px); transform: translateX(-50%); z-index: 30; pointer-events: none; display: flex; flex-direction: column; align-items: center; gap: 6px; font: 800 16px var(--font, system-ui, sans-serif); color: #fff; }
.ch-timer { display: flex; align-items: center; gap: 10px; padding: 6px 14px; border-radius: 999px; background: rgba(30,34,60,.72); box-shadow: 0 4px 14px rgba(0,0,0,.25); }
.ch-timer .t { font: 900 24px var(--font, system-ui); font-variant-numeric: tabular-nums; min-width: 98px; text-align: center; letter-spacing: .5px; }
.ch-timer .m { display: flex; align-items: center; gap: 6px; font-size: 13px; opacity: .92; }
.ch-dot { width: 12px; height: 12px; border-radius: 50%; display: inline-block; box-shadow: inset 0 -2px 0 rgba(0,0,0,.25); }
.ch-timer .x { font-size: 12px; opacity: .8; }
.ch-split { padding: 3px 12px; border-radius: 999px; background: rgba(30,34,60,.72); font-size: 15px; font-variant-numeric: tabular-nums; opacity: 0; transition: opacity .2s; }
.ch-split.on { opacity: 1; } .ch-split.ahead { color: #7dff9a; } .ch-split.behind { color: #ff8a8a; }
.ch-chal { display: none; align-items: center; gap: 8px; padding: 4px 12px; border-radius: 12px; background: rgba(30,34,60,.72); font-size: 13px; }
.ch-chal.on { display: flex; } .ch-chal .bar { width: 120px; height: 8px; border-radius: 4px; background: rgba(255,255,255,.2); overflow: hidden; } .ch-chal .bar i { display: block; height: 100%; background: #52d06a; }
.ch-chal.ok { color: #7dff9a; } .ch-chal.bad { color: #ff8a8a; }
.ch-count { position: fixed; left: 50%; top: 38%; transform: translate(-50%,-50%); z-index: 31; pointer-events: none; font: 900 120px var(--font, system-ui); color: #fff; text-shadow: 0 6px 0 rgba(30,34,60,.6), 0 0 30px rgba(255,200,60,.5); opacity: 0; }
.ch-count.pop { animation: chpop .9s ease-out; } @keyframes chpop { 0% { opacity: 0; transform: translate(-50%,-50%) scale(1.8); } 15% { opacity: 1; transform: translate(-50%,-50%) scale(1); } 80% { opacity: 1; } 100% { opacity: 0; transform: translate(-50%,-50%) scale(.85); } }
.ch-res { position: fixed; left: 50%; top: 18%; transform: translateX(-50%) scale(.9); z-index: 32; pointer-events: none; min-width: 300px; padding: 16px 22px 14px; border-radius: 18px; background: rgba(30,34,60,.9); color: #fff; text-align: center; opacity: 0; transition: opacity .2s, transform .25s cubic-bezier(.3,1.6,.5,1); box-shadow: 0 10px 30px rgba(0,0,0,.35); font: 800 15px var(--font, system-ui); }
.ch-res.on { opacity: 1; transform: translateX(-50%) scale(1); }
.ch-res h3 { margin: 0 0 6px; font-size: 15px; letter-spacing: 1px; opacity: .85; } .ch-res .v { font: 900 40px var(--font, system-ui); font-variant-numeric: tabular-nums; }
.ch-res .medal { display: inline-flex; align-items: center; gap: 8px; margin: 6px 0; font-size: 18px; text-transform: uppercase; }
.ch-res .medal .ch-dot { width: 22px; height: 22px; } .ch-res .nb { color: #ffd84a; } .ch-res .sub { font-size: 13px; opacity: .85; margin-top: 4px; }
.ch-res .hint { margin-top: 10px; font-size: 13px; display: flex; gap: 6px; align-items: center; justify-content: center; opacity: .9; }
.ch-res.fail .v { font-size: 28px; color: #ff8a8a; }`;

export function createChallengeUi(K) {
  if (!hasDom()) return { start() {}, splitFlash() {}, countdown() {}, challenge() {}, results() {}, failed() {}, frame() {}, hide() {}, dispose() {} };
  if (!document.querySelector('style[data-tb="ch-kit"]')) { const st = document.createElement('style'); st.dataset.tb = 'ch-kit'; st.textContent = CSS; document.head.append(st); }
  const host = document.querySelector('.hud') || document.body;
  const el = document.createElement('div'); el.className = 'ch-hud'; el.style.display = 'none';
  el.innerHTML = '<div class="ch-timer"><span class="t">0:00.00</span><span class="m"></span></div><div class="ch-split"></div><div class="ch-chal"><span class="l"></span><span class="bar"><i></i></span><span class="n"></span></div>';
  host.append(el);
  const count = document.createElement('div'); count.className = 'ch-count'; host.append(count);
  const res = document.createElement('div'); res.className = 'ch-res'; host.append(res);
  const unreg = HudLayout.register?.('tc', 'chtimer', '.ch-hud') || (() => {});
  const q = (s) => el.querySelector(s); const tEl = q('.t'), mEl = q('.m'), sEl = q('.ch-split'), cEl = q('.ch-chal');
  let C = null, splitT = 0, chalT = 0, resT = 0, chalId = null, lastT = '', lastM = '';
  const retryHint = () => `<div class="hint">${glyphHTML('respawn', { context: 'global', size: 'inline', noUnboundNote: true })}<span>Retry</span></div>`;
  const medalChip = (k, v) => `<span class="ch-dot" style="background:${MC[k]}"></span>${v}`;
  const ui = {
    start(c) { C = c; el.style.display = ''; res.classList.remove('on'); resT = 0; lastM = ''; },
    splitFlash(t, d, leg) { sEl.textContent = 'Split ' + fmtT(t)
        + (d == null ? '' : '  ' + (d < 0 ? '−' : '+') + fmtT(Math.abs(d)))
        + (leg ? '  ·  Section ' + fmtT(leg.time) + (leg.delta < -.01 ? '  ★' : '') : ''); sEl.className = 'ch-split on' + (d == null ? '' : d <= 0 ? ' ahead' : ' behind'); splitT = 2.2; },
    countdown() { ui._cd = -1; },
    challenge(o) {
      if (o.done) { if (chalId !== o.id) return; cEl.className = 'ch-chal on ' + (o.ok ? 'ok' : 'bad'); cEl.querySelector('.l').textContent = o.ok ? 'Clear!' : 'Missed'; chalT = 1.6; chalId = null; return; }
      chalId = o.id; chalT = 0.5; cEl.className = 'ch-chal on'; cEl.querySelector('.l').textContent = o.label + ' ' + Math.max(0, o.left).toFixed(1) + 's';
      cEl.querySelector('.bar i').style.width = Math.max(0, Math.min(100, (100 * o.left) / Math.max(0.01, o.total))) + '%'; cEl.querySelector('.n').textContent = o.got + ' / ' + o.of;
    },
    results(c) {
      const r = c.result, m = c.medals(), nxt = r.medal === 'maker' ? null : r.medal === 'gold' ? (m.maker ? ['maker', m.maker] : null) : r.medal === 'silver' ? ['gold', m.gold] : r.medal === 'bronze' ? ['silver', m.silver] : ['bronze', m.bronze];
      res.className = 'ch-res on';
      res.innerHTML = `<h3>${(c.name || 'COURSE').toUpperCase()} CLEAR</h3><div class="v">${c.fmt(r.value)}</div>`
        + (r.medal ? `<div class="medal">${medalChip(r.medal, r.medal)}</div>` : '<div class="medal" style="opacity:.7">no medal</div>')
        + (r.newBest ? '<div class="nb">New best!</div>' : `<div class="sub">Best ${c.fmt(c.record.best)}</div>`)
        + (r.improvement ? '<div class="sub">Try section ' + r.improvement.section + ' again · ' + fmtT(r.improvement.gap) + ' off your fastest</div>' : '')
        + (c.record.top?.length ? '<div class="sub">Best five · ' + c.record.top.map(v => c.fmt(v)).join(' · ') + '</div>' : '')
        + (nxt ? `<div class="sub">${nxt[0]}: ${c.fmt(nxt[1])}</div>` : '') + (c.clear === 'nohit' || r.hits === 0 ? '' : `<div class="sub">${r.hits} hit${r.hits === 1 ? '' : 's'}</div>`) + retryHint();
      resT = 7; el.style.display = '';
    },
    failed(c, reason) { res.className = 'ch-res on fail'; res.innerHTML = `<h3>${(c.name || 'COURSE').toUpperCase()}</h3><div class="v">${reason || 'Run failed'}</div>${retryHint()}`; resT = 6; },
    frame(dt) {
      // countdown digits follow the course with an active countdown
      const cd = K.courses.all().find((x) => x.state === 'countdown');
      if (cd) { const n = 3 - Math.floor(cd.countT); if (n !== ui._cd) { ui._cd = n; count.textContent = String(n); count.classList.remove('pop'); void count.offsetWidth; count.classList.add('pop'); } }
      else if (ui._cd > 0) { const run = K.courses.all().find((x) => x.state === 'running'); ui._cd = 0; if (run) { count.textContent = 'GO!'; count.classList.remove('pop'); void count.offsetWidth; count.classList.add('pop'); } }
      if (!C) C = K.courses.all().find((x) => x.state === 'running') || null;
      if (C) {
        const t = C.unit === 'seconds' ? fmtT(C.time) : C.unit === 'jumps' ? C.jumps + ' jumps' : C.score + ' pts'; if (t !== lastT) { tEl.textContent = t; lastT = t; }
        const m = C.medals(), v = C.value(), have = C.state === 'running' ? C.medalFor(v) : C.result?.medal;
        const tgt = C.higher ? ['bronze', 'silver', 'gold', 'maker'].find((k) => v < m[k]) : have; const ms = tgt ? tgt + '|' + m[tgt] : 'none';
        if (ms !== lastM) { lastM = ms; mEl.innerHTML = tgt ? medalChip(tgt, C.fmt(m[tgt])) : C.higher && have ? medalChip(have, have.toUpperCase()) : '<span class="x">no medal</span>'; }
        if (C.state === 'idle') el.style.display = 'none'; else el.style.display = '';
      }
      if (splitT > 0) { splitT -= dt; if (splitT <= 0) sEl.classList.remove('on'); }
      if (chalT > 0) { chalT -= dt; if (chalT <= 0) cEl.classList.remove('on'); }
      if (resT > 0) { resT -= dt; if (resT <= 0) res.classList.remove('on'); }
    },
    hide() { el.style.display = 'none'; res.classList.remove('on'); },
    dispose() { try { unreg(); } catch (e) { /* ignore */ } el.remove(); count.remove(); res.remove(); },
  };
  return ui;
}
