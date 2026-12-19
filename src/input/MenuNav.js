// Wave 1 Controls stream (V1-02). Shared menu navigation for every panel (garage, satchel, shop, party, pause, title, Controls...).
// Fixes the "held key scrolls far too fast" class of bugs: it runs once per RENDER frame from RAW key state (never per physics
// substep, never from ctx.input.move). Design: docs/design/controls.md 4.6.
//   tap = exactly one step on key-down; hold = after `delay` (320 ms) one step every `repeat` (110 ms); with `accel` (long lists)
//   the repeat drops to 70 ms after 1.5 s. A tap at the end of a list wraps; a held repeat stops at the end.
//   Opposite keys: the last pressed wins. Open guard: keys already down when the menu opens must be released first, and
//   confirm / back are ignored for 120 ms. Close guard: the key that closed the menu is swallowed for gameplay until released.
//
// createKeyState(target = window, { capture = false }) -> { down: Set<code>, isDown(code), anyDown(codes[]), seqOf(code), shift,
//     feed(code, down), clear(), dispose() }   raw keydown/keyup tracker (ignores key repeats and text inputs; clears on blur).
//     target null = no listeners: feed() it yourself (a panel that captures and stops key events).
// createMenuNav({ keys?, delay = 0.32, repeat = 0.11, accel = false, bindings?, preset?,
//                 items? (count | array), columns = 1, wrap = true, index = 0,
//                 onMove(i, prev), onConfirm(i), onBack(), onTab(dir), onAlt(n), onPage(dir), onPick(n), sound?(name), auto = false, id? })
//   update(dt) -> { dx, dy, confirm, back, tabPrev, tabNext, alt1, alt2, pagePrev, pageNext, pick, shift, moved, repeat, index }   edges this frame
//     (repeat: the dx / dy step came from holding, not a fresh tap: callers that handle wrapping themselves stop at the ends)
//   index / setItems(n | array, columns?) / focus(i) / open() / close({ swallow = true }) / reset() / isOpen / dispose()
//   attach(rootEl, { selector = '[data-nav]', grid = false }) -> DOM mode: items are elements; focus class 'nav-focus', hover
//     moves focus after > 4 px of travel, confirm clicks the focused element, focused item scrolls into view (1-row margin)
//   hints([[action, verb], ...]) -> footer hint bar markup built from glyphs (input/glyphs.js)
// Codes come from bindings.codesFor(<menu action>, 'menu') when given (input/Bindings.js), else MENU_DEFAULTS (+ IJKL when that
// two-hands preset is active).
import { MENU_DEFAULTS, getBindings } from './Bindings.js';
import { createMenuPad } from './MenuPad.js';
import { swallowKeys, setMenuOpen } from './keyGuard.js';
import { subscribe as subscribeKeys } from './keyState.js';
import { hintBar } from './glyphs.js';

