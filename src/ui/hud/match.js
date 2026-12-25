// W3-12 Match Day HUD (W3-games stream). Mounted under #ui by the match controller (removed on dispose).
// Top centre scoreboard (RED you | clock | BLUE), sport + golden-goal tag, centre banners (kickoff / goal / full time),
// results card with Rematch / Continue.
import { mirror, units } from '../handheld/mirror.js';
import { SPORT_LABEL } from '../../systems/match.js';
import { domNav, hintHTML } from './menunav.js';

const CSS = `
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.m2 { position: absolute; inset: 0; pointer-events: none; color: #fff; } .m2 * { box-sizing: border-box; }
.m2-top { position: absolute; top: 7u; left: 50%; transform: translateX(-50%); } .m2-sb { display: flex; align-items: flex-start; gap: 10u; } .m2-sb .red, .m2-sb .blue { width: 58u; height: 40u; padding-bottom: 5u; display: flex; align-items: center; justify-content: center; --hh: patch red knit 9; } .m2-sb .blue { --hh: patch #3b7bdc knit 9; } .m2-sb .red > :not(.sc), .m2-sb .blue > :not(.sc) { display: none; } .m2-sb .sc { font-size: 28u; font-weight: 800; --hh-text: rim red; } .m2-sb .blue .sc { --hh-text: rim #3b7bdc; } .m2-sb .sc.bump { animation: m2bump .35s ease-out; }
.m2-sb .clk { min-width: 70u; display: flex; flex-direction: column; align-items: center; gap: 2u; font-size: 28u; font-weight: 800; padding-top: 2u; } .m2-sb .clk * { --hh-text: bare; } .m2-sb .clk small { font-size: 14u; font-weight: 400; white-space: nowrap; display: none; } .m2-sb .clk small.gold { display: block; color: #ffe08a; } .m2-sb .clk.low { color: #ffb3a8; } @keyframes m2bump { 40% { transform: translateY(-7u); } }
.m2-ban { position: absolute; left: 50%; top: 32%; transform: translate(-50%, -50%); text-align: center; white-space: nowrap; display: flex; flex-direction: column; align-items: center; gap: 6u; } .m2-ban b { font-size: 54u; font-weight: 800; --hh-text: bare; } .m2-ban small { font-size: 18u; color: #5b3a2b; padding: 5u 14u 9u; --hh: strip gold; } .m2-ban.red b { color: #ff9a8c; } .m2-ban.blue b { color: #9cc4ff; } .m2-ban.pop { animation: m2pop .3s ease-out; } @keyframes m2pop { from { transform: translate(-50%,-80%); opacity: 0; } }
.m2-res{--u:var(--u0);position:absolute;inset:0;display:grid;place-items:center;pointer-events:auto;--hh:veil #1c2450 .45} .m2-card{color:#5b3a2b;padding:16u 26u 16u;text-align:center;max-width:96vw;max-height:97vh;--hh:sheet teal stars 0} .m2-card h2{margin:0;font-size:25u;font-weight:800} .m2-card h2.win{color:#d1335b} .m2-card h2.lose{color:#6a5aa8} .m2-card .sub{font-size:15u;color:#8f6d5b;margin:5u 0 8u} .m2-res .kh{display:none}
.m2-btns{display:flex;gap:9u;justify-content:center;margin-top:11u} .m2-btns button{pointer-events:auto;border:0;background:none;padding:6u 16u 10u;font-size:17u;cursor:pointer;--hh:btn #f3dfb6 8} .m2-btns button.nav-focus,.m2-btns button.tb-navfocus{--hh:btn #f3dfb6 8 | chosen gold 8} .m2-btns button:first-child{color:#fff;font-weight:800;--hh:btn red 8} .m2-btns button:first-child.nav-focus,.m2-btns button:first-child.tb-navfocus{--hh:btn red 8 | chosen gold 8}
.m2-card .fs { display: flex; justify-content: center; align-items: center; gap: 14u; margin: 10u 0 4u; font-size: 40u; font-weight: 800; } .m2-card .fs .r { color: #d1335b; } .m2-card .fs .b { color: #2f66c4; } .m2-card .fs i { font-style: normal; color: #b79a80; font-size: 26u; }
`;
let cssDone = false;
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const clock = (t) => { t = Math.max(0, Math.ceil(t)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };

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
    nav = domNav(res, { id: 'match-results', selector: 'button', onBack: () => (b || a)?.click(), start: a });
    addEventListener('keydown', on, true); addEventListener('keyup', on, true);
  }, 500);
}

