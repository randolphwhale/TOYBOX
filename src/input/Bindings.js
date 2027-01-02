// Wave 1 Controls stream (V1-02). The action map: every play action, per context, for BOTH control schemes at once.
// Design: docs/design/controls.md sections 3, 4, 6; contract CONTRACTS3.md section 8 (signatures kept, extended).
//
// Schemes. Both are live together by default ('auto'); their default keys never overlap, so nothing has to be switched.
//   Keys + Mouse (KM)       left hand on the WASD block, mouse looks / spins (LMB) / attacks (RMB) / aims (MMB) / zooms (wheel)
//   Two Hands on Keys (TH)  left hand on the WASD block, right hand on a key cluster: preset 'arrows' (default) or 'ijkl'
//   scheme 'km' / 'th' forces one family: KM ignores slot B (the TH right-hand cluster), TH ignores the mouse slot + mouse look.
// Every action has three slots: a (shared / left hand), b (TH right hand; separate value per preset) and m (mouse).
// Codes are KeyboardEvent.code strings plus 'Mouse0' (LMB), 'Mouse1' (MMB), 'Mouse2' (RMB), 'WheelUp', 'WheelDown'.
//
// Contexts: global (always on in play), foot, vehicle, swim, climb (vehicle / swim / climb inherit foot's bindings for the
// actions they share unless overridden), menu (fixed in v3, read by input/MenuNav.js), editor (read-only list).
// Interact ('action'), dive (E: dive, roll, let go, a suit's move), spin and attack are SEPARATE actions. Shift crouches (and pounds, and is the vehicle special). Running
// is a double tap of a movement key (play/Input.js _pollRun), so 'run' has no key by default; a player can still give it one. Tab is
// kept free for a later move. Ctrl is out (Ctrl+W closes the tab) and Caps Lock cannot be held on a Mac (it only toggles).
// Saved controls carry a version: older files are brought up to date by migrate().
//
// createBindings({ scheme?, thPreset?, profile?, binds?, opts?, overrides?, sens? }) -> Bindings
//   profile / scheme / thPreset / mouseLook            (profile: 'auto' | 'kbm' | 'keys' | 'keysIJKL', contract names)
//   codesFor(action, ctx='foot') -> code[]              codes live under the current scheme (fixed codes included)
//   actionsFor(code, ctx='foot') -> action[]            ctx actions + global actions (gameplay contexts)
//   slots(action, ctx) -> {a, b, m}                     effective slot codes (b for the active preset)
//   isDefault(action, ctx, slot?)
//   check(action, code, {context, slot}) -> {ok, reason?, conflicts:[{action, context, slot, code}]}
//   assign(action, code, {context, slot, mode:'swap'|'replace'|'force'}) -> {ok, reason?, conflicts}
//   bind(action, code, {context, slot}) -> conflicts    (contract: stores it, does not remove conflicting bindings)
//   unbind(action, code, ctx) ; clear(action, ctx, slot) ; resetAction(action, ctx) ; resetContext(ctx) ; reset(profile?)
//   conflicts(ctx?) -> [{ code, context, actions[] }]
//   setScheme(s) ; setPreset(p) ; setProfile(id) ; opts{...} ; setOpt(k, v) ; sens {mouse, keyLook, invertX, invertY}
//   describe(action, ctx) -> {id, label, desc, group}   ; actionsIn(ctx) -> action[] (display order)
//   toJSON() ; save() -> bool ; onChange(fn) -> unsubscribe
// loadBindings() -> Bindings (from toybox.controls.v1, else defaults)   getBindings() -> the shared live instance (autosaves)
import { STORAGE_KEYS } from '../core/constants.js';

export const CONTROLS_VERSION = 4;
export const CONTEXTS = ['global', 'foot', 'vehicle', 'swim', 'climb', 'menu', 'editor'];
export const PLAY_CONTEXTS = ['foot', 'vehicle', 'swim', 'climb'];
export const SCHEMES = ['auto', 'km', 'th'];
export const TH_PRESETS = ['arrows', 'ijkl'];
export const SLOTS = ['a', 'b', 'm'];
const PARENT = { vehicle: 'foot', swim: 'foot', climb: 'foot' };

