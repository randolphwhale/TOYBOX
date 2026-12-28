// Fix round FX-input. THE authoritative physical keyboard state. User report: "continually running to the right without my
// pressing anything". Root cause: every consumer (play/Input, MenuNav key states, the shared menu tracker) kept its own key set fed
// by its own window listeners, so a keyup that one of them missed left that key held forever. Ways a keyup went missing:
//   - a modal panel stopped it: PauseOverlay, kit_combat, workshop, home panels, cards, boxgen, race/match/battle HUDs, quest map...
//     listen on window CAPTURE and call stopImmediatePropagation on keyup too (hold D, pause, let go of D, resume: runs right)
//   - the keyup's target was a text field (Input ignored key events from text fields both ways)
//   - macOS never sends the keyup of a key released while Meta is held (Cmd+D, Cmd+Shift+4 ...)
//   - a modifier keyup lost across alt-tab / OS shortcuts; a mouse button released outside the window or after the lock was lost
//   - focus / tab / native context menu / pointer-lock changes (handled ad hoc in some consumers, not in others)
// Now: ONE tracker, installed on window capture at module load (before any panel can stop an event), sees every keydown / keyup.
// Consumers subscribe instead of listening themselves; a release here reaches all of them.
//
// Release-all (emitted as { type: 'releaseAll', reason }) on: window blur, document hidden, pagehide, pointer-lock loss, a native
// context menu (one nobody prevented), a blocking modal / MenuNav menu opening (uiStack / keyGuard call releaseAll), play starting
// or ending (play/Input). Per-key fixes (emitted as { type: 'up', code, forced: true }):
//   - modifier reconcile: every key / mouse event carries shiftKey / ctrlKey / altKey / metaKey; a modifier we think is down whose
//     flag is false lost its keyup and is released. A mouse event does not count in the first moment after the press (it can have been on its
//     way already), and a modifier that goes on repeating was never let go: it is held again, and mouse events are not believed about it
//   - Meta taint + watchdog: keys pressed while Meta is down (or down when Meta went down) are released when Meta goes up, and,
//     while Meta stays down, after WATCHDOG_MS without a keydown (auto-repeat) refresh: the browser cannot deliver their keyup
// Never tracked as a fresh press: auto-repeats, keys typed into text fields, IME composition (keyCode 229 / isComposing).
// Every physical keyup is forwarded, tracked or not (a release is always the truth).
//
// API
//   subscribe(fn({ type: 'down' | 'up' | 'releaseAll', code?, event?, forced?, reason? })) -> unsubscribe
//   isDown(code) ; downCodes() -> [code] ; seqOf(code) ; releaseAll(reason) ; sweep(nowMs?) (watchdog, also on a timer)
//   installKeyState(win = window, doc = document) (auto at import in a browser; tests may install on a fake target)
//   keyStateDebug() -> { down, trace } (QA: globalThis.__tbKeys)
const now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
export const SETTLE_MS = 150; // how long after a modifier went down a mouse event may still not know of it
export const WATCHDOG_MS = 650; // > the OS auto-repeat delay (~500 ms): a really-held tainted key refreshes before this
// Ordinary keyups can vanish in an embedded page without blur or a modifier.
// Only time out an established OS repeat stream. Never expire a long hold
// merely for its age. Any other key can take over repeat (W + D, W + jump).
const REPEAT_SILENCE_MS = 1500;
// Keep evidence of repeat for the lifetime of each *physical hold*.
// Space may take over repeat while W stays down. If W then resumes even
// once, its original stream is established again. Without that resumption
// no browser API can distinguish "still holding W" from a lost release.
let repeating = null;
const stopRepeat = () => { repeating = null; };
const watching = () => down.get(repeating)?.repeats >= 3;
const isText = (t) => !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || !!t.isContentEditable);
const MOD = { ShiftLeft: 'shiftKey', ShiftRight: 'shiftKey', ControlLeft: 'ctrlKey', ControlRight: 'ctrlKey', AltLeft: 'altKey', AltRight: 'altKey', MetaLeft: 'metaKey', MetaRight: 'metaKey', OSLeft: 'metaKey', OSRight: 'metaKey' };
const isMeta = (c) => MOD[c] === 'metaKey';

const lost = new Set(); // modifiers a mouse event had us release
const down = new Map(); // code -> { seq, t, refresh, taint }
const subs = new Set();
let seq = 0, timer = 0, installed = null;
const trace = [];
const note = (m) => { trace.push(Math.round(now()) + ' ' + m); if (trace.length > 40) trace.shift(); };

