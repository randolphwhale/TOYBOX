// W7-04 Starport HUD. Self-mounting overlay under #ui (falls back to body); driven by systems/dogfight.js frameUpdate ->
// update(state). Shows (while flying a craft): gun reticle + speed, lock-on bracket (closing as the lock builds, red when
// locked) with the target's callsign, hull bar and distance, markers for fighters / slalom gate / docking bay (on-screen pips,
// off-screen edge arrows), bandit and wingman counts, "on your six" warning, hit vignette and hit marker. Always: slalom timer
// pill, docking guide (speed / alignment / hold), big flash text. Hides itself when updates stop (world disposed).
// Safe in node: without a DOM every method is a no-op.
import { glyphText } from '../../input/glyphs.js';
let inst = null;
const CSS = `
.w7df{position:absolute;inset:0;pointer-events:none;z-index:30;font-family:var(--font,system-ui,sans-serif);color:#fff;overflow:hidden}
.w7df .ret{position:absolute;left:0;top:0;width:46px;height:46px;margin:-23px 0 0 -23px;border:2px solid #9ff6ffcc;border-radius:50%;display:none;box-shadow:0 0 8px #3ff0ff66}
.w7df .ret i{position:absolute;left:50%;top:50%;width:4px;height:4px;margin:-2px;border-radius:50%;background:#fff}
.w7df .ret b{position:absolute;left:50%;top:54px;transform:translateX(-50%);font-size:12px;font-weight:900;white-space:nowrap;text-shadow:0 2px 0 #0008;color:#cffcff}
.w7df .ret.hm{border-color:#fff}
.w7df .ret .x{position:absolute;inset:-12px;display:none;color:#ffe14d;font-weight:900;font-size:30px;line-height:68px;text-align:center;text-shadow:0 0 8px #ff8a00}
.w7df .ret.hm .x{display:block}
.w7df .tb{position:absolute;left:0;top:0;width:80px;height:80px;display:none;transition:width .08s,height .08s}
.w7df .tb .c{position:absolute;width:16px;height:16px;border:3px solid #ffd23f}
.w7df .tb .c0{left:0;top:0;border-right:0;border-bottom:0}.w7df .tb .c1{right:0;top:0;border-left:0;border-bottom:0}
.w7df .tb .c2{left:0;bottom:0;border-right:0;border-top:0}.w7df .tb .c3{right:0;bottom:0;border-left:0;border-top:0}
.w7df .tb.lk .c{border-color:#ff3b3b;filter:drop-shadow(0 0 4px #ff3b3b)}
.w7df .tb .info{position:absolute;left:50%;top:100%;margin-top:6px;transform:translateX(-50%);white-space:nowrap;text-align:center;font-weight:900;font-size:12px;text-shadow:0 2px 0 #000a}
.w7df .tb .hb{width:74px;height:6px;margin:3px auto 0;border-radius:4px;background:#0008;overflow:hidden}
.w7df .tb .hb i{display:block;height:100%;background:linear-gradient(90deg,#ff5a3a,#ffd23f)}
.w7df .tb .lt{position:absolute;left:50%;bottom:100%;margin-bottom:4px;transform:translateX(-50%);font-size:12px;font-weight:900;letter-spacing:.15em;color:#ffd23f}
.w7df .tb.lk .lt{color:#ff3b3b;animation:w7dfbl .4s steps(2) infinite}
.w7df .mk{position:absolute;left:0;top:0;display:none;font-weight:900;font-size:11px;text-shadow:0 2px 0 #000a;white-space:nowrap}
.w7df .mk .d{position:absolute;left:-7px;top:-7px;width:14px;height:14px;transform:rotate(45deg);border:2px solid currentColor;border-radius:3px;background:#0004}
.w7df .mk .a{position:absolute;left:-13px;top:-11px;width:0;height:0;border-top:11px solid transparent;border-bottom:11px solid transparent;border-left:22px solid currentColor;display:none;filter:drop-shadow(0 2px 0 #0008)}
.w7df .mk .l{position:absolute;left:12px;top:-7px}
.w7df .mk.off .d{display:none}.w7df .mk.off .a{display:block}.w7df .mk.off .l{left:-20px;top:14px}
.w7df .mk.foe{color:#ff5a4a}.w7df .mk.wing{color:#6fd8ff}.w7df .mk.goal{color:#ffd23f}.w7df .mk.dock{color:#6fff9a}
.w7df .cnt{position:absolute;left:16px;top:112px;background:#0d1430d9;border:2px solid #39e6ff66;border-radius:12px;padding:5px 12px;font-weight:900;font-size:13px;display:none;gap:10px}
.w7df .cnt.on{display:flex}.w7df .cnt .f{color:#ff7a6a}.w7df .cnt .w{color:#8fe4ff}
.w7df .warn{position:absolute;left:50%;top:24%;transform:translateX(-50%);font-weight:900;font-size:clamp(16px,2.2vw,24px);letter-spacing:.08em;color:#fff;background:#d81e1ecc;border-radius:10px;padding:4px 16px;display:none;animation:w7dfbl .5s steps(2) infinite;box-shadow:0 4px 0 #0006}
.w7df .warn.on{display:block}
.w7df .vig{position:absolute;inset:0;box-shadow:inset 0 0 90px 20px #ff1a1a;opacity:0;transition:opacity .25s}
.w7df .vig.on{opacity:.55;transition:none}
.w7df .fl{position:absolute;left:50%;top:36%;transform:translate(-50%,-50%) scale(.8);font-weight:900;font-size:clamp(22px,3.4vw,40px);text-shadow:0 3px 0 #0008,0 0 18px #39e6ff;opacity:0;transition:opacity .25s,transform .25s;white-space:nowrap}
.w7df .fl.on{opacity:1;transform:translate(-50%,-50%) scale(1)}
.w7df .sl{position:absolute;left:50%;top:64px;transform:translateX(-50%);background:#0d1430e6;border:2px solid #ffd23f88;border-radius:999px;padding:6px 18px;font-weight:900;font-size:18px;display:none;gap:14px;align-items:center;box-shadow:0 4px 0 #0005}
.w7df .sl.on{display:flex}.w7df .sl em{font-style:normal;font-size:13px;color:#cfd6ff}.w7df .sl .t{font-variant-numeric:tabular-nums;min-width:78px;text-align:center;color:#ffd23f}
.w7df .sl.pop{animation:w7dfpop .35s}
.w7df .dk{position:absolute;left:50%;bottom:150px;transform:translateX(-50%);background:#0d1430e6;border:2px solid #6fff9a88;border-radius:16px;padding:8px 14px;display:none;min-width:240px;box-shadow:0 4px 0 #0005}
.w7df .dk.on{display:block}
.w7df .dk b{display:block;text-align:center;font-size:14px;margin-bottom:5px;color:#b8ffd0}
.w7df .dk .row{display:flex;align-items:center;gap:8px;font-size:12px;font-weight:800;margin:3px 0}
.w7df .dk .row span{width:58px;color:#cfd6ff}.w7df .dk .row em{font-style:normal;width:50px;text-align:right;font-variant-numeric:tabular-nums}
.w7df .dk .bar{flex:1;height:8px;border-radius:6px;background:#ffffff1c;overflow:hidden;position:relative}
.w7df .dk .bar i{position:absolute;left:0;top:0;bottom:0;background:#6fff9a}
.w7df .dk .bar i.bad{background:#ff6a4a}
.w7df .dk .tip{text-align:center;font-size:13px;font-weight:900;margin-top:5px;color:#ffd23f}
.w7df .dk .tip.ok{color:#6fff9a}
.w7df .hint{position:absolute;left:50%;bottom:118px;transform:translateX(-50%);font-weight:900;font-size:13px;background:#0008;border-radius:999px;padding:4px 14px;display:none}
.w7df .hint.on{display:block}
@keyframes w7dfbl{0%{opacity:1}100%{opacity:.35}}
@keyframes w7dfpop{0%{transform:translateX(-50%) scale(1.15)}100%{transform:translateX(-50%) scale(1)}}
`;
const NOOP = { update() {}, hide() {}, get mounted() { return false; } };
const fmt = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return (m ? m + ':' + (s < 10 ? '0' : '') : '') + s.toFixed(2); };

