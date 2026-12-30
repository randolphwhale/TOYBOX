// Fix round F2 (Modal UI). Opens EVERY in-play panel / overlay / screen in the real build (puppeteer, 1280x720) and checks the
// modal contract of src/input/uiStack.js:
//   open    the panel is up, the pointer STAYS locked (no second notice from the browser), the drawn cursor shows over the panel and
//           the panel is what a click hits (not the canvas under it), the modal stack lists it, a click on any visible game view
//           neither grabs nor drops the pointer, and the hero ignores held W (play input blocked) [arcade: keeps the play keys on purpose]
//   nav     its keyboard navigation (MenuNav) still moves the selection
//   esc     Esc closes it (only it) WITHOUT opening the pause menu; with keys + mouse the pointer cannot come back from an Esc press,
//           so the small "click to resume" chip shows (never the full pause card); a click resumes with the pointer locked
//   alt     closing it with a non-Esc key / button gives the pointer back at once (no chip, no pause)
//   alive   afterwards nothing is stuck: empty stack, input live, the hero walks
// Plus flows: Esc with nothing open pauses (whether or not the browser delivers the Esc keydown while locked), Esc on Pause ->
// chip, Esc on the chip -> Pause, Enter (or a held W, which then walks) on the chip resumes; Pause > Settings > Keys and Pause > Photo nest (Esc closes only the top one); two-hands
// scheme (no pointer lock: Esc closes panels, never a chip); the level-clear card; a game's title screen.
//
// Headless Chrome grants pointer lock without user activation and ignores the Esc key for it, so a small pointer-lock emulator is
// installed before the app loads (Chrome rules: requestPointerLock needs a recent user activation (any trusted key except Esc, or a
// mouse press; 1 s window here), is refused for 1 s after the user left a lock, and Esc while locked drops the lock (keydown
// swallowed, or delivered with --esc-delivers). pointerLockElement updates asynchronously like the real thing.
// Usage: node dev/qa/f2_modals.mjs [--json] [filter] [--build] [--dist /tmp/f2/dist] [--shots] [--v]
import { ensureDist, puppeteer, serve, sleep, finish, flag, opt, log, table, FILTER, aim } from './lib.mjs';

const DIST = ensureDist({ rebuild: flag('build') });
const V = flag('v'), SHOTS = flag('shots');
const SHOT_DIR = opt('out', '/tmp/f2/shots');

const EMULATOR = `(() => {
  let el = null, userExitT = -1e9, actT = -1e9;
  const P = (window.__pl = { requests: 0, grants: 0, refused: 0, escDelivers: ${flag('esc-delivers') ? 'true' : 'false'}, actWindow: 1000, get locked() { return !!el; }, get sinceAct() { return performance.now() - actT; } });
  const fire = (type, set) => setTimeout(() => { if (set !== undefined) el = set; document.dispatchEvent(new Event(type)); }, 0);
  const act = (e) => { if (e.isTrusted) actT = performance.now(); };
  window.addEventListener('pointerdown', act, true); window.addEventListener('mousedown', act, true);
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape') {
      if (el) { userExitT = performance.now(); fire('pointerlockchange', null); if (!P.escDelivers) { e.stopImmediatePropagation(); e.preventDefault(); } }
      return; // Esc is never a user activation
    }
    act(e);
  }, true);
  Object.defineProperty(Document.prototype, 'pointerLockElement', { configurable: true, get() { return el; } });
  Element.prototype.requestPointerLock = function () {
    P.requests++;
    const t = performance.now();
    if (t - actT > P.actWindow || t - userExitT < 1000) { P.refused++; fire('pointerlockerror'); return Promise.reject(new DOMException(t - userExitT < 1000 ? 'cooldown' : 'no user activation', 'NotAllowedError')); }
    if (el === this) return Promise.resolve();
    P.grants++; const me = this; fire('pointerlockchange', me); return new Promise((r) => setTimeout(r, 5));
  };
  Document.prototype.exitPointerLock = function () { if (el) fire('pointerlockchange', null); };
})();`;

