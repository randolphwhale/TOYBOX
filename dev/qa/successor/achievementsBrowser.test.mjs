// Achievements in the real editor and game: the maker's window, the rules that give them, the pop-up, the pause menu's page, the two pieces,
// and a level that becomes a game. The rules themselves: achievements.test.mjs.
//   npx vite build --outDir /tmp/qa/dist && node dev/qa/successor/achievementsBrowser.test.mjs [--dist DIR] [--shots DIR]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { openApp, DIST, opt, sleep, finish, log } from '../lib.mjs';

const shots = opt('shots', null); if (shots) mkdirSync(shots, { recursive: true });
const { pg, errors, close } = await openApp(opt('dist', DIST), { width: 1280, height: 800 });
const offenders = []; let n = 0;
const test = async (name, fn) => { n++; try { await fn(); log('  PASS', name); } catch (e) { offenders.push(`${name}: ${String(e.message).slice(0, 200)}`); log('  FAIL', name, e.message); await shot('fail-' + n); } };
const shot = (name) => shots && pg.screenshot({ path: `${shots}/${name}.png` }), ev = (f, a) => pg.evaluate(f, a);
const until = async (f, a, ms = 30000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(100)) if (await ev(f, a)) return; throw new Error('waited for ' + f); };
const LOOKS = [['coin', 'circle', 0xffd23f, 0xff9a2e], ['foe', 'burst', 0xff5a7a, 0xffd23f], ['key', 'heart', 0x9b6bff, 0xffd23f], ['trophy', 'shield', 0x4fb4ff, 0xffce47], ['ghost', 'hex', 0x3a3f6b, 0x4dd2ff], ['rocket', 'star', 0x52c76a, 0xffffff], ['crown', 'scallop', 0xff9a2e, 0xfff3c4], ['moon', 'cloud', 0x2ec4b6, 0xff7a59]];
const LIST = [['Pocket money', 'Pick up the first coin'], ['Enemy hunter', 'Beat 50 enemies, in any level', 50], ['Hidden', 'nobody should read this', 0, true], ['Champion', 'Win the cup'], ['Ghost friend', 'Talk to all of the ghosts in the old house without waking one'], ['To the moon', 'Fly the rocket'], ['Royal', 'Find the crown'], ['Night owl', 'Play until midnight', 12]]
  .map(([name, text, goal, secret], i) => ({ id: 'a' + i, name, text, icon: LOOKS[i][0], shape: LOOKS[i][1], color: LOOKS[i][2], accent: LOOKS[i][3], ...(goal ? { goal } : {}), ...(secret ? { secret } : {}) }));
const RULES = [{ id: 'r1', when: { on: 'collectedAny', group: '#coin' }, then: [{ do: 'giveAchievement', achievement: 'a0' }, { do: 'addAchievement', achievement: 'a1', value: 12 }], once: false }];
const level = (ext = {}, parts = []) => ({ version: 1, name: 'Achievements', settings: { sky: 'day' }, ext, parts: [['start', [0, 0, 4]], ['block', [0, -1, 0], {}, [16, 1, 16]], ['coin', [6, 0, -6]], ...parts].map(([type, pos, props = {}, scale = [1, 1, 1]], i) => ({ id: 'p' + i, type, pos, rot: 0, yaw: 0, scale, props })) });
const load = async (...a) => { await ev((x) => { if (app.mode === 'play') app.exitPlay(); app.store.load(x); app.editor.clearSelection(); }, level(...a)); await sleep(400); };
const play = async (...a) => { await load(...a); await ev(() => app.enterPlay()); await until(() => app.mode === 'play' && !!app.world); await sleep(700); };
const click = (sel) => ev((s) => { const e = [...document.querySelectorAll(s)].find((q) => q.getClientRects().length); if (!e) throw new Error('no ' + s); e.click(); }, sel).then(() => sleep(200));
const type = (sel, v) => ev(([s, x]) => { const e = document.querySelector(s); if (!e) throw new Error('no ' + s); e.value = x; e.dispatchEvent(new Event('change', { bubbles: true })); }, [sel, v]).then(() => sleep(200));
const mine = () => ev(() => app.store.getLevel().ext?.achievements || []);
const toCoin = () => ev(() => { const e = app.world.entities.find((x) => x.part?.type === 'coin'); app.world.player.teleport({ x: e.pos.x, y: 0.05, z: e.pos.z }); });

