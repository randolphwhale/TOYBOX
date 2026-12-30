// Unified keyboard / mouse / gamepad input for play mode. v3 Wave 1 Controls stream (V1-02); design docs/design/controls.md.
// new Input(domElement, { bindings? }); poll(dt) once per render frame; clearEdges() after the first physics substep.
//
// Every key goes through the action map (src/input/Bindings.js, getBindings()): two schemes live at the same time,
//   Keys + Mouse: WASD (tap twice: run) / Space / Shift (crouch) / E / Q / F ..., mouse looks, LMB spin, RMB attack, MMB aim, wheel zoom
//   Two Hands on Keys: the same left hand, right hand on arrows (or IJKL): orbit, / attack, . aim, , spin, Enter interact, R-Shift recentre
// The player's context (foot / vehicle / swim / climb) picks the map; global actions (pause, hold-to-retry) always apply.
// Interact ('action'), dive, spin and attack are SEPARATE (a controller's B is Interact and dive in one: input/diveButton.js). While a spell card is armed (its number key pressed), or aim is up for a spell, attack is delivered as cast.
//
// Fields (kept from v2):
//   move:{x,z}            x right, z forward, |move|<=1, raw (NOT camera relative); opposite keys: the LAST pressed wins
//   moveTap:{x,z}         move EDGE for one frame (a tap shorter than a frame still registers)
//   jump run crouch action dive spin attack aim cast swap drop whistle: {pressed, held, released}   respawn: {pressed, held, progress 0..1}
//   spellSel (-1 | 0..5, edge), spellCycle (0 | +-1, edge), look:{dx,dy} (legacy camera pixels, see foldKeys), zoom (legacy:
//   wheel delta + held zoom keys, positive = out), usingGamepad, lookActive, enabled
// New fields (v3):
//   lookMouse:{dx,dy}     mouse pixels this frame (sensitivity + invert applied)
//   lookKeys:{x,y,heldX,heldY,yawRate,pitchRate}   orbit keys: direction -1..1, seconds held, ramped rates in rad/s
//                         (0.9 -> 2.6 rad/s over 0.35 s, ease-in; pitch 60 %; x keyLook sensitivity; invert applied; 0.06 s release)
//   lookPad:{x,y}         right stick, -1..1
//   recentre tiptoe trick lookBack zoomIn zoomOut: buttons ; zoomStep: -1 (in) | 0 | +1 (out), edge
//   run: held (or toggled, opts.runToggle), or latched by a double tap of a direction, standing or walking (opts.doubleTapRun) until the
//     hero stands still again
//   oldScheme: true while a recording made before running and the spin button is fed: attack is then the empty-handed spin again and a
//     number key selects and casts at once. Test stubs without a `spin` button count as the old scheme too.
//   family 'km' | 'th' | 'pad' (drives glyphs) ; context 'foot' | 'vehicle' | 'swim' | 'climb' ; bindings
//   foldKeys (default true): orbit keys / stick / recentre tween are ALSO folded into look (pixels) and zoom keys into zoom, so a
//     camera that only reads look / zoom works. A camera that reads lookKeys / lookPad / zoomStep / recentre sets foldKeys = false.
//   instantRetry: true -> respawn fires on press (Challenge levels); otherwise hold 0.6 s (opts.holdRetry) with a radial on screen.
//   player: set by World (HOOKS3) so the context follows the hero; falls back to window.app.world.player.
// Helpers: snapshot() / feed(frame) (record / replay), simulateKey(code, down), simulateMouse(button, down), simulateMouseMove(dx, dy),
//   simulateWheel(deltaY), testPointerLock (tests: mouse buttons act as if locked).
// Edges are latched: a press between polls shows up as pressed at the next poll and stays until clearEdges().
// FX-input ("running to the right without pressing anything"): key state comes ONLY from input/keyState.js, the one window-capture
//   tracker that no panel can starve of a keyup; its release-all (blur, hidden, pointer-lock loss, native context menu, a blocking
//   modal or menu opening, play start / end) and its forced per-key releases (lost modifier keyups, Meta-held keys on macOS) clear
//   this facade too, mouse buttons included. Keys pressed while a modal blocks input count as held (a key still down when the panel
//   closes walks) but never make a press edge (no jump from the Space that confirmed a menu). Mouse buttons are reconciled with
//   e.buttons on every mouse event (a release outside the window / after the lock was lost).
// STALE_MS: expire old presses, look and wheel data after a polling gap.
// Still-held actions may survive a stalled render in an unchanged world.
// Pausing, changing input owners, focus loss and respawns clear all holds.
import { pollKart, drivesKart, NOT_IN_A_KART } from './kartInput.js';
import { getBindings, PLAY_CONTEXTS } from '../input/Bindings.js';
import { setGlyphBindings, setFamily, getFamily } from '../input/glyphs.js';
import { createRetryRing } from '../input/retryRing.js';
import { isSwallowed, releaseKey, onSwallow, menuOpen } from '../input/keyGuard.js';
import { isDown, subscribe as subscribeKeys, releaseAll as releaseAllKeys, pointerMotion, inputFocused } from '../input/keyState.js';
import { anyOpen as uiAnyOpen, blocksInput as uiBlocksInput, wantsPointer as uiWantsPointer, back as uiBack } from '../input/uiStack.js';

const PX_PER_RAD = 400; // legacy camera: 0.0025 rad per look pixel
const PAD_LOOK_RATE = 1100; // px/s equivalent at full right-stick deflection
const DEAD = 0.18;
const PAD_TAKEOVER = 0.4; // raw stick travel required only to take movement back from the keyboard
const STALE_MS = 250;
const WAIT_FOR_FRAME = new Set(['action', 'dive', 'jump', 'spin', 'attack', 'aim', 'cast']);
// gap: press to press; hold: the second press must last this long, so quick nudges at a ledge never start a run; still / blocked: when it ends
const MOVE_BACK = { up: 'down', down: 'up', left: 'right', right: 'left' };
const DOUBLE_TAP = { gap: 0.32, hold: 0.07, still: 0.15, blocked: 0.6 }; // seconds

// Scene compilation can occupy the entire interval between a keydown and
// the next poll. Wall time alone can't tell that apart from returning
// from another screen. Keep the original edge only for the same simulation
// step, target and owner, and only while the bound input remains down.
function inputFrame(p) {
  const c = p?.ctx;
  if (!c || c.player !== p || !Number.isFinite(c.tick) || p.dead || !p.pos) return null;
  return { p, tick: c.tick, level: c.level, run: c.combat,
    x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw, state: p.state,
    view: c.kits?.view?.key, ride: p.mounted, host: c.borrow?.host,
    carry: p.loadout?.carry?.item, near: c._npcHub?.near, held: p.held };
}
function sameFrame(f, p) {
  if (!f || !p || p.dead || f.p !== p) return false;
  const c = p.ctx;
  return c?.player === p && f.tick === c.tick && f.run === c.combat && f.level === c.level &&
    f.x === p.pos.x && f.y === p.pos.y && f.z === p.pos.z && f.yaw === p.yaw && f.state === p.state &&
    f.view === c.kits?.view?.key && f.ride === p.mounted && f.host === c.borrow?.host &&
    f.carry === p.loadout?.carry?.item && f.near === c._npcHub?.near && f.held === p.held &&
    (!f.near || (f.near.alive !== false && !f.near.inactive));
}
const MOVE_CLAMP = 300; // px per mousemove event (pointer-lock spikes)
export const KEY_LOOK = { min: 0.9, max: 2.6, rampT: 0.35, pitchK: 0.6, release: 0.06 };
export const RETRY_HOLD = 0.6, SWAP_HOLD = 0.5, FAMILY_HYST = 0.6;
const now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
const isText = (t) => !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
const BROWSER_KEYS = new Set(['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Slash', 'Quote', 'Backspace', 'PageUp', 'PageDown', 'Home', 'End', 'Enter']);