function emit(ev) { for (const f of [...subs]) { try { f(ev); } catch (e) { console.error('[keyState]', e); } } }
export function subscribe(fn) { subs.add(fn); return () => subs.delete(fn); }
export const isDown = (code) => down.has(code);
export const downCodes = () => [...down.keys()];
export const seqOf = (code) => down.get(code)?.seq || 0;

function up(code, forced, event = null, why = '') {
  if (repeating === code) stopRepeat();
  const had = down.delete(code);
  if (forced && !had) return;
  if (forced) note('release ' + code + ' (' + why + ')');
  emit({ type: 'up', code, event, forced: !!forced });
  if (isMeta(code) && !metaHeld()) for (const [c, k] of [...down]) if (k.taint) up(c, true, null, 'meta up');
}
const metaHeld = () => { for (const c of down.keys()) if (isMeta(c)) return true; return false; };

// Embedded windows sometimes miss blur or visibilitychange. Only act on
// a confirmed transition. A background tab, headless test or browser shell
// may report false from startup, or may not support hasFocus at all.
let page, sawFocus = false, sawVisible = false, accepting = true;
export function inputFocused() {
  if (!page) return true;
  let focused, hidden;
  try { focused = page.hasFocus?.(); } catch {}
  try { hidden = page.hidden; } catch {}
  if (focused === true) sawFocus = true;
  if (hidden === false) sawVisible = true;
  const next = !(sawFocus && focused === false || sawVisible && hidden === true);
  if (!next && (accepting || down.size)) releaseAll(hidden ? 'hidden at poll' : 'focus lost at poll');
  accepting = next;
  return next;
}

export function releaseAll(reason = '') {
  note('releaseAll ' + reason + (down.size ? ' [' + [...down.keys()].join(' ') + ']' : ''));
  stopRepeat(); down.clear();lost.clear();clearPointerMotion();
  emit({ type: 'releaseAll', reason });
}

// a modifier we hold whose flag the browser says is up lost its keyup
function reconcile(e, self) {
  if (!e || typeof e.shiftKey !== 'boolean') return;
  const mouse = String(e.type || '').startsWith('mouse');
  for (const [c, k] of [...down]) { const f = MOD[c]; if (!f || c === self || e[f] !== false || mouse && (k.sure || now() - k.t < SETTLE_MS)) continue; up(c, true, null, 'modifier flag off'); if (mouse) lost.add(c); }
}
// mouse buttons are not keys, but their state rides along on every mouse event: consumers read it from the event
export function sweep(t = now()) {
  for (const [c, k] of [...down]) if (k.taint && t - k.refresh > WATCHDOG_MS) up(c, true, null, 'watchdog');
  if (watching() && t - down.get(repeating).refresh > REPEAT_SILENCE_MS) up(repeating, true, null, 'repeat stopped');
  armTimer();
}
function armTimer() {
  let any = watching(); for (const k of down.values()) if (k.taint) { any = true; break; }
  if (any && !timer && typeof setTimeout === 'function') timer = setTimeout(() => { timer = 0; sweep(); }, 120);
}

// Some host bridges keep code on keydown but only forward key or keyCode
// on release. Remember the actual layout once, without inferring a US key
// from a character. A location alone is never enough to match a release.
function identity(e) {
  const key = typeof e.key === 'string' && !['Unidentified', 'Dead', 'Process'].includes(e.key) ? e.key : '';
  const legacy = e.keyCode || e.which;
  return {
    key: key.length === 1 ? key.toLowerCase() : key,
    legacy: Number.isInteger(legacy) && legacy > 0 && legacy !== 229 ? legacy : 0,
    location: Number.isInteger(e.location) ? e.location : null,
  };
}
function releasedCode(e) {
  if (e.code && e.code !== 'Unidentified') return e.code;
  const r = identity(e);
  if (!r.key && !r.legacy) return null;
  let match = null;
  for (const [code, { identity: k }] of down) {
    if (r.location != null && k.location != null && r.location !== k.location) continue;
    if (r.key && k.key && r.key !== k.key) continue;
    if (r.legacy && k.legacy && r.legacy !== k.legacy) continue;
    if (!(r.key && r.key === k.key || r.legacy && r.legacy === k.legacy)) continue;
    if (match) return null;
    match = code;
  }
  return match;
}

