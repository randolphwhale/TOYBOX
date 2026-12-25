// W6-03 shared scorecard overlay (bowling frames + golf strokes), driven by systems/scorecards.js.
// Self-mounting under #ui (falls back to body) on first render; every method is a no-op without a DOM (node smoke tests).
// API (singleton): const ui = scorecardUI();
//   ui.render(snapshot)          snapshot from Hub.snapshot(): {mode:'bowling', frames, total, frame, ball, done, best, pins}
//                                or {mode:'golf', title, rows:[{hole,par,strokes}], hole, par, strokes, max, total, toPar}
//   ui.power(frac | null)        putter power meter (0..1), hidden on null
//   ui.pop(text, sub, color, sec) big centre callout (STRIKE!, Birdie!, ...)
//   ui.final(data)               end-of-game card panel (auto hides after 8 s)
//   ui.hide()                    remove everything (world dispose)
import { mirror, units } from '../handheld/mirror.js';
let inst = null;
const CSS = `
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.w6scall{position:absolute;inset:0;pointer-events:none;z-index:35;color:#5b3a2b} .w6scall *{box-sizing:border-box}
.w6sc{position:absolute;left:50%;top:6u;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:4u} .w6sc .card{padding:7u 10u 11u;display:flex;align-items:stretch;gap:4u;opacity:0;transition:opacity .3s;--hh:strip violet} .w6sc .card.on{opacity:1} .w6sc .ttl{display:none}
.w6sc .fr{display:flex;flex-direction:column;align-items:center;min-width:26u;padding:2u 2u 3u;--hh:sunk #f6e6c4 4} .w6sc .fr.cur{--hh:card #ffe8a8 paper 4 | chosen gold 4} .w6sc .fr .n{display:none} .w6sc .fr .rs{display:flex;gap:1u;height:15u} .w6sc .fr .rs i{font-style:normal;min-width:9u;font-size:14u;text-align:center} .w6sc .fr .rs i.x{color:#d1335b;font-weight:800} .w6sc .fr .rs i.s{color:#1f9d90;font-weight:800} .w6sc .fr .t{font-weight:800;font-size:15u;min-height:15u}
.w6sc .tot{display:flex;flex-direction:column;justify-content:center;align-items:center;padding:0 6u;min-width:38u} .w6sc .tot b{font-size:23u;font-weight:800} .w6sc .tot small{font-size:12u;color:#8f6d5b} .w6sc .tot small:first-child{display:none} .w6sc .pins{display:grid;grid-template-columns:repeat(7,6u);grid-auto-rows:7u;align-self:center;padding:0 3u} .w6sc .pins span{width:8u;height:8u;--hh:plain #e2c998 4} .w6sc .pins span.up{--hh:plain red 4} .w6sc .pins span.gap{visibility:hidden}
.w6sc table{border-collapse:separate;border-spacing:2u;font-size:15u} .w6sc td,.w6sc th{min-width:18u;height:18u;text-align:center;padding:0 2u;font-weight:400} .w6sc th{font-size:13u;color:#8f6d5b} .w6sc th.cur{color:#fff;--hh:btn red 4} .w6sc td.par{color:#8f6d5b} .w6sc td.st{--hh:sunk #f6e6c4 4} .w6sc td.ace{font-weight:800;--hh:plain gold 9} .w6sc td.bird{color:#fff;--hh:plain leaf 9} .w6sc td.ev{--hh:plain #bfe6f5 4} .w6sc td.bog{color:#fff;--hh:plain orange 4} .w6sc td.dbl{color:#fff;--hh:plain red 4} .w6sc td.lbl,.w6sc th.lbl{font-size:13u;color:#8f6d5b;text-align:right}
.w6sc .status{color:#fff;font-size:16u;opacity:0;transition:opacity .3s;display:flex;gap:11u;align-items:center} .w6sc .status *{--hh-text:bare} .w6sc .status.on{opacity:1} .w6sc .status em{font-style:normal;font-weight:800;color:#ffe08a} .w6sc .status .dots{display:flex;gap:2u} .w6sc .status .dots i{width:9u;height:9u;--hh:hollow} .w6sc .status .dots i.on{--hh:badge gold} .w6sc .status .dots i.warn{--hh:badge red}
.w6scpow{position:absolute;left:50%;bottom:34u;transform:translateX(-50%);width:min(200u,60vw);opacity:0;transition:opacity .15s} .w6scpow.on{opacity:1} .w6scpow .bar{height:16u;--hh:sunk #ecd8ae 8} .w6scpow .bar i{display:block;height:100%;width:100%;transform-origin:left;--hh:plain orange 8} .w6scpow .lbl{color:#fff;text-align:center;font-size:15u;margin-top:5u;white-space:nowrap;--hh-text:bare}
.w6scpop{position:absolute;left:50%;top:44%;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:6u;opacity:0;color:#fff} .w6scpop.on{animation:w6scpop var(--d,1.8s) ease-out forwards} .w6scpop b{font-weight:800;font-size:42u;white-space:nowrap;--hh-text:bare} .w6scpop i{font-style:normal;font-size:17u;color:#5b3a2b;padding:5u 14u 9u;--hh:strip var(--pc)} .w6scpop i:empty{display:none} @keyframes w6scpop{0%{opacity:0;transform:translate(-50%,-90%)}12%,82%{opacity:1;transform:translate(-50%,-50%)}100%{opacity:0;transform:translate(-50%,-70%)}}
.w6scfin{position:absolute;left:50%;top:54%;transform:translate(-50%,-50%);opacity:0;transition:opacity .35s} .w6scfin.on{opacity:1} .w6scfin .pan{--u:var(--u0);padding:16u 26u 18u;text-align:center;--hh:sheet violet stars 0} .w6scfin h2{margin:0 0 5u;font-size:21u;font-weight:800} .w6scfin .big{font-size:42u;font-weight:800} .w6scfin .sub{font-size:15u;color:#8f6d5b;margin-top:4u} .w6scfin .nb{color:#d1335b;font-size:17u;font-weight:800;margin-top:5u} .w6scfin .w6sc{position:static;transform:none;margin:8u auto 0} .w6scfin .w6sc .card{opacity:1;padding:4u;--hh:none}
`;
const NOOP = { render() {}, power() {}, pop() {}, final() {}, hide() {}, get mounted() { return false; } };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmtPar = (d) => (d === 0 ? 'E' : d > 0 ? '+' + d : String(d));

