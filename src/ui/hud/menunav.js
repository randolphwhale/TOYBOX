// V1-12 Menus. Shared glue between every in-play panel and input/MenuNav.js (V1-02 owns MenuNav, glyphs, keyGuard; this file only
// uses their APIs). One behaviour everywhere (docs/design/controls.md 4.6):
//   tap = exactly one move; hold = one move, then after 320 ms one move every 110 ms (MenuNav timing), read ONCE PER RENDER FRAME from
//   raw key state (never per physics substep, never from ctx.input.move); last pressed of two opposite keys wins;
//   a tap at the end of a list wraps, a held repeat stops at the end (step(i, d, n, repeat));
//   confirm = E / Enter / Space (and LMB while the pointer is locked), back = Esc (routed by the modal stack to the TOP panel only) /
//   Backspace, tabs = Q / R; MenuNav's open guard (keys held at open must be released, confirm / back ignored for 120 ms), its modal
//   flag (play/Input reports neutral values while the menu is open) and its close guard (the key that closed the menu is swallowed for
//   gameplay until released: no jump when Space leaves a shop).
//   F2: every panelNav / domNav is a modal of src/input/uiStack.js while open: a cursor shows and the panel can be clicked (pointer
//   panels), Esc reaches only the topmost panel (as `back`), a panel under another one reads no keys, and closing the last panel
//   gives the pointer back to the game (or the stack's "click to resume" chip). No panel frees / grabs the mouse itself.
//
// API
//   menuGlyph(action) -> 'E' ; menuKbd(action) -> keycap html ; actionGlyph(action, ctx) / actionKbd(action, ctx) (gameplay keys)
//   hintHTML([[action | action[] | '#literal', label], ...]) -> footer hint bar ("E Choose  Esc Back"), keycaps from input/glyphs.js
//   inputKeys(getInput)        key state = union of play/Input's raw key map (node + browser) and a window key tracker (browser:
//                              Enter / Esc / Backspace / PgUp ... that play/Input does not track); MenuNav key-state interface
//   manualKeys()               MenuNav key state fed by a DOM panel's own capturing key handler (.feed / .set(code, down))
//   panelNav({ keys | input, id, pointer = true, pause = false, el?, modal = true }) -> nav
//     nav.open({ pointer?, pause?, el? })  when the panel opens: pushes the modal (pointer: shows the cursor, input/cursor.js;
//                                    pause: the world waits; el: the panel root, made clickable under #ui while open)
//     nav.close()                    when it closes (pops the modal; the stack restores the pointer)
//     nav.update(dt) -> { dx, dy, rx, ry (true = held repeat), confirm, back, tabPrev, tabNext, pick, any }
//   step(i, d, n, repeat) -> index (wraps on a tap, clamps on a held repeat)
//   frameHook(ctx, name, fn(dt), dispose?) -> unregister   per-render-frame callback (ctx.registerSystem().frameUpdate)
//   domLoop(fn(dt)) -> { rec, stop() }   rAF driver for DOM panels; tests set globalThis.__tbMenuNav.manual = true and call
//                                        globalThis.__tbMenuNav.tick(dt) to drive every live DOM panel at a chosen frame rate
//   domNav(root, opts)          geometric keyboard focus over a DOM panel's controls (see below)
import { createMenuNav } from '../../input/MenuNav.js';
import { keyLabel, glyph, glyphHTML, glyphInfo, getFamily, codeHTML } from '../../input/glyphs.js';
import { getBindings, MENU_DEFAULTS } from '../../input/Bindings.js';
import { openModal } from '../../input/uiStack.js';
import { cursorOn } from '../../input/cursor.js';
import { padKeys } from '../../input/padKeys.js';
import { subscribe as subscribeKeys } from '../../input/keyState.js'; // FX-input

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ALIAS = { up: 'menuUp', down: 'menuDown', left: 'menuLeft', right: 'menuRight' };
const FALLBACK = { menuUp: ['KeyW', 'ArrowUp'], menuDown: ['KeyS', 'ArrowDown'], menuLeft: ['KeyA', 'ArrowLeft'], menuRight: ['KeyD', 'ArrowRight'],
  confirm: ['Enter', 'NumpadEnter', 'Space', 'KeyE'], back: ['Escape', 'Backspace'], tabPrev: ['KeyQ'], tabNext: ['KeyR'] };