function build() {
  const doc = globalThis.document; if (!doc?.createElement) return null;
  const el = (cls, tag = 'div') => { const e = doc.createElement(tag); if (cls) e.className = cls; return e; };
  if (!doc.getElementById('w7df-style')) { const s = el('', 'style'); s.id = 'w7df-style'; s.textContent = CSS; doc.head?.appendChild(s); }
  const root = el('w7df');
  const vig = el('vig');
  const ret = el('ret'); const retDot = el('', 'i'), retSpd = el('', 'b'), retX = el('x'); retX.textContent = '×'; ret.append(retDot, retSpd, retX);
  const tb = el('tb'); for (let i = 0; i < 4; i++) tb.append(el('c c' + i));
  const tbLt = el('lt'), tbInfo = el('info'), tbName = el('', 'div'), tbHb = el('hb'), tbHbI = el('', 'i'), tbDist = el('', 'div'); tbHb.append(tbHbI); tbInfo.append(tbName, tbHb, tbDist); tb.append(tbLt, tbInfo);
  const marks = []; for (let i = 0; i < 14; i++) { const m = el('mk'); const d = el('d'), a = el('a'), l = el('l'); m.append(d, a, l); m._a = a; m._l = l; marks.push(m); }
  const cnt = el('cnt'), cntF = el('f', 'span'), cntW = el('w', 'span'); cnt.append(cntF, cntW);
  const warn = el('warn'); warn.textContent = 'BANDIT ON YOUR SIX!';
  const fl = el('fl'), sl = el('sl'), dk = el('dk'), hint = el('hint');
  root.append(vig, ...marks, tb, ret, cnt, warn, sl, dk, hint, fl);
  const host = () => doc.getElementById('ui') || doc.body;
  let last = {}, lastT = 0, timer = null;
  const set = (k, v, fn) => { if (last[k] !== v) { last[k] = v; fn(v); } };
  const api = {
    get mounted() { return !!root.parentNode; },
    update(st) {
      const h = host(); if (h && root.parentNode !== h) h.appendChild(root);
      lastT = Date.now();
      if (!timer) timer = setInterval(() => { if (Date.now() - lastT > 600) api.hide(); }, 400);
      root.style.display = '';
      const W = root.clientWidth || globalThis.innerWidth || 1280, H = root.clientHeight || globalThis.innerHeight || 720;
      const px = (x) => (x * 0.5 + 0.5) * W, py = (y) => (0.5 - y * 0.5) * H;
      // reticle
      const r = st.flying && st.reticle;
      ret.style.display = r ? 'block' : 'none';
      root.classList.toggle('fly', !!r); // hides the generic flight reticle (hud2.css): one crosshair while dogfighting
      if (r) {
        ret.style.transform = `translate(${px(r.x).toFixed(1)}px,${py(r.y).toFixed(1)}px)`;
        set('spd', st.parked ? 'P' : st.speed, () => { retSpd.textContent = st.parked ? 'PARKED' : st.speed + ' m/s'; });
        set('hm', st.hitMark, (v) => ret.classList.toggle('hm', !!v));
      }
      // target bracket
      const t = st.target;
      tb.style.display = t && t.on ? 'block' : 'none';
      if (t && t.on) {
        const sz = Math.round(44 + (1 - t.lock) * 46);
        tb.style.width = tb.style.height = sz + 'px';
        tb.style.transform = `translate(${(px(t.x) - sz / 2).toFixed(1)}px,${(py(t.y) - sz / 2).toFixed(1)}px) rotate(${t.locked ? 0 : ((1 - t.lock) * 45).toFixed(1)}deg)`;
        set('tlk', t.locked, (v) => { tb.classList.toggle('lk', v); tbLt.textContent = v ? 'LOCKED' : 'LOCKING'; });
        set('tnm', t.name, (v) => { tbName.textContent = v; });
        set('thp', t.hp == null ? -1 : Math.round(t.hp * 100), (v) => { tbHb.style.display = v < 0 ? 'none' : ''; tbHbI.style.width = Math.max(0, v) + '%'; });
        set('tds', t.dist, (v) => { tbDist.textContent = v + ' m'; });
      }
      // markers (an off-screen locked target gets an arrow too)
      const list = st.marks.slice();
      if (t && !t.on) list.unshift({ x: t.x, y: t.y, on: false, kind: 'foe', d: t.dist, label: t.locked ? 'LOCK' : '' });
      for (let i = 0; i < marks.length; i++) {
        const m = marks[i], k = list[i];
        if (!k || (!st.flying && k.kind !== 'goal')) { if (m._on !== false) { m._on = false; m.style.display = 'none'; } continue; }
        if (m._on !== true) { m._on = true; m.style.display = 'block'; }
        if (m._kind !== k.kind) { m._kind = k.kind; m.className = 'mk ' + k.kind + (k.on ? '' : ' off'); m._off = !k.on; }
        if (m._off !== !k.on) { m._off = !k.on; m.classList.toggle('off', !k.on); }
        let X, Y;
        if (k.on) { X = px(k.x); Y = py(k.y); m._a.style.transform = ''; }
        else {
          const ang = Math.atan2(-k.y, k.x), rx = W / 2 - 34, ry = H / 2 - 34;
          X = W / 2 + Math.cos(ang) * rx; Y = H / 2 + Math.sin(ang) * ry;
          m._a.style.transform = `rotate(${(ang * 180 / Math.PI).toFixed(0)}deg)`;
        }
        m.style.transform = `translate(${X.toFixed(1)}px,${Y.toFixed(1)}px)`;
        const lt = (k.label ? k.label + ' ' : '') + (k.d != null ? k.d + 'm' : '');
        if (m._lt !== lt) { m._lt = lt; m._l.textContent = lt; }
      }
      // counts / warning / vignette / flash
      const c = st.counts && st.flying ? st.counts : null;
      set('cnt', c ? c.foes + '|' + c.wings : null, () => { cnt.classList.toggle('on', !!c); if (c) { cntF.textContent = `Bandits ${c.foes}`; cntW.textContent = c.wings ? `Wings ${c.wings}` : ''; } });
      set('warn', !!(st.warn && st.flying), (v) => warn.classList.toggle('on', v));
      set('vig', !!st.hit, (v) => vig.classList.toggle('on', v));
      set('fl', st.flash || null, (v) => { fl.classList.toggle('on', !!v); if (v) fl.textContent = v; });
      set('hint', st.flying && st.parked ? 1 : 0, (v) => { hint.classList.toggle('on', !!v); try { hint.innerHTML = glyphText('Parked · {vehicle:jump} boost or steer to throttle up'); } catch (e) { hint.textContent = 'Parked · boost or steer to throttle up'; } });
      // slalom pill
      const s = st.slalom;
      const sk = s ? (s.done ? 'd' + s.t.toFixed(2) + s.msg : `${s.next}/${s.total}|${s.t.toFixed(1)}|${s.best}`) : null;
      set('sl', sk, () => {
        sl.classList.toggle('on', !!s); if (!s) return;
        sl.textContent = '';
        const add = (txt, cls, tag = 'span') => { const e = el(cls, tag); e.textContent = txt; sl.append(e); };
        if (s.done) { add('Slalom', '', 'em'); add(fmt(s.t) + ' s', 't'); add(s.msg || '', '', 'em'); }
        else { add(`Gate ${s.next}/${s.total}`, '', 'em'); add(fmt(s.t), 't'); if (s.best) add(`Best ${fmt(s.best)}`, '', 'em'); }
      });
      set('slp', s?.flash ? 1 : 0, (v) => { if (v) { sl.classList.remove('pop'); void sl.offsetWidth; sl.classList.add('pop'); } });
      // docking guide
      const d = st.dock;
      const dkk = d ? (d.done ? 'done' : `${d.speed?.toFixed(1)}|${Math.round(d.alignDeg)}|${Math.round(d.offset * 10)}|${Math.round((d.hold || 0) * 20)}|${d.inside}`) : null;
      set('dk', dkk, () => {
        dk.classList.toggle('on', !!d); if (!d) return;
        dk.textContent = '';
        const b = el('', 'b'); b.textContent = d.done ? 'Docked!' : `Docking · ${d.label || 'Bay'}`; dk.append(b);
        if (d.done) return;
        const row = (name, frac, bad, txt) => { const r = el('row'), n = el('', 'span'), br = el('bar'), i = el(bad ? 'bad' : '', 'i'), e = el('', 'em'); n.textContent = name; i.style.width = Math.round(Math.max(0.04, Math.min(1, frac)) * 100) + '%'; br.append(i); e.textContent = txt; r.append(n, br, e); dk.append(r); };
        row('Speed', d.speed / Math.max(1, d.maxSpeed * 2), !d.slowOk, d.speed.toFixed(1) + '/' + d.maxSpeed);
        row('Heading', 1 - Math.min(1, d.alignDeg / 90), !d.alignOk, Math.round(d.alignDeg) + '°');
        row('Centre', 1 - Math.min(1, d.offset), d.offset > 0.7, Math.round((1 - Math.min(1, d.offset)) * 100) + '%');
        if (d.inside && d.slowOk && d.alignOk) row('Hold', d.hold || 0, false, '');
        const tip = el('tip' + (d.inside && d.slowOk && d.alignOk ? ' ok' : ''));
        tip.textContent = !d.alignOk ? 'Point the nose into the bay' : !d.slowOk ? 'Too fast: brake (crouch)' : !d.inside ? 'Fly in slowly…' : 'Hold steady…';
        dk.append(tip);
      });
    },
    hide() { root.style.display = 'none'; last = {}; for (const m of marks) { m._on = undefined; m._kind = undefined; m._lt = undefined; } ret._on = undefined; if (timer) { clearInterval(timer); timer = null; } root.parentNode?.removeChild(root); },
  };
  return api;
}
export function dogfightUI() { if (!inst) inst = build() || NOOP; return inst; }