try {
  await test('the window: make one, change it, undo', async () => {
    await load(); await click('[data-open=achievements]'); await shot('window-empty'); await click('[data-act=new-achievement]');
    await type('[aria-label=Name]', 'Pocket money'); await type('[aria-label=Description]', 'Pick up 50 coins'); await click('.am-root input[aria-label="It takes a number to earn it"]'); await type('[aria-label="Number to reach"]', '50'); await click('[data-icon=coin]'); await click('[data-shape=star]');
    let [a] = await mine(); assert.deepEqual([a.name, a.text, a.goal, a.icon, a.shape], ['Pocket money', 'Pick up 50 coins', 50, 'coin', 'star']);
    await click('.am-root input[aria-label=Secret]'); assert.equal((await mine())[0].secret, true); await ev(() => [...document.querySelectorAll('.we-foot button')].find((b) => /Undo/.test(b.textContent)).click()); await sleep(200); assert.equal((await mine())[0].secret, undefined);
    await ev(() => app.editor.ui.modal.close()); await load({ achievements: LIST, rules: RULES }); await click('[data-open=achievements]'); await click('[data-achievement=a1]'); await shot('window'); await ev(() => { const p = document.querySelector('.am-root .we-page'); p.scrollTop = 400; }); await sleep(100); await shot('window-lower');
    assert.equal(await ev(() => document.querySelectorAll('.am-picks [data-icon]').length), 44); await ev(() => app.editor.ui.modal.close()); await sleep(300);
  });
  await test('rules name them, and a rule can make one', async () => {
    await load({ achievements: LIST, rules: [...RULES, { id: 'r2', when: { on: 'defeatedAny', group: '#enemy_walker' }, then: [{ do: 'addAchievement', achievement: '', value: 1 }], once: false }] }, [['enemy_walker', [-5, 0, -5]]]);
    await ev(() => app.editor.ui.openPanel('rules')); await sleep(600); await shot('rules'); const words = await ev(() => document.body.innerText); assert.match(words, /Pocket money/, 'the sentence has the name, not the id');
    await ev(() => window.dispatchEvent(new CustomEvent('toybox:rule-focus', { detail: { id: 'r2' } }))); await sleep(500); await shot('rules-open');
    await ev(() => { const c = [...document.querySelectorAll('.tbr-chip.empty')].filter((e) => e.getClientRects().length).pop(); c.click(); }); await sleep(300); await shot('rules-pick');
    await ev(() => [...document.querySelectorAll('.tbr-opt')].find((b) => /Enemy hunter/.test(b.textContent)).click()); await sleep(300); assert.equal(await ev(() => app.store.getLevel().ext.rules[1].then[0].achievement), 'a1');
    const chip = () => ev(() => [...document.querySelectorAll('.tbr-chip')].filter((e) => e.textContent === 'Enemy hunter' && e.getClientRects().length).pop().click()); await chip(); await sleep(300); await ev(() => [...document.querySelectorAll('.tbr-opt')].find((b) => /Make or change/.test(b.textContent)).click()); await until(() => !!document.querySelector('.am-root')); await click('[data-act=new-achievement]');
    const id = (await mine()).at(-1).id; await ev(() => app.editor.ui.modal.close()); await sleep(400); assert.equal(await ev(() => app.store.getLevel().ext.rules[1].then[0].achievement), id, 'the new one goes into the rule'); assert.equal((await mine()).at(-1).goal, 10, 'with a number to reach');
  });
  await test('play: the pop-up, the pause menu, the pages', async () => {
    await play({ achievements: LIST, rules: RULES }); await toCoin(); await until(() => !!document.querySelector('.stkt > *')); await sleep(500); await shot('popup');
    assert.equal(await ev(() => app.world.ctx.achievements.earned()), 1); await sleep(300); await ev(() => app.pauseGame()); await sleep(500); await shot('pause'); await click('.pause-achievements'); await until(() => !!document.querySelector('.stkb.on')); await sleep(700); await shot('book');
    const t = await ev(() => document.querySelector('.stkb').textContent); assert.match(t, /1 of 8 earned/); assert.match(t, /12 \/ 50/); assert.match(t, /\?\?\?/); assert.doesNotMatch(await ev(() => document.querySelector('.stkb').innerHTML), /nobody should read/);
    await pg.keyboard.press('ArrowRight', { delay: 60 }); await sleep(1200); await shot('book-2'); assert.match(await ev(() => document.querySelector('.stkb').textContent), /Night owl/);
    await pg.keyboard.press('Escape', { delay: 60 }); await sleep(600); assert.deepEqual(await ev(() => [!!document.querySelector('.stkb'), app.pause.visible, app.mode]), [false, true, 'play'], 'back in the pause menu');
    await ev(() => app.pause.resume()); await play({}); await ev(() => app.pauseGame()); await sleep(400); assert.equal(await ev(() => document.querySelector('.pause-achievements').classList.contains('tb-hidden')), true, 'no button without achievements'); await ev(() => app.pause.resume());
  });
  await test('the lectern and the board', async () => {
    await play({ achievements: LIST, rules: RULES }, [['sticker_book', [-3, 0, 0], { page: 'index' }], ['sticker_wall', [2, 0, -3]]]); await toCoin(); await sleep(1300);
    await ev(() => { const b = app.world.entities.find((e) => e.part?.type === 'sticker_book'); app.world.player.teleport({ x: b.pos.x, y: 0.05, z: b.pos.z + 1.6 }); b.interact(); }); await until(() => !!document.querySelector('.stkb.on')); await sleep(600); assert.match(await ev(() => document.querySelector('.stkb').textContent), /1 of 8 earned/);
    await pg.keyboard.press('Escape', { delay: 60 }); await until(() => !document.querySelector('.stkb')); await sleep(400); await shot('pieces'); await ev(() => app.exitPlay()); await sleep(300);
  });
  await test('a level that becomes a game gives its list to the game', async () => {
    await load({ achievements: LIST, rules: RULES }); await ev(() => window.__tbGameBoard.makeLevelAGame(app.editor)); await sleep(900);
    const all = () => ev(() => (window.__tbGameBoard.currentGame().options.achievements || []).length); assert.equal(await all(), 8); assert.equal((await mine()).length, 0);
    await ev(() => window.__tbGameBoard.openSheet('settings')); await sleep(700); await ev(() => document.querySelector('[data-key=achievements]').scrollIntoView({ block: 'center' })); await shot('game-options'); await click('[data-key=achievements]'); await sleep(500); await shot('game-window'); assert.ok(await ev(() => { const r = document.querySelector('.am-root').getBoundingClientRect(); return !!document.elementFromPoint(r.left + r.width / 2, r.top + 40)?.closest('.am-root'); }), 'the window lies over the Game Board');
   
    await click('[data-achievement=a7]'); await click('[data-act=delete-achievement]'); assert.equal(await all(), 7); await pg.keyboard.press('Escape'); await sleep(300); assert.deepEqual(await ev(() => [!!document.querySelector('.am-root'), window.__tbGameBoard.boardOpen()]), [false, true], 'Esc closes the window, not the board'); await ev(() => { window.__tbGameBoard.closeGameBoard(); app.editor.clearSelection(); }); await sleep(600); assert.equal(await all(), 7, 'it does not come back');
    await ev(() => app.enterPlay()); await until(() => app.mode === 'play' && !!app.world); assert.equal(await ev(() => app.world.ctx.achievements.list.length), 7); await ev(() => app.exitPlay());
  });
} finally { await close(); }
finish({ name: 'achievementsBrowser', status: offenders.length || errors.length ? 'FAIL' : 'PASS', summary: `${n} checks`, metrics: { checks: n }, offenders: [...offenders, ...errors.slice(0, 5)] });
