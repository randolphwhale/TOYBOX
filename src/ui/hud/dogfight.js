// W7-04 Starport HUD. Self-mounting overlay under #ui (falls back to body); driven by systems/dogfight.js frameUpdate ->
// update(state). Shows (while flying a craft): gun reticle + speed, lock-on bracket (closing as the lock builds, red when
// locked) with the target's callsign, hull bar and distance, markers for fighters / slalom gate / docking bay (on-screen pips,
// off-screen edge arrows), bandit and wingman counts, "on your six" warning, hit vignette and hit marker. Always: slalom timer
// pill, docking guide (speed / alignment / hold), big flash text. Hides itself when updates stop (world disposed).
// Safe in node: without a DOM every method is a no-op.
import { mirror, units } from '../handheld/mirror.js';
import { glyphText } from '../../input/glyphs.js';
let inst = null;
const CSS = `
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.w7df{position:absolute;inset:0;pointer-events:none;z-index:30;color:#fff;overflow:hidden} .w7df *{box-sizing:border-box}
.w7df .ret{position:absolute;left:0;top:0;width:38u;height:38u;margin:-19u 0 0 -19u;display:none;--hh:aim} .w7df .ret.hm{--hh:aim gold} .w7df .ret i,.w7df .ret .x{display:none} .w7df .ret b{position:absolute;left:50%;top:41u;transform:translateX(-50%);font-size:14u;font-weight:400;white-space:nowrap;--hh-text:bare}
.w7df .tb{position:absolute;left:0;top:0;width:80px;height:80px;display:none;transition:width .08s,height .08s;--hh:corners gold} .w7df .tb.lk{--hh:corners red} .w7df .tb .c{display:none} .w7df .tb .info{position:absolute;left:50%;top:100%;margin-top:4u;transform:translateX(-50%);white-space:nowrap;text-align:center;font-size:14u} .w7df .tb .info *{--hh-text:bare} .w7df .tb .hb{width:48u;height:8u;margin:3u auto;--hh:sunk #ecd8ae 4} .w7df .tb .hb i{display:block;height:100%;min-width:7u;--hh:plain red 4} .w7df .tb .lt{display:none}
.w7df .mk{position:absolute;left:0;top:0;display:none;font-size:14u;white-space:nowrap;--k:#ffc62e} .w7df .mk .d{position:absolute;left:-7u;top:-7u;width:14u;height:14u;--hh:badge var(--k)} .w7df .mk .a{position:absolute;left:-12u;top:-12u;width:24u;height:24u;transform:none !important;display:none;--hh-v:var(--ang,0);--hh:arrow var(--k)} .w7df .mk .l{position:absolute;left:10u;top:-7u;--hh-text:bare} .w7df .mk.off .d{display:none} .w7df .mk.off .a{display:block} .w7df .mk.off .l{left:-14u;top:13u} .w7df .mk.r .l{left:auto;right:10u} .w7df .mk.off.r .l{right:-14u} .w7df .mk.foe{--k:#e3344f} .w7df .mk.wing{--k:#45b8e8} .w7df .mk.dock{--k:#5fb648}
.w7df .cnt{position:absolute;left:10u;top:44u;font-size:17u;display:none;gap:12u} .w7df .cnt.on{display:flex} .w7df .cnt *{--hh-text:bare} .w7df .cnt .f{color:#ffb3a8} .w7df .cnt .w{color:#bfe9ff}
.w7df .warn{position:absolute;left:50%;top:22%;transform:translateX(-50%);font-weight:800;font-size:20u;padding:6u 24u 8u 16u;white-space:nowrap;display:none;--hh:ribbon red;--hh-text:rim red} .w7df .warn.on{display:block} .w7df .vig{position:absolute;inset:0;box-shadow:inset 0 0 90px 20px #ff1a1a;opacity:0;transition:opacity .25s} .w7df .vig.on{opacity:.55;transition:none}
.w7df .fl{position:absolute;left:50%;top:34%;transform:translate(-50%,-50%);font-weight:800;font-size:32u;opacity:0;transition:opacity .25s;white-space:nowrap;--hh-text:bare} .w7df .fl.on{opacity:1}
.w7df .sl{position:absolute;left:50%;top:9u;transform:translateX(-50%);font-size:17u;display:none;gap:13u;align-items:center;white-space:nowrap} .w7df .sl.on{display:flex} .w7df .sl *{--hh-text:bare} .w7df .sl em{font-style:normal} .w7df .sl .t{min-width:60u;text-align:center;font-size:23u;font-weight:800}
.w7df .dk{position:absolute;left:50%;bottom:12u;transform:translateX(-50%);color:#5b3a2b;padding:7u 14u 12u;display:none;min-width:210u;--hh:strip leaf} .w7df .dk.on{display:block} .w7df .dk b{display:block;text-align:center;font-size:18u;font-weight:800;margin-bottom:4u} .w7df .dk .row{display:flex;align-items:center;gap:7u;font-size:15u;margin:3u 0} .w7df .dk .row span{width:56u} .w7df .dk .row em{display:none} .w7df .dk .bar{flex:1;height:9u;position:relative;--hh:sunk #ecd8ae 4} .w7df .dk .bar i{position:absolute;left:0;top:0;bottom:0;--hh:plain leaf 4} .w7df .dk .bar i.bad{--hh:plain red 4} .w7df .dk .tip{text-align:center;font-size:15u;margin-top:5u;color:#c4283f} .w7df .dk .tip.ok{color:#2c7a2a}
.w7df .hint{position:absolute;left:50%;bottom:34u;transform:translateX(-50%);font-size:16u;color:#5b3a2b;padding:5u 13u 9u;white-space:nowrap;display:none;--hh:strip teal} .w7df .hint.on{display:block}
`;
const NOOP = { update() {}, hide() {}, get mounted() { return false; } };
const fmt = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return (m ? m + ':' + (s < 10 ? '0' : '') : '') + s.toFixed(2); };