// ------------------------------------------------------------------ catalogue
// [id, label, description, group]
const FOOT_DEFS = [
  ['up', 'Move forward', 'Move away from the camera', 'Move'], ['down', 'Move back', 'Move toward the camera', 'Move'],
  ['left', 'Move left', 'Move to the left of the screen', 'Move'], ['right', 'Move right', 'Move to the right of the screen', 'Move'],
  ['jump', 'Jump', 'Jump. Jump again as you land to chain higher jumps; jump off walls', 'Core'],
  ['run', 'Run', 'Tap a direction twice to run. A key here also runs while you hold it', 'Core'],
  ['crouch', 'Crouch', 'Crouch and crawl; in the air, a ground pound', 'Core'],
  ['action', 'Interact', 'Talk, open, ride, pick up: whatever the prompt shows', 'Core'],
  ['dive', 'Dive / roll', 'Dive while running or in the air, roll while crouched. In a suit, its special move', 'Core'],
  ['spin', 'Spin', 'Spin to hit everything around you, with or without gear in hand; in the air, a short hover', 'Combat'],
  ['attack', 'Attack', 'Swing or fire the gear you hold, or cast the spell you picked. Empty-handed: punch, up to three in a row', 'Combat'],
  ['aim', 'Aim', 'Raise your aim for bows, blasters, grapples and throws', 'Combat'],
  ['cast', 'Quick cast', 'Cast the marked spell card without picking it first. Hold for an overcast', 'Combat'],
  ['swap', 'Change gear', 'Switch to your next gear. Hold to change clothes, where Lad has clothes to change into', 'Combat'],
  ['drop', 'Drop gear', 'Drop the gear in your hands', 'Combat'],
  ['tiptoe', 'Tiptoe', 'Hold to walk slowly; you never step off a ledge', 'Extras'],
  ['whistle', 'Call mount', 'Whistle for the last creature you tamed', 'Extras'],
  ['flipView', 'Flip 2D / 3D', 'Explore in depth and return to your side-scrolling lane when enabled', 'Extras'],
  ['journal', 'Journal', 'Open the journal, in a level that has something to put in it: stats, skills and more', 'Extras'],
  ['wardrobe', 'Wardrobe', 'Change what Lad is wearing (also: hold Change gear)', 'Extras'],
  ['decorate', 'Decorate', 'Decorate the home plot or room you stand in (levels with the Home kit)', 'Extras'],
  ['map', 'Map', 'Open the map, in a level that has one: where the hero has been, goals and places to travel to', 'Extras'],
  ['party', 'Next party member', 'Play the next one of the party, in a level where someone joined. With Shift: the one before', 'Extras'],
  ['spell1', 'Spell 1', 'Pick spell card 1: Attack now casts it. Press again to put it away', 'Spells'], ['spell2', 'Spell 2', 'Pick spell card 2', 'Spells'],
  ['spell3', 'Spell 3', 'Pick spell card 3', 'Spells'], ['spell4', 'Spell 4', 'Pick spell card 4', 'Spells'],
  ['spell5', 'Spell 5', 'Pick spell card 5', 'Spells'], ['spell6', 'Spell 6', 'Pick spell card 6', 'Spells'],
  ['spellPrev', 'Previous spell', 'Cycle back through your spell cards', 'Spells'], ['spellNext', 'Next spell', 'Cycle forward through your spell cards', 'Spells'],
  ['lookLeft', 'Look left', 'Orbit the camera left (speeds up while held)', 'Camera'], ['lookRight', 'Look right', 'Orbit the camera right (speeds up while held)', 'Camera'],
  ['lookUp', 'Look up', 'Tilt the camera to look up', 'Camera'], ['lookDown', 'Look down', 'Tilt the camera to look down', 'Camera'],
  ['recentre', 'Camera behind', 'Swing the camera behind the hero', 'Camera'],
  ['zoomIn', 'Zoom in', 'Bring the camera closer', 'Camera'], ['zoomOut', 'Zoom out', 'Pull the camera back', 'Camera'],
];
const GLOBAL_DEFS = [
  ['pause', 'Pause', 'Open the pause menu (Esc always works too)', 'Game'],
  ['respawn', 'Retry', 'Hold to go back to the last checkpoint', 'Game'],
  ['backToEditor', 'Back to editor', 'Leave test play (only while testing your own level)', 'Game'],
  ['ruleLog', 'Rule log', 'Show the live rule log (testing your own level)', 'Game'],
];
const VEHICLE_DEFS = [
  ['up', 'Throttle', 'Accelerate; planes: pitch down', 'Drive'], ['down', 'Brake / reverse', 'Brake, then reverse; planes: pitch up', 'Drive'],
  ['left', 'Steer left', 'Steer, bank or strafe left', 'Drive'], ['right', 'Steer right', 'Steer, bank or strafe right', 'Drive'],
  ['jump', 'Hop / rise', 'Hop (hold while steering to drift), surface, or climb', 'Drive'],
  ['crouch', 'Special / descend', 'Handbrake, tuck, dive or descend, depending on the ride', 'Drive'],
  ['action', 'Get out', 'Leave the ride (hold during a race or battle)', 'Core'],
  ['attack', 'Use / fire', 'Use your item, fire, ram or mount attack', 'Combat'],
  ['aim', 'Turret aim', 'Aim a turret or mount attack', 'Combat'],
  ['trick', 'Trick', 'Ramp trick in the air; barrel roll when flying', 'Extras'],
  ['lookBack', 'Look back', 'Rear view while held', 'Camera'],
  ['flipView', 'Flip 2D / 3D', 'Change depth on a mount when enabled by the course', 'Extras'],
  ['whistle', 'Horn', 'Sound the horn or call', 'Extras'],
  ['lookLeft', 'Look left', 'Offset the camera left; it swings back behind the ride', 'Camera'], ['lookRight', 'Look right', 'Offset the camera right; it swings back behind the ride', 'Camera'],
  ['lookUp', 'Look up', 'Tilt the camera up', 'Camera'], ['lookDown', 'Look down', 'Tilt the camera down', 'Camera'],
  ['zoomIn', 'Zoom in', 'Bring the camera closer', 'Camera'], ['zoomOut', 'Zoom out', 'Pull the camera back', 'Camera'],
];
const SWIM_LABELS = { up: ['Swim forward', 'Swim away from the camera'], down: ['Swim back', 'Swim toward the camera'],
  left: ['Swim left'], right: ['Swim right'], jump: ['Rise / hop out', 'Hold to rise. With his head or side out of the water, press to hop out'], crouch: ['Dive / sink', 'Hold to sink. At the underside of floating water, press to drop out'],
  spin: ['Swim dash', 'A dash the way you swim, and out through the edge like a dolphin. Hold jump or crouch to dash up or down'], run: ['Run (on land)', 'No effect while swimming'],
  attack: ['Attack', 'Your weapon, if it works underwater. Otherwise a swim dash'], action: ['Interact', 'Talk, grab or use what the prompt shows'], dive: ['Suit move', 'The special move of a suit that works underwater'] };