export const MENU_NAV_DELAY = 0.32, MENU_NAV_REPEAT = 0.11, MENU_NAV_ACCEL = 0.07, MENU_NAV_ACCEL_AFTER = 1.5, MENU_OPEN_GUARD = 0.12;
const NAV = ['menuUp', 'menuDown', 'menuLeft', 'menuRight'];
const EDGE = ['confirm', 'back', 'tabPrev', 'tabNext', 'alt1', 'alt2', 'pagePrev', 'pageNext'];
const PICK = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9'];
const isText = (t) => !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export function createKeyState(target = typeof window !== 'undefined' ? window : null, o = {}) {
  const down = new Set(); const seq = new Map(); const taps = new Set(); let n = 0;
  const ks = {
    down, taps, shift: false,
    isDown: (c) => down.has(c) || taps.has(c), anyDown: (cs) => !!cs && cs.some((c) => down.has(c)), seqOf: (c) => seq.get(c) || 0,
    // taps: keys pressed since the last update(), kept even if already released (a tap shorter than a frame still counts)
    feed(code, isDown) { if (!code) return; if (isDown) { if (!down.has(code)) { down.add(code); taps.add(code); seq.set(code, ++n); } } else { down.delete(code); if (!taps.has(code)) seq.delete(code); } ks.shift = down.has('ShiftLeft') || down.has('ShiftRight'); },
    clear() { down.clear(); seq.clear(); taps.clear(); ks.shift = false; },
    endFrame() { for (const c of taps) if (!down.has(c)) seq.delete(c); taps.clear(); },
    dispose() { unsub(); if (target && !viaTracker) { target.removeEventListener?.('keydown', kd, o.capture); target.removeEventListener?.('keyup', ku, o.capture); target.removeEventListener?.('blur', bl); } ks.clear(); },
  };
  // FX-input: the window tracker (input/keyState.js) is the one source of key state: it sees every key before any panel can stop
  // it and releases on blur / hidden / modal / Meta. A key state on window reads it; a manual one (target null, fed by a panel's
  // own handler) or one on an element still gets every physical keyup and every release-all from it.
  const viaTracker = typeof window !== 'undefined' && target === window;
  const kd = (e) => { if (!e.repeat && !isText(e.target)) ks.feed(e.code, true); };
  const ku = (e) => ks.feed(e.code, false);
  const bl = () => ks.clear();
  const unsub = subscribeKeys((ev) => { if (ev.type === 'releaseAll') ks.clear(); else if (ev.type === 'up') ks.feed(ev.code, false); else if (viaTracker && ev.type === 'down') ks.feed(ev.code, true); });
  if (target && !viaTracker) { target.addEventListener?.('keydown', kd, o.capture); target.addEventListener?.('keyup', ku, o.capture); target.addEventListener?.('blur', bl); }
  return ks;
}

let sfx = null, sfxTried = false;
function defaultSound(name) {
  if (!sfxTried) { sfxTried = true; if (typeof document !== 'undefined' && !document.__qaStub) import('../audio/Sfx.js').then((m) => { sfx = m.sfx; }).catch(() => {}); }
  const P = { move: [1.25, 0.32], confirm: [1.6, 0.5], back: [0.85, 0.42], error: [0.55, 0.45], tab: [1.1, 0.4] }[name] || [1, 0.4];
  try { sfx?.play?.('ui', { pitch: P[0], volume: P[1] }); } catch (e) {}
}
let navIds = 0;