// facade buttons (pressed / held / released); respawn and swap have their own hold logic
export const BUTTONS = ['jump', 'crouch', 'action', 'dive', 'respawn', 'attack', 'aim', 'cast', 'swap', 'drop', 'whistle', 'recentre', 'tiptoe', 'trick', 'lookBack', 'zoomIn', 'zoomOut', 'decorate', 'flipView', 'run', 'spin'];
const LATCHED = new Set([...BUTTONS, 'pause']);
const SPELL = { spell1: 0, spell2: 1, spell3: 2, spell4: 3, spell5: 4, spell6: 5 };
const MOVE_TAP = { up: ['z', 1], down: ['z', -1], left: ['x', -1], right: ['x', 1] };
// record / replay bit order (dev/qa/replay.mjs uses the first ten)
export const SNAP_BITS = ['jump', 'crouch', 'action', 'attack', 'aim', 'cast', 'swap', 'drop', 'whistle', 'respawn', 'recentre', 'tiptoe', 'trick', 'lookBack', 'flipView', 'run', 'spin', 'dive'];
// Snapshot frames carry this as their 13th value. Frames without it were recorded when attack was also the spin; below 3, Interact was also the dive.
export const SNAP_SCHEME = 3;

// R2 polish: an interaction that USES a button press must consume it, so the same press does not also reach the hero
// (one button next to a lever used to flip it AND dive). consumePress(inp, 'action') returns true once per press and clears it.
// v3: attack and interact are separate presses, so consuming 'action' no longer clears 'attack'.
export function consumePress(inp, name = 'action') {
  const b = inp && inp[name];
  if (!b || !b.pressed) return false;
  b.pressed = false;
  return true;
}

// R2 polish: press-to-use parts that have no prompt bubble tell the player the key once per play session (per key string).
export function hintOnce(ctx, key, text) {
  if (!ctx) return; const s = ctx._r2Hints || (ctx._r2Hints = new Set());
  if (s.has(key)) return; s.add(key); try { ctx.game?.toast?.(text); } catch (e) {}
}

// F2: modal panels, pause, dialogue, game screens... all go through src/input/uiStack.js (one manager): while a modal blocks input
// this facade reports neutral values, while a pointer modal is open the canvas never grabs the pointer, and Esc / pause requests
// go to the stack (the top modal's back) instead of pausing under a panel.

const btn = () => ({ pressed: false, held: false, released: false });
const appRef = () => { try { return typeof window !== 'undefined' ? window.app || null : null; } catch (e) { return null; } };

export class Input {
  constructor(dom, opts = {}) {
    this.dom = dom || null;
    this.bindings = opts.bindings || getBindings();
    try { setGlyphBindings(this.bindings); } catch (e) {}
    this.move = { x: 0, z: 0 };
    this.moveTap = { x: 0, z: 0 }; this._tapLatch = { x: 0, z: 0 }; this._stickWas = false;
    for (const b of BUTTONS) this[b] = btn();
    this.respawn.progress = 0;
    this.spellSel = -1; this.spellCycle = 0; this._selLatch = -1; this._cycleLatch = 0; this._padYT = 0;
    this.look = { dx: 0, dy: 0 };
    this.lookMouse = { dx: 0, dy: 0 };
    this.lookKeys = { x: 0, y: 0, heldX: 0, heldY: 0, yawRate: 0, pitchRate: 0 };
    this.lookPad = { x: 0, y: 0 };
    this.zoom = 0; this.zoomStep = 0; this._zoomLatch = 0;
    this.usingGamepad = false; this.lookActive = false; this.enabled = true;
    this.sensitivity = 1; // extra multiplier other code may tweak (legacy)
    this.foldKeys = true; this.instantRetry = false; this.player = null; this.camera = null; this.contextOverride = null;
    this.context = 'foot'; this.family = getFamily(); this.testPointerLock = false;
    this._keys = new Map(); // code -> press sequence number (last-pressed ordering)
    this._seq = 0;
    this._physical = new Set(); // only keys from the shared tracker, never injected controls or mouse buttons
    this._latch = {}; for (const b of LATCHED) this._latch[b] = { down: false, up: false, t: 0 };
    this._mouse = { dx: 0, dy: 0, rmb: false, travel: 0, travelT: 0 };
    this._wheel = 0; this._wheelAcc = 0; this._lastPoll = 0; this._lookT = 0; this._captureFrames = 0;
    this._kyaw = 0; this._kpitch = 0; this._kheldX = 0; this._kheldY = 0; this._kdirX = 0; this._kdirY = 0;
    this._retryT = 0; this._retryFired = false; this._swapT = -1; this._swapHeld = this._swapUsed = false;
    this._aimOn = false; this._aimIdle = 0; this._recT = 0; this._famT = 0; this._toasted = false; this._cursorT = 0;
    this._padPrev = {}; this._padNeedsCentre = true; this._fed = null;
    this._listeners = [];
    this._map = null; this._unsubB = this.bindings.onChange?.(() => { this._map = null; this._applyPointerPolicy(); }) || null;
    this._ring = null; this.oldScheme = false; this._attackCasts = false; this._spinAsAttack = false;
    this._clock = 0; this._dirEdges = []; this._dirAt = {}; this._dirTap = null; this._runLatch = false; this._runOn = false; this._runMoved = false; this._stillT = 0;
    // a menu closed with a key (Space leaving a shop): that key is dead for gameplay until it is released
    this._unsubG = onSwallow((codes) => { for (const c of codes) if (this._keys.has(c)) { for (const a of this._acts(c) || []) { const l = this._latch[a]; if (l) l.down = false; } this._keys.delete(c); } });
    const on = (t, ev, fn, opt) => { if (!t?.addEventListener) return; t.addEventListener(ev, fn, opt); this._listeners.push([t, ev, fn, opt]); };
    const win = typeof window !== 'undefined' ? window : null;
    // play starts with nothing held (a key still down from the editor / a menu must be pressed again)
    if (win) releaseAllKeys('play input');
    this._unsubK = subscribeKeys((ev) => this._onTracker(ev));
    on(win, 'keydown', (e) => this._preventKey(e)); // bubble: page scrolling etc. (a panel that stopped the event keeps its keys)
    on(win, 'blur', () => this._onBlur());
    on(win, 'gamepaddisconnected', (e) => {
      if (!e.gamepad || e.gamepad.index === this._stickDevice?.index) this._forgetSticks();
    });
    if (typeof document !== 'undefined') {
      on(document, 'pointerlockchange', () => {
        // Throw away deltas queued for the previous owner. A browser can
        // report zero motion, then one or more screen-sized recenter jumps.
        this._mouse.dx = this._mouse.dy = this._mouse.travel = 0;
        this._sample = null;
        this._captureFrames = this.pointerLocked ? 2 : 0;
      });
    }
    on(win, 'mousemove', (e) => this._onMouseMove(e));
    on(win, 'mouseup', (e) => this._onMouseUp(e));
    on(dom, 'mousedown', (e) => this._onMouseDown(e));
    on(dom, 'contextmenu', (e) => e.preventDefault());
    on(dom, 'wheel', (e) => { e.preventDefault(); this._onWheel(e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY); }, { passive: false });
    this._applyPointerPolicy();
  }

