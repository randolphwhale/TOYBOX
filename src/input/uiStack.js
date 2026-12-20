// Fix round F2 (Modal UI). ONE modal / UI-focus manager for every in-play panel, overlay, dialogue, shop, popup, pause menu and
// game-layer screen. Before this, each panel freed the mouse (or not) on its own, the App guessed from markPanel / anyPanelOpen
// whether a lost pointer lock meant "pause", and Esc was read by several listeners at once (close the panel AND pause).
//
// Rules (enforced here, not per panel):
//   1. A modal with `pointer: true` (the default) releases pointer lock while it is open, shows the cursor, makes its root element
//      clickable (pointer-events:auto even under #ui, which is pointer-events:none) and nothing can grab the pointer under it
//      (requestLock() and the play canvas' requestPointerLock are gated by wantsPointer()).
//   2. `block: true` (default): the play input reports neutral values (play/Input.js polls blocksInput()); `pause: true`: the world
//      is not simulated underneath (App.frame polls pausesSim()).
//   3. Esc ALWAYS goes to the TOPMOST modal (its back(), default: close) and to nobody else (captured on window before any other
//      listener). Esc opens Pause only when nothing is open (hooks.pause).
//   4. A pointer-lock loss nobody asked for (the browser's Esc while locked, focus loss) is "back" for a pointer:false modal that
//      kept the lock, else Pause. Programmatic exits (document.exitPointerLock is wrapped) are never mistaken for it.
//   5. When the last modal closes and the game had the pointer before, the lock comes back at once. Browsers refuse that from an
//      Esc keypress (not a user activation) and for ~1 s after the user left a lock: then a small "Click to resume" chip shows
//      (the world waits under it; a click or any key resumes; Esc there opens the full Pause menu). Closing a panel with
//      any other key (E / Enter / Backspace) or the mouse re-grabs directly, so keyboard players never see it.
//
// API
//   openModal(id, { pointer = true, block = true, pause = false, back(reason)?, close()?, el?, kind?, scope? }) -> handle
//       handle: { id, close(), open, isTop, set(patch) }   re-opening an open id replaces it (moves it to the top)
//   closeModal(handle | id) -> bool ; closeAll(scope?) (App: 'play' when a world is torn down; calls each entry's close())
//   back(reason = 'esc') -> bool     what Esc does: the top modal's back()
//   top() -> entry | null ; isTop(id) ; has(id) ; anyOpen() ; wantsPointer() ; blocksInput() ; pausesSim() ; list() -> ids
//   configureUi({ canvas(), inPlay(), canPause(), wantLock(), pause(reason) })   App wires these once
//   requestLock() -> Promise<bool>   grab the pointer for the game (gated; resolves false when refused)
//   onChange(fn) -> unsubscribe ; uiState() -> snapshot for QA (globalThis.__tbUi)
//   document.body[data-ui-modal] lists open ids, [data-ui-pointer] is set while a pointer modal is open (cursor CSS).
// FX-input: a blocking modal opening releases every held key (input/keyState.js), so a key held into a panel and let go inside it
// (where the panel may eat its keyup) can never keep the hero walking after the panel closes. Keys pressed while it is open count.
import { releaseAll as releaseKeys } from './keyState.js';
const hasDoc = () => typeof document !== 'undefined' && !!document.addEventListener && !document.__qaStub;
const now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
const stack = [];
const subs = new Set();
const hooks = { canvas: () => null, inPlay: () => false, canPause: () => true, wantLock: () => true, pause: null };
let seq = 0;
let restoreLock = false;      // the game had the pointer when the first modal opened: give it back when the last one closes
let expectUnlock = 0;         // a programmatic exit is in flight (time stamp): its pointerlockchange is not "the user left"
let userUnlockT = -1e9;       // last unexpected unlock (browser Esc / focus loss)
let lockedAtExitT = -1e9;     // last programmatic exit while locked (App.pauseGame, GameRunner...)
let escLockedT = -1e9;        // an Esc keydown handled by a modal while locked: the browser's lock loss that follows is that same Esc
let evalQueued = false;
let locking = null;           // same-canvas requests share a native operation
let restoreEpoch = 0;         // old rejections/retries never own a newer menu
let hint = null;              // the "Click to resume" chip (a modal itself)
let lastError = '';
const trace = []; // last events, for QA (uiState().trace)
const note = (m) => { trace.push(Math.round(now()) + ' ' + m); if (trace.length > 40) trace.shift(); };

