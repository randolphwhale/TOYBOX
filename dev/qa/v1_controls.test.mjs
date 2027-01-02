// V1-02 Controls stream: unit tests for src/input/* and src/play/Input.js (node, no DOM).
//   node dev/qa/v1_controls.test.mjs [--json]
// Covers controls.md section 9: bindings (0 conflicts per context for every scheme / preset, every action bound in both schemes,
// never-bindable keys, storage round trip + corrupt / throwing storage, swap / replace / clear / reset keep required actions),
// input edges (5 ms tap seen once at 30/60/144 fps x 1-8 substeps, last-pressed axes, blur, attack never makes action, hold to retry,
// swap tap / hold-drop, key-orbit ramp, contexts), MenuNav (tap = 1 move, 1 s hold <= 8, repeat stops at the end, wrap on tap,
// opposite keys, open guard, close guard / swallow, modal menu neutralises play input).
import { readdirSync, readFileSync } from 'node:fs';
import { flag, finish, log } from './lib.mjs';

// ---- fake localStorage (switchable to throwing)
const store = new Map(); let throwing = false;
globalThis.localStorage = {
  getItem: (k) => { if (throwing) throw new Error('denied'); return store.has(k) ? store.get(k) : null; },
  setItem: (k, v) => { if (throwing) throw new Error('denied'); store.set(k, String(v)); },
  removeItem: (k) => { if (throwing) throw new Error('denied'); store.delete(k); },
};
const BND = await import('../../src/input/Bindings.js');
const { createBindings, loadBindings, getBindings, _resetLiveBindings, ACTIONS, PLAY_CONTEXTS, FIXED, refusalReason, isMouseCode, MOUSE_LOOK_ACTIONS } = BND;
const { Input, consumePress } = await import('../../src/play/Input.js');
const { divePressed } = await import('../../src/input/diveButton.js');
const { createMenuNav, createKeyState } = await import('../../src/input/MenuNav.js');
const { setMenuOpen, _resetGuards } = await import('../../src/input/keyGuard.js');
const G = await import('../../src/input/glyphs.js');

let pass = 0, fail = 0; const fails = [];
const ok = (c, msg) => { if (c) pass++; else { fail++; fails.push(msg); log('  FAIL ' + msg); } };
const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), `${msg}: got ${JSON.stringify(a)} want ${JSON.stringify(b)}`);
const section = (s) => log('- ' + s);