const live = () => { try { return getBindings(); } catch (e) { return null; } };
export function menuCodes(a) {
  a = ALIAS[a] || a;
  let c = null; try { c = live()?.codesFor?.(a, 'menu'); } catch (e) { c = null; }
  return Array.isArray(c) && c.length ? c : (MENU_DEFAULTS?.[a] || FALLBACK[a] || []);
}
export const MENU_ACTIONS = ['menuUp', 'menuDown', 'menuLeft', 'menuRight', 'confirm', 'back', 'tabPrev', 'tabNext', 'alt1', 'alt2', 'pagePrev', 'pageNext'];
// the keycap shown first: E for confirm (the interact key that opened the panel), W/S/A/D for moves, else the bindings' first code
const PREF = { confirm: ['KeyE', 'Enter'], menuUp: ['KeyW'], menuDown: ['KeyS'], menuLeft: ['KeyA'], menuRight: ['KeyD'], back: ['Escape'], tabPrev: ['KeyQ'], tabNext: ['KeyR'] };
const prefCode = (a) => { a = ALIAS[a] || a; const cs = menuCodes(a); return (PREF[a] || []).find((x) => cs.includes(x)) || cs[0] || null; };
export function menuGlyph(action) { const c = prefCode(action); return c ? keyLabel(c) : String(action); }
const PAD_AS = { up: 'menuUp', down: 'menuDown', left: 'menuLeft', right: 'menuRight' }; // in a menu the d-pad, not the stick
export function menuKbd(action) { try { const p = PAD_AS[action] || action; if (getFamily() === 'pad' && glyphInfo(p, { context: 'menu' }).kind === 'pad') return glyphHTML(p, { context: 'menu', size: 'inline' }); return codeHTML(prefCode(action), { size: 'inline' }); } catch (e) { return '<kbd class="tb-key">' + esc(menuGlyph(action)) + '</kbd>'; } }
// a gameplay action's key (horn, nitro, interact...) through the glyph helper; never throws
export function actionGlyph(action, context = 'foot') {
  try { const g = glyph(action, { context }); if (g && g !== '?') return g; } catch (e) {}
  try { const c = live()?.codesFor?.(action, context); if (c?.length) return keyLabel(c[0]); } catch (e) {}
  return '?';
}
export function actionKbd(action, context = 'foot') { try { return glyphHTML(action, { context, size: 'inline', noUnboundNote: true }); } catch (e) { return '<kbd class="tb-key">' + esc(actionGlyph(action, context)) + '</kbd>'; } }
// items: [[keys, label]]; keys = menu action ('confirm'), an array of actions (['up','down'] -> W S), or a literal ('#1-4')
export function hintHTML(items) {
  return '<span class="tb-hintbar tb-menuhint">' + items.filter(Boolean).map(([k, label]) => {
    let keys;
    if (Array.isArray(k)) keys = [...new Set(k.map(menuKbd))].join(''); // one stick or d-pad for all four ways
    else if (typeof k === 'string' && k.startsWith('#')) { try { keys = codeHTML('Digit1', { size: 'inline', label: k.slice(1) }); } catch (e) { keys = '<kbd class="tb-key">' + esc(k.slice(1)) + '</kbd>'; } }
    else keys = menuKbd(k);
    return `<span>${keys} ${esc(label)}</span>`;
  }).join(' ') + '</span>';
}

