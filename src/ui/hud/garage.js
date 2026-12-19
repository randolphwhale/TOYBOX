// W7-03 Garage HUD. Self-mounting overlay under #ui (falls back to body); driven by systems/garage.js frameUpdate -> update(state, sys).
// Shows: the garage panel (6 rows with < value > pickers, paint swatch, locked-kit counters, 4 stat bars with a stock marker and a
// x1.22 readout, key hints; rows and arrows are clickable), a driving chip (vehicle name, engine, horn / nitro key hints and a
// nitro gauge), stowed kits, and a short flash line. Hides itself when updates stop (world disposed). No-op without a DOM.
import { hintHTML, actionGlyph, actionKbd } from './menunav.js';
let inst = null;
const CSS = `
.w7ga{position:absolute;inset:0;pointer-events:none;z-index:32;font-family:var(--font,system-ui,sans-serif);color:#fff}
.w7ga .pn{position:absolute;right:22px;top:50%;transform:translateY(-50%);width:min(380px,44vw);background:linear-gradient(180deg,#232a3a,#161b27);border:4px solid #ffc61a;border-radius:20px;padding:12px 14px 12px;box-shadow:0 7px 0 #0007,0 0 0 3px #0005 inset;display:none;pointer-events:auto}
.w7ga .pn.on{display:block;animation:w7gain .32s cubic-bezier(.2,1.5,.4,1)}
.w7ga .hd{display:flex;align-items:center;gap:8px;margin-bottom:8px}
.w7ga .hd b{flex:1;font-weight:900;font-size:19px;letter-spacing:.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.w7ga .hd i{font-style:normal;font-weight:900;font-size:11px;background:repeating-linear-gradient(45deg,#ffc61a 0 8px,#1c1d22 8px 16px);color:#fff;text-shadow:0 1px 2px #000;padding:3px 9px;border-radius:6px}
.w7ga .hd button{pointer-events:auto;border:0;background:#ffffff22;color:#fff;font-weight:900;border-radius:10px;width:28px;height:28px;cursor:pointer}
.w7ga .rw{display:flex;align-items:center;gap:6px;padding:5px 6px;border-radius:12px;margin:2px 0;cursor:pointer;border:2px solid transparent}
.w7ga .rw.sel{background:#ffc61a26;border-color:#ffc61a}
.w7ga .rw .k{width:66px;font-weight:900;font-size:12px;color:#ffd98a;text-transform:uppercase;letter-spacing:.05em}
.w7ga .rw .ar{border:0;background:#ffffff1c;color:#fff;font-weight:900;border-radius:8px;width:24px;height:24px;cursor:pointer;font-size:13px;line-height:24px;padding:0}
.w7ga .rw.sel .ar{background:#ffc61a;color:#1c1d22}
.w7ga .rw .v{flex:1;text-align:center;font-weight:900;font-size:14px;display:flex;align-items:center;justify-content:center;gap:6px;min-width:0}
.w7ga .rw .v span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.w7ga .rw .sw{width:14px;height:14px;border-radius:50%;border:2px solid #fff;flex:none;box-shadow:0 1px 0 #0006}
.w7ga .rw .n{font-size:10px;color:#fff8;width:44px;text-align:right;font-weight:800}
.w7ga .rw .lk{font-size:10px;color:#ff9ad0;font-weight:900}
.w7ga .bl{font-size:11px;color:#cfe3ff;text-align:center;min-height:14px;margin:3px 0 6px;font-weight:700}
.w7ga .st{background:#0005;border-radius:12px;padding:7px 10px 6px}
.w7ga .sr{display:flex;align-items:center;gap:8px;margin:3px 0;font-size:12px;font-weight:900}
.w7ga .sr .l{width:92px;color:#e6ecff}
.w7ga .sr .b{flex:1;height:11px;border-radius:6px;background:#ffffff1a;position:relative;overflow:hidden}
.w7ga .sr .b i{position:absolute;left:0;top:0;bottom:0;border-radius:6px;transition:width .35s cubic-bezier(.2,1.4,.4,1),background .3s;width:var(--w,50%);background:var(--c,#52d06a)}
.w7ga .sr .b em{position:absolute;top:-2px;bottom:-2px;width:2px;background:#fff;left:var(--s,60%);box-shadow:0 0 4px #000}
.w7ga .sr .x{width:44px;text-align:right;font-variant-numeric:tabular-nums;color:var(--c,#fff)}
.w7ga .ms{text-align:center;font-weight:900;font-size:12px;color:#ffd23f;min-height:15px;margin-top:5px}
.w7ga .ht{text-align:center;font-size:11px;color:#fffb;margin-top:5px;font-weight:700}
.w7ga .ht kbd{display:inline-block;background:#fff;color:#1c1d22;border-radius:5px;padding:0 5px;font-weight:900;font-size:10px;margin:0 2px;box-shadow:0 2px 0 #0006;font-family:inherit}
.w7ga .ch{position:absolute;right:22px;bottom:70px;background:#161b27e0;border:3px solid #ffc61a;border-radius:14px;padding:6px 11px 7px;display:none;min-width:150px;box-shadow:0 4px 0 #0006}
.w7ga .ch.on{display:block}
.w7ga .ch b{display:block;font-weight:900;font-size:13px}
.w7ga .ch small{display:block;font-size:10px;font-weight:800;color:#ffd98a}
.w7ga .ch .ng{height:8px;border-radius:5px;background:#ffffff22;margin-top:5px;overflow:hidden;display:none}
.w7ga .ch .ng.on{display:block}
.w7ga .ch .ng i{display:block;height:100%;width:var(--f,100%);background:linear-gradient(90deg,#4dfcff,#ff4dd8);border-radius:5px}
.w7ga .ch .ng.full i{box-shadow:0 0 8px #4dfcff}
.w7ga .ch .ng.burn i{background:linear-gradient(90deg,#fff,#4dfcff)}
.w7ga .ch .ks{font-size:10px;font-weight:800;color:#fffa;margin-top:3px}
.w7ga .ch .ks kbd{background:#fff;color:#1c1d22;border-radius:4px;padding:0 4px;font-weight:900;font-family:inherit}
.w7ga .hl{position:absolute;right:22px;bottom:70px;font-size:12px;font-weight:900;background:#ffc61acc;color:#1c1d22;border-radius:999px;padding:3px 11px;display:none}
.w7ga .hl.on{display:block}
.w7ga .fl{position:absolute;left:50%;top:40%;transform:translate(-50%,-50%);font-weight:900;font-size:clamp(20px,3vw,32px);text-shadow:0 3px 0 #0008,0 0 18px #ffc61a;opacity:0;transition:opacity .3s;white-space:nowrap}
.w7ga .fl.on{opacity:1}
@keyframes w7gain{0%{transform:translateY(-50%) scale(.6);opacity:0}100%{transform:translateY(-50%) scale(1);opacity:1}}
`;
const NOOP = { update() {}, hide() {}, get mounted() { return false; } };
const hex = (c) => '#' + ((+c >>> 0) & 0xffffff).toString(16).padStart(6, '0');
const HELD_NAMES = { paint: 'paint', wheels: 'wheels', engine: 'engine' };

