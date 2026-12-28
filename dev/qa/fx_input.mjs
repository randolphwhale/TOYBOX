// Fix round FX-input. User report: "continually running to the right without my pressing anything". Every way a key / button could
// stay "held" after the player let go, reproduced, and the hero (or the input facade) checked to come to rest.
//
// Part 1, headless sims (node): a phase-correct fake window (capture listeners run before bubble ones, stopPropagation /
// stopImmediatePropagation honoured, like a browser) drives the real play/Input.js, input/MenuNav.js key states and a real World.
//   panelKeyup   D held, a modal panel opens and eats keyups on window capture (PauseOverlay, kit_combat, workshop, cards ... do),
//                D let go inside it, panel closes                                  -> move.x 0, hero at rest (World sim)
//   textKeyup    D held, focus moves to a text field, D let go there              -> move.x 0
//   metaMac      Meta down, D down, D let go (macOS sends no keyup), Meta up      -> D released
//   metaWatchdog Meta + D, D's keyup never comes, Meta stays down                  -> D released by the watchdog (no auto-repeat)
//   lostShift    Shift keyup lost (alt-tab); next key event has shiftKey false     -> Shift (crouch) released
//   mouseOutside RMB aim held, its mouseup lost (released outside / lock lost)     -> aim released on the next mouse event
//   blur / hidden / unlock / ctxMenu / menuOpen / playRestart: release-all paths
//   swallowDead  a swallowed key (closed a menu) whose keyup was lost to a blur   -> the key works again
//   menuKeys     a MenuNav key state fed by a panel that stopped listening         -> physical keyup still clears it
//   repeatHeld   auto-repeat keydowns never double a press / never resurrect a released key
// Part 2, real build (puppeteer, 1280x720): the same scenarios with real DOM events against the running game, plus the editor ->
// play -> editor switch, the real Pause menu (which eats keyups) and a held D through pause / resume.
// Usage: node dev/qa/fx_input.mjs [--json] [--no-browser] [--dist /tmp/fx_input/dist] [--build] [--src <alt src root>] [--v]
import { finish, flag, opt, log, table, sleep, ROOT, silence } from './lib.mjs';
import path from 'path';
import fs from 'fs';

const SRC = path.resolve(opt('src', path.join(ROOT, 'src')));
const V = flag('v');
const rows = []; const fails = [];
const rec = (part, name, ok, why = '') => { rows.push({ part, scenario: name, result: ok ? 'ok' : 'STUCK' }); if (!ok) fails.push(`${part}/${name}${why ? ': ' + why : ''}`); if (V) log(`  ${ok ? 'ok   ' : 'STUCK'} ${part}/${name} ${why}`); return ok; };

// ------------------------------------------------------------------ fake browser event model (node)
class FakeTarget {
  constructor(name) { this.name = name; this.L = []; }
  addEventListener(type, fn, opt) { const capture = opt === true || !!opt?.capture; if (this.L.some((l) => l.type === type && l.fn === fn && l.capture === capture)) return; this.L.push({ type, fn, capture }); }
  removeEventListener(type, fn, opt) { const capture = opt === true || !!opt?.capture; this.L = this.L.filter((l) => !(l.type === type && l.fn === fn && l.capture === capture)); }
  // window-level dispatch: capture listeners, then (unless stopped) bubble listeners
  dispatch(type, props = {}) {
    let stop = false, stopNow = false, prevented = false;
    const ev = { type, target: null, repeat: false, shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, ...props,
      stopPropagation() { stop = true; }, stopImmediatePropagation() { stop = true; stopNow = true; }, preventDefault() { prevented = true; }, get defaultPrevented() { return prevented; } };
    for (const phase of [true, false]) {
      for (const l of [...this.L]) { if (l.type !== type || l.capture !== phase) continue; if (stopNow) break; try { l.fn(ev); } catch (e) { log('listener error ' + e.stack); } }
      if (stop) break;
    }
    return ev;
  }
}
const win = new FakeTarget('window'); const doc = new FakeTarget('document'); doc.hidden = false; doc.pointerLockElement = null;
globalThis.window = win; // play/Input.js (old and new) listens on `window` when there is one
const store = new Map(); globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
const imp = (p) => import(path.join(SRC, p));
const KS = await imp('input/keyState.js').catch(() => null); // missing before the fix
if (KS) KS.installKeyState(win, doc);
const { Input } = await imp('play/Input.js');
const { createKeyState } = await imp('input/MenuNav.js');
const KG = await imp('input/keyGuard.js');
const UI = await imp('input/uiStack.js');
const key = (code, down, extra = {}) => win.dispatch(down ? 'keydown' : 'keyup', { code, ...extra });
const panel = () => { const eat = (e) => e.stopImmediatePropagation(); win.addEventListener('keydown', eat, true); win.addEventListener('keyup', eat, true); const m = UI.openModal('qa-panel', { pointer: false }); return () => { win.removeEventListener('keydown', eat, true); win.removeEventListener('keyup', eat, true); m.close(); }; };
const blurAll = () => { win.dispatch('blur'); };
const fresh = () => { blurAll(); KG._resetGuards?.(); const i = new Input(null); i.poll(1 / 60); return i; };
const p = (i, n = 2) => { for (let k = 0; k < n; k++) { i.poll(1 / 60); i.clearEdges(); } return i; };

