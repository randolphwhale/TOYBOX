// The game's own cursor (w, 2026-12-24). Browsers show a notice every time a page takes the mouse ("... has control of your pointer"), so
// giving the mouse back for every window that opens over play, and taking it again after, showed that notice again and again. The mouse now
// stays with the game: while a window is open and the mouse is captured, this file moves a drawn cursor and hands every press, drag, wheel
// turn and hover to whatever is under it. Where the mouse is not captured (the main menu, or after Esc) the same picture follows it, so
// there is only one cursor everywhere outside the editor.
//
//   setupCursor({ captured(), wanted(), styled() })   uiStack.js wires these: the page has the mouse; a window wants a cursor; not the editor
//   refreshCursor()                                   something opened or closed, or the mouse was captured or lost
//   tickCursor()                                      once per frame (App.frame): follows windows that move under a resting cursor
//   cursorState()                                     for the checks: { on, shown, x, y, kind }
// A panel needs nothing special: it gets ordinary events (e.isTrusted is false), setPointerCapture works, range sliders slide, a list that
// scrolls scrolls, a select steps to its next option, and CSS :hover, :active and cursor: rules apply.
import { Pane, grid, snap } from '../ui/handheld/pane.js';
import { KINDS, kindOf } from '../ui/handheld/cursor.js';
import { pointerMotion } from './keyState.js';

const hooks = { captured: () => false, wanted: () => false, styled: () => false };
const S = { on: false, shown: false, x: -1, y: -1, kind: '', hover: [], down: null, caught: null, swallow: false, slide: null, focusIn: true, quiet: false };
const ID = 1; // the mouse's own pointer id in every browser
const HOT = 'data-tb-hover', PRESS = 'data-tb-active';
let pane = null, ready = false, lastTick = 0, lastSheets = 0;

export function setupCursor(h) {
  Object.assign(hooks, h);
  if (ready || typeof window === 'undefined' || typeof document === 'undefined' || document.__qaStub || !document.elementFromPoint) return;
  ready = true;
  for (const t of ['pointermove', 'pointerdown', 'pointerup', 'pointercancel', 'pointerrawupdate', 'mousemove', 'mousedown', 'mouseup', 'click', 'auxclick', 'dblclick', 'contextmenu']) addEventListener(t, onMouse, true);
  addEventListener('wheel', onWheel, { capture: true, passive: false });
  document.documentElement.addEventListener('mouseleave', () => { if (!S.on) { S.focusIn = false; paint(); } });
  addEventListener('resize', () => { S.x = Math.min(S.x, innerWidth - 1); S.y = Math.min(S.y, innerHeight - 1); paint(); });
  // the browser refuses to route a captured mouse to an element; the drawn cursor does that itself
  const P = Element.prototype, set = P.setPointerCapture, let_ = P.releasePointerCapture, has = P.hasPointerCapture;
  P.setPointerCapture = function (id) { if (S.on) { S.caught = this; return undefined; } return set.call(this, id); };
  P.releasePointerCapture = function (id) { if (S.on || S.caught === this) { if (S.caught === this) uncatch(); return undefined; } return let_.call(this, id); };
  P.hasPointerCapture = function (id) { return S.on || S.caught ? S.caught === this : has.call(this, id); };
}
export const cursorOn = () => S.on;
export const cursorState = () => ({ on: S.on, shown: !!pane?.el.isConnected && pane.el.style.display !== 'none', x: S.x, y: S.y, kind: S.kind });

export function refreshCursor() {
  if (!ready) return;
  const on = hooks.captured() && hooks.wanted();
  if (on !== S.on) {
    if (on) { S.shown = false; S.on = true; if (S.x < 0) { S.x = innerWidth / 2; S.y = innerHeight / 2; } rules(true); } // it appears with the first move of the mouse: whoever plays with keys never sees it
    else { letGo(); hoverOn(null, null); S.on = false; S.focusIn = hooks.captured() ? S.focusIn : false; }
  }
  paint();
}
export function tickCursor() {
  if (!ready) return;
  const t = performance.now(); if (t - lastTick < 120) return; lastTick = t;
  refreshCursor();
  if (S.on && S.shown && !S.down && !S.caught) { hoverOn(under(), null); paint(); }
}