export function configureUi(h = {}) { for (const k of Object.keys(h)) if (typeof h[k] === 'function') hooks[k] = h[k]; install(); }
const call = (k, ...a) => { try { return hooks[k]?.(...a); } catch (e) { console.error('[uiStack ' + k + ']', e); return undefined; } };
export const locked = () => { try { return hasDoc() && !!document.pointerLockElement; } catch (e) { return false; } };

// ------------------------------------------------------------------ stack
export function openModal(id, o = {}) {
  install();
  id = String(id || 'modal' + (seq + 1));
  // Resume is a fallback for play. A real menu owns the pointer and must
  // also be clickable if the browser previously refused a relock.
  restoreEpoch++;
  if (o.pointer !== false && hint) removeHint();
  const old = stack.find((e) => e.id === id); if (old) drop(old, false);
  if (o.block !== false && !(old && old.block)) releaseKeys('modal ' + id);
  const e = {
    id, kind: o.kind || id, n: ++seq, t: now(),
    pointer: o.pointer !== false, block: o.block !== false, pause: !!o.pause,
    back: typeof o.back === 'function' ? o.back : null, close: typeof o.close === 'function' ? o.close : null,
    el: o.el || null, scope: o.scope || (call('inPlay') ? 'play' : 'app'),
  };
  const t = now();
  if (locked() || t - lockedAtExitT < 800 || t - userUnlockT < 800) restoreLock = true;
  stack.push(e); note('open ' + id + (restoreLock ? ' (restore)' : ''));
  applyEl(e, true);
  if (e.pointer && locked()) releaseLock();
  const h = {
    id, entry: e,
    close: () => closeModal(h),
    get open() { return stack.includes(e); },
    get isTop() { return stack[stack.length - 1] === e; },
    set(p = {}) { if ('pointer' in p) { e.pointer = !!p.pointer; if (e.pointer && hint && hint.entry !== e) removeHint(); } if ('block' in p) { if (p.block && !e.block) releaseKeys('modal ' + id); e.block = !!p.block; } if ('pause' in p) e.pause = !!p.pause; if (p.back) e.back = p.back; if (e.pointer && locked()) releaseLock(); changed(); return h; },
  };
  e.handle = h;
  changed();
  return h;
}
function find(x) { if (!x) return null; if (typeof x === 'string') { for (let i = stack.length - 1; i >= 0; i--) if (stack[i].id === x) return stack[i]; return null; } return x.entry && stack.includes(x.entry) ? x.entry : stack.includes(x) ? x : null; }
export function closeModal(x) { const e = find(x); if (!e) return false; drop(e, true); return true; }
function drop(e, evaluate) {
  const i = stack.indexOf(e); if (i < 0) return;
  stack.splice(i, 1); applyEl(e, false); changed(); note('close ' + e.id);
  if (evaluate) queueEval();
}
export function closeAll(scope) {
  for (const e of [...stack].reverse()) {
    if (scope && e.scope !== scope && e !== hint?.entry) continue;
    drop(e, false);
    try { e.close?.(); } catch (err) { console.error('[uiStack close]', err); }
  }
  if (hint && !stack.includes(hint.entry)) removeHint();
  queueEval();
}
export const top = () => stack[stack.length - 1] || null;
export const isTop = (id) => top()?.id === id;
export const has = (id) => stack.some((e) => e.id === id);
export const anyOpen = () => stack.length > 0;
export const wantsPointer = () => stack.some((e) => e.pointer);
export const blocksInput = () => stack.some((e) => e.block);
export const pausesSim = () => stack.some((e) => e.pause);
export const list = () => stack.map((e) => e.id);
export function onChange(fn) { subs.add(fn); return () => subs.delete(fn); }
export function back(reason = 'esc') {
  const e = top(); if (!e) return false;
  note('back ' + e.id + ' (' + reason + ')');
  if (e.back) { try { e.back(reason); } catch (err) { console.error('[uiStack back ' + e.id + ']', err); closeModal(e); } }
  else { drop(e, true); try { e.close?.(); } catch (err) { console.error(err); } }
  return true;
}
function applyEl(e, on) {
  const el = e.el; if (!el?.style || !e.pointer) return;
  if (on) { e._pe = el.style.pointerEvents; el.style.pointerEvents = 'auto'; } else el.style.pointerEvents = e._pe || '';
}
function changed() {
  if (hasDoc() && document.body?.dataset) {
    const b = document.body.dataset;
    if (stack.length) b.uiModal = stack.map((e) => e.id).join(' '); else delete b.uiModal;
    if (wantsPointer()) b.uiPointer = '1'; else delete b.uiPointer;
  }
  for (const f of [...subs]) { try { f(stack); } catch (e) { console.error(e); } }
}