async function sims() {
  let i;
  // panel that eats keyups on window capture
  i = fresh(); key('KeyD', true); p(i); const ran = i.move.x === 1;
  let close = panel(); p(i); key('KeyD', false); close(); p(i);
  rec('sim', 'panelKeyup', ran && i.move.x === 0, `ran=${ran} move.x=${i.move.x}`); i.dispose();
  // same, but the key was pressed again inside the panel and is still held when it closes: walks (physical truth), no jump edge
  i = fresh(); close = panel(); key('KeyD', true); key('Space', true); close(); i.poll(1 / 60);
  rec('sim', 'heldThroughClose', i.move.x === 1 && !i.jump.pressed, `move.x=${i.move.x} jump.pressed=${i.jump.pressed}`); key('KeyD', false); key('Space', false); i.dispose();
  // text field keyup
  i = fresh(); key('KeyD', true); p(i); key('KeyD', false, { target: { tagName: 'INPUT' } }); p(i);
  rec('sim', 'textKeyup', i.move.x === 0, `move.x=${i.move.x}`); i.dispose();
  // macOS: Meta + D, D's keyup never sent, Meta up
  i = fresh(); key('MetaLeft', true, { metaKey: true }); key('KeyD', true, { metaKey: true }); p(i); key('MetaLeft', false); p(i);
  rec('sim', 'metaMac', i.move.x === 0, `move.x=${i.move.x}`); i.dispose();
  // D held, then Meta pressed (Cmd+Tab style), D released under Meta (lost), Meta up
  i = fresh(); key('KeyD', true); key('MetaLeft', true, { metaKey: true }); p(i); key('MetaLeft', false); p(i);
  rec('sim', 'metaAfter', i.move.x === 0, `move.x=${i.move.x}`); i.dispose();
  // watchdog: Meta stays down, no auto-repeat refresh
  i = fresh(); key('MetaLeft', true, { metaKey: true }); key('KeyD', true, { metaKey: true }); await sleep(900); p(i);
  rec('sim', 'metaWatchdog', i.move.x === 0, `move.x=${i.move.x}`); key('MetaLeft', false); i.dispose();
  // a really held key under Meta keeps refreshing (auto-repeat) and is NOT dropped by the watchdog
  i = fresh(); key('MetaLeft', true, { metaKey: true }); key('KeyD', true, { metaKey: true });
  for (let k = 0; k < 12; k++) { await sleep(70); key('KeyD', true, { metaKey: true, repeat: true }); } p(i);
  rec('sim', 'metaRepeatKept', i.move.x === 1, `move.x=${i.move.x}`); key('KeyD', false, { metaKey: true }); key('MetaLeft', false); i.dispose();
  // lost Shift keyup
  i = fresh(); key('ShiftLeft', true, { shiftKey: true }); p(i); const sh = i.crouch.held; key('KeyW', true); p(i);
  rec('sim', 'lostShift', sh && !i.crouch.held && i.move.z === 1, `crouchBefore=${sh} crouch=${i.crouch.held}`); key('KeyW', false); i.dispose();
  // Shift really held while the mouse moves: a move that does not know of it yet, or a browser that never says so, must not make him stand up
  i = fresh(); key('KeyW', true); key('ShiftLeft', true, { shiftKey: true }); win.dispatch('mousemove', { movementX: 4, movementY: 0, buttons: 0 }); p(i);
  rec('sim', 'shiftThenMouse', i.crouch.held, `crouch=${i.crouch.held}`);
  await sleep(200); win.dispatch('mousemove', { movementX: 4, movementY: 0, buttons: 0 }); p(i); const gone = !i.crouch.held; key('ShiftLeft', true, { shiftKey: true, repeat: true }); i.poll(1 / 60); const edge = i.crouch.pressed; win.dispatch('mousemove', { movementX: 4, movementY: 0, buttons: 0 }); p(i);
  rec('sim', 'shiftStillRepeating', gone && i.crouch.held && !edge, `lost=${gone} crouch=${i.crouch.held} edge=${edge}`); key('ShiftLeft', false); p(i); rec('sim', 'shiftLetGo', !i.crouch.held); key('KeyW', false); i.dispose();
  // mouse button released outside the window
  i = fresh(); i.testPointerLock = true; i._onMouseDown({ button: 2, buttons: 2, preventDefault() {} }); p(i); const aimed = i.aim.held;
  i._onMouseMove({ movementX: 1, movementY: 0, buttons: 0 }); p(i);
  rec('sim', 'mouseOutside', aimed && !i.aim.held, `aimBefore=${aimed} aim=${i.aim.held}`); i.dispose();
  // Chromium 151 cursor warps recorded on a plain locked canvas and the
  // playable HTML. Real movement, an ordinary lost mouseup, focus loss
  // and a fresh lock at a different position must remain independent.
  i=fresh();
  const canvas={ownerDocument:doc};
  Object.defineProperty(i,'pointerLocked',{get:()=>doc.pointerLockElement===canvas});
  const lock=on=>{doc.pointerLockElement=on?canvas:null;doc.dispatch('pointerlockchange');i._skipMove=on};
  const motion=(x,y,b=0,shift=false,cx=460,cy=250)=>win.dispatch('mousemove',{
    target:canvas,buttons:b,clientX:cx,clientY:cy,movementX:x,movementY:y,shiftKey:shift
  });
  const checkMove=(name,x,y,aim,shift)=>{
    i.poll(1/60);const got=[i.lookMouse.dx,i.lookMouse.dy,i.aim.held,i.crouch.held];
    rec('sim',name,got.every((v,k)=>v===[x,y,aim,shift][k]),'got '+got.join(','));
    i.clearEdges();
  };
  lock(true);key('ShiftLeft',true,{shiftKey:true});
  i._onMouseDown({button:2,buttons:2});motion(-460,-250);motion(0,0);motion(-460,-250);
  checkMove('lockedClick',0,0,true,true);
  motion(465,252,2,true);motion(-465,-252);
  checkMove('cursorReturn',5,2,true,true);
  i._onMouseDown({button:0,buttons:3});motion(-465,-252);motion(472,254,3,true);motion(-472,-254);
  checkMove('cursorTwoButtons',7,2,true,true);rec('sim','cursorRetainsAttack',i.attack.held);
  win.dispatch('mouseup',{button:0,buttons:2});motion(-472,-254);
  checkMove('cursorOneRelease',0,0,true,true);rec('sim','cursorDropsAttack',!i.attack.held);
  motion(-16,19,2,true);checkMove('ordinaryDrag',-16,19,true,true);
  await sleep(200); // in the first moment a mouse event is not believed about Shift
  motion(6,-4);checkMove('missingMouseAndModifierUp',6,-4,false,false);
  motion(-460,-250);motion(206,124);
  checkMove('unpairedFastDrag',206,124,false,false);
  i._onMouseDown({button:2,buttons:2});motion(417,299,2);
  win.dispatch('blur');checkMove('blurDuringMove',0,0,false,false);
  i._onMouseDown({button:2,buttons:2});motion(-460,-250);lock(false);
  checkMove('unlockDuringAim',0,0,false,false);
  lock(true);motion(-141,-116,0,false,141,116);motion(144,115,0,false,141,116);motion(-144,-115,0,false,141,116);
  checkMove('relockNewAnchor',3,-1,false,false);
  lock(false);lock(true);motion(9,11,0,false,141,116);
  checkMove('firstRelativeMove',9,11,false,false);
  lock(false);i.dispose();
  // release-all paths
  const relCase = async (name, fire) => { const j = fresh(); key('KeyD', true); p(j); await fire(j); p(j); rec('sim', name, j.move.x === 0, `move.x=${j.move.x}`); j.dispose(); };
  await relCase('blur', () => win.dispatch('blur'));
  await relCase('hidden', () => { doc.hidden = true; doc.dispatch('visibilitychange'); doc.hidden = false; });
  await relCase('unlock', () => { doc.pointerLockElement = null; doc.dispatch('pointerlockchange'); });
  await relCase('ctxMenu', () => win.dispatch('contextmenu'));
  await relCase('menuOpen', () => { KG.setMenuOpen('qa-menu', true); const eat = (e) => e.stopImmediatePropagation(); win.addEventListener('keyup', eat, true); key('KeyD', false); win.removeEventListener('keyup', eat, true); KG.setMenuOpen('qa-menu', false); }); // a MenuNav menu eats the keyup
  await relCase('focusWithoutBlur', () => win.dispatch('focus'));
  // Only an established, uninterrupted auto-repeat stream can time out. A second
  // key often takes over OS repeat, so running diagonally must stay possible.
  const repeat = (code) => { for (let n = 0; n < 3; n++) key(code, true, { repeat: true }); };
  i = fresh(); key('KeyD', true); repeat('KeyD'); KS.sweep(performance.now() + 3000); p(i);
  rec('sim', 'lostOrdinaryUp', i.move.x === 0); i.dispose();
  i = fresh(); key('KeyW', true); repeat('KeyW'); key('KeyD', true); key('KeyD', false);
  KS.sweep(performance.now() + 3000); p(i); rec('sim', 'interruptRepeat', i.move.z === 1); i.dispose();
  i = fresh(); key('KeyD', true); KS.sweep(performance.now() + 60000); p(i);
  rec('sim', 'noRepeatHeld', i.move.x === 1); i.dispose();
  // A gamepad already off-centre at connection must not override the keyboard.
  const pad = { axes: [1, 0, 0, 0], buttons: [] };
  i = fresh(); i._readPad = () => pad; p(i); const atRest = !i.move.x;
  pad.axes[0] = 0; p(i); pad.axes[0] = 1; p(i); const stick = i.move.x === 1;
  key('KeyA', true); p(i); const left = i.move.x === -1; key('KeyA', false); p(i);
  rec('sim', 'padNeutral', atRest && stick && left && !i.move.x); i.dispose();
  // A reset must drop the polled frame and pending presses as well as the live map.
  i = fresh(); key('KeyD', true); i.poll(); key('Space', true); blurAll();
  const clear = !i.move.x && !i.moveTap.x; i.poll();
  rec('sim', 'clearLatched', clear && !i.jump.pressed && !i.jump.held); i.dispose();
  // a game-canvas contextmenu (prevented: right-click aim) must NOT release
  i = fresh(); key('KeyD', true); win.addEventListener('contextmenu', (e) => e.preventDefault(), true); win.dispatch('contextmenu'); p(i);
  rec('sim', 'ctxMenuPrevented', i.move.x === 1, `move.x=${i.move.x}`); key('KeyD', false); i.dispose();
  // swallowed key, keyup lost to a blur -> must work again
  i = fresh(); key('Space', true); KG.swallowKeys(['Space']); win.dispatch('blur'); key('Space', true); i.poll(1 / 60);
  rec('sim', 'swallowDead', i.jump.pressed || i.jump.held, `jump=${JSON.stringify(i.jump)}`); key('Space', false); i.dispose();
  // MenuNav manual key state (a panel feeds it from its own handler, then stops listening)
  { const ks = createKeyState(null); ks.feed('ArrowDown', true); key('ArrowDown', true); key('ArrowDown', false); rec('sim', 'menuKeysUp', !ks.down.has('ArrowDown'), [...ks.down].join()); ks.feed('ArrowLeft', true); win.dispatch('blur'); rec('sim', 'menuKeysBlur', !ks.down.has('ArrowLeft')); ks.dispose(); }
  // auto-repeat: never resurrects a key released by force
  i = fresh(); key('KeyD', true); win.dispatch('blur'); key('KeyD', true, { repeat: true }); p(i);
  rec('sim', 'repeatNoResurrect', i.move.x === 0, `move.x=${i.move.x}`); key('KeyD', false); i.dispose();
  // IME composition keydown is not a press
  i = fresh(); key('KeyD', true, { isComposing: true, keyCode: 229 }); p(i);
  rec('sim', 'imeNoPress', i.move.x === 0, `move.x=${i.move.x}`); key('KeyD', false); i.dispose();
}

