// What dying costs, in the real editor and game: the controls of a game, a level, an area's zone; then a game played with real keys: he runs
// off the edge, the coins leave the counter as he is back, a last life ends in the hub, the Game over screen of a level on its own.
// The rules themselves: lives.test.mjs.   npx vite build --outDir /tmp/qa/dist && node dev/qa/successor/livesBrowser.test.mjs [--dist DIR] [--shots DIR]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { makeGame } from '../../../src/game/GameProject.js';
import { openApp, DIST, opt, sleep, finish, log } from '../lib.mjs';

const shots = opt('shots', null); if (shots) mkdirSync(shots, { recursive: true });
const only = opt('part', ''); // edit | play: one half at a time
const { pg, errors, close } = await openApp(opt('dist', DIST), { width: 1280, height: 800 });
const offenders = []; let n = 0;
let half = 'edit'; const test = async (name, fn) => { if (only && only !== half) return; n++; try { await fn(); log('  PASS', name); } catch (e) { offenders.push(`${name}: ${String(e.message).slice(0, 200)}`); log('  FAIL', name, e.message); if (shots) await pg.screenshot({ path: `${shots}/fail${n}.png` }); } };
const shot = (name, clip) => shots && pg.screenshot({ path: `${shots}/${name}.png`, clip });
const ev = (f, a) => pg.evaluate(f, a);
const until = async (f, a, ms = 30000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(100)) if (await ev(f, a)) return; throw new Error('waited for ' + f); };
// a floor of 32 x 32 m that ends in nothing
const L = (name, parts = [], settings = {}) => ({ version: 1, name, settings: { sky: 'day', ...settings }, ext: {}, parts: [['start', [0, 0, 4]], ['block', [0, -1, 0], {}, [16, 1, 16]], ...parts].map(([type, pos, props = {}, scale = [1, 1, 1]], i) => ({ id: 'p' + i, type, pos, rot: 0, yaw: 0, scale, props })) });
let on = '.gb-td-right '; const row = (id) => `${on}.dy-row[data-dying=${id}]`, click = (sel, text) => ev(([s, t]) => { const b = [...document.querySelectorAll(s + ' button')].find((x) => x.getClientRects().length && (!t || x.textContent.trim() === t)); if (!b) throw new Error('no ' + s + ' ' + t); b.click(); }, [sel, text]).then(() => sleep(250));
const type = (sel, v) => ev(([s, x]) => { const e = [...document.querySelectorAll(s)].find((q) => q.getClientRects().length); e.value = x; e.dispatchEvent(new Event('change', { bubbles: true })); }, [sel, v]).then(() => sleep(250));
const game = () => ev(() => JSON.parse(JSON.stringify(window.__tbGameBoard.currentGame().options)));
const level = () => ev(() => app.store.getLevel().settings.dying ?? null);
const note = () => ev((q) => [...document.querySelectorAll('.dy-note')].find((e) => e.closest(q.trim() || 'body') && e.getClientRects().length)?.textContent, on);
const hud = () => ev(() => ({ coins: app.hud.cCoin.v.textContent, lives: app.hud.cLives.v.textContent, livesSeen: app.hud.cLives.el.getClientRects().length > 0, dead: !!app.world.player.dead, level: app.runner?.cur?.levelId, over: app.world.ctx.lives.over?.to || null }));
try {
  await test('the whole game: every row is there, the ones that do nothing are greyed', async () => {
    await ev(() => { const B = window.__tbGameBoard; B.newGame({ title: 'Lives test' }); B.openGameBoard(app.editor); B.openSheet('saves'); }); await sleep(900);
    assert.deepEqual(await ev(() => [...document.querySelectorAll('.gb-td-right .dy-row')].map((r) => r.dataset.dying + (r.classList.contains('dy-off') ? '-' : ''))), ['lives', 'per-', 'cost', 'gear', 'short-', 'overCoins-', 'overTo-']); assert.match(await note(), /Dying costs nothing/);
    await click(row('lives'), 'Limited'); await type(row('lives') + ' input', 99); await click(row('per'), 'The whole game'); await type(row('cost') + ' input', 10); await type(row('overCoins') + ' input', 50);
    assert.deepEqual((await game()).dying, { lives: 99, per: 'game', coins: 10, overCoins: 50 }); assert.match(await note(), /99 lives for the whole game.*a life and 10 coins.*50 more coins go, and it is back to the hub or map/);
    await ev(() => document.querySelector('.gb-td-right [data-dying=overTo]').scrollIntoView({ block: 'center' })); await shot('game');
    await ev(() => document.querySelector('[data-dying=carry]').click()); await sleep(250); assert.equal((await game()).memory.purse, 'game'); assert.ok(!(await ev(() => document.querySelector('[data-dying=carry]'))));
  });
  await test('a level: same as the game, nothing lost, or one thing of its own and the way back', async () => {
    on = ''; await ev(() => { const B = window.__tbGameBoard; B.editLevel(Object.keys(B.currentGame().levels)[0]); }); await sleep(900); await ev(() => { window.__tbGameBoard.closeGameBoard(); app.editor.clearSelection(); app.editor.ui.showLevelSettings(); }); await sleep(700);
    await ev(() => document.querySelector('.dy-row').scrollIntoView({ block: 'center' })); await sleep(200); assert.match(await note(), /99 lives for the whole game/); await shot('level');
    const seg = '.dy-which'; await click(seg, 'Free'); assert.deepEqual(await level(), { life: false, coins: 0 }); assert.match(await note(), /Dying costs nothing/);
    await click(seg, 'Same as game'); assert.equal(await level(), null); await type(row('cost') + ' input', 3); assert.deepEqual(await level(), { coins: 3 }); assert.match(await note(), /a life and 3 coins/); await shot('level2'); await ev(() => document.querySelector('.dy-back')?.click()); await sleep(250); assert.equal(await level(), null);
  });
  await test('a zone has its own', async () => {
    await ev(() => { const [z] = app.editor.addParts([{ type: 'vw_move_zone', pos: [0, 0, -3], rot: 0, yaw: 0, scale: [0.4, 0.5, 0.3], props: {} }], 'zone'); app.editor.setSelection?.([z.id]); app.editor.select?.([z.id]); window.Z = z.id; }); await sleep(900);
    const open = await ev(() => { const s = [...document.querySelectorAll('[data-sec=zoneDying], .tb-xsec')].find((e) => /Dying here/.test(e.textContent)); if (!s) return false; if (!s.querySelector('.dy-row')) s.querySelector('button,[role=button],.tb-xhead')?.click(); return true; }); assert.ok(open, 'no section'); await sleep(500);
    await click('.tb-xsec', 'Free'); assert.deepEqual(await ev(() => app.store.getLevel().parts.find((p) => p.id === Z).props.$dying), { life: false, coins: 0 }); await ev(() => document.querySelector('.dy-row').scrollIntoView({ block: 'center' })); await shot('zone');
  });
  // ---------------------------------------------------------------- play
  half = 'play';
  const start = async (dying, from) => {
    const tower = ['vw_move_zone', [0, -1, 0], { $dying: { life: false, coins: 0 } }, [2, 1, 2]];
    const g = makeGame({ title: 'QA', saveSlots: 0, levels: { hub: L('Hub'), a: L('One'), tower: L('Tower', [tower]) }, worlds: [{ id: 'w1', name: 'W', hub: 'hub', levels: ['a', 'tower'], select: 'hub', chain: false }], options: { dying, memory: { purse: 'game' } } });
    await ev(([x, f]) => { if (app.mode === 'play') app.exitPlay(); app.playGame(x, { skipTitle: true, from: f, unlockAll: true }); }, [JSON.parse(JSON.stringify(g)), from]);
    await until((f) => app.world && app.runner?.cur?.levelId === f, from); await run(0.5); await sleep(500);
  };
  const run = (s) => ev((k) => { for (let i = 0; i < k * 60; i++) app.world.update(1 / 60); }, s); // the machine that tests has no graphics card: the world is stepped, the keys are real
  const offEdge = async () => { await pg.keyboard.down('KeyW'); for (let i = 0; i < 30 && !(await ev(() => app.world.player.dead)); i++) await ev(() => { for (let k = 0; k < 20 && !app.world.player.dead; k++) app.world.update(1 / 60); }); await pg.keyboard.up('KeyW'); assert.ok(await ev(() => app.world.player.dead)); };
  const back = async () => { await run(1.2); await until(() => !app.world.player.dead); };
  await test('real keys: he runs off the edge; the life and the coins go once he is back, coin by coin', async () => {
    await start({ lives: 99, per: 'game', coins: 10, overCoins: 50, overTo: 'leave' }, 'a'); await ev(() => { app.world.game.earnCoins(132); app.world.game.setCheckpoint(app.world.player.pos.clone(), app.world.player.yaw); }); await run(0.1); await sleep(2500); assert.equal((await hud()).coins, '132'); assert.equal((await hud()).lives, '99'); await shot('play0');
    await offEdge(); const down = await hud(); assert.deepEqual([down.coins, down.lives], ['132', '99']); await back();
    const seen = new Set(); let pic = 0; await until(() => app.world.game.coins === 122); for (const t = Date.now(); Date.now() - t < 1500;) { const h = await hud(); seen.add(h.coins); if (h.coins < 130 && pic < 3) await shot('coins' + pic++, { x: 0, y: 0, width: 420, height: 300 }); }
    const end = await hud(); assert.deepEqual([end.coins, end.lives], ['122', '98']); assert.ok(seen.size >= 3, 'the counter jumped: ' + [...seen]);
  });
  await test('the last life: Game over, the hub, and the price there', async () => {
    await ev(() => app.world.ctx.lives.set(1)); await offEdge(); await sleep(500); assert.equal((await hud()).over, 'leave'); await shot('gameover'); await run(1); await until(() => app.runner.cur?.levelId === 'hub' && !!app.world); const c = await ev(() => app.world.game.coins); await shot('hub'); await run(0.5); await until(() => app.hud.cCoin.v.textContent === '62', null, 15000).catch(() => {});
    const h = await hud(); assert.equal(c, 122); assert.deepEqual([h.coins, h.lives, h.livesSeen], ['62', '99', true]); await shot('hub2');
  });
  await test('falling out of the free tower costs nothing', async () => {
    await start({ lives: 5, per: 'game', coins: 10 }, 'tower'); await ev(() => app.world.game.earnCoins(20)); await sleep(400); await offEdge(); await back(); await run(1); const h = await ev(() => [app.world.ctx.lives.left, app.world.ctx.lives.costly]); assert.deepEqual(h, [5, false]);
  });
  await test('a level on its own: too poor to die is the Game over screen, and Enter tries again', async () => {
    await ev((l) => { app.runner?.exit?.(); if (app.mode === 'play') app.exitPlay(); app.store.load(l); }, L('Alone', [], { dying: { coins: 10, short: 'over', overTo: 'over' } })); await sleep(500); await ev(() => app.enterPlay()); await until(() => app.mode === 'play' && !!app.world); await run(0.5); await sleep(500);
    await ev(() => app.world.game.earnCoins(4)); await offEdge(); await run(2); await until(() => document.querySelector('.hud-wincard.over')); await sleep(600); await shot('over'); const old = await ev(() => { window.W0 = app.world.ctx.lives; return app.world.player.dead; }); assert.ok(old);
    await pg.keyboard.press('Enter'); await until(() => app.world.ctx.lives !== W0 && !app.world.player.dead && !document.querySelector('.hud-win')); assert.equal(await ev(() => app.world.game.coins), 0);
  });
} finally { await close(); }
if (errors.length) offenders.push('page errors: ' + [...new Set(errors)].slice(0, 5).join(' | '));
finish({ name: 'livesBrowser', status: offenders.length ? 'FAIL' : 'PASS', summary: `${n} scenes`, metrics: { scenes: n }, offenders, notes: [] });