const CLIMB_LABELS = { up: ['Climb up', 'Climb up ladders, nets, poles and ropes'], down: ['Climb down', 'Climb down'], left: ['Climb left', 'Move left; on a pole, turn around it; on a rope, pump the swing'],
  right: ['Climb right', 'Move right; on a pole, turn around it'], jump: ['Jump off', 'Leap off (add a direction to leap sideways); at the top, hop onto the ledge'],
  crouch: ['Slide down', 'Hold to slide down fast; on bars, let go'], action: ['Interact (on land)', 'No effect while climbing'], dive: ['Let go', 'Drop off whatever you hold'], spin: ['Spin through', 'Spin to the far side of an open net. Against a wall, spin in place'], attack: ['Spin through', 'Same as Spin'],
  run: ['Run (on land)', 'No effect while climbing'] };
const MENU_DEFS = [
  ['menuUp', 'Up', 'Move up', 'Navigate'], ['menuDown', 'Down', 'Move down', 'Navigate'], ['menuLeft', 'Left', 'Move left', 'Navigate'], ['menuRight', 'Right', 'Move right', 'Navigate'],
  ['confirm', 'Choose', 'Pick the highlighted item', 'Choose'], ['back', 'Back', 'Close or go back', 'Choose'],
  ['tabPrev', 'Previous tab', 'Previous tab or page of the panel', 'Tabs'], ['tabNext', 'Next tab', 'Next tab or page of the panel', 'Tabs'],
  ['alt1', 'Panel verb', 'The panel\'s first extra verb (sort, favourite, equip...)', 'Verbs'], ['alt2', 'Second verb', 'The panel\'s second extra verb (drop, sell, details...)', 'Verbs'],
  ['pagePrev', 'Page up', 'Jump a page up a long list', 'Tabs'], ['pageNext', 'Page down', 'Jump a page down a long list', 'Tabs'],
];
const MENU_CODES = { menuUp: ['ArrowUp', 'KeyW'], menuDown: ['ArrowDown', 'KeyS'], menuLeft: ['ArrowLeft', 'KeyA'], menuRight: ['ArrowRight', 'KeyD'],
  confirm: ['Enter', 'NumpadEnter', 'Space', 'KeyQ'], back: ['Escape', 'Backspace'], tabPrev: ['KeyE', 'Comma'], tabNext: ['KeyR', 'Period'],
  alt1: ['KeyF', 'Slash'], alt2: ['KeyX', 'Quote'], pagePrev: ['PageUp', 'BracketLeft'], pageNext: ['PageDown', 'BracketRight'] };
const MENU_IJKL = { menuUp: ['KeyI'], menuDown: ['KeyK'], menuLeft: ['KeyJ'], menuRight: ['KeyL'] };
export const MENU_DEFAULTS = MENU_CODES;

// Editor keys: listed (read-only in v3) so the Controls panel shows every key the game uses. [group, label, keys]
export const EDITOR_KEYS = [
  ['Tools', 'Select / Place / Paint area', 'V / B / N'], ['Tools', 'Line brush / Scatter brush / Erase', 'L / K / X'], ['Tools', 'Eyedropper', 'I / Alt + click'],
  ['Tools', 'Back to Select, deselect', 'Esc / right-click'],
  ['Building', 'Rotate 90 degrees / back', 'R / Shift R'], ['Building', 'Turn 15 degrees', 'Q / E'], ['Building', 'Slice down / up', '[ / ]'],
  ['Building', 'Slice freely / five steps', 'Shift + [ ] / Alt + [ ]'], ['Building', 'Stay on the slice while held', 'Alt'],
  ['Building', 'Move the piece you are placing', 'Arrow keys, Shift + up / down for height, Enter places'],
  ['Building', 'Off-grid while held', 'Shift'], ['Building', 'Snap on or off', 'G'], ['Building', 'Raise / lower / drop to ground', 'PgUp / PgDn / End'],
  ['Selecting', 'Add / remove from selection', 'Shift + click / Ctrl + click'], ['Selecting', 'Box select / select all', 'drag empty space or Shift drag / Ctrl A'],
  ['Selecting', 'Move / rotate / size gizmo', '1 / 2 / 3'],
  ['Editing', 'Undo / redo', 'Ctrl Z / Ctrl Y'], ['Editing', 'Duplicate / copy / paste', 'Ctrl D / Ctrl C / Ctrl V'], ['Editing', 'Delete', 'Del / Backspace'],
  ['Editing', 'Nudge / up or down / by 0.1 m', 'Arrow keys / Shift + up, down / Alt + arrows'], ['Editing', 'Save / save selection as stamp', 'Ctrl S / Ctrl Shift S'],
  ['Brushes', 'Finish / undo last point / cancel', 'Enter / Backspace / Esc'], ['Brushes', 'Spacing or radius', '- / ='],
  ['Camera', 'Orbit / pan', 'right-drag / middle-drag, Space + drag, W A S D'], ['Camera', 'Zoom / focus selection', 'wheel / F'],
  ['Play', 'Play from the start / test from here', 'P / Shift P'], ['Play', 'Back to the editor', 'Backspace'], ['Help', 'Cheat sheet', '? / F1'], ['Help', 'Find anything', 'Ctrl K / /'],
];