// a real World: the hero runs right, the stuck scenario happens, the hero must come to rest
async function worldSim() {
  const s = silence(); let E, makeWorld;
  try { ({ makeWorld } = await import('./lib.mjs')); } finally { s.restore(); }
  const lvl = { version: 1, name: 'fx-input', settings: { killY: -30, timeLimit: 0 }, parts: [
    { id: 'g', type: 'ground_slab', pos: [0, 0, 0], scale: [40, 1, 40], props: {} }, { id: 's', type: 'start', pos: [0, 1, 0], yaw: 0, props: {} }] };
  const scen = {
    deathLostUp: async (w, step) => { w.player.kill('fall'); step(100); },
    retryLostUp: async (w, step) => { w.input.instantRetry = true; key('KeyR', true); step(2); key('KeyR', false); },
    restartLostUp: async (w) => { w.restart(); },
    panelKeyup: async () => { const c = panel(); key('KeyD', false); c(); },
    metaMac: async () => { key('MetaLeft', true, { metaKey: true }); key('MetaLeft', false); },
    textKeyup: async () => { key('KeyD', false, { target: { tagName: 'TEXTAREA' } }); },
  };
  for (const [name, fire] of Object.entries(scen)) {
    blurAll(); KG._resetGuards?.();
    let w; const q = silence(); try { w = await makeWorld(lvl); } finally { q.restore(); }
    const P = w.ctx.player || w.player; const step = (n) => { for (let k = 0; k < n; k++) w.update(1 / 60); };
    step(30); key('KeyD', true); step(40); const x0 = P.pos.x, z0 = P.pos.z;
    await fire(w, step); step(60); const a = [P.pos.x, P.pos.z]; step(60); const b = [P.pos.x, P.pos.z];
    const ran = Math.hypot(a[0] - x0, a[1] - z0) > 0.3 || Math.abs(x0) > 0.3; const drift = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const rested = !P.dead && !w.input.move.x && drift < 0.05;
    key('KeyD', true, {repeat: true}); step(3); const stale = w.input.move.x;
    key('KeyD', false); key('KeyD', true); step(10);
    rec('world', name, ran && rested && !stale && w.input.move.x === 1, `ran=${ran} drift over 1 s=${drift.toFixed(2)} m`);
    try { w.dispose?.(); } catch (e) {} key('KeyD', false);
  }
}