// ------------------------------------------------------------------ page helpers (run in the page)
const HELPERS = `(() => {
  const Q = (window.__qa = {});
  Q.state = () => { const u = window.__tbUi?.uiState?.() || {}; const w = app.world; const p = w?.ctx?.player;
    return { stack: (u.stack || []).map((e) => e.id), hint: !!u.hint, locked: !!document.pointerLockElement, pause: !!app.pause?.visible, mode: app.mode,
      pos: p ? [p.pos.x, p.pos.y, p.pos.z] : null, moveZ: w?.input?.move?.z ?? null, enabled: w?.input?.enabled ?? null, uiModal: document.body.dataset.uiModal || '' }; };
  Q.ent = (type) => app.world?.entities?.find((e) => e.part?.type === type) || null;
  // cursor + clickability at the centre of a panel root
  Q.cursorAt = (sel) => {
    const root = sel ? document.querySelector(sel) : null; if (!root) return { found: false };
    const r = root.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + Math.min(r.height / 2, 120);
    const hit = document.elementFromPoint(x, y); const cur = window.__tbUi.uiState().cursor;
    return { found: true, at: [x, y], inside: !!hit && (root === hit || root.contains(hit)), hitTag: hit?.tagName || '', cursor: cur.shown ? cur.kind : 'none', on: cur.on };
  };
  // a point where the game view (canvas) is what a click hits, if any
  Q.canvasPoint = () => { const c = app.renderer.domElement; for (const [x, y] of [[8, 8], [1270, 8], [8, 710], [1270, 710], [640, 40], [40, 360], [1240, 360]]) { if (document.elementFromPoint(x, y) === c) return [x, y]; } return null; };
  Q.navFocus = () => window.__tbMenuNav?.focus?.() || null;
})();`;

const fails = []; const rows = []; const notes = [];
let pg, b, srv;
const ev = (fn, ...a) => pg.evaluate(fn, ...a);
let lastTrace = [];
const st = async () => { const r = await ev(() => ({ s: window.__qa.state(), t: window.__tbUi.uiState().trace })); lastTrace = r.t || []; return r.s; };
async function waitFor(fn, ms = 2000, arg) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await ev(fn, arg)) return true; await sleep(40); } return false; }
async function waitAct() { const s = await ev(() => window.__pl.sinceAct); if (s < 1150) await sleep(1150 - s); } // let the last user activation expire
async function shot(name) { if (!SHOTS) return; try { (await import('fs')).mkdirSync(SHOT_DIR, { recursive: true }); await pg.screenshot({ path: `${SHOT_DIR}/${name}.png` }); } catch (e) {} }
function check(row, key, ok, why) { row[key] = ok ? 'ok' : 'FAIL'; if (!ok) fails.push(`${row.panel}: ${key}${why ? ' (' + why + ')' : ''}${V ? '\n      trace: ' + lastTrace.slice(-8).join(' | ') : ''}`); return ok; }

// click the centre of an element once it stopped animating (pop-in transforms move it for a few frames)
async function clickEl(sel, match) {
  let prev = null;
  for (let i = 0; i < 30; i++) {
    const r = await ev((q, m) => { const els = [...document.querySelectorAll(q)]; const el = m ? els.find((x) => new RegExp(m).test(x.textContent)) : els[0]; if (!el) return null; el.scrollIntoView?.({ block: 'nearest' }); const b = el.getBoundingClientRect(); return [Math.round(b.left + b.width / 2), Math.round(b.top + b.height / 2)]; }, sel, match || null);
    if (!r) { await sleep(80); continue; }
    if (prev && prev[0] === r[0] && prev[1] === r[1]) { await aim(pg, r[0], r[1]); await pg.mouse.down(); await pg.mouse.up(); return true; }
    prev = r; await sleep(90);
  }
  return false;
}
// the cursor the game draws, brought over the panel
async function overPanel(sel) { const a = await ev((q) => window.__qa.cursorAt(q), sel); if (!a.found) return a; await aim(pg, a.at[0], a.at[1]); await sleep(60); return ev((q) => window.__qa.cursorAt(q), sel); }
async function grab() {
  // a real click on the game view grabs the pointer (play/Input), like a player would
  let s = await st(); if (s.locked) return true;
  const pt = (await ev(() => window.__qa.canvasPoint())) || [640, 360];
  await pg.mouse.click(pt[0], pt[1]); await sleep(150);
  s = await st(); return s.locked;
}
async function holdW(ms = 380) {
  const a = await st(); await pg.keyboard.down('KeyW'); await sleep(ms / 2); const mid = await st(); await sleep(ms / 2); await pg.keyboard.up('KeyW'); await sleep(60); const z = await st();
  const d = a.pos && z.pos ? Math.hypot(z.pos[0] - a.pos[0], z.pos[2] - a.pos[2]) : 0;
  return { moved: d, moveZ: mid.moveZ };
}
async function loadLevel(level) {
  await ev((lvl) => { if (app.mode === 'play') app.exitPlay(); app.editor.replaceLevel(lvl, 'qa'); }, level);
  await sleep(300);
  await ev(() => app.enterPlay());
  if (!(await waitFor(() => app.mode === 'play' && !!app.world, 30000))) throw new Error('play did not start');
  await sleep(700);
}

