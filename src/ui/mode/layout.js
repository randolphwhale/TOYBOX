// k2_mode HUD layout panel (editor, floating): a 16:9 screen preview with the core HUD's reserved areas (HudLayout.reserved), the nine anchor points and
// every md_hud_* widget of the level drawn as it looks in play (sample values). Mouse: drag a widget (it re-anchors to the nearest of
// the nine points on drop and keeps where you put it), click to pick. Keyboard (focus the screen): Tab / Shift+Tab pick, arrows nudge
// 2 px (Shift: 10 px), 1-9 anchor (numpad layout: 7 = top left ... 3 = bottom right), + / - size, Enter selects the part in the
// level, Esc leaves. Every change is one undoable step (keyboard nudges in a burst merge into one).
import { ensureModeCss } from './css.js';
import { widgetHTML, placeStyle, SIZE_K } from './widgets.js';
import { ANCHORS, ANCHOR_LABEL, anchorXY, isHudType } from '../../packs/heads/mode.js';
import { HUD_DEFS } from '../../parts/kit_mode.js';
import { PatchParts } from '../../editor/History.js';
import { HudLayout } from '../hud/layout.js';

const RW = 1280, RH = 720;
const SAMPLE = { Score: 42, Rival: 27, Lives: 2, Round: 2, Combo: 3, Time: 75, Defeated: 18, Wave: 3, Gold: 260, CoreHP: 8, Coins: 12 };
const sample = (n) => (n in SAMPLE ? SAMPLE[n] : 7);
const TYPES = [['md_hud_checklist', 'Checklist'], ['md_hud_counter', 'Counter'], ['md_hud_timer', 'Timer'], ['md_hud_bar', 'Bar'], ['md_hud_message', 'Message'], ['md_hud_icon_row', 'Icon row']];
const NAME = Object.fromEntries(TYPES);
// numpad layout: 7 8 9 = top row, 1 2 3 = bottom row
const KEY_ANCHOR = { 7: 'tl', 8: 'tc', 9: 'tr', 4: 'ml', 5: 'c', 6: 'mr', 1: 'bl', 2: 'bc', 3: 'br' };
// the core HUD's own areas (hearts / coins, hints, menu key), in reference px: HudLayout.reserved() (W4K hook; live while play runs)
const reservedRects = () => { try { return HudLayout.reserved(RW, RH); } catch (e) { return []; } };
const SIZES = ['s', 'm', 'l'];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ins = (a) => { const [ax, ay] = anchorXY(a); return { x: ax === 0 ? 12 : ax === 1 ? -12 : 0, y: ay === 0 ? 12 : ay === 1 ? -12 : 0 }; };

