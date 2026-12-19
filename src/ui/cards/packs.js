// W3-06 Cards UI: the pack-opening moment (design 2.4 juice). A foil wrapper on a table; HOLD confirm (or hold the mouse on it) to tear
// along the top - the tear itself is the progress bar; cards fan out face down, the back glows with the rarity colour before the flip;
// flip one by one (confirm / click) or all at once; NEW stamps; extras beyond the deck limit slide into the shredder for Lint.
// One press of the panel verb skips the whole ceremony. openPackUI({ctx, store, line, inPlay, onOpened(pulls), onClose}) -> overlay
import { overlay } from './overlay.js';
import { cardEl, cardBack, E, esc } from './style.js';
import { K } from './lib.js';
import { menuCodes } from '../hud/menunav.js';

const CSS = `
.scp{flex:1;display:grid;grid-template-columns:230px 1fr;min-height:0}
.scp .shelf{background:#f6e7d2;border-right:2px dashed #ecd2ae;padding:12px;overflow:auto;display:flex;flex-direction:column;gap:6px}
.scp .shelf h4{margin:2px 0 6px;font-size:12px;font-weight:900;letter-spacing:.08em;text-transform:uppercase;color:#a07a50}
.scp .pk{display:flex;align-items:center;gap:8px;border:0;border-radius:14px;padding:7px 10px;background:#fff;box-shadow:0 2px 0 #e2c8a4;font:900 13px var(--font,system-ui);color:#4a3a2a;text-align:left}
.scp .pk i{width:22px;height:30px;border-radius:5px;background:var(--pc);flex:none;box-shadow:inset 0 -4px 0 #0002}
.scp .pk span{flex:1}.scp .pk em{font-style:normal;background:#1d2340;color:#fff;border-radius:999px;padding:1px 8px;font-size:12px}
.scp .pk.on{outline:3px solid #7a4bd8}
.scp .stage{position:relative;display:grid;place-items:center;background:radial-gradient(ellipse at 50% 85%,#c98a4b 0,#a86f35 40%,#6a4424 100%);overflow:hidden}
.scp .stage:before{content:'';position:absolute;left:0;right:0;bottom:0;height:38%;background:repeating-linear-gradient(90deg,#00000010 0 60px,transparent 60px 120px)}
.scp .wrap{position:relative;width:210px;height:300px;border-radius:16px 16px 22px 22px;background:linear-gradient(135deg,var(--pc) 0%,color-mix(in srgb,var(--pc) 55%,#fff) 45%,var(--pc) 55%,color-mix(in srgb,var(--pc) 60%,#000) 100%);box-shadow:0 18px 30px #0006,inset 0 0 0 4px #ffffff55;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;text-align:center;cursor:pointer;border:0;animation:scpBob 2.4s ease-in-out infinite;transform-origin:50% 100%}
.scp .wrap:after{content:'';position:absolute;inset:0;border-radius:inherit;background:linear-gradient(115deg,transparent 30%,#ffffff88 45%,transparent 60%);background-size:300% 300%;animation:sccFoil 2.6s linear infinite;pointer-events:none}
@keyframes scpBob{0%,100%{transform:translateY(0) rotate(-1.5deg)}50%{transform:translateY(-8px) rotate(1.5deg)}}
.scp .wrap .gl{font-size:64px;text-shadow:0 4px 0 #0003;line-height:1}
.scp .wrap b{font-size:21px;font-weight:900;margin:10px 12px 4px;text-shadow:0 2px 0 #0004;line-height:1.1}
.scp .wrap small{font-weight:800;font-size:12px;opacity:.9;padding:0 14px}
.scp .wrap .tear{position:absolute;left:0;top:0;height:26px;width:100%;border-radius:16px 16px 0 0;overflow:hidden}
.scp .wrap .tear i{position:absolute;left:0;top:0;bottom:0;width:0;background:repeating-linear-gradient(90deg,#fff 0 6px,#fff0 6px 10px);box-shadow:0 0 12px #fff}
.scp .wrap.shake{animation:scpShake .08s linear infinite}
@keyframes scpShake{0%{transform:translate(-2px,0) rotate(-1deg)}50%{transform:translate(2px,-1px) rotate(1deg)}100%{transform:translate(-1px,1px)}}
.scp .wrap.burst{animation:scpBurst .45s ease-in forwards}
@keyframes scpBurst{to{transform:translateY(-60px) scale(1.25);opacity:0}}
.scp .hint{position:absolute;bottom:26px;left:0;right:0;text-align:center;color:#fff;font:900 15px var(--font,system-ui);text-shadow:0 2px 0 #0006}
.scp .fan{display:flex;gap:16px;align-items:center;justify-content:center;perspective:1200px;flex-wrap:wrap;padding:20px}
.scp .flp{position:relative;width:150px;height:213px;transform-style:preserve-3d;transition:transform .55s cubic-bezier(.3,1.4,.5,1);cursor:pointer;border:0;background:none;padding:0;animation:scpDeal .45s cubic-bezier(.2,1.4,.5,1) backwards}
@keyframes scpDeal{from{transform:translateY(160px) rotate(var(--rot,0deg)) scale(.6);opacity:0}}
.scp .flp>*{position:absolute;inset:0;backface-visibility:hidden}
.scp .flp .front{transform:rotateY(180deg)}
.scp .flp.up{transform:rotateY(180deg)}
.scp .flp>.front{visibility:hidden}.scp .flp.up>.front{visibility:visible}.scp .flp.up>.scc-back{visibility:hidden}
.scp .flp .scc-back{--cw:150px}
.scp .flp.g-R .scc-back{box-shadow:inset 0 0 0 6px #fff,0 0 24px 6px #3f8cff}
.scp .flp.g-E .scc-back{box-shadow:inset 0 0 0 6px #fff,0 0 28px 8px #a35bff;animation:scpPulse 1s ease-in-out infinite alternate}
.scp .flp.g-L .scc-back{box-shadow:inset 0 0 0 6px #fff,0 0 36px 12px #ffb81f;animation:scpPulse .6s ease-in-out infinite alternate}
@keyframes scpPulse{to{filter:brightness(1.25)}}
.scp .flp .lint{position:absolute;left:50%;bottom:-30px;transform:translateX(-50%) rotateY(180deg);background:#9aa1ad;color:#fff;font:900 12px var(--font,system-ui);border-radius:999px;padding:2px 9px;white-space:nowrap;backface-visibility:visible;opacity:0;transition:opacity .3s .4s}
.scp .flp.up .lint{opacity:1}
.scp .res{display:flex;flex-direction:column;align-items:center;gap:10px}
.scp .res .row{display:flex;gap:10px}
.scp .burstfx{position:absolute;pointer-events:none;width:12px;height:12px;border-radius:3px;animation:scpConf 1.1s ease-out forwards}
@keyframes scpConf{to{transform:translate(var(--dx),var(--dy)) rotate(540deg);opacity:0}}
.scp .empty{color:#fff;text-align:center;font:900 18px var(--font,system-ui);text-shadow:0 2px 0 #0006;max-width:360px;line-height:1.4}
`;
function ensureCss() { if (document.getElementById('scp-css')) return; const s = document.createElement('style'); s.id = 'scp-css'; s.textContent = CSS; document.head.appendChild(s); }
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
    if (!lines.length) shelf.insertAdjacentHTML('beforeend', '<div style="font:800 13px var(--font);color:#8a7a6a">No packs waiting. Earn them by clearing levels, beating duellists and at card shops.</div>');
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
      const row = E('div', 'res'); row.style.cssText = 'position:absolute;bottom:18px;left:0;right:0'; stage.appendChild(row);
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