// ===================================================================== bindings
section('bindings: defaults');
const VARIANTS = [['auto', 'arrows'], ['auto', 'ijkl'], ['km', 'arrows'], ['th', 'arrows'], ['th', 'ijkl']];
for (const [scheme, thPreset] of VARIANTS) {
  const b = createBindings({ scheme, thPreset });
  eq(b.conflicts(), [], `no conflicts ${scheme}/${thPreset}`);
  // no key does two things in one context (all slots, even inactive ones)
  for (const ctx of [...PLAY_CONTEXTS, 'menu']) {
    const seen = new Map();
    for (const u of ctx === 'menu' ? ACTIONS.menu.flatMap((a) => b.codesFor(a, 'menu').map((code) => ({ action: a, code }))) : b.usage(ctx, { allSlots: true })) {
      const prev = seen.get(u.code); ok(!prev || prev === u.action, `${scheme}/${thPreset} ${ctx}: ${u.code} -> ${prev} and ${u.action}`); seen.set(u.code, u.action);
    }
  }
}
{
  // every action in every play context: >= 1 binding live under KM, and >= 1 non-mouse binding live under TH (both presets)
  for (const ctx of PLAY_CONTEXTS) for (const a of [...ACTIONS[ctx], ...ACTIONS.global]) {
    if (a === 'wardrobe' || a === 'run') continue; // by design: holding Change gear opens the wardrobe, a double tap runs; the separate actions start unbound
    const cx = ACTIONS[ctx].includes(a) ? ctx : 'global';
    const km = createBindings({ scheme: 'km' }).codesFor(a, cx);
    ok(km.length > 0 || MOUSE_LOOK_ACTIONS.includes(a), `KM has a binding for ${ctx}.${a}`);
    for (const p of ['arrows', 'ijkl']) { const th = createBindings({ scheme: 'th', thPreset: p }).codesFor(a, cx).filter((c) => !isMouseCode(c)); ok(th.length > 0, `TH/${p} has a key for ${ctx}.${a}`); }
  }
  // defaults never use a never-bindable key (fixed Esc / Tab / F9 aside); left-hand slot A sits next to WASD.
  // 'Extras' (menu openers / rarely pressed: journal G, decorate B, map T, tiptoe, whistle) may use the rest of the left
  // half of the board (T G V B): not time-critical, and they keep the keys next to WASD free for play actions.
  const LEFT = /^(Key[WASDQERFZXC]|Space|ShiftLeft|Backquote|Digit[1-6])$/, LEFT_EXTRA = /^Key[TGVB]$/;
  const groupOf = (ctx, a) => (BND.ACTION_DEFS[ctx] || BND.ACTION_DEFS.foot)?.[a]?.group;
  const b = createBindings();
  for (const ctx of ['global', ...PLAY_CONTEXTS]) for (const a of ACTIONS[ctx]) {
    const s = b.slots(a, ctx);
    for (const k of ['a', 'b', 'm']) if (s[k]) ok(!refusalReason(s[k]), `default ${ctx}.${a}.${k}=${s[k]} bindable`);
    if (s.a && !['pause', 'spellPrev', 'spellNext', 'drop', 'party'].includes(a)) ok(LEFT.test(s.a) || (groupOf(ctx, a) === 'Extras' && LEFT_EXTRA.test(s.a)), `left-hand default ${ctx}.${a}=${s.a}`);
  }
  eq(b.codesFor('pause', 'global').includes('Escape'), true, 'Esc pauses (fixed)');
  eq(b.codesFor('attack'), ['Slash', 'Mouse2'], 'attack = / + RMB');
  eq(b.codesFor('spin'), ['Comma', 'Mouse0'], 'spin = , + LMB');
  eq(b.codesFor('aim'), ['Period', 'Mouse1'], 'aim = . + MMB');
  eq([b.codesFor('run'), b.codesFor('crouch'), b.codesFor('crouch', 'vehicle')], [[], ['ShiftLeft'], ['ShiftLeft']], 'Shift crouches, running has no key (double tap), Shift stays the vehicle special');
  eq(b.codesFor('action'), ['KeyQ', 'Enter'], 'interact = Q + Enter (LMB is not interact)');
  eq([b.codesFor('dive'), b.codesFor('swap'), b.codesFor('dive', 'climb')], [['KeyE'], ['KeyC'], ['KeyE']], 'E = dive, roll and let go; C = change gear');
  eq([b.codesFor('action', 'vehicle'), b.codesFor('lookBack', 'vehicle')[0]], [['KeyQ', 'Enter'], 'KeyC'], 'Q gets out of a ride; C still looks back in one');
  ok(!b.codesFor('action').includes('Mouse0'), 'LMB is not interact');
  // w, 29 Dec 2026: the key that uses things chooses in every menu too
  eq([b.codesFor('confirm', 'menu').includes(b.codesFor('action')[0]), b.codesFor('confirm', 'menu').includes('KeyE'), b.codesFor('tabPrev', 'menu')[0], b.codesFor('tabNext', 'menu')[0]], [true, false, 'KeyE', 'KeyR'], 'menus: the interact key chooses, E / R change tab');
  const files = (d) => readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(d + f.name + '/') : /\.js$/.test(f.name) ? [d + f.name] : [])), src = new URL('../../src/', import.meta.url).pathname;
  const typed = files(src).filter((f) => !/\/(editor|successor|school)\//.test(f)).flatMap((f) => readFileSync(f, 'utf8').split('\n').flatMap((l, i) => (/<kbd[^>]*>[EQR]<\/kbd>/.test(l) ? [f.slice(src.length) + ':' + (i + 1)] : [])));
  eq(typed, [], 'no screen of the game types E, Q or R as a keycap by hand (use hintHTML / menuKbd / glyph)');
  eq(createBindings({ scheme: 'km' }).codesFor('attack'), ['Mouse2'], 'forced KM ignores the TH cluster');
  eq(createBindings({ scheme: 'th' }).codesFor('attack'), ['Slash'], 'forced TH ignores the mouse');
  eq(createBindings({ thPreset: 'ijkl' }).codesFor('lookLeft'), ['KeyJ'], 'IJKL preset orbit');
  eq(b.actionsFor('KeyF', 'vehicle'), ['trick'], 'vehicle: F = trick');
  eq(b.actionsFor('KeyF', 'foot'), ['cast'], 'foot: F = cast');
  eq(b.actionsFor('KeyR', 'swim'), ['respawn'], 'global actions reach inheriting contexts');
}

