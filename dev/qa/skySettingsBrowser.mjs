// Sky settings in the real app (Playwright + Chromium, software GL): every control writes the right setting, undo, older levels, play display.
//   npx vite build --outDir /tmp/tb-dist --emptyOutDir && node dev/qa/skySettingsBrowser.mjs --dist /tmp/tb-dist [--shots dir]
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (k) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : null; };
const dist = arg('dist') || '/tmp/tb-dist', shots = arg('shots'); if (shots) fs.mkdirSync(shots, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const srv = http.createServer((q, r) => { let p = path.join(dist, q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
await new Promise((r) => srv.listen(0, r));
const LEVEL = { version: 1, name: 'Sky', settings: { sky: 'day', clock: { start: 21, speed: 2 }, weather: { kind: 'snow', intensity: 0.6 } }, ext: { v: 3, cutscenes: { Ending: { shots: [] } }, rules: [{ id: 'r', name: 'Bridge opens', when: { on: 'newDay', n: '2' }, then: [] }] },
  parts: [{ id: 'p1', type: 'start', pos: [0, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }, { id: 'p2', type: 'vendor_stall', pos: [4, 0, 4], rot: 0, scale: [1, 1, 1], props: { title: 'Bakery', stock: 'heart:4, key:9@day 2', opening: '8-18' } }] };
const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 1280, height: 1500 }, deviceScaleFactor: shots ? 2 : 1 }), pg = await ctx.newPage(), errors = [];
pg.setDefaultTimeout(8000); pg.on('pageerror', (e) => errors.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errors.push(m.text().slice(0, 300)); });
await pg.addInitScript((l) => { localStorage.setItem('toybox.coach.v1', '1'); if (!localStorage.getItem('toybox.autosave')) localStorage.setItem('toybox.autosave', JSON.stringify(l)); }, LEVEL);
await pg.goto(`http://localhost:${srv.address().port}/?notitle`); await pg.waitForFunction(() => !!window.app?.editor, null, { timeout: 90000 });
await pg.evaluate((l) => { app.renderer.setAnimationLoop(null); app.clock.getDelta = () => window.__dt; window.__dt = 0.05; window.step = (n = 1, dt = 0.05) => { window.__dt = dt; const r = app.renderer.render; app.renderer.render = () => {}; for (let i = 1; i < n; i++) app.frame(); app.renderer.render = r; app.frame(); }; app.editor.replaceLevel(l, 'test'); }, LEVEL);
await pg.keyboard.press('Escape');
let n = 0; const ok = (s) => { n++; console.log('ok', s); };
const S = () => pg.evaluate(() => structuredClone(app.store.getLevel().settings));
const snap = async (name, el = '.tbsky') => { if (!shots) return; await pg.waitForTimeout(200); const l = pg.locator(el); await l.screenshot({ path: path.join(shots, name + '.png') }); };
const click = async (t, scope = '.tbsky') => { await pg.locator(`${scope} button`, { hasText: t }).filter({ visible: true }).first().click(); await pg.waitForTimeout(120); };
const fold = async (t) => { await pg.locator('.tbsky-fold', { has: pg.locator('b', { hasText: new RegExp('^' + t + '$') }) }).click(); await pg.waitForTimeout(80); };
const fill = async (label, v) => { const e = pg.locator(`.tbsky [aria-label="${label}"]`).first(); await e.fill(String(v)); await e.blur(); await pg.waitForTimeout(120); };
try {
  await pg.evaluate(() => app.editor.ui.showLevelSettings()); await pg.waitForSelector('.tbsky-head');
  assert.equal(await pg.locator('.tbsky').count(), 0); assert.match(await pg.locator('.tbsky-head').innerText(), /2 minute days/); await snap('settings-entry', '.tbsky-head'); ok('one button in the level settings, which says what the sky does');
  await pg.locator('.tbsky-head').click(); await pg.waitForSelector('.tbsb .tbsky'); assert.deepEqual((await S()).clock, { start: 21, speed: 2 }); ok('it opens the skybox editor with the other sky settings on the right, and changes nothing');
  await fold('Days'); await click('Count down'); let s = await S();
  assert.equal(s.clock, undefined); assert.equal(s.time.mode, 'run'); assert.equal(s.time.start, 21); assert.equal(s.time.minutes, 2); assert.equal(s.time.total, 3); assert.equal(s.weather.kind, 'snow'); ok('first change takes over the old clock with the same values');
  await fill('Number of days', 5); await click('Lad wins'); await pg.locator('.tbsky [aria-label="Cutscene"]').selectOption('Ending'); s = await S(); assert.equal(s.time.total, 5); assert.deepEqual(s.time.end, { result: 'win', cutscene: 'Ending' }); await fold('Look'); await fold('What moves time'); await snap('settings-countdown'); ok('countdown, ending and cutscene');
  await pg.evaluate(() => app.editor.undo()); await pg.waitForTimeout(100); assert.equal((await S()).time.end.cutscene, undefined); ok('undo is one step');
  await fold('Days'); await fold('Weather'); await click('Changing'); await click('Add a special day'); s = await S(); assert.equal(s.weather.plan.every, 'day'); assert.equal(s.weather.plan.days.length, 1); await snap('settings-weather'); ok('changing weather and a special day');
  await fold('Weather'); await fold('Dates and seasons'); await click('This level has dates'); assert.match((await S()).time.dates.date, /^\d{4}-\d\d-\d\d$/); await fold('Dates and seasons');
  await fold('Try a week'); await pg.locator('.tbsky [aria-label="Try a condition"]').fill('day 2'); assert.match(await pg.locator('.tbsky-found').innerText(), /Not true/); await pg.locator('.tbsky-week button').nth(1).click(); let f = await pg.locator('.tbsky-found').innerText(); assert.match(f, /True at/); await snap('settings-week'); ok('try a week: day 2');
  await pg.locator('.tbsky .tbsky-words summary').click(); await pg.locator('.tbsky [aria-label="Hour"]').evaluate((e) => { e.value = 10; e.dispatchEvent(new Event('input')); }); f = await pg.locator('.tbsky-found').innerText(); assert.match(f, /Bakery\s+heart, key/); assert.match(f, /Bridge opens/); ok('shops and rules follow the day');
  assert.equal(await pg.evaluate(() => { const p = document.querySelector('.tbsky'); return [...p.querySelectorAll('*')].filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflow === 'visible').length; }), 0); ok('nothing spills out');
  await fold('Try a week'); await fold('What moves time'); for (const [t, m] of [['Only sleeping', 'sleep'], ['Only events', 'events'], ['The player', 'computer'], ['Nothing', 'still'], ['Time passes', 'run']]) { await click(t, '.tbsky-modes'); assert.equal((await S()).time.mode, m); } ok('five ways to move time');
  await fold('Look'); await fold('What moves time'); await fold('What moves time'); await snap('settings-open');
  { const now = (await S()).sky; await click('Sunset'); assert.equal((await S()).sky, 'sunset'); await pg.locator('.tbsb-top [aria-label="Undo"]').click(); await pg.waitForTimeout(150); assert.equal((await S()).sky, now); await pg.locator('.tbsb-top [aria-label="Redo"]').click(); await pg.waitForTimeout(150); assert.equal((await S()).sky, 'sunset'); ok('its changes are steps the editor can undo'); }
  await pg.locator('[data-act=switch]').click(); assert.equal((await S()).skybox.base, 'grass'); await pg.waitForTimeout(200);
  await pg.locator('.tbsky [aria-label="Ground"] button', { hasText: 'None' }).click(); assert.equal((await S()).skybox.floor, 0); assert.equal(await pg.evaluate(() => app.env.skybox.group.getObjectByName('skyboxMeadow').visible), false); await pg.locator('.tbsky [aria-label="Ground"] button', { hasText: 'One colour' }).click(); assert.equal((await S()).skybox.floor, undefined); assert(await pg.evaluate(() => app.env.skybox.group.getObjectByName('skyboxMeadow').visible)); ok('ground: one colour or none');
  await pg.locator('[data-act=done]').click(); await pg.waitForTimeout(300); assert.equal(await pg.locator('.tbsb').count(), 0);
  await pg.evaluate(() => { const p = app.editor; p.setSettings({ time: { v: 1, mode: 'sleep', start: 8, count: 'down', total: 3, show: ['day', 'time', 'weather'], end: { result: 'lose', text: 'The moon has fallen.' } }, weather: undefined, skybox: { v: 1, base: 'grass' } }, 't'); });
  await pg.evaluate(() => document.querySelectorAll('.tbsb-top').length ? window.SBclose?.() : 0); await pg.evaluate(() => app.enterPlay()); await pg.waitForFunction(() => app.mode === 'play' && app.world, null, { timeout: 30000 }); await pg.evaluate(() => step(20));
  assert.match(await pg.locator('.hud-sky').innerText(), /3 days left\s*8:00\s*Clear/); if (shots) await pg.screenshot({ timeout: 40000, path: path.join(shots, 'play-countdown.png') });
  await pg.evaluate(() => { app.world.ctx.sky.sleep(); step(8); }); if (shots) { await pg.waitForTimeout(500); await pg.screenshot({ timeout: 40000, path: path.join(shots, 'play-newday.png') }); } assert.match(await pg.locator('.hud-sky').innerText(), /2 days left/); ok('display while playing');
  await pg.evaluate(() => { const k = app.world.ctx.sky; k.sleep(); k.sleep(); step(16); }); if (shots) await pg.screenshot({ timeout: 40000, path: path.join(shots, 'play-lost.png') }); assert(await pg.evaluate(() => app.world.ctx.player.dead)); await pg.evaluate(() => step(24)); await pg.waitForTimeout(100); await pg.evaluate(() => step(6)); assert.equal(await pg.evaluate(() => app.world.ctx.sky.left), 3); assert.equal(await pg.locator('.hud-sky').count(), 1); ok('losing the countdown starts again');
  assert.deepEqual(errors, []); ok('no page errors');
} catch (e) { console.log('FAIL', e.stack, errors); if (shots) await pg.screenshot({ timeout: 40000, path: path.join(shots, 'fail.png') }); process.exitCode = 1; }
console.log(n + ' checks passed'); await b.close(); srv.close();
