// W6-05 Spell Fusion HUD. Self-mounting overlay under #ui (falls back to document.body); a no-op without a DOM (node).
// API (singleton): const ui = fusionUI();
//   ui.pending({glyphs:[{glyph, color}], label, frac} | null)   "fuse window" pill under the crosshair (frac 1 -> 0 drains)
//   ui.banner({label, color, a:{glyph,label,color}, b:{...}, desc}, isNew)  big fusion name card (auto-hides)
//   ui.book({title, found, total, rows:[{label, color, a, b, desc, found, count}]} | null)  Fusion Tome list panel
//   ui.reset()  hide everything (world dispose)
let inst = null;
const CSS = `
.w6fu{position:absolute;inset:0;pointer-events:none;z-index:38;font-family:var(--font,system-ui,sans-serif)}
.w6fu .pend{position:absolute;left:50%;top:58%;transform:translate(-50%,0) scale(.85);opacity:0;transition:opacity .15s,transform .15s;display:flex;align-items:center;gap:8px;background:#1c2033dd;color:#fff;border-radius:999px;padding:5px 14px 5px 6px;box-shadow:0 3px 0 #0005;font-weight:900;font-size:13px}
.w6fu .pend.on{opacity:1;transform:translate(-50%,0) scale(1)}
.w6fu .pend .g{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:50%;background:var(--c);font-size:14px;box-shadow:0 0 10px var(--c)}
.w6fu .pend .q{opacity:.75}
.w6fu .pend .m{width:64px;height:6px;border-radius:9px;background:#fff2;overflow:hidden}.w6fu .pend .m i{display:block;height:100%;background:#ffd23f;transform-origin:left}
.w6fu .ban{position:absolute;left:50%;top:30%;transform:translate(-50%,-50%);text-align:center;color:#fff;opacity:0;transition:opacity .25s}
.w6fu .ban.on{opacity:1;animation:w6fupop .45s cubic-bezier(.2,1.6,.4,1)}
.w6fu .ban .new{display:inline-block;background:#ffd23f;color:#2a1a00;font-weight:900;font-size:13px;letter-spacing:.12em;padding:3px 12px;border-radius:999px;margin-bottom:6px;box-shadow:0 3px 0 #0004}
.w6fu .ban b{display:block;font-weight:900;font-size:clamp(30px,4.6vw,58px);letter-spacing:.03em;text-shadow:0 4px 0 #0007,0 0 26px var(--c)}
.w6fu .ban .rec{display:inline-flex;gap:6px;align-items:center;margin-top:6px;font-weight:900;font-size:14px;text-shadow:0 2px 0 #0008}
.w6fu .ban .rec span{background:var(--c);color:#14141f;padding:3px 10px;border-radius:999px;box-shadow:0 2px 0 #0004;text-shadow:none}
.w6fu .ban .d{display:block;margin-top:6px;font-weight:700;font-size:14px;color:#fffd;text-shadow:0 2px 0 #000a}
.w6fu .book{position:absolute;right:16px;top:57%;transform:translate(30px,-50%);opacity:0;transition:opacity .25s,transform .25s;width:min(340px,40vw);max-height:64vh;overflow:hidden;background:linear-gradient(#3b2a5a,#251a3c);border:3px solid #c9a24a;border-radius:16px;box-shadow:0 6px 0 #0006,0 0 30px #9b6bff55;color:#fff;padding:12px 12px 10px}
.w6fu .book.on{opacity:1;transform:translate(0,-50%)}
.w6fu .book h3{margin:0 0 2px;font-size:18px;font-weight:900;color:#ffe9a8;text-shadow:0 2px 0 #0006}
.w6fu .book .sub{font-size:12px;font-weight:700;color:#d8c8ff;margin-bottom:8px}
.w6fu .book .bar{height:6px;border-radius:9px;background:#fff2;margin-bottom:8px;overflow:hidden}.w6fu .book .bar i{display:block;height:100%;background:#ffd23f}
.w6fu .book .rows{display:grid;grid-template-columns:1fr 1fr;gap:5px;max-height:calc(64vh - 90px);overflow:hidden}
.w6fu .book .r{display:flex;align-items:center;gap:5px;background:#ffffff14;border-radius:9px;padding:4px 6px;font-size:11.5px;font-weight:800;min-width:0}
.w6fu .book .r.f{background:color-mix(in srgb,var(--c) 30%,#ffffff10);box-shadow:inset 0 0 0 1px var(--c)}
.w6fu .book .r .gs{flex:none;font-size:12px;letter-spacing:-2px}
.w6fu .book .r .n{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.w6fu .book .r.l{color:#fff8}
.w6fu .book .foot{margin-top:7px;font-size:11px;font-weight:700;color:#cbb8ff}
@keyframes w6fupop{0%{transform:translate(-50%,-50%) scale(.3)}100%{transform:translate(-50%,-50%) scale(1)}}
`;
const noop = () => {};
const NOOP = { pending: noop, banner: noop, book: noop, reset: noop, get mounted() { return false; } };
const hex = (c, d = '#c58cff') => (typeof c === 'string' ? c : Number.isFinite(+c) ? '#' + (+c >>> 0).toString(16).padStart(6, '0').slice(-6) : d);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);