function bowlHTML(s, final) {
  let h = `<div class="ttl" style="--sc:#6b2fd0">${esc(s.title || 'Bowling')}</div>`;
  s.frames.forEach((f, i) => {
    const n = i === 9 ? 3 : 2; const cells = [];
    for (let k = 0; k < n; k++) { const m = f.marks[i < 9 && f.marks[0] === 'X' ? k - 1 : k]; const v = i < 9 && f.marks[0] === 'X' ? (k === 1 ? 'X' : '') : m ?? ''; cells.push(`<i class="${v === 'X' ? 'x' : v === '/' ? 's' : ''}">${esc(v)}</i>`); }
    h += `<div class="fr${!final && !s.done && i === s.frame ? ' cur' : ''}"><div class="n">${i + 1}</div><div class="rs">${cells.join('')}</div><div class="t">${f.score ?? ''}</div></div>`;
  });
  if (!final && Array.isArray(s.pins)) {
    let p = ''; const rows = [[6, 7, 8, 9], [3, 4, 5], [1, 2], [0]];
    rows.forEach((r, ri) => { for (let c = 0; c < 7; c++) { const k = c - ri; const idx = k >= 0 && k % 2 === 0 ? r[k / 2] : undefined; p += idx === undefined ? '<span class="gap"></span>' : `<span class="${s.pins[idx] ? 'up' : ''}"></span>`; } });
    h += `<div class="pins">${p}</div>`;
  }
  h += `<div class="tot"><small>Total</small><b>${s.total}</b>${s.best ? `<small>Best ${s.best}</small>` : ''}</div>`;
  return h;
}
function golfCls(st, par) { if (st == null) return 'st'; if (st === 1) return 'ace'; const d = st - par; return d < 0 ? 'bird' : d === 0 ? 'ev' : d === 1 ? 'bog' : 'dbl'; }
function golfHTML(s, final) {
  const rows = s.rows || [];
  let hd = '<th class="lbl">Hole</th>', pr = '<td class="lbl">Par</td>', st = '<td class="lbl">Score</td>';
  for (const r of rows) {
    hd += `<th class="${!final && r.hole === s.hole ? 'cur' : ''}">${r.hole}</th>`;
    pr += `<td class="par">${r.par}</td>`;
    const live = !final && r.hole === s.hole && r.strokes == null && s.strokes > 0;
    st += `<td class="${live ? 'st' : golfCls(r.strokes, r.par)}">${r.strokes ?? (live ? `<span style="opacity:.55">${s.strokes}</span>` : '')}</td>`;
  }
  return `<div class="ttl" style="--sc:#2f9a48">${esc(s.title || 'Mini Golf')}</div><table><tr>${hd}</tr><tr>${pr}</tr><tr>${st}</tr></table><div class="tot"><small>Total</small><b>${s.total}</b><small>${fmtPar(s.toPar ?? 0)}</small></div>`;
}