// ------------------------------------------------------------------ pointer lock
function releaseLock() { if (!locked()) return; try { document.exitPointerLock(); } catch (e) {} }
export function requestLock() {
  const c = call('canvas');
  if (!hasDoc() || !c?.requestPointerLock) return Promise.resolve(false);
  if (locked()) return Promise.resolve(true);
  if (wantsPointer()) return Promise.resolve(false);
  // Both a click on Play again and the closing modal may request a lock
  // in the same event. Chromium can report a spurious unlock for the second.
  if (locking?.canvas === c) return locking.promise;
  const entry = locking = { canvas: c };
  entry.promise = new Promise((res) => {
    let done = false, timer = 0;
    const fin = (ok) => { if (done) return; done = true; clearTimeout(timer); document.removeEventListener('pointerlockchange', onCh); document.removeEventListener('pointerlockerror', onErr); res(ok); };
    const onCh = () => { if (locked()) fin(true); };
    const onErr = () => { lastError = 'pointerlockerror'; fin(false); };
    document.addEventListener('pointerlockchange', onCh); document.addEventListener('pointerlockerror', onErr);
    try { const r = c.requestPointerLock(); if (r && typeof r.then === 'function') r.then(() => { if (locked()) fin(true); }, (err) => { lastError = String(err?.name || err); fin(false); }); }
    catch (err) { lastError = String(err?.name || err); fin(false); }
    if (!done) timer = setTimeout(() => fin(locked()), 450);
  });
  entry.promise.then(() => { if (locking === entry) locking = null; });
  return entry.promise;
}
function queueEval() {
  if (evalQueued) return; evalQueued = true;
  Promise.resolve().then(() => { evalQueued = false; settle(); });
}
// the stack just emptied: give the pointer back to the game if it had it
function settle() {
  if (stack.length) return;
  if (!restoreLock) return;
  if (!call('inPlay') || call('wantLock') === false) { restoreLock = false; return; }
  if (locked()) { restoreLock = false; return; }
  const epoch = ++restoreEpoch;
  const current = () => epoch === restoreEpoch && !stack.length && call('inPlay') && call('wantLock') !== false;
  note('settle: relock');
  requestLock().then((ok) => {
    note('relock ' + (ok ? 'ok' : 'refused ' + lastError));
    if (!current()) return;
    if (ok || locked()) { restoreLock = false; return; }
    // refused only because the user left a lock < ~1 s ago (Esc, then a quick click on Resume): the click's activation is still
    // valid when that cooldown ends, so try once more then instead of asking for another click
    const wait = cooldownLeft();
    if (wait > 0) {
      setTimeout(() => {
        if (!current() || locked()) return;
        requestLock().then((ok2) => {
          if (!current()) return;
          note('relock retry ' + (ok2 ? 'ok' : 'refused'));
          if (ok2 || locked()) restoreLock = false;
          else showHint();
        });
      }, wait);
      return;
    }
    showHint();
  });
}
const COOLDOWN = 1100; // ms browsers refuse a new lock after the user left one
const cooldownLeft = () => { const w = COOLDOWN - (now() - userUnlockT); return w > 0 && w <= COOLDOWN ? w + 30 : 0; };