  get pointerLocked() {
    if (this.testPointerLock) return true;
    try { return typeof document !== 'undefined' && !!document.pointerLockElement && document.pointerLockElement === this.dom; } catch (e) { return false; }
  }
  get scheme() { return this.bindings.scheme; }

  // Forced Two Hands: the game never grabs the mouse (App.lock() becomes a no-op on this canvas while the scheme is 'th')
  _applyPointerPolicy() {
    const d = this.dom; if (!d || typeof d.requestPointerLock !== 'function') return;
    if (!this._origLock) {
      this._origLock = d.requestPointerLock;
      const self = this;
      // gated: never under a pointer modal (a click in a gap of a HUD panel used to re-grab the mouse and hide the cursor)
      d.requestPointerLock = function (...a) { if (self.bindings.scheme === 'th' || uiWantsPointer()) return Promise.reject(new Error('pointer lock not wanted now')); return self._origLock.apply(d, a); };
    }
    if (this.bindings.scheme === 'th' && this.pointerLocked && !this.testPointerLock) { try { document.exitPointerLock?.(); } catch (e) {} }
  }

  // ---------------------------------------------------------------- mapping (cached per context; rebuilt when bindings change)
  _table(ctx) {
    if (!this._map) this._map = {};
    let m = this._map[ctx];
    if (!m) {
      m = new Map(); const b = this.bindings;
      const acts = [...(b.actionsIn(ctx) || []), ...b.actionsIn('global')];
      for (const a of acts) { const cx = b.actionsIn(ctx).includes(a) ? ctx : 'global'; for (const c of b.codesFor(a, cx)) { const l = m.get(c) || []; if (!l.includes(a)) l.push(a); m.set(c, l); } }
      this._map[ctx] = m;
    }
    return m;
  }
  _acts(code) { return this._table(this.context).get(code) || null; }
  _isTHKey(code) {
    // a code that sits in slot B (the two-hands right-hand cluster) of some action and nowhere in slot A
    const b = this.bindings; let inB = false;
    for (const a of this._acts(code) || []) { const cx = b.actionsIn(this.context).includes(a) ? this.context : 'global'; const s = b.slots(a, cx); if (s.b === code) inB = true; if (s.a === code) return false; }
    return inB;
  }
  _deriveContext() {
    if (this.contextOverride && PLAY_CONTEXTS.includes(this.contextOverride)) return this.contextOverride;
    let p = this.player;
    if (!p) { const app = appRef(); if (app?.world && app.world.input === this) p = app.world.player; }
    if (!p) return 'foot';
    if (p.isHeldBy?.('borrow')) return 'foot';
    if (p.mounted && !p.mounted.isSeat) return 'vehicle';
    const s = String(p.state || '');
    if (s === 'swim' || s.startsWith('swim') || s === 'dive_swim') return 'swim';
    if (/^(ladder|pole|climb|ledge|hang|bars|rope|net|shimmy)/.test(s)) return 'climb';
    return 'foot';
  }

