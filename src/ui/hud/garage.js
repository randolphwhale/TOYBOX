// W7-03 Garage HUD. Self-mounting overlay under #ui (falls back to body); driven by systems/garage.js frameUpdate -> update(state, sys).
// Shows: the garage panel (6 rows with < value > pickers, paint swatch, locked-kit counters, 4 stat bars with a stock marker and a
// x1.22 readout, key hints; rows and arrows are clickable), a driving chip (vehicle name, engine, horn / nitro key hints and a
// nitro gauge), stowed kits, and a short flash line. Hides itself when updates stop (world disposed). No-op without a DOM.
import { mirror, units } from '../handheld/mirror.js';
import { hintHTML, actionGlyph, actionKbd } from './menunav.js';
let inst = null;
const CSS = `
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.w7ga{position:absolute;inset:0;pointer-events:none;z-index:32;color:#fff} .w7ga *{box-sizing:border-box} .w7ga button{border:0;background:none;padding:0;cursor:pointer}
.w7ga .pn{--u:var(--u0);position:absolute;right:8u;top:50%;transform:translateY(-50%);width:min(312u,64vw);max-height:98vh;color:#5b3a2b;padding:9u 18u 10u;display:none;pointer-events:auto;--hh:sheet orange dots 0} .w7ga .pn.on{display:block}
.w7ga .hd{display:flex;align-items:center;gap:7u;margin-bottom:3u} .w7ga .hd i{display:none} .w7ga .hd b{flex:1;font-weight:800;font-size:21u;white-space:nowrap;overflow:hidden} .w7ga .hd button{pointer-events:auto;width:24u;height:25u;font-size:15u;padding-bottom:3u;--hh:btn #f3dfb6 7}
.w7ga .rw{display:flex;align-items:center;gap:5u;padding:1u 5u 4u;margin:1u 0;cursor:pointer;--hh:card #fffaf0 paper 7} .w7ga .rw.sel{--hh:card #ffe8a8 paper 7 | chosen gold 7} .w7ga .rw .k{width:56u;font-size:14.5u;white-space:nowrap;color:#8f6d5b} .w7ga .rw .ar{width:16u;height:20u;font-size:12u;color:#1f9d90;visibility:hidden} .w7ga .rw.sel .ar{visibility:visible;color:#d1335b}
.w7ga .rw .v{flex:1;font-size:15.5u;display:flex;align-items:center;justify-content:center;gap:5u;min-width:0} .w7ga .rw .v span{white-space:nowrap;overflow:hidden} .w7ga .rw .sw{width:15u;height:15u;flex:none;background:none !important;--hh:badge var(--c)} .w7ga .rw .n{font-size:13u;color:#8f6d5b;text-align:right} .w7ga .rw .n .lk{display:none}
.w7ga .bl{font-size:14u;color:#8f6d5b;text-align:center;margin:3u 0 4u} .w7ga .st{padding:1u 2u 0;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:0 12u} .w7ga .sr{display:flex;align-items:center;gap:7u;margin:2u 0;font-size:13.5u} .w7ga .sr .l{width:81u;white-space:nowrap} .w7ga .sr .b{flex:1;height:10u;position:relative;--hh:sunk #ecd8ae 5} .w7ga .sr .b i{position:absolute;left:0;top:0;bottom:0;transition:width .35s;width:var(--w,50%);--hh:plain var(--c,leaf) 5} .w7ga .sr .b em{position:absolute;top:-2u;bottom:-2u;width:2u;left:var(--s,60%);--hh:plain #5b3a2b} .w7ga .sr .x{display:none}
.w7ga .ms{text-align:center;font-size:15u;color:#c4283f;margin-top:4u} .w7ga .ms:empty{display:none} .w7ga .ht{margin-top:6u;font-size:14u}
.w7ga .ch{position:absolute;right:10u;bottom:10u;display:none;font-size:16u;text-align:right} .w7ga .ch.on{display:block} .w7ga .ch b,.w7ga .ch small{display:none !important} .w7ga .ch .ng{width:110u;height:12u;margin:0 0 5u auto;display:none;--hh:sunk #ecd8ae 6} .w7ga .ch .ng.on{display:block} .w7ga .ch .ng i{display:block;height:100%;width:var(--f,100%);min-width:10u;--hh:plain #45c4e8 6} .w7ga .ch .ng.burn i{--hh:plain gold 6} .w7ga .ch .ks{--hh-text:bare;display:flex;gap:4u;justify-content:flex-end;align-items:center}
.w7ga .hl{position:absolute;right:10u;bottom:10u;font-size:15u;display:none;--hh-text:bare} .w7ga .hl.on{display:block}
.w7ga .fl{position:absolute;left:50%;top:38%;transform:translate(-50%,-50%);font-weight:800;font-size:28u;opacity:0;transition:opacity .3s;white-space:nowrap;--hh-text:bare} .w7ga .fl.on{opacity:1}
`;
const NOOP = { update() {}, hide() {}, get mounted() { return false; } };
const hex = (c) => '#' + ((+c >>> 0) & 0xffffff).toString(16).padStart(6, '0');
const HELD_NAMES = { paint: 'paint', wheels: 'wheels', engine: 'engine' };

function build() {
  const doc = globalThis.document; if (!doc?.createElement) return null;
  const el = (cls, tag = 'div') => { const e = doc.createElement(tag); if (cls) e.className = cls; return e; };
  if (!doc.getElementById('w7ga-style')) { const s = el('', 'style'); s.id = 'w7ga-style'; s.textContent = units(CSS); doc.head?.appendChild(s); }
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
  root.append(pn, ch, hl, fl); mirror(root, { hud: true });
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
            if (R.key === 'paint') { const sw = el('sw', 'i'); sw.style.setProperty('--c', R.color != null ? hex(R.color) : '#fffaf0'); E.v.append(sw); }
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
        set('ks', R.nitro, (v) => { ks.innerHTML = (R.kart ? actionKbd('horn', 'kart') : actionKbd('whistle', 'vehicle')) + ' ' + (R.horn || 'horn') + (v ? ' &nbsp;' + (R.kart ? actionKbd('ability', 'kart') : actionKbd('trick', 'vehicle')) + ' nitro' : ''); ng.classList.toggle('on', !!v); });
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