// ------------------------------------------------------------------ key state (MenuNav interface: down, isDown, anyDown, seqOf, shift)
// Like MenuNav's createKeyState, plus a tap latch: a key pressed and released between two render frames (a quick tap on a slow frame)
// still reads as down for one update (frame() is called by panelNav after each update), so no tap is ever lost.
function latchKeys(target) {
  const down = new Set(), seq = new Map(), pending = new Set(); let seen = new Set(), n = 0;
  const isText = (t) => !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
  const ks = {
    down, shift: false,
    // keys physically held now (a released tap waiting for its frame is not): what a closing menu may swallow for gameplay
    get held() { const s = new Set(down); for (const c of pending) s.delete(c); return s; },
    isDown: (c) => down.has(c), anyDown: (cs) => !!cs && cs.some((c) => down.has(c)), seqOf: (c) => seq.get(c) || 0,
    feed(code, on) {
      if (!code) return;
      if (on) { if (!down.has(code)) { down.add(code); seq.set(code, ++n); seen.delete(code); } pending.delete(code); }
      else if (down.has(code)) {
        if (seen.has(code)) { down.delete(code); seq.delete(code); }
        else {
          // a tap shorter than a frame stays "down" until the next frame() -- but only that long: with no panel framing this shared
          // tracker (all closed), a stale latch used to linger and get swallowed for gameplay at the next panel close (the first W
          // after a menu did nothing)
          pending.add(code);
          setTimeout(() => { if (pending.has(code)) { pending.delete(code); down.delete(code); seq.delete(code); ks.shift = down.has('ShiftLeft') || down.has('ShiftRight'); } }, 1500);
        }
      }
      ks.shift = down.has('ShiftLeft') || down.has('ShiftRight');
    },
    frame() { for (const c of pending) { down.delete(c); seq.delete(c); } pending.clear(); seen = new Set(down); ks.shift = down.has('ShiftLeft') || down.has('ShiftRight'); },
    clear() { down.clear(); seq.clear(); pending.clear(); seen.clear(); ks.shift = false; },
    set: (code, on) => ks.feed(code, on),
    dispose() { if (target) { target.removeEventListener?.('keydown', kd); target.removeEventListener?.('keyup', ku); target.removeEventListener?.('blur', bl); } ks.clear(); },
  };
  const kd = (e) => { if (!e.repeat && !isText(e.target)) ks.feed(e.code, true); }, ku = (e) => ks.feed(e.code, false), bl = () => ks.clear();
  if (target) { target.addEventListener?.('keydown', kd); target.addEventListener?.('keyup', ku); target.addEventListener?.('blur', bl); }
  return ks;
}
let RAW = null;
// FX-input: physical keyups a panel stopped on window capture and the shared release-alls (blur, hidden, modal) reach this tracker too
const raw = () => RAW || (RAW = latchKeys(typeof window !== 'undefined' ? window : null), subscribeKeys((ev) => { if (ev.type === 'releaseAll') RAW.clear(); else if (ev.type === 'up') RAW.feed(ev.code, false); }), RAW); // shared window tracker; never disposed (tiny)
export function inputKeys(getInput) {
  const r = raw();
  const mapOf = () => { const inp = typeof getInput === 'function' ? getInput() : getInput; const k = inp && (inp._keys || inp.keys); return k && typeof k.has === 'function' ? k : null; };
  const isDown = (c) => r.isDown(c) || !!mapOf()?.has(c);
  const seqOf = (c) => { const m = mapOf(); const v = m instanceof Map ? +m.get(c) || 0 : 0; return Math.max(r.seqOf?.(c) || 0, v, isDown(c) ? 1 : 0); };
  return {
    isDown, seqOf, anyDown: (cs) => !!cs && cs.some(isDown),
    get down() { const s = new Set(r.held); const m = mapOf(); if (m) for (const c of m.keys()) s.add(c); return s; },
    get shift() { return isDown('ShiftLeft') || isDown('ShiftRight'); },
    feed: (code, on) => r.feed?.(code, on), clear: () => r.clear?.(), frame: () => r.frame?.(),
  };
}
export function manualKeys() { return latchKeys(null); }

