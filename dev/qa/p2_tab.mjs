// Polish p2_tabpick (Task A). User: "merely pressing tab resets the level (Pip back to start), while holding tab returns to editor ...
// Pip doesn't have the blinking animation / i-frames ... it's every camera style".
// Root cause: App's window keydown listener left play on Tab, then the Editor's own window keydown listener (registered later, so it
// runs next on the SAME event) found itself active again and took the same fresh Tab as "Play": a tap = editor -> play at once, a fresh
// World with Pip at the start and no respawn. Holding: the auto-repeat (ignored by the editor) then left play for real.
// Since 23 Dec 2026 Tab is crouch and Backspace goes back to the editor (Tab in the editor still starts play).
// Design now: Tab in the editor starts play, Backspace in play goes back, tap or hold, exactly once per press; Play from the editor always starts
// the level fresh from the start (no mid-play teleport); auto-repeats never switch again; in a built game (GameRunner) Backspace does nothing
// (players leave from the pause menu; no hint is shown there); restarts inside play (pause Restart, hold R) are real respawns
// (player.iframes > 0 = blink + i-frames).
// Real build (puppeteer), real key events, for: free camera, side2d, topdown camera styles, view-kit side / rooms showcases, a kart
// showcase, a minigame showcase, from the pause menu (it resumes first), under another panel (ignored), and a built game.
// Usage: node dev/qa/p2_tab.mjs [--json] [--dist /tmp/p2_tabpick/dist] [--build] [--shots] [--out /tmp/p2_tabpick/tab]
import fs from 'fs';
import { openApp, ensureDist, sleep, finish, flag, opt, log } from './lib.mjs';

const DIST = ensureDist(); const SHOTS = flag('shots'); const OUT = opt('out', '/tmp/p2_tabpick/tab'); if (SHOTS) fs.mkdirSync(OUT, { recursive: true });
const A = await openApp(DIST, { width: 1280, height: 720 }); const { pg } = A;
await pg.waitForFunction(() => !!window.app?.editor, { timeout: 90000 }); await sleep(800);
const ev = (f, ...a) => pg.evaluate(f, ...a);
if (process.argv.includes('--static-scene')) await pg.evaluate(()=>{app.renderer.render=()=>{};});
const fails = []; const rows = []; let checks = 0;
const ok = (c, what, extra = '') => { checks++; if (!c) { fails.push(what + (extra ? ' (' + String(extra).slice(0, 240) + ')' : '')); log('  FAIL ' + what + '  ' + extra); } return !!c; };
const shot = async (n) => { if (SHOTS) await pg.screenshot({ path: `${OUT}/${n}.png` }); };

await ev(() => {
  const app = window.app; const Q = (window.__p2 = { enter: 0, exit: 0, worlds: 0 });
  const e0 = app.enterPlay.bind(app), x0 = app.exitPlay.bind(app), s0 = app._startWorld.bind(app);
  app.enterPlay = (o) => { Q.enter++; return e0(o); }; app.exitPlay = () => { Q.exit++; return x0(); }; app._startWorld = (o) => { Q.worlds++; return s0(o); };
  Q.idle = () => { const ed = app.editor; try { ed.ui.modal?.close?.(); for (const p of window.__tbShell?.listPanels?.() || []) ed.ui.closePanel(p.id); ed.setTool('select'); ed.clearSelection(); } catch (e) {} };
  Q.base = (extra = {}, ext = undefined) => ({ version: 1, name: 'P2 Tab', settings: { sky: 'day', killY: -30, timeLimit: 0 }, ...(ext ? { ext } : {}), parts: [
    { id: 'g', type: 'ground_slab', pos: [0, 0, 0], rot: 0, yaw: 0, scale: [12, 1, 12], props: {} }, { id: 'st', type: 'start', pos: [0, 1, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }, ...(extra.parts || [])] });
  Q.load = (lvl) => { if (app.mode === 'play') app.exitPlay(); Q.idle(); app.editor.replaceLevel(lvl, 'P2 tab'); };
  Q.st = () => { const w = app.world; const p = w?.ctx?.player; return { mode: app.mode, enter: Q.enter, exit: Q.exit, worlds: Q.worlds, world: !!w, pos: p ? [p.pos.x, p.pos.y, p.pos.z] : null, iframes: p?.iframes ?? null, start: w?.spawnPoint?.pos ? [w.spawnPoint.pos.x, w.spawnPoint.pos.y, w.spawnPoint.pos.z] : null, top: window.__tbUi?.top?.()?.id || null, phase: app.runner?.phase || null, front: !!app.front }; };
  // a picked showcase per kind (view kit side / rooms, kart, minigame), by the part types it holds
  Q.showcase = (re) => { const ui = app.editor.ui; for (const s of [...ui.specialShowcases(), ...ui.showcases()]) { const l = typeof s.level === 'function' ? s.level() : s.level; if (l?.parts?.some((p) => re.test(p.type))) return { s, name: l.name }; } return null; };
  Q.loadShowcase = (src) => { const r = Q.showcase(new RegExp(src)); if (!r) return null; if (app.mode === 'play') app.exitPlay(); Q.idle(); app.editor.ui.loadShowcase(r.s); return r.name; };
});
const st = () => ev(() => window.__p2.st());
const focus = () => ev(() => { document.activeElement?.blur?.(); });
const tap = async (code = 'Tab') => { await focus(); await pg.keyboard.press(code); };
const hold = async (code = 'Tab', ms = 700) => { await focus(); await pg.keyboard.down(code); const n = Math.round(ms / 60); for (let i = 0; i < n; i++) { await sleep(60); await pg.keyboard.down(code); } await pg.keyboard.up(code); }; // later downs carry repeat: true
const waitMode = async (m, ms = 6000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const s = await st(); if (s.mode === m && (m !== 'play' || s.world)) return s; await sleep(100); } return st(); };
const d3 = (a, b) => (a && b ? Math.hypot(a[0] - b[0], a[2] - b[2]) : 99);