section('bindings: rebinding');
{
  const b = createBindings();
  let r = b.check('attack', 'Backspace', { slot: 'b' }); ok(!r.ok && /editor/.test(r.reason), 'Backspace refused: it goes back to the editor');
  { // Tab is free for the player; saves from while Shift ran (version 2) keep every key the player chose
    const t = createBindings(); ok(t.assign('whistle', 'Tab', { slot: 'a', mode: 'swap' }).ok && t.codesFor('whistle')[0] === 'Tab' && !t.conflicts().length, 'Tab is free to give to any move');
    const own = createBindings({ v: 2, binds: { foot: { crouch: { a: 'KeyX' }, tiptoe: { a: 'KeyC' } } } }); eq([own.codesFor('crouch'), own.codesFor('tiptoe'), own.conflicts().filter((c) => c.context === 'foot').length], [['KeyX'], ['KeyC'], 0], 'a saved crouch key stays');
    eq(createBindings({ v: 2, binds: { foot: { jump: { a: 'KeyG' }, journal: { a: 'Space' } } } }).codesFor('crouch'), ['ShiftLeft'], 'a save that never touched crouch gets Shift');
    const sh = createBindings({ v: 2, binds: { foot: { whistle: { a: 'ShiftLeft' } } } }); ok(sh.codesFor('whistle')[0] === 'ShiftLeft' && sh.codesFor('crouch').length === 1 && !sh.conflicts().some((c) => c.context === 'foot'), 'a move the player put on Shift stays there and crouch takes a spare key');
    eq([createBindings({ v: 2, opts: { doubleTapRun: false } }).opts.doubleTapRun, createBindings({ v: 2, binds: { foot: { run: { a: 'KeyC' } } }, opts: { doubleTapRun: false } }).opts.doubleTapRun, createBindings({ v: 3, opts: { doubleTapRun: false } }).opts.doubleTapRun], [true, false, false], 'an old save never ends up with no way to run');
  }
  { // saves from before Interact and the dive were parted (version 3): a key the player chose keeps its job, the moved defaults never clash with it
    const n = (binds) => createBindings({ v: 3, binds: { foot: binds } }), clean = (q) => !q.conflicts().some((c) => c.context === 'foot');
    const none = n({ whistle: { a: 'KeyH' } }); eq([none.codesFor('action')[0], none.codesFor('dive')[0], none.codesFor('swap')[0]], ['KeyQ', 'KeyE', 'KeyC'], 'a save that never touched them gets the new keys');
    const run = n({ run: { a: 'KeyC' } }); ok(run.codesFor('run')[0] === 'KeyC' && run.codesFor('swap').length === 1 && clean(run), 'a run key on C stays there', run.codesFor('swap').join());
    const act = n({ action: { a: 'KeyF' }, cast: { a: 'KeyQ' } }); ok(act.codesFor('action')[0] === 'KeyF' && act.codesFor('cast')[0] === 'KeyQ' && clean(act), 'an Interact key of his own stays');
    const cloth = n({ wardrobe: { a: 'KeyH' } }); eq(cloth.codesFor('wardrobe'), ['KeyH'], 'so does a wardrobe key of his own');
  }
  r = b.check('attack', 'ControlLeft', { slot: 'a' }); ok(!r.ok, 'Ctrl refused');
  r = b.check('attack', 'KeyE', { slot: 'a' }); eq(r.conflicts.map((c) => c.action), ['dive'], 'conflict reported');
  r = b.assign('attack', 'KeyG', { slot: 'a' }); ok(r.ok && b.codesFor('attack').includes('KeyG'), 'free key binds');
  r = b.assign('whistle', 'KeyX', { slot: 'a', mode: 'swap' }); ok(r.ok, 'swap ok');
  eq([b.slots('whistle').a, b.slots('tiptoe').a], ['KeyX', 'KeyZ'], 'swap exchanges the two slots');
  r = b.assign('cast', 'KeyG', { slot: 'a', mode: 'swap' }); ok(r.ok && b.slots('attack').a === null, 'swap that would clash in vehicles (F = trick) leaves the other slot empty');
  r = b.assign('jump', 'KeyW', { slot: 'a', mode: 'replace' }); ok(!r.ok && /needs a key/.test(r.reason), 'replace refused when it strips a required action');
  r = b.assign('jump', 'KeyW', { slot: 'a', mode: 'swap' }); ok(r.ok && b.slots('up').a === 'Space' && b.slots('jump').a === 'KeyW', 'swap keeps required actions bound');
  eq(b.conflicts(), [], 'no conflicts after swaps');
  r = b.clear('jump', 'foot', 'a'); ok(!r.ok, 'clear refused for the only jump key');
  r = b.clear('whistle', 'foot', 'a'); ok(r.ok && b.codesFor('whistle').length === 0, 'clear an optional action');
  b.resetAction('whistle'); eq(b.codesFor('whistle'), ['KeyZ'], 'reset row');
  b.reset(); eq(b.toJSON().binds, {}, 'reset everything');
  // vehicle inherits foot rebinding
  b.assign('attack', 'KeyV', { slot: 'a' }); ok(b.codesFor('attack', 'vehicle').includes('KeyV'), 'vehicle inherits foot rebinding');
  r = b.check('attack', 'KeyF', { slot: 'a' }); ok(r.conflicts.some((c) => c.context === 'vehicle' && c.action === 'trick'), 'conflict found in an inheriting context');
  // presets keep their own slot B
  b.setPreset('ijkl'); b.assign('attack', 'KeyB', { slot: 'b' }); eq(b.slots('attack').b, 'KeyB', 'IJKL slot B rebound');
  b.setPreset('arrows'); eq(b.slots('attack').b, 'Slash', 'arrows slot B untouched');
}

