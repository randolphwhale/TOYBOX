// V1-09 File select (editor_ux 12.6): up to 3 save cards side by side.
//   openFileSelect({ game, slots: [summary|null], onPick(slot, isNew), onCopy(from, to), onErase(slot), onBack() }) -> { el, close(), refresh(slots) }
//   summary = { where, stars, starsMax, playtime (text), percent (0..100), finished, savedAgo (text), + W5a I3: kinds [{label, icon, n}] }
// Keys: ←/→ pick a card · Enter opens it (empty: starts a new game) · on a used card a small menu: Continue / Copy / Erase ·
// Erase and overwrite ask in the card itself (no browser dialogs). Esc goes back one step.
import { mountScreen, navLoop, esc, uiSound, addCss, hasDom, INERT, hex, starsHTML } from './common.js';

const CSS = `
.tbg.files{display:flex;flex-direction:column;align-items:center;justify-content:center;--hh:field teal hats}
.tbg.files h1{padding:6u 34u 10u;font-size:24u;font-weight:800;color:#fffaf0;margin-top:34u;--hh:hat}
.tbg.files .gt{font-size:15u;margin:5u 0 11u;color:#e8fbf8}
.tbg.files .row{display:flex;gap:12u;align-items:stretch}
.tbg.files .card{position:relative;width:min(184u,31vw);min-height:172u;padding:12u 14u 13u;display:flex;flex-direction:column;cursor:pointer;color:#5b3a2b;--hh:card #fffaf0 paper 9}
.tbg.files .card.sel{transform:translateY(-5u);--hh:card #fffaf0 paper 9 | chosen gold 9} .tbg.files .card.target{--hh:card #fffaf0 paper 9 | chosen blue 9}
.tbg.files .card .no{display:flex;align-items:center;gap:8u;font-size:19u;font-weight:800} .tbg.files .card .no b{display:grid;place-items:center;width:28u;height:28u;font-size:17u;color:#fff;--hh:badge red}
.tbg.files .card:nth-child(2) .no b{--hh:badge blue} .tbg.files .card:nth-child(3) .no b{--hh:badge leaf}
.tbg.files .card .body{flex:1;display:flex;flex-direction:column;justify-content:center;gap:5u;margin-top:8u}
.tbg.files .card .new{display:flex;flex-direction:column;align-items:center;gap:8u;font-size:18u} .tbg.files .card .new i{display:grid;place-items:center;width:52u;height:52u;font-size:34u;color:#c9a46a;--hh:hollow} .tbg.files .card.sel .new i{color:#c96a12;animation:tbgBob 1.4s ease-in-out infinite}
.tbg.files .card .where{font-size:17u;line-height:1.05;font-weight:800;margin-bottom:2u}
.tbg.files .card .stat{display:flex;justify-content:space-between;align-items:center;font-size:14u;padding:1u 0 5u;color:#8f6d5b;--hh:line} .tbg.files .card .stat b{font-size:16u;font-weight:400;color:#5b3a2b}
.tbg.files .card .bar{height:9u;--hh:sunk #ecd8ae 4} .tbg.files .card .bar i{display:block;height:100%;min-width:9u;--hh:plain leaf 4}
.tbg.files .card .done{position:absolute;right:-5u;top:-8u;padding:4u 9u 6u;font-size:13u;--hh:stamp gold}
.tbg.files .card .ago{font-size:13u;color:#8f6d5b;text-align:center;margin-top:7u}
.tbg.files .sub{position:absolute;left:8u;right:8u;bottom:9u;padding:9u;display:flex;flex-direction:column;gap:3u;--hh:card #f6e3bd paper 8} .tbg.files .sub p{margin:0 0 4u;text-align:center;font-size:16u;line-height:1.1} .tbg.files .sub p small{color:#d1335b !important;font-size:14u}
.tbg.files .sub .mi{min-width:0;font-size:16u;padding:5u 16u 9u}
.tbg.files .msg{height:18u;margin-top:10u;font-size:15u;margin-bottom:22u}
`;