// ------------------------------------------------------------------ the QA plaza: one of every interactable panel host
const PLAZA = { version: 1, name: 'F2 modal plaza', settings: { killY: -30, timeLimit: 0, sky: 'day' }, parts: [
  { id: 'g', type: 'ground_slab', pos: [0, 0, 0], scale: [9, 1, 9], props: {} }, { id: 's', type: 'start', pos: [0, 1, 0], yaw: 0, props: {} },
  { id: 'npc', type: 'npc_meadow_baker', pos: [3.5, 1, -1], yaw: -90, props: {} },
  { id: 'shop', type: 'vendor_stall', pos: [-4, 1, -1], yaw: 90, props: { title: 'QA Shop', stock: 'heart:5, key:10, mana:6' } },
  { id: 'bench', type: 'satchel_bench', pos: [0, 1, 4], yaw: 180, props: {} },
  { id: 'book', type: 'sticker_book', pos: [0, 1, -4.5], yaw: 0, props: {} },
  { id: 'box', type: 'boxgen_machine', pos: [4, 1, 4], yaw: 200, props: {} },
  { id: 'ws', type: 'costume_workshop', pos: [-4, 1, 4], yaw: 160, props: {} },
  { id: 'arc', type: 'fun_arcade_multi', pos: [4, 1, -4.5], yaw: 0, props: {} },
] };

// Each case: open() in page -> truthy; isOpen() in page; root selector (cursor probe); nav: [key, page fn -> number]; alt: close without Esc
const CASES = [
  { panel: 'dialogue', root: '.hn-dlg', foot: true,
    open: () => { const n = window.__qa.ent('npc_meadow_baker'); const hub = app.world.ctx._npcHub; if (!n || !hub) return false; hub.openDialogue(n, [{ text: 'Hello there, traveller.', choices: [{ label: 'Hi!' }, { label: 'Bye' }] }]); return hub.panel?.kind === 'dialogue'; },
    isOpen: () => app.world?.ctx?._npcHub?.panel?.kind === 'dialogue',
    nav: ['ArrowDown', () => app.world.ctx._npcHub.dlg?.sel ?? -1], navWait: 1400,
    alt: async () => { for (let i = 0; i < 10 && (await ev(() => app.world?.ctx?._npcHub?.panel?.kind === 'dialogue')); i++) { await pg.keyboard.press('Enter'); await sleep(450); } } }, // finish the line, pick, done
  { panel: 'shop', root: '.hn-shop .hn-slot:nth-of-type(2)', foot: true,
    open: () => { const e = window.__qa.ent('vendor_stall'); if (!e?.interact) return false; e.interact(); return app.world.ctx._npcHub?.panel?.kind === 'shop'; },
    isOpen: () => app.world?.ctx?._npcHub?.panel?.kind === 'shop',
    nav: ['ArrowRight', () => app.world.ctx._npcHub.shop?.sel ?? -1],
    alt: async () => { await pg.keyboard.press('Backspace'); } },
  { panel: 'bench', root: '.w7sa .panel', foot: true,
    open: () => { const e = window.__qa.ent('satchel_bench'); const S = app.world.ctx.satchel; if (!e || !S?.openBench) return false; S.bench.cool = 0; S.openBench(e); return !!S.bench?.open; },
    isOpen: () => !!app.world?.ctx?.satchel?.bench?.open,
    nav: ['ArrowDown', () => app.world.ctx.satchel.bench.sel],
    alt: async () => { await pg.keyboard.press('Backspace'); } },
  { panel: 'stickers', root: '.stkb', foot: true,
    open: () => { const e = window.__qa.ent('sticker_book'); if (!e?.interact) return false; e.interact(); return !!document.querySelector('.stkb'); },
    isOpen: () => !!document.querySelector('.stkb.on') && app.world?.ctx?._npcHub?.panel?.kind === 'stickers',
    alt: async () => { await pg.keyboard.press('Backspace'); } },
  { panel: 'boxgen', root: '.tb-boxgen .card', foot: true, async: true,
    open: () => { const e = window.__qa.ent('boxgen_machine'); if (!e?.interact) return false; e.interact(); return true; },
    isOpen: () => !!document.querySelector('.tb-boxgen'),
    nav: ['ArrowDown', () => window.__qa.navFocus()?.moves ?? -1],
    alt: async () => { if (!(await clickEl('.tb-boxgen .x'))) fails.push('boxgen: no close button'); } },
  { panel: 'workshop', root: '.w7ws .pn', foot: true, async: true,
    open: () => { const e = window.__qa.ent('costume_workshop'); if (!e?.use) return false; e.busy = false; e.use(); return true; },
    isOpen: () => !!document.querySelector('.w7ws'),
    nav: ['ArrowDown', () => window.__qa.navFocus()?.moves ?? -1],
    alt: async () => { if (!(await clickEl('.w7ws button', '^\\s*Done\\s*$'))) fails.push('workshop: no Done button'); } },
  { panel: 'arcade', root: null, foot: false, keepsInput: true,
    open: () => { const e = window.__qa.ent('fun_arcade_multi'); const p = app.world.ctx.player; if (!e || !p?.mount) return false; p.mount(e); return !!p.mounted; },
    isOpen: () => !!app.world?.ctx?.player?.mounted,
    alt: async () => { await waitFor(() => (app.world?.ctx?.player?.mountT || 0) > 0.35, 6000); await pg.keyboard.press('KeyQ'); } }, // the ride ignores Interact for its first 0.25 s of sim time
];

