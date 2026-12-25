// W3-06 Cards UI: the pack-opening moment (design 2.4 juice). A foil wrapper on a table; HOLD confirm (or hold the mouse on it) to tear
// along the top - the tear itself is the progress bar; cards fan out face down, the back glows with the rarity colour before the flip;
// flip one by one (confirm / click) or all at once; NEW stamps; extras beyond the deck limit slide into the shredder for Lint.
// One press of the panel verb skips the whole ceremony. openPackUI({ctx, store, line, inPlay, onOpened(pulls), onClose}) -> overlay
import { units } from '../handheld/mirror.js';
import { overlay } from './overlay.js';
import { cardEl, cardBack, E, esc } from './style.js';
import { K } from './lib.js';
import { menuCodes } from '../hud/menunav.js';

const CSS = `
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.scp{flex:1;display:grid;grid-template-columns:138u minmax(0,1fr);gap:10u;min-height:0;padding-top:7u} .scp .shelf{overflow:auto;display:flex;flex-direction:column;gap:4u;padding:1u 13u 2u 1u} .scp .shelf h4{display:none}
.scp .pk{display:flex;align-items:center;gap:6u;padding:4u 7u 7u 6u !important;font-size:15u;text-align:left;--hh:card #fffaf0 paper 7} .scp .pk i{width:15u;height:20u;flex:none;--hh:btn var(--pc) 4} .scp .pk span{flex:1;overflow:hidden} .scp .pk em{font-style:normal;font-weight:800;font-size:15u} .scp .pk.on{--hh:card #ffe8a8 paper 7} .scp .pk.tb-navfocus{--hh:card #ffe8a8 paper 7 | chosen gold 7}
.scp .stage{position:relative;display:grid;place-items:center;overflow:hidden;--hh:patch #58a8c8 dots 10} .scp .wrap{position:relative;width:132u;height:178u;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;color:#fff;--hh:patch var(--pc) stars 9;animation:scpBob 2.6s ease-in-out infinite} @keyframes scpBob{0%,100%{transform:translateY(0)}50%{transform:translateY(-5u)}}
.scp .wrap .gl{font-size:44u;--hh-text:rim var(--pc)} .scp .wrap b{font-size:21u;font-weight:800;margin:9u 8u 5u;--hh-text:rim var(--pc)} .scp .wrap small{font-size:13u;padding:0 12u;line-height:1.05;--hh-text:rim var(--pc)} .scp .wrap .tear{position:absolute;left:4u;top:6u;height:9u;width:calc(100% - 8u)} .scp .wrap .tear i{position:absolute;left:0;top:0;bottom:0;width:0;--hh:plain #fffdf6 3}
.scp .wrap.shake{animation:scpShake .08s linear infinite} @keyframes scpShake{0%{transform:translate(-2u,0)}50%{transform:translate(2u,-1u)}100%{transform:translate(-1u,1u)}} .scp .wrap.burst{animation:scpBurst .45s ease-in forwards} @keyframes scpBurst{to{transform:translateY(-60u);opacity:0}}
.scp .hint{position:absolute;bottom:9u;left:0;right:0;text-align:center;color:#fff;font-size:16u;--hh-text:bare} .scp .hint *{--hh-text:bare} .scp .hint .tb-key{--hh-text:plain} .scp .fan{display:flex;gap:8u;align-items:center;justify-content:center;flex-wrap:wrap;padding:6u 6u 30u}
.scp .flp{position:relative;width:75u;height:105u;transition:transform .55s ease-out;animation:scpDeal .45s ease-out backwards} @keyframes scpDeal{from{transform:translateY(100u);opacity:0}} .scp .flp>*{position:absolute;inset:0} .scp .flp>.front{visibility:hidden} .scp .flp.up>.front{visibility:visible} .scp .flp.up>.scc-back{visibility:hidden} .scp .flp.g-R .scc-back{--hh:patch #3f8cff hearts 6} .scp .flp.g-E .scc-back{--hh:patch #a35bff hearts 6} .scp .flp.g-L .scc-back{--hh:patch gold hearts 6} .scp .flp.tb-navfocus>*{--hh:none} .scp .flp.tb-navfocus>.scc-back{--hh:patch var(--sb1,#7a4bd8) hearts 6 | chosen gold 6}
.scp .flp .lint{inset:auto 0 -15u;text-align:center;color:#fff;font-size:12u;white-space:nowrap;opacity:0;transition:opacity .3s .4s;--hh-text:bare} .scp .flp.up .lint{opacity:1} .scp .shelf .note{font-size:14u;line-height:1.1;color:#8f6d5b} .scp .res{position:absolute;left:0;right:0;display:flex;flex-direction:column;align-items:center;bottom:9u !important} .scp .res .row{display:flex;gap:8u} .scp .burstfx{position:absolute;pointer-events:none;width:9u;height:9u;--hh:plain bg 2;animation:scpConf 1.1s ease-out forwards} @keyframes scpConf{to{transform:translate(var(--dx),var(--dy));opacity:0}} .scp .empty{color:#fff;text-align:center;font-size:18u;max-width:280u;line-height:1.2;--hh-text:bare} .scp .empty small{--hh-text:bare}
`;
function ensureCss() { if (document.getElementById('scp-css')) return; const s = document.createElement('style'); s.id = 'scp-css'; s.textContent = units(CSS); document.head.appendChild(s); }
const RSND = { C: ['ui', 0.9], U: ['coin', 1.0], R: ['star', 1.0], E: ['powerup', 1.05], L: ['win', 1.0] };
export function openPackUI(o = {}) {
  ensureCss();
  const store = o.store; const ctx = o.ctx; let line = K.packLine(o.line || 'basics').id;
  const snd = (n, pitch = 1, vol = 0.6) => { try { ctx?.audio?.play?.(n, { pitch, volume: vol }); } catch (e) {} };
  let phase = 'wrap', tearT = 0, holding = false, pulls = [], flipped = 0, raf = 0, last = 0;
  const confirmCodes = new Set(menuCodes('confirm')); const skipCodes = new Set(menuCodes('alt1'));
  const ov = overlay({ id: 'cardpacks', title: 'Card Packs', sub: 'Hold to tear it open', c1: '#ff8a3d', c2: '#ff5fa8', inPlay: o.inPlay, onClose: () => { cancelAnimationFrame(raf); o.onClose?.(pulls); },
    selector: '.scp button:not([disabled]), .scx-hd button',
    onKey(e, down) {
      if (skipCodes.has(e.code) && down && !e.repeat) { skip(); return true; }
      if (phase === 'wrap' && confirmCodes.has(e.code)) {
        const f = ov.nav?.current; if (f && f.classList.contains('wrap')) { holding = down; return true; }
      }
      return false;
    } });
  const wrapEl = E('div', 'scp'); ov.body.appendChild(wrapEl);
  const shelf = E('div', 'shelf'); const stage = E('div', 'stage'); wrapEl.append(shelf, stage);
  const lint = E('span', 'pill'); ov.pills.appendChild(lint);
  const upd = () => { lint.textContent = `Lint ${store.data.lint}`; };
  function renderShelf() {
    shelf.innerHTML = '<h4>Your packs</h4>';
    const lines = K.packLines().filter((l) => store.packCount(l.id) > 0);
    if (!lines.length) shelf.insertAdjacentHTML('beforeend', '<div class="note">No packs waiting. Earn them by clearing levels, beating duellists and at card shops.</div>');
    for (const l of lines) {
      const b = E('button', 'pk' + (l.id === line ? ' on' : '')); b.innerHTML = `<i style="--pc:${l.color}"></i><span>${esc(l.label)}</span><em>${store.packCount(l.id)}</em>`;
      b.onclick = () => { if (phase === 'reveal' && flipped < pulls.length) return; line = l.id; phase = 'wrap'; renderShelf(); renderStage(); };
      shelf.appendChild(b);
    }
    upd();
  }
  function renderStage() {
    stage.innerHTML = '';
    if (phase === 'wrap') {
      const L = K.packLine(line); const n = store.packCount(line);
      if (n <= 0) { stage.innerHTML = `<div class="empty">No ${esc(L.label)} left.<br><small>${esc(L.how || '')}</small></div>`; ov.setHint([['back', 'close']]); return; }
      const w = E('button', 'wrap'); w.style.setProperty('--pc', L.color);
      w.innerHTML = `<div class="tear"><i></i></div><div class="gl">${esc(L.glyph || K.SET[L.id]?.glyph || '\u2665')}</div><b>${esc(L.label)}</b><small>${esc(L.desc)}</small>`;
      w.addEventListener('pointerdown', (e) => { holding = true; e.preventDefault(); });
      const up = () => { holding = false; }; w.addEventListener('pointerup', up); w.addEventListener('pointerleave', up);
      w.onclick = (e) => { if (e.detail === 0 && tearT < 0.05) { tearT = 0.34; } }; // keyboard click without hold: a nudge of the tear
      stage.appendChild(w); stage.insertAdjacentHTML('beforeend', `<div class="hint">Hold to tear it open &middot; ${n} left</div>`);
      ov.refocus(w);
      ov.setHint([['confirm', 'hold to tear'], ['alt1', 'open instantly'], ['back', 'close']]);
    } else if (phase === 'reveal') {
      const fan = E('div', 'fan'); stage.appendChild(fan);
      pulls.forEach((p, i) => {
        const c = K.getCard(p.id); const b = E('button', 'flp g-' + c.rarity); b.style.setProperty('--rot', ((i - 2) * 6) + 'deg'); b.style.animationDelay = (i * 0.09) + 's';
        const back = cardBack(c.set === 'basics' ? null : c.set, 150); const front = E('div', 'front'); front.appendChild(cardEl(c, { size: 150, foil: p.foil, isNew: p.isNew }));
        b.append(back, front);
        if (p.shredded) { const l = E('span', 'lint', `Extra: +${p.shredded} Lint`); b.appendChild(l); }
        b.onclick = () => flip(i);
        fan.appendChild(b);
      });
      const row = E('div', 'res'); stage.appendChild(row);
      const r2 = E('div', 'row'); row.appendChild(r2);
      const all = E('button', 'btn hot', 'Flip all'); all.onclick = () => { for (let i = 0; i < pulls.length; i++) flip(i, true); }; r2.appendChild(all);
      ov.refocus(fan.firstChild);
      ov.setHint([['confirm', 'flip'], ['alt1', 'flip all'], ['back', 'close']]);
    }
  }
  function flip(i, quiet) {
    const b = stage.querySelectorAll('.flp')[i]; if (!b || b.classList.contains('up')) return;
    b.classList.add('up'); flipped++;
    const c = K.getCard(pulls[i].id); const [n, p] = RSND[c.rarity] || RSND.C; snd(n, p + flipped * 0.04, quiet ? 0.35 : 0.7);
    if (c.rarity === 'L' || c.rarity === 'E' || pulls[i].foil) confetti(b, c.rarity === 'L' ? 40 : 18, K.RARITY[c.rarity].color);
    if (flipped >= pulls.length) done();
    else { const nx = [...stage.querySelectorAll('.flp')].find((x) => !x.classList.contains('up')); if (nx && !quiet) ov.refocus(nx); }
  }
  function confetti(el, n, col) {
    const r = el.getBoundingClientRect(), s = stage.getBoundingClientRect();
    for (let k = 0; k < n; k++) { const d = E('i', 'burstfx'); d.style.left = (r.left - s.left + r.width / 2) + 'px'; d.style.top = (r.top - s.top + r.height / 2) + 'px'; d.style.background = k % 3 ? col : ['#fff', '#ffd23f', '#ff5fa8'][k % 3]; d.style.setProperty('--dx', (Math.cos(k * 2.4) * (80 + k * 4)) + 'px'); d.style.setProperty('--dy', (Math.sin(k * 2.4) * (80 + k * 3) - 40) + 'px'); stage.appendChild(d); setTimeout(() => d.remove(), 1200); }
  }
  function done() {
    phase = 'done';
    const row = stage.querySelector('.res .row'); if (!row) return; row.innerHTML = '';
    const left = store.packCount(line);
    if (left > 0) { const again = E('button', 'btn go', `Open another (${left} left)`); again.onclick = () => { phase = 'wrap'; tearT = 0; renderShelf(); renderStage(); }; row.appendChild(again); ov.refocus(again); }
    const other = K.packLines().find((l) => l.id !== line && store.packCount(l.id) > 0);
    if (!left && other) { const b = E('button', 'btn go', `Open ${other.label}`); b.onclick = () => { line = other.id; phase = 'wrap'; tearT = 0; renderShelf(); renderStage(); }; row.appendChild(b); ov.refocus(b); }
    const fin = E('button', 'btn', 'Done'); fin.onclick = () => ov.close(pulls); row.appendChild(fin); if (!left && !other) ov.refocus(fin);
    renderShelf(); ov.setHint([['confirm', 'choose'], ['back', 'close']]);
  }
  function tearOpen() {
    if (phase !== 'wrap' || store.packCount(line) <= 0) return;
    phase = 'burst'; holding = false; snd('break', 1.3, 0.6); snd('whoosh', 1.2, 0.5);
    const w = stage.querySelector('.wrap'); if (w) { w.classList.remove('shake'); w.classList.add('burst'); }
    pulls = store.openPack(line, (ctx?.time || 0) + ':' + store.data.stats.opened + ':' + Date.now());
    flipped = 0; try { o.onOpened?.(pulls); } catch (e) { console.error(e); }
    setTimeout(() => { if (!ov.isOpen) return; phase = 'reveal'; tearT = 0; renderShelf(); renderStage(); }, 380);
  }
  function skip() {
    if (phase === 'wrap') { tearOpen(); setTimeout(() => { if (ov.isOpen) for (let i = 0; i < pulls.length; i++) flip(i, true); }, 420); }
    else if (phase === 'reveal') for (let i = 0; i < pulls.length; i++) flip(i, true);
  }
  const loop = (t) => {
    raf = requestAnimationFrame(loop); const dt = last ? Math.min(0.1, (t - last) / 1000) : 0; last = t;
    if (phase !== 'wrap') return;
    const w = stage.querySelector('.wrap'); if (!w) return;
    tearT = holding ? tearT + dt / 0.75 : Math.max(0, tearT - dt * 0.8);
    const bar = w.querySelector('.tear i'); if (bar) bar.style.width = Math.min(100, tearT * 100) + '%';
    w.classList.toggle('shake', holding && tearT > 0.05);
    if (holding && Math.floor(tearT * 12) !== Math.floor((tearT - dt / 0.75) * 12)) snd('ui', 1.6 + tearT, 0.25);
    if (tearT >= 1) tearOpen();
  };
  raf = requestAnimationFrame(loop);
  renderShelf(); renderStage();
  return ov;
}