// ------------------------------------------------------------------ the panel navigator
const doc = () => (typeof document !== 'undefined' ? document : null);
const locked = () => { try { return !!doc()?.pointerLockElement && !cursorOn(); } catch (e) { return false; } };
const NONE = { dx: 0, dy: 0, rx: false, ry: false, confirm: false, back: false, tabPrev: false, tabNext: false, pick: -1, any: false };
const DIRS = { up: 'menuUp', down: 'menuDown', left: 'menuLeft', right: 'menuRight' };
let SEQ = 0;
export function panelNav(o = {}) {
  const getInput = o.input;
  const keys = o.keys || inputKeys(getInput);
  const id = o.id || 'menu' + ++SEQ;
  const nav = createMenuNav({ keys, id, modal: o.modal !== false, sound: () => {} }); // panels play their own move / confirm sounds
  const was = { up: false, down: false, left: false, right: false };
  let isOpen = false, lmb = false, openT = 0, modal = null, pendingBack = false;
  const acts = new Map(); // action edges for pressed(); a key already held when the panel opens never counts (was undefined -> false)
  const held = (d) => keys.anyDown(menuCodes(DIRS[d]));
  const syncDirs = () => { for (const d in DIRS) was[d] = held(d); };
  const inp = () => (typeof getInput === 'function' ? getInput() : getInput);
  const self = {
    id, keys, nav,
    get isOpen() { return isOpen; },
    get modal() { return modal; },
    open(oo = {}) {
      if (isOpen) nav.reset(); else nav.open();
      syncDirs(); acts.clear(); isOpen = true; openT = 0; pendingBack = false; lmb = keys.isDown('Mouse0') || !!inp()?._mouse?.lmb;
      if (o.modal !== false && !modal?.open) {
        modal = openModal(id, { pointer: oo.pointer ?? o.pointer ?? true, pause: oo.pause ?? o.pause ?? false, el: oo.el ?? o.el ?? null, kind: oo.kind || o.kind,
          back: () => { pendingBack = true; o.flushBack?.(); }, close: () => { modal = null; self.close(); } });
      }
    },
    close() {
      if (!isOpen) return; isOpen = false; nav.close(); pendingBack = false;
      const m = modal; modal = null; m?.close();
    },
    // true while another modal sits on top of this panel (it then reads no keys)
    get covered() { return !!modal && modal.open && !modal.isTop; },
    update(dt = 0) {
      const e = nav.update(dt); openT += dt; keys.frame?.();
      if (self.covered) { syncDirs(); lmb = keys.isDown('Mouse0') || !!inp()?._mouse?.lmb; return { ...NONE }; }
      const out = { dx: e.dx, dy: e.dy, rx: false, ry: false, confirm: !!e.confirm, back: !!e.back, tabPrev: !!e.tabPrev, tabNext: !!e.tabNext, pick: e.pick ?? -1, any: false };
      // a direction already held on the previous frame is a held repeat (stops at list ends)
      // MenuNav reports it natively (out.rx / out.ry); older builds: infer from the previous frame's key state
      if (e.dy) out.ry = typeof e.ry === 'boolean' ? e.ry : e.dy < 0 ? was.up : was.down;
      if (e.dx) out.rx = typeof e.rx === 'boolean' ? e.rx : e.dx < 0 ? was.left : was.right;
      syncDirs();
      // LMB while the pointer is locked (the panel is not under the cursor): confirm
      const m = keys.isDown('Mouse0') || !!inp()?._mouse?.lmb;
      if (m && !lmb && openT > 0.12 && locked()) out.confirm = true;
      lmb = m;
      // Esc (the modal stack hands it to the top panel only)
      if (pendingBack) { pendingBack = false; out.back = true; }
      out.any = !!(out.dx || out.dy || out.confirm || out.back || out.tabPrev || out.tabNext);
      return out;
    },
    // a gameplay key used inside a panel (garage horn): its own press edge from raw key state (the play input is neutral while a
    // modal menu is open); call once per frame per action
    pressed(action, context = 'foot') {
      let cs = null; try { cs = live()?.codesFor?.(action, context); } catch (e) { cs = null; }
      const on = !!cs?.length && keys.anyDown(cs); const k = action + ':' + context; const was = acts.get(k); acts.set(k, on);
      return on && was === false;
    },
    dispose() { self.close(); nav.dispose(); },
  };
  return self;
}