function build() {
  const doc = globalThis.document; if (!doc?.createElement) return null;
  const el = (cls, tag = 'div') => { const e = doc.createElement(tag); if (cls) e.className = cls; return e; };
  if (!doc.getElementById('w7df-style')) { const s = el('', 'style'); s.id = 'w7df-style'; s.textContent = units(CSS); doc.head?.appendChild(s); }
  const root = el('w7df');
  const vig = el('vig hh-keep');
  const ret = el('ret'); const retDot = el('', 'i'), retSpd = el('', 'b'), retX = el('x'); retX.textContent = '×'; ret.append(retDot, retSpd, retX);
  const tb = el('tb'); for (let i = 0; i < 4; i++) tb.append(el('c c' + i));
  const tbLt = el('lt'), tbInfo = el('info'), tbName = el('', 'div'), tbHb = el('hb'), tbHbI = el('', 'i'), tbDist = el('', 'div'); tbHb.append(tbHbI); tbInfo.append(tbName, tbHb, tbDist); tb.append(tbLt, tbInfo);
  const marks = []; for (let i = 0; i < 14; i++) { const m = el('mk'); const d = el('d'), a = el('a'), l = el('l'); m.append(d, a, l); m._a = a; m._l = l; marks.push(m); }
  const cnt = el('cnt'), cntF = el('f', 'span'), cntW = el('w', 'span'); cnt.append(cntF, cntW);
  const warn = el('warn'); warn.textContent = 'Bandit behind you!';
  const fl = el('fl'), sl = el('sl'), dk = el('dk'), hint = el('hint');
  root.append(vig, ...marks, tb, ret, cnt, warn, sl, dk, hint, fl); mirror(root, { hud: true });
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
        set('spd', st.parked ? 'P' : st.speed, () => { retSpd.textContent = st.parked ? 'Parked' : st.speed + ' m/s'; });
        set('hm', st.hitMark, (v) => ret.classList.toggle('hm', !!v));
      }
      // target bracket
      const t = st.target;
      tb.style.display = t && t.on ? 'block' : 'none';
      if (t && t.on) {
        const sz = Math.round(44 + (1 - t.lock) * 46);
        tb.style.width = tb.style.height = sz + 'px';
        tb.style.transform = `translate(${(px(t.x) - sz / 2).toFixed(1)}px,${(py(t.y) - sz / 2).toFixed(1)}px)`;
        set('tlk', t.locked, (v) => { tb.classList.toggle('lk', v); tbLt.textContent = v ? 'LOCKED' : 'LOCKING'; });
        set('tnm', t.name, (v) => { tbName.textContent = v; });
        set('thp', t.hp == null ? -1 : Math.round(t.hp * 100), (v) => { tbHb.style.display = v < 0 ? 'none' : ''; tbHbI.style.width = Math.max(0, v) + '%'; });
        set('tds', t.dist, (v) => { tbDist.textContent = v + ' m'; });
      }
      // markers (an off-screen locked target gets an arrow too)
      const list = st.marks.slice();
      if (t && !t.on) list.unshift({ x: t.x, y: t.y, on: false, kind: 'foe', d: t.dist, label: t.locked ? 'Locked' : '' });
      for (let i = 0; i < marks.length; i++) {
        const m = marks[i], k = list[i];
        if (!k || (!st.flying && k.kind !== 'goal')) { if (m._on !== false) { m._on = false; m.style.display = 'none'; } continue; }
        if (m._on !== true) { m._on = true; m.style.display = 'block'; }
        if (m._kind !== k.kind) { m._kind = k.kind; m.className = 'mk ' + k.kind + (k.on ? '' : ' off'); m._off = !k.on; m._r = undefined; }
        if (m._off !== !k.on) { m._off = !k.on; m.classList.toggle('off', !k.on); }
        let X, Y;
        if (k.on) { X = px(k.x); Y = py(k.y); m._a.style.transform = ''; }
        else {
          const ang = Math.atan2(-k.y, k.x), rx = W / 2 - 34, ry = H / 2 - 34;
          X = W / 2 + Math.cos(ang) * rx; Y = H / 2 + Math.sin(ang) * ry;
          m._a.style.setProperty('--ang', (ang * 180 / Math.PI).toFixed(0));
        }
        const r = X > W * (k.on ? 0.8 : 0.4); if (m._r !== r) { m._r = r; m.classList.toggle('r', r); } // its words run towards the middle, not off the screen or over the goals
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