export function createMenuNav(o = {}) {
  const own = !o.keys; const keys = o.keys || createKeyState();
  const pad = o.pad ? createMenuPad(o.readPad) : null;
  let usingPad = false;
  const delay = o.delay ?? MENU_NAV_DELAY, repeat = o.repeat ?? MENU_NAV_REPEAT;
  const id = o.id || 'menu' + ++navIds;
  const bnd = () => o.bindings || (o.bindings === null ? null : safeBindings());
  const codes = (a) => {
    if (/^Digit/.test(a)) return [a];
    const b = bnd(); const c = b?.codesFor?.(a, 'menu');
    if (c && c.length) return c;
    return [...(MENU_DEFAULTS[a] || []), ...(o.preset === 'ijkl' ? { menuUp: ['KeyI'], menuDown: ['KeyK'], menuLeft: ['KeyJ'], menuRight: ['KeyL'] }[a] || [] : [])];
  };
  const latest = (a) => { let s = 0; for (const c of codes(a)) if (keys.isDown(c) && !blocked.has(c)) s = Math.max(s, keys.seqOf(c) || 1); return s; };
  const blocked = new Set(); // codes that must be released before they count (open guard)
  let guardT = 0, open = false, raf = 0, lastT = 0;
  const axis = { x: { dir: 0, t: 0, fired: 0 }, y: { dir: 0, t: 0, fired: 0 } };
  const edgeHeld = new Set();
  let count = 0, items = null, columns = Math.max(1, o.columns | 0 || 1), index = o.index | 0;
  let lastSound = 0;
  const sound = (name) => { const t = now(); if (t - lastSound < 60 && name === 'move') return; lastSound = t; try { (o.sound || defaultSound)(name); } catch (e) {} };
  const setCount = (v) => { if (Array.isArray(v) || (v && typeof v.length === 'number' && typeof v !== 'string')) { items = v; count = v.length; } else { items = null; count = Math.max(0, v | 0); } if (index >= count) index = Math.max(0, count - 1); };
  setCount(o.items ?? 0);
  const wrap = o.wrap !== false;
  const disabled = (i) => { const it = items?.[i]; return !!(it && (it.disabled || it.dataset?.disabled === 'true' || it.getAttribute?.('aria-disabled') === 'true')); };

  // one axis: last-pressed of (neg, pos) codes; returns {step: -1|0|1, repeat: bool}
  function stepAxis(ax, neg, pos, dt) {
    const sn = latest(neg), sp = latest(pos);
    const dir = sn && sp ? (sp > sn ? 1 : -1) : sp ? 1 : sn ? -1 :
      pad ? Number(pad.down.has(pos)) - Number(pad.down.has(neg)) : 0;
    const a = axis[ax];
    if (!dir) { a.dir = 0; a.t = 0; a.fired = 0; return { step: 0, repeat: false }; }
    if (dir !== a.dir) { a.dir = dir; a.t = 0; a.fired = 1; return { step: dir, repeat: false }; }
    a.t += dt;
    // repeat schedule: delay, delay + repeat, ... ; with accel the interval drops after MENU_NAV_ACCEL_AFTER
    const rep = (o.accel && a.t > MENU_NAV_ACCEL_AFTER) ? MENU_NAV_ACCEL : repeat;
    if (a.t < delay) return { step: 0, repeat: false };
    const due = 1 + Math.floor((a.t - delay) / rep) + 1; // fires so far should be: 1 (tap) + repeats due
    if (o.accel && a.t > MENU_NAV_ACCEL_AFTER) {
      // continue from the last fire time rather than recomputing (interval changed)
      a.acc = (a.acc || 0) + dt; if (a.acc >= rep) { a.acc -= rep; a.fired++; return { step: dir, repeat: true }; }
      return { step: 0, repeat: false };
    }
    if (due > a.fired) { a.fired = due; a.acc = 0; return { step: dir, repeat: true }; }
    return { step: 0, repeat: false };
  }
  function edge(a) {
    const on = pad?.down.has(a) || codes(a).some((c) => keys.isDown(c) && !blocked.has(c));
    if (!on) { edgeHeld.delete(a); return false; }
    if (edgeHeld.has(a)) return false;
    edgeHeld.add(a); return true;
  }
  function moveIndex(d, isRepeat, alongRow) {
    if (!count) return false;
    const step = alongRow ? d : d * columns;
    let i = index;
    for (let tries = 0; tries < count; tries++) {
      let ni = i + step;
      if (alongRow && columns > 1) { const row = Math.floor(index / columns); if (Math.floor(ni / columns) !== row || ni < 0 || ni >= count) { if (isRepeat || !wrap) return false; ni = d > 0 ? row * columns : Math.min(count - 1, row * columns + columns - 1); } }
      else if (ni < 0 || ni >= count) {
        if (isRepeat || !wrap) return false;
        ni = ni < 0 ? (columns > 1 ? Math.min(count - 1, Math.floor((count - 1) / columns) * columns + (index % columns)) : count - 1) : (columns > 1 ? index % columns : 0);
        if (ni >= count) ni = count - 1;
      }
      i = ni;
      if (!disabled(i) || o.focusDisabled !== false) break; // disabled items stay focusable by default (the hint can say why)
    }
    if (i === index) return false;
    const prev = index; index = i; afterFocus(prev);
    return true;
  }
  function afterFocus(prev) {
    try { o.onMove?.(index, prev); } catch (e) { console.error(e); }
    if (dom) paintDom(true);
  }

  const out = { dx: 0, dy: 0, rx: false, ry: false, confirm: false, back: false, tabPrev: false, tabNext: false, alt1: false, alt2: false, pagePrev: false, pageNext: false, pick: -1, shift: false, moved: false, repeat: false, index: 0 };
  function update(dt = 0) {
    if (pad) {
      pad.poll();
      if (keys.down.size || keys.taps?.size) usingPad = false;
      else if (pad.down.size) usingPad = true;
    }
    if (!(dt >= 0)) dt = 0; dt = Math.min(dt, 0.25);
    for (const c of [...blocked]) if (!keys.down.has(c)) blocked.delete(c);
    if (guardT > 0) guardT -= dt;
    const y = stepAxis('y', 'menuUp', 'menuDown', dt), x = stepAxis('x', 'menuLeft', 'menuRight', dt);
    out.dy = y.step; out.dx = x.step; out.rx = !!x.repeat; out.ry = !!y.repeat; out.repeat = !!(y.repeat || x.repeat); out.shift = !!keys.shift; out.moved = false;
    for (const a of EDGE) out[a] = edge(a);
    out.pick = -1; for (let i = 0; i < PICK.length; i++) if (edge(PICK[i])) out.pick = i;
    if (guardT > 0) { out.confirm = false; out.back = false; }
    // built-in list / grid handling
    if (count) {
      if (out.dy) out.moved = moveIndex(out.dy, y.repeat, false) || out.moved;
      if (out.dx && columns > 1) out.moved = moveIndex(out.dx, x.repeat, true) || out.moved;
      if (out.dy || (out.dx && columns > 1)) sound(out.moved ? 'move' : 'error');
    }
    out.index = index;
    if (out.confirm) { if (count && disabled(index)) sound('error'); else { sound('confirm'); try { o.onConfirm?.(index); } catch (e) { console.error(e); } if (dom) clickFocused(); } }
    if (out.back) { sound('back'); try { o.onBack?.(); } catch (e) { console.error(e); } }
    if (out.tabPrev || out.tabNext) { sound('tab'); try { o.onTab?.(out.tabNext ? 1 : -1); } catch (e) { console.error(e); } }
    if (out.alt1 || out.alt2) { try { o.onAlt?.(out.alt1 ? 1 : 2); } catch (e) { console.error(e); } }
    if (out.pagePrev || out.pageNext) {
      try { o.onPage?.(out.pageNext ? 1 : -1); } catch (e) { console.error(e); }
      if (count && !o.onPage) { const prev = index; index = Math.max(0, Math.min(count - 1, index + (out.pageNext ? 1 : -1) * Math.max(columns, (o.pageSize || 6) * columns))); if (index !== prev) { afterFocus(prev); sound('move'); } }
    }
    if (out.pick >= 0) {
      if (o.onPick) { try { o.onPick(out.pick); } catch (e) { console.error(e); } }
      else if (count && out.pick < count && o.quickPick) { const prev = index; index = out.pick; if (prev !== index) afterFocus(prev); sound('confirm'); try { o.onConfirm?.(index); } catch (e) { console.error(e); } if (dom) clickFocused(); }
    }
    keys.endFrame?.();
    return out;
  }
  function reset() {
    pad?.poll(true);
    blocked.clear(); edgeHeld.clear(); keys.taps?.clear();
    for (const c of keys.down) blocked.add(c);
    axis.x.dir = axis.y.dir = 0; axis.x.t = axis.y.t = 0; axis.x.fired = axis.y.fired = 0;
    guardT = MENU_OPEN_GUARD;
  }
  const tick = () => {
    if (!open) { raf = 0; return; }
    const t = now(); const dt = lastT ? (t - lastT) / 1000 : 0; lastT = t;
    update(dt);
    raf = requestAnimationFrame(tick);
  };

  // ---------------------------------------------------------------- DOM mode
  let dom = null, domSel = '[data-nav]', mouseXY = null, hoverOff = null;
  function domItems() { return dom ? [...dom.querySelectorAll(domSel)].filter((el) => el.offsetParent !== null || el.getClientRects?.().length) : []; }
  function paintDom(scroll) {
    if (!dom) return;
    const list = domItems(); setCount(list);
    list.forEach((el, i) => { const f = i === index; el.classList.toggle('nav-focus', f); if (f) el.setAttribute('aria-current', 'true'); else el.removeAttribute('aria-current'); });
    const el = list[index];
    if (scroll && el) scrollIntoViewMargin(el);
  }
  function clickFocused() { const el = domItems()[index]; if (el && !disabled(index)) { try { el.click(); } catch (e) {} } }
  function attach(root, ao = {}) {
    hoverOff?.(); dom = root; domSel = ao.selector || domSel;
    if (ao.grid) columns = Math.max(1, ao.columns | 0 || columns);
    const mm = (e) => {
      const p = [e.clientX, e.clientY];
      if (mouseXY && Math.hypot(p[0] - mouseXY[0], p[1] - mouseXY[1]) < 4) return;
      mouseXY = p;
      const t = e.target?.closest?.(domSel); if (!t || !dom.contains(t)) return;
      const i = domItems().indexOf(t); if (i >= 0 && i !== index) { const prev = index; index = i; afterFocus(prev); }
    };
    root.addEventListener('mousemove', mm);
    hoverOff = () => root.removeEventListener('mousemove', mm);
    paintDom(false);
    return nav;
  }

  const nav = {
    id, keys, update, reset,
    get usingPad() { return usingPad; },
    get index() { return index; }, set index(i) { nav.focus(i); },
    get count() { return count; }, get isOpen() { return open; },
    setItems(v, cols) { if (cols) columns = Math.max(1, cols | 0); setCount(v); if (dom) paintDom(false); },
    focus(i, { silent = false } = {}) { if (!count) { index = 0; return; } const prev = index; index = Math.max(0, Math.min(count - 1, i | 0)); if (prev !== index && !silent) afterFocus(prev); else if (dom) paintDom(true); },
    refresh() { if (dom) paintDom(false); },
    attach,
    open() {
      if (open) return nav; open = true; reset(); if (o.modal !== false) setMenuOpen(id, true);
      if (o.auto && typeof requestAnimationFrame === 'function' && !raf) { lastT = 0; raf = requestAnimationFrame(tick); }
      if (dom) paintDom(true);
      return nav;
    },
    close({ swallow = true } = {}) {
      if (!open) return; open = false; setMenuOpen(id, false);
      if (raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf); raf = 0;
      if (swallow) swallowKeys([...(keys.held || keys.down)]); // the key that closed the menu does not reach the game (held keys only, never a released tap still latched)
    },
    hints(list) { return hintBar(list); },
    dispose() { nav.close({ swallow: false }); hoverOff?.(); dom = null; if (own) keys.dispose(); },
  };
  return nav;
}

function safeBindings() { try { return getBindings(); } catch (e) { return null; } }
function scrollIntoViewMargin(el) {
  try {
    let sc = el.parentElement; while (sc && sc !== document.body) { const s = getComputedStyle(sc); if (/(auto|scroll)/.test(s.overflowY) && sc.scrollHeight > sc.clientHeight) break; sc = sc.parentElement; }
    if (!sc || sc === document.body) return;
    const r = el.getBoundingClientRect(), p = sc.getBoundingClientRect(), m = r.height;
    let d = 0; if (r.top - m < p.top) d = r.top - m - p.top; else if (r.bottom + m > p.bottom) d = r.bottom + m - p.bottom;
    if (d) sc.scrollTo({ top: sc.scrollTop + d, behavior: 'smooth' });
  } catch (e) {}
}