function onKeyDown(e) {
  if (!inputFocused()) return;
  const code = e.code; reconcile(e, code);
  if (!code || code === 'Unidentified') return;
  if (code !== repeating) stopRepeat();
  const k = down.get(code), t = now();
  if (k && e.repeat && !MOD[code]) { repeating = code; k.repeats++; armTimer(); }
  if (k) { k.refresh = t; if (metaHeld() && !isMeta(code)) k.taint = true; return; } // auto-repeat (or a doubled event): refresh only
  const back = e.repeat && lost.has(code) && e[MOD[code]] === true; lost.delete(code);
  if (back) { down.set(code, { seq: ++seq, t, refresh: t, repeats: 0, taint: false, sure: true, identity: identity(e) }); note('held after all ' + code); emit({ type: 'down', code, event: e, again: true }); return; }
  if (e.repeat || isText(e.target) || e.isComposing || e.keyCode === 229) return;
  const meta = isMeta(code);
  if (meta) for (const v of down.values()) v.taint = true; // held under Meta from now on: their keyups may never come
  down.set(code, { seq: ++seq, t, refresh: t, repeats: 0, taint: !meta && (metaHeld() || !!e.metaKey), identity: identity(e) });
  emit({ type: 'down', code, event: e });
  armTimer();
}
function onKeyUp(e) {
  const code = releasedCode(e); lost.delete(code);
  if (code) up(code, false, e);
  reconcile(e, code);
}
// Some locked cursors jump back to (0,0) after each event. Chromium can
// report the jump as a second move without any buttons or modifiers. Even
// a stationary right click then releases aim and turns the camera. Share
// the classification between window capture and the game canvas listener.
let warpTarget,anchorX,anchorY,previous,seen,motion;
function clearPointerMotion(){
  warpTarget=previous=seen=motion=null;
}
export function pointerMotion(e){
  const {target,movementX:x,movementY:y}=e;
  if(!x&&!y)return null;
  if(!target||target.ownerDocument?.pointerLockElement!==target)return e;
  if(e===seen)return motion;
  seen=e;
  const prior=previous;previous=null;
  // Never infer a warp from a small relative movement or from speed alone.
  const large=Math.abs(x)+Math.abs(y)>80;
  const returning=!e.buttons&&large&&x<=0&&y<=0;
  if(returning&&target===warpTarget&&prior&&x===-prior.movementX&&y===-prior.movementY){
    // An absolute sample immediately followed by its exact inverse carries
    // only the change from the last confirmed anchor.
    motion={pair:prior,movementX:-x-anchorX,movementY:-y-anchorY};
    anchorX=-x;anchorY=-y;return motion;
  }
  if(returning&&(x===-e.clientX&&y===-e.clientY||
     target===warpTarget&&x===-anchorX&&y===-anchorY)){
    warpTarget=target;anchorX=-x;anchorY=-y;return motion=null;
  }
  if(target===warpTarget&&large&&x>=0&&y>=0){
    previous=e;return motion={candidate:e};
  }
  // Ordinary deltas resume immediately, including a real missing mouseup.
  warpTarget=null;return motion=e;
}
function onMouse(e) {
  if(e.type==='mousemove'){
    const change=pointerMotion(e);
    if(!change||change.pair)return;
  }
  reconcile(e, null);
}

export function installKeyState(win = typeof window !== 'undefined' ? window : null, doc = typeof document !== 'undefined' ? document : null) {
  if (!win?.addEventListener || installed === win) return false;
  installed = win;
  page = doc?.__qaStub ? null : doc;
  sawFocus = sawVisible = false;
  accepting = true;
  inputFocused();
  win.addEventListener('keydown', onKeyDown, true);
  win.addEventListener('keyup', onKeyUp, true);
  win.addEventListener('mousedown', onMouse, true);
  win.addEventListener('mousemove', onMouse, true);
  win.addEventListener('blur', () => releaseAll('blur'));
  // Some hosts return focus without having forwarded the matching blur.
  win.addEventListener('focus', () => releaseAll('focus'));
  win.addEventListener('pagehide', () => releaseAll('pagehide'));
  // bubble phase: the game canvas prevents its own context menu (right-click aim); only a real native menu steals the keyups
  win.addEventListener('contextmenu', (e) => { if (!e.defaultPrevented) releaseAll('contextmenu'); });
  if (doc?.addEventListener && !doc.__qaStub) {
    doc.addEventListener('freeze', () => releaseAll('freeze'));
    doc.addEventListener('visibilitychange', () => { if (doc.hidden) releaseAll('hidden'); });
    doc.addEventListener('pointerlockchange', () => { if (!doc.pointerLockElement) releaseAll('unlock'); });
  }
  return true;
}
export function keyStateDebug() { return { down: [...down].map(([c, k]) => c + (k.taint ? '*' : '')), subs: subs.size, trace: trace.slice() }; }
export function _resetKeyState() { stopRepeat(); down.clear(); seq = 0; lost.clear(); }
try { if (typeof globalThis !== 'undefined') globalThis.__tbKeys = { isDown, downCodes, releaseAll, sweep, debug: keyStateDebug }; } catch (e) {}
try { if (typeof window !== 'undefined' && typeof document !== 'undefined' && !document.__qaStub) installKeyState(); } catch (e) {}
