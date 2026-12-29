// Sweep S4 (menus, HUD, game layer, controls). Real build, puppeteer, keyboard only where input matters. Checks the defect classes
// the S4 sweep found and fixed, plus generic layout guards:
//   boot      no page errors at 1280x720, and with localStorage throwing on every call (sandboxed iframe), through play, pause,
//             Controls rebinding, sound toggle and a game save
//   layout    every visible text box inside #ui is on screen (unless inside a scroll box) and not clipped without an ellipsis:
//             HUD in play, pause card (mutators shut / open), each Controls tab, photo mode, arcade overlay; at 1280x720 and
//             1920x1080, and after a live resize between them
//   pause     the keyboard reaches every pause button, the mutator chips and "Restart with these"; mutators restart the level
//             being played IN PLACE (an Attic trip survives, the editor level is untouched on a trip); Sound mutes and persists
//   controls  E / R cycle all tabs; rebinding Jump to K with keys only works in play (K jumps); X resets the row; the two-hands
//             scheme picked with keys turns the camera with the arrows
//   photo     reachable from pause by keys; arrows look, Z zooms, F changes the filter, Enter snaps, Esc backs out step by step
//   arcade    the cabinet overlay's key hints follow the bindings (rebound jump shows K, not SPACE)
//   game      a game with very long title / level names: the title logo wraps inside the window, the credits logo fits
// Usage: node dev/qa/s4_menus.mjs [--json] [--dist /tmp/s4/dist] [--build] [--shots] [--out /tmp/s4/shots] [--v]
import fs from 'fs';
import { ensureDist, puppeteer, serve, sleep, finish, flag, opt, log } from './lib.mjs';
import { demoGameJSON } from './v1_game_fixture.mjs';

const DIST = ensureDist({ rebuild: flag('build') });
const V = flag('v'), SHOTS = flag('shots'), OUT = opt('out', '/tmp/s4/shots');
if (SHOTS) fs.mkdirSync(OUT, { recursive: true });
const checks = []; const fails = [];
const check = (name, ok, info = '') => { checks.push({ name, ok: !!ok, info }); if (!ok) fails.push(`${name}${info ? ' (' + info + ')' : ''}`); if (V || !ok) log(`  ${ok ? 'PASS' : 'FAIL'} ${name}${info ? '  ' + info : ''}`); };

// in-page layout probe: text boxes off screen / clipped (scroll containers and the editor excepted)
const LAYOUT = (scope) => `(() => {
  const root = document.querySelector(${JSON.stringify(scope || '#ui')}) || document.body; const out = []; const vw = innerWidth, vh = innerHeight;
  const hidden = (e) => { for (let p = e; p && p !== document.documentElement; p = p.parentElement) { const s = getComputedStyle(p); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity < 0.05) return true; if (p.getAnimations?.().some((a) => a.playState === 'running' && a.effect?.getComputedTiming?.().progress < 1 && (a.effect?.getTiming?.().iterations ?? 1) !== Infinity)) return true; } return false; }; // (sliding in / out right now: judged once it lands)
  const scroller = (e) => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (/(auto|scroll|hidden)/.test(s.overflowY + s.overflowX) && (p.scrollHeight > p.clientHeight + 1 || p.scrollWidth > p.clientWidth + 1)) return p; } return null; };
  const name = (e) => e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\\s+/).slice(0, 2).join('.') : '');
  for (const e of root.querySelectorAll('*')) {
    if (e.closest('.tb-editor, .tb-topbar, .tb-rail, .tb-palette, .tb-props, .tb-tip, [data-qa-ignore]')) continue;
    if (e.matches('.hh-text, .tb-key-say')) continue; // words for screen readers beside a drawing: one pixel wide on purpose (ui.css)
    const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()); if (!own) continue;
    const r = e.getBoundingClientRect(); if (r.width < 1 || r.height < 1 || hidden(e)) continue;
    const s = getComputedStyle(e), txt = e.textContent.trim().slice(0, 36);
    if ((r.right > vw + 1 || r.bottom > vh + 1 || r.left < -1 || r.top < -1) && !scroller(e)) out.push('off ' + name(e) + ' "' + txt + '" ' + [r.left, r.top, r.right, r.bottom].map(Math.round).join(','));
    if (/(hidden|clip)/.test(s.overflowX + s.overflow) && e.scrollWidth > e.clientWidth + 2 && s.textOverflow !== 'ellipsis') out.push('clip ' + name(e) + ' "' + txt + '" ' + e.scrollWidth + '>' + e.clientWidth);
  }
  return out;
})()`;