async function walkAway() { await ev(() => { const p = window.app.world?.ctx?.player; if (p) { const V = p.pos.constructor; p.teleport(new V(p.pos.x + 4, p.pos.y + 0.2, p.pos.z + 3)); } }); await sleep(400); }

async function cycle(label) {
  const row = { case: label, tap: '', again: '', hold: '', holdEd: '', pause: '', panel: '', restart: '' };
  // editor -> Tab -> play
  let s0 = await st(); await tap(); let s = await waitMode('play'); await sleep(500); s = await st();
  ok(s.mode === 'play' && s.worlds === s0.worlds + 1, `${label}: Tab in the editor starts play once`, JSON.stringify(s));
  await walkAway(); const away = await st();
  // tap Backspace in play -> editor, nothing else (before the fix: a new World at the start)
  s0 = away; await tap('Backspace'); await sleep(900); s = await st();
  row.tap = s.mode;
  ok(s.mode === 'edit' && s.exit === s0.exit + 1 && s.enter === s0.enter && s.worlds === s0.worlds, `${label}: a Backspace tap in play goes back to the editor once (no restart)`, JSON.stringify({ before: s0, after: s }));
  await shot(label + '-tap');
  // Tab again -> play from the start (fresh)
  s0 = s; await tap(); s = await waitMode('play'); await sleep(500); s = await st();
  row.again = s.mode;
  ok(s.mode === 'play' && s.worlds === s0.worlds + 1 && d3(s.pos, s.start) < 1.5, `${label}: Tab again plays from the start`, JSON.stringify(s));
  // hold Backspace in play: exactly one switch to the editor
  await walkAway(); s0 = await st(); await hold('Backspace'); await sleep(700); s = await st();
  row.hold = s.mode;
  ok(s.mode === 'edit' && s.exit === s0.exit + 1 && s.worlds === s0.worlds, `${label}: holding Backspace in play = one switch to the editor`, JSON.stringify({ before: s0, after: s }));
  // hold Tab in the editor: exactly one switch to play (the repeats do not come back)
  s0 = s; await hold(); await sleep(900); s = await st();
  row.holdEd = s.mode;
  ok(s.mode === 'play' && s.worlds === s0.worlds + 1 && s.exit === s0.exit, `${label}: holding Tab in the editor = one switch to play`, JSON.stringify({ before: s0, after: s }));
  // from the pause menu: Backspace is the menu's Back, the next one leaves play
  await ev(() => window.app.pauseGame()); await sleep(400); s0 = await st(); await tap('Backspace'); await sleep(800); s = await st(); ok(s0.top !== 'pause' || s.mode === 'play' && s.top !== 'pause', `${label}: Backspace in the pause menu resumes`, JSON.stringify(s)); await tap('Backspace'); await sleep(800); s = await st();
  row.pause = s.mode;
  ok(s0.top === 'pause' ? s.mode === 'edit' && s.exit === s0.exit + 1 : true, `${label}: Backspace after the pause menu goes back to the editor`, JSON.stringify({ before: s0, after: s }));
  // restarts inside play are respawns (blink + i-frames): pause Restart, hold R
  await tap(); await waitMode('play'); await sleep(600); await walkAway();
  await ev(() => window.app.restartPlay()); await sleep(80); s = await st();
  const r1 = s.mode === 'play' && s.iframes > 0 && d3(s.pos, s.start) < 1.5;
  await sleep(1300); await walkAway(); await focus(); await pg.keyboard.down('KeyR'); { const t1 = Date.now(); while (Date.now() - t1 < 8000) { await sleep(80); s = await st(); if (s.iframes > 0.5) break; } } await pg.keyboard.up('KeyR'); // hold until it fires (0.6 s of game time; swiftshader frames are slow)
  const r2 = s.mode === 'play' && s.iframes > 0 && d3(s.pos, s.start) < 2.5;
  row.restart = (r1 ? 'ok' : 'NO') + '/' + (r2 ? 'ok' : 'NO');
  ok(r1, `${label}: pause Restart respawns with i-frames`, JSON.stringify(s)); ok(r2, `${label}: holding R respawns with i-frames`, JSON.stringify(s));
  // another panel open in play: Backspace does nothing under it
  const opened = await ev(() => { try { const m = window.__tbUi?.openModal?.('p2-panel', { pointer: true }); window.__p2.m = m; return !!m; } catch (e) { return false; } });
  if (opened) {
    s0 = await st(); await tap('Backspace'); await sleep(600); s = await st(); await ev(() => { window.__p2.m?.close?.(); }); await sleep(200);
    row.panel = s.mode;
    ok(s.mode === 'play' && s.exit === s0.exit, `${label}: Backspace under an open panel does nothing`, JSON.stringify(s));
  }
  // back to the editor for the next case
  await tap('Backspace'); await waitMode('edit');
  rows.push(row);
}