export function hudLayoutPanel(el, ed) {
  ensureModeCss();
  const defOf = (t) => ed?.registry?.getDef?.(t) || HUD_DEFS.find((d) => d.type === t);
  const spec = (p) => { const P = { ...(p.props || {}) }; for (const [k, sp] of Object.entries(defOf(p.type)?.props || {})) if (P[k] == null && sp?.default != null) P[k] = sp.default; return P; };
  const parts = () => (ed?.store?.getLevel?.()?.parts || []).filter((p) => isHudType(p?.type));
  const root = document.createElement('div'); root.className = 'md-lay';
  root.innerHTML = `<div class="bar add"><span class="note">Add:</span>${TYPES.map(([t, l]) => `<button data-add="${t}">${l}</button>`).join('')}</div>
    <div class="scr" tabindex="0" role="application" aria-label="HUD layout preview"></div>
    <div class="bar info"></div><div class="note keys">Drag a widget, or click the screen and use Tab to pick, arrows to nudge (Shift = 10 px), 1-9 to anchor, + / - to resize, Enter to select it in the level.</div>`;
  el.append(root);
  const scr = root.querySelector('.scr'), info = root.querySelector('.info');
  let selId = null, W = 0, H = 0, k = 1, drag = null, pend = null, pendT = 0;
  const sync = () => { const r = scr.getBoundingClientRect(); W = r.width || 680; H = r.height || W * 9 / 16; k = W / RW; };

  function render() {
    if (!root.isConnected) return;
    sync();
    const list = parts();
    // follow the editor selection when it is one HUD widget
    const sel = ed?.selectedParts?.() || []; if (sel.length === 1 && isHudType(sel[0].type) && !drag) selId = sel[0].id;
    if (selId && !list.some((p) => p.id === selId)) selId = null;
    let html = reservedRects().map((r) => `<div class="res" style="left:${r.l * k}px;top:${r.t * k}px;width:${r.w * k}px;height:${r.h * k}px">${r.label}</div>`).join('');
    const cur = list.find((p) => p.id === selId); const curA = cur ? spec(cur).anchor : null;
    html += ANCHORS.map((a) => { const [ax, ay] = anchorXY(a); return `<div class="anc${a === curA ? ' on' : ''}" style="left:${ax * W}px;top:${ay * H}px"></div>`; }).join('');
    for (const p of list) {
      const s = spec(p); const w = widgetHTML(p.type, s, sample, { counting: false }); const st = placeStyle(s, W, H, k);
      html += `<div class="wid${p.id === selId ? ' sel' : ''}" data-id="${esc(p.id)}" title="${esc(NAME[p.type] || p.type)}" style="left:${st.left}px;top:${st.top}px;transform:${st.tf};transform-origin:${st.origin}"><div class="md-w ${w.cls}">${w.html}</div></div>`;
    }
    if (!list.length) html += '<div class="empty">No HUD widgets yet. Add one above: it shows a counter, a clock, a bar, a message or a row of icons in play.</div>';
    scr.innerHTML = html;
    renderInfo(cur);
  }
  function renderInfo(cur) {
    if (!cur) { info.innerHTML = `<span class="note">${parts().length ? 'Pick a widget to move it.' : ''}</span>`; return; }
    const s = spec(cur);
    info.innerHTML = `<b>${esc(NAME[cur.type] || cur.type)}</b><span class="note">${esc(s.var || s.text || '')}</span><span class="grid9">${[7, 8, 9, 4, 5, 6, 1, 2, 3].map((n) => `<button data-anc="${KEY_ANCHOR[n]}" class="${s.anchor === KEY_ANCHOR[n] ? 'on' : ''}" title="${ANCHOR_LABEL[KEY_ANCHOR[n]]} (${n})"></button>`).join('')}</span>`
      + `<span class="note">${esc(ANCHOR_LABEL[s.anchor] || '')} ${Math.round(+s.x || 0)}, ${Math.round(+s.y || 0)}</span>${SIZES.map((z) => `<button data-size="${z}" class="${(s.size || 'm') === z ? 'on' : ''}">${z.toUpperCase()}</button>`).join('')}`
      + '<button data-pick="1">Select in level</button>';
  }
  // ---- edits: live store patch now, one history step (before -> after) once the burst ends
  const get = (id) => ed?.store?.get?.(id);
  function live(id, patch) {
    const p = get(id); if (!p) return;
    if (!pend || pend.id !== id) { flush(); pend = { id, before: structuredClone(p.props || {}) }; }
    ed.store.patchParts([{ id, patch: { props: { ...(p.props || {}), ...patch } } }]);
    pendT = 0.6; render();
  }
  function flush() {
    if (!pend) return; const p = get(pend.id); const b = pend; pend = null; if (!p) return;
    const after = structuredClone(p.props || {}); if (JSON.stringify(after) === JSON.stringify(b.before)) return;
    try { ed.history.push(new PatchParts([{ id: b.id, patch: { props: b.before } }], [{ id: b.id, patch: { props: after } }], 'HUD layout')); } catch (e) { console.warn('[hud layout]', e); }
  }
  const tick = () => { if (!root.isConnected) { flush(); return; } if (pendT > 0) { pendT -= 0.1; if (pendT <= 0) flush(); } setTimeout(tick, 100); };
  setTimeout(tick, 100);
  const reanchor = (s, el) => {
    // keep the widget where it is on screen; switch to the anchor nearest its centre
    const r = el.getBoundingClientRect(), sr = scr.getBoundingClientRect();
    const w = r.width / k, h = r.height / k; const L = Math.max(0, Math.min(RW - w, (r.left - sr.left) / k)), T = Math.max(0, Math.min(RH - h, (r.top - sr.top) / k)); const cx = L + w / 2, cy = T + h / 2; // kept on the screen
    let best = s.anchor, bd = Infinity; for (const a of ANCHORS) { const [ax, ay] = anchorXY(a); const d = (ax * RW - cx) ** 2 + (ay * RH - cy) ** 2; if (d < bd) { bd = d; best = a; } }
    const [ax, ay] = anchorXY(best);
    return { anchor: best, x: Math.round(L + ax * w - ax * RW), y: Math.round(T + ay * h - ay * RH) };
  };
  const setAnchor = (id, a) => { const p = get(id); if (!p) return; const o = ins(a); live(id, { anchor: a, x: o.x, y: o.y }); };
  const nudge = (id, dx, dy) => { const p = get(id); if (!p) return; const s = spec(p); live(id, { x: Math.max(-640, Math.min(640, (+s.x || 0) + dx)), y: Math.max(-360, Math.min(360, (+s.y || 0) + dy)) }); };
  const resize = (id, d) => { const p = get(id); if (!p) return; const i = SIZES.indexOf(spec(p).size || 'm'); const n = SIZES[Math.max(0, Math.min(2, i + d))]; live(id, { size: n }); };
  const pick = (id) => { selId = id; render(); };
  const pickInLevel = (id) => { flush(); try { ed.setSelection?.([id]); } catch (e) {} };
  // ---- mouse
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.add) { addWidget(b.dataset.add); return; }
    if (b.dataset.anc && selId) { setAnchor(selId, b.dataset.anc); return; }
    if (b.dataset.size && selId) { live(selId, { size: b.dataset.size }); return; }
    if (b.dataset.pick && selId) pickInLevel(selId);
  });
  scr.addEventListener('pointerdown', (e) => {
    scr.focus({ preventScroll: true });
    const w = e.target.closest('.wid'); if (!w) { selId = null; render(); return; }
    const id = w.dataset.id; if (selId !== id) { selId = id; render(); }
    const el2 = scr.querySelector(`.wid[data-id="${CSS.escape(id)}"]`); const p = get(id); if (!el2 || !p) return;
    const s = spec(p); drag = { id, x: e.clientX, y: e.clientY, sx: +s.x || 0, sy: +s.y || 0, el: el2, moved: false, s };
    el2.classList.add('drag'); scr.setPointerCapture?.(e.pointerId); e.preventDefault();
  });
  scr.addEventListener('pointermove', (e) => {
    if (!drag) return; const dx = (e.clientX - drag.x) / k, dy = (e.clientY - drag.y) / k; if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 3) return; drag.moved = true;
    const st = placeStyle({ ...drag.s, x: drag.sx + dx, y: drag.sy + dy }, W, H, k); drag.el.style.left = st.left + 'px'; drag.el.style.top = st.top + 'px';
  });
  const endDrag = () => { if (!drag) return; const d = drag; drag = null; d.el.classList.remove('drag'); if (!d.moved) return; const patch = reanchor(d.s, d.el); flush(); live(d.id, patch); flush(); };
  scr.addEventListener('pointerup', endDrag); scr.addEventListener('pointercancel', endDrag); scr.addEventListener('lostpointercapture', endDrag);
  scr.addEventListener('dblclick', (e) => { const w = e.target.closest('.wid'); if (w) pickInLevel(w.dataset.id); });
  // ---- keyboard (screen focused)
  scr.addEventListener('keydown', (e) => {
    const list = parts(); if (!list.length) return;
    const stop = () => { e.preventDefault(); e.stopPropagation(); };
    if (e.key === 'Tab') { const i = list.findIndex((p) => p.id === selId); const n = list.length; const j = i < 0 ? (e.shiftKey ? n - 1 : 0) : (i + (e.shiftKey ? -1 : 1) + n) % n; pick(list[j].id); stop(); return; }
    if (e.key === 'Escape') { flush(); if (selId) { selId = null; render(); } else scr.blur(); stop(); return; }
    if (!selId) { if (/^Arrow/.test(e.key) || e.key === 'Enter') { pick(list[0].id); stop(); } return; }
    const st = e.shiftKey ? 10 : 2;
    const mv = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[e.key];
    if (mv) { nudge(selId, mv[0], mv[1]); stop(); return; }
    const dig = /^(Digit|Numpad)([1-9])$/.exec(e.code); if (dig) { setAnchor(selId, KEY_ANCHOR[dig[2]]); stop(); return; }
    if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') { resize(selId, 1); stop(); return; }
    if (e.key === '-' || e.code === 'NumpadSubtract') { resize(selId, -1); stop(); return; }
    if (e.key === 'Enter') { pickInLevel(selId); stop(); }
  });
  scr.addEventListener('blur', () => flush());
  function addWidget(type) {
    const n = parts().length; const d = defOf(type); const a = d?.props?.anchor?.default || 'tc';
    const f = ed?.focus; const pos = f ? [Math.round(f.x) + (n % 3) * 1.6, Math.round(f.y ?? 0) + 1.2, Math.round(f.z)] : [n * 1.6, 1.2, 0];
    try { const added = ed.addParts?.([{ type, pos, rot: 0, yaw: 0, scale: [1, 1, 1], props: { anchor: a, ...ins(a), y: (ins(a).y || 0) + (a[0] === 'b' ? -60 : 60) * (n % 3) } }], 'Add ' + (NAME[type] || 'HUD widget')); if (added?.[0]) selId = added[0].id; } catch (e) { console.warn('[hud layout] add', e); }
    render(); scr.focus({ preventScroll: true });
  }
  // keep in step with the level (undo / redo / props panel edits / another level)
  const offFns = []; const onStore = () => { if (!root.isConnected) { offFns.forEach((f) => f()); offFns.length = 0; return; } if (!drag) render(); };
  for (const ev of ['changed', 'added', 'removed', 'reset']) { try { const off = ed?.store?.on?.(ev, onStore); if (typeof off === 'function') offFns.push(off); } catch (e) {} }
  try { new ResizeObserver(() => { if (root.isConnected && !drag) render(); }).observe(scr); } catch (e) {}
  el.__view = { render, blur: () => { flush(); scr.blur(); }, select: pick, get selected() { return selId; } };
  requestAnimationFrame(render); render();
  return el.__view;
}