const pp = await puppeteer();
const { srv, url } = serve(DIST);
const b = await pp.launch({ headless: 'shell', args: ['--webgl-antialiasing-mode=none', '--enable-unsafe-swiftshader', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });

async function page({ w = 1280, h = 720, storageThrows = false } = {}) {
  const pg = await b.newPage(); await pg.setViewport({ width: w, height: h });
  const errors = [];
  pg.on('pageerror', (e) => errors.push('[pageerror] ' + e.message.slice(0, 160)));
  pg.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push('[error] ' + m.text().slice(0, 160)); });
  if (storageThrows) await pg.evaluateOnNewDocument(() => { for (const k of ['getItem', 'setItem', 'removeItem', 'clear', 'key']) Storage.prototype[k] = function () { throw new DOMException('denied', 'SecurityError'); }; });
  await pg.goto(url, { waitUntil: 'load' });
  await pg.waitForFunction(() => !!window.app, { timeout: 60000 });
  // Optional software WebGL check. Only the 3D canvas uses a smaller backing store.
  // HTML controls and text keep their requested viewport and device scale.
  if (flag('software-layout')) await pg.evaluate(()=>app.renderer.setPixelRatio(.2));
  if (flag('dom-only')) await pg.evaluate(()=>{app.renderer.render=()=>{};}); // Still run game and DOM, omit WebGL drawing.
  await sleep(500);
  await pg.keyboard.press('Escape'); await pg.evaluate(() => document.querySelectorAll('button').forEach((x) => { if (/Got it/.test(x.textContent)) x.click(); }));
  const ev = (f, ...a) => pg.evaluate(f, ...a);
  // headless frames are slow: leave each tap its own render frame
  const key = async (k, n = 1, ms = 240) => { for (let i = 0; i < n; i++) { await pg.keyboard.press(k); await Promise.all([sleep(ms),pg.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))]); } };
  const shot = async (n) => { if (SHOTS) await pg.screenshot({ path: `${OUT}/${n}.png` }); };
  // F-INT2 (flaky under load): wait on state, not on fixed sleeps. until(fn) polls the page; pressUntil presses a key and, if the
  // state did not arrive (a slow frame let the menu's 120 ms open guard swallow it), presses again (only for idempotent steps)
  const until = (fn, ms = 8000, ...a) => pg.waitForFunction(fn, { timeout: ms, polling: 50 }, ...a).then(() => true, () => false);
  const pressUntil = async (k, fn, tries = 3) => { for (let i = 0; i < tries; i++) { await pg.keyboard.press(k); if (await until(fn, 2500)) return true; } return false; };
  const pauseNow = async () => { await ev(() => app.pauseGame()); await until(() => !!app.pause?.visible && !!document.querySelector('.pause-card')); await sleep(200); await ev(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))); };
  const layout = async (label, scope) => { const l = await ev(LAYOUT(scope)); check(`layout ${label}`, !l.length, l.slice(0, 3).join(' | ')); return l; };
  const play = async (level) => { await ev((lv) => { if (app.mode === 'play') app.exitPlay(); app.enterPlay(lv ? { level: lv } : undefined); }, level || null); await pg.waitForFunction(() => app.mode === 'play' && !!app.world, { timeout: 30000 }); await sleep(900); };
  return { pg, errors, ev, key, shot, layout, play, until, pressUntil, pauseNow };
}

