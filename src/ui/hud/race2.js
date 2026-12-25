// W3-11 Grand Circuit HUD (W3-games stream). Mounted under #ui by the circuit start gate (removed on dispose).
// Top centre: position / lap / race time / best lap. Left: live standings. Centre: countdown + lap flashes.
// Bottom left: kart item (with its key) or timed item-box grants. Grid prompt. Results board with Race again / Continue.
import { mirror, units } from '../handheld/mirror.js';
import { ordinal, fmtRace, activeGrants } from '../../systems/racing.js';
import { domNav, hintHTML } from './menunav.js';
import { glyphHTML } from '../../input/glyphs.js';

const CSS = `
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.r2 { position: absolute; inset: 0; pointer-events: none; color: #fff; } .r2 * { box-sizing: border-box; }
.r2-top { position: absolute; top: 8u; right: 10u; display: flex; align-items: center; gap: 13u; } .r2-top > div { display: flex; flex-direction: column; align-items: flex-end; gap: 1u; } .r2-top * { --hh-text: bare; } .r2-top small { font-size: 14u; } .r2-top b { font-size: 20u; font-weight: 800; }
.r2-top .best, .r2-top .sep, .r2-top .pos small { display: none; } .r2-top .pos { order: 3; } .r2-top .pos b { font-size: 44u; color: #ffd84a; display: flex; align-items: flex-end; } .r2-top .pos b i { font-style: normal; font-size: 22u; padding-bottom: 4u; } .r2-top .pos b em { display: none; }
.r2-list { position: absolute; left: 8u; top: 50%; transform: translateY(-50%); display: flex; flex-direction: column; gap: 3u; }
.r2-row { display: flex; align-items: center; gap: 5u; height: 23u; padding: 0 14u 0 2u; font-size: 15u; } .r2-row * { --hh-text: bare; } .r2-row .pl { display: none; } .r2-row .dot { width: 17u; height: 17u; background: none !important; --hh: badge var(--c); } .r2-row .nm { white-space: nowrap; } .r2-row .lp { display: none; } .r2-row.fin .lp { display: inline; color: #ffe08a; } .r2-row.me { --hh: ribbon red; } .r2-row.me * { --hh-text: rim red; } .r2-row.me .dot { --hh: badge #fffdf6; }
.r2-flash { position: absolute; left: 50%; top: 36%; transform: translate(-50%, -50%); font-weight: 800; font-size: 38u; white-space: nowrap; --hh-text: bare; } .r2-flash.big { font-size: 76u; color: #ffd84a; } .r2-flash.mid { font-size: 50u; color: #ffd84a; } .r2-flash.go { color: #b9f08a; } .r2-flash.pop { animation: r2pop .3s ease-out; } @keyframes r2pop { from { transform: translate(-50%,-80%); opacity: 0; } to { transform: translate(-50%,-50%); opacity: 1; } }
.r2-hint { position: absolute; left: 50%; bottom: 40u; transform: translateX(-50%); padding: 6u 16u 10u; font-size: 18u; color: #5b3a2b; text-align: center; white-space: nowrap; --hh: strip gold; } .r2-hint small { display: block; font-size: 15u; color: #8f6d5b; margin-top: 3u; }
.r2-item { position: absolute; left: 10u; top: 44u; display: flex; gap: 7u; align-items: flex-end; } .r2-slot { width: 48u; height: 48u; display: grid; place-items: center; font-weight: 800; font-size: 24u; background: none !important; position: relative; --hh: badge var(--c); --hh-text: rim var(--c); animation: r2pop2 .3s; } .r2-slot .n { position: absolute; right: -4u; bottom: -1u; font-size: 16u; --hh-text: bare; } .r2-slot .k { position: absolute; left: 34u; top: -2u; }
.r2-chip { font-size: 16u; --hh-text: bare; } .r2-chip b { color: #ffe08a; margin-left: 4u; --hh-text: bare; } @keyframes r2pop2 { from { transform: translateY(-14u); } to { transform: none; } }
.r2-res{--u:var(--u0);position:absolute;inset:0;display:grid;place-items:center;pointer-events:auto;--hh:veil #1c2450 .45} .r2-card{color:#5b3a2b;padding:16u 26u 16u;text-align:center;max-width:96vw;max-height:97vh;--hh:sheet teal stars 0} .r2-card h2{margin:0;font-size:25u;font-weight:800} .r2-card h2.win{color:#d1335b} .r2-card h2.lose{color:#6a5aa8} .r2-card .sub{font-size:15u;color:#8f6d5b;margin:5u 0 8u} .r2-res .kh{display:none}
.r2-btns{display:flex;gap:9u;justify-content:center;margin-top:11u} .r2-btns button{pointer-events:auto;border:0;background:none;padding:6u 16u 10u;font-size:17u;cursor:pointer;--hh:btn #f3dfb6 8} .r2-btns button.nav-focus,.r2-btns button.tb-navfocus{--hh:btn #f3dfb6 8 | chosen gold 8} .r2-btns button:first-child{color:#fff;font-weight:800;--hh:btn red 8} .r2-btns button:first-child.nav-focus,.r2-btns button:first-child.tb-navfocus{--hh:btn red 8 | chosen gold 8}
.r2-rr { display: grid; grid-template-columns: 34u 15u 1fr 74u 82u; gap: 7u; align-items: center; padding: 4u 8u 6u; font-size: 16u; text-align: left; min-width: 340u; --hh: line; } .r2-rr.me { font-weight: 800; --hh: card #ffe8a8 paper 6; } .r2-rr .t, .r2-rr .b { text-align: right; } .r2-rr .b { font-size: 14u; color: #8f6d5b; } .r2-rr .dot { width: 15u; height: 15u; background: none !important; --hh: badge var(--c); }
`;
let cssDone = false;
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