  // ---------------------------------------------------------------- devices
  // Inside a borrowed body there is no spin and no run: either mouse button works its attack, and pad X is Interact again.
  _hosting() { return !!this._hero()?.isHeldBy?.('borrow'); }
  _press(name, down) {
    if (name === 'spin' && (down ? this._hosting() : this._spinAsAttack)) { this._spinAsAttack = down; this._press('attack', down); return; }
    const l = this._latch[name]; if (!l) return;
    if (down && name === 'flipView') {
      l.viewKey = this.player?.ctx?.kits?.view?.key;
      l.ride = this.player?.mounted;
    }
    if (down && (name === 'action' || name === 'aim' || name === 'attack')) {
      const b = this.player?.ctx?.borrow;
      // Both parts of a short keyboard chord can finish before the next
      // render frame. Remember their order, independently of held state.
      l.capture = !!b && !b.host && name === 'action' && this._actionHeld('crouch');
      l.turn = b && (b.host || l.capture) ? { owner: b, host: b.host } : null;
    }
    if (down && name === 'action') l.interact = this.player?.ctx?._npcHub?.near ?? null;
    if (WAIT_FOR_FRAME.has(name)) l.frame = down && this.enabled ? inputFrame(this.player) : null;
    if (down && name === 'trick') l.mouse = false;
    if (down) { l.down = true; l.t = now(); } else l.up = true;
  }
  _codeDown(code, edges = true) {
    if (this._keys.has(code) || isSwallowed(code)) return;
    this._keys.set(code, ++this._seq);
    if (edges) this._edges(code);
  }
  _edges(code) {
    // An attachment, dismount or water entry can happen after the last
    // poll. Resolve this press against the same state the HUD just drew.
    this.context=this._deriveContext();
    const acts = this._acts(code); if (!acts) return;
    for (const a of acts) {
      if (LATCHED.has(a)) this._press(a, true);
      if (a === 'dive') this.dive.linked = false;
      if (a === 'trick') this._latch.trick.mouse = code[0] === 'M';
      if (a in SPELL) this._selLatch = SPELL[a];
      else if (a === 'spellPrev') this._cycleLatch = -1;
      else if (a === 'spellNext') this._cycleLatch = 1;
      else if (MOVE_TAP[a]) { const [ax, v] = MOVE_TAP[a]; this._tapLatch[ax] = v; this._dirEdges.push(a); }
      if (a === 'zoomIn') this._zoomLatch = -1; else if (a === 'zoomOut') this._zoomLatch = 1;
      if (a === 'pause') this._requestPause();
    }
  }
  _codeUp(code) {
    this._physical.delete(code);
    releaseKey(code);
    if (!this._keys.has(code)) return;
    this._keys.delete(code);
    for (const a of this._acts(code) || []) if (LATCHED.has(a) && !this._actionHeld(a)) this._press(a, false);
  }
  // the tracker (input/keyState.js): the only source of keyboard state in the browser
  _onTracker(ev) {
    if (ev.type === 'releaseAll') { this._releaseAll(); return; }
    const code = ev.code; if (!code) return;
    if (ev.type === 'up') { this._codeUp(code); return; }
    if (ev.type !== 'down') return;
    // Alt+Tab / Ctrl+Tab switch windows and browser tabs: that Tab is not a press for the game, and its keyup may never come
    if (code === 'Tab' && (ev.event?.altKey || ev.event?.ctrlKey || ev.event?.metaKey)) return;
    this._physical.add(code);
    this.usingGamepad = false;
    if (this._acts(code) && this._isTHKey(code)) this._noteFamily('th');
    // held at once; the press EDGE only if the event reaches the page (bubble phase): a panel or the modal stack that handled the key
    // (Esc, a menu's Space / E / P) stopped it, and so it does not also jump / interact / pause the game
    const edges = !ev.again && !(menuOpen() || uiBlocksInput()); // again: held all along, not a new press
    this._codeDown(code, edges && !ev.event);
    if (edges && ev.event) this._pend = ev.event;
  }
  _preventKey(e) {
    if (this._pend && this._pend === e) { this._pend = null; if (this._keys.has(e.code) && !isSwallowed(e.code)) this._edges(e.code); }
    const code = e.code; if (!code || isText(e.target)) return;
    const t = e.target; const inUi = t && (t.tagName === 'BUTTON' || t.closest?.('.tb-ctrl, .pause'));
    if ((this._acts(code) || BROWSER_KEYS.has(code)) && !inUi && this.enabled && code !== 'Escape') e.preventDefault?.();
  }
  // simulated key events (tests, bots): same path as the tracker; a keyup always counts, even from a text field
  _onKey(e, down) {
    const code = e.code; if (!code) return;
    if (!down) { this._codeUp(code); return; }
    if (isText(e.target)) return;
    this._preventKey(e);
    if (e.repeat) return;
    this.usingGamepad = false;
    if (this._acts(code) && this._isTHKey(code)) this._noteFamily('th');
    this._codeDown(code);
  }
  _actionHeld(a) {
    for (const c of this._keys.keys()) { const l = this._acts(c); if (l && l.includes(a)) return true; }
    return false;
  }
  // a button we think is down that the event says is up lost its mouseup (released outside the window, lock lost, alt-tab)
  _syncButtons(e) {
    const b = e && e.buttons; if (typeof b !== 'number') return;
    const BIT = { Mouse0: 1, Mouse1: 4, Mouse2: 2, Mouse3: 8, Mouse4: 16 };
    for (const c of [...this._keys.keys()]) if (BIT[c] && !(b & BIT[c])) this._codeUp(c);
    if (this._mouse.rmb && !(b & 2)) this._mouse.rmb = false;
  }
  _onMouseMove(e) {
    if(!this.testPointerLock && (!this.enabled || uiWantsPointer()))return;
    const move=pointerMotion(e);
    if(!move)return;
    if(move.pair){
      if(this._sample===move.pair){this._sample=null;this._lookDelta(move)}
      return;
    }
    this._flushMotion();
    // While capture settles a second large warp can follow a zero move.
    // Keep a candidate absolute sample until its inverse arrives or poll
    // confirms it as an ordinary turn. A warp has no usable button state.
    if (!move.candidate && this.pointerLocked && this._captureFrames>0 && !this.testPointerLock &&
        (Math.abs(e.movementX)>=MOVE_CLAMP || Math.abs(e.movementY)>=MOVE_CLAMP)) return;
    this._syncButtons(e);
    // Only defer a possible absolute sample after an observed warp. If it
    // has no inverse by the next poll, preserve the entire relative move.
    if(move.candidate)this._sample=e;
    else this._lookDelta(e);
  }
  _flushMotion(){
    if(this._sample){this._lookDelta(this._sample);this._sample=null}
  }
  _lookDelta(e){
    if (this.bindings.scheme !== 'th' && (this.pointerLocked || this._mouse.rmb || drivesKart(this))) {
      const c = (v) => (v > MOVE_CLAMP ? MOVE_CLAMP : v < -MOVE_CLAMP ? -MOVE_CLAMP : v || 0);
      const dx = c(e.movementX), dy = c(e.movementY);
      this._mouse.dx += dx; this._mouse.dy += dy; this._mouse.gone = (this._mouse.gone || 0) + Math.hypot(dx, dy); this._lookT = now();
      const t = now(); if (t - this._mouse.travelT > 250) { this._mouse.travel = 0; this._mouse.travelT = t; }
      this._mouse.travel += Math.abs(dx) + Math.abs(dy);
      if (this._mouse.travel > 40) this._noteFamily('km');
    }
    this._cursorT = 0; this._showCursor(true);
  }
  _onMouseDown(e) {
    const b = this.bindings;
    this._syncButtons(e);
    if (b.scheme === 'th') return; // forced two hands: the mouse is ignored in play (stray trackpad taps)
    this._noteFamily('km');
    if (uiWantsPointer() && !this.testPointerLock) return; // a modal owns the mouse: clicks on the game view do nothing
    // playing without pointer lock: a left click on the game view grabs the mouse (again)
    if (e.button === 0 && !this.pointerLocked && this.dom?.requestPointerLock) {
      try { const r = this.dom.requestPointerLock(); r?.catch?.(() => {}); } catch (err) {}
      return; // the grabbing click does not attack
    }
    if (e.button === 2) this._mouse.rmb = true;
    if (e.button === 1) e.preventDefault?.();
    if (this.pointerLocked) this._codeDown('Mouse' + e.button);
    this.usingGamepad = false;
  }
  _onMouseUp(e) {
    if (e.button === 2) this._mouse.rmb = false;
    this._codeUp('Mouse' + e.button);
  }
  _onWheel(dy) {
    if (this.bindings.scheme === 'th' || !dy) return;
    if (this._keys.has('Mouse1')) { this._wheelAcc = 0; return; } // pressing the wheel (aim) often nudges it: do not zoom
    this._wheel += dy; this._wheelAcc += dy; this._lookT = now();
    // notches: one WheelUp / WheelDown press+release per ~100 px (a mouse notch is 100-120; trackpads scroll in small steps)
    while (Math.abs(this._wheelAcc) >= 100) {
      const code = this._wheelAcc < 0 ? 'WheelUp' : 'WheelDown'; this._wheelAcc -= Math.sign(this._wheelAcc) * 100;
      this._codeDown(code); this._codeUp(code);
    }
  }
  _onBlur() {
    this._releaseAll();
    // focus lost while playing without pointer lock (two hands): pause, like losing the lock does for keys + mouse
    try { const app = appRef(); if (app?.mode === 'play' && app.world?.input === this && !this.pointerLocked && !uiAnyOpen()) app.pauseGame?.(); } catch (e) {}
  }
  resetForSpawn(reason = 'respawn') {
    // A new life starts from neutral even when the host swallowed keyup.
    // Keep headless worlds independent when several sims run in one process.
    if (typeof window !== 'undefined') releaseAllKeys(reason);
    else this._releaseAll();
  }
  _releaseAll() {
    // Clear BOTH sides of poll(): a respawn or modal can occur between fixed
    // substeps of the same render frame, before another poll can run.
    this._physical.clear(); this._keys.clear(); this._pend = null; this._fed = null;
    this.kart = null; this._kartWas = null; // a kart does not keep the steering it had before a pause
    for (const l of Object.values(this._latch)) {
      l.down = l.up = l.capture = false;
      l.turn = null;
    }
    for (const b of WAIT_FOR_FRAME) this._latch[b].frame = null;
    this._latch.action.interact = null;
    this._latch.flipView.ride = null;
    for (const n of BUTTONS) this[n].held = false;
    this.clearEdges();
    this.move.x = this.move.z = this._tapLatch.x = this._tapLatch.z = 0;
    this._selLatch = -1; this._cycleLatch = this._zoomLatch = 0;
    this._mouse.rmb = false; this._mouse.dx = this._mouse.dy = 0;this._sample=null;
    this.look.dx = this.look.dy = this.lookMouse.dx = this.lookMouse.dy = 0;
    for (const k in this.lookKeys) this.lookKeys[k] = 0;
    this.lookPad.x = this.lookPad.y = 0; this.lookActive = false;
    this._wheelAcc = this._wheel = this.zoom = 0;
    this._runLatch = this._runOn = this._attackCasts = this._spinAsAttack = false; this._dirEdges.length = 0; this._dirAt = {}; this._dirTap = null;
    this._swapT = -1; this._retryT = this.respawn.progress = 0; this._aimOn = false;
    this._kyaw = this._kpitch = this._recT = this._kdirX = this._kdirY = 0;
    this._forgetSticks();
    this._padSync = true; this._padYT = 0; this._padYDrop = false;
  }
  _requestPause() {
    if (!this.enabled) return;
    try {
      const app = appRef();
      if (uiAnyOpen()) return; // P under a panel / pause: the panel keeps the keys (Esc is the stack's)
      if (app && typeof app.pauseGame === 'function' && app.mode === 'play' && app.world?.input === this) app.pauseGame();
    } catch (e) {}
  }
  _noteFamily(f) {
    const s = this.bindings.scheme;
    if (s === 'km' && f === 'th' || s === 'th' && f === 'km') return;
    if (f === this.family) { if (getFamily() !== f) setFamily(f); return; } // a menu may have changed the hints meanwhile
    const t = now(); if (t - this._famT < FAMILY_HYST * 1000 && this._famT) return;
    this._famT = t; this.family = f; setFamily(f);
    if (!this._toasted && f !== 'pad') {
      this._toasted = true;
      try { appRef()?.hud?.toast?.(f === 'th' ? 'Showing two-hands key prompts' : 'Showing keyboard + mouse prompts', 2000); } catch (e) {}
    }
  }
  _showCursor(on) {
    const d = this.dom; if (!d?.style) return;
    const want = on ? '' : 'none'; if (d.style.cursor !== want) d.style.cursor = want;
  }