// ------------------------------------------------------------------ "Click to resume" chip
const HINT_CSS = `
.tb-resume{position:fixed;inset:0;z-index:95;pointer-events:auto;cursor:pointer;background:radial-gradient(ellipse at 50% 60%,transparent 40%,rgba(10,8,30,.28) 100%);animation:tbResIn .18s ease-out both}
.tb-resume .chip{position:absolute;left:50%;top:58%;transform:translate(-50%,-50%);display:flex;align-items:center;gap:10px;padding:11px 20px 11px 14px;border-radius:999px;background:rgba(24,20,48,.86);color:#fff;font:800 16px var(--font,system-ui,sans-serif);box-shadow:0 6px 0 rgba(0,0,0,.25),0 10px 30px rgba(0,0,0,.3);white-space:nowrap;backdrop-filter:blur(4px)}
.tb-resume .chip i{display:inline-grid;place-items:center;width:30px;height:30px;border-radius:50%;background:#5ce28a;color:#173;font-style:normal;font-size:15px;animation:tbResPulse 1.3s ease-in-out infinite}
.tb-resume .chip small{font-weight:700;font-size:12.5px;opacity:.72}
.tb-resume .chip kbd{display:inline-grid;place-items:center;min-width:22px;height:20px;padding:0 5px;margin:0 1px;border-radius:6px;background:rgba(255,255,255,.18);font:900 11px var(--font,system-ui);color:#fff}
.tb-resume.shake .chip{animation:tbResShake .32s ease}
@keyframes tbResIn{from{opacity:0}to{opacity:1}}
@keyframes tbResPulse{0%,100%{transform:scale(1)}50%{transform:scale(1.12)}}
@keyframes tbResShake{0%,100%{transform:translate(-50%,-50%)}25%{transform:translate(calc(-50% - 7px),-50%)}75%{transform:translate(calc(-50% + 7px),-50%)}}
body[data-ui-pointer] canvas{cursor:default !important}
`;
let cssDone = false;
function ensureCss() { if (cssDone || !hasDoc()) return; cssDone = true; const s = document.createElement('style'); s.id = 'tb-uistack-css'; s.textContent = HINT_CSS; document.head.append(s); }
function showHint() {
  if (!hasDoc() || hint) return;
  ensureCss();
  const el = document.createElement('div'); el.className = 'tb-resume'; el.setAttribute('role', 'button'); el.setAttribute('aria-label', 'Click to resume');
  el.innerHTML = '<div class="chip"><i>▶</i><span>Click to resume</span><small>or any key · <kbd>Esc</kbd> menu</small></div>';
  const host = document.getElementById('ui') || document.body; host.append(el);
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); resumeFromHint(); });
  el.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
  // pointer:false: the chip itself must be able to grab the pointer (wantsPointer() gates requestLock)
  const h = openModal('resume', { pointer: false, block: true, pause: true, el, back: () => { removeHint(); call('pause', 'hint'); }, close: () => removeHint() });
  el.style.pointerEvents = 'auto';
  hint = { el, entry: h.entry, handle: h };
}
function removeHint() {
  const H = hint; if (!H) return; hint = null;
  try { H.el.remove(); } catch (e) {}
  if (stack.includes(H.entry)) drop(H.entry, true);
}
function resumeFromHint() {
  if (!hint) return;
  const owner = hint;
  requestLock().then((ok) => {
    if (owner !== hint) return;
    if (ok) { removeHint(); return; }
    // refused during the browser's ~1 s cooldown after the user left a lock: this click still counts once it ends
    const wait = cooldownLeft();
    if (wait > 0) { setTimeout(() => { if (owner === hint && call('inPlay') && call('wantLock') !== false) requestLock().then((ok2) => { if (owner !== hint) return; if (ok2) removeHint(); else nudge(); }); }, wait); return; }
    nudge();
  });
}
function nudge() {
  const el = hint?.el; if (!el) return; el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
}
export const hintOpen = () => !!hint;