const def = (rows) => Object.fromEntries(rows.map(([id, label, desc, group]) => [id, { id, label, desc, group }]));
const DEFS = { global: def(GLOBAL_DEFS), foot: def(FOOT_DEFS), vehicle: def(VEHICLE_DEFS), menu: def(MENU_DEFS) };
DEFS.swim = Object.fromEntries(FOOT_DEFS.map(([id, label, desc, group]) => { const o = SWIM_LABELS[id]; return [id, { id, label: o?.[0] || label, desc: o?.[1] || desc, group }]; }));
DEFS.climb = Object.fromEntries(FOOT_DEFS.map(([id, label, desc, group]) => { const o = CLIMB_LABELS[id]; return [id, { id, label: o?.[0] || label, desc: o?.[1] || desc, group }]; }));
export const ACTIONS = Object.fromEntries(['global', 'foot', 'vehicle', 'swim', 'climb', 'menu'].map((c) => [c, Object.keys(DEFS[c])]));
ACTIONS.editor = [];
export const ACTION_DEFS = DEFS;

// ------------------------------------------------------------------ defaults: { a, b (arrows preset), bi (ijkl preset; undefined = b), m }
const D = (a = null, b = null, bi, m = null) => ({ a, b, bi: bi === undefined ? b : bi, m });
const DEFAULTS = {
  global: { pause: D('KeyP'), respawn: D('KeyR') },
  foot: {
    up: D('KeyW'), down: D('KeyS'), left: D('KeyA'), right: D('KeyD'), jump: D('Space'), run: D(), crouch: D('ShiftLeft'),
    action: D('KeyQ', 'Enter', 'KeyO'), dive: D('KeyE'), spin: D(null, 'Comma', 'KeyU', 'Mouse0'), attack: D(null, 'Slash', 'KeyH', 'Mouse2'), aim: D(null, 'Period', 'Semicolon', 'Mouse1'),
    cast: D('KeyF'), swap: D('KeyC'), drop: D('Digit0'), tiptoe: D('KeyX'), whistle: D('KeyZ'), flipView: D('KeyV'), journal: D('KeyG'), decorate: D('KeyB'), map: D('KeyT'), party: D('Digit9'), wardrobe: D(), // T: M is the IJKL preset's zoom-out
    spell1: D('Digit1'), spell2: D('Digit2'), spell3: D('Digit3'), spell4: D('Digit4'), spell5: D('Digit5'), spell6: D('Digit6'),
    spellPrev: D('BracketLeft'), spellNext: D('BracketRight'),
    lookLeft: D(null, 'ArrowLeft', 'KeyJ'), lookRight: D(null, 'ArrowRight', 'KeyL'), lookUp: D(null, 'ArrowUp', 'KeyI'), lookDown: D(null, 'ArrowDown', 'KeyK'),
    recentre: D('Backquote', 'ShiftRight', 'KeyN'), zoomIn: D(null, 'Semicolon', 'KeyY', 'WheelUp'), zoomOut: D(null, 'Quote', 'KeyM', 'WheelDown'),
  },
  vehicle: { crouch: D('ShiftLeft'), trick: D('KeyF', 'Comma', 'KeyU', 'Mouse0'), lookBack: D('KeyC', 'ShiftRight', 'KeyN') },
  swim: {}, climb: {},
};
// codes that always do their thing and cannot be rebound (the browser / shell owns them)
export const FIXED = { global: { pause: ['Escape'], backToEditor: ['Backspace'], ruleLog: ['F9'] } };
// look actions are also driven by the mouse in KM (not a code): they count as bound for the KM family
export const MOUSE_LOOK_ACTIONS = ['lookLeft', 'lookRight', 'lookUp', 'lookDown'];
export const REQUIRED = { up: 1, down: 1, left: 1, right: 1, jump: 1, action: 1, pause: 1 };
export const DEFAULT_OPTS = { mouseSens: 1, keyLook: 1, invertX: false, invertY: false, aimMode: null, aimAssist: null, runToggle: false, doubleTapRun: true, holdRetry: true, cursorHide: true, menuAccel: true };

// ------------------------------------------------------------------ codes
const NEVER = /^(Escape|Backspace|F\d{1,2}|Control(Left|Right)|Alt(Left|Right)|Meta(Left|Right)|OS(Left|Right)|CapsLock|ContextMenu|NumLock|ScrollLock|Pause|PrintScreen|Fn|FnLock|Power|Sleep|WakeUp|Browser\w+|Audio\w+|Media\w+|Launch\w+|Lang\d|KanaMode|Convert|NonConvert)$/;
const VALID = /^(Key[A-Z]|Digit\d|Numpad(\d|Add|Subtract|Multiply|Divide|Decimal|Enter)|Arrow(Up|Down|Left|Right)|Space|Tab|Enter|Delete|Insert|Home|End|PageUp|PageDown|Shift(Left|Right)|Slash|Backslash|Period|Comma|Semicolon|Quote|Bracket(Left|Right)|Minus|Equal|Backquote|IntlBackslash|IntlRo|IntlYen|Mouse[0-4]|WheelUp|WheelDown)$/;
export const isMouseCode = (c) => /^(Mouse\d|Wheel(Up|Down))$/.test(c || '');
// why a code cannot be bound ('' = it can)
export function refusalReason(code) {
  if (!code) return '';
  if (NEVER.test(code)) return code === 'Backspace' ? 'Backspace goes back to the editor' : /^(Escape|F\d)/.test(code) ? 'That key belongs to the browser' : 'Modifier keys are kept free for the browser';
  if (!VALID.test(code)) return 'That key cannot be used';
  return '';
}
export const isBindable = (code) => !!code && !refusalReason(code);