async function runCase(c) {
  const row = { panel: c.panel };
  await ev(() => { window.__tbUi.closeAll(); });
  if (!(await grab())) { check(row, 'setup', false, 'could not grab the pointer'); rows.push(row); return; }
  // ---- open
  const opened = await ev(c.open);
  if (!opened && !c.async) { check(row, 'open', false, 'opener returned false'); rows.push(row); return; }
  if (!(await waitFor(c.isOpen, 3000))) { check(row, 'open', false, 'panel never opened'); rows.push(row); return; }
  await sleep(450);
  let s = await st();
  const cur = c.root ? await overPanel(c.root) : { found: true, inside: true, cursor: 'n/a' };
  if (c.keepsInput) {
    // the arcade keeps the pointer lock and the play keys (its joystick), but Esc must still leave it instead of pausing
    check(row, 'open', s.stack.includes('arcade') && s.locked, JSON.stringify(s.stack) + ' locked=' + s.locked);
  } else {
    check(row, 'open', s.stack.length > 0, 'stack empty');
    check(row, 'cursor', s.locked && cur.on && cur.found && cur.inside && cur.cursor !== 'none', `locked=${s.locked} root=${cur.found} hit=${cur.hitTag} inside=${cur.inside} cursor=${cur.cursor}`);
    const pt = await ev(() => window.__qa.canvasPoint());
    if (pt) { const r0 = await ev(() => window.__pl.requests); await aim(pg, pt[0], pt[1]); await pg.mouse.down(); await pg.mouse.up(); await sleep(150); s = await st(); check(row, 'noGrab', s.locked && (await ev(() => window.__pl.requests)) === r0 && (await ev(c.isOpen)), 'a click on the game view asked for / dropped the pointer or closed the panel'); }
    else row.noGrab = 'n/a';
    if (c.foot) { const w = await holdW(); check(row, 'blocked', w.moved < 0.05 && !w.moveZ, `moved ${w.moved.toFixed(2)} moveZ ${w.moveZ}`); if (!(await ev(c.isOpen))) { check(row, 'blocked', false, 'W closed the panel'); } }
    if (c.nav) {
      await sleep(c.navWait || 0);
      const before = await ev(c.nav[1]); await pg.keyboard.press(c.nav[0]); await sleep(120); const after = await ev(c.nav[1]);
      check(row, 'nav', after !== before && after !== -1, `${before} -> ${after}`);
    }
  }
  if (c.panel === 'boxgen' || c.panel === 'shop') await shot('open_' + c.panel);
  // ---- Esc
  await waitAct();
  await pg.keyboard.press('Escape'); await sleep(400);
  // the pointer cannot come back from an Esc press: the chip shows (after the browser's ~1 s cooldown when Esc also left a lock)
  await waitFor(() => window.__tbUi.uiState().hint || !!document.pointerLockElement, 1800);
  s = await st();
  const closed = !(await ev(c.isOpen));
  check(row, 'esc', closed && !s.pause && s.stack.every((id) => id === 'resume'), `closed=${closed} pause=${s.pause} stack=${s.stack}`);
  if (s.hint) {
    await shot('hint_' + c.panel); row.chip = 'chip'; await pg.mouse.click(640, 360); await sleep(250); s = await st();
    // the browser refuses a re-lock for ~1 s after the USER left one (Esc while locked): the chip shakes and the next click works
    if (!s.locked && s.hint) { row.chip = 'chip+retry'; await sleep(1000); await pg.mouse.click(640, 360); await sleep(250); s = await st(); }
    check(row, 'resume', s.locked && !s.stack.length && !s.pause, `locked=${s.locked} stack=${s.stack}`); }
  else { row.chip = s.locked ? 'relocked' : '-'; if (!s.locked) check(row, 'resume', await grab(), 'click did not resume'); else row.resume = 'ok'; }
  // ---- close with a non-Esc key / button: the pointer comes straight back
  await ev(() => { window.__tbUi.closeAll(); });
  if (!(await grab())) check(row, 'alt', false, 're-grab failed');
  const asked = await ev(() => window.__pl.requests);
  await ev(c.open);
  if (await waitFor(c.isOpen, 3000)) {
    await sleep(450);
    await c.alt(); await sleep(450);
    s = await st(); const cl = !(await ev(c.isOpen));
    check(row, 'alt', cl && s.locked && !s.hint && !s.pause && !s.stack.length && (await ev(() => window.__pl.requests)) === asked, `closed=${cl} locked=${s.locked} chip=${s.hint} pause=${s.pause} stack=${s.stack}`);
  } else check(row, 'alt', false, 'did not reopen');
  // ---- nothing stuck
  await ev(() => window.__tbUi.closeAll()); await grab();
  s = await st();
  const w = c.foot ? await holdW(500) : { moved: 1 };
  check(row, 'alive', !s.stack.length && !s.uiModal && s.enabled !== false && (w.moved > 0.2 || w.moveZ > 0.5), `stack=${s.stack} moved=${w.moved.toFixed?.(2)} moveZ=${w.moveZ} state=${JSON.stringify(await ev(() => ({ hub: app.world.ctx._npcHub?.panel?.kind || null, menu: document.body.dataset.menuOpen || '', pst: app.world.ctx.player.state, mounted: !!app.world.ctx.player.mounted })))}`);
  rows.push(row);
  if (V) log(JSON.stringify(row));
}