// wrap on a tap, stop at the ends on a held repeat
export function step(i, d, n, repeat = false) {
  if (!(n > 0) || !d) return i;
  const j = i + d;
  if (repeat) return j < 0 ? 0 : j >= n ? n - 1 : j;
  return ((j % n) + n) % n;
}

// ------------------------------------------------------------------ frame hooks
export function frameHook(ctx, name, fn, dispose) {
  if (!ctx?.registerSystem) return () => {};
  const sys = { name, update() {}, frameUpdate: (dt) => fn(dt), dispose: () => { try { dispose?.(); } catch (e) {} } };
  try { return ctx.registerSystem(sys, { phase: 'post', name, pausable: false, builtin: true }) || (() => {}); } catch (e) { return () => {}; }
}

// DOM panels: one rAF loop per open panel, or manual ticking from tests.
// globalThis.__tbMenuNav (tests / QA): manual, tick(dt), live, panels {name: opener} (registered by DOM panel modules), focus() ->
//   {index, n, moves, label} of the newest DOM panel's keyboard focus
const LIVE = new Set();
const NAVG = (globalThis.__tbMenuNav ||= { manual: false, panels: {}, tick(dt = 1 / 60) { for (const l of [...LIVE]) l.fn(dt); }, get live() { return LIVE.size; },
  focus() { const l = [...LIVE].reverse().find((r) => r.info); return l ? l.info() : null; } });
export function registerPanelOpener(name, fn) { NAVG.panels ||= {}; NAVG.panels[name] = fn; }
export function domLoop(fn) {
  const rec = { fn, raf: 0, last: 0 };
  const raf = globalThis.requestAnimationFrame, caf = globalThis.cancelAnimationFrame;
  const loop = (t) => {
    rec.raf = raf ? raf(loop) : 0;
    const dt = rec.last ? Math.min(0.1, (t - rec.last) / 1000) : 0; rec.last = t;
    if (!NAVG.manual) { try { fn(dt); } catch (e) { console.error('[menu nav]', e); } }
  };
  LIVE.add(rec); if (raf) rec.raf = raf(loop);
  return { rec, stop() { LIVE.delete(rec); if (rec.raf && caf) caf(rec.raf); rec.raf = 0; } };
}