export class MatchHud {
  constructor() {
    this.ok = typeof document !== 'undefined' && !!document.getElementById?.('ui');
    if (!this.ok) return;
    if (!cssDone) { cssDone = true; const s = el('style'); s.textContent = units(CSS); document.head.append(s); }
    this.root = el('div', 'm2'); document.getElementById('ui').append(this.root); this.drawn = mirror(this.root, { hud: true });
    const top = el('div', 'm2-top'), sb = el('div', 'm2-sb');
    const red = el('div', 'red'), blue = el('div', 'blue');
    this.rs = el('span', 'sc', '0'); this.bs = el('span', 'sc', '0');
    red.append(el('span', null, 'RED'), el('small', null, '(you)'), this.rs); blue.append(el('span', null, 'BLUE'), this.bs);
    this.clk = el('div', 'clk'); this.clkT = el('span', null, '0:00'); this.tag = el('small'); this.clk.append(this.clkT, this.tag); sb.append(red, this.clk, blue);
    top.append(sb);
    this.ban = el('div', 'm2-ban'); this.root.append(top, this.ban);
    this.last = {}; this.acc = 1;
  }
  update(M, dt) {
    if (!this.ok || !M) return;
    this.acc += dt; if (this.acc < 1 / 30) return; this.acc = 0;
    const L = this.last;
    if (L.r !== M.score.red) { const bump = L.r != null; L.r = M.score.red; this.rs.textContent = String(L.r); if (bump) { this.rs.classList.remove('bump'); void this.rs.offsetWidth; this.rs.classList.add('bump'); } }
    if (L.b !== M.score.blue) { const bump = L.b != null; L.b = M.score.blue; this.bs.textContent = String(L.b); if (bump) { this.bs.classList.remove('bump'); void this.bs.offsetWidth; this.bs.classList.add('bump'); } }
    const ct = M.golden ? clock(M.goldenT) : clock(M.clock); if (L.c !== ct) { L.c = ct; this.clkT.textContent = ct; this.clk.classList.toggle('low', !M.golden && M.clock < 10.5 && M.state !== 'over'); }
    const tg = M.golden && M.state !== 'over' ? 'Golden goal' : M.state === 'kickoff' ? `KICK OFF IN ${Math.max(1, Math.ceil(3 - M.stateT))}` : `${SPORT_LABEL[M.sport].toUpperCase()} ${M.teamSize}v${M.teamSize}`;
    if (L.tg !== tg) { L.tg = tg; this.tag.textContent = tg; this.tag.classList.toggle('gold', M.golden && M.state !== 'over'); }
    const bn = M.banner, bk = bn ? bn.text + '|' + (bn.sub || '') : '';
    if (L.bk !== bk) {
      L.bk = bk; this.ban.replaceChildren(); this.ban.className = 'm2-ban' + (bn?.team ? ' ' + bn.team : '');
      if (bn) { this.ban.append(el('b', null, bn.text)); if (bn.sub) this.ban.append(el('small', null, bn.sub)); void this.ban.offsetWidth; this.ban.classList.add('pop'); }
    }
    this.ban.style.opacity = bn ? String(Math.min(1, bn.t * 2.5)) : '0';
    if (M.state === 'over' && M.result && !this.res && M.stateT > 2.2) this._results(M);
  }
  _results(M) {
    const r = M.result; this.res = el('div', 'm2-res'); const card = el('div', 'm2-card');
    card.append(el('h2', r.won ? 'win' : 'lose', r.won ? 'Victory!' : r.draw ? "It's a draw!" : 'Blue wins this time'));
    const fs = el('div', 'fs'); fs.append(el('span', 'r', String(r.red)), el('i', null, '-'), el('span', 'b', String(r.blue))); card.append(fs);
    card.append(el('div', 'sub', r.won ? 'Great teamwork, captain!' : 'Pass to your teammates and shoot from close range.'));
    const btns = el('div', 'm2-btns'); const again = el('button', 'again', 'Rematch'); again.onclick = () => M.restart(); btns.append(again);
    if (r.won) { const c = el('button', 'cont', 'Continue'); c.onclick = () => { this.res?.remove(); M.continue(); }; btns.append(c); }
    else { const c = el('button', 'close', 'Keep kicking'); c.onclick = () => { this.res.style.display = 'none'; }; btns.append(c); }
    card.append(btns); this.res.append(card); this.root.append(this.res);
    resultKeys(this.res, btns.children[0], btns.children[1]);
  }
  dispose() { this.drawn?.stop(); if (this.root) this.root.remove(); this.root = null; this.ok = false; }
}