// P3 / V1-12: results cards are keyboard-operable through the shared MenuNav (F2: and clickable: domNav makes the card a pointer
// modal of src/input/uiStack.js, so the cursor shows): arrows / WASD move the focus, E / Enter / Space pick, Esc = the second button. Tap = one move, hold = MenuNav timing.
function resultKeys(res, a, b) {
  let nav = null;
  const stop = () => { removeEventListener('keydown', on, true); removeEventListener('keyup', on, true); res.removeEventListener('click', stop, true); try { nav?.stop(); } catch (e) {} nav = null; };
  const on = (e) => {
    if (!res.isConnected || res.style.display === 'none') { stop(); return; }
    if (nav?.onKey(e, e.type === 'keydown')) { e.preventDefault(); e.stopImmediatePropagation(); }
  };
  const hint = document.createElement('div'); hint.className = 'kh'; 
  try { hint.innerHTML = hintHTML([[['left', 'right'], 'choose'], ['confirm', 'pick']]); } catch (e) {}
  a.parentElement?.after?.(hint);
  res.addEventListener('click', stop, true); // any button closes / restarts the card: release the menu at once
  setTimeout(() => {
    if (!res.isConnected || res.style.display === 'none') return;
    nav = domNav(res, { id: 'race-results', selector: 'button', onBack: () => (b || a)?.click(), start: a });
    addEventListener('keydown', on, true); addEventListener('keyup', on, true);
  }, 500);
}