async function flows() {
  const row = { panel: 'pause flow' };
  await ev(() => window.__tbUi.closeAll()); await grab(); await waitAct();
  // Esc with nothing open: the browser drops the lock -> Pause (and the Esc keydown, if delivered, must not close it again)
  await pg.keyboard.press('Escape'); await sleep(450);
  let s = await st();
  check(row, 'esc', s.pause && s.stack.includes('pause') && !s.locked, `pause=${s.pause} stack=${s.stack}`);
  const cur = await overPanel('.pause-card');
  check(row, 'cursor', cur.inside && cur.cursor !== 'none', JSON.stringify(cur));
  await shot('pause');
  // Esc on Pause: resume -> pointer refused from an Esc press -> chip (not the full card)
  await pg.keyboard.press('Escape'); await sleep(400); await waitFor(() => window.__tbUi.uiState().hint, 1800); s = await st();
  check(row, 'chip', !s.pause && s.hint && s.stack.join() === 'resume', `pause=${s.pause} chip=${s.hint} stack=${s.stack}`);
  // Esc on the chip: the full pause menu
  await pg.keyboard.press('Escape'); await sleep(700); s = await st();
  check(row, 'chipEsc', s.pause && !s.hint, `pause=${s.pause} chip=${s.hint}`);
  // Resume button (a click): pointer back at once
  await clickEl('.pause-resume'); await sleep(350); s = await st();
  check(row, 'resume', !s.pause && s.locked && !s.stack.length, `pause=${s.pause} locked=${s.locked} stack=${s.stack}`);
  // P pauses, Enter resumes (keyboard user activation)
  await pg.keyboard.press('KeyP'); await sleep(300); s = await st(); const pOk = s.pause;
  await sleep(200); await pg.keyboard.press('Enter'); await sleep(350); s = await st();
  check(row, 'pKey', pOk && !s.pause && s.locked, `paused=${pOk} after Enter pause=${s.pause} locked=${s.locked}`);
  // chip + Enter resumes
  await waitAct(); await pg.keyboard.press('Escape'); await sleep(450); const s1 = await st(); await pg.keyboard.press('Escape'); await sleep(400); await waitFor(() => window.__tbUi.uiState().hint, 1800); s = await st();
  if (s.hint) { await pg.keyboard.press('Enter'); await sleep(300); s = await st(); check(row, 'chipEnter', s.locked && !s.stack.length, `locked=${s.locked} stack=${s.stack}`); } else check(row, 'chipEnter', false, `no chip: after 1st Esc ${JSON.stringify(s1)} after 2nd ${JSON.stringify(s)}`);
  // chip + a movement key: resumes AND the held key walks the hero right away
  await waitAct(); await pg.keyboard.press('Escape'); await sleep(450); await pg.keyboard.press('Escape'); await sleep(400); await waitFor(() => window.__tbUi.uiState().hint, 1800); s = await st();
  if (s.hint) { const w = await holdW(900); s = await st(); check(row, 'chipKey', s.locked && !s.stack.length && (w.moved > 0.2 || w.moveZ > 0.5), `locked=${s.locked} stack=${s.stack} moved=${w.moved.toFixed(2)} moveZ=${w.moveZ}`); } else check(row, 'chipKey', false, 'no chip');
  rows.push(row);

  // ---- nested: Pause > Settings > Keys, Pause > Photo
  const n = { panel: 'pause>controls>photo' };
  await ev(() => window.__tbUi.closeAll()); await grab(); await waitAct();
  await pg.keyboard.press('Escape'); await sleep(400);
  const clickBtn = (sel) => clickEl(sel);
  await clickBtn('.pause-settings'); await waitFor(() => !!document.querySelector('.tbf.overlay [data-opt=keys]'), 5000); await clickBtn('.tbf [data-opt=keys] button'); await waitFor(() => !!window.__tbControls?.visible, 3000); await sleep(300); s = await st();
  check(n, 'controls', s.stack.join() === 'pause,front,controls' && (await ev(() => window.__tbControls?.visible)), `stack=${s.stack}`);
  const cc = await overPanel('.tb-ctrl-card, .tb-ctrl > div');
  check(n, 'ctrlCursor', cc.found && cc.inside && cc.cursor !== 'none', JSON.stringify(cc));
  await pg.keyboard.press('ArrowDown'); await sleep(100);
  await pg.keyboard.press('Escape'); await sleep(300); s = await st(); check(n, 'keysEsc', s.stack.join() === 'pause,front', `stack=${s.stack}`);
  await pg.keyboard.press('Escape'); await sleep(300); s = await st();
  check(n, 'ctrlEsc', s.pause && s.stack.join() === 'pause' && !(await ev(() => window.__tbControls?.visible)), `pause=${s.pause} stack=${s.stack}`);
  await ev(() => app.pause.focusOn(app.pause.photoBtn)); await clickBtn('.pause-photo'); await sleep(400); s = await st();
  check(n, 'photo', s.stack.join() === 'photo' && !s.pause && !s.locked, `stack=${s.stack}`);
  await shot('photo');
  await pg.keyboard.press('Escape'); await sleep(700); s = await st();
  check(n, 'photoEsc', s.pause && s.stack.join() === 'pause', `pause=${s.pause} stack=${s.stack}`);
  await pg.keyboard.press('Enter'); await sleep(400); s = await st();
  check(n, 'resume', !s.pause && s.locked && !s.stack.length, `pause=${s.pause} locked=${s.locked} stack=${s.stack}`);
  rows.push(n);

  // ---- two hands on keys: no pointer lock at all; Esc closes a panel and never shows the chip, Esc with nothing open pauses
  const t = { panel: 'two-hands' };
  const prev = await ev(() => { const bnd = app.world.input.bindings; const p = bnd.scheme; bnd.setScheme('th'); return p; });
  await waitFor(() => !document.pointerLockElement, 1500); s = await st(); check(t, 'noLock', !s.locked, 'still locked in two hands');
  await ev(() => { const e = window.__qa.ent('boxgen_machine'); e.interact(); }); await waitFor(() => !!document.querySelector('.tb-boxgen'), 3000); await sleep(400);
  await pg.keyboard.press('Escape'); await sleep(350); s = await st();
  check(t, 'esc', !(await ev(() => !!document.querySelector('.tb-boxgen'))) && !s.pause && !s.hint && !s.stack.length, `pause=${s.pause} chip=${s.hint} stack=${s.stack}`);
  const w = await holdW(500); check(t, 'alive', w.moved > 0.2 || w.moveZ > 0.5, 'moved ' + w.moved.toFixed(2) + ' moveZ ' + w.moveZ);
  await pg.keyboard.press('Escape'); await sleep(300); s = await st(); check(t, 'pause', s.pause, 'Esc did not pause');
  await pg.keyboard.press('Escape'); await sleep(300); s = await st(); check(t, 'unpause', !s.pause && !s.hint && !s.stack.length, `pause=${s.pause} chip=${s.hint}`);
  await ev((p) => app.world.input.bindings.setScheme(p), prev); await sleep(100);
  rows.push(t);

  // ---- level clear card
  const wc = { panel: 'win card' };
  await ev(() => window.__tbUi.closeAll()); await grab();
  await ev(() => { const g = app.world.ctx.game; (g.win || g.finish)?.call(g); });
  if (await waitFor(() => !!document.querySelector('.hud-win'), 3000)) {
    await sleep(600); s = await st();
    const cw = await overPanel('.hud-wincard');
    check(wc, 'cursor', s.locked && cw.inside && cw.cursor !== 'none' && s.stack.includes('hud-card'), `locked=${s.locked} ${JSON.stringify(cw)} stack=${s.stack}`);
    await shot('wincard');
    await waitAct(); await pg.keyboard.press('Escape'); await sleep(300); s = await st();
    check(wc, 'esc', !s.pause && (await ev(() => !!document.querySelector('.hud-win'))), `pause=${s.pause}`);
    await clickEl('.hud-winbtns .go'); await sleep(500); s = await st();
    check(wc, 'again', !(await ev(() => !!document.querySelector('.hud-win'))) && s.locked && !s.stack.length && !s.pause, `locked=${s.locked} stack=${s.stack}`);
  } else check(wc, 'open', false, 'no win card');
  rows.push(wc);
}