// ------------------------------------------------------------------ the picture
function paint() {
  const styled = hooks.styled(), root = document.documentElement;
  if (styled !== root.hasAttribute('data-tb-cursor')) { root.toggleAttribute('data-tb-cursor', styled); if (styled) rules(true); }
  const show = styled && (S.on ? S.shown : !hooks.captured() && S.focusIn && S.x >= 0 && !S.quiet);
  S.kind = show ? kindOf(cssCursor(under()), !!S.down) : '';
  if (!S.kind) { if (pane) pane.el.style.display = 'none'; return; }
  if (!pane) { pane = new Pane('tb-cursor'); pane.el.setAttribute('aria-hidden', 'true'); }
  if (!pane.el.isConnected) document.body.append(pane.el);
  const K = KINDS[S.kind], G = grid();
  pane.draw(K.w, K.h, S.kind, K.draw);
  pane.el.style.display = '';
  pane.el.style.transform = `translate(${snap(S.x - K.hot[0] * G.u, G.ox)}px,${snap(S.y - K.hot[1] * G.u, G.oy)}px)`;
}
const TEXT = 'textarea,[contenteditable=""],[contenteditable="true"],input:not([type]),input[type="text"],input[type="search"],input[type="number"],input[type="url"],input[type="email"],input[type="password"]';
function cssCursor(el) {
  const t = S.caught || el; if (!t) return 'default';
  for (let e = t; e; e = e.parentElement) if (e.style?.cursor) return e.style.cursor;
  return t.matches(TEXT) ? 'text' : getComputedStyle(t).getPropertyValue('--cur').trim() || 'default';
}
// Every style sheet once: a :hover or :active rule gets a twin for the drawn cursor, and what a rule says about the cursor is kept where the
// drawn cursor can read it (the page's own cursor is switched off).
const read = new WeakSet();
function rules(now) {
  const t = performance.now(); if (!now && t - lastSheets < 500) return; lastSheets = t;
  for (const s of document.styleSheets) { if (read.has(s)) continue; read.add(s); try { walk(s); } catch (e) { /* a sheet of another site can't be read */ } }
}
function walk(o) {
  const list = o.cssRules;
  for (let i = list.length - 1; i >= 0; i--) {
    const r = list[i];
    if (r.style && r.selectorText) {
      const c = r.style.getPropertyValue('cursor'); if (c && !r.selectorText.includes('data-tb-cursor')) r.style.setProperty('--cur', c, r.style.getPropertyPriority('cursor'));
      if (/:(hover|active)\b/.test(r.selectorText) && !/:not\([^)]*:(hover|active)/.test(r.selectorText)) { const sel = r.selectorText; o.insertRule(sel.replace(/:hover\b/g, `[${HOT}]`).replace(/:active\b/g, `[${PRESS}]`) + r.cssText.slice(r.cssText.indexOf('{')), i + 1); }
    } else if (r.cssRules && !/keyframes/i.test(r.cssText.slice(0, 24))) walk(r);
  }
}