export class RaceHud {
  constructor() {
    this.ok = typeof document !== 'undefined' && !!document.getElementById?.('ui');
    if (!this.ok) return;
    if (!cssDone) { cssDone = true; const s = el('style'); s.textContent = units(CSS); document.head.append(s); }
    this.root = el('div', 'r2'); document.getElementById('ui').append(this.root); this.drawn = mirror(this.root, { hud: true });
    this.top = el('div', 'r2-top pn');
    const cell = (cls, label) => { const d = el('div', cls); const b = el('b'); d.append(el('small', null, label), b); this.top.append(d); return b; };
    this.posB = cell('pos', 'Pos'); this.top.append(el('div', 'sep')); this.lapB = cell('lap', 'Lap'); this.timeB = cell('time', 'Time'); this.bestB = cell('best', 'Best lap');
    this.list = el('div', 'r2-list'); this.flash = el('div', 'r2-flash'); this.hint = el('div', 'r2-hint pn'); this.item = el('div', 'r2-item');
    this.root.append(this.top, this.list, this.flash, this.hint, this.item);
    this.rows = []; this.last = {}; this.acc = 1;
  }
  update(R, dt) {
    if (!this.ok || !R) return;
    this.acc += dt; if (this.acc < 1 / 30) return; this.acc = 0;
    const L = this.last, pr = R.player, n = R.order.length || 1;
    const pos = pr.place || 1; const k = `${pos}/${n}`;
    if (L.pos !== k) { L.pos = k; this.posB.innerHTML = `${pos}<i>${ordinal(pos).slice(-2)}</i><em>/ ${n}</em>`; }
    const lap = `${Math.min(pr.lap, R.laps)} / ${R.laps}`; if (L.lap !== lap) { L.lap = lap; this.lapB.textContent = lap; }
    const t = R.state === 'racing' || R.state === 'done' ? fmtRace(pr.finished ? pr.time : R.t) : '0:00.00'; if (L.t !== t) { L.t = t; this.timeB.textContent = t; }
    const best = pr.best != null ? fmtRace(pr.best) : '--'; if (L.best !== best) { L.best = best; this.bestB.textContent = best; }
    // standings
    const order = R.order;
    while (this.rows.length < order.length) { const r = el('div', 'r2-row'); const o = { el: r, pl: el('span', 'pl'), dot: el('span', 'dot'), nm: el('span', 'nm'), lp: el('span', 'lp'), sig: '' }; r.append(o.pl, o.dot, o.nm, o.lp); this.list.append(r); this.rows.push(o); }
    while (this.rows.length > order.length) this.rows.pop().el.remove();
    order.forEach((rec, i) => {
      const o = this.rows[i]; const lapTxt = rec.finished ? 'FIN' : `L${Math.min(rec.lap, R.laps)}`;
      const sig = rec.name + rec.color + lapTxt + (rec.isPlayer ? 1 : 0) + i;
      if (o.sig === sig) return; o.sig = sig;
      o.pl.textContent = String(i + 1); o.dot.style.setProperty('--c', rec.isPlayer ? '#ffffff' : rec.color); o.nm.textContent = rec.name; o.lp.textContent = lapTxt;
      o.el.classList.toggle('me', !!rec.isPlayer); o.el.classList.toggle('fin', !!rec.finished);
    });
    // flash
    const f = R.flash; const fk = f ? f.text + (f.big ? 'b' : '') : '';
    if (L.f !== fk) { L.f = fk; this.flash.textContent = f ? f.text : ''; this.flash.className = 'r2-flash' + (f?.big ? (f.text.length > 4 ? ' mid' : ' big') : '') + (f?.go ? ' go' : ''); if (f) { void this.flash.offsetWidth; this.flash.classList.add('pop'); } }
    this.flash.style.opacity = f ? String(Math.min(1, f.t * 3)) : '0';
    // grid prompt
    let hint = '';
    if (R.state === 'grid') {
      const p = R.ctx.player; const near = p?.pos && p.pos.distanceTo(R.gate.pos) < 18;
      if (!R.gate.autoStart) hint = 'Race starts on the signal';
      else if (!near) hint = 'Head to the start line!';
      else if (p.mounted) hint = 'Get ready...';
      else hint = `Hop in a kart to race!<small>Auto start in ${Math.max(0, Math.ceil(6 - R.gridT))} s • ${R.laps} laps • finish top ${R.winPlace} to win</small>`;
    } else if (R.state === 'racing' && pr.offTrack > 14) hint = 'Wrong way? Follow the glowing ring!';
    if (L.hint !== hint) { L.hint = hint; this.hint.innerHTML = hint; this.hint.style.display = hint ? '' : 'none'; }
    // items
    const ki = R.ctx._kartItem, gr = activeGrants(R.ctx);
    const ik = (ki ? ki.id + ki.n : '') + '|' + gr.map((g) => g.label + Math.ceil(g.t)).join(',');
    if (L.item !== ik) {
      L.item = ik; this.item.replaceChildren();
      if (ki) { const s = el('div', 'r2-slot', ki.glyph); s.style.setProperty('--c', ki.color); if (ki.n > 1) s.append(el('span', 'n', 'x' + ki.n)); { const k = el('span', 'k'); k.innerHTML = glyphHTML('cast', { context: 'vehicle', size: 'inline', noUnboundNote: true }); s.append(k); } this.item.append(s); }
      for (const g of gr) { const c = el('div', 'r2-chip', g.label); c.append(el('b', null, Math.ceil(g.t) + 's')); this.item.append(c); }
    }
    // results
    if (R.state === 'done' && R.results && !this.res && R.doneT > 1.6) this._results(R);
  }
  _results(R) {
    const res = R.results; this.res = el('div', 'r2-res'); const card = el('div', 'r2-card');
    const h = el('h2', res.won ? 'win' : 'lose', res.place === 1 ? 'You won the Grand Circuit!' : `You finished ${ordinal(res.place)}`);
    card.append(h, el('div', 'sub', res.won ? `Top ${R.winPlace} finish • ${fmtRace(res.time)} • best lap ${res.best != null ? fmtRace(res.best) : '--'}` : `Finish in the top ${R.winPlace} to win. Try again!`));
    res.rows.forEach((r, i) => {
      const row = el('div', 'r2-rr' + (r.isPlayer ? ' me' : '')); const dot = el('span', 'dot'); dot.style.setProperty('--c', r.isPlayer ? '#ffc62e' : r.color);
      row.append(el('span', 'p', ordinal(i + 1)), dot, el('span', 'n', r.name), el('span', 't', (r.est ? '~' : '') + fmtRace(r.time)), el('span', 'b', r.best != null ? 'best ' + fmtRace(r.best).replace(/^0:/, '') : ''));
      card.append(row);
    });
    const btns = el('div', 'r2-btns');
    const again = el('button', 'again', 'Race again'); again.onclick = () => R.restart();
    btns.append(again);
    if (res.won) { const c = el('button', 'cont', 'Continue'); c.onclick = () => { this.res?.remove(); R.continue(); }; btns.append(c); }
    else { const c = el('button', 'close', 'Drive around'); c.onclick = () => { this.res.style.display = 'none'; }; btns.append(c); }
    card.append(btns); this.res.append(card); this.root.append(this.res);
    resultKeys(this.res, btns.children[0], btns.children[1]);
  }
  dispose() { this.drawn?.stop(); if (this.root) this.root.remove(); this.root = null; this.ok = false; }
}