export function openFileSelect(o = {}) {
  if (!hasDom()) return INERT;
  addCss('tbg-files-css', CSS);
  const g = o.game || {}; let slots = o.slots || [null, null, null];
  const el = mountScreen('files'); el.style.setProperty('--acc', hex(g.titleScreen?.color, '#ffc61a'));
  // mode: 'cards' | 'menu' (Continue/Copy/Erase) | 'erase' (confirm) | 'copy' (pick target) | 'over' (confirm overwrite)
  let sel = Math.max(0, Math.min(slots.length - 1, o.initial | 0)), mode = 'cards', sub = 0, copyFrom = -1, closed = false, msg = '';
  const subItems = () => mode === 'menu' ? [['go', 'Continue'], ['copy', 'Copy file'], ['erase', 'Erase file'], ['back', 'Back']]
    : mode === 'erase' ? [['keep', 'Keep it'], ['yes', 'Erase forever']] : mode === 'over' ? [['keep', 'Cancel'], ['yes', 'Overwrite']] : [];
  const cardHTML = (s, i) => {
    let body;
    if (!s) body = `<div class="new"><i>+</i>New game</div>`;
    else body = `<div class="where">${esc(s.where || 'Adventure')}</div>
      <div class="stat"><span>Stars</span><b>★ ${s.stars}${s.starsMax ? ' / ' + s.starsMax : ''}</b></div>
      <div class="stat"><span>Play time</span><b>${esc(s.playtime)}</b></div>${(s.kinds || []).map((k) => `<div class="stat"><span>${esc(k.label)}</span><b>${esc(k.icon || '')} ${k.n}</b></div>`).join('')}
      <div class="stat"><span>Complete</span><b>${Math.round(s.percent || 0)}%</b></div><div class="bar"><i style="width:${Math.round(s.percent || 0)}%"></i></div>`;
    const done = s?.finished ? '<span class="done">★ Finished</span>' : '';
    let subH = '';
    if (i === sel && (mode === 'menu' || mode === 'erase' || mode === 'over')) {
      const q = mode === 'erase' ? `<p>Erase File ${i + 1}?<br><small>This cannot be undone</small></p>` : mode === 'over' ? `<p>Copy File ${copyFrom + 1} over File ${i + 1}?</p>` : '';
      subH = `<div class="sub">${q}${subItems().map(([id, l], k) => `<button class="mi${k === sub ? ' sel' : ''}${id === 'yes' && mode === 'erase' ? ' danger' : ''}" data-k="${k}">${l}</button>`).join('')}</div>`;
    }
    return `<div class="card${i === sel ? ' sel' : ''}${mode === 'copy' && i === sel ? ' target' : ''}" data-i="${i}" ><div class="no"><b>${i + 1}</b>File ${i + 1}</div>${done}<div class="body">${body}</div>${s ? `<div class="ago">${esc(s.savedAgo || '')}</div>` : ''}${subH}</div>`;
  };
  const hints = () => mode === 'cards' ? `<span><kbd>←</kbd><kbd>→</kbd> choose</span><span><kbd>Enter</kbd> open</span><span><kbd>Esc</kbd> back</span>`
    : mode === 'copy' ? `<span><kbd>←</kbd><kbd>→</kbd> copy to…</span><span><kbd>Enter</kbd> here</span><span><kbd>Esc</kbd> cancel</span>`
      : `<span><kbd>↑</kbd><kbd>↓</kbd> choose</span><span><kbd>Enter</kbd> ok</span><span><kbd>Esc</kbd> back</span>`;
  const render = () => {
    el.innerHTML = `<h1>${mode === 'copy' ? 'Copy to which file?' : 'Choose a file'}</h1><div class="gt">${esc(g.title || '')}</div>
      <div class="row">${slots.map(cardHTML).join('')}</div><div class="msg">${esc(msg)}</div><div class="hints">${hints()}</div>`;
    el.querySelectorAll('.card').forEach((c) => {
      c.onmouseenter = () => { if (mode !== 'cards' && mode !== 'copy') return; const i = +c.dataset.i; if (i !== sel) { sel = i; uiSound('blip'); render(); } };
      c.onclick = () => { if (mode === 'cards' || mode === 'copy') { sel = +c.dataset.i; confirm(); } };
    });
    el.querySelectorAll('.sub .mi').forEach((b) => { b.onmouseenter = () => { const k = +b.dataset.k; if (k !== sub) { sub = k; uiSound('blip'); render(); } }; b.onclick = (e) => { e.stopPropagation(); sub = +b.dataset.k; confirm(); }; });
  };
  const shake = () => { uiSound('empty'); const c = el.querySelector('.card.sel'); if (c) { c.classList.remove('shake'); void c.offsetWidth; c.classList.add('shake'); } };
  const confirm = () => {
    if (closed) return;
    if (mode === 'cards') {
      if (!slots[sel]) { uiSound('coin', 1.1); o.onPick?.(sel, true); return; }
      mode = 'menu'; sub = 0; uiSound('ui'); render(); return;
    }
    if (mode === 'copy') {
      if (sel === copyFrom) { shake(); return; }
      if (slots[sel]) { mode = 'over'; sub = 0; uiSound('ui'); render(); return; }
      doCopy(); return;
    }
    const id = subItems()[sub]?.[0];
    if (mode === 'menu') {
      if (id === 'go') { uiSound('coin', 1.1); o.onPick?.(sel, false); }
      else if (id === 'copy') { if (slots.length < 2) { shake(); return; } copyFrom = sel; mode = 'copy'; sel = slots.findIndex((s, i) => i !== copyFrom && !s); if (sel < 0) sel = (copyFrom + 1) % slots.length; uiSound('ui'); render(); }
      else if (id === 'erase') { mode = 'erase'; sub = 0; uiSound('ui', 0.8); render(); }
      else { mode = 'cards'; uiSound('ui', 0.8); render(); }
      return;
    }
    if (mode === 'erase') {
      if (id === 'yes') { o.onErase?.(sel); slots = o.reload?.() || slots.map((s, i) => (i === sel ? null : s)); msg = `File ${sel + 1} erased`; uiSound('crumble', 1.2, 0.7); }
      else uiSound('ui', 0.8);
      mode = 'cards'; render(); return;
    }
    if (mode === 'over') { if (id === 'yes') doCopy(); else { mode = 'copy'; uiSound('ui', 0.8); render(); } }
  };
  const doCopy = () => { o.onCopy?.(copyFrom, sel); slots = o.reload?.() || slots; msg = `File ${copyFrom + 1} copied to File ${sel + 1}`; uiSound('key'); mode = 'cards'; copyFrom = -1; render(); };
  render();
  let arm = 0.25;
  const stop = navLoop((n, dt) => {
    if (closed) return; if (arm > 0) { arm -= dt; return; }
    if (mode === 'cards' || mode === 'copy') {
      const d = n.dx || n.dy; if (d) { const ns = Math.max(0, Math.min(slots.length - 1, sel + d)); if (ns !== sel) { sel = ns; msg = ''; uiSound('blip', 1 + sel * 0.05); render(); } }
    } else if (n.dy) { const k = subItems().length; const ns = (sub + n.dy + k) % k; if (ns !== sub) { sub = ns; uiSound('blip'); render(); } }
    if (n.confirm) confirm();
    else if (n.back) {
      if (mode === 'cards') { uiSound('ui', 0.8); o.onBack?.(); }
      else { mode = mode === 'over' ? 'copy' : 'cards'; if (mode === 'cards' && copyFrom >= 0) { sel = copyFrom; copyFrom = -1; } uiSound('ui', 0.8); render(); }
    }
  }, { el, id: 'game-fileselect' });
  return { el, get open() { return !closed; }, refresh(s) { slots = s; render(); }, close() { if (closed) return; closed = true; stop(); el.style.transition = 'opacity .22s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 240); } };
}
