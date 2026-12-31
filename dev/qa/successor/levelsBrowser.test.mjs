// Lad's levels in the settings of a level and a game, the ring that shows them, and the Level Gate, in the real editor and game. The rules: levels.test.mjs.
//   npx vite build --outDir /tmp/qa/dist && node dev/qa/successor/levelsBrowser.test.mjs [--dist DIR] [--shots DIR]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { openApp, DIST, opt, sleep, finish, log } from '../lib.mjs';

const shots = opt('shots', null); if (shots) mkdirSync(shots, { recursive: true });
const { pg, errors, close } = await openApp(opt('dist', DIST), { width: 1280, height: 900 });
const offenders = []; let n = 0;
const test = async (name, fn) => { n++; try { await fn(); log('  PASS', name); } catch (e) { offenders.push(`${name}: ${String(e.message).slice(0, 200)}`); log('  FAIL', name, e.message); } };
const shot = (name) => shots && pg.screenshot({ path: `${shots}/${name}.png` }), ev = (f, a) => pg.evaluate(f, a);
const until = async (f, a, ms = 30000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(150)) if (await ev(f, a)) return; throw new Error('waited for ' + f); };
const level = (settings, parts = []) => ({ version: 1, name: 'Levels', settings: { sky: 'day', ...settings }, ext: {}, parts: [['start', [0, 0, 4]], ['block', [0, -1, 0], {}, [16, 1, 16]], ...parts].map(([type, pos, props = {}, scale = [1, 1, 1]], i) => ({ id: 'p' + i, type, pos, rot: 0, yaw: 0, scale, props })) });
const load = async (...a) => { await ev((x) => { if (app.mode === 'play') app.exitPlay(); app.store.load(x); app.editor.setSelection([app.store.getLevel().parts.find((p) => p.type === 'start').id]); }, level(...a)); await sleep(500); };
const change = (key, v, i = 0) => ev(([k, x, n]) => { const e = document.querySelectorAll(`[data-levels="${k}"]`)[n]; e.scrollIntoView({ block: 'center' }); e.value = x; e.dispatchEvent(new Event('change', { bubbles: true })); }, [key, String(v), i]).then(() => sleep(400));
const stored = () => ev(() => app.store.getLevel().settings.levels), text = () => ev(() => document.querySelector('[data-levels=on]').closest('.tb-row').parentElement.textContent), has = (k) => ev((x) => !!document.querySelector(`[data-levels="${x}"]`), k);

try {
  await test('the settings: three choices, and the rest only while he has levels', async () => {
    await load({}); assert.equal(await has('top'), false); assert.match(await text(), /Lad has none/); await change('on', 'off'); assert.deepEqual(await stored(), { on: false }); await change('on', 'on'); assert.equal((await stored()).top, 10); await change('top', 5); await change('first', 20); await change('from-coin', 2); assert.match(await text(), /Level 5 takes 230 XP in all/);
    await change('add', 'damage'); await change('add', 'move:wallKick'); await change('at', 3); await change('when', 'at', 1); await change('at', 4, 0); const s = await stored(); assert.deepEqual(s.gives, [{ id: 'hearts', value: 1, every: 1 }, { id: 'damage', value: 10, at: 4 }, { id: 'move:wallKick', at: 3 }]); assert.deepEqual([s.top, s.first, s.from.coin], [5, 20, 2]);
    await ev(() => document.querySelector('[data-levels=on]').scrollIntoView({ block: 'start' })); await shot('settings'); await ev(() => document.querySelector('[data-levels=add]').scrollIntoView({ block: 'end' })); await shot('settings2'); await change('on', ''); assert.equal(await stored(), undefined);
  });
  await test('a Level Gate alone gives him levels, and says so', async () => { await load({}, [['rpg_level_gate', [0, 0, -5], { need: 'level', value: 3 }]]); assert.match(await text(), /because a Level Gate/); assert.equal(await has('top'), true); });
  await test('in play: the ring, the gate, a level, and no RPG', async () => {
    await load({ levels: { on: true, first: 20, more: 5 } }, [['rpg_level_gate', [0, 0, -4], { need: 'level', value: 3 }], ['enemy_walker', [5, 0, -4]]]); await ev(() => app.enterPlay()); await until(() => app.mode === 'play' && !!app.world?.ctx.growth); await sleep(1500);
    const ring = () => ev(() => { const e = document.querySelector('.hud-count.level'); return [!e.classList.contains('tb-hidden') && e.getBoundingClientRect().width > 0, e.querySelector('.hx-num').textContent]; }); assert.deepEqual(await ring(), [true, 'Level 1']); await shot('play1'); await ev(() => { app.world.ctx.growth.giveXp(12); }); await sleep(700); await shot('play2');
    await ev(() => { app.world.ctx.growth.giveXp(40); }); await sleep(900); await shot('play3'); await until(() => document.querySelector('.hud-count.level .hx-num').textContent === 'Level 3'); await sleep(600); assert.deepEqual(await ev(() => [Object.keys(app.world.ctx.kits), app.world.entities.find((e) => e.part?.type === 'rpg_level_gate').open, app.world.game.maxHearts]), [[], true, 5]); await shot('play4');
  });
  await test('a level without levels has no ring', async () => { await load({}); await ev(() => app.enterPlay()); await until(() => app.mode === 'play' && !!app.world); await sleep(800); assert.equal(await ev(() => document.querySelector('.hud-count.level').classList.contains('tb-hidden')), true); });
  await test('the whole game', async () => {
    await ev(() => { app.exitPlay(); const B = window.__tbGameBoard; B.newGame({ title: 'Levels' }); B.openGameBoard(app.editor); B.openSheet('settings'); }); await sleep(900); await ev(() => { for (const e of document.querySelectorAll('.tb-xsec [data-levels]')) e.removeAttribute('data-levels'); });
    await change('on', 'on'); await change('top', 7); assert.deepEqual(await ev(() => { const l = window.__tbGameBoard.currentGame().options.levels; return [l.on, l.top]; }), [true, 7]); await shot('game');
  });
} finally { await close(); }
finish({ name: 'levelsBrowser', status: offenders.length || errors.length ? 'FAIL' : 'PASS', summary: `${n} checks`, metrics: { checks: n }, offenders: [...offenders, ...errors.slice(0, 5)] });
