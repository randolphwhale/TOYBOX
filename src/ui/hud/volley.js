// W6-02 Volley HUD: top-centre scoreboard for the active court (YOU | sport + call | RIVAL), serve dot, tennis games,
// centre banner on points (OUT! / ACE! / WINNER! / HIT!), and a control hint line. Self-mounting under #ui; no-op headless.
// new VolleyHud().update(court | null, dt) each frame (court = systems/volley.js Court); dispose() removes it.
import { mirror, units } from '../handheld/mirror.js';
import { tennisCall } from '../../systems/volley.js';
import { glyphText } from '../../input/glyphs.js';

const CSS = `
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.vb { position:absolute; inset:0; pointer-events:none; color:#fff; z-index:30; } .vb.off { display:none; } .vb * { box-sizing:border-box; }
.vb-top { position:absolute; top:7u; left:50%; transform:translateX(-50%); display:flex; flex-direction:column; align-items:center; gap:5u; } .vb-sb { display:flex; align-items:center; gap:10u; } .vb-sb .me, .vb-sb .op { position:relative; min-width:56u; height:38u; padding:0 9u 5u; display:flex; align-items:center; justify-content:center; --hh:patch red knit 9; } .vb-sb .op { --hh:patch #3b7bdc knit 9; } .vb-sb .me > span:not(.n), .vb-sb .op > span:not(.n) { display:none; } .vb-sb .n { font-size:27u; font-weight:800; --hh-text:rim red; } .vb-sb .op .n { --hh-text:rim #3b7bdc; } .vb-sb .n.bump { animation:vbbump .35s ease-out; }
.vb-sb .dot { position:absolute; bottom:-9u; left:50%; margin-left:-7u; width:14u; height:14u; visibility:hidden; --hh:badge gold; } .vb-sb .dot.on { visibility:visible; } .vb-sb .mid { display:flex; flex-direction:column; align-items:center; gap:2u; } .vb-sb .mid b { font-size:19u; font-weight:800; white-space:nowrap; --hh-text:bare; } .vb-sb .mid small { font-size:14u; white-space:nowrap; --hh-text:bare; }
.vb-hint { position:absolute; left:50%; bottom:30u; transform:translateX(-50%); font-size:16u; color:#5b3a2b; padding:5u 13u 9u; white-space:nowrap; display:flex; align-items:center; gap:3u; --hh:strip teal; }
.vb-ban { position:absolute; left:50%; top:31%; transform:translate(-50%,-50%); display:flex; flex-direction:column; align-items:center; gap:6u; white-space:nowrap; opacity:0; transition:opacity .2s; } .vb-ban.on { opacity:1; } .vb-ban.pop { animation:vbpop .3s ease-out; } .vb-ban b { font-size:42u; font-weight:800; --hh-text:bare; } .vb-ban.big b { font-size:56u; color:#ffd84a; } .vb-ban small { font-size:18u; color:#5b3a2b; padding:5u 14u 9u; --hh:strip gold; } .vb-ban small:empty { display:none; } .vb-ban.player b { color:#ffc09a; } .vb-ban.rival b { color:#a9ccff; }
@keyframes vbbump { 40% { transform:translateY(-6u); } } @keyframes vbpop { from { transform:translate(-50%,-80%); opacity:0; } }
`;
let cssDone = false;
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

