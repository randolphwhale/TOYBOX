// Every setting of the player is in one place, once (w, 25 December 2026: "right now, there's 'options' and then there's 'settings'. 'options'
// has 'sound', but then 'settings' also has a 'sound' tab. same with controls"). The place is src/front/settings.js; the pause menu, the main
// menu and the editor all open it.
//   npx vite build --outDir /tmp/qa/dist && node dev/qa/successor/oneSettings.test.mjs [--dist DIR] [--shots DIR]
import assert from 'node:assert/strict';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { openApp, DIST, ROOT, opt, sleep, finish, log, aim } from '../lib.mjs';
const shots = opt('shots', null); if (shots) mkdirSync(shots, { recursive: true });
const offenders = []; let n = 0;
const test = async (name, fn) => { n++; try { await fn(); log('  PASS', name); } catch (e) { offenders.push(`${name}: ${String(e.message).slice(0, 600)}`); log('  FAIL', name, String(e.message).slice(0, 900)); } };
const TABS = ['controls', 'camera', 'sound', 'display', 'game', 'data'];

await test('no other file changes a setting of the player', () => {
  // the first-run questions ask one of them before there is a menu; the rest are the stores themselves
  const MAY = /^src\/(front\/(settings|firstrun)|input\/Bindings|App|audio\/(core|Sfx|index))\.js$/, bad = [];
  const walk = (d) => { for (const f of readdirSync(path.join(ROOT, d), { withFileTypes: true })) { const p = `${d}/${f.name}`; if (f.isDirectory()) walk(p); else if (/\.js$/.test(p) && !MAY.test(p)) readFileSync(path.join(ROOT, p), 'utf8').split('\n').forEach((l, i) => { const code = l.replace(/^\s*(\/\/|\*).*/, ''); if (/\b(mixer\.set|setMuted|setMusicVolume|setScheme|setOpt|writeSettings)\(|\bsetSettings\(\{ ?(display|game):/.test(code)) bad.push(`${p}:${i + 1} ${l.trim().slice(0, 90)}`); }); } };
  walk('src'); assert.deepEqual(bad, [], 'a setting belongs in src/front/settings.js; open it with app.openSettings({ params: { tab } })');
});

const { pg, errors, close } = await openApp(opt('dist', DIST), { width: 1280, height: 720 }); const ev = (f, a) => pg.evaluate(f, a);
const until = async (f, a, ms = 15000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(60)) if (await ev(f, a)) return; throw new Error('waited for ' + String(f).slice(0, 140)); };
const key = async (k) => { await pg.keyboard.press(k); await sleep(200); };
const list = () => ev(() => [...document.querySelectorAll('.tbf:not(.tbf-hidden) [data-opt]')].map((e) => ({ id: e.dataset.opt, title: e.querySelector('.lbl b').textContent, now: e.querySelector('input') ? e.querySelector('input').value : e.querySelector('.on')?.textContent })));
const tabTo = async (t) => { await ev((x) => document.querySelector(`.tbf [data-tab="${x}"]`).click(), t); await sleep(150); };
const every = {};
try {
  await ev(() => { // what somebody saved with the old Options and Controls pages
    localStorage.setItem('toybox.audio.v1', JSON.stringify({ ...JSON.parse(localStorage.getItem('toybox.audio.v1') || '{}'), music: 0.35, ui: 0.65 }));
    localStorage.setItem('toybox.controls.v1', JSON.stringify({ v: 3, scheme: 'km', thPreset: 'ijkl', binds: {}, opts: { runToggle: true, doubleTapRun: false, aimMode: 'toggle', holdRetry: false, mouseSens: 1.75, invertY: true } }));
  });
  await pg.reload({ waitUntil: 'load' }); await until(() => !!window.app?.editor, null, 60000);
  await test("from the editor's Help menu: the same Settings, and its keys stay in it", async () => {
    const parts = await ev(() => app.store.getLevel().parts.length); await ev(() => app.openSettings()); await until(() => !!document.querySelector('.tbf.overlay [data-settings]')); await sleep(300); await key('Delete'); await key('KeyT'); if (shots) await pg.screenshot({ path: `${shots}/editor.png` });
    assert.equal(await ev(() => app.store.getLevel().parts.length), parts); await key('Escape'); await until(() => !window.__tbFront.visible);
  });
  await ev(() => app.enterPlay({})); await until(() => app.mode === 'play' && !!app.world?.player, null, 60000); await sleep(500);
  await test('the pause menu holds no setting, only the way to them', async () => {
    await ev(() => app.pauseGame()); await until(() => app.pause.visible); const words = [];
    for (const p of ['main', 'extras', 'muts', 'moves']) { await ev((x) => app.pause.open(x), p); await sleep(80); words.push(...await ev(() => app.pause.navRows.flat().map((b) => b.label))); if (shots) await pg.screenshot({ path: `${shots}/pause-${p}.png` }); }
    assert.equal(words.filter((w) => w === 'Settings').length, 1); assert.deepEqual(words.filter((w) => /^(Options|Sound|Muted|Volume|Music|Effects|Menus|Controls|Camera|Display)$/.test(w)), []);
    assert.equal(await ev(() => document.querySelectorAll('.pause [role=slider],.pause input').length), 0);
  });
  await test('Settings: every setting once, whatever tab it is on, and what was saved is still there', async () => {
    await ev(() => { app.pause.open('main'); app.pause.focusOn(app.pause.setBtn); }); await key('Enter'); await until(() => !!document.querySelector('.tbf.overlay [data-settings]')); await sleep(300);
    const seen = [], where = {}; for (const t of TABS) { await tabTo(t); for (const o of await list()) { seen.push(o); every[o.id] = o.now; for (const k of [o.id, o.title.toLowerCase()]) (where[k] ||= new Set()).add(t + ' > ' + o.title); } if (shots) { await pg.screenshot({ path: `${shots}/${t}.png` }); await ev(() => { const s = document.querySelector('.tbf-scroll'); s.scrollTop = s.scrollHeight; }); await sleep(150); await pg.screenshot({ path: `${shots}/${t}-end.png` }); } }
    assert.equal(new Set(seen.map((o) => o.id)).size, seen.length, 'twice: ' + seen.map((o) => o.id).filter((x, i, a) => a.indexOf(x) !== i)); assert.deepEqual(Object.entries(where).filter(([, w]) => w.size > 1).map(([k, w]) => k + ': ' + [...w]), []);
    for (const id of ['scheme', 'preset', 'doubleTapRun', 'runToggle', 'aimMode', 'holdRetry', 'keys', 'cursorHide', 'mouseSens', 'keyLook', 'invertX', 'invertY', 'muted', 'master', 'music', 'sfx', 'ui']) assert.ok(id in every, id + ' is missing');
    assert.deepEqual(['music', 'ui', 'scheme', 'preset', 'doubleTapRun', 'runToggle', 'aimMode', 'holdRetry', 'mouseSens', 'invertY'].map((k) => every[k]), ['35', '65', 'Keys + Mouse', 'I J K L', 'Off', 'Toggle', 'Toggle', 'Instant', '1.75', 'On']);
  });
  await test('a level slides by key and by mouse, and is saved', async () => {
    await tabTo('sound'); const saved = () => ev(() => JSON.parse(localStorage.getItem('toybox.audio.v1')).music); const focus = () => ev(() => document.querySelector('.tbf .nav-focus')?.closest('[data-opt]')?.dataset.opt); for (let i = 0; i < 8 && (await focus()) !== 'music'; i++) await key('ArrowDown'); assert.equal(await focus(), 'music');
    await key('ArrowRight'); assert.equal(await saved(), 0.4); await key('ArrowLeft'); await key('ArrowLeft'); assert.equal(await saved(), 0.3);
    const [x, y, w] = await ev(() => { const r = document.querySelector('[data-opt=music] input').getBoundingClientRect(); return [r.x, r.y + r.height / 2, r.width]; }); await aim(pg, x + w * 0.3, y); await pg.mouse.down(); await pg.mouse.move(x + w * 0.8, y, { steps: 4 }); await pg.mouse.up(); await sleep(100); const v = await saved(); assert.ok(v >= 0.7 && v <= 0.9, 'after the drag: ' + v);
  });
  await test('the list of keys opens from Settings, holds keys only, and goes back there', async () => {
    await tabTo('controls'); await ev(() => document.querySelector('[data-opt=keys] button').click()); await until(() => !!window.__tbControls?.visible); await sleep(300); if (shots) await pg.screenshot({ path: `${shots}/keys.png` });
    assert.deepEqual(await ev(() => window.__tbControls.tabBtns.map((b) => b.dataset.tab)), ['foot', 'vehicle', 'swimclimb', 'menu', 'editor']); await key('Escape'); await until(() => !window.__tbControls.visible); assert.ok(await ev(() => !!document.querySelector('.tbf.overlay [data-settings=controls]')));
    await key('Escape'); await until(() => !window.__tbFront.visible && app.pause.visible); await ev(() => app.pause.hide());
  });
  await test('a rule that asks how to play opens the Controls tab, and the world waits', async () => {
    await ev(() => window.__tbUi.closeAll()); await ev(() => app.openSettings({ params: { tab: 'controls' } })); await until(() => !!document.querySelector('.tbf.overlay [data-settings=controls]')); assert.equal(await ev(() => window.__tbUi.pausesSim()), true); await ev(() => document.querySelector('.tbf-back').click()); await until(() => !window.__tbFront.visible); assert.equal(await ev(() => window.__tbUi.uiState().stack.filter((x) => x.id !== 'resume').length), 0);
  });
  assert.deepEqual(errors, []);
} catch (e) { offenders.push(String(e.stack || e).slice(0, 400)); }
await close(); finish({ name: 'oneSettings', status: offenders.length ? 'FAIL' : 'PASS', summary: `${n} checks, ${Object.keys(every).length} settings`, metrics: { checks: n }, offenders, notes: [] });