  _forgetSticks() {
    this._stickDevice = null;
    this._padNeedsCentre = this._lookNeedsCentre = true;
    this._stickWas = false;
  }
  _readPad() {
    let pads = null;
    try { pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : null; } catch (e) { pads = null; }
    if (!pads) return null;
    for (const p of pads) if (p && p.connected !== false && p.axes && p.buttons) return p;
    return null;
  }
  static _stick(x, y) {
    const m = Math.hypot(x, y);
    if (!Number.isFinite(m) || m < DEAD) return [0, 0];
    const k = Math.min(1, (m - DEAD) / (1 - DEAD)) / m;
    return [x * k, y * k];
  }
  _padPause() {
    try {
      if (uiBack('pad')) return; // Start closes the top modal first (like Esc)
      const app = appRef();
      if (app && typeof app.pauseGame === 'function' && app.mode === 'play') app.pauseGame();
      else if (typeof document !== 'undefined') document.exitPointerLock?.();
    } catch (e) {}
  }
  // only when the game really stopped polling (a gap far longer than its usual frame): a slow machine at 4 fps keeps its presses
  _dropStale(t) {
    const gap = this._lastPoll ? t - this._lastPoll : 0;
    const stopped = gap > Math.max(STALE_MS, (this._avgGap || 16) * 3);
    if (gap > 0 && gap < 1000) this._avgGap = this._avgGap ? this._avgGap + (gap - this._avgGap) * 0.1 : gap;
    if (!stopped) return;
    const old = t - STALE_MS;
    // A requested view reset is still meaningful after a slow render. Focus,
    // modal and life transitions already cancel it in _releaseAll().
    for (const b of LATCHED) {
      if (b === 'recentre') continue;
      // Compiling a new host's model can stall the first WebGL frame.
      // Keep a command only while that exact turn still owns the controls.
      const turn = this._latch[b].turn;
      if (turn && this.enabled && !this.player?.dead && !this.player?.mounted &&
          turn.owner === this.player?.ctx?.borrow && turn.host === turn.owner.host) continue;
      // Retry still requires a physically held button and 0.6 s of polled
      // game time. A render hitch must not discard the start of that hold.
      if (b === 'respawn' && gap <= 1000 && !this.instantRetry && this.bindings.opts.holdRetry) continue;
      const l = this._latch[b];
      // Flip is a discrete camera command. The first WebGL frame can take
      // seconds to compile. Keep a tap only in the same view and on the
      // same ride. Focus loss, menus and respawn clear it in _releaseAll.
      if (b === 'flipView' && l.down && this.enabled && !this.player?.dead &&
          l.viewKey === this.player?.ctx?.kits?.view?.key && l.ride === this.player?.mounted) continue;
      if (l.down && l.frame && this.enabled && sameFrame(l.frame, this.player) && this._actionHeld(b)) continue;
      // A held Jump is still intentional on a slow frame. Releasing it,
      // losing focus or changing context cancels the exception.
      if (b==='jump' && l.down && this.enabled && !this.player?.dead &&
          t-l.t<=1200 && this._actionHeld(b)) continue;
      // Keep a short tap across a slow render only for the original interaction.
      if (b === 'action' && l.down && t-l.t <= 1200 && l.interact && l.interact === this.player?.ctx?._npcHub?.near &&
          l.interact.alive !== false && !l.interact.inactive && !this.player.mounted && !this.player.dead) continue;
      if (l.down && !(l.t > old)) l.down = false;
    }
    {
      this._padSync = true;
      this._selLatch = -1; this._cycleLatch = 0; this._tapLatch.x = 0; this._tapLatch.z = 0; this._dirEdges.length = 0; this._wheel = 0; this._zoomLatch = 0; this._wheelAcc = 0;
      this._swapT = -1;
      if (gap > 1000) { this._retryT = 0; this._retryFired = true; } // a key held through a real pause must be released first (not a slow frame)
      if (!(this._lookT > old)) { this._mouse.dx = 0; this._mouse.dy = 0; }
    }
  }
  // last-pressed-wins axis from two actions
  _axis(neg, pos) {
    let sn = 0, sp = 0;
    for (const [c, seq] of this._keys) { const l = this._acts(c); if (!l) continue; if (l.includes(neg) && seq > sn) sn = seq; if (l.includes(pos) && seq > sp) sp = seq; }
    return !sn && !sp ? 0 : sp > sn ? 1 : -1;
  }