const cases = [
  ['free', () => ev(() => window.__p2.load(window.__p2.base()))],
  ['side2d', () => ev(() => window.__p2.load(window.__p2.base({}, { v: 3, camera: { style: 'side2d' } })))],
  ['topdown', () => ev(() => window.__p2.load(window.__p2.base({}, { v: 3, camera: { style: 'topdown' } })))],
  ['view-side', () => ev(() => window.__p2.loadShowcase('^vw_(view_zone|block|ledge)'))],
  ['view-rooms', () => ev(() => window.__p2.loadShowcase('^vw_room_zone'))],
  ['kart', () => ev(() => window.__p2.loadShowcase('kart'))],
  ['minigame', () => ev(() => window.__p2.loadShowcase('^(mg_|mini|pp_|ping)'))],
];
for (const [label, load] of cases) {
  const name = await load(); if (name === null) { log(`  (no showcase for ${label})`); continue; }
  await sleep(1500); log(`-- ${label}${typeof name === 'string' ? ': ' + name : ''}`);
  try { await cycle(label); } catch (e) { ok(false, `${label}: harness error`, e.message); }
}

// built game: Backspace does nothing (no hint for it there; the pause menu leaves)
{
  await ev(() => { const Q = window.__p2; if (window.app.mode === 'play') window.app.exitPlay(); Q.idle(); window.app.playGame({ format: 'toybox-game', title: 'P2 Game', levels: { l1: { name: 'First', level: Q.base() }, l2: { name: 'Second', level: Q.base() } }, worlds: [{ id: 'w1', name: 'World', levels: ['l1', 'l2'] }], saveSlots: 1 }, { skipTitle: true, from: 'l1' }); });
  const t0 = Date.now(); let s; while (Date.now() - t0 < 10000) { s = await st(); if (s.phase === 'play' && s.world) break; await sleep(150); }
  await sleep(800); const s0 = await st(); const hint = await ev(() => { const h = document.querySelector('.hud-tabhint'); return h && !h.classList.contains('tb-hidden') && h.offsetParent ? h.textContent : ''; });
  await tap('Backspace'); await sleep(1200); s = await st();
  ok(s0.phase === 'play' && s.phase === 'play' && s.mode === 'play' && s.worlds === s0.worlds && !s.front, 'built game: Backspace does nothing in a level', JSON.stringify({ before: s0, after: s }));
  ok(!hint, 'built game: no back-to-editor hint on the HUD', hint);
  rows.push({ case: 'game', tap: s.phase, again: '', hold: '', holdEd: '', pause: '', panel: '', restart: '' });
  await ev(() => { try { window.app.runner?.dispose(); } catch (e) {} window.app.runner = null; window.app.exitPlay(); });
}
// HUD: the back-to-editor hint is on screen in an editor play-test
{
  await ev(() => window.__p2.load(window.__p2.base())); await sleep(600); await tap(); await waitMode('play'); await sleep(500);
  const hint = await ev(() => { const h = document.querySelector('.hud-tabhint'); return h && !h.classList.contains('tb-hidden') ? h.textContent : ''; });
  ok(/editor/i.test(hint), 'play-test: the HUD shows the back-to-editor hint', hint); await shot('hud-hint');
  await tap('Backspace'); await waitMode('edit');
}
const errs = A.errors.filter((e) => !/favicon|404/.test(e));
await A.close();
for (const r of rows) log(`  ${r.case.padEnd(11)} tap:${r.tap.padEnd(5)} again:${r.again.padEnd(5)} hold:${r.hold.padEnd(5)} holdEd:${r.holdEd.padEnd(5)} pause:${r.pause.padEnd(5)} panel:${r.panel.padEnd(5)} restart:${r.restart}`);
finish({ name: 'p2_tab', status: fails.length ? 'FAIL' : 'PASS', summary: `${checks} checks over ${rows.length} cases; ${fails.length} failed; ${errs.length} page errors`, metrics: { checks, cases: rows.length, fails: fails.length }, offenders: [...fails, ...errs.slice(0, 5).map((e) => 'page: ' + e)] });
