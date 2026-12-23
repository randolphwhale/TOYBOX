// W3-11 Grand Circuit HUD (W3-games stream). Mounted under #ui by the circuit start gate (removed on dispose).
// Top centre: position / lap / race time / best lap. Left: live standings. Centre: countdown + lap flashes.
// Bottom left: kart item (with its key) or timed item-box grants. Grid prompt. Results board with Race again / Continue.
import { ordinal, fmtRace, activeGrants } from '../../systems/racing.js';
import { domNav, hintHTML } from './menunav.js';
import { glyphHTML } from '../../input/glyphs.js';

const CSS = `
.r2 { position: absolute; inset: 0; pointer-events: none; color: #fff; font-family: var(--font, system-ui); }
.r2 .pn { background: rgba(30, 34, 60, 0.5); backdrop-filter: blur(4px); border-radius: 18px; box-shadow: 0 3px 0 rgba(0,0,0,.12); }
.r2-top { position: absolute; top: 6px; left: 50%; transform: translateX(-50%); display: flex; align-items: stretch; gap: 4px; padding: 4px 8px; }
.r2-top > div { display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 0 12px; min-width: 70px; }
.r2-top small { font: 800 11px var(--font); opacity: .8; letter-spacing: .6px; text-transform: uppercase; }
.r2-top b { font: 900 20px/1.05 var(--font); text-shadow: 0 2px 0 rgba(0,0,0,.25); font-variant-numeric: tabular-nums; }
.r2-top .pos b { font-size: 30px; color: #ffd23f; }
.r2-top .pos b i { font-style: normal; font-size: 18px; opacity: .9; }
.r2-top .pos b em { font-style: normal; font-size: 16px; color: #fff; opacity: .75; margin-left: 3px; }
.r2-top .sep { width: 2px; min-width: 2px; padding: 0; background: rgba(255,255,255,.18); border-radius: 2px; margin: 6px 0; }
.r2-list { position: absolute; left: 18px; top: 50%; transform: translateY(-50%); display: flex; flex-direction: column; gap: 4px; }
.r2-row { display: flex; align-items: center; gap: 8px; padding: 4px 12px 4px 6px; border-radius: 12px; background: rgba(30,34,60,.45); font: 800 13px var(--font); transition: transform .25s; min-width: 150px; }
.r2-row .pl { width: 24px; height: 24px; border-radius: 8px; display: grid; place-items: center; background: rgba(255,255,255,.92); color: #2a3252; font: 900 13px var(--font); }
.r2-row .dot { width: 12px; height: 12px; border-radius: 50%; box-shadow: 0 0 0 2px rgba(255,255,255,.7); }
.r2-row .nm { flex: 1; white-space: nowrap; }
.r2-row .lp { opacity: .7; font-size: 11px; }
.r2-row.me { background: rgba(255, 198, 26, .85); color: #2a3252; transform: scale(1.06); }
.r2-row.fin .lp { color: #8dffb0; opacity: 1; }
.r2-flash { position: absolute; left: 50%; top: 38%; transform: translate(-50%, -50%); font: 900 64px var(--font); text-shadow: 0 4px 0 rgba(0,0,0,.25), 0 0 30px rgba(0,0,0,.2); white-space: nowrap; }
.r2-flash.big { font-size: 140px; color: #ffd23f; }
.r2-flash.mid { font-size: 88px; color: #ffd23f; }
.r2-flash.go { color: #6cf08a; }
.r2-flash.pop { animation: r2pop .45s cubic-bezier(.3,1.6,.5,1); }
@keyframes r2pop { from { transform: translate(-50%,-50%) scale(.3); opacity: 0; } to { transform: translate(-50%,-50%) scale(1); opacity: 1; } }
.r2-hint { position: absolute; left: 50%; bottom: 120px; transform: translateX(-50%); padding: 10px 18px; font: 900 18px var(--font); text-align: center; }
.r2-hint small { display: block; font: 700 13px var(--font); opacity: .85; margin-top: 2px; }
.r2-item { position: absolute; left: 18px; top: calc(50% - 196px); display: flex; gap: 8px; align-items: flex-end; }
.r2-slot { width: 74px; height: 74px; border-radius: 18px; display: grid; place-items: center; font: 900 38px var(--font); border: 3px solid #fff; box-shadow: inset 0 -5px 0 rgba(0,0,0,.2), 0 4px 0 rgba(0,0,0,.18); position: relative; animation: r2pop2 .4s; }
.r2-slot .n { position: absolute; right: -6px; bottom: -6px; background: #fff; color: #2a3252; border-radius: 9px; font: 900 13px/20px var(--font); min-width: 22px; text-align: center; }
.r2-slot .k { position: absolute; left: -6px; top: -6px; background: #2a3252; color: #fff; border-radius: 7px; font: 900 11px/18px var(--font); padding: 0 6px; }
.r2-chip { padding: 5px 12px; border-radius: 12px; background: rgba(30,34,60,.55); font: 800 13px var(--font); }
.r2-chip b { color: #ffd23f; margin-left: 4px; }
@keyframes r2pop2 { from { transform: scale(.2) rotate(-30deg); } to { transform: none; } }
.r2-res { position: absolute; inset: 0; display: grid; place-items: center; background: rgba(20, 24, 48, .35); pointer-events: auto; animation: r2fade .4s; }
@keyframes r2fade { from { opacity: 0; } }
.r2-card { background: #fff; color: #2a3252; border-radius: 26px; padding: 22px 26px 18px; min-width: 380px; box-shadow: 0 8px 0 rgba(0,0,0,.15), 0 20px 60px rgba(0,0,0,.3); }
.r2-card h2 { margin: 0 0 4px; font: 900 30px var(--font); text-align: center; }
.r2-card h2.win { color: #f0a800; } .r2-card h2.lose { color: #5b6488; }
.r2-card .sub { text-align: center; font: 700 14px var(--font); color: #5b6488; margin-bottom: 12px; }
.r2-rr { display: grid; grid-template-columns: 38px 16px 1fr 90px 80px; gap: 8px; align-items: center; padding: 6px 8px; border-radius: 12px; font: 800 14px var(--font); }
.r2-rr:nth-child(odd) { background: #f3f6fd; }
.r2-rr.me { background: #fff1c2; }
.r2-rr .p { font: 900 16px var(--font); }
.r2-rr .t { text-align: right; font-variant-numeric: tabular-nums; }
.r2-rr .b { text-align: right; font-size: 12px; color: #8f97b8; }
.r2-rr .dot { width: 14px; height: 14px; border-radius: 50%; }
.r2-btns { display: flex; gap: 10px; justify-content: center; margin-top: 14px; }
.r2-btns button { pointer-events: auto; border: 0; border-radius: 14px; padding: 10px 18px; font: 900 15px var(--font); cursor: pointer; box-shadow: 0 4px 0 rgba(0,0,0,.15); }
.r2-btns .again { background: #34c768; color: #fff; } .r2-btns .cont { background: #ffc61a; color: #2a3252; } .r2-btns .close { background: #e9eefa; color: #2a3252; }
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
  const hint = document.createElement('div'); hint.className = 'kh'; hint.style.cssText = 'margin-top:10px;font:700 12px var(--font, sans-serif);opacity:.75;text-align:center';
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
    if (!cssDone) { cssDone = true; const s = el('style'); s.textContent = CSS; document.head.append(s); }
    this.root = el('div', 'r2'); document.getElementById('ui').append(this.root);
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
      o.pl.textContent = String(i + 1); o.dot.style.background = rec.isPlayer ? '#ffffff' : rec.color; o.nm.textContent = rec.name; o.lp.textContent = lapTxt;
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
      if (ki) { const s = el('div', 'r2-slot', ki.glyph); s.style.background = ki.color; if (ki.n > 1) s.append(el('span', 'n', 'x' + ki.n)); { const k = el('span', 'k'); k.innerHTML = glyphHTML('cast', { context: 'vehicle', size: 'inline', noUnboundNote: true }); s.append(k); } this.item.append(s); }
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
      const row = el('div', 'r2-rr' + (r.isPlayer ? ' me' : '')); const dot = el('span', 'dot'); dot.style.background = r.isPlayer ? '#ffc61a' : r.color;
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
  dispose() { if (this.root) this.root.remove(); this.root = null; this.ok = false; }
}
