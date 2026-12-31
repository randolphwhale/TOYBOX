// "When the hero dies" in the real editor: the presets and the five rows for a game and a level, the way back, one placed piece. Then the level is
// played: he falls, the enemy is back and the coin is not. The rules themselves: comeBack.test.mjs.
//   npx vite build --outDir /tmp/qa/dist && node dev/qa/successor/comeBackBrowser.test.mjs [--dist DIR] [--shots DIR]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { openApp, DIST, opt, sleep, finish, log } from '../lib.mjs';
const shots = opt('shots', null); if (shots) mkdirSync(shots, { recursive: true });
const { pg, errors, close } = await openApp(opt('dist', DIST), { width: 1280, height: 800 });
const offenders = []; let n = 0; const ev = (f, a) => pg.evaluate(f, a);
if (shots) await pg.setViewport({ width: 1280, height: 800, deviceScaleFactor: 2 });
const shot = (name) => shots && pg.screenshot({ path: `${shots}/${name}.png` });
const test = async (name, fn) => { n++; try { await fn(); log('  PASS', name); } catch (e) { offenders.push(`${name}: ${String(e.message).slice(0, 240)}`); log('  FAIL', name, e.message); await shot('fail' + n); } };
const L = { version: 1, name: 'One', settings: { sky: 'day' }, ext: {}, parts: [['start', [0, 0, 4]], ['block', [0, -1, 0], {}, [16, 1, 16]], ['coin', [3, 0, 0]], ['enemy_walker', [-4, 0, -6]]].map(([type, pos, props = {}, scale = [1, 1, 1]], i) => ({ id: 'p' + i, type, pos, rot: 0, yaw: 0, scale, props })) };
let root = 'body'; const click = (row, v) => ev(([r, k, x]) => { const b = [...document.querySelectorAll(`${r} [data-comeback=${k}] button[data-v="${x}"]`)].find((e) => e.getClientRects().length); if (!b) throw new Error('no ' + k + ' ' + x); b.click(); }, [root, row, v]).then(() => sleep(300));
const see = () => ev((r) => { const q = (s) => [...document.querySelectorAll(r + ' ' + s)].filter((e) => e.getClientRects().length); return { preset: q('[data-comeback=preset] .on').map((e) => e.dataset.v).join(), rows: Object.fromEntries(q('.cb-row').map((e) => [e.dataset.comeback, e.querySelector('.on')?.dataset.v || ''])), note: q('[data-comeback=note]')[0]?.textContent, cut: q('.cb-row label, .cb-row button').filter((e) => e.scrollWidth > e.clientWidth + 1).length }; }, root);
const level = () => ev(() => { const s = app.store.getLevel().settings; return { onDeath: s.onDeath ?? null, comeBack: s.comeBack ?? null }; });
const levelPanel = async () => { await ev(() => { app.editor.clearSelection(); app.editor.ui.showLevelSettings(); }); await sleep(500); await ev(() => document.querySelector('[data-comeback=preset]').scrollIntoView({ block: 'center' })); await sleep(150); };
try {
  await test('the whole game: every level, or kind by kind', async () => {
    await ev((l) => { const B = window.__tbGameBoard; B.newGame({ title: 'Come back' }); B.openGameBoard(app.editor); B.openSheet('saves'); }, L); await sleep(900); root = '.gb-td-right';
    let s = await see(); assert.equal(s.preset, ''); assert.deepEqual(Object.values(s.rows), ['', '', '', '', '']); await click('currency', 'stay'); s = await see(); assert.equal(s.rows.currency, 'stay'); assert.equal(s.rows.enemies, ''); assert.match(s.note, /every level/);
    assert.deepEqual(await ev(() => window.__tbGameBoard.currentGame().options.comeBack), { currency: 'stay' }); await ev(() => document.querySelector('.gb-td-right .cb-kinds').scrollIntoView({ block: 'center' })); await shot('game');
    await click('currency', 'stay'); assert.equal((await see()).rows.currency, ''); await click('preset', 'keep'); assert.deepEqual(Object.values((await see()).rows), Array(5).fill('stay')); await click('enemies', 'back'); s = await see(); assert.equal(s.rows.enemies, 'back'); assert.equal(s.cut, 0);
  });
  await test('a level: what the game says, its own, the way back, a preset', async () => {
    root = 'body'; await ev(() => { const B = window.__tbGameBoard; B.editLevel(Object.keys(B.currentGame().levels)[0]); }); await sleep(900); await ev(() => window.__tbGameBoard.closeGameBoard()); await levelPanel();
    let s = await see(); assert.equal(s.preset, ''); assert.equal(s.rows.enemies, 'back'); assert.equal(s.rows.currency, 'stay'); assert.match(s.note, /^Enemies go back.*Everything else stays/); assert.equal(s.cut, 0); await shot('level-game');
    await click('currency', 'back'); assert.deepEqual(await level(), { onDeath: null, comeBack: { currency: 'back' } }); await ev(() => document.querySelector('[data-comeback=currency] .dy-back').click()); await sleep(300); assert.deepEqual(await level(), { onDeath: null, comeBack: null });
    await click('preset', 'checkpoint'); s = await see(); assert.equal(s.preset, 'checkpoint'); assert.deepEqual(Object.values(s.rows), Array(5).fill('back')); await click('currency', 'stay'); assert.deepEqual(await level(), { onDeath: 'checkpoint', comeBack: { currency: 'stay' } }); assert.match((await see()).note, /^Currency stays/); await shot('level');
    await click('currency', 'back'); assert.deepEqual(await level(), { onDeath: 'checkpoint', comeBack: null }); await ev(() => app.editor.undo()); await sleep(300); assert.deepEqual((await level()).comeBack, { currency: 'stay' });
  });
  await test('one placed piece', async () => {
    await ev((l) => { app.editor.addParts(l.parts.slice(2).map(({ id, ...p }) => p), 'pieces'); const e = app.store.getLevel().parts.find((p) => p.type === 'enemy_walker'); window.E = e.id; app.editor.setSelection([e.id]); }, L); await sleep(900);
    const open = () => ev(() => { const s = [...document.querySelectorAll('.tb-xsec')].find((e) => /When the hero dies/.test(e.textContent)); if (!s) return null; if (!s.querySelector('[data-dies]')) s.querySelector('button,[role=button],.tb-xhead')?.click(); return true; }); assert.ok(await open(), 'no section'); await sleep(400);
    const text = await ev(() => document.querySelector('[data-dies]').selectedOptions[0].textContent); assert.equal(text, 'As enemies do here (comes back)'); await ev(() => { const s = document.querySelector('[data-dies]'); s.value = 'stay'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(400);
    assert.equal(await ev(() => app.store.getLevel().parts.find((p) => p.id === E).props.$dies), 'stay'); await ev(() => document.querySelector('[data-dies]').scrollIntoView({ block: 'center' })); await shot('piece');
    await ev(() => app.editor.undo()); await sleep(300); assert.equal(await ev(() => app.store.getLevel().parts.find((p) => p.id === E).props.$dies ?? null), null);
  });
  await test('played: the enemy is back, the coin is not', async () => {
    await ev((l) => { app.store.setLevel ? app.store.setLevel(l) : app.store.load(l); }, { ...L, settings: { sky: 'day', onDeath: 'checkpoint', comeBack: { currency: 'stay' } } }); await sleep(400); await ev(() => app.enterPlay()); for (let i = 0; i < 100 && !(await ev(() => !!app.world?.player && app.mode === 'play')); i++) await sleep(150);
    const run = (s) => ev((k) => { for (let i = 0; i < k * 60; i++) app.world.update(1 / 60); }, s), now = () => ev(() => ({ coins: app.world.game.coins, hud: app.hud.cCoin.v.textContent, foe: app.world.entities.filter((e) => e.part.type === 'enemy_walker' && !e.dead).length, coin: app.world.entities.filter((e) => e.part.type === 'coin').length, dead: app.world.player.dead }));
    await run(0.5); assert.equal((await now()).foe, 1); await ev(() => { const w = app.world; w.player.teleport({ x: 3, y: 0.05, z: 0 }); w.entities.find((e) => e.part.type === 'enemy_walker').die('poof'); }); await run(1.5); let s = await now(); assert.deepEqual([s.coins, s.foe, s.coin], [1, 0, 0]); await shot('before');
    await ev(() => app.world.player.teleport({ x: 0, y: 0.05, z: 7 })); await pg.keyboard.down('KeyS'); for (let i = 0; i < 40 && !(await now()).dead; i++) await run(0.3); await pg.keyboard.up('KeyS'); assert.ok((await now()).dead, 'he did not fall'); await run(1.6); await sleep(1200);
    s = await now(); assert.deepEqual([s.coins, s.hud, s.foe, s.coin, s.dead], [1, '1', 1, 0, false]); await shot('after');
  });
  await test('played: a star saves progress, he comes back at the start', async () => {
    await ev(() => app.exitPlay?.()); await sleep(600); await ev((l) => { app.store.setLevel ? app.store.setLevel(l) : app.store.load(l); }, { ...L, settings: { sky: 'day', onDeath: 'checkpoint' }, parts: [...L.parts, { id: 'st', type: 'bonus_star', pos: [-3, 0, 2], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }, { id: 'c9', type: 'coin', pos: [6, 0, 2], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }] }); await sleep(400); await ev(() => app.enterPlay()); for (let i = 0; i < 100 && !(await ev(() => !!app.world?.byId?.get('c9') && app.mode === 'play')); i++) await sleep(150);
    const run = (s) => ev((k) => { for (let i = 0; i < k * 60; i++) app.world.update(1 / 60); }, s), to = async (x, z) => { await ev(([a, b]) => app.world.player.teleport({ x: a, y: 0.05, z: b }), [x, z]); await run(1.5); };
    await run(0.5); await to(3, 0); await to(-3, 2); await to(6, 2); const now = () => ev(() => { const w = app.world; return { coins: w.game.coins, stars: w.game.stars, star: w.entities.some((e) => e.part.type === 'bonus_star'), coin: !!w.byId.get('c9'), dead: w.player.dead, x: Math.round(w.player.pos.x), z: Math.round(w.player.pos.z) }; });
    let s = await now(); assert.deepEqual([s.coins, s.stars], [2, 1]); await ev(() => app.world.player.teleport({ x: 0, y: -40, z: 0 })); s = await ev(() => { const w = app.world, p = w.player; let k = 0; while (!p.dead && k++ < 300) w.update(1 / 60); while (p.dead && k++ < 600) w.update(1 / 60); }).then(now); assert.deepEqual(s, { coins: 1, stars: 1, star: false, coin: true, dead: false, x: 0, z: 4 }); await shot('star');
  });
} catch (e) { offenders.push('crashed: ' + e.message); }
if (errors?.length) offenders.push(...[...new Set(errors)].slice(0, 4).map((e) => 'page error: ' + String(e).slice(0, 200)));
await close(); finish({ name: 'comeBackBrowser', status: offenders.length ? 'FAIL' : 'PASS', summary: `${n} tests`, metrics: { tests: n }, offenders, notes: [] });
