// The map in the real editor and game: the journal's page, travelling, the small map, Map Rooms, the pause menu, its settings. The rules: map.test.mjs.
//   npx vite build --outDir /tmp/qa/dist && node dev/qa/successor/mapBrowser.test.mjs [--dist DIR] [--shots DIR]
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
const HILLS = [['block', [0, -1, -26], {}, [10, 1, 14]], ['block', [14, -1, -30], {}, [8, 3, 8]], ['block', [15, -1, -31], {}, [4, 5, 4]], ['block', [-16, -1, -24], {}, [9, 1, 9]], ['block', [0, -1, -52], {}, [22, 1, 14]], ['water_pool', [-16, 0, -44], {}, [2, 1, 2]], ['tree', [-18, 0, -26]], ['tree', [-13, 0, -21]], ['tree', [6, 0, -50]], ['tree', [9, 0, -55]],
  ['waypost', [3, 0, -2], { name: 'Village' }], ['waypost', [-14, 0, -26], { name: 'Mill' }], ['waypost', [0, 0, -50], { name: 'Far Shore' }], ['rpg_map_marker', [15, 4, -31], { name: 'top', label: 'Lookout' }], ['rpg_loot_chest', [2, 0, -28]], ['rpg_quest_giver', [-3, 0, 1], { name: 'Mo', wander: 0 }]];
const Q = { walk: { name: 'Up to the lookout', start: 'level', steps: [{ type: 'reach', tag: 'top' }] }, bread: { name: 'Bread', giver: 'Mo', steps: [{ type: 'talk' }] } }, visit = async (x, y, z) => { await ev((p) => app.world.player.teleport({ x: p[0], y: p[1], z: p[2] }), [x, y, z]); await sleep(700); };
const page = async () => { await key('KeyT'); await until(() => !!document.querySelector('.jr-map canvas')); await sleep(1500); };

try {
  await test('the page: ground, unseen places, pins, travelling with the keys', async () => {
    await load({ quests: Q, systems: { map: { on: true } } }, HILLS); await play(); await visit(3, 0.1, -1); await visit(0, 0.1, -18); await visit(-14, 0.1, -25); await visit(0, 0.1, -26); await shot('small'); assert(await ev(() => document.querySelector('.hud-map').getBoundingClientRect().width > 40)); await page(); await shot('page');
    assert.deepEqual(await ev(() => [...document.querySelectorAll('.jr-side [data-post]')].map((b) => b.textContent.replace(/\d+ m away/, ''))), ['Village', 'Mill']); for (let i = 0; i < 9; i++) { if (await ev(() => !!document.querySelector('.jr-side [data-post].nav-focus'))) break; await key(i ? 'ArrowDown' : 'ArrowRight'); } assert(await ev(() => !!document.querySelector('.jr-side [data-post].nav-focus')), 'the keys reach it'); await sleep(900); await shot('chosen'); await key('KeyQ'); await sleep(900); assert(!(await ev(() => !!document.querySelector('.jr')))); assert(await ev(() => Math.abs(app.world.player.pos.x - 3) < 1), 'he is there'); await shot('there');
  });
  await test('other pages beside it, and the pause menu', async () => { await ev(() => app.world.ctx.bag.add('heart_tonic', 2)); await key('KeyG'); await sleep(900); await ev(() => document.querySelector('.jr-tabs [data-page=bag]').click()); await sleep(900); await shot('bag'); assert(await ev(() => document.querySelector('.jr-lad').getBoundingClientRect().width > 100)); await key('Escape'); await key('Escape'); await sleep(700); await shot('pause'); });
  await test('everything there from the start, no travelling', async () => { await load({ map: { on: true, fog: false, travel: 'off' } }, HILLS.filter((p) => p[0] !== 'waypost')); await play(); await page(); await shot('open'); await key('Escape'); });
  await test('Map Rooms', async () => { await load({}, [['mv_room', [0, 0, 0], { name: 'Hall', area: 'Keep' }], ['mv_room', [0, 0, -14], { name: 'Stairs', area: 'Keep' }], ['mv_room', [0, 0, -44], { name: 'Cellar', area: 'Deep' }], ['block', [0, -1, -16], {}, [6, 1, 14]]]); await play(); await sleep(600); await page(); await shot('rooms'); await key('Escape'); });
  // w, 31 Dec 2026: "searching waypost brings up nothing"
  await test('the Waypost: found by searching, dark until he comes by, lit from then on', async () => {
    await load({}); await pg.click('.tb-palette .tb-search input'); await pg.keyboard.type('waypost'); await until(() => /Waypost/.test(document.querySelector('.tb-palette').innerText)); await shot('search'); await key('Escape');
    await load({}, [['waypost', [0, 0, -8], { name: 'Mill' }], ['lamp_post', [4, 0, -8]], ['wooden_signpost', [-4, 0, -8]]]); await pick('p2'); await shot('editor'); await play();
    const lit = () => ev(() => { const o = app.world.ctx.entities.find((e) => e.isWaypost).object3D; return [o.getObjectByName('lit').visible, o.getObjectByName('dark').visible]; });
    assert.deepEqual(await lit(), [false, true]); await shot('dark'); await visit(1, 0.1, -6.4); assert.deepEqual(await lit(), [true, false]); await shot('found'); await sleep(2500); await shot('lit');
    await key('KeyQ'); await until(() => !!document.querySelector('.jr-map canvas')); await key('Escape');
  });
  await test('its settings', async () => { await load({}, HILLS); await ev(() => app.editor.ui.showLevelSettings()); await sleep(400); await ev(() => document.querySelector('[data-map=on]').scrollIntoView({ block: 'center' })); await shot('settings'); await ev(() => { const s = document.querySelector('[data-map=fog]'); s.value = 'no'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(300); assert.equal(await ev(() => app.store.getLevel().settings.map.fog), false); });
} finally { await close(); }
finish({ name: 'mapBrowser', status: offenders.length || errors.length ? 'FAIL' : 'PASS', summary: `${n} checks`, metrics: { checks: n }, offenders: [...offenders, ...errors.slice(0, 5)] });
