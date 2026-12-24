// W6-05 Spell Fusion HUD. Self-mounting overlay under #ui (falls back to document.body); a no-op without a DOM (node).
// API (singleton): const ui = fusionUI();
//   ui.pending({glyphs:[{glyph, color}], label, frac} | null)   "fuse window" pill under the crosshair (frac 1 -> 0 drains)
//   ui.banner({label, color, a:{glyph,label,color}, b:{...}, desc}, isNew)  big fusion name card (auto-hides)
//   ui.book({title, found, total, rows:[{label, color, a, b, desc, found, count}]} | null)  Fusion Tome list panel
//   ui.reset()  hide everything (world dispose)
import { mirror, units } from '../handheld/mirror.js';
let inst = null;
const CSS = `
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.w6fu{position:absolute;inset:0;pointer-events:none;z-index:38;color:#fff} .w6fu *{box-sizing:border-box}
.w6fu .pend{position:absolute;left:50%;top:58%;transform:translate(-50%,0);opacity:0;transition:opacity .15s;display:flex;align-items:center;gap:7u;font-size:17u;--hh-text:bare} .w6fu .pend.on{opacity:1} .w6fu .pend .g{display:inline-flex;align-items:center;justify-content:center;width:26u;height:26u;font-size:15u;--hh:badge var(--c);--hh-text:rim var(--c)} .w6fu .pend .q{--hh-text:bare} .w6fu .pend .m{width:50u;height:10u;--hh:sunk #ecd8ae 5} .w6fu .pend .m i{display:block;height:100%;transform-origin:left;--hh:plain gold 5}
.w6fu .ban{position:absolute;left:50%;top:30%;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:6u;opacity:0;transition:opacity .25s} .w6fu .ban.on{opacity:1;animation:w6fupop .3s ease-out} .w6fu .ban .new{font-size:16u;padding:5u 20u 6u 13u;--hh:ribbon red;--hh-text:rim red} .w6fu .ban b{font-weight:800;font-size:38u;white-space:nowrap;--hh-text:bare} .w6fu .ban .rec{display:inline-flex;gap:6u;align-items:center;font-size:17u;--hh-text:bare} .w6fu .ban .rec span{padding:4u 10u 7u;--hh:btn var(--c) 8;--hh-text:rim var(--c)} .w6fu .ban .d{font-size:16u;color:#5b3a2b;padding:5u 14u 9u;--hh:strip var(--c)}
.w6fu .book{--u:var(--u0);position:absolute;right:8u;top:54%;transform:translate(0,-50%);opacity:0;transition:opacity .25s;width:min(250u,50vw);color:#5b3a2b;padding:13u 17u 15u;--hh:sheet violet stars 0} .w6fu .book.on{opacity:1} .w6fu .book h3{margin:0 0 3u;font-size:20u;font-weight:800} .w6fu .book .sub{font-size:14u;line-height:1.05;color:#8f6d5b;margin-bottom:6u} .w6fu .book .bar{height:8u;margin-bottom:6u;--hh:sunk #ecd8ae 4} .w6fu .book .bar i{display:block;height:100%;min-width:7u;--hh:plain gold 4}
.w6fu .book .rows{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:3u;max-height:176u;overflow:hidden} .w6fu .book .r{display:flex;align-items:center;gap:4u;padding:2u 4u 5u;font-size:14u;--hh:card #fffaf0 paper 4} .w6fu .book .r .gs{flex:none} .w6fu .book .r .n{white-space:nowrap;overflow:hidden} .w6fu .book .r.l{color:#a48a78;--hh:none} .w6fu .book .foot{margin-top:5u;font-size:13u;color:#8f6d5b}
@keyframes w6fupop{0%{transform:translate(-50%,-80%)}100%{transform:translate(-50%,-50%)}}
`;
const noop = () => {};
const NOOP = { pending: noop, banner: noop, book: noop, reset: noop, get mounted() { return false; } };
const hex = (c, d = '#c58cff') => (typeof c === 'string' ? c : Number.isFinite(+c) ? '#' + (+c >>> 0).toString(16).padStart(6, '0').slice(-6) : d);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);

function build() {
  const doc = globalThis.document; if (!doc?.createElement) return null;
  const el = (cls, tag = 'div') => { const e = doc.createElement(tag); if (cls) e.className = cls; return e; };
  if (!doc.getElementById('w6fu-style')) { const s = el('', 'style'); s.id = 'w6fu-style'; s.textContent = units(CSS); doc.head?.appendChild(s); }
  const root = el('w6fu');
  const pend = el('pend'), pg = el('gs', 'span'), pl = el('q', 'span'), pm = el('m'), pmi = el('', 'i'); pm.append(pmi); pend.append(pg, pl, pm);
  const ban = el('ban'), book = el('book');
  root.append(pend, ban, book); mirror(root, { hud: true });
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
      ban.innerHTML = `${isNew ? '<div class="new">New fusion!</div>' : ''}<b>${esc(f.label)}</b><div class="rec">${chip(f.a)}+${chip(f.b)}</div>${isNew && f.desc ? `<span class="d">${esc(f.desc)}</span>` : ''}`;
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