async function garageCase() {
  const row = { panel: 'garage' };
  const ok = await ev(() => { const ui = app.editor.ui; const s = ui.specialShowcases().find((x) => (x.mode || x.key || '') === 'garageShowcase' || /garage/i.test(x.key || x.mode || '')); if (!s) return false; if (app.mode === 'play') app.exitPlay(); ui.loadShowcase(s); return true; });
  if (!ok) { check(row, 'setup', false, 'no garage showcase'); rows.push(row); return; }
  await sleep(600); await ev(() => app.enterPlay()); await waitFor(() => app.mode === 'play' && !!app.world, 30000); await sleep(900);
  await grab();
  const open = () => { const w = app.world, ctx = w.ctx, p = ctx.player; const ride = w.entities.find((e) => e.part?.type === 'kart') || w.entities.find((e) => e.mountable && e._ga); const bay = w.entities.find((e) => e.part?.type === 'garage_bay'); if (!ride || !bay || !ctx.garage) return false; if (!p.mounted) { p.pos.copy(ride.pos); p.mount(ride); } return ctx.garage.openPanel(bay, ride); };
  const isOpen = () => !!app.world?.ctx?.garage?.panel;
  await ev(open); await sleep(150); await ev(open);
  if (!(await waitFor(isOpen, 2000))) { check(row, 'open', false, 'garage panel never opened'); rows.push(row); return; }
  await sleep(450); let s = await st();
  const cur = await overPanel('.w7ga .pn');
  check(row, 'open', s.stack.includes('garage'), `stack=${s.stack}`);
  check(row, 'cursor', s.locked && cur.inside && cur.cursor !== 'none', `locked=${s.locked} ${JSON.stringify(cur)}`);
  const pt = await ev(() => window.__qa.canvasPoint());
  if (pt) { await aim(pg, pt[0], pt[1]); await pg.mouse.down(); await pg.mouse.up(); await sleep(150); s = await st(); check(row, 'noGrab', s.locked && (await ev(isOpen)), 'click on the game view dropped the pointer or closed the panel'); }
  const before = await ev(() => app.world.ctx.garage.panel.row); await pg.keyboard.press('ArrowDown'); await sleep(120); const after = await ev(() => app.world.ctx.garage.panel?.row);
  check(row, 'nav', after !== before, `${before} -> ${after}`);
  await shot('open_garage');
  await waitAct(); await pg.keyboard.press('Escape'); await sleep(400); s = await st();
  check(row, 'esc', !(await ev(isOpen)) && !s.pause && s.stack.every((id) => id === 'resume'), `pause=${s.pause} stack=${s.stack}`);
  if (s.hint) { row.chip = 'chip'; await pg.mouse.click(640, 360); await waitFor(() => !!document.pointerLockElement, 1600); await sleep(80); s = await st(); check(row, 'resume', s.locked && !s.stack.length, `locked=${s.locked}`); } // the browser gives the mouse only about 1 s after its Esc; the click waits for that
  await ev(open); await waitFor(isOpen, 2000); await sleep(450);
  await pg.keyboard.press('Backspace'); await sleep(400); s = await st();
  check(row, 'alt', !(await ev(isOpen)) && s.locked && !s.hint && !s.stack.length, `locked=${s.locked} chip=${s.hint} stack=${s.stack}`);
  rows.push(row);
}