// ------------------------------------------------------------------ global listeners (installed once, before any panel's)
const CONFIRM = new Set(['Enter', 'NumpadEnter', 'Space', 'KeyE']);
const MODS = /^(Shift|Control|Alt|Meta|OS|CapsLock|Tab|F\d)/;
let installed = false;
function install() {
  if (installed || !hasDoc() || typeof window === 'undefined') return; installed = true;
  // every programmatic exit is intentional: its pointerlockchange never pauses the game
  try {
    const orig = document.exitPointerLock;
    if (typeof orig === 'function' && !orig.__tbWrapped) {
      const w = function exitPointerLock(...a) { if (locked()) { expectUnlock = now(); lockedAtExitT = now(); } return orig.apply(document, a); };
      w.__tbWrapped = true; document.exitPointerLock = w;
    }
  } catch (e) {}
  window.addEventListener('keydown', onKeyDown, true);
  document.addEventListener('pointerlockchange', onLockChange);
}
function onKeyDown(e) {
  const t = top();
  if (e.code === 'Escape') {
    if (t) {
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.repeat) return;
      // the same Esc that made the browser drop the lock (and so opened Pause) must not close it again
      if (now() - userUnlockT < 150 && t.t >= userUnlockT) return;
      if (locked()) escLockedT = now(); // browsers that deliver this Esc also drop the lock right after: not a second "back" / a pause
      back('esc');
      return;
    }
    if (e.repeat || !call('inPlay') || call('canPause') === false) return;
    if (locked()) return; // the browser drops the lock; onLockChange opens Pause
    e.preventDefault(); e.stopImmediatePropagation();
    note('esc: pause');
    call('pause', 'esc');
    return;
  }
  // the chip: any key resumes (a keydown is a user activation, so the pointer can come back). Enter / Space / E are eaten (no jump /
  // interact on resume); other keys go on to the play input too, so a held W walks as soon as the chip is gone
  if (hint && t === hint.entry && !e.repeat && !MODS.test(e.code)) { if (CONFIRM.has(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); } resumeFromHint(); }
}
function onLockChange() {
  note('lock ' + (locked() ? 'on' : 'off') + (expectUnlock ? ' (expected)' : ''));
  if (locked()) {
    escLockedT = -1e9;
    if (wantsPointer()) { releaseLock(); return; } // never locked under a pointer modal
    if (hint) removeHint();
    restoreLock = false;
    return;
  }
  const t = now();
  if (expectUnlock && t - expectUnlock < 2000) { expectUnlock = 0; return; }
  expectUnlock = 0; userUnlockT = t;
  if (t - escLockedT < 2000) { escLockedT = -1e9; return; } // the Esc a modal already handled (consumed once; the event can lag a busy frame)
  const e = top();
  if (e) { if (!e.pointer) back('unlock'); return; }
  if (call('inPlay') && call('canPause') !== false) call('pause', 'unlock');
}

export function uiState() {
  return { stack: stack.map((e) => ({ id: e.id, pointer: e.pointer, block: e.block, pause: e.pause, scope: e.scope })), locked: locked(), restoreLock, hint: !!hint, wantsPointer: wantsPointer(), blocksInput: blocksInput(), pausesSim: pausesSim(), lastError, trace: trace.slice() };
}
export function _resetUi() { restoreEpoch++; locking=null; stack.length = 0; restoreLock = false; expectUnlock = 0; userUnlockT = lockedAtExitT = -1e9; if (hint) { try { hint.el.remove(); } catch (e) {} hint = null; } changed(); }
export const uiStack = { openModal, closeModal, closeAll, back, top, isTop, has, anyOpen, wantsPointer, blocksInput, pausesSim, list, onChange, requestLock, configureUi, uiState, hintOpen, locked };
try { if (typeof globalThis !== 'undefined') globalThis.__tbUi = uiStack; } catch (e) {}
install();