// ------------------------------------------------------------------ handing the mouse on
const under = () => (S.x < 0 ? null : document.elementFromPoint(S.x, S.y) || document.body);
const stop = (e) => { e.stopImmediatePropagation(); if (e.cancelable && !e.type.startsWith('pointer')) e.preventDefault(); }; // refusing a pointerdown would also cancel the mousedown and mouseup that follow it
const init = (e, o) => ({ bubbles: true, cancelable: true, composed: true, view: window, clientX: S.x, clientY: S.y, screenX: S.x, screenY: S.y, button: e?.button ?? 0, buttons: e?.buttons ?? 0, ctrlKey: !!e?.ctrlKey, shiftKey: !!e?.shiftKey, altKey: !!e?.altKey, metaKey: !!e?.metaKey, detail: e?.detail || 0, ...o });
function send(el, type, e, o = {}) {
  if (!el) return true;
  const p = init(e, o), E = type.startsWith('pointer') || type === 'click' || type === 'auxclick' || type === 'contextmenu' || type === 'lostpointercapture' ? PointerEvent : MouseEvent;
  if (E === PointerEvent) Object.assign(p, { pointerId: ID, pointerType: 'mouse', isPrimary: true, width: 1, height: 1, pressure: p.buttons ? 0.5 : 0 });
  return el.dispatchEvent(new E(type, p));
}
function uncatch(e) { const c = S.caught; S.caught = null; if (c?.isConnected) send(c, 'lostpointercapture', e, { cancelable: false }); }
function hoverOn(el, e) {
  const was = S.hover, now = []; for (let x = el; x; x = x.parentElement) now.push(x);
  const a = was[0] || null; if (a === el && was.length === now.length) return;
  S.hover = now;
  const quiet = { bubbles: false, cancelable: false }, out = was.filter((x) => !now.includes(x)), into = now.filter((x) => !was.includes(x)).reverse();
  for (const x of out) x.removeAttribute(HOT);
  for (const x of into) x.setAttribute(HOT, '');
  for (const k of ['pointer', 'mouse']) {
    if (a?.isConnected) send(a, k + 'out', e, { relatedTarget: el });
    for (const x of out) if (x.isConnected) send(x, k + 'leave', e, { ...quiet, relatedTarget: el });
    if (el) { send(el, k + 'over', e, { relatedTarget: a }); for (const x of into) send(x, k + 'enter', e, { ...quiet, relatedTarget: a }); }
  }
}
function letGo(e) { // the window closed, or the browser took the mouse away, in the middle of a press
  const d = S.down; S.down = null; S.slide = null; if (!d) { S.caught = null; return; }
  for (const x of d.chain) x.removeAttribute(PRESS);
  S.swallow = hooks.captured();
  const t = S.caught || d.el; if (t?.isConnected) send(t, 'pointercancel', e, { cancelable: false }); uncatch(e);
}
const FOCUS = 'a[href],button,input,select,textarea,[tabindex],[contenteditable=""],[contenteditable="true"]';
function press(e, el) {
  const chain = []; for (let x = el; x; x = x.parentElement) { chain.push(x); x.setAttribute(PRESS, ''); }
  S.down = { el, chain, button: e.button, compat: true };
  S.down.compat = send(el, 'pointerdown', e);
}
function mousedown(e, el) {
  if (S.down && !S.down.compat) return;
  const go = send(el, 'mousedown', e); if (!go || !S.on) return;
  const f = el.closest(FOCUS); if (f && !f.disabled) f.focus({ preventScroll: true }); else if (document.activeElement !== document.body) document.activeElement?.blur?.();
  if (e.button === 0 && el.matches('input[type="range"]') && !el.disabled) { S.slide = { el, from: el.value }; slide(); }
}
function slide() {
  const { el } = S.slide, r = el.getBoundingClientRect(), min = el.min === '' ? 0 : +el.min, max = el.max === '' ? 100 : +el.max, knob = Math.min(16, r.width / 4);
  const v = min + Math.max(0, Math.min(1, (S.x - r.left - knob / 2) / (r.width - knob))) * (max - min), was = el.value;
  el.value = v; if (el.value !== was) el.dispatchEvent(new Event('input', { bubbles: true }));
}
function choose(el) { // the browser's own list can't open under a drawn cursor: a click takes the next one
  const o = [...el.options]; for (let i = 1; i <= o.length; i++) { const k = (el.selectedIndex + i) % o.length; if (!o[k].disabled) { el.selectedIndex = k; break; } }
  for (const t of ['input', 'change']) el.dispatchEvent(new Event(t, { bubbles: true }));
}
function click(e, d, el) {
  let t = el; while (t && !t.contains(d.el)) t = t.parentElement; // both ends of the press, as a browser does it
  if (!t || t.closest?.(':disabled')) return;
  if (e.button !== 0) { send(t, 'auxclick', e); return; }
  if (t.matches('input[type="file"],input[type="color"]')) document.exitPointerLock?.(); // these open a window of the browser's own
  const go = send(t, 'click', e, { detail: e.detail || 1 });
  if (go && t.matches('select')) choose(t);
  if (e.detail === 2 && S.on) send(t, 'dblclick', e);
}
function onMouse(e) {
  if (!e.isTrusted) return;
  const move = e.type === 'mousemove';
  if (!S.on) refreshCursor(); // the last window may have opened or closed since
  if (!S.on) {
    if (S.swallow) { if (!e.buttons && (e.type === 'click' || e.type === 'auxclick' || move || e.type === 'pointerdown')) { S.swallow = false; if (move || e.type === 'pointerdown') return; } stop(e); return; } // the rest of a press that closed the window is not a blow in the game
    if (!hooks.captured() && (e.type === 'pointermove' || e.type === 'pointerdown' || e.type === 'pointerup')) {
      S.x = e.clientX; S.y = e.clientY; S.focusIn = true; S.quiet = e.pointerType === 'touch';
      if (e.type !== 'pointermove') S.down = e.type === 'pointerdown' ? { el: null, chain: [] } : null;
      rules(); paint();
    }
    return;
  }
  stop(e);
  if (e.type === 'mousemove') {
    const m = pointerMotion(e); if (!m || m.candidate) return;
    S.x = Math.max(0, Math.min(innerWidth - 1, S.x + m.movementX)); S.y = Math.max(0, Math.min(innerHeight - 1, S.y + m.movementY)); S.shown = true;
    rules(); const o = { movementX: m.movementX, movementY: m.movementY };
    if (!S.caught) hoverOn(under(), e);
    const t = S.caught || under(); send(t, 'pointermove', e, { ...o, button: -1 }); if (S.on && (!S.down || S.down.compat)) send(t, 'mousemove', e, o);
    if (S.slide) slide();
    paint(); return;
  }
  const el = S.caught || under();
  switch (e.type) {
    case 'pointerdown': S.shown = true; hoverOn(under(), e); press(e, el); break;
    case 'mousedown': if (!S.down) press(e, el); mousedown(e, el); break;
    case 'pointerup': send(el, 'pointerup', e); break;
    case 'mouseup': {
      const d = S.down, compat = !d || d.compat; if (compat) send(el, 'mouseup', e);
      if (!d || e.buttons) break;
      S.down = null; for (const x of d.chain) x.removeAttribute(PRESS);
      const s = S.slide; S.slide = null; if (s && s.el.value !== s.from) s.el.dispatchEvent(new Event('change', { bubbles: true }));
      uncatch(e); S.swallow = true; // the browser's own click for this press is still to come
      click(e, d, el); break;
    }
    case 'contextmenu': send(el, 'contextmenu', e); break;
    case 'click': case 'auxclick': S.swallow = false; break;
    default: break; // dblclick and pointercancel: done above
  }
  if (S.on) hoverOn(S.caught ? S.hover[0] : under(), e);
  refreshCursor();
}
function onWheel(e) {
  if (!e.isTrusted) return;
  if (!S.on) return;
  stop(e);
  const el = under(); if (!el) return;
  if (!el.dispatchEvent(new WheelEvent('wheel', init(e, { deltaX: e.deltaX, deltaY: e.deltaY, deltaMode: e.deltaMode })))) return;
  const k = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? innerHeight * 0.8 : 1, dx = e.deltaX * k, dy = e.deltaY * k;
  for (let x = el; x; x = x.parentElement) {
    const s = getComputedStyle(x), y = /auto|scroll/.test(s.overflowY) && x.scrollHeight > x.clientHeight, across = /auto|scroll/.test(s.overflowX) && x.scrollWidth > x.clientWidth;
    const a = x.scrollTop, b = x.scrollLeft; if (y) x.scrollTop += dy; if (across) x.scrollLeft += dx; if (x.scrollTop !== a || x.scrollLeft !== b) return;
  }
}
if (typeof document !== 'undefined' && !document.__qaStub && document.head && typeof document.head.append === 'function' && document.elementFromPoint) {
  const s = document.createElement('style'); s.id = 'tb-cursor-css';
  s.textContent = 'html[data-tb-cursor][data-tb-cursor],html[data-tb-cursor][data-tb-cursor] *{cursor:none!important}.tb-cursor{position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none!important;will-change:transform}';
  document.head.append(s);
}