async function gameScreens() {
  const row = { panel: 'game title' };
  const level = structuredClone(PLAZA); level.name = 'QA Level';
  await ev((lvl) => { app.playGame({ format: 'toybox-game', title: 'QA Game', levels: { l1: { name: 'First', level: lvl } }, worlds: [{ id: 'w1', name: 'World', levels: ['l1'] }], saveSlots: 1 }); }, level);
  if (!(await waitFor(() => !!document.querySelector('.tbg.title'), 8000))) { check(row, 'open', false, 'no title screen'); rows.push(row); return; }
  await sleep(1500); let s = await st();
  const cur = await overPanel('.tbg.title');
  check(row, 'cursor', cur.inside && cur.cursor !== 'none' && s.stack.some((id) => id.startsWith('game-')), `locked=${s.locked} ${JSON.stringify(cur)} stack=${s.stack}`);
  await shot('game_title');
  await pg.keyboard.press('Escape'); await sleep(300); s = await st();
  check(row, 'esc', !s.pause && !s.hint, `pause=${s.pause} chip=${s.hint}`);
  await ev(() => { try { app.runner?.dispose(); } catch (e) {} app.runner = null; app.exitPlay(); }); await sleep(400); s = await st();
  check(row, 'teardown', s.mode === 'edit' && !s.stack.length && !s.uiModal, `mode=${s.mode} stack=${s.stack}`);
  rows.push(row);
}