section('bindings: storage');
{
  store.clear(); _resetLiveBindings();
  const b = getBindings(); b.assign('attack', 'KeyG', { slot: 'a' }); b.setOpt('mouseSens', 1.7); b.setScheme('th'); b.sens.invertY = true;
  ok(store.has('toybox.controls.v1'), 'autosaved to toybox.controls.v1');
  const saved = JSON.parse(store.get('toybox.controls.v1'));
  eq([saved.v, saved.scheme, saved.binds.foot.attack.a, saved.opts.mouseSens, saved.opts.invertY], [BND.CONTROLS_VERSION, 'th', 'KeyG', 1.7, true], 'saved shape');
  ok(!('jump' in (saved.binds.foot || {})), 'only differences are stored');
  const c = loadBindings(); eq([c.scheme, c.slots('attack').a, c.sens.mouse, c.sens.invertY], ['th', 'KeyG', 1.7, true], 'round trip');
  store.set('toybox.controls.v1', '{not json'); eq(loadBindings().toJSON().binds, {}, 'corrupt JSON -> defaults');
  store.set('toybox.controls.v1', JSON.stringify({ v: 1, binds: { foot: { attack: { a: 'Bogus' }, nope: { a: 'KeyQ' } }, moon: {} }, opts: { mouseSens: 'x' } }));
  const d = loadBindings(); eq([d.slots('attack').a, d.sens.mouse], [null, 1], 'unknown codes / actions / contexts dropped');
  store.set('toybox.controls.v1', JSON.stringify({ profile: 'keysIJKL', overrides: { foot: { jump: ['KeyK'] } }, sens: { mouse: 2 } }));
  const e = loadBindings(); eq([e.scheme, e.thPreset, e.slots('jump').a, e.sens.mouse], ['th', 'ijkl', 'KeyK', 2], 'contract-stub shape still loads');
  throwing = true; _resetLiveBindings();
  let threw = false; try { const f = getBindings(); f.assign('cast', 'KeyV', { slot: 'a' }); ok(f.save() === false, 'save reports failure'); ok(loadBindings().slots('cast').a === 'KeyV', 'memory fallback keeps it this session'); } catch (err) { threw = true; }
  ok(!threw, 'throwing localStorage is survived');
  throwing = false; store.clear(); _resetLiveBindings();
}

