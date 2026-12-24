// V1-02 Controls stream: browser check in the real build (puppeteer, 1280x720). Screenshots to /tmp/v1-02/shots.
//   node dev/qa/v1_controls_browser.mjs [--dist /tmp/v1-02/dist] [--build] [--json]
// 1. enter play, check both schemes move the hero / turn the camera with real key + mouse events (two hands: arrows orbit)
// 2. pause card (generated key list), Controls panel tabs, keyboard rebinding with a clash (Swap), persistence across a reload
// 3. no page errors
import fs from 'fs';
import { openApp, ensureDist, sleep, finish, log } from './lib.mjs';

const OUT = '/tmp/v1-02/shots'; fs.mkdirSync(OUT, { recursive: true });
const dist = ensureDist();
const res = { name: 'v1_controls_browser', status: 'PASS', summary: '', metrics: {}, offenders: [], notes: [] };
const bad = (m) => { res.offenders.push(m); res.status = 'FAIL'; log('  FAIL ' + m); };
const app = await openApp(dist, { width: 1280, height: 720 });
const { pg } = app;
const shot = async (n) => { await pg.screenshot({ path: `${OUT}/${n}.png` }); log('  shot ' + n); };
const key = async (code, ms = 60) => { await pg.keyboard.down(code); await sleep(ms); await pg.keyboard.up(code); };
const state = () => pg.evaluate(() => { const w = app.world; const p = w?.player; return { t: w?.ctx?.time, mode: app.mode, x: p?.pos.x, z: p?.pos.z, yaw: w?.camera?.yaw, paused: app.pause.visible, ctl: !!document.querySelector('.tb-ctrl:not(.tb-hidden)'), fam: document.body.dataset.inputFamily || '' }; });
try {
  await pg.evaluate(() => { try { localStorage.removeItem('toybox.controls.v1'); } catch (e) {} });
  await pg.evaluate(() => app.enterPlay()); await sleep(1500);
  // pointer lock is refused headless: the App shows the pause card; resume with Enter (keyboard) to get a live game
  let s = await state(); log('  after enterPlay', JSON.stringify(s));
  if (s.paused) { await key('Enter'); await sleep(300); }
  s = await state(); if (s.paused) bad('Enter did not resume from the pause card');
  // --- two hands: hold W + ArrowRight -> hero moves, camera turns
  const s0 = await state();
  // headless SwiftShader renders slowly and the game clamps dt, so judge against GAME time, not wall time
  await pg.keyboard.down('KeyW'); await sleep(1200); await pg.keyboard.up('KeyW'); await sleep(200);
  const s1 = await state();
  await pg.keyboard.down('ArrowRight'); await sleep(1200); await pg.keyboard.up('ArrowRight'); await sleep(300);
  const s2 = await state(); log('  TH run', JSON.stringify(s1), JSON.stringify(s2));
  const moved = Math.hypot(s1.x - s0.x, s1.z - s0.z), turned = Math.abs(s2.yaw - s1.yaw), gt = s1.t - s0.t, gt2 = s2.t - s1.t;
  res.metrics.thMoved = +moved.toFixed(2); res.metrics.thTurned = +turned.toFixed(2); res.metrics.gameSecs = +(gt + gt2).toFixed(2);
  if (moved < 3 * gt) bad('two hands: W did not move the hero (' + moved.toFixed(2) + ' m in ' + gt.toFixed(2) + ' game s)');
  if (turned < 0.75 * (gt2 - 0.3)) bad('two hands: arrow orbit did not turn the camera (' + turned.toFixed(2) + ' rad in ' + gt2.toFixed(2) + ' game s)');
  if (s2.fam !== 'th') bad('arrows did not switch prompts to two hands (family ' + s1.fam + ')');
  await shot('01_play_th');
  // --- hold R shows the retry ring (radial)
  await pg.keyboard.down('KeyR'); await sleep(250); await pg.waitForFunction(() => !!document.querySelector('.tb-retry.on'), { timeout: 3000 }).catch(() => {}); const ring = await pg.evaluate(() => !!document.querySelector('.tb-retry.on')); await shot('02_retry_ring'); await pg.keyboard.up('KeyR'); await sleep(200);
  if (!ring) bad('hold-to-retry ring not shown');
  // --- P pauses; pause card lists generated keys
  await key('KeyP'); await sleep(400); s = await state(); if (!s.paused) bad('P did not pause');
  await shot('03_pause_th');
  const keysText = await pg.evaluate(() => document.querySelector('.pause-keys')?.innerText || '');
  if (!/Interact/.test(keysText) || !/Attack/.test(keysText)) bad('pause key list missing rows');
  // --- open Controls from the pause menu with the keyboard: Down twice -> Options, Enter, Enter -> Controls
  await key('ArrowDown'); await sleep(80); await key('ArrowDown'); await sleep(80); await key('Enter'); await sleep(250); await key('Enter'); await sleep(500);
  s = await state(); if (!s.ctl) bad('Controls panel did not open from the pause menu');
  await shot('04_controls_scheme');
  // next tab (R) -> On foot
  await key('KeyR'); await sleep(300); await shot('05_controls_foot');
  // focus the Attack row's Two-hands slot: rows are action rows; walk down until the focused row is attack
  for (let i = 0; i < 12; i++) { const a = await pg.evaluate(() => document.querySelector('.tb-ctrl .nav-focus')?.dataset.action); if (a === 'attack') break; await key('ArrowDown', 40); await sleep(60); }
  await key('ArrowRight'); await sleep(80); // slot B (two hands)
  const focus = await pg.evaluate(() => { const f = document.querySelector('.tb-ctrl .nav-focus'); return f ? f.dataset.action + '.' + f.dataset.slot : ''; });
  if (focus !== 'attack.b') bad('could not focus attack slot B (' + focus + ')');
  await key('Enter'); await sleep(200); await shot('06_capture');
  await key('KeyE'); await sleep(250); // E is Interact -> clash prompt
  const clash = await pg.evaluate(() => document.querySelector('.tb-ctrl-note')?.innerText || '');
  await shot('07_clash');
  if (!/already/.test(clash)) bad('no clash prompt when binding E to attack (' + clash + ')');
  await key('Enter'); await sleep(400); // Swap is focused first
  const saved = await pg.evaluate(() => { try { return JSON.parse(localStorage.getItem('toybox.controls.v1') || 'null'); } catch (e) { return 'ERR'; } });
  log('  saved', JSON.stringify(saved));
  if (!saved?.binds?.foot?.attack) bad('rebinding not saved');
  await shot('08_after_swap');
  // camera tab: nudge mouse sensitivity with the keyboard
  for (let i = 0; i < 3; i++) { await key('KeyR'); await sleep(150); }
  await key('ArrowRight'); await sleep(120); await key('ArrowRight'); await sleep(120);
  await shot('09_camera_tab');
  for (let i = 0; i < 2; i++) { await key('KeyR'); await sleep(150); } await shot('10_menus_tab');
  await key('Escape'); await sleep(300); s = await state(); if (s.ctl) bad('Esc did not close the Controls panel'); if (!s.paused) bad('closing Controls should return to the pause card');
  await shot('11_pause_after');
  // --- reload: rebinding persists
  await pg.reload({ waitUntil: 'load' }); await pg.waitForFunction(() => !!window.app, { timeout: 60000 }); await sleep(800);
  const after = await pg.evaluate(async () => { const m = await import(Array.from(document.scripts).find((s) => /app\.js/.test(s.src))?.src || './assets/app.js').catch(() => null); void m; try { return JSON.parse(localStorage.getItem('toybox.controls.v1')); } catch (e) { return null; } });
  if (JSON.stringify(after?.binds) !== JSON.stringify(saved?.binds)) bad('bindings changed across reload');
  // live check: in play, the swapped key does attack (E now on attack slot B?) -> verify via the live input mapping
  await pg.evaluate(() => app.enterPlay()); await sleep(1200);
  const live = await pg.evaluate(() => { const i = app.world?.input; return i ? { attack: i.bindings.codesFor('attack'), action: i.bindings.codesFor('action') } : null; });
  log('  live after reload', JSON.stringify(live));
  if (!live?.attack?.includes('KeyE')) bad('after reload, E is not bound to attack in play');
  // --- keys + mouse: forced KM scheme, mouse look via pointer events is unavailable headless (no pointer lock): check the mapping only
  res.notes.push('headless Chrome refuses pointer lock: mouse look / LMB are covered by the node scheme bot (v1_controls_bot.mjs)');
} catch (e) { bad('THROW ' + (e?.stack || e).toString().slice(0, 300)); }
const errs = app.errors.filter((e) => !/WebGL|GPU|pointer ?lock|Failed to load resource/i.test(e));
if (errs.length) { res.notes.push(...errs.slice(0, 5)); bad(errs.length + ' page errors: ' + errs[0]); }
await app.close();
res.summary = res.status === 'PASS' ? `real build: two-hands play, retry ring, pause list, Controls rebinding + clash swap, persistence across reload (shots in ${OUT})` : `${res.offenders.length} problems`;
finish(res);