// ------------------------------------------------------------------ main
try {
  const pp = await puppeteer(); const sv = serve(DIST); srv = sv.srv; const url = sv.url;
  b = await pp.launch({ headless: 'shell', args: ['--webgl-antialiasing-mode=none', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  pg = await b.newPage(); await pg.setViewport({ width: 1280, height: 720 });
  const errors = []; pg.on('pageerror', (e) => errors.push('[pageerror] ' + e.message.slice(0, 200))); pg.on('console', (m) => { if (m.type() === 'error') errors.push('[error] ' + m.text().slice(0, 200)); });
  await pg.evaluateOnNewDocument(EMULATOR); await pg.evaluateOnNewDocument(HELPERS);
  await pg.goto(url, { waitUntil: 'load' }); await pg.waitForFunction(() => !!window.app, { timeout: 60000 }); await sleep(700);
  // a build without the modal stack (baseline runs): a shim so the probes still run (stack checks then fail, as they should)
  if (!(await ev(() => !!window.__tbUi))) { notes.push('no src/input/uiStack.js in this build: baseline run'); await ev(() => { window.__tbUi = { uiState: () => ({ stack: [], hint: false, trace: [] }), closeAll() { try { app.pause?.hide?.(); } catch (e) {} } }; }); }
  await pg.keyboard.press('Escape'); await ev(() => document.querySelectorAll('button').forEach((x) => { if (/Got it/.test(x.textContent)) x.click(); }));
  await ev(() => { try { app.world?.input?.bindings?.setScheme?.('auto'); } catch (e) {} });
  await loadLevel(PLAZA);
  await ev(() => { const b = app.world.input.bindings; if (b.scheme === 'th') b.setScheme('auto'); });
  for (const c of CASES) { if (FILTER && !c.panel.includes(FILTER)) continue; try { await runCase(c); } catch (e) { fails.push(c.panel + ': threw ' + e.message); rows.push({ panel: c.panel, error: e.message.slice(0, 60) }); } }
  if (!FILTER || 'pause flow controls photo two-hands win'.includes(FILTER)) { try { await flows(); } catch (e) { fails.push('flows: threw ' + e.message); } }
  if (!FILTER || 'garage'.includes(FILTER)) { try { await garageCase(); } catch (e) { fails.push('garage: threw ' + e.message); } }
  if (!FILTER || 'game title'.includes(FILTER)) { try { await gameScreens(); } catch (e) { fails.push('game title: threw ' + e.message); } }
  const pl = await ev(() => ({ requests: window.__pl.requests, grants: window.__pl.grants, refused: window.__pl.refused }));
  notes.push(`pointer lock emulator: ${pl.requests} requests, ${pl.grants} granted, ${pl.refused} refused; Esc keydown while locked ${flag('esc-delivers') ? 'delivered' : 'swallowed'} by the browser`);
  const errs = errors.filter((e) => !/favicon|WebGL|GPU stall|swiftshader/i.test(e));
  if (errs.length) { notes.push(...errs.slice(0, 8)); }
} catch (e) { fails.push('harness: ' + (e.stack || e.message).slice(0, 300)); }
finally { try { await b?.close(); } catch (e) {} try { srv?.close(); } catch (e) {} }

const cols = ['panel', 'open', 'cursor', 'noGrab', 'blocked', 'nav', 'esc', 'chip', 'resume', 'alt', 'alive'];
const allCols = [...new Set([...cols, ...rows.flatMap((r) => Object.keys(r))])];
if (!flag('json')) log(table(rows, allCols));
const checks = rows.flatMap((r) => Object.entries(r).filter(([k, v]) => k !== 'panel' && (v === 'ok' || v === 'FAIL')));
const passed = checks.filter(([, v]) => v === 'ok').length;
finish({ name: 'f2_modals', status: fails.length ? 'FAIL' : 'PASS', summary: `${passed}/${checks.length} modal checks pass over ${rows.length} panels / flows (cursor, Esc closes without pausing, input blocked, pointer returns, nothing stuck)`, metrics: { passed, checks: checks.length, panels: rows.length }, offenders: fails, notes });
for (const n of notes) log('note: ' + n);