// ------------------------------------------------------------------ DOM panels (pointer free: workshop, Box Machine, ...)
// domNav(root, { selector, onBack(), onTab(dir)?, onEnterText(el)?, start?, id?, el? (modal root, default root), pointer?, pause? }) -> { onKey(e, down) -> bool, focus(el), current, stop() }
//   Keyboard focus over the panel's controls: W/S/A/D + arrows move to the geometrically nearest control in that direction (a tap past
//   the edge wraps to the far side, a held repeat stops), E / Enter / Space click it (a <select> steps its option with A/D), Esc /
//   Backspace = onBack, Q / R = onTab(-1 | +1). While a text field has focus only the arrows, Enter and Esc navigate (typing stays
//   typing). The focused control carries .tb-navfocus + MenuNav's .nav-focus (outline injected once) and is scrolled into view; mouse
//   hover moves it. The panel's own capturing key handler calls onKey(e, down) for every keydown / keyup and swallows the event when
//   it returns true.
const NAV_CSS = '.tb-navfocus{outline:3px solid #ffc61a !important;outline-offset:2px;box-shadow:0 0 0 6px #ffc61a44 !important}';
const TEXT_KEYS = new Set(['ArrowUp', 'ArrowDown', 'Enter', 'NumpadEnter', 'Escape']);
const isTextEl = (t) => !!t && ((t.tagName === 'INPUT' && !/^(button|checkbox|radio|color|range|submit|reset)$/i.test(t.type || 'text')) || t.tagName === 'TEXTAREA' || t.isContentEditable);
export function domNav(root, o = {}) {
  const d = root?.ownerDocument || doc(); if (!d?.createElement) return null;
  if (!d.getElementById('tb-navfocus-css')) { const s = d.createElement('style'); s.id = 'tb-navfocus-css'; s.textContent = NAV_CSS; d.head?.appendChild(s); }
  const keys = manualKeys(); const pn = panelNav({ keys, id: o.id || 'domnav', modal: o.modal, pointer: o.pointer, pause: o.pause, el: o.el || root, flushBack: () => flushEdge() });
  const all = new Set(MENU_ACTIONS.flatMap((a) => menuCodes(a)));
  const sel = o.selector || 'button,select,input,[data-nav]';
  const visible = (el) => { if (!el.isConnected || el.disabled) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const items = () => [...root.querySelectorAll(sel)].filter(visible);
  let cur = null, lastRect = null, lastIdx = 0, moves = 0;
  const centre = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
  function focus(el, scroll = true) {
    if (!el) return;
    if (cur && cur !== el) cur.classList.remove('tb-navfocus', 'nav-focus');
    cur = el; el.classList.add('tb-navfocus', 'nav-focus'); lastRect = el.getBoundingClientRect(); lastIdx = Math.max(0, items().indexOf(el));
    if (scroll) { try { el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) {} }
    try { if (isTextEl(el) || el.tagName === 'SELECT') el.focus({ preventScroll: true }); else if (isTextEl(d.activeElement)) d.activeElement.blur(); } catch (e) {}
  }
  function current() {
    if (cur && visible(cur)) return cur;
    const list = items(); if (!list.length) return null;
    // re-rendered: the control nearest to where the focus was (else the same index)
    let best = list[Math.min(lastIdx, list.length - 1)];
    if (lastRect) { const c = centre(lastRect); let bd = Infinity; for (const el of list) { const p = centre(el.getBoundingClientRect()); const dd = (p.x - c.x) ** 2 + (p.y - c.y) ** 2; if (dd < bd) { bd = dd; best = el; } } }
    focus(best, false); return best;
  }
  function move(dx, dy, rep) {
    const list = items(); if (!list.length) return false;
    const c0 = current(); if (!c0) { focus(list[0]); return true; }
    const a = centre(c0.getBoundingClientRect());
    const score = (el, sign) => { const p = centre(el.getBoundingClientRect()); const along = (dx ? (p.x - a.x) * dx : (p.y - a.y) * dy) * sign, across = dx ? Math.abs(p.y - a.y) : Math.abs(p.x - a.x); return along < 4 ? Infinity : sign * along + across * 2.5; };
    let best = null, bs = Infinity;
    for (const el of list) { if (el === c0) continue; const s = score(el, 1); if (s < bs) { bs = s; best = el; } }
    if (!best && !rep) for (const el of list) { if (el === c0) continue; const s = score(el, -1); if (s < bs) { bs = s; best = el; } } // wrap: the far side
    if (!best) return false;
    focus(best); return true;
  }
  function stepSelect(el, dir) { const n = el.options?.length || 0; if (!n) return; el.selectedIndex = (el.selectedIndex + dir + n) % n; el.dispatchEvent(new Event('change', { bubbles: true })); }
  function activate(el) {
    if (!el) return;
    if (isTextEl(el)) { o.onEnterText?.(el); return; }
    if (el.tagName === 'SELECT') { stepSelect(el, 1); return; }
    try { el.click(); } catch (e) {}
  }
  // a controller: d-pad or left stick moves, A or X chooses, B or Start goes back, LB and RB change tab. What is held as the panel opens waits
  const pad = padKeys((c, on) => keys.feed(c, on), { 4: menuCodes('tabPrev')[0], 5: menuCodes('tabNext')[0], 9: 'Escape' });
  const tick = (dt) => {
    if (!root.isConnected) { api.stop(); return; } // the panel was removed without closing its nav: never leave a modal behind
    if (pn.covered) pad.reset(); else pad.poll();
    const k = pn.update(dt); if (!k.any) return;
    const c = current();
    if (k.back) { o.onBack?.(); return; }
    if ((k.tabPrev || k.tabNext) && o.onTab) { o.onTab(k.tabNext ? 1 : -1); return; }
    if (k.dx && c?.tagName === 'SELECT') { stepSelect(c, k.dx); return; }
    if (k.dx && c?.type === 'range') { const was = c.value; if (k.dx > 0) c.stepUp(); else c.stepDown(); if (c.value !== was) c.dispatchEvent(new Event('input', { bubbles: true })); return; }
    let moved = false;
    if (k.dy) moved = move(0, k.dy, k.ry); else if (k.dx) moved = move(k.dx, 0, k.rx);
    if (moved) { moves++; o.onMove?.(cur); }
    if (k.confirm) activate(c || current());
  };
  // Menu taps can begin and end between paints on a busy level backdrop.
  // Sample both edges immediately. Use a single clock across input and paint
  // so a held key cannot accumulate the same repeat interval twice.
  let last = performance.now();
  const advance = dt => {
    if (!o.immediate || NAVG.manual) return tick(dt);
    const now = performance.now(), elapsed = Math.max(0, (now - last) / 1000);
    last = now;
    tick(Math.min(0.25, elapsed));
  };
  const flushEdge = () => { if (o.immediate && !NAVG.manual) advance(0); };
  const loop = domLoop(advance);
  loop.rec.info = () => { const list = items(); const c = cur && list.includes(cur) ? cur : null; return { index: c ? list.indexOf(c) : -1, n: list.length, moves, label: (c?.textContent || c?.value || c?.title || '').trim().slice(0, 40) }; };
  let hx = null, hy = null;
  const onHover = (e) => {
    if (hx !== null && Math.abs(e.clientX - hx) + Math.abs(e.clientY - hy) <= 4) return; hx = e.clientX; hy = e.clientY;
    const t = e.target.closest?.(sel); if (t && root.contains(t) && t !== cur) focus(t, false);
  };
  root.addEventListener('mousemove', onHover);
  const onBlur = () => keys.clear(); globalThis.addEventListener?.('blur', onBlur);
  pn.open();
  if (o.start !== false) { const s = typeof o.start === 'function' ? o.start() : o.start; if (s) focus(s, false); }
  const api = {
    get current() { return cur; }, focus, tick, keys,
    onKey(e, down) {
      const code = e.code; if (!all.has(code)) return false;
      if (isTextEl(e.target) && !TEXT_KEYS.has(code)) return false; // typing
      if (down && e.repeat) return true; // OS key repeat: MenuNav does its own timing
      keys.feed(code, down);
      flushEdge();
      return true;
    },
    stop() { loop.stop(); pn.dispose(); keys.clear(); root.removeEventListener('mousemove', onHover); globalThis.removeEventListener?.('blur', onBlur); cur?.classList.remove('tb-navfocus', 'nav-focus'); cur = null; },
  };
  return api;
}

// tests: the shared window key tracker (node has no window: dev/qa/menu.nav.mjs feeds Enter / Escape here directly)
export const rawKeys = () => raw();
