// W3-09 Challenge kit HUD: course timer + medal target (top centre, stacked by HudLayout), split flash, 3-2-1 countdown,
// challenge bar (bell / ring / hoop timers) and the results card. Key hints only through the glyph helpers (both control
// modes, rebinding). Inert without a DOM (node tests): every method is a no-op.
import { mirror, units } from '../../ui/handheld/mirror.js';
import { glyphHTML } from '../../input/glyphs.js';
import { HudLayout } from '../../ui/hud/layout.js';
import { fmtT } from './parts.js';

const hasDom = () => typeof document !== 'undefined' && !!document.createElement && !document.__qaStub && !!document.body;
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const MC = { maker: '#76ffe8', gold: '#ffcf3a', silver: '#d8e0ea', bronze: '#d08a4a' };
const CSS = `
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.ch-all{position:fixed;inset:0;pointer-events:none;z-index:30;color:#5b3a2b;font-size:15u} .ch-hud{position:absolute;left:0;right:0;top:var(--hz-chtimer,64px);width:max-content;margin:0 auto;display:flex;flex-direction:column;align-items:center;gap:4u} .ch-timer{display:flex;align-items:center;gap:8u;padding:4u 11u 8u;--hh:card #fffaf0 paper 9} .ch-timer .t{font-size:21u;font-weight:800;min-width:64u;text-align:center} .ch-timer .m{display:flex;align-items:center;gap:4u} .ch-timer .x{color:#8f6d5b;font-size:14u}
.ch-dot{width:15u;height:15u;display:inline-block;--hh:badge bg} .ch-split{font-size:16u;color:#fff;opacity:0;transition:opacity .2s;--hh-text:bare} .ch-split.on{opacity:1} .ch-split.ahead{color:#b9f08a} .ch-split.behind{color:#ff9aa0} .ch-chal{display:none;align-items:center;gap:7u;padding:4u 10u 8u;--hh:card #fffaf0 paper 8} .ch-chal.on{display:flex} .ch-chal .bar{width:72u;height:9u;--hh:sunk #ecd8ae 5} .ch-chal .bar i{display:block;height:100%;--hh:plain leaf 5} .ch-chal.ok{color:#2c7a2a} .ch-chal.bad{color:#c4283f}
.ch-count{position:absolute;left:0;right:0;top:27%;text-align:center;font-size:86u;font-weight:800;color:#fff;opacity:0;--hh-text:bare} .ch-count.pop{animation:chpop .9s ease-out} @keyframes chpop{0%{opacity:0;transform:translateY(-14u)}15%{opacity:1;transform:none}80%{opacity:1}100%{opacity:0;transform:translateY(8u)}}
.ch-res{--u:var(--u0);position:absolute;left:0;right:0;top:15%;width:max-content;min-width:180u;max-width:300u;margin:0 auto;padding:16u 26u 17u;text-align:center;opacity:0;transition:opacity .2s;--hh:sheet teal stars 0} .ch-res.on{opacity:1} .ch-res h3{margin:0 0 5u;font-size:18u;font-weight:800} .ch-res .v{font-size:36u;font-weight:800;color:#d1335b} .ch-res .medal{display:inline-flex;align-items:center;gap:7u;margin:6u 0;font-size:18u} .ch-res .medal .ch-dot{width:24u;height:24u} .ch-res .nb{color:#c4283f;font-size:17u;font-weight:800} .ch-res .sub{font-size:14u;line-height:1.1;color:#8f6d5b;margin-top:4u} .ch-res .hint{margin-top:8u;font-size:15u;display:flex;gap:5u;align-items:center;justify-content:center} .ch-res.fail .v{font-size:25u;color:#c4283f}`;