function build() {
  const doc = globalThis.document; if (!doc?.createElement) return null;
  const el = (cls, tag = 'div') => { const e = doc.createElement(tag); if (cls) e.className = cls; return e; };
  if (!doc.getElementById('w6fu-style')) { const s = el('', 'style'); s.id = 'w6fu-style'; s.textContent = CSS; doc.head?.appendChild(s); }
  const root = el('w6fu');
  const pend = el('pend'), pg = el('gs', 'span'), pl = el('q', 'span'), pm = el('m'), pmi = el('', 'i'); pm.append(pmi); pend.append(pg, pl, pm);
  const ban = el('ban'), book = el('book');
  root.append(pend, ban, book);
  const host = () => doc.getElementById('ui') || doc.body;
  const mount = () => { const h = host(); if (h && root.parentNode !== h) h.appendChild(root); };
  let banT = 0, pendKey = '', bookKey = '';
  const api = {
    get mounted() { return !!root.parentNode; },
    pending(o) {
      if (!o) { if (pendKey) { pend.classList.remove('on'); pendKey = ''; } return; }
      mount();
      const key = (o.glyphs || []).map((g) => g.glyph + g.color).join('|') + o.label;
      if (key !== pendKey) {
        pendKey = key;
        pg.innerHTML = (o.glyphs || []).map((g) => `<span class="g" style="--c:${hex(g.color)}">${esc(g.glyph)}</span>`).join('');
        pg.style.display = 'flex'; pg.style.gap = '3px';
        pl.textContent = o.label || '+ ?';
        pend.classList.add('on');
      }
      pmi.style.transform = `scaleX(${Math.max(0, Math.min(1, o.frac ?? 1)).toFixed(3)})`;
    },
    banner(f, isNew) {
      if (!f) return; mount();
      const c = hex(f.color);
      ban.style.setProperty('--c', c);
      const chip = (x) => `<span style="--c:${hex(x?.color)}">${esc(x?.glyph || '')} ${esc(x?.label || '')}</span>`;
      ban.innerHTML = `${isNew ? '<div class="new">NEW FUSION!</div>' : ''}<b>${esc(f.label)}</b><div class="rec">${chip(f.a)}+${chip(f.b)}</div>${isNew && f.desc ? `<span class="d">${esc(f.desc)}</span>` : ''}`;
      ban.classList.remove('on'); void ban.offsetWidth; ban.classList.add('on');
      clearTimeout(banT); banT = setTimeout(() => ban.classList.remove('on'), isNew ? 2600 : 1500);
    },
    book(o) {
      if (!o) { if (bookKey) { book.classList.remove('on'); bookKey = ''; } return; }
      mount();
      const key = o.found + '/' + o.total + (o.rows || []).map((r) => (r.found ? 1 : 0)).join('');
      if (key !== bookKey) {
        bookKey = key;
        const rows = (o.rows || []).map((r) => r.found
          ? `<div class="r f" style="--c:${hex(r.color)}" title="${esc(r.desc)}"><span class="gs">${esc(r.a.glyph)}${esc(r.b.glyph)}</span><span class="n">${esc(r.label)}</span></div>`
          : `<div class="r l"><span class="gs">${esc(r.a.glyph)}?</span><span class="n">${esc(r.a.label)} + ???</span></div>`).join('');
        book.innerHTML = `<h3>${esc(o.title || 'Fusion Tome')}</h3><div class="sub">Cast two different spells within ${esc(o.window ?? 1.5)} s to fuse them. Found ${o.found} / ${o.total}</div><div class="bar"><i style="width:${((100 * o.found) / Math.max(1, o.total)).toFixed(1)}%"></i></div><div class="rows">${rows}</div><div class="foot">${esc(o.foot || 'Discoveries are saved between sessions.')}</div>`;
        book.classList.add('on');
      }
    },
    reset() { clearTimeout(banT); ban.classList.remove('on'); pend.classList.remove('on'); book.classList.remove('on'); pendKey = ''; bookKey = ''; root.parentNode?.removeChild(root); },
  };
  return api;
}
export function fusionUI() { if (!inst) inst = build() || NOOP; return inst; }