// ------------------------------------------------------------------ storage (localStorage may throw in the sandbox: memory fallback)
let memStore = null;
function readStore() {
  let raw;
  try { raw = localStorage.getItem(STORAGE_KEYS.controls); } catch (e) { raw = memStore; } // sandbox: storage throws -> this session's copy
  if (raw == null) return null;
  try { return JSON.parse(raw); } catch (e) { console.warn('[controls] saved controls are corrupt; using defaults'); return null; }
}
function writeStore(obj) {
  const s = JSON.stringify(obj); memStore = s;
  try { localStorage.setItem(STORAGE_KEYS.controls, s); return true; } catch (e) { return false; }
}

const clone = (o) => JSON.parse(JSON.stringify(o));
const PROFILE_OF = { kbm: ['km', 'arrows'], keys: ['th', 'arrows'], keysIJKL: ['th', 'ijkl'], auto: ['auto', 'arrows'] };

export function createBindings(o = {}) {
  o = o && typeof o === 'object' ? o : {};
  let scheme = 'auto', thPreset = 'arrows';
  if (o.profile && PROFILE_OF[o.profile]) [scheme, thPreset] = PROFILE_OF[o.profile];
  if (SCHEMES.includes(o.scheme)) scheme = o.scheme;
  if (TH_PRESETS.includes(o.thPreset)) thPreset = o.thPreset;
  const opts = { ...DEFAULT_OPTS };
  const subs = new Set();
  // binds[ctx][action] = { a?, b?, bi?, m? } (only slots that differ from the default; null = cleared on purpose)
  let binds = {};
  const notes = [];
  const bkey = () => (thPreset === 'ijkl' ? 'bi' : 'b');

  // ---- load / sanitise
  function loadBinds(src) {
    const out = {};
    if (!src || typeof src !== 'object') return out;
    for (const ctx of Object.keys(src)) {
      if (!DEFS[ctx] || ctx === 'menu') { notes.push('unknown context ' + ctx); continue; }
      for (const a of Object.keys(src[ctx] || {})) {
        if (!DEFS[ctx][a] || FIXED[ctx]?.[a] && !DEFAULTS[ctx]?.[a]) { notes.push('unknown action ' + ctx + '.' + a); continue; }
        const v = src[ctx][a];
        if (Array.isArray(v)) { // contract-stub shape: code[] -> slot a then b
          const e = {}; const codes = v.filter((c) => typeof c === 'string' && isBindable(c));
          const ms = codes.filter(isMouseCode), ks = codes.filter((c) => !isMouseCode(c));
          e.a = ks[0] ?? null; if (ks[1]) e.b = e.bi = ks[1]; if (ms[0]) e.m = ms[0];
          (out[ctx] ||= {})[a] = e; continue;
        }
        if (!v || typeof v !== 'object') continue;
        const e = {};
        for (const s of ['a', 'b', 'bi', 'm']) {
          if (!(s in v)) continue;
          const c = v[s];
          if (c === null) { e[s] = null; continue; }
          if (typeof c !== 'string' || !isBindable(c) || (s === 'm') !== isMouseCode(c)) { notes.push('dropped ' + ctx + '.' + a + '.' + s + '=' + c); continue; }
          e[s] = c;
        }
        if (Object.keys(e).length) (out[ctx] ||= {})[a] = e;
      }
    }
    return out;
  }
  binds = loadBinds(o.binds || o.overrides);
  const srcOpts = o.opts || {};
  for (const k of Object.keys(DEFAULT_OPTS)) if (k in srcOpts && (srcOpts[k] === null || typeof srcOpts[k] === typeof DEFAULT_OPTS[k] || DEFAULT_OPTS[k] === null)) opts[k] = srcOpts[k];
  if (o.sens && typeof o.sens === 'object') { // contract-stub shape
    if (Number.isFinite(o.sens.mouse)) opts.mouseSens = o.sens.mouse; if (Number.isFinite(o.sens.keyLook)) opts.keyLook = o.sens.keyLook;
    if (typeof o.sens.invertX === 'boolean') opts.invertX = o.sens.invertX; if (typeof o.sens.invertY === 'boolean') opts.invertY = o.sens.invertY;
  }
  opts.mouseSens = clampN(opts.mouseSens, 0.2, 3, 1); opts.keyLook = clampN(opts.keyLook, 0.5, 2, 1);
  if (notes.length && typeof console !== 'undefined') console.info('[controls] ignored saved entries:', notes.join(', '));

  // ---- resolution
  const hasAction = (ctx, a) => !!DEFS[ctx]?.[a];
  function rawEntry(ctx, a) {
    // own default / override in this context, else inherit from the parent context
    const ov = binds[ctx]?.[a]; const df = DEFAULTS[ctx]?.[a];
    if (!ov && !df) return PARENT[ctx] && hasAction(PARENT[ctx], a) ? rawEntry(PARENT[ctx], a) : null;
    const base = df ? { ...df } : (PARENT[ctx] && hasAction(PARENT[ctx], a) ? rawEntry(PARENT[ctx], a) : { a: null, b: null, bi: null, m: null });
    return ov ? { ...base, ...ov } : base;
  }
  function slots(a, ctx = 'foot') {
    if (ctx === 'menu') { const c = [...(MENU_CODES[a] || []), ...(thPreset === 'ijkl' ? MENU_IJKL[a] || [] : [])]; return { a: c[0] || null, b: c[1] || null, m: null, all: c }; }
    if (!hasAction(ctx, a)) return { a: null, b: null, m: null };
    const e = rawEntry(ctx, a) || {};
    return { a: e.a ?? null, b: (thPreset === 'ijkl' ? e.bi : e.b) ?? null, m: e.m ?? null };
  }
  const slotLive = (s) => !(scheme === 'km' && s === 'b') && !(scheme === 'th' && s === 'm');
  function codesFor(a, ctx = 'foot') {
    if (ctx === 'menu') return slots(a, 'menu').all.slice();
    if (!hasAction(ctx, a)) return [];
    const s = slots(a, ctx); const out = [];
    for (const k of SLOTS) if (s[k] && slotLive(k) && !out.includes(s[k])) out.push(s[k]);
    for (const c of FIXED[ctx]?.[a] || []) if (!out.includes(c)) out.push(c);
    return out;
  }
  const ctxActions = (ctx) => (ctx === 'menu' ? ACTIONS.menu : PLAY_CONTEXTS.includes(ctx) ? [...ACTIONS[ctx], ...ACTIONS.global] : ACTIONS[ctx] || []);
  const ctxOf = (ctx, a) => (PLAY_CONTEXTS.includes(ctx) && !hasAction(ctx, a) && hasAction('global', a) ? 'global' : ctx);
  function actionsFor(code, ctx = 'foot') {
    const out = [];
    for (const a of ctxActions(ctx)) if (codesFor(a, ctxOf(ctx, a)).includes(code)) out.push(a);
    return out;
  }
  // every slot of every action that is ACTIVE in ctx (respecting the scheme), for conflict checks
  // the context that actually holds (ctx, a)'s binding: an inheriting context with no own default / override defers to its parent
  const owner = (ctx, a) => { let c = ctx; while (PARENT[c] && hasAction(PARENT[c], a) && !DEFAULTS[c]?.[a] && !binds[c]?.[a]) c = PARENT[c]; return c; };
  function usage(ctx, { allSlots = false } = {}) {
    const list = [];
    for (const a of ctxActions(ctx)) {
      const c = owner(ctxOf(ctx, a), a); const s = slots(a, c);
      for (const k of SLOTS) if (s[k] && (allSlots || slotLive(k))) list.push({ action: a, context: c, slot: k, code: s[k] });
      for (const f of FIXED[c]?.[a] || []) list.push({ action: a, context: c, slot: 'fixed', code: f });
    }
    return list;
  }
  // contexts whose effective binding of (ctx, a) changes when (ctx, a) changes: ctx itself + inheriting children
  function affected(ctx, a) {
    if (ctx === 'global') return PLAY_CONTEXTS.slice();
    const out = [ctx];
    for (const c of PLAY_CONTEXTS) if (PARENT[c] === ctx && hasAction(c, a) && !DEFAULTS[c]?.[a] && !binds[c]?.[a]) out.push(c);
    return out;
  }
  function check(a, code, { context = 'foot', slot = 'a' } = {}) {
    slot = normSlot(slot);
    if (context === 'menu' || context === 'editor') return { ok: false, reason: 'Menu and editor keys are fixed for now', conflicts: [] };
    if (!hasAction(context, a)) return { ok: false, reason: 'Unknown action', conflicts: [] };
    if (FIXED[context]?.[a] && !DEFAULTS[context]?.[a]) return { ok: false, reason: 'This one is fixed', conflicts: [] };
    if (!code) return { ok: true, conflicts: [] };
    const why = refusalReason(code); if (why) return { ok: false, reason: why, conflicts: [] };
    if (slot === 'm' && !isMouseCode(code)) return { ok: false, reason: 'This slot is for mouse buttons and the wheel', conflicts: [] };
    if (slot !== 'm' && isMouseCode(code)) return { ok: false, reason: 'Mouse buttons go in the mouse slot', conflicts: [] };
    const conflicts = []; const seen = new Set();
    for (const cx of affected(context, a)) {
      for (const u of usage(cx, { allSlots: true })) {
        if (u.code !== code) continue;
        if (u.action === a && u.context === owner(context, a)) continue; // its own other slot
        const k = u.context + '.' + u.action + '.' + u.slot; if (seen.has(k)) continue; seen.add(k);
        conflicts.push(u);
      }
    }
    return { ok: true, conflicts };
  }
  // v1 -> v2 (running, the spin button, spin / attack / aim on the three mouse buttons). A key the player chose keeps its job: when
  // one of the new defaults lands on it, the new action takes a free key instead, or none in that slot if every spare is in use.
  // v2 -> v3: crouch is back on Shift and running lost its key.
  // v3 -> v4: Interact went from E to Q, and E kept the dive and roll; gear went from Q to C, clothes from C to holding C; dropping gear got a key.
  function migrate(from) {
    const V4 = [['foot', 'action'], ['foot', 'dive'], ['foot', 'swap'], ['foot', 'drop']];
    const MOVED = from >= 3 ? V4 : from >= 2 ? [['foot', 'crouch'], ...V4] : [...V4, ['foot', 'run'], ['foot', 'crouch'], ['foot', 'spin'], ['foot', 'attack'], ['foot', 'aim'], ['foot', 'recentre'], ['vehicle', 'crouch'], ['vehicle', 'trick']];
    const SPARE = { a: ['Space', 'KeyE', 'KeyQ', 'ShiftLeft', 'KeyC', 'Backquote', 'KeyX', 'KeyF', 'KeyN', 'KeyM', 'KeyH', 'KeyY'], m: ['Mouse3', 'Mouse4'] };
    const chosen = (u) => { const e = binds[u.context]?.[u.action]; return !!e && ['a', 'b', 'bi', 'm'].some((s) => e[s] === u.code); };
    for (const [ctx, a] of MOVED) for (const s of ['a', 'b', 'bi', 'm']) {
      if (binds[ctx]?.[a] && s in binds[ctx][a]) continue; // the player's own choice for this very action
      const code = rawEntry(ctx, a)?.[s]; if (!code) continue;
      const slot = s === 'bi' ? 'b' : s;
      const hit = (c, own) => check(a, c, { context: ctx, slot }).conflicts.some((u) => (own ? chosen(u) : true));
      if (!hit(code, true)) continue;
      ((binds[ctx] ||= {})[a] ||= {})[s] = (SPARE[s] || []).find((c) => !hit(c, false)) ?? null;
    }
  }
  const savedV = +o.v || 1;
  if (Object.keys(binds).length && savedV < CONTROLS_VERSION) migrate(savedV);
  // switched off while Shift still ran: without a run key of the player's own that would leave no way to run
  if (o.v && savedV < 3 && !Object.values(slots('run')).some(Boolean)) opts.doubleTapRun = true;

  const putSlot = (ctx, a, s, code) => {
    const key = s === 'b' ? bkey() : s;
    const e = ((binds[ctx] ||= {})[a] ||= {});
    const base = DEFAULTS[ctx]?.[a] ? DEFAULTS[ctx][a][key] ?? null : (PARENT[ctx] && hasAction(PARENT[ctx], a) ? (rawEntry(PARENT[ctx], a) || {})[key] ?? null : null);
    if ((code ?? null) === base) delete e[key]; else e[key] = code ?? null;
    if (!Object.keys(e).length) delete binds[ctx][a];
    if (!Object.keys(binds[ctx]).length) delete binds[ctx];
  };
  const countAfter = (ctx, a) => { const s = slots(a, ctx); return SLOTS.filter((k) => s[k]).length + (FIXED[ctx]?.[a]?.length || 0); };
  function assign(a, code, { context = 'foot', slot = 'a', mode = 'swap' } = {}) {
    slot = normSlot(slot);
    const r = check(a, code, { context, slot });
    if (!r.ok) return r;
    const snapshot = clone(binds);
    const old = slots(a, context)[slot];
    if (r.conflicts.length && mode !== 'force') {
      for (const c of r.conflicts) {
        if (c.slot === 'fixed') { binds = snapshot; return { ok: false, reason: 'That key is fixed to ' + describe(c.action, c.context).label, conflicts: r.conflicts }; }
        const give = mode === 'swap' && old && (c.slot === 'm') === isMouseCode(old) ? old : null;
        // the other action takes our old key only if that creates no new clash anywhere (inheriting contexts included)
        let okGive = false;
        if (give) { const ck = check(c.action, give, { context: c.context, slot: c.slot }); okGive = ck.ok && ck.conflicts.every((x) => x.action === a && x.context === owner(context, a) && x.slot === slot); }
        putSlot(c.context, c.action, c.slot, okGive ? give : null);
      }
    }
    putSlot(context, a, slot, code || null);
    // required actions must keep at least one binding (in every context that has them)
    for (const cx of [context, ...r.conflicts.map((c) => c.context)]) for (const ac of [a, ...r.conflicts.map((c) => c.action)]) {
      if (REQUIRED[ac] && hasAction(cx, ac) && countAfter(cx, ac) === 0) { binds = snapshot; return { ok: false, reason: describe(ac, cx).label + ' needs a key', conflicts: r.conflicts }; }
    }
    emit(); return { ok: true, conflicts: r.conflicts };
  }
  function normSlot(s) { if (s === 0 || s === 'a') return 'a'; if (s === 1 || s === 'b') return 'b'; if (s === 2 || s === 'm') return 'm'; return 'a'; }

  function describe(a, ctx = 'foot') {
    const d = DEFS[ctx]?.[a] || DEFS.global[a] || DEFS.foot[a] || DEFS.vehicle[a] || DEFS.menu[a];
    return d ? { ...d } : { id: a, label: a, desc: '', group: '' };
  }
  function conflicts(context) {
    const out = [];
    for (const cx of context ? [context] : [...PLAY_CONTEXTS, 'menu']) {
      const seen = new Map();
      if (cx === 'menu') { for (const a of ACTIONS.menu) for (const c of codesFor(a, 'menu')) { const l = seen.get(c) || []; if (!l.includes(a)) l.push(a); seen.set(c, l); } }
      else for (const u of usage(cx)) { const l = seen.get(u.code) || []; if (!l.includes(u.action)) l.push(u.action); seen.set(u.code, l); }
      for (const [code, actions] of seen) if (actions.length > 1) out.push({ code, context: cx, actions });
    }
    return out;
  }
  const emit = () => { if (B.autosave) B.save(); for (const f of subs) { try { f(B); } catch (e) {} } };

  const sens = {};
  Object.defineProperties(sens, {
    mouse: { get: () => opts.mouseSens, set: (v) => { opts.mouseSens = clampN(v, 0.2, 3, 1); emit(); }, enumerable: true },
    keyLook: { get: () => opts.keyLook, set: (v) => { opts.keyLook = clampN(v, 0.5, 2, 1); emit(); }, enumerable: true },
    invertX: { get: () => opts.invertX, set: (v) => { opts.invertX = !!v; emit(); }, enumerable: true },
    invertY: { get: () => opts.invertY, set: (v) => { opts.invertY = !!v; emit(); }, enumerable: true },
  });

  const B = {
    autosave: false,
    get scheme() { return scheme; }, get thPreset() { return thPreset; },
    get profile() { return scheme === 'km' ? 'kbm' : scheme === 'th' ? (thPreset === 'ijkl' ? 'keysIJKL' : 'keys') : 'auto'; },
    get mouseLook() { return scheme !== 'th'; },
    get opts() { return opts; }, sens, notes,
    setScheme(s) { if (!SCHEMES.includes(s) || s === scheme) return; scheme = s; emit(); },
    setPreset(p) { if (!TH_PRESETS.includes(p) || p === thPreset) return; thPreset = p; emit(); },
    setProfile(id) { const p = PROFILE_OF[id]; if (!p) return; scheme = p[0]; if (id !== 'auto' && id !== 'kbm') thPreset = p[1]; emit(); },
    setOpt(k, v) { if (!(k in DEFAULT_OPTS)) return; if (k === 'mouseSens') v = clampN(v, 0.2, 3, 1); if (k === 'keyLook') v = clampN(v, 0.5, 2, 1); opts[k] = v; emit(); },
    slotLive, slots, codesFor, actionsFor, check, assign, describe, conflicts, usage,
    actionsIn(ctx) { return ctx === 'editor' ? [] : (ACTIONS[ctx] || []).slice(); },
    isDefault(a, ctx = 'foot', slot) {
      const e = binds[ctx]?.[a]; if (!e) return true;
      if (!slot) return false; const k = normSlot(slot) === 'b' ? bkey() : normSlot(slot); return !(k in e);
    },
    bind(a, code, { context = 'foot', slot = 0 } = {}) {
      const s = normSlot(slot); const r = check(a, code, { context, slot: s });
      if (!r.ok) return [];
      putSlot(context, a, s, code); emit();
      return r.conflicts.map((c) => ({ action: c.action, context: c.context }));
    },
    unbind(a, code, ctx = 'foot') { const s = slots(a, ctx); let any = false; for (const k of SLOTS) if (s[k] === code) { putSlot(ctx, a, k, null); any = true; } if (any) emit(); },
    clear(a, ctx = 'foot', slot = 'a') {
      const s = normSlot(slot); const before = clone(binds); putSlot(ctx, a, s, null);
      if (REQUIRED[a] && countAfter(ctx, a) === 0) { binds = before; return { ok: false, reason: describe(a, ctx).label + ' needs a key' }; }
      emit(); return { ok: true };
    },
    resetAction(a, ctx = 'foot') { if (binds[ctx]) { delete binds[ctx][a]; if (!Object.keys(binds[ctx]).length) delete binds[ctx]; } emit(); },
    resetContext(ctx) { if (ctx === 'swimclimb') { delete binds.swim; delete binds.climb; } else delete binds[ctx]; if (ctx === 'foot') delete binds.global; emit(); },
    reset(p) {
      binds = {}; Object.assign(opts, DEFAULT_OPTS);
      if (p && PROFILE_OF[p]) [scheme, thPreset] = PROFILE_OF[p]; else if (SCHEMES.includes(p)) scheme = p;
      emit();
    },
    toJSON() {
      const o2 = {}; for (const k of Object.keys(DEFAULT_OPTS)) if (opts[k] !== DEFAULT_OPTS[k]) o2[k] = opts[k];
      return { v: CONTROLS_VERSION, scheme, thPreset, binds: clone(binds), opts: o2, profile: B.profile, sens: { mouse: opts.mouseSens, keyLook: opts.keyLook, invertX: opts.invertX, invertY: opts.invertY } };
    },
    save() { return writeStore(B.toJSON()); },
    onChange(fn) { subs.add(fn); return () => subs.delete(fn); },
  };
  return B;
}
function clampN(v, lo, hi, d) { v = +v; return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; }

export function loadBindings() {
  const o = readStore();
  try { return createBindings(o && typeof o === 'object' && !Array.isArray(o) ? o : {}); } catch (e) { console.warn('[controls] saved controls unreadable, using defaults', e); return createBindings({}); }
}
let live = null;
// the one shared instance used by play/Input.js, glyphs.js, the pause card and the Controls panel; saves on every change
export function getBindings() { if (!live) { live = loadBindings(); live.autosave = true; } return live; }
export function _resetLiveBindings() { live = null; memStore = null; } // tests

// contract PROFILES: map[ctx][action] = live codes under that profile (built from the defaults)
export const PROFILES = {};
for (const [id, label] of [['auto', 'Both at once'], ['kbm', 'Keyboard + Mouse'], ['keys', 'Two Hands on Keys'], ['keysIJKL', 'Two Hands on Keys (IJKL)']]) {
  const b = createBindings({ profile: id }); const map = {};
  for (const ctx of ['global', ...PLAY_CONTEXTS, 'menu']) { map[ctx] = {}; for (const a of ACTIONS[ctx]) map[ctx][a] = b.codesFor(a, ctx); }
  PROFILES[id] = { label, scheme: b.scheme, thPreset: b.thPreset, mouseLook: b.mouseLook, map };
}