// ------------------------------------------------------------------ real build
async function browser() {
  const { ensureDist, puppeteer, serve } = await import('./lib.mjs');
  const DIST = ensureDist({ rebuild: flag('build') });
  const pp = await puppeteer(); const { srv, url } = serve(DIST);
  const b = await pp.launch({ headless: 'shell', args: ['--webgl-antialiasing-mode=none', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1280, height: 720 });
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message.slice(0, 160)));
  try {
    await pg.goto(url + '?notitle', { waitUntil: 'load' }); await pg.waitForFunction(() => !!window.app?.editor, { timeout: 60000 }); await sleep(600);
    await pg.keyboard.press('Escape'); await pg.evaluate(() => document.querySelectorAll('button').forEach((x) => { if (/Got it/.test(x.textContent)) x.click(); }));
    const LVL = { version: 1, name: 'fx-input', settings: { killY: -30, timeLimit: 0, sky: 'day' }, parts: [
      { id: 'g', type: 'ground_slab', pos: [0, 0, 0], scale: [40, 1, 40], props: {} }, { id: 's', type: 'start', pos: [0, 1, 0], yaw: 0, props: {} }] };
    const ev = (fn, ...a) => pg.evaluate(fn, ...a);
    const play = async () => { await ev((l) => { if (app.mode === 'play') app.leavePlay(); app.editor.replaceLevel(l, 'qa'); app.enterPlay(); }, LVL); await pg.waitForFunction(() => app.mode === 'play' && !!app.world?.ctx?.player, { timeout: 30000 }); await sleep(600); };
    // synthetic DOM key events (so a keyup can be "lost" on purpose), dispatched at the focused element like the browser does
    await pg.evaluateOnNewDocument(() => {});
    const K = (code, type, extra = {}) => ev((c, t, x) => { const tgt = (x.toInput && document.querySelector('#fxq-field')) || document.activeElement || document.body; delete x.toInput; tgt.dispatchEvent(new KeyboardEvent(t, { code: c, key: c, bubbles: true, cancelable: true, ...x })); }, code, type, extra);
    // Slow software renderers can take more than a second per frame. Advance
    // the real World for the requested interval instead of timing JS delivery.
    const advance = (n) => ev((n) => { for (let i = 0; i < n; i++) app.world.update(1 / 60); }, n);
    const pos = () => ev(() => { const p = app.world.ctx.player; return [p.pos.x, p.pos.z, app.world.input.move.x]; });
    const rest = async (name, before) => {
      await advance(30); const a = await pos(); await advance(42); const c = await pos();
      const drift = Math.hypot(c[0] - a[0], c[1] - a[1]);
      rec('browser', name, drift < 0.05 && c[2] === 0, `drift ${drift.toFixed(2)} m in 0.7 s, move.x=${c[2]}${before ? ' ' + before : ''}`);
      await K('KeyD', 'keyup'); await ev(() => { window.__tbKeys?.releaseAll?.('qa'); });
    };
    const runRight = async () => { await K('KeyD', 'keydown'); await advance(12); const p0 = await pos(); return p0[2] === 1 ? '' : '(never ran: move.x=' + p0[2] + ')'; };
    const resume = async () => { await ev(() => { if (app.pause?.visible) app.resume(); }); await sleep(150); await ev(() => { if (app.pause?.visible) app.pause.hide?.(); window.__tbUi.closeAll?.(); }); };

    await play();
    // Deliberately omit keyup between the fatal movement and the new life.
    const deathRun = await runRight();
    await ev(() => app.world.player.kill('fall'));
    await advance(100); await pg.waitForFunction(() => !app.world.player.dead);
    await K('KeyD', 'keydown', {repeat: true});
    await rest('deathLostUp', deathRun);
    // 1. the real Pause menu eats the keyup (PauseOverlay stops WASD on window capture)
    let r = await runRight(); await ev(() => app.pauseGame()); await sleep(200); await K('KeyD', 'keyup'); await sleep(100); await resume();
    await rest('pauseEatsKeyup', r);
    // 2. any modal panel that stops keyups on window capture
    r = await runRight(); await ev(() => { const eat = (e) => e.stopImmediatePropagation(); addEventListener('keyup', eat, true); const m = window.__tbUi.openModal('fxq', { pointer: false }); window.__fxq = () => { removeEventListener('keyup', eat, true); m.close(); }; });
    await K('KeyD', 'keyup'); await ev(() => window.__fxq()); await rest('panelEatsKeyup', r);
    // 3. keyup lands in a text field
    await ev(() => { const f = document.createElement('input'); f.id = 'fxq-field'; f.style.cssText = 'position:fixed;left:0;top:0;width:40px;opacity:0.01'; document.body.append(f); });
    r = await runRight(); await K('KeyD', 'keyup', { toInput: true }); await rest('textFieldKeyup', r); await ev(() => document.querySelector('#fxq-field')?.remove());
    // 4. macOS Meta: D's keyup is never delivered
    r = await runRight(); await K('MetaLeft', 'keydown', { metaKey: true }); await K('MetaLeft', 'keyup'); await rest('metaSwallowsKeyup', r);
    // 5. Meta held + watchdog
    await K('MetaLeft', 'keydown', { metaKey: true }); await K('KeyD', 'keydown', { metaKey: true }); await sleep(950);
    { const c = await pos(); rec('browser', 'metaWatchdog', c[2] === 0, `move.x=${c[2]}`); } await K('MetaLeft', 'keyup');
    // 6. focus loss / tab hidden / native context menu
    r = await runRight(); await ev(() => window.dispatchEvent(new Event('blur'))); await sleep(100); await resume(); await rest('blur', r);
    r = await runRight(); await ev(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden; }); await rest('hidden', r);
    r = await runRight(); await ev(() => document.body.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))); await rest('contextMenu', r);
    // 7. lost Shift keyup
    await K('ShiftLeft', 'keydown', { shiftKey: true }); await advance(7); const shBefore = await ev(() => app.world.input.crouch.held);
    await ev(() => document.body.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, shiftKey: false }))); await advance(7);
    rec('browser', 'stationaryShift', await ev(() => app.world.input.crouch.held), 'Stationary compositor event cleared Shift');
    await ev(() => document.body.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, shiftKey: false, movementX: 2 }))); await advance(7);
    { const sh = await ev(() => app.world.input.crouch.held); rec('browser', 'lostShift', shBefore && !sh, `crouch before=${shBefore} after=${sh}`); }
    await ev(() => window.__tbKeys?.releaseAll?.('qa'));
    // 8. RMB released outside the window
    await ev(() => { const i = app.world.input; i.testPointerLock = true; app.renderer.domElement.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 2, buttons: 2 })); }); await advance(7);
    const aimB = await ev(() => app.world.input.aim.held);
    await ev(() => window.dispatchEvent(new MouseEvent('mousemove', { buttons: 0, movementX: 2 }))); await advance(7);
    { const a = await ev(() => app.world.input.aim.held); rec('browser', 'rmbOutside', aimB && !a, `aim before=${aimB} after=${a}`); } await ev(() => { app.world.input.testPointerLock = false; });
    // 9. play -> editor with D held, D let go in the editor, back to play
    r = await runRight(); await ev(() => app.leavePlay()); await sleep(300); await K('KeyD', 'keyup');
    await ev(() => app.enterPlay()); await pg.waitForFunction(() => app.mode === 'play' && !!app.world?.ctx?.player, { timeout: 30000 }); await sleep(500); await rest('editorRoundTrip', r);
    // 10. D held in the editor, play starts (the old D must not walk), D let go
    await ev(() => app.leavePlay()); await sleep(300); await K('KeyD', 'keydown'); await ev(() => app.enterPlay()); await pg.waitForFunction(() => app.mode === 'play' && !!app.world?.ctx?.player, { timeout: 30000 }); await sleep(500);
    await rest('heldFromEditor', '');
    // 11. pause menu key state: arrow held into a resume, released outside the menu -> next pause nav must work
    await ev(() => app.pauseGame()); await sleep(250); await K('ArrowDown', 'keydown'); await sleep(60); await resume(); await K('ArrowDown', 'keyup'); await sleep(60);
    { const stuck = await ev(() => !!app.pause?.navKeys?.down?.has?.('ArrowDown')); rec('browser', 'pauseNavKeys', !stuck, `ArrowDown still down in the pause menu's key state: ${stuck}`); }
    // 12b. editor fly camera: W held in the editor, play starts, W let go in play, back to the editor -> the camera must not fly on
    await ev(() => { if (app.mode === 'play') app.leavePlay(); }); await sleep(400); await ev(() => { document.activeElement?.blur?.(); }); await K('KeyW', 'keydown'); await sleep(100);
    const camHeld = await ev(() => !!app.editor?.cam?.keys?.has?.('KeyW'));
    await ev(() => app.enterPlay()); await pg.waitForFunction(() => app.mode === 'play' && !!app.world?.ctx?.player, { timeout: 30000 }); await sleep(300); await K('KeyW', 'keyup'); await ev(() => app.leavePlay()); await sleep(400);
    { const st = await ev(() => !!app.editor?.cam?.keys?.has?.('KeyW')); rec('browser', 'editorCamKeys', camHeld && !st, `held in editor=${camHeld}, still flying after play=${st}`); }
    // 12. a real held D (trusted key events, auto-repeat) through the real Pause menu: Esc-free path (P), resume with the button
    await play(); await pg.keyboard.down('KeyD'); await advance(12); const ranT = (await pos())[2] === 1;
    await ev(() => app.pauseGame()); await sleep(250); await pg.keyboard.up('KeyD'); await sleep(100); await resume(); await rest('trustedPause', ranT ? '' : '(never ran)');
    if (errs.length) log('page errors: ' + errs.slice(0, 3).join(' | '));
    if (flag('shot')) await pg.screenshot({ path: opt('out', 'rest.png') });
  } finally { await b.close(); srv.close(); }
}

await sims();
await worldSim();
if (!flag('no-browser')) await browser();
if (!flag('json')) log(table(rows, ['part', 'scenario', 'result']));
const n = rows.length, bad = fails.length;
finish({ name: 'fx_input', status: bad ? 'FAIL' : 'PASS', summary: `${n - bad}/${n} stuck-input scenarios come to rest`, metrics: { scenarios: n, stuck: bad }, offenders: fails });
process.exit(process.exitCode || 0);