export function createChallengeUi(K) {
  if (!hasDom()) return { start() {}, splitFlash() {}, countdown() {}, challenge() {}, results() {}, failed() {}, frame() {}, hide() {}, dispose() {} };
  if (!document.querySelector('style[data-tb="ch-kit"]')) { const st = document.createElement('style'); st.dataset.tb = 'ch-kit'; st.textContent = units(CSS); document.head.append(st); }
  const host = document.querySelector('.hud') || document.body;
  const all = document.createElement('div'); all.className = 'ch-all'; host.append(all); const drawn = mirror(all, { hud: true }), el = document.createElement('div'); el.className = 'ch-hud'; el.style.display = 'none';
  el.innerHTML = '<div class="ch-timer"><span class="t">0:00.00</span><span class="m"></span></div><div class="ch-split"></div><div class="ch-chal"><span class="l"></span><span class="bar"><i></i></span><span class="n"></span></div>';
  all.append(el);
  const count = document.createElement('div'); count.className = 'ch-count'; all.append(count);
  const res = document.createElement('div'); res.className = 'ch-res'; all.append(res);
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
      res.innerHTML = `<h3>${c.name || 'Course'} clear!</h3><div class="v">${c.fmt(r.value)}</div>`
        + (r.medal ? `<div class="medal">${medalChip(r.medal, cap(r.medal))}</div>` : '')
        + (r.newBest ? '<div class="nb">New best!</div>' : `<div class="sub">Best ${c.fmt(c.record.best)}</div>`)
        + (r.improvement ? '<div class="sub">Try section ' + r.improvement.section + ' again · ' + fmtT(r.improvement.gap) + ' off your fastest</div>' : '')
        + (c.record.top?.length ? '<div class="sub">Best five · ' + c.record.top.map(v => c.fmt(v)).join(' · ') + '</div>' : '')
        + (nxt ? `<div class="sub">${cap(nxt[0])}: ${c.fmt(nxt[1])}</div>` : '') + (c.clear === 'nohit' || r.hits === 0 ? '' : `<div class="sub">${r.hits} hit${r.hits === 1 ? '' : 's'}</div>`) + retryHint();
      resT = 7; el.style.display = '';
    },
    failed(c, reason) { res.className = 'ch-res on fail'; res.innerHTML = `<h3>${c.name || 'Course'}</h3><div class="v">${reason || 'Run failed'}</div>${retryHint()}`; resT = 6; },
    frame(dt) {
      // countdown digits follow the course with an active countdown
      const cd = K.courses.all().find((x) => x.state === 'countdown');
      if (cd) { const n = 3 - Math.floor(cd.countT); if (n !== ui._cd) { ui._cd = n; count.textContent = String(n); count.classList.remove('pop'); void count.offsetWidth; count.classList.add('pop'); } }
      else if (ui._cd > 0) { const run = K.courses.all().find((x) => x.state === 'running'); ui._cd = 0; if (run) { count.textContent = 'Go!'; count.classList.remove('pop'); void count.offsetWidth; count.classList.add('pop'); } }
      if (!C) C = K.courses.all().find((x) => x.state === 'running') || null;
      if (C) {
        const t = C.unit === 'seconds' ? fmtT(C.time) : C.unit === 'jumps' ? C.jumps + ' jumps' : C.score + ' pts'; if (t !== lastT) { tEl.textContent = t; lastT = t; }
        const m = C.medals(), v = C.value(), have = C.state === 'running' ? C.medalFor(v) : C.result?.medal;
        const tgt = C.higher ? ['bronze', 'silver', 'gold', 'maker'].find((k) => v < m[k]) : have; const ms = tgt ? tgt + '|' + m[tgt] : 'none';
        if (ms !== lastM) { lastM = ms; mEl.innerHTML = tgt ? medalChip(tgt, C.fmt(m[tgt])) : C.higher && have ? medalChip(have, cap(have)) : '<span class="x">No medal</span>'; }
        if (C.state === 'idle') el.style.display = 'none'; else el.style.display = '';
      }
      if (splitT > 0) { splitT -= dt; if (splitT <= 0) sEl.classList.remove('on'); }
      if (chalT > 0) { chalT -= dt; if (chalT <= 0) cEl.classList.remove('on'); }
      if (resT > 0) { resT -= dt; if (resT <= 0) res.classList.remove('on'); }
    },
    hide() { el.style.display = 'none'; res.classList.remove('on'); },
    dispose() { try { unreg(); } catch (e) { /* ignore */ } drawn.stop(); all.remove(); },
  };
  return ui;
}
