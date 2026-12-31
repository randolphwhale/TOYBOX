// The remade Map Marker, Level Gate and Campsite, and the Level Zone, in the real editor and game. The rules: places.test.mjs.
//   npx vite build --outDir /tmp/qa/dist && node dev/qa/successor/placesBrowser.test.mjs [--dist DIR] [--shots DIR]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { openApp, DIST, opt, sleep, finish, log } from '../lib.mjs';

const shots = opt('shots', null); if (shots) mkdirSync(shots, { recursive: true });
const { pg, errors, close } = await openApp(opt('dist', DIST), { width: 1280, height: 900 });
const offenders = []; let n = 0;
const test = async (name, fn) => { n++; try { await fn(); log('  PASS', name); } catch (e) { offenders.push(`${name}: ${String(e.message).slice(0, 200)}`); log('  FAIL', name, e.message); } };
const shot = (name) => shots && pg.screenshot({ path: `${shots}/${name}.png` }), ev = (f, a) => pg.evaluate(f, a);
const until = async (f, a, ms = 30000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(150)) if (await ev(f, a)) return; throw new Error('waited for ' + f); };
const level = (settings, parts = []) => ({ version: 1, name: 'Map', settings: { sky: 'day', ...settings }, ext: {}, parts: [['start', [0, 0, 4]], ['block', [0, -1, 0], {}, [16, 1, 16]], ...parts].map(([type, pos, props = {}, scale = [1, 1, 1]], i) => ({ id: 'p' + i, type, pos, rot: 0, yaw: 0, scale, props })) });
const load = async (...a) => { await ev((x) => { if (app.mode === 'play') app.exitPlay(); app.store.load(x); app.editor.clearSelection(); }, level(...a)); await sleep(500); };
const key = async (k) => { await pg.keyboard.press(k); await sleep(350); }, play = async () => { await ev(() => app.enterPlay()); await until(() => app.mode === 'play' && !!app.world?.ctx.player); await sleep(1200); };
const pick = async (id) => { await ev((i) => app.editor.setSelection([i]), id); await sleep(500); }, props = (id) => ev((i) => app.store.getLevel().parts.find((p) => p.id === i).props, id);

const open = (id) => ev((i) => { const d = document.querySelector(`[data-one="${i}"]`); d.open = true; d.scrollIntoView({ block: 'start' }); }, id), change = async (sel, v) => { assert(await ev(([s, x]) => { const e = document.querySelector(s); if (!e) return false; e.value = x; e.dispatchEvent(new Event('change', { bubbles: true })); return true; }, [sel, v]), sel); await sleep(350); }, set = () => ev(() => app.store.getLevel().settings);
try {
  await test('each is found by searching', async () => {
    await load({}); for (const w of ['Map Marker', 'Level Gate', 'Level Zone', 'Campsite']) { await pg.click('.tb-palette .tb-search input', { clickCount: 3 }); await pg.keyboard.type(w); await until((x) => document.querySelector('.tb-palette').innerText.includes(x), w); } await key('Escape');
  });
  const ALL = [['level_gate', [0, 0, -6], { need: 'item', item: 'old_key' }], ['campsite', [4, 0, 0]], ['map_marker', [-4, 0, 0], { name: 'Old Well' }], ['rpg_level_zone', [-5, 0, -4], { min: 2, max: 4 }, [0.5, 0.5, 0.5]]];
  await test('their settings', async () => {
    await load({}, ALL); await pick('p2'); await shot('gate'); assert(await ev(() => [...document.querySelectorAll('.tb-right select, .tb-props select')].some((s) => [...s.options].some((o) => o.textContent === 'Old Key'))), 'things to choose from');
    await pick('p3'); await shot('camp'); await pick('p4'); await shot('marker'); await pick('p5'); await shot('zone');
  });
  await test('in play: the gate opens, he sleeps by the fire', async () => {
    await play(); await shot('play'); await ev(() => app.world.ctx.bag.add('old_key', 1)); await sleep(500); await shot('opening'); await sleep(1600); await shot('open');
    await ev(() => { app.world.game.hearts = 1; app.world.player.teleport({ x: 4, y: 0.1, z: 1.7 }); }); await sleep(900); await shot('by-the-fire'); await ev(() => app.world.entities.find((e) => e.part?.type === 'campsite').interact()); await sleep(550); await shot('asleep'); await sleep(3500); assert.equal(await ev(() => app.world.game.hearts), 3); await shot('awake');
  });
  await test('at night', async () => { await load({ sky: 'night' }, ALL.slice(0, 3)); await play(); await shot('night'); });
} finally { await close(); }
finish({ name: 'placesBrowser', status: offenders.length || errors.length ? 'FAIL' : 'PASS', summary: `${n} checks`, metrics: { checks: n }, offenders: [...offenders, ...errors.slice(0, 5)] });
