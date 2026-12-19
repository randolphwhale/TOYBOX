// W6-03 shared scorecard overlay (bowling frames + golf strokes), driven by systems/scorecards.js.
// Self-mounting under #ui (falls back to body) on first render; every method is a no-op without a DOM (node smoke tests).
// API (singleton): const ui = scorecardUI();
//   ui.render(snapshot)          snapshot from Hub.snapshot(): {mode:'bowling', frames, total, frame, ball, done, best, pins}
//                                or {mode:'golf', title, rows:[{hole,par,strokes}], hole, par, strokes, max, total, toPar}
//   ui.power(frac | null)        putter power meter (0..1), hidden on null
//   ui.pop(text, sub, color, sec) big centre callout (STRIKE!, Birdie!, ...)
//   ui.final(data)               end-of-game card panel (auto hides after 8 s)
//   ui.hide()                    remove everything (world dispose)
let inst = null;
const CSS = `
.w6sc{position:absolute;left:50%;top:12px;transform:translateX(-50%);pointer-events:none;z-index:35;font-family:var(--font,system-ui,sans-serif);color:#1c2033;display:flex;flex-direction:column;align-items:center;gap:6px}
.w6sc .card{background:#fffdf5;border-radius:14px;box-shadow:0 4px 0 #0004,0 0 0 3px #1c2033;padding:6px 8px 7px;display:flex;align-items:stretch;gap:6px;opacity:0;transform:translateY(-12px);transition:opacity .3s,transform .3s}
.w6sc .card.on{opacity:1;transform:none}
.w6sc .ttl{writing-mode:vertical-rl;transform:rotate(180deg);font-weight:900;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#fff;background:var(--sc,#6b2fd0);border-radius:8px;padding:6px 3px;text-align:center}
.w6sc .fr{display:flex;flex-direction:column;min-width:38px;border-radius:7px;background:#f1ecdd;overflow:hidden}
.w6sc .fr.cur{background:#ffe9a8;box-shadow:0 0 0 2px #ffb400 inset}
.w6sc .fr .n{font-size:9px;font-weight:900;color:#8a8270;text-align:center;padding-top:1px}
.w6sc .fr .rs{display:flex;justify-content:flex-end;gap:1px;padding:0 2px}
.w6sc .fr .rs i{font-style:normal;width:13px;height:14px;font-size:11px;font-weight:900;text-align:center;line-height:14px;border:1px solid #c9c0a8;border-radius:3px;background:#fff}
.w6sc .fr .rs i.x{background:#ffd23f;border-color:#d8a800}.w6sc .fr .rs i.s{background:#8fdcff;border-color:#3fa5d8}
.w6sc .fr .t{font-weight:900;font-size:14px;text-align:center;min-height:18px}
.w6sc .tot{display:flex;flex-direction:column;justify-content:center;align-items:center;background:#1c2033;color:#fff;border-radius:8px;padding:2px 10px;min-width:48px}
.w6sc .tot b{font-size:20px;font-weight:900;line-height:1}.w6sc .tot small{font-size:9px;font-weight:800;opacity:.7;text-transform:uppercase}
.w6sc .pins{display:grid;grid-template-columns:repeat(7,8px);grid-auto-rows:8px;gap:1px;align-self:center;padding:0 2px}
.w6sc .pins span{width:8px;height:8px;border-radius:50%;background:#d8d1bf}.w6sc .pins span.up{background:#ff4d6d;box-shadow:0 0 0 1px #fff inset}.w6sc .pins span.gap{visibility:hidden}
.w6sc table{border-collapse:separate;border-spacing:2px;font-weight:900;font-size:12px}
.w6sc td,.w6sc th{min-width:22px;height:18px;text-align:center;border-radius:5px;padding:0 3px}
.w6sc th{font-size:10px;color:#8a8270}.w6sc th.cur{background:#ffb400;color:#fff}
.w6sc td.par{background:#e3f6dc;color:#2f7a3a;font-size:11px}.w6sc td.st{background:#f1ecdd}
.w6sc td.ace{background:#ffd23f}.w6sc td.bird{background:#52d06a;color:#fff;border-radius:50%}.w6sc td.ev{background:#8fdcff}.w6sc td.bog{background:#ff9a2e;color:#fff}.w6sc td.dbl{background:#ff4d6d;color:#fff}
.w6sc td.lbl,.w6sc th.lbl{font-size:9px;color:#8a8270;text-align:right;min-width:30px}
.w6sc .status{background:#1c2033e6;color:#fff;border-radius:999px;padding:4px 14px;font-weight:900;font-size:13px;opacity:0;transition:opacity .3s;display:flex;gap:10px;align-items:center}
.w6sc .status.on{opacity:1}.w6sc .status em{font-style:normal;color:#ffd23f}.w6sc .status .dots{display:flex;gap:3px}.w6sc .status .dots i{width:8px;height:8px;border-radius:50%;background:#fff3}.w6sc .status .dots i.on{background:#ffd23f}.w6sc .status .dots i.warn{background:#ff4d6d}
.w6scpow{position:absolute;left:50%;bottom:16vh;transform:translateX(-50%);width:min(320px,60vw);pointer-events:none;z-index:35;opacity:0;transition:opacity .15s;font-family:var(--font,system-ui,sans-serif)}
.w6scpow.on{opacity:1}
.w6scpow .bar{height:16px;border-radius:999px;background:#1c2033cc;box-shadow:0 3px 0 #0005,0 0 0 3px #fff;overflow:hidden}
.w6scpow .bar i{display:block;height:100%;width:100%;transform-origin:left;background:linear-gradient(90deg,#52d06a,#ffd23f 55%,#ff4d6d)}
.w6scpow .lbl{color:#fff;text-align:center;font-weight:900;font-size:12px;text-shadow:0 2px 0 #000;margin-top:5px}
.w6scpop{position:absolute;left:50%;top:26%;transform:translate(-50%,-50%);pointer-events:none;z-index:36;text-align:center;color:#fff;opacity:0;font-family:var(--font,system-ui,sans-serif)}
.w6scpop.on{animation:w6scpop var(--d,1.8s) cubic-bezier(.2,1.4,.4,1) forwards}
.w6scpop b{display:block;font-weight:900;font-size:clamp(34px,6vw,76px);text-shadow:0 5px 0 #0007,0 0 26px var(--pc,#ffd23f);-webkit-text-stroke:2px #0003}
.w6scpop i{font-style:normal;display:inline-block;margin-top:6px;font-weight:900;font-size:clamp(13px,1.6vw,19px);background:var(--pc,#ffd23f);color:#1c2033;border-radius:999px;padding:3px 14px;box-shadow:0 3px 0 #0004}
.w6scpop i:empty{display:none}
@keyframes w6scpop{0%{opacity:0;transform:translate(-50%,-50%) scale(.3) rotate(-6deg)}12%{opacity:1;transform:translate(-50%,-50%) scale(1.08) rotate(2deg)}22%{transform:translate(-50%,-50%) scale(1) rotate(0)}82%{opacity:1}100%{opacity:0;transform:translate(-50%,-60%) scale(.96)}}
.w6scfin{position:absolute;left:50%;top:60%;transform:translate(-50%,-50%) scale(.8);pointer-events:none;z-index:37;opacity:0;transition:opacity .35s,transform .35s cubic-bezier(.2,1.4,.4,1);font-family:var(--font,system-ui,sans-serif)}
.w6scfin.on{opacity:1;transform:translate(-50%,-50%) scale(1)}
.w6scfin .pan{background:#fffdf5;border-radius:20px;box-shadow:0 8px 0 #0005,0 0 0 4px #1c2033;padding:14px 18px;color:#1c2033;text-align:center}
.w6scfin h2{margin:0 0 8px;font-size:24px;font-weight:900}.w6scfin .big{font-size:46px;font-weight:900;line-height:1}.w6scfin .sub{font-weight:800;color:#8a8270;margin-top:6px}
.w6scfin .nb{display:inline-block;margin-top:8px;background:#ffd23f;border-radius:999px;padding:4px 14px;font-weight:900;animation:w6scnb .6s ease-in-out infinite alternate}
.w6scfin .w6sc{position:static;transform:none;margin:10px auto 0}.w6scfin .w6sc .card{opacity:1;transform:none;box-shadow:none}
@keyframes w6scnb{to{transform:scale(1.08)}}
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
  if (!doc.getElementById('w6sc-style')) { const st = el('', 'style'); st.id = 'w6sc-style'; st.textContent = CSS; doc.head?.appendChild(st); }
  const root = el('w6sc'), card = el('card'), status = el('status'); root.append(card, status);
  const pow = el('w6scpow'), bar = el('bar'), bi = el('', 'i'), plbl = el('lbl'); bar.append(bi); pow.append(bar, plbl); plbl.textContent = 'Release to putt  -  left / right to aim';
  const pop = el('w6scpop'), popB = el('', 'b'), popI = el('', 'i'); pop.append(popB, popI);
  const fin = el('w6scfin');
  let sig = '', statusSig = '', finT = null, powOn = false;
  const host = () => doc.getElementById('ui') || doc.body;
  const mount = () => { const h = host(); if (!h) return; for (const n of [root, pow, pop, fin]) if (n.parentNode !== h) h.appendChild(n); };
  return {
    get mounted() { return !!root.parentNode; },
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
      if (d.mode === 'bowling') inner = `<h2>${esc(d.title)} - final</h2><div class="big">${d.card.total}</div><div class="sub">${d.best ? 'Best ' + d.best : ''}</div>${d.isBest ? '<div class="nb">NEW BEST!</div>' : ''}<div class="w6sc"><div class="card">${bowlHTML({ ...d.card, title: 'Card', best: 0 }, true)}</div></div>`;
      else inner = `<h2>${esc(d.title)} - ${d.complete ? 'round complete' : 'round over'}</h2><div class="big">${d.total}</div><div class="sub">${fmtPar(d.total - d.par)} vs par${d.best ? '  -  best ' + d.best : ''}</div>${d.isBest ? '<div class="nb">NEW BEST!</div>' : ''}<div class="w6sc"><div class="card">${golfHTML({ title: 'Card', rows: d.rows, total: d.total, toPar: d.total - d.par }, true)}</div></div>`;
      fin.innerHTML = `<div class="pan">${inner}</div>`; fin.classList.add('on');
      clearTimeout(finT); finT = setTimeout(() => fin.classList.remove('on'), 8000);
    },
    hide() { clearTimeout(finT); for (const n of [root, pow, pop, fin]) { n.classList?.remove('on'); n.parentNode?.removeChild(n); } card.classList.remove('on'); sig = ''; statusSig = ''; powOn = false; },
  };
}
export function scorecardUI() { if (!inst) inst = build() || NOOP; return inst; }