  // ---------------------------------------------------------------- poll
  poll(dt = 1 / 60) {
    // another part of the window has the keyboard. While the mouse is still caught it goes on steering a kart; otherwise nothing is held, a kart included
    if (!inputFocused() && !(this.pointerLocked && drivesKart(this))) { this._releaseAll(); return; }
    // A release in the shared tracker always wins, even if this facade
    // missed its notification. Never synthesize new presses at a handoff.
    for (const code of this._physical) if (!isDown(code)) this._codeUp(code);
    // a modal menu (input/MenuNav.js) is open: the hero gets neutral input this frame
    if (menuOpen() || uiBlocksInput()) { const en = this.enabled; this.enabled = false; try { this._poll(dt); } finally { this.enabled = en; } if (uiWantsPointer()) { this._cursorT = 0; this._showCursor(true); } return; }
    this._poll(dt);
  }
  _poll(dt) {
    this._flushMotion();
    if (!(dt >= 0)) dt = 0;
    const t0 = now(); this._dropStale(t0); this._lastPoll = t0;
    const ctx = this._deriveContext();
    if (ctx !== this.context) { this.context = ctx; }
    if (this._fed) {
      const frame = this._fed;
      this._fed = null;
      if (this.enabled) { this._applyFed(frame); return; }
    }
    this.oldScheme = false;
    const b = this.bindings, o = b.opts;
    const held = {}; for (const n of BUTTONS) held[n] = false;
    for (const c of this._keys.keys()) { const l = this._acts(c); if (l) for (const a of l) if (a in held) held[a] = true; }
    const hosting = this._hosting();
    if (hosting && this._spinAsAttack && held.spin) held.attack = true;
    // move (last pressed wins on each axis)
    let mx = this._axis('left', 'right'), mz = this._axis('down', 'up');
    // orbit keys with an acceleration ramp
    const kx = this._axis('lookLeft', 'lookRight'), ky = this._axis('lookUp', 'lookDown');
    if (kx !== this._kdirX) { this._kheldX = 0; this._kdirX = kx; } else if (kx) this._kheldX += dt;
    if (ky !== this._kdirY) { this._kheldY = 0; this._kdirY = ky; } else if (ky) this._kheldY += dt;
    const ramp = (t) => { const u = Math.min(1, t / KEY_LOOK.rampT); return KEY_LOOK.min + (KEY_LOOK.max - KEY_LOOK.min) * u * u; };
    const ks = (o.keyLook || 1) * this.sensitivity, ix = o.invertX ? -1 : 1, iy = o.invertY ? -1 : 1;
    const decay = (KEY_LOOK.max / KEY_LOOK.release) * dt;
    const tYaw = kx ? kx * ramp(this._kheldX) * ks * ix : 0, tPitch = ky ? ky * ramp(this._kheldY) * KEY_LOOK.pitchK * ks * iy : 0;
    this._kyaw = kx ? tYaw : Math.sign(this._kyaw) * Math.max(0, Math.abs(this._kyaw) - decay);
    this._kpitch = ky ? tPitch : Math.sign(this._kpitch) * Math.max(0, Math.abs(this._kpitch) - decay * KEY_LOOK.pitchK);
    const lk = this.lookKeys; lk.x = kx * ix; lk.y = ky * iy; lk.heldX = kx ? this._kheldX : 0; lk.heldY = ky ? this._kheldY : 0; lk.yawRate = this._kyaw; lk.pitchRate = this._kpitch;
    let lx = this.foldKeys ? this._kyaw * dt * PX_PER_RAD : 0, ly = this.foldKeys ? this._kpitch * dt * PX_PER_RAD : 0;
    let zoomKeys = (held.zoomOut ? 1 : 0) - (held.zoomIn ? 1 : 0);
    // the legacy continuous zoom gets the raw wheel only while the wheel is bound to zooming
    const wheelZooms = (this._acts('WheelUp') || []).includes('zoomIn') || (this._acts('WheelDown') || []).includes('zoomOut');
    let zoom = (wheelZooms ? this._wheel : 0) + (this.foldKeys ? zoomKeys * 900 * dt : 0);
    // keyboard family: the shared keys alone do not switch prompts; the TH cluster does (in _onKey)

    // gamepad (standard mapping): LS move, RS camera, A jump, X run, B interact, LB/L3 crouch, RT attack, LT aim, RB spin,
    // Y swap (hold 0.5 s = drop), Back/Select retry, Start pause, d-pad up/down zoom, d-pad left/right pick a spell (RT casts it), R3 whistle
    const pad = this._readPad();
    const padHeld = {}; let stickMag = 0; this.lookPad.x = 0; this.lookPad.y = 0;
    if (this.enabled && (mx || mz)) this._keyboardMoved = true;
    if (pad) {
      const ax = (i) => (pad.axes[i] ?? 0);
      const bt = (i) => { const k = pad.buttons[i]; return !!k && (k.pressed || (k.value ?? 0) > 0.35); };
      const [px, py] = Input._stick(ax(0), ax(1));
      const [rx, ry] = Input._stick(ax(2), ax(3));
      // Each stick needs its own neutral sample in live play. A controller
      // can change between polls, and a snapshot object can change every poll.
      if (!this.enabled) this._forgetSticks();
      else if (!this._stickDevice || pad.index !== this._stickDevice.index || pad.id !== this._stickDevice.id) {
        this._forgetSticks();
        this._stickDevice = {index:pad.index, id:pad.id};
      }
      if (this.enabled && !rx && !ry) this._lookNeedsCentre = false;
      if (this.enabled && !px && !py) this._padNeedsCentre = false;
      else if (mx || mz) this._padNeedsCentre = true;
      else if (this.enabled && !this._padNeedsCentre &&
               (!this._keyboardMoved || Math.hypot(ax(0), ax(1)) >= PAD_TAKEOVER)) {
        // Ignore a small drift just after the last movement key lifts. Once
        // the pad takes over, restore its full precision for slow walking.
        this._keyboardMoved = false;
        mx = px; mz = -py; this.usingGamepad = true; stickMag = Math.hypot(px, py);
      }
      if (!this._lookNeedsCentre && (rx || ry)) {
        this.lookPad.x = rx * ix; this.lookPad.y = ry * iy; this.usingGamepad = true;
        if (this.foldKeys) { lx += rx * Math.abs(rx) * PAD_LOOK_RATE * dt * ks * ix; ly += ry * Math.abs(ry) * PAD_LOOK_RATE * 0.6 * dt * ks * iy; }
      }
      padHeld.jump = bt(0); padHeld.attack = bt(7); padHeld.action = bt(1); padHeld.run = bt(2);
      padHeld.crouch = bt(4) || bt(10); padHeld.aim = bt(6); padHeld.spin = bt(5);
      if (hosting) { padHeld.attack ||= padHeld.spin; padHeld.action ||= padHeld.run; padHeld.spin = padHeld.run = false; }
      if (ctx === 'vehicle') { padHeld.trick = padHeld.spin; padHeld.action ||= padHeld.run; }
      padHeld.dive = padHeld.action; // one button for both
      if (bt(3) && !this._padIgnoreY) { this._padYT += dt; if (this._padYT >= SWAP_HOLD && !this._padYDrop) { this._padYDrop = true; this._press('drop', true); this._press('drop', false); } }
      else { if (this._padYT > 0 && !this._padYDrop) { this._press('swap', true); this._press('swap', false); } this._padYT = 0; this._padYDrop = false; }
      if (!bt(3)) this._padIgnoreY = false;
      padHeld.respawn = bt(8);
      if (drivesKart(this)) for (const n in padHeld) padHeld[n] = false; // a kart reads the pad its own way
      const start = bt(9);
      if (start && !this._padPrev._start && (this.enabled || uiAnyOpen())) this._padPause();
      this._padPrev._start = start;
      padHeld.whistle = bt(11);
      if (bt(12)) zoom -= 900 * dt; if (bt(13)) zoom += 900 * dt;
      const dl = bt(14), dr = bt(15);
      if (dl && !this._padPrev._dl) this._cycleLatch = -1;
      if (dr && !this._padPrev._dr) this._cycleLatch = 1;
      this._padPrev._dl = dl; this._padPrev._dr = dr;
      const PB = ['jump', 'run', 'spin', 'trick', 'attack', 'action', 'dive', 'crouch', 'aim', 'respawn', 'whistle'];
      if (this._padSync) { this._padSync = false; for (const n of PB) this._padPrev[n] = !!padHeld[n]; }
      for (const n of PB) {
        if (padHeld[n] && !this._padPrev[n]) {
          this._press(n, true); this.usingGamepad = true; if (n === 'dive') this.dive.linked = true;
          if (this.enabled && !mx && !mz && !px && !py) this._keyboardMoved = false;
        }
        if (!padHeld[n] && this._padPrev[n] && !held[n]) this._press(n, false);
        this._padPrev[n] = !!padHeld[n];
      }
      if (this.usingGamepad) this._noteFamily('pad');
    } else {
      if (this._stickDevice) this._forgetSticks();
      this._padYT = 0; this._padYDrop = this._padIgnoreY = false;
      for (const n of Object.keys(this._padPrev)) { if (n[0] !== '_' && this._padPrev[n] && !held[n]) this._press(n, false); this._padPrev[n] = false; }
    }

    const len = Math.hypot(mx, mz);
    if (len > 1) { mx /= len; mz /= len; }
    if (!this.enabled) { mx = mz = 0; }
    this.move.x = mx; this.move.z = mz;
    const tl = this._tapLatch, stickOn = stickMag > 0.5;
    let tx = tl.x, tz = tl.z;
    if (!tx && !tz && stickOn && !this._stickWas) { if (Math.abs(mx) >= Math.abs(mz)) tx = Math.sign(mx); else tz = Math.sign(mz); }
    this._stickWas = stickOn;
    if (this.enabled && (tx || tz)) { this.moveTap.x = tx; this.moveTap.z = tz; }
    tl.x = 0; tl.z = 0;

    if (this.enabled && this._selLatch >= 0) this.spellSel = this._selLatch;
    if (this.enabled && this._cycleLatch) this.spellCycle = this._cycleLatch;
    this._selLatch = -1; this._cycleLatch = 0;
    if (this.enabled && this._zoomLatch) this.zoomStep = this._zoomLatch;
    this._zoomLatch = 0;

    // plain buttons
    const special = { respawn: 1, swap: 1, aim: 1, run: 1 };
    this._routeAttack(held, padHeld);
    for (const n of BUTTONS) {
      if (special[n]) continue;
      const s = this[n], l = this._latch[n];
      const h = this.enabled && (held[n] || !!padHeld[n]);
      if (this.enabled && l.down) {
        s.pressed = true;
        if (n === 'action') s.capture = !!l.capture;
      }
      if (l.up || (s.held && !h)) s.released = true;
      s.held = h; l.down = false; l.up = false;
    }
    this._latch.flipView.ride = null;
    for (const b of WAIT_FOR_FRAME) this._latch[b].frame = null;
    this._latch.pause.down = false; this._latch.pause.up = false;
    this._pollRun(dt, held, padHeld);
    // compatibility: rides that still read `cast` (garage nitro) get the vehicle `trick` button until they read `trick` (HOOKS3).
    // On a mount that lets the hero use their gear, `cast` is a spell: the mouse trick button must not fire it.
    if (this.context === 'vehicle' && !(this._latch.trick.mouse && this._hero()?.castsWhileRiding?.())) { const c = this.cast, k = this.trick; if (k.pressed) c.pressed = true; if (k.released) c.released = true; c.held = c.held || k.held; }
    this._pollSwap(dt, held);
    this._pollAim(dt, held, padHeld);
    this._latch.action.turn = this._latch.attack.turn = this._latch.aim.turn = null;
    this._pollRetry(dt, held, padHeld);

    // look: mouse + (folded) keys / stick / recentre tween
    const ms = (o.mouseSens || 1) * this.sensitivity;
    const mdx = this.enabled ? this._mouse.dx * ms * ix : 0, mdy = this.enabled ? this._mouse.dy * ms * iy : 0;
    this.lookMouse.dx = mdx; this.lookMouse.dy = mdy;
    if (!this.enabled) { lx = ly = 0; }
    const manual = Math.abs(mdx) + Math.abs(mdy) + Math.abs(lx) + Math.abs(ly) > 0.01;
    if (this.recentre.pressed && this.enabled) this._startRecentre();
    if (this._recT > 0) { if (manual) this._recT = 0; else lx += this._recentreStep(dt); }
    this.look.dx = mdx + lx; this.look.dy = mdy + ly;
    this.lookActive = manual;
    this._mouse.side = this.enabled ? this._mouse.dx * ms : 0; this._mouse.rise = this.enabled ? -this._mouse.dy * ms : 0; this._mouse.path = this.enabled ? (this._mouse.gone || 0) * ms : 0; this._mouse.gone = 0; this._mouse.dx = 0; this._mouse.dy = 0; // a kart steers by side, and tips its wings by rise
    if (this._captureFrames>0) this._captureFrames--;
    this.zoom = this.enabled ? zoom : 0; this._wheel = 0;

    // two hands: hide an idle cursor (the mouse is not used); keys + mouse: pointer lock hides it anyway
    if (this.family === 'th' && o.cursorHide && !this.pointerLocked) { this._cursorT += dt; if (this._cursorT > 2) this._showCursor(false); }
    this._updateRing(dt);
    pollKart(this, dt, pad, NOT_IN_A_KART);
    if (this._untilUp?.size) {
      for (const key of this._untilUp) {
        const b = this[key];
        if (!b.held || b.pressed) this._untilUp.delete(key);
        if (!b.pressed) b.held = b.released = false;
      }
    }
  }
  // A held trigger, swap or spell must not become a fresh hero action
  // when the controls return from a host. Keep movement and camera live.
  releaseActions(keys) {
    this._untilUp ||= new Set();
    for (const key of keys) {
      const b = this[key];
      if (b.held) this._untilUp.add(key);
      b.held = b.pressed = b.released = false;
    }
    this._swapT = -1; this._swapHeld = this._swapUsed = false;
    if (this._padYT > 0) this._padIgnoreY = true;
    this._padYT = 0; this._padYDrop = false;
    this._aimOn = this._aimShot = false;
    this.spellSel = -1; this.spellCycle = 0;
  }
  _hero() { if (this.player) return this.player; const app = appRef(); return app?.world?.input === this ? app.world.player : null; }
  // An armed spell card, or the marked one while aiming for it, stands in for the attack: the whole press (edge, hold, release) goes to `cast`. Decided when the button goes
  // down, so arming or putting away a card in the middle of a hold never turns one into the other.
  _routeAttack(held, padHeld) {
    const la = this._latch.attack, lc = this._latch.cast, h = held.attack || !!padHeld.attack;
    if (la.down) this._attackCasts = this.enabled && !!this._hero()?.castsWithAttack?.(this._latch.aim.down || held.aim || !!padHeld.aim);
    if (!this._attackCasts) return;
    if (la.down) lc.down = true; if (la.up) lc.up = true;
    if (h) held.cast = true; else this._attackCasts = false;
    la.down = la.up = false; held.attack = padHeld.attack = false;
  }
  _pollRun(dt, held, padHeld) {
    const s = this.run, l = this._latch.run, o = this.bindings.opts, D = DOUBLE_TAP;
    this._clock += dt;
    const p = this._hero(), v = p?.vel, speed = v ? Math.hypot(v.x || 0, v.z || 0) : 0;
    const moving = !!(this.move.x || this.move.z), can = this.enabled && this.context === 'foot';
    for (const a of this._dirEdges) {
      // another direction held for longer than a tap means steering (W down, D D to nudge right), not a run
      const steering = Object.keys(MOVE_TAP).some((b) => b !== a && this._actionHeld(b) && this._clock - (this._dirAt[b] ?? -9) > D.gap);
      this._dirTap = this._clock - (this._dirAt[a] ?? -9) <= D.gap && !steering ? { a, t: this._clock } : null;
      this._dirAt[a] = this._clock;
      delete this._dirAt[MOVE_BACK[a]]; // left, right, left is a dodge, not two taps to the left
    }
    this._dirEdges.length = 0;
    const q = this._dirTap;
    if (q && !this._actionHeld(q.a)) this._dirTap = null;
    else if (q && this._clock - q.t >= D.hold) { this._dirTap = null; if (can && o.doubleTapRun) { this._runLatch = true; this._stillT = 0; } }
    if (l.down && this.enabled) { s.pressed = true; if (o.runToggle) { this._runOn = !(this._runOn || this._runLatch); this._runLatch = false; this._runMoved = false; } }
    if (this._runLatch || this._runOn) {
      if (moving) { this._runMoved = true; this._stillT = 0; } else this._stillT += dt;
      const stood = this._stillT > D.blocked || this._stillT > D.still && speed < 1;
      if (!can || (this._runLatch || this._runMoved) && stood) { this._runLatch = this._runOn = false; }
    } else this._stillT = 0;
    const h = this.enabled && (this._runLatch || this._runOn || !o.runToggle && (held.run || !!padHeld.run));
    if (l.up || s.held && !h) s.released = true;
    s.held = h; l.down = l.up = false;
  }
  _pollSwap(dt, held) {
    // tap = swap (fires on release, under 0.5 s), hold 0.5 s = change clothes (onChangeClothes, ui/hud/wardrobeChip.js; false = nothing to
    // change into here, so letting go still swaps); a pad Y tap already latched swap directly
    const s = this.swap, l = this._latch.swap, h = this.enabled && held.swap;
    let pressed = false;
    if (l.down && this._swapT < 0) { this._swapT = 0; this._swapHeld = this._swapUsed = false; }
    if (this._swapT >= 0) {
      if (h) { this._swapT += dt; if (this._swapT >= SWAP_HOLD && !this._swapHeld) { this._swapHeld = true; this._swapUsed = !!this.onChangeClothes?.(); } }
      else { if (!this._swapUsed && this.enabled) pressed = true; this._swapT = -1; }
    } else if (l.down && l.up) pressed = true; // pad tap (press + release latched together)
    if (pressed) { s.pressed = true; s.released = true; }
    s.held = h && this.enabled; l.down = false; l.up = false;
  }
  _pollAim(dt, held, padHeld) {
    const s = this.aim, l = this._latch.aim; const h = this.enabled && (held.aim || !!padHeld.aim);
    const mode = this.bindings.opts.aimMode || (this.family === 'th' ? 'toggle' : 'hold');
    // A host's signature is a press, even when weapon sights toggle on/off.
    if (mode === 'toggle' && !padHeld.aim && !this.player?.isHeldBy?.('borrow')) {
      const was = this._aimOn;
      if (l.down && this.enabled) this._aimOn = !this._aimOn;
      if (this._aimOn) {
        if (this.crouch.pressed) this._aimOn = false;
        if (this.attack.held) this._aimIdle = 0; else if (this._aimIdle >= 0) { this._aimIdle += dt; if (this._aimIdle > 1.5 && this._aimShot) this._aimOn = false; }
        if (this.attack.released) { this._aimShot = true; this._aimIdle = 0; }
      } else { this._aimShot = false; this._aimIdle = 0; }
      if (!this.enabled) this._aimOn = false;
      if (this._aimOn && !was) s.pressed = true;
      if (!this._aimOn && was) s.released = true;
      s.held = this._aimOn;
    } else {
      this._aimOn = false;
      if (this.enabled && l.down) s.pressed = true;
      if (l.up || (s.held && !h)) s.released = true;
      s.held = h;
    }
    l.down = false; l.up = false;
  }
  _pollRetry(dt, held, padHeld) {
    const s = this.respawn, l = this._latch.respawn; const h = this.enabled && (held.respawn || !!padHeld.respawn);
    const instant = this.instantRetry || !this.bindings.opts.holdRetry;
    if (!h) { this._retryT = 0; this._retryFired = false; }
    if (instant) { if (this.enabled && l.down) s.pressed = true; s.progress = 0; }
    else if (h && !this._retryFired) {
      if (l.down || this._retryT > 0) this._retryT += dt; // only a press made while polling counts (stale-held keys must be released)
      if (this._retryT >= RETRY_HOLD) { s.pressed = true; this._retryFired = true; this._retryT = 0; }
      s.progress = Math.min(1, this._retryT / RETRY_HOLD);
    } else s.progress = 0;
    s.held = h; l.down = false; l.up = false;
  }
  _cam() { if (this.camera) return this.camera; const app = appRef(); return app?.world?.input === this ? app.world.camera : null; }
  _startRecentre() {
    const cam = this._cam();
    if (cam && typeof cam.recentre === 'function' && !this.foldKeys) return; // the camera reads input.recentre itself
    if (cam && typeof cam.recentre === 'function') { try { cam.recentre(); } catch (e) {} return; }
    this._recT = 0.32;
  }
  // camera without recentre(): swing its yaw behind the hero by feeding look pixels (ease-out, ~0.25 s)
  _recentreStep(dt) {
    const cam = this._cam(); let p = this.player; if (!p) { const app = appRef(); if (app?.world?.input === this) p = app.world.player; }
    this._recT -= dt;
    if (!cam || !p || !Number.isFinite(cam.yaw) || !Number.isFinite(p.yaw)) { this._recT = 0; return 0; }
    let d = p.yaw - cam.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    if (Math.abs(d) < 0.003) { this._recT = 0; return 0; }
    const k = this._recT <= 0 ? 1 : 1 - Math.exp(-dt / 0.07);
    return -d * k * PX_PER_RAD; // the legacy camera turns by yaw -= dx * 0.0025
  }
  _updateRing(dt) {
    const pr = this.respawn.progress || 0;
    if (!this._ring && pr > 0) this._ring = createRetryRing();
    this._ring?.set(pr, dt);
  }