function build() {
  const doc = globalThis.document; if (!doc?.createElement) return null;
  const el = (cls, tag = 'div') => { const e = doc.createElement(tag); if (cls) e.className = cls; return e; };
  if (!doc.getElementById('w7ga-style')) { const s = el('', 'style'); s.id = 'w7ga-style'; s.textContent = CSS; doc.head?.appendChild(s); }
  const root = el('w7ga');
  const pn = el('pn'), hd = el('hd'), title = el('', 'b'), badge = el('', 'i'), xb = el('', 'button');
  badge.textContent = 'GARAGE'; xb.textContent = '✕'; xb.dataset.close = '1'; hd.append(badge, title, xb);
  const rowsEl = el(''), blurb = el('bl'), stats = el('st'), msg = el('ms'), hint = el('ht');
  hint.innerHTML = hintHTML([[['up', 'down'], 'part'], [['left', 'right'], 'change'], ['#' + actionGlyph('whistle', 'vehicle'), 'horn'], ['confirm', 'done']]);
  pn.append(hd, rowsEl, blurb, stats, msg, hint);
  const statEls = [];
  const ch = el('ch'), chN = el('', 'b'), chE = el('', 'small'), ng = el('ng'), ngI = el('', 'i'), ks = el('ks');
  ng.append(ngI); ch.append(chN, chE, ng, ks);
  const hl = el('hl'), fl = el('fl');
  root.append(pn, ch, hl, fl);
  let sys = null;
  pn.addEventListener('click', (ev) => {
    const t = ev.target; if (!sys) return;
    if (t.closest?.('[data-close]')) { sys.click({ close: true }); return; }
    const a = t.closest?.('[data-dir]'); const r = t.closest?.('[data-row]');
    if (r) sys.click({ row: +r.dataset.row, dir: a ? +a.dataset.dir : 0 });
  });
  // V1-12: hover moves the focus when the pointer is free (after a few px of real travel, so a still cursor never steals it)
  let hx = null, hy = null;
  pn.addEventListener('mousemove', (ev) => {
    if (hx === null || Math.abs(ev.clientX - hx) + Math.abs(ev.clientY - hy) > 4) {
      hx = ev.clientX; hy = ev.clientY;
      const r = ev.target.closest?.('[data-row]'); if (r && sys && sys.panel && sys.panel.row !== +r.dataset.row) sys.click({ row: +r.dataset.row, dir: 0 });
    }
  });
  const rowEls = [];
  const host = () => doc.getElementById('ui') || doc.body;
  let last = {}, lastT = 0, timer = null;
  const set = (k, v, fn) => { if (last[k] !== v) { last[k] = v; fn(v); } };
  function mkRow(i) {
    const r = el('rw'); r.dataset.row = String(i);
    const k = el('k'), l = el('ar', 'button'), v = el('v'), rr = el('ar', 'button'), n = el('n');
    l.textContent = '◀'; l.dataset.dir = '-1'; rr.textContent = '▶'; rr.dataset.dir = '1';
    r.append(k, l, v, rr, n); rowsEl.append(r);
    return { r, k, v, n };
  }
  const api = {
    get mounted() { return !!root.parentNode; },
    update(st, S) {
      sys = S || sys;
      const h = host(); if (h && root.parentNode !== h) h.appendChild(root);
      lastT = Date.now();
      if (!timer) timer = setInterval(() => { if (Date.now() - lastT > 600) api.hide(); }, 400);
      root.style.display = '';
      const P = st.panel;
      set('pn', !!P, (v) => pn.classList.toggle('on', v));
      if (P) {
        set('title', P.title, (v) => { title.textContent = v; });
        P.rows.forEach((R, i) => {
          if (!rowEls[i]) rowEls[i] = mkRow(i);
          const E = rowEls[i];
          set('r' + i, `${R.label}|${R.value}|${R.idx}|${R.count}|${R.locked}|${R.color}|${i === P.row}`, () => {
            E.r.classList.toggle('sel', i === P.row);
            E.k.textContent = R.label;
            E.v.textContent = '';
            if (R.key === 'paint') { const sw = el('sw', 'i'); sw.style.background = R.color != null ? hex(R.color) : 'conic-gradient(#e8323c,#ffb020,#7ad83a,#2f7bff,#8a4ad8,#e8323c)'; E.v.append(sw); }
            const s = el('', 'span'); s.textContent = R.value; E.v.append(s);
            E.n.textContent = '';
            const c = el('', 'span'); c.textContent = `${R.idx + 1}/${R.count}`; E.n.append(c);
            if (R.locked) { const lk = el('lk', 'div'); lk.textContent = `+${R.locked} to find`; E.n.append(lk); }
          });
        });
        const sel = P.rows[P.row];
        set('bl', sel ? sel.blurb || '' : '', (v) => { blurb.textContent = v; });
        if (!statEls.length) for (const s of P.stats) { const r = el('sr'), l = el('l'), b = el('b'), i = el('', 'i'), m = el('', 'em'), x = el('x'); b.append(i, m); r.append(l, b, x); stats.append(r); statEls.push({ r, l, b, x }); }
        P.stats.forEach((s, i) => {
          const E = statEls[i]; if (!E) return;
          set('s' + i, s.v.toFixed(3), () => {
            E.l.textContent = s.label;
            const c = s.v > 1.005 ? '#52d06a' : s.v < 0.995 ? '#ff6a5a' : '#8fb8ff';
            E.b.style.setProperty('--w', Math.max(4, Math.min(100, (s.v / s.max) * 100)) + '%');
            E.b.style.setProperty('--s', (100 / s.max) + '%');
            E.r.style.setProperty('--c', c);
            E.x.textContent = '×' + s.v.toFixed(2);
          });
        });
        set('ms', P.msg || (P.cosmetic ? 'Looks only: this ride has no tunable engine' : ''), (v) => { msg.textContent = v; });
      }
      const R = st.ride;
      set('ch', !!R, (v) => ch.classList.toggle('on', v));
      if (R) {
        set('chn', R.label + '|' + R.engine, () => { chN.textContent = R.label; chE.textContent = R.engine || ''; chE.style.display = R.engine ? '' : 'none'; });
        set('ks', R.nitro, (v) => { ks.innerHTML = actionKbd('whistle', 'vehicle') + ' ' + (R.horn || 'horn') + (v ? ' &nbsp;' + actionKbd('trick', 'vehicle') + ' nitro' : ''); ng.classList.toggle('on', !!v); });
        if (R.nitro) {
          const f = Math.round(R.fuel); set('ng', f + '|' + (R.nitroT > 0), () => { ngI.style.setProperty('--f', f + '%'); ng.classList.toggle('full', f >= 99); ng.classList.toggle('burn', R.nitroT > 0); });
        }
      }
      const H = st.held; const hk = H ? [...Object.keys(HELD_NAMES).filter((k) => H[k]).map((k) => HELD_NAMES[k]), H.nitro ? 'nitro tank' : ''].filter(Boolean) : [];
      const hs = !R && !P && hk.length ? 'Kit stowed: ' + hk.join(', ') + ' (fits your next ride)' : null;
      set('hl', hs, (v) => { hl.classList.toggle('on', !!v); if (v) hl.textContent = v; });
      set('fl', st.flash || null, (v) => { fl.classList.toggle('on', !!v); if (v) fl.textContent = v; });
    },
    hide() { root.style.display = 'none'; last = {}; if (timer) { clearInterval(timer); timer = null; } root.parentNode?.removeChild(root); },
  };
  return api;
}
export function garageUI() { if (!inst) inst = build() || NOOP; return inst; }
