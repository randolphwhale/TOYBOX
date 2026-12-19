// W3-12 Match Day HUD (W3-games stream). Mounted under #ui by the match controller (removed on dispose).
// Top centre scoreboard (RED you | clock | BLUE), sport + golden-goal tag, centre banners (kickoff / goal / full time),
// results card with Rematch / Continue.
import { SPORT_LABEL } from '../../systems/match.js';
import { domNav, hintHTML } from './menunav.js';

const CSS = `
.m2 { position: absolute; inset: 0; pointer-events: none; color: #fff; font-family: var(--font, system-ui); }
.m2-top { position: absolute; top: 6px; left: 50%; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; gap: 4px; }
.m2-sb { display: flex; align-items: stretch; border-radius: 18px; overflow: hidden; box-shadow: 0 4px 0 rgba(0,0,0,.15); }
.m2-sb > div { display: flex; align-items: center; gap: 10px; padding: 6px 16px; font: 900 15px var(--font); }
.m2-sb .red { background: linear-gradient(180deg, #ff6b6b, #e03f3f); }
.m2-sb .blue { background: linear-gradient(180deg, #5a95ff, #2f6fe6); flex-direction: row-reverse; }
.m2-sb .sc { font: 900 34px/1 var(--font); text-shadow: 0 2px 0 rgba(0,0,0,.2); min-width: 30px; text-align: center; font-variant-numeric: tabular-nums; }
.m2-sb .sc.bump { animation: m2bump .5s cubic-bezier(.3,1.8,.5,1); }
.m2-sb .clk { background: rgba(30,34,60,.85); font: 900 26px/1 var(--font); font-variant-numeric: tabular-nums; min-width: 120px; justify-content: center; flex-direction: column; gap: 2px !important; padding: 4px 12px !important; }
.m2-sb .clk small { font: 800 10px var(--font); opacity: .85; letter-spacing: .4px; white-space: nowrap; }
.m2-sb .clk small.gold { color: #ffd23f; }
.m2-sb .clk.low { color: #ffb0b0; }
@keyframes m2bump { from { transform: scale(1.8); } }
@keyframes m2blink { to { filter: brightness(1.25); } }
.m2-ban { position: absolute; left: 50%; top: 34%; transform: translate(-50%, -50%); text-align: center; white-space: nowrap; }
.m2-ban b { display: block; font: 900 92px/1 var(--font); text-shadow: 0 5px 0 rgba(0,0,0,.25), 0 0 30px rgba(0,0,0,.2); }
.m2-ban small { display: block; font: 900 24px var(--font); margin-top: 6px; text-shadow: 0 2px 0 rgba(0,0,0,.3); }
.m2-ban.red b { color: #ff6b6b; } .m2-ban.blue b { color: #6aa1ff; }
.m2-ban.pop { animation: m2pop .5s cubic-bezier(.3,1.6,.5,1); }
@keyframes m2pop { from { transform: translate(-50%,-50%) scale(.3); opacity: 0; } }
.m2-res { position: absolute; inset: 0; display: grid; place-items: center; background: rgba(20,24,48,.35); pointer-events: auto; }
.m2-card { background: #fff; color: #2a3252; border-radius: 26px; padding: 22px 30px 18px; min-width: 340px; text-align: center; box-shadow: 0 8px 0 rgba(0,0,0,.15), 0 20px 60px rgba(0,0,0,.3); }
.m2-card h2 { margin: 0; font: 900 30px var(--font); }
.m2-card h2.win { color: #f0a800; } .m2-card h2.lose { color: #5b6488; }
.m2-card .fs { display: flex; justify-content: center; align-items: center; gap: 16px; margin: 12px 0 4px; font: 900 44px var(--font); }
.m2-card .fs .r { color: #e03f3f; } .m2-card .fs .b { color: #2f6fe6; } .m2-card .fs i { font-style: normal; color: #c3c9de; font-size: 30px; }
.m2-card .sub { font: 700 14px var(--font); color: #5b6488; }
.m2-btns { display: flex; gap: 10px; justify-content: center; margin-top: 14px; }
.m2-btns button { pointer-events: auto; border: 0; border-radius: 14px; padding: 10px 18px; font: 900 15px var(--font); cursor: pointer; box-shadow: 0 4px 0 rgba(0,0,0,.15); }
.m2-btns .again { background: #34c768; color: #fff; } .m2-btns .cont { background: #ffc61a; color: #2a3252; } .m2-btns .close { background: #e9eefa; color: #2a3252; }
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
  const hint = document.createElement('div'); hint.className = 'kh'; hint.style.cssText = 'margin-top:10px;font:700 12px var(--font, sans-serif);opacity:.75;text-align:center';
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
    if (!cssDone) { cssDone = true; const s = el('style'); s.textContent = CSS; document.head.append(s); }
    this.root = el('div', 'm2'); document.getElementById('ui').append(this.root);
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
    const tg = M.golden && M.state !== 'over' ? 'GOLDEN GOAL' : M.state === 'kickoff' ? `KICK OFF IN ${Math.max(1, Math.ceil(3 - M.stateT))}` : `${SPORT_LABEL[M.sport].toUpperCase()} ${M.teamSize}v${M.teamSize}`;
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
  dispose() { if (this.root) this.root.remove(); this.root = null; this.ok = false; }
}
