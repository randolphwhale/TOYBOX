// W6-02 Volley HUD: top-centre scoreboard for the active court (YOU | sport + call | RIVAL), serve dot, tennis games,
// centre banner on points (OUT! / ACE! / WINNER! / HIT!), and a control hint line. Self-mounting under #ui; no-op headless.
// new VolleyHud().update(court | null, dt) each frame (court = systems/volley.js Court); dispose() removes it.
import { tennisCall } from '../../systems/volley.js';
import { glyphText } from '../../input/glyphs.js';

const CSS = `
.vb { position:absolute; inset:0; pointer-events:none; color:#fff; font-family:var(--font, system-ui, sans-serif); z-index:30; }
.vb.off { display:none; }
.vb-top { position:absolute; bottom:16px; left:50%; transform:translateX(-50%); display:flex; flex-direction:column-reverse; align-items:center; gap:4px; }
.vb-sb { display:flex; align-items:stretch; border-radius:18px; overflow:hidden; box-shadow:0 4px 0 rgba(0,0,0,.18); }
.vb-sb > div { display:flex; align-items:center; gap:8px; padding:6px 14px; font:900 14px var(--font, system-ui); }
.vb-sb .me { background:linear-gradient(180deg,#ff8a5c,#e8552f); }
.vb-sb .op { background:linear-gradient(180deg,#5a95ff,#2f6fe6); flex-direction:row-reverse; }
.vb-sb .n { font:900 32px/1 var(--font, system-ui); min-width:28px; text-align:center; font-variant-numeric:tabular-nums; text-shadow:0 2px 0 rgba(0,0,0,.2); }
.vb-sb .n.bump { animation:vbbump .5s cubic-bezier(.3,1.8,.5,1); }
.vb-sb .dot { width:10px; height:10px; border-radius:50%; background:#ffe14d; box-shadow:0 0 8px #ffe14d; visibility:hidden; }
.vb-sb .dot.on { visibility:visible; }
.vb-sb .mid { background:rgba(30,34,60,.88); flex-direction:column; gap:1px !important; min-width:132px; justify-content:center; padding:4px 12px !important; }
.vb-sb .mid b { font:900 22px/1.05 var(--font, system-ui); letter-spacing:.3px; white-space:nowrap; }
.vb-sb .mid small { font:800 10px var(--font, system-ui); opacity:.85; letter-spacing:.5px; text-transform:uppercase; white-space:nowrap; }
.vb-hint { font:800 12px var(--font, system-ui); background:rgba(30,34,60,.6); padding:3px 12px; border-radius:999px; white-space:nowrap; }
.vb-ban { position:absolute; left:50%; top:27%; transform:translate(-50%,-50%); text-align:center; white-space:nowrap; opacity:0; transition:opacity .2s; }
.vb-ban.on { opacity:1; }
.vb-ban.pop { animation:vbpop .45s cubic-bezier(.3,1.6,.5,1); }
.vb-ban b { display:block; font:900 64px/1 var(--font, system-ui); text-shadow:0 5px 0 rgba(0,0,0,.25), 0 0 26px rgba(0,0,0,.2); }
.vb-ban.big b { font-size:96px; color:#ffd23f; }
.vb-ban small { display:block; font:900 20px var(--font, system-ui); margin-top:6px; text-shadow:0 2px 0 rgba(0,0,0,.35); }
.vb-ban.player b { color:#ffb36b; } .vb-ban.rival b { color:#7fb0ff; }
@keyframes vbbump { from { transform:scale(1.8); } }
@keyframes vbpop { from { transform:translate(-50%,-50%) scale(.3); opacity:0; } }
`;
let cssDone = false;
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

export class VolleyHud {
  constructor() {
    if (typeof document === 'undefined') { this.root = null; return; }
    if (!cssDone || !document.getElementById('vb-style')) { const s = el('style'); s.id = 'vb-style'; s.textContent = CSS; document.head.appendChild(s); cssDone = true; }
    const root = this.root = el('div', 'vb off');
    const top = el('div', 'vb-top'), sb = el('div', 'vb-sb');
    const me = el('div', 'me'), op = el('div', 'op'), mid = el('div', 'mid');
    this.meN = el('span', 'n', '0'); this.opN = el('span', 'n', '0'); this.meDot = el('i', 'dot'); this.opDot = el('i', 'dot');
    this.meL = el('span', '', 'YOU'); this.opL = el('span', '', 'RIVAL');
    me.append(this.meL, this.meN, this.meDot); op.append(this.opL, this.opN, this.opDot);
    this.call = el('b', '', ''); this.sub = el('small', '', ''); mid.append(this.call, this.sub);
    sb.append(me, mid, op); this.hint = el('div', 'vb-hint', '');
    top.append(sb, this.hint);
    this.ban = el('div', 'vb-ban'); this.banB = el('b'); this.banS = el('small'); this.ban.append(this.banB, this.banS);
    root.append(top, this.ban);
    (document.getElementById('ui') || document.body).appendChild(root);
    this.sig = ''; this.banSig = null; this.last = { me: 0, op: 0 };
  }
  update(c, dt) {
    const root = this.root; if (!root) return;
    root.classList.toggle('off', !c);
    if (!c) return;
    const tennis = c.D.scoring === 'tennis', me = c.scoreOf('player'), op = c.scoreOf('rival');
    let call, sub;
    if (c.dodge) { call = 'DODGEBALL'; sub = `first to ${c.target} hits`; }
    else if (tennis) { call = c.state === 'over' ? 'GAME SET' : tennisCall(c.pts.player, c.pts.rival); sub = `${c.label} · games to ${c.target}`; }
    else { call = c.label.toUpperCase(); sub = `first to ${c.target} · win by 2`; }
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
  dispose() { this.root?.remove(); this.root = null; }
}
function bump(n) { n.classList.remove('bump'); void n.offsetWidth; n.classList.add('bump'); }
