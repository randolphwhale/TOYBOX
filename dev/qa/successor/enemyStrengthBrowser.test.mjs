// Level, Health, Damage and XP in the panel of an enemy, and the enemy level of a place, in the real editor and game. The rules: enemyStrength.test.mjs.
//   npx vite build --outDir /tmp/qa/dist && node dev/qa/successor/enemyStrengthBrowser.test.mjs [--dist DIR] [--shots DIR]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { openApp, DIST, opt, sleep, finish, log } from '../lib.mjs';

const shots = opt('shots', null); if (shots) mkdirSync(shots, { recursive: true });
const { pg, errors, close } = await openApp(opt('dist', DIST), { width: 1280, height: 900 });
const offenders = []; let n = 0;
const test = async (name, fn) => { n++; try { await fn(); log('  PASS', name); } catch (e) { offenders.push(`${name}: ${String(e.message).slice(0, 200)}`); log('  FAIL', name, e.message); } };
const shot = (name) => shots && pg.screenshot({ path: `${shots}/${name}.png` }), ev = (f, a) => pg.evaluate(f, a);
const until = async (f, a, ms = 30000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(150)) if (await ev(f, a)) return; throw new Error('waited for ' + f); };
const level = (settings, parts = []) => ({ version: 1, name: 'Strength', settings: { sky: 'day', ...settings }, ext: {}, parts: [['start', [0, 0, 4]], ['block', [0, -1, 0], {}, [16, 1, 16]], ...parts].map(([type, pos, props = {}, scale = [1, 1, 1]], i) => ({ id: 'p' + i, type, pos, rot: 0, yaw: 0, scale, props })) });
const load = async (...a) => { await ev((x) => { if (app.mode === 'play') app.exitPlay(); app.store.load(x); app.editor.clearSelection(); }, level(...a)); await sleep(500); };
const FOE = ['enemy_walker', [0, 0, 0]], own = () => ev(() => { const p = app.store.getLevel().parts.find((x) => x.type === 'enemy_walker').props || {}; return Object.fromEntries(Object.entries(p).filter(([k]) => k[0] === '$')); });
const box = (l) => `[data-sec=species] input.tb-num[aria-label="${l}"]`, read = () => ev(() => ['Level', 'Health', 'Damage', 'XP'].map((l) => document.querySelector(`[data-sec=species] input.tb-num[aria-label="${l}"]`)?.value));
const type = (l, v) => ev(([s, x]) => { const e = document.querySelector(s); e.value = x; e.dispatchEvent(new Event('change', { bubbles: true })); }, [box(l), String(v)]).then(() => sleep(350));
const select = async () => { await ev(() => app.editor.setSelection([app.store.getLevel().parts.find((x) => x.type === 'enemy_walker').id])); await sleep(500); await ev(() => document.querySelector('[data-sec=species]').scrollIntoView({ block: 'center' })); };

try {
  await test('the panel: Level moves the other three, an adjustment is kept, and no Rank', async () => {
    await load({}, [FOE]); await select(); assert.deepEqual(await read(), ['Auto', '1', '1', '1']); assert.equal(await ev(() => /Rank/.test(document.querySelector('[data-sec=species]').textContent)), false); await shot('auto');
    await type('Level', 6); assert.deepEqual(await read(), ['6', '2.1', '1.8', '6']); assert.deepEqual(await own(), { $lvl: 6 });
    await type('Health', 4.2); assert.deepEqual(await own(), { $lvl: 6, $hp: 2 }); await type('Level', 11); assert.deepEqual(await read(), ['11', '6.4', '2.5', '11']); await shot('adjusted');
    await ev(() => document.querySelector('[data-sec=species] [aria-label="Back to what its level gives: Health"]').click()); await sleep(350); assert.deepEqual(await read(), ['11', '3.2', '2.5', '11']); await type('Level', 'auto'); assert.deepEqual(await own(), {}); assert.deepEqual(await read(), ['Auto', '1', '1', '1']);
  });
  await test('an enemy that was an elite shows its health, and can go back', async () => {
    await load({}, [['enemy_walker', [0, 0, 0], { $rank: 'elite' }]]); await select(); assert.deepEqual(await read(), ['Auto', '2.2', '1', '3']); await ev(() => document.querySelector('[data-sec=species] [aria-label="Back to what its level gives: Health"]').click()); await sleep(350); assert.deepEqual([await read(), await own()], [['Auto', '1', '1', '1'], {}]);
  });
  await test('the enemy level of a level, and play without RPG', async () => {
    await load({}, [FOE]); const row = 'input.tb-num'; await ev((s) => { const r = [...document.querySelectorAll('.tb-row')].find((x) => x.querySelector('label')?.textContent === 'Enemy level'), e = r.querySelector(s); r.scrollIntoView({ block: 'center' }); e.value = '6'; e.dispatchEvent(new Event('change', { bubbles: true })); }, row); await sleep(400);
    assert.equal(await ev(() => app.store.getLevel().settings.enemyLevel), 6); await shot('level'); await select(); assert.deepEqual(await read(), ['Auto', '2.1', '1.8', '6'], 'Auto shows what this place gives');
    await ev(() => app.enterPlay()); await until(() => app.mode === 'play' && !!app.world); await sleep(700); assert.deepEqual(await ev(() => [Object.keys(app.world.ctx.kits), app.world.entities.find((e) => e.part?.type === 'enemy_walker').strength.lvl]), [[], 6]); await shot('play');
  });
  await test('the whole game', async () => {
    await ev(() => { app.exitPlay(); const B = window.__tbGameBoard; B.newGame({ title: 'Strength' }); B.openGameBoard(app.editor); B.openSheet('settings'); }); await sleep(900);
    await ev(() => { const e = document.querySelector('[data-key=enemyLevel]'); e.scrollIntoView({ block: 'center' }); e.value = '9'; e.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(300); assert.equal(await ev(() => window.__tbGameBoard.currentGame().options.enemyLevel), 9); await shot('game');
  });
} finally { await close(); }
finish({ name: 'enemyStrengthBrowser', status: offenders.length || errors.length ? 'FAIL' : 'PASS', summary: `${n} checks`, metrics: { checks: n }, offenders: [...offenders, ...errors.slice(0, 5)] });