function build() {
  const doc = globalThis.document; if (!doc?.createElement) return null;
  const el = (cls, tag = 'div') => { const e = doc.createElement(tag); if (cls) e.className = cls; return e; };
  if (!doc.getElementById('w6sc-style')) { const st = el('', 'style'); st.id = 'w6sc-style'; st.textContent = units(CSS); doc.head?.appendChild(st); }
  const root = el('w6sc'), card = el('card'), status = el('status'); root.append(card, status);
  const pow = el('w6scpow'), bar = el('bar'), bi = el('', 'i'), plbl = el('lbl'); bar.append(bi); pow.append(bar, plbl); plbl.textContent = 'Release to putt';
  const pop = el('w6scpop'), popB = el('', 'b'), popI = el('', 'i'); pop.append(popB, popI);
  const fin = el('w6scfin');
  let sig = '', statusSig = '', finT = null, powOn = false;
  const all = el('w6scall'); all.append(root, pow, pop, fin); mirror(all, { hud: true });
  const host = () => doc.getElementById('ui') || doc.body;
  const mount = () => { const h = host(); if (h && all.parentNode !== h) h.appendChild(all); };
  return {
    get mounted() { return !!all.parentNode; },
    render(s) {
      if (!s) return; mount();
      const html = s.mode === 'bowling' ? bowlHTML(s, false) : golfHTML(s, false);
      if (html !== sig) { sig = html; card.innerHTML = html; }
      card.classList.add('on');
      let st = '';
      if (s.mode === 'golf' && s.hole != null) {
        let dots = ''; for (let i = 0; i < s.max; i++) dots += `<i class="${i < s.strokes ? (i >= s.max - 2 ? 'warn' : 'on') : ''}"></i>`;
        st = `<span>Hole <em>${s.hole}</em></span><span>Par <em>${s.par}</em></span><span>Stroke <em>${s.strokes}</em></span><span class="dots">${dots}</span>`;
      } else if (s.mode === 'bowling' && !s.done) st = `<span>Frame <em>${s.frame + 1}</em></span><span>Ball <em>${s.ball + 1}</em></span><span>Pins up <em>${s.standing}</em></span>`;
      else if (s.mode === 'bowling') st = '<span>Game over - roll again for a new game</span>';
      if (st !== statusSig) { statusSig = st; status.innerHTML = st; }
      status.classList.toggle('on', !!st);
    },
    power(f) {
      const on = Number.isFinite(f);
      if (on !== powOn) { powOn = on; if (on) mount(); pow.classList.toggle('on', on); }
      if (on) bi.style.transform = `scaleX(${Math.max(0.02, Math.min(1, f)).toFixed(3)})`;
    },
    pop(text, sub = '', color = '#ffd23f', sec = 1.8) {
      mount(); popB.textContent = text; popI.textContent = sub || '';
      pop.style.setProperty('--pc', color); pop.style.setProperty('--d', sec + 's');
      pop.classList.remove('on'); void pop.offsetWidth; pop.classList.add('on');
    },
    final(d) {
      mount(); let inner;
      if (d.mode === 'bowling') inner = `<h2>${esc(d.title)} - final</h2><div class="big">${d.card.total}</div><div class="sub">${d.best ? 'Best ' + d.best : ''}</div>${d.isBest ? '<div class="nb">New best!</div>' : ''}<div class="w6sc"><div class="card">${bowlHTML({ ...d.card, title: 'Card', best: 0 }, true)}</div></div>`;
      else inner = `<h2>${esc(d.title)} - ${d.complete ? 'round complete' : 'round over'}</h2><div class="big">${d.total}</div><div class="sub">${fmtPar(d.total - d.par)} vs par${d.best ? '  -  best ' + d.best : ''}</div>${d.isBest ? '<div class="nb">New best!</div>' : ''}<div class="w6sc"><div class="card">${golfHTML({ title: 'Card', rows: d.rows, total: d.total, toPar: d.total - d.par }, true)}</div></div>`;
      fin.innerHTML = `<div class="pan">${inner}</div>`; fin.classList.add('on');
      clearTimeout(finT); finT = setTimeout(() => fin.classList.remove('on'), 8000);
    },
    hide() { clearTimeout(finT); for (const n of [root, pow, pop, fin]) { n.classList?.remove('on'); } all.parentNode?.removeChild(all); card.classList.remove('on'); sig = ''; statusSig = ''; powOn = false; },
  };
}
export function scorecardUI() { if (!inst) inst = build() || NOOP; return inst; }