export class VolleyHud {
  constructor() {
    if (typeof document === 'undefined') { this.root = null; return; }
    if (!cssDone || !document.getElementById('vb-style')) { const s = el('style'); s.id = 'vb-style'; s.textContent = units(CSS); document.head.appendChild(s); cssDone = true; }
    const root = this.root = el('div', 'vb off');
    const top = el('div', 'vb-top'), sb = el('div', 'vb-sb');
    const me = el('div', 'me'), op = el('div', 'op'), mid = el('div', 'mid');
    this.meN = el('span', 'n', '0'); this.opN = el('span', 'n', '0'); this.meDot = el('i', 'dot'); this.opDot = el('i', 'dot');
    this.meL = el('span', '', 'YOU'); this.opL = el('span', '', 'RIVAL');
    me.append(this.meL, this.meN, this.meDot); op.append(this.opL, this.opN, this.opDot);
    this.call = el('b', '', ''); this.sub = el('small', '', ''); mid.append(this.call, this.sub);
    sb.append(me, mid, op); this.hint = el('div', 'vb-hint', '');
    top.append(sb);
    this.ban = el('div', 'vb-ban'); this.banB = el('b'); this.banS = el('small'); this.ban.append(this.banB, this.banS);
    root.append(top, this.hint, this.ban);
    (document.getElementById('ui') || document.body).appendChild(root); this.drawn = mirror(root, { hud: true });
    this.sig = ''; this.banSig = null; this.last = { me: 0, op: 0 };
  }
  update(c, dt) {
    const root = this.root; if (!root) return;
    root.classList.toggle('off', !c);
    if (!c) return;
    const tennis = c.D.scoring === 'tennis', me = c.scoreOf('player'), op = c.scoreOf('rival');
    let call, sub;
    if (c.dodge) { call = 'Dodgeball'; sub = `first to ${c.target} hits`; }
    else if (tennis) { call = c.state === 'over' ? 'Game set' : tennisCall(c.pts.player, c.pts.rival); sub = `${c.label} · games to ${c.target}`; }
    else { call = c.label; sub = `first to ${c.target} · win by 2`; }
    const serving = c.dodge ? null : c.server;
    // fx_pingpong request: a court (or its sport) may override the control hint line: c.hint / c.D.hint (string, {action} glyphs;
    // '' hides it) or a function (court) -> string; this.hintOverride (setHint) wins over both
    const ov = this.hintOverride != null ? this.hintOverride : c.hint != null ? c.hint : c.D?.hint;
    const hint = ov != null ? String(typeof ov === 'function' ? ov(c) ?? '' : ov) : c.state === 'over' ? '' : c.dodge ? 'Grab a ball, throw it at a rival · {attack} catch a throw'
      : c.state === 'serve' && serving === 'player' ? '{attack} Serve' + (c.autoSwing ? ' (auto-swing on)' : '')
      : c.swingHint?.() || '{attack} when the ball is near · aim with your facing · {jump} smash';
    const sig = `${me}|${op}|${call}|${sub}|${serving}|${hint}`;
    if (sig !== this.sig) {
      this.sig = sig;
      this.meN.textContent = String(me); this.opN.textContent = String(op); this.call.textContent = call; this.sub.textContent = sub; try { this.hint.innerHTML = glyphText(hint.replace(/[&<>]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[ch])); } catch (e) { this.hint.textContent = hint; }
      this.hint.style.display = hint ? '' : 'none';
      this.meDot.classList.toggle('on', serving === 'player'); this.opDot.classList.toggle('on', serving === 'rival');
      if (me !== this.last.me) bump(this.meN); if (op !== this.last.op) bump(this.opN);
      this.last.me = me; this.last.op = op;
    }
    const B = c.banner;
    if (B !== this.banSig) {
      this.banSig = B;
      if (B) {
        this.banB.textContent = B.text; this.banS.textContent = B.sub || '';
        this.ban.className = 'vb-ban on' + (B.side ? ' ' + B.side : '') + (B.big ? ' big' : '');
        void this.ban.offsetWidth; this.ban.classList.add('pop');
      } else this.ban.className = 'vb-ban';
    }
  }
  setHint(text) { this.hintOverride = text ?? null; this.sig = null; } // null = the stock hint
  dispose() { this.drawn?.stop(); this.root?.remove(); this.root = null; }
}
function bump(n) { n.classList.remove('bump'); void n.offsetWidth; n.classList.add('bump'); }