  consume(name = 'action') { return consumePress(this, name); }

  clearEdges() {
    for (const n of BUTTONS) { const s = this[n]; s.pressed = false; s.released = false; }
    this.action.capture = false;
    this.spellSel = -1; this.spellCycle = 0; this.zoomStep = 0;
    this.moveTap.x = 0; this.moveTap.z = 0;
  }

  // ---------------------------------------------------------------- record / replay
  snapshot() {
    let bits = 0; SNAP_BITS.forEach((k, i) => { if (this[k]?.held) bits |= 1 << i; });
    if (this.action.pressed && this.action.capture) bits |= 1 << SNAP_BITS.indexOf('crouch');
    let edges = 0; SNAP_BITS.forEach((k, i) => { if (this[k]?.pressed) edges |= 1 << i; });
    const r = (v) => Math.round(v * 1000) / 1000;
    return [r(this.move.x), r(this.move.z), bits, r(this.look.dx), r(this.look.dy), edges, this.spellSel, this.spellCycle, this.zoomStep, r(this.zoom), this.moveTap.x, this.moveTap.z, SNAP_SCHEME, this.dive.linked ? 1 : 0];
  }
  feed(frame) { this._fed = frame; }
  _applyFed(f) {
    const [mx = 0, mz = 0, bits = 0, ldx = 0, ldy = 0, edges = 0, sel = -1, cyc = 0, zs = 0, zm = 0, tx = 0, tz = 0] = f || [];
    const scheme = +f?.[12] || 0; this.oldScheme = !(scheme >= 2); this.dive.linked = scheme < 3 || !!f?.[13];
    this.move.x = mx; this.move.z = mz; this.look.dx = ldx; this.look.dy = ldy; this.lookMouse.dx = ldx; this.lookMouse.dy = ldy; this.lookActive = !!(ldx || ldy);
    SNAP_BITS.forEach((k, i) => { const s = this[k]; const h = !!(bits & (1 << i)); if ((edges & (1 << i)) || (h && !s.held)) s.pressed = true; if (!h && s.held) s.released = true; s.held = h; });
    if (scheme < 3) for (const k of ['pressed', 'held', 'released']) this.dive[k] = this.action[k];
    this.spellSel = sel; this.spellCycle = cyc; this.zoomStep = zs; this.zoom = zm; this.moveTap.x = tx; this.moveTap.z = tz;
  }

  // ---------------------------------------------------------------- test / harness helpers
  simulateKey(code, down) { this._onKey({ code, repeat: false, target: null, preventDefault() {} }, down); }
  simulateMouse(button, down) { if (down) this._onMouseDown({ button, preventDefault() {} }); else this._onMouseUp({ button }); }
  simulateMouseMove(dx, dy) { this._onMouseMove({ movementX: dx, movementY: dy }); }
  simulateWheel(dy) { this._onWheel(dy); }
  simulateBlur() { this._releaseAll(); }

  dispose() {
    for (const [t, ev, fn, opt] of this._listeners) t.removeEventListener(ev, fn, opt);
    this._listeners.length = 0;
    this._physical.clear(); this._keys.clear();
    try { this._unsubB?.(); this._unsubG?.(); this._unsubK?.(); } catch (e) {}
    if (typeof window !== 'undefined') releaseAllKeys('play input disposed');
    if (this._origLock && this.dom) { try { delete this.dom.requestPointerLock; if (this.dom.requestPointerLock !== this._origLock) this.dom.requestPointerLock = this._origLock; } catch (e) {} }
    this._showCursor(true);
    try { this._ring?.dispose(); } catch (e) {}
    this._ring = null;
  }
}