// ===================================================================== input
const fresh = (o = {}) => { _resetLiveBindings(); store.clear(); _resetGuards(); const b = createBindings(o); const i = new Input(null, { bindings: b }); return i; };
section('input: edges');
for (const fps of [30, 60, 144]) for (const subs of [1, 3, 8]) {
  const inp = fresh(); let seen = 0;
  for (let f = 0; f < 30; f++) {
    if (f === 10) { inp.simulateKey('Space', true); inp.simulateKey('Space', false); } // 5 ms tap entirely between polls
    inp.poll(1 / fps);
    for (let s = 0; s < subs; s++) { if (inp.jump.pressed) seen++; if (s === 0) inp.clearEdges(); }
  }
  eq(seen, 1, `5 ms tap seen once @${fps}fps x${subs}`);
}
{
  const inp = fresh();
  inp.simulateKey('KeyA', true); inp.poll(1 / 60); eq(inp.move.x, -1, 'A = left');
  inp.simulateKey('KeyD', true); inp.poll(1 / 60); eq(inp.move.x, 1, 'A then D = right (last pressed)');
  inp.simulateKey('KeyD', false); inp.poll(1 / 60); eq(inp.move.x, -1, 'release D -> left again');
  inp.simulateKey('KeyW', true); inp.poll(1 / 60); ok(Math.abs(Math.hypot(inp.move.x, inp.move.z) - 1) < 1e-6, 'diagonal normalised');
  inp.simulateBlur(); inp.poll(1 / 60); eq([inp.move.x, inp.move.z], [0, 0], 'blur releases everything');
}
{
  const inp = fresh(); inp.testPointerLock = true;
  inp.simulateMouse(0, true); inp.poll(1 / 60);
  ok(inp.spin.pressed && !inp.attack.pressed && !inp.action.pressed, 'LMB = spin, never attack or interact');
  inp.clearEdges(); inp.simulateMouse(0, false); inp.poll(1 / 60); inp.clearEdges();
  inp.simulateMouse(2, true); inp.poll(1 / 60); ok(inp.attack.pressed && !inp.spin.pressed && !inp.action.pressed, 'RMB = attack only');
  inp.clearEdges(); inp.simulateMouse(2, false); inp.poll(1 / 60);
  inp.simulateKey('KeyE', true); inp.poll(1 / 60); ok(inp.dive.pressed && !inp.action.pressed && divePressed(inp), 'E = dive only'); inp.simulateKey('KeyE', false); inp.poll(1 / 60); inp.clearEdges();
  inp.simulateKey('KeyQ', true); inp.poll(1 / 60); ok(inp.action.pressed && !inp.dive.pressed && !inp.attack.pressed, 'Q = interact only');
  ok(consumePress(inp, 'action') && !consumePress(inp, 'action'), 'consumePress once per press');
  inp.simulateKey('KeyQ', false); inp.poll(1 / 60); inp.clearEdges();
  inp.simulateKey('Slash', true); inp.poll(1 / 60); ok(inp.attack.pressed && !inp.action.pressed, '/ = attack');
  inp.simulateKey('Slash', false); inp.clearEdges();
  inp.simulateKey('Enter', true); inp.poll(1 / 60); ok(inp.action.pressed, 'Enter = interact (two hands)');
  eq(inp.family, 'th', 'the right-hand cluster switches prompts to two hands');
}
{
  const inp = fresh(); let fired = 0;
  inp.simulateKey('KeyR', true);
  for (let f = 0; f < 60; f++) { inp.poll(1 / 60); if (inp.respawn.pressed) fired++; inp.clearEdges(); if (f === 20) ok(inp.respawn.progress > 0.4 && inp.respawn.progress < 0.7, 'retry ring progress ' + inp.respawn.progress.toFixed(2)); }
  eq(fired, 1, 'hold R 0.6 s retries once');
  inp.simulateKey('KeyR', false); inp.poll(1 / 60); inp.clearEdges();
  inp.simulateKey('KeyR', true); for (let f = 0; f < 10; f++) { inp.poll(1 / 60); if (inp.respawn.pressed) fired++; inp.clearEdges(); } inp.simulateKey('KeyR', false); inp.poll(1 / 60);
  eq(fired, 1, 'a short R tap does not retry');
  inp.instantRetry = true; inp.simulateKey('KeyR', true); inp.poll(1 / 60); ok(inp.respawn.pressed, 'instant retry levels fire on press');
}
{
  const inp = fresh(); let swaps = 0, drops = 0;
  const run = (n) => { for (let f = 0; f < n; f++) { inp.poll(1 / 60); if (inp.swap.pressed) swaps++; if (inp.drop.pressed) drops++; inp.clearEdges(); } };
  const hold = (n) => { inp.simulateKey('KeyC', true); run(n); inp.simulateKey('KeyC', false); run(2); }; let asked = 0, may = true; inp.onChangeClothes = () => { asked++; return may; };
  hold(8); eq([swaps, drops, asked], [1, 0, 0], 'C tap = change gear');
  hold(60); eq([swaps, drops, asked], [1, 0, 1], 'C hold = change clothes, once, and the gear stays');
  may = false; hold(40); eq([swaps, drops, asked], [2, 0, 2], 'with nothing to change into, letting go changes gear');
  inp.simulateKey('Digit0', true); run(3); inp.simulateKey('Digit0', false); run(2); eq([swaps, drops], [2, 1], '0 = drop');
}
{ // a controller has one button for Interact and the dive: what Interact uses up is no dive
  const pad = { index: 0, id: 'pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  const inp = fresh(); inp._readPad = () => pad; inp.poll(1 / 60); inp.clearEdges(); pad.buttons[1] = { pressed: true, value: 1 }; inp.poll(1 / 60);
  ok(inp.action.pressed && divePressed(inp), 'pad B = both'); consumePress(inp, 'action'); ok(!divePressed(inp), 'used by a lever, it is no dive as well');
  const rec = fresh(); rec._applyFed([0, 0, 4, 0, 0, 4, -1, 0, 0, 0, 0, 0, 2]); ok(rec.action.pressed && divePressed(rec), 'a recording from before still dives on its Interact press');
}
{
  const inp = fresh(); const rates = [];
  inp.simulateKey('ArrowRight', true); for (let f = 0; f < 40; f++) { inp.poll(1 / 60); rates.push(inp.lookKeys.yawRate); }
  ok(rates[1] > 0.85 && rates[1] < 1.1, 'orbit starts slow ' + rates[1].toFixed(2));
  ok(Math.abs(rates[30] - 2.6) < 0.01, 'orbit ramps to 2.6 rad/s ' + rates[30].toFixed(2));
  ok(inp.look.dx > 0, 'orbit keys folded into legacy look (dx > 0 = turn right)');
  inp.simulateKey('ArrowRight', false); let n = 0; for (; n < 20; n++) { inp.poll(1 / 60); if (inp.lookKeys.yawRate === 0) break; }
  ok(n <= 5, `release stops within 0.08 s (${n} frames)`);
  inp.bindings.sens.invertX = true; inp.simulateKey('ArrowRight', true); inp.poll(1 / 60); ok(inp.lookKeys.yawRate < 0, 'invert X');
  inp.simulateKey('ArrowRight', false);
  inp.foldKeys = false; inp.simulateKey('ArrowLeft', true); inp.poll(1 / 60); ok(inp.look.dx === 0 && inp.lookKeys.yawRate !== 0, 'foldKeys=false keeps keys out of legacy look');
}
{
  const inp = fresh(); inp.player = { mounted: {}, state: 'mounted' };
  inp.poll(1 / 60); eq(inp.context, 'vehicle', 'context follows the hero (vehicle)');
  inp.simulateKey('KeyF', true); inp.poll(1 / 60); ok(inp.trick.pressed, 'vehicle: F = trick (mirrored into cast for legacy rides)');
  inp.simulateKey('KeyF', false); inp.clearEdges();
  inp.player = { state: 'swim' }; inp.poll(1 / 60); eq(inp.context, 'swim', 'context swim');
  inp.player = { state: 'ladder' }; inp.poll(1 / 60); eq(inp.context, 'climb', 'context climb');
  inp.player = { state: 'run' }; inp.poll(1 / 60); eq(inp.context, 'foot', 'context foot');
}
{
  const inp = fresh({ scheme: 'auto' }); inp.testPointerLock = true;
  inp.simulateMouseMove(30, -10); inp.poll(1 / 60); eq([inp.lookMouse.dx, inp.lookMouse.dy], [30, -10], 'mouse look pixels');
  inp.bindings.setOpt('mouseSens', 2); inp.simulateMouseMove(10, 0); inp.poll(1 / 60); eq(inp.lookMouse.dx, 20, 'mouse sensitivity');
  inp.simulateWheel(-120); inp.poll(1 / 60); eq(inp.zoomStep, -1, 'wheel up = zoom in step'); ok(inp.zoom < 0, 'legacy zoom from wheel');
  const th = fresh({ scheme: 'th' }); th.testPointerLock = true; th.simulateMouse(0, true); th.simulateMouseMove(50, 0); th.poll(1 / 60);
  ok(!th.attack.pressed && th.look.dx === 0, 'forced two hands ignores the mouse');
}
{
  // aim: hold for KM family, toggle for two hands
  const inp = fresh(); inp.simulateKey('Period', true); inp.poll(1 / 60); ok(inp.aim.held, 'TH aim on'); inp.simulateKey('Period', false); inp.poll(1 / 60); ok(inp.aim.held, 'TH aim toggles (stays up)');
  inp.simulateKey('Period', true); inp.poll(1 / 60); ok(!inp.aim.held, 'second press lowers');
}
{
  // record / replay of the facade
  const inp = fresh(); inp.simulateKey('KeyW', true); inp.simulateKey('Space', true); inp.poll(1 / 60);
  const snap = inp.snapshot(); const other = fresh(); other.feed(snap); other.poll(1 / 60);
  eq([other.move.z, other.jump.held, other.jump.pressed], [1, true, true], 'snapshot / feed');
}

// ===================================================================== MenuNav
section('menu nav');
const navRun = (fps, holdMs, code = 'KeyS', o = {}) => {
  const keys = createKeyState(null); const nav = createMenuNav({ keys, items: o.items ?? 50, wrap: o.wrap, bindings: null, sound: () => {} });
  nav.focus(o.start ?? 0, { silent: true });
  const dt = 1 / fps; let t = 0, moves = 0; keys.feed(code, true); let up = false;
  for (let f = 0; f < fps * 2; f++) { t += dt * 1000; if (!up && t >= holdMs) { keys.feed(code, false); up = true; } const r = nav.update(dt); if (r.moved) moves++; }
  return { moves, index: nav.index };
};
for (const fps of [30, 60, 144]) {
  eq(navRun(fps, 50).moves, 1, `tap = 1 move @${fps}`);
  const h = navRun(fps, 1000).moves; ok(h >= 6 && h <= 8, `1 s hold = ${h} moves @${fps} (6..8)`);
}
eq(navRun(60, 3000, 'KeyS', { items: 5, start: 0 }).index, 4, 'held repeat stops at the end (no wrap)');
{
  // a tap shorter than a frame (slow machine): pressed and released between two updates still moves exactly once
  const keys = createKeyState(null); const nav = createMenuNav({ keys, items: 10, bindings: null, sound: () => {} }); let confirms = 0;
  const n2 = createMenuNav({ keys, items: 3, bindings: null, onConfirm: () => confirms++, sound: () => {} });
  keys.feed('KeyS', true); keys.feed('KeyS', false); nav.update(0.25); nav.update(0.25); eq(nav.index, 1, 'sub-frame tap moves once at 4 fps');
  keys.feed('Enter', true); keys.feed('Enter', false); n2.update(0.3); eq(confirms, 1, 'sub-frame Enter tap confirms');
}
eq(navRun(60, 50, 'KeyS', { items: 5, start: 4 }).index, 0, 'a tap at the end wraps');
{
  const keys = createKeyState(null); const nav = createMenuNav({ keys, items: 10, bindings: null, sound: () => {} }); nav.focus(5, { silent: true });
  keys.feed('KeyS', true); nav.update(1 / 60); keys.feed('KeyW', true); nav.update(1 / 60); eq(nav.index, 5, 'opposite keys: last pressed wins (down then up)');
  keys.feed('KeyW', false); nav.update(1 / 60); // releasing up: down is held again but already counted
  // open guard
  const k2 = createKeyState(null); let confirms = 0; const n2 = createMenuNav({ keys: k2, items: 3, bindings: null, onConfirm: () => confirms++, sound: () => {} });
  k2.feed('KeyQ', true); n2.open(); for (let f = 0; f < 120; f++) n2.update(1 / 60); eq(confirms, 0, 'key that opened the menu does not confirm while held');
  k2.feed('KeyQ', false); n2.update(1 / 60); k2.feed('KeyQ', true); n2.update(1 / 60); eq(confirms, 1, 'confirm after release');
  k2.feed('KeyQ', false);
  // close guard: Space that closes the menu does not make the hero jump
  const inp = fresh(); const k3 = createKeyState(null); const n3 = createMenuNav({ keys: k3, items: 3, bindings: null, sound: () => {} }); n3.open();
  for (let f = 0; f < 10; f++) { n3.update(1 / 60); inp.poll(1 / 60); inp.clearEdges(); }
  k3.feed('Space', true); inp.simulateKey('Space', true); n3.update(1 / 60); n3.close(); inp.poll(1 / 60);
  ok(!inp.jump.pressed && !inp.jump.held, 'Space that closed a menu is swallowed for gameplay');
  inp.simulateKey('Space', false); k3.feed('Space', false); inp.poll(1 / 60); inp.clearEdges(); inp.simulateKey('Space', true); inp.poll(1 / 60); ok(inp.jump.pressed, 'next Space jumps');
  // modal menu open: play input neutral
  const i2 = fresh(); setMenuOpen('qa', true); i2.simulateKey('KeyW', true); i2.poll(1 / 60); eq(i2.move.z, 0, 'modal menu: hero input neutral'); setMenuOpen('qa', false); i2.poll(1 / 60); eq(i2.move.z, 1, 'menu closed: input back');
}

// ===================================================================== glyphs
section('glyphs');
{
  _resetLiveBindings(); store.clear(); const b = createBindings(); G.setGlyphBindings(b);
  G.setFamily('km'); eq([G.glyph('attack'), G.glyph('action'), G.glyph('dive'), G.glyph('jump')], ['RMB', 'Q', 'E', 'Space'], 'KM glyphs');
  G.setFamily('th'); eq([G.glyph('attack'), G.glyph('action'), G.glyph('lookLeft')], ['/', 'Enter', '←'], 'TH glyphs');
  b.setPreset('ijkl'); eq(G.glyph('attack'), 'H', 'IJKL glyph follows preset');
  b.assign('attack', 'KeyG', { slot: 'b' }); eq(G.glyph('attack'), 'G', 'glyph follows rebinding');
  G.setFamily('pad'); eq(G.glyph('jump'), 'A', 'pad glyph');
  G.setFamily('km'); ok(/tb-key/.test(G.glyphText('{action} Talk')) && G.glyphText('{action} Talk', { html: false }) === '[Q] Talk', 'glyphText tokens');
  eq(G.glyphText('{vehicle:action} Get out', { html: false }), '[Q] Get out', 'context tokens');
  eq(G.glyphText('cost {gold} coins', { html: false }), 'cost {gold} coins', 'unknown tokens left alone');
}

const total = pass + fail;
finish({ name: 'v1_controls', status: fail ? 'FAIL' : 'PASS', summary: `${pass}/${total} checks pass`, metrics: { pass, fail }, offenders: fails });
