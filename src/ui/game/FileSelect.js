// V1-09 File select (editor_ux 12.6): up to 3 save cards side by side.
//   openFileSelect({ game, slots: [summary|null], onPick(slot, isNew), onCopy(from, to), onErase(slot), onBack() }) -> { el, close(), refresh(slots) }
//   summary = { where, stars, starsMax, playtime (text), percent (0..100), finished, savedAgo (text), + W5a I3: kinds [{label, icon, n}] }
// Keys: ←/→ pick a card · Enter opens it (empty: starts a new game) · on a used card a small menu: Continue / Copy / Erase ·
// Erase and overwrite ask in the card itself (no browser dialogs). Esc goes back one step.
import { mountScreen, navLoop, esc, uiSound, addCss, hasDom, INERT, hex, starsHTML } from './common.js';

const CSS = `
.tbg.files{display:flex;flex-direction:column;align-items:center;justify-content:center;background:radial-gradient(ellipse at 50% 30%,#3b2370cc,#120a24ee 75%)}
.tbg.files h1{margin:0 0 4px;font:900 clamp(30px,3.6vw,46px) var(--font,system-ui);text-shadow:0 4px 0 #0008;letter-spacing:.02em;animation:tbgPop .45s cubic-bezier(.2,1.4,.4,1) backwards}
.tbg.files .gt{font:800 15px var(--font,system-ui);color:#ffdcae;margin-bottom:30px;opacity:.9}
.tbg.files .row{display:flex;gap:26px;align-items:stretch}
.tbg.files .card{position:relative;width:min(300px,27vw);min-height:330px;border-radius:28px;padding:22px 20px 18px;background:linear-gradient(180deg,#34205af0,#211339f0);box-shadow:0 0 0 4px #ffffff1c,0 12px 0 #0007;
  transition:transform .18s cubic-bezier(.2,1.6,.4,1),box-shadow .18s;display:flex;flex-direction:column;animation:tbgPop .5s cubic-bezier(.2,1.4,.4,1) backwards;cursor:pointer}
.tbg.files .card.sel{transform:translateY(-10px) scale(1.04);box-shadow:0 0 0 5px var(--acc),0 0 34px 6px color-mix(in srgb,var(--acc) 55%,transparent),0 18px 0 #0007}
.tbg.files .card .no{display:flex;align-items:center;gap:10px;font:900 24px var(--font,system-ui)}
.tbg.files .card .no b{display:grid;place-items:center;width:44px;height:44px;border-radius:14px;background:var(--acc);color:#2b1636;font-size:24px;box-shadow:inset 0 -4px 0 #0003}
.tbg.files .card .body{flex:1;display:flex;flex-direction:column;justify-content:center;gap:10px;margin-top:14px}
.tbg.files .card .new{display:flex;flex-direction:column;align-items:center;gap:10px;color:#ffffffb8;font:900 20px var(--font,system-ui)}
.tbg.files .card .new i{font-style:normal;display:grid;place-items:center;width:84px;height:84px;border-radius:50%;border:4px dashed #ffffff55;font-size:44px;color:#ffffffa0}
.tbg.files .card.sel .new i{border-color:var(--acc);color:var(--acc);animation:tbgBob 1.4s ease-in-out infinite}
.tbg.files .card .where{font:900 19px var(--font,system-ui);line-height:1.15}
.tbg.files .card .stat{display:flex;justify-content:space-between;align-items:center;font:800 14px var(--font,system-ui);color:#ffe9c9;background:#ffffff12;border-radius:12px;padding:7px 12px}
.tbg.files .card .stat b{font:900 16px var(--font,system-ui);color:#fff}
.tbg.files .card .bar{height:10px;border-radius:6px;background:#ffffff1a;overflow:hidden}
.tbg.files .card .bar i{display:block;height:100%;border-radius:6px;background:linear-gradient(90deg,var(--acc),#fff3a0)}
.tbg.files .card .done{position:absolute;right:16px;top:18px;font:900 12px var(--font,system-ui);background:linear-gradient(180deg,#ffe066,#ffb21a);color:#5a3200;border-radius:999px;padding:4px 10px;box-shadow:0 3px 0 #0005}
.tbg.files .card .ago{font:700 12px var(--font,system-ui);color:#ffffff80;text-align:center;margin-top:8px}
.tbg.files .sub{position:absolute;left:14px;right:14px;bottom:14px;border-radius:20px;background:#130a24f4;box-shadow:0 0 0 3px #ffffff22;padding:12px;display:flex;flex-direction:column;gap:6px;animation:tbgPop .3s cubic-bezier(.2,1.5,.4,1) backwards}
.tbg.files .sub p{margin:0 0 4px;text-align:center;font:900 15px var(--font,system-ui);line-height:1.25}
.tbg.files .sub .mi{min-width:0;font-size:18px;padding:8px 38px}
.tbg.files .sub .mi.danger.sel{--acc:#ff6b6b}
.tbg.files .card.target{box-shadow:0 0 0 4px #4fd1ff,0 0 26px 4px #4fd1ff88,0 12px 0 #0007}
.tbg.files .msg{height:26px;margin-top:22px;font:900 16px var(--font,system-ui);color:#bff0ff;text-shadow:0 2px 0 #0007}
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
      const q = mode === 'erase' ? `<p>Erase File ${i + 1}?<br><small style="color:#ffb0b0">This cannot be undone</small></p>` : mode === 'over' ? `<p>Copy File ${copyFrom + 1} over File ${i + 1}?</p>` : '';
      subH = `<div class="sub">${q}${subItems().map(([id, l], k) => `<button class="mi${k === sub ? ' sel' : ''}${id === 'yes' && mode === 'erase' ? ' danger' : ''}" data-k="${k}">${l}</button>`).join('')}</div>`;
    }
    return `<div class="card${i === sel ? ' sel' : ''}${mode === 'copy' && i === sel ? ' target' : ''}" data-i="${i}" style="animation-delay:${i * 0.07}s"><div class="no"><b>${i + 1}</b>File ${i + 1}</div>${done}<div class="body">${body}</div>${s ? `<div class="ago">${esc(s.savedAgo || '')}</div>` : ''}${subH}</div>`;
  };
  const hints = () => mode === 'cards' ? `<span><kbd>←</kbd><kbd>→</kbd> choose</span><span><kbd>Enter</kbd> open</span><span><kbd>Esc</kbd> back</span>`
    : mode === 'copy' ? `<span><kbd>←</kbd><kbd>→</kbd> copy to…</span><span><kbd>Enter</kbd> here</span><span><kbd>Esc</kbd> cancel</span>`
      : `<span><kbd>↑</kbd><kbd>↓</kbd> choose</span><span><kbd>Enter</kbd> ok</span><span><kbd>Esc</kbd> back</span>`;
  const render = () => {
    el.innerHTML = `<div class="vig"></div><h1>${mode === 'copy' ? 'Copy to which file?' : 'Choose a file'}</h1><div class="gt">${esc(g.title || '')}</div>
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