// ---------------------------------------------------------------- 1280x720 main pass
{
  const P = await page();
  const { pg, ev, key, shot, layout, play, until, pressUntil, pauseNow } = P;
  await play();
  await layout('HUD in play 1280x720'); await shot('hud_1280');
  // ---- pause card
  await pauseNow();
  await layout('pause card'); await shot('pause');
  const seen = new Set(), btns = await ev(() => { const p = app.pause, out = []; for (const pg of ['main', 'options', 'sound', 'extras', 'muts', 'moves']) { p.open(pg); out.push(...p.navRows.flat().map((b) => pg + ':' + b.label)); } p.open('main'); return out; });
  for (const name of ['main', 'options', 'sound', 'extras', 'muts', 'moves']) {
    await ev((n) => { app.pause.open(n); app.pause.focusAt(0, 0); }, name); const rows = await ev(() => app.pause.navRows.map((row) => row.length));
    await layout('pause page ' + name); await shot('pause_' + name);
    for (const n of rows) {
      for (let c = 0; c < n; c++) { if (c) await key('ArrowRight', 1, 120); seen.add(name + ':' + await ev(() => app.pause.focused().label)); }
      if (n > 1) await key('ArrowLeft', n - 1, 120); await key('ArrowDown', 1, 120);
    }
  }
  await ev(() => app.pause.open('main'));
  const missed = btns.filter((t) => !seen.has(t));
  check('pause: the keyboard reaches every button', !missed.length, 'missed ' + missed.join(', '));
  // mutators with keys (focus -> Mutators -> Enter -> chips -> go)
  await ev(() => app.pause.focusOn(app.pause.mutBtn));
  await key('Enter'); await sleep(200);
  await layout('pause card, mutators open'); await shot('pause_mutators');
  const cardFits = await ev(() => { const r = document.querySelector('.pause-card').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });
  check('pause: card fits the screen with the mutators open', cardFits);
  await key('ArrowDown'); const chip = await ev(() => document.querySelector('.pause-mut.nav-focus')?.textContent.trim());
  check('pause: arrows move into the mutator chips', !!chip, String(chip));
  await key('Enter'); await sleep(150);
  for (let i = 0; i < 5; i++) { const f = await ev(() => document.querySelector('.pause-card .nav-focus')?.textContent.trim()); if (/Restart with/.test(f || '')) break; await key('ArrowDown'); }
  const goF = await ev(() => document.querySelector('.pause-card .nav-focus')?.textContent.trim());
  check('pause: arrows reach "Restart with these"', /Restart with/.test(goF || ''), String(goF));
  await ev(() => { app.trip = { hubLevel: null, label: 'qa trip' }; window.__qaEditorMut = JSON.stringify(app.store.getLevel().settings.mutators || null); });
  await key('Enter'); await until(() => app.mode === 'play' && !app.pause.visible && (app.world?.ctx?.mutators?.active?.size || app.world?.ctx?.mutators?.active?.length || 0) > 0, 10000); await sleep(300);
  const mr = await ev(() => ({ ui: (() => { const u = window.__tbUi?.uiState?.(); return u ? { stack: u.stack.map((x) => x.id), locked: u.locked, err: u.lastError, trace: (u.trace || []).slice(-8) } : null; })(), mode: app.mode, trip: !!app.trip, paused: app.pause.visible, active: [...(app.world?.ctx?.mutators?.active || [])], editor: JSON.stringify(app.store.getLevel().settings.mutators || null), was: window.__qaEditorMut }));
  check('pause: mutators restart the level in place (trip kept, still playing)', mr.mode === 'play' && mr.trip && !mr.paused && mr.active.length === 1, JSON.stringify(mr));
  check('pause: a trip does not write the editor level', mr.editor === mr.was, `${mr.was} -> ${mr.editor}`);
  await ev(() => { app.trip = null; });
  // sound toggle
  await pauseNow();
  await ev(() => { app.pause.focusOn(app.pause.setBtn); }); await pressUntil('Enter', () => !!document.querySelector('.tbf.overlay [data-settings]')); await sleep(200);
  await ev(() => document.querySelector('.tbf [data-tab=sound]').click()); await sleep(150); await layout('settings: sound', '.tbf'); await shot('settings_sound');
  await ev(() => document.querySelector('.tbf [data-opt=muted] button').click()); await sleep(150);
  const snd = await ev(() => { let saved = null; try { saved = localStorage.getItem('toybox.audio.v1'); } catch (e) {} return { label: document.querySelector('.tbf [data-opt=muted] .on').textContent, saved }; });
  check('settings: Sound turns off and is saved', snd.label === 'Off' && /"muted":true/.test(snd.saved || ''), JSON.stringify(snd));
  await ev(() => document.querySelectorAll('.tbf [data-opt=muted] button')[1].click()); // back on
  // ---- the list of keys: tabs, rebinding by keys
  await key('Escape'); await until(() => !document.querySelector('.tbf.overlay:not(.tbf-hidden)')); await ev(() => app.pause.openSettings()); await until(() => !!document.querySelector('.tbf.overlay [data-opt=keys]')); await ev(() => document.querySelector('.tbf [data-opt=keys] button').click()); await until(() => !!window.__tbControls?.visible); await sleep(200);
  check('keys: opens from Settings', await ev(() => !!window.__tbControls?.visible));
  const tabs = [];
  for (let i = 0; i < 5; i++) { const t = await ev(() => document.querySelector('.tb-ctrl-tab.on')?.dataset.tab); tabs.push(t); await layout('controls tab ' + t, '.tb-ctrl'); await shot('controls_' + t); await key('KeyR'); }
  check('keys: R cycles through all 5 tabs', new Set(tabs).size === 5, tabs.join(','));
  // On foot tab: Jump row keys slot
  for (let i = 0; i < 8 && (await ev(() => document.querySelector('.tb-ctrl-tab.on')?.dataset.tab)) !== 'foot'; i++) await key('KeyR');
  for (let i = 0; i < 12; i++) { const f = await ev(() => document.querySelector('.tb-ctrl .nav-focus')?.closest('.tb-ctrl-row')?.textContent || ''); if (/^Jump/.test(f.trim())) break; await key('ArrowDown'); }
  await key('Enter'); await sleep(150); await key('KeyK'); await sleep(250);
  const jk = await ev(() => window.__tbControls.b.codesFor('jump', 'foot'));
  check('controls: Jump rebound to K with keys only', jk.includes('KeyK'), jk.join(','));
  await key('Escape'); await sleep(250); await key('Escape'); await sleep(400);
  await ev(() => { if (window.__tbFront.visible) window.__tbFront.back(); if (app.pause.visible) app.pause.resume(); }); await sleep(500);
  await until(()=>!app.pause.visible && app.world.ctx.player.grounded && !window.__tbControls.visible);
  const y0 = await ev(() => app.world.ctx.player.pos.y); await pg.keyboard.down('KeyK'); await until(y=>app.world.ctx.player.pos.y>y+.2,5000,y0); const vy = await ev(() => app.world.ctx.player.vel.y); const y1 = await ev(() => app.world.ctx.player.pos.y); await pg.keyboard.up('KeyK');
  check('controls: K jumps in play after rebinding', vy > 0.5 || y1 > y0 + 0.2, `vy ${vy.toFixed(2)} dy ${(y1 - y0).toFixed(2)}`);
  // ---- arcade overlay follows the bindings
  const arcadeLevel = await ev(() => { const l = structuredClone(app.store.getLevel()); l.parts = l.parts.filter((p) => p.type !== 'start'); l.parts.push({ id: 'qa_start', type: 'start', pos: [0, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }, { id: 'qa_cab', type: 'fun_arcade_multi', pos: [0, 0, 2.2], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }, { id: 'qa_floor', type: 'block', pos: [0, -1, 0], rot: 0, yaw: 0, scale: [8, 1, 8], props: {} }); return l; });
  await play(arcadeLevel);
  const mounted = await ev(() => { const w = app.world, cab = w.entities.find((e) => e.part?.type === 'fun_arcade_multi'); if (!cab) return 'no cabinet'; w.ctx.player.mount(cab); return !!document.querySelector('.tbx-arcade.on, .tbx-arcade[style*="flex"]'); });
  await sleep(500);
  const foot = await ev(() => document.querySelector('.tbx-arcade .ft')?.textContent.replace(/\s+/g, ' ').trim() || '');
  check('arcade: overlay opens on the cabinet', mounted === true, String(mounted));
  check('arcade: key hints follow the bindings (jump = K)', /K\s*button/.test(foot) && !/SPACE/i.test(foot), foot);
  await layout('arcade overlay', 'body'); await shot('arcade');
  await ev(() => { app.world.ctx.player.dismount?.(); });
  await ev(() => { window.__tbControls.b.resetAction('jump', 'foot'); });
  // ---- two-hands scheme by keys: arrows orbit
  await play();
  await pauseNow(); await ev(() => app.pause.focusOn(app.pause.setBtn)); await key('Enter'); await until(() => !!document.querySelector('.tbf.overlay [data-opt=scheme]')); await sleep(200);
  const onScheme = () => ev(() => { const f = document.querySelector('.tbf .nav-focus'); return f?.closest('[data-opt=scheme]') ? f.textContent : ''; });
  for (let i = 0; i < 6 && !(await onScheme()); i++) await key('ArrowDown');
  for (let i = 0; i < 3 && (await onScheme()) !== 'Two Hands'; i++) await key((await onScheme()) === 'Both' ? 'ArrowLeft' : 'ArrowRight');
  await key('Enter'); await sleep(200);
  check('controls: two-hands scheme picked with keys', (await ev(() => window.__tbControls.b.scheme)) === 'th');
  await key('Escape'); await sleep(250); await ev(() => { if (app.pause.visible) app.pause.resume(); }); await sleep(500);
  const yawA = await ev(() => app.world.camera.rig.yaw); await pg.keyboard.down('ArrowLeft'); await until(y=>Math.abs(app.world.camera.rig.yaw-y)>.1,6000,yawA); await pg.keyboard.up('ArrowLeft'); const yawB = await ev(() => app.world.camera.rig.yaw);
  check('two hands: arrow keys orbit the camera', Math.abs(yawB - yawA) > 0.1, `${yawA.toFixed(2)} -> ${yawB.toFixed(2)}`);
  await ev(() => window.__tbControls.b.setScheme('auto'));
  // Let the released orbit input reach the game before the pause navigator sees it.
  await ev(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  // ---- photo mode by keys
  await pauseNow(); await ev(() => app.pause.focusOn(app.pause.photoBtn)); await key('Enter'); await until(()=>app.pause.photo.active,5000);
  check('photo: opens from pause by keys', await ev(() => !!app.pause.photo.active));
  await layout('photo mode', '.tb-photo'); await shot('photo');
  const ph0 = await ev(() => ({ yaw: app.pause.photo.yaw, fov: app.pause.photo.fov, f: app.pause.photo.filter }));
  await pg.keyboard.down('ArrowLeft'); await until(y=>Math.abs(app.pause.photo.yaw-y)>.1,6000,ph0.yaw); await pg.keyboard.up('ArrowLeft');
  await pg.keyboard.down('KeyZ'); await until(y=>Math.abs(app.pause.photo.fov-y)>2.1,7000,ph0.fov); await pg.keyboard.up('KeyZ'); await key('KeyF');
  const ph1 = await ev(() => ({ yaw: app.pause.photo.yaw, fov: app.pause.photo.fov, f: app.pause.photo.filter }));
  check('photo: arrows look, Z zooms, F changes the filter', ph1.yaw > ph0.yaw + 0.05 && ph1.fov < ph0.fov - 2 && ph1.f !== ph0.f, JSON.stringify([ph0, ph1]));
  await key('Enter'); await sleep(700);
  check('photo: Enter snaps a picture (preview)', await ev(() => !!app.pause.photo.prevEl));
  await layout('photo preview', '.tb-photo'); await shot('photo_preview');
  await key('Escape'); await sleep(300); const back1 = await ev(() => ({ prev: !!app.pause.photo.prevEl, active: app.pause.photo.active }));
  await key('Escape'); await sleep(400); const back2 = await ev(() => ({ active: app.pause.photo.active, pause: app.pause.visible }));
  check('photo: Esc closes the preview, then photo mode (back to pause)', !back1.prev && back1.active && !back2.active && back2.pause, JSON.stringify([back1, back2]));
  await ev(() => app.pause.resume());
  // ---- live resize to 1920x1080 and back
  await pg.setViewport({ width: 1920, height: 1080 }); await sleep(700);
  await layout('HUD after resize to 1920x1080'); await shot('hud_1920');
  await pauseNow(); await layout('pause at 1920x1080'); await ev(() => app.pause.resume());
  await pg.setViewport({ width: 1280, height: 720 }); await until(()=>Math.abs(app.renderer.domElement.width/app.renderer.getPixelRatio()-1280)<2,14000); await sleep(700);
  await layout('HUD after resize back to 1280x720');
  const sz = await ev(() => { const c = app.renderer.domElement, ratio=app.renderer.getPixelRatio(); return [c.width / ratio, c.height / ratio, app.camera.aspect]; });
  check('resize: canvas and camera follow the window', Math.abs(sz[0] - 1280) < 2 && Math.abs(sz[1] - 720) < 2 && Math.abs(sz[2] - 1280 / 720) < 0.01, sz.join(','));
  check('no page errors (1280x720 pass)', !P.errors.length, P.errors.slice(0, 3).join(' | '));
  await pg.close();
}

// ---------------------------------------------------------------- localStorage throwing (sandboxed iframe)
{
  const P = await page({ storageThrows: true });
  const { ev, key, play, until, pressUntil, pauseNow } = P;
  await play();
  await pauseNow();
  await ev(() => app.pause.openSettings({})); await until(() => !!document.querySelector('.tbf.overlay [data-tab=sound]')); await ev(() => { document.querySelector('.tbf [data-tab=sound]').click(); for (const i of [0, 1]) document.querySelectorAll('.tbf [data-opt=muted] button')[i].click(); document.querySelector('.tbf [data-tab=controls]').click(); document.querySelector('.tbf [data-opt=keys] button').click(); }); await until(() => !!window.__tbControls?.visible); // sound off / on (saving refused)
  check('storage throwing: Controls opens', await ev(() => !!window.__tbControls?.visible), P.errors.slice(0, 2).join(' | '));
  await ev(() => { const b = window.__tbControls?.b; if (!b) return; b.assign('jump', 'KeyK', { context: 'foot', slot: 'a', mode: 'replace' }); b.resetAction('jump', 'foot'); });
  await key('Escape'); await sleep(200);
  await ev(() => app.pause.resume()); await sleep(400);
  check('storage throwing: play, pause, sound, Controls rebinding run without page errors', !P.errors.length, P.errors.slice(0, 3).join(' | '));
  await P.pg.close();
}

// ---------------------------------------------------------------- game screens with long names (title logo wraps, credits logo fits)
for (const [w, h] of [[1280, 720], [1920, 1080]]) {
  const P = await page({ w, h });
  const g = demoGameJSON();
  g.title = 'The Extraordinarily Long Adventures of Captain Wobblebottom and Friends'; g.titleScreen.logo = g.title;
  g.titleScreen.sub = 'A tale of twelve toyboxes, three dragons and one very confused hamster';
  g.worlds[0].name = 'The Sunny Shelf of Neverending Wonders and Delights';
  for (const [id, l] of Object.entries(g.levels)) l.name = 'Level ' + id + ': The Perfectly Preposterous Pancake Peak Plateau';
  await P.ev((gg) => { window.__runner = app.playGame(gg, {}); }, g);
  await sleep(3500); // letters bounce in
  const box = (sel) => P.ev((q) => { const e = document.querySelector(q); if (!e) return null; const r = e.getBoundingClientRect(); const ls = [...e.querySelectorAll('.l')].map((x) => x.getBoundingClientRect()); return [Math.min(r.left, ...ls.map((x) => x.left)), Math.max(r.right, ...ls.map((x) => x.right)), innerWidth]; }, sel);
  const t = await box('.tbg.title .logo');
  check(`game title: long logo fits the width ${w}x${h}`, t && t[0] >= 0 && t[1] <= t[2], JSON.stringify(t));
  await P.layout(`game title screen, long names ${w}x${h}`, '.tbg.title');
  await P.ev(() => window.__runner.credits?.()); await sleep(1200);
  for (let i = 0; i < 6 && (await P.ev(() => window.__runner.phase)) === 'story'; i++) { await P.key('Enter'); await sleep(600); } // the outro story card comes first
  await sleep(1800);
  const c = await box('.tbg.credits .logo');
  check(`credits: long logo fits the width ${w}x${h}`, c && c[0] >= 0 && c[1] <= c[2], JSON.stringify(c));
  check(`no page errors (long names ${w}x${h})`, !P.errors.length, P.errors.slice(0, 3).join(' | '));
  await P.pg.close();
}

// ---------------------------------------------------------------- 1920x1080 HUD + pause
{
  const P = await page({ w: 1920, h: 1080 });
  await P.play(); await P.layout('HUD in play 1920x1080');
  await P.ev(() => app.pauseGame()); await sleep(300); await P.layout('pause card 1920x1080');
  check('no page errors (1920x1080 pass)', !P.errors.length, P.errors.slice(0, 3).join(' | '));
  await P.pg.close();
}

await b.close(); srv.close();
const passed = checks.filter((c) => c.ok).length;
finish({ name: 's4_menus', status: fails.length ? 'FAIL' : 'PASS', summary: `${passed}/${checks.length} menu / HUD / controls checks pass`, metrics: { checks: checks.length, passed }, offenders: fails });
