// Achievements (src/game/achievements.js): a maker's list, the rules that give them, what the player keeps. Headless, some seconds.
//   node dev/qa/successor/achievements.test.mjs [--verbose] [--only=text]        in the running game and editor: achievementsBrowser.test.mjs
import { engine, makeWorld, stubInput, setInput, silence, finish, flag, opt, log } from '../lib.mjs';
import { cleanAchievements, levelAchievements, setLevelAchievements, withoutAchievements, takeAchievements, SetLevelAchievements } from '../../../src/game/achievements.js';
import { makeGame, validateGame, getLevel, putLevel, addLevelToGame, duplicateGame } from '../../../src/game/GameProject.js';
import { createSaveApi, readSave, writeSave, emptySave, deleteSave } from '../../../src/game/GameSave.js';
import { giveGame, settle } from '../../../src/game/forPlay.js';
import { newRoom, switchRoom } from '../../../src/game/Areas.js';
import { LevelStore, minifyLevel, unminifyLevel } from '../../../src/core/LevelStore.js';
import { History } from '../../../src/editor/History.js';
import { describeAction, describeTrigger } from '../../../src/logic/vocab.js';
const fails = []; let n = 0; const only = opt('only', '');
const ok = (c, what, extra = '') => { n++; if (!c) fails.push(what + (extra !== '' ? ` (${extra})` : '')); if (flag('verbose')) log((c ? '  ok   ' : '  FAIL ') + what + (extra !== '' ? ` (${extra})` : '')); };
await engine(); const S = silence();
const test = async (name, fn) => { if (only && !name.includes(only)) return; try { await fn(); } catch (e) { fails.push(`${name} crashed: ${(e.stack || e).toString().split('\n').slice(0, 4).join(' | ')}`); } };
const P = (type, id, pos, props = {}, scale = [1, 1, 1]) => ({ type, id, pos, rot: 0, yaw: 0, scale, props });
const LIST = [{ id: 'one', name: 'First', text: 'Get a coin', icon: 'coin', shape: 'star', color: 1, accent: 2 }, { id: 'many', name: 'Hunter', text: 'Beat 3', icon: 'foe', shape: 'hex', color: 3, accent: 4, goal: 3 }, { id: 'hid', name: 'Hidden', text: 'x', icon: 'key', shape: 'heart', color: 5, accent: 6, secret: true }];
const RULES = [{ id: 'a', when: { on: 'collectedAny', group: '#coin' }, then: [{ do: 'giveAchievement', achievement: 'one' }], once: false }, { id: 'b', when: { on: 'defeatedAny', group: '#enemy_walker' }, then: [{ do: 'addAchievement', achievement: 'many', value: 1 }], once: false }];
const LV = (parts, ext = {}, settings = {}) => ({ version: 1, name: 'ach', settings: { killY: -20, ...settings }, ext: { rules: structuredClone(RULES), ...ext }, parts: [P('block', 'floor', [0, -1, 0], {}, [120, 1, 60]), P('start', 's', [0, 0, 0]), ...parts] });
const foes = () => [P('coin', 'c', [9, 0, 0]), P('enemy_walker', 'e1', [9, 0, 20]), P('enemy_walker', 'e2', [15, 0, 20])];
async function open(level, save) {
  const w = await makeWorld(level.ext?.settled ? level : settle(level), save ? { save } : undefined), inp = stubInput(); setInput(w, inp); const pops = []; w.ctx.events.on('achievement', (p) => pops.push(p.achievement.id));
  const T = { w, pops, A: w.ctx.achievements, id: (i) => w.byId.get(i), step: (k = 1) => { for (let i = 0; i < k; i++) { w.update(1 / 60); inp.clearEdges?.(); } }, at: (x, z = 0) => { w.player.teleport({ x, y: 0.05, z }); T.step(15); }, beat: (i) => { T.id(i).die('poof'); T.step(60); }, die: () => { w.player.kill('test'); T.step(100); } };
  T.step(3); T.at(4); return T;
}

await test('the list', () => {
  const l = cleanAchievements([...LIST, LIST[0], null, { name: 'no id' }, { id: 'x', name: 'n'.repeat(99), goal: 1, icon: '<b>', color: 'red', secret: 1, junk: 1 }]);
  ok(l.length === 4, 'doubles and nonsense go', l.length); const x = l[3]; ok(x.name.length === 40 && !('goal' in x) && !('secret' in x) && !('junk' in x) && x.icon === 'star' && Number.isFinite(x.color), 'a broken one is repaired', JSON.stringify(x));
  ok(cleanAchievements('x').length === 0, 'anything else is an empty list');
  for (const t of ['defeatedAny']) ok(describeTrigger({ on: t, group: 'G' }) === 'When any of G is defeated', 'the new trigger has its sentence');
  for (const a of ['giveAchievement', 'addAchievement']) ok(describeAction({ do: a, achievement: 'one', value: 2 }).includes('achievement "one"'), a + ' has its sentence', describeAction({ do: a, achievement: 'one', value: 2 }));
});
await test('a single level', async () => {
  const t = await open(LV(foes(), { achievements: LIST })); ok(t.A.list.length === 3 && t.A.earned() === 0, 'the list is there');
  t.at(9); ok(t.A.has('one') && t.pops.join() === 'one', 'the rule gives it, and it pops up', t.pops.join()); ok(!t.A.give('one') && t.pops.length === 1, 'only once');
  t.beat('e1'); ok(t.A.count('many') === 1 && !t.A.has('many'), 'every enemy adds one', t.A.count('many')); t.die();
  ok(t.A.has('one') && !!t.id('c'), 'a death does not take back what is earned, though the coin is back'); ok(t.A.count('many') === 0 && !!t.id('e1'), 'the count goes back with the enemies it counted', t.A.count('many'));
  t.at(9); ok(t.pops.length === 1, 'the coin again: no second pop-up'); t.beat('e1'); t.beat('e2'); ok(t.A.count('many') === 2, 'two', t.A.count('many')); t.A.add('many', 1); ok(t.A.has('many') && t.pops.join() === 'one,many' && t.A.count('many') === 3, 'the third gives it', t.pops.join());
  ok(t.A.earned() === 2, 'two earned'); ok(!t.A.give('nothing') && !t.A.add('nothing'), 'one that is gone does nothing'); t.w.restart(); t.step(5); ok(t.w.ctx.achievements.has('one'), 'still there after a restart'); t.w.dispose();
  const again = await open(LV(foes(), { achievements: LIST })); ok(again.A.earned() === 0, 'left and entered again: from the start'); again.w.dispose();
  const none = await open(LV(foes())); none.at(9); ok(none.A.list.length === 0 && !none.pops.length, 'a level without any plays as before'); none.w.dispose();
});
await test('what stays after a death', async () => {
  { const t = await open(LV([...foes(), P('bonus_star', 'star', [15, 0, 0])], { achievements: LIST }));
    t.beat('e1'); t.at(15); t.beat('e2'); t.die();
    ok(t.A.count('many') === 1 && !t.id('e1') && !!t.id('e2'), 'a star banks just the progress up to that point', t.A.count('many'));
    t.w.dispose(); }
  for (const order of [['e1', 'e2'], ['e2', 'e1']]) {
    const parts = foes(); parts.find(p => p.id === 'e1').props.$dies = 'stay';
    const t = await open(LV(parts, { achievements: LIST }));
    for (const id of order) t.beat(id);
    t.die();
    ok(t.A.count('many') === 1 && !t.id('e1') && !!t.id('e2'), 'only the enemy that stays defeated still counts, order ' + order, t.A.count('many'));
    t.beat('e2'); t.die();
    ok(t.A.count('many') === 1 && !t.A.has('many'), 'the returning enemy cannot earn a third point', t.A.count('many'));
    t.w.dispose();
  }
  { const t = await open(LV(foes(), { achievements: LIST }, { onDeath: 'keep' })); t.beat('e1'); t.die(); ok(t.A.count('many') === 1 && !t.id('e1'), 'keep progress: the count stays', t.A.count('many')); t.w.dispose(); }
  { const t = await open(LV(foes(), { achievements: LIST }, { comeBack: { enemies: 'stay' } })); t.beat('e1'); t.die(); ok(t.A.count('many') === 1 && !t.id('e1'), 'enemies that stay beaten stay counted', t.A.count('many')); t.beat('e2'); t.die(); ok(t.A.count('many') === 2, 'and again', t.A.count('many')); t.w.dispose(); }
  { const t = await open(LV(foes(), { achievements: LIST }, { comeBack: { coins: 'stay' } })); t.beat('e1'); t.die(); ok(t.A.count('many') === 0 && !!t.id('e1'), 'enemies that come back are not counted twice', t.A.count('many')); t.w.dispose(); }
});
await test('a game', async () => {
  const game = makeGame({ title: 'G', id: 'qa_ach', levels: { l1: LV(foes(), { achievements: LIST.slice(0, 1) }), l2: LV(foes()) }, options: { achievements: LIST.slice(1) } });
  ok(game.options.achievements.map((a) => a.id).join() === 'many,hid,one', 'a level brings its list into the game', game.options.achievements.map((a) => a.id).join()); ok(!levelAchievements(getLevel(game, 'l1')).length, 'and has none of its own any more');
  deleteSave('qa_ach', 0); const d = emptySave(); writeSave('qa_ach', 0, d); let save = createSaveApi({ gameId: 'qa_ach', slot: 0 });
  const play = (id) => open(settle(giveGame(getLevel(game, id), game)), save);
  let t = await play('l1'); ok(t.A.list.length === 3, 'every level has the whole list', t.A.list.length); t.at(9); t.beat('e1'); t.beat('e2'); ok(!!readSave('qa_ach', 0).achieved?.one, 'earned is written into the save file at once'); ok(!readSave('qa_ach', 0).achieving, 'the rest waits for the game to save'); t.w.dispose();
  t = await play('l2'); ok(t.A.has('one') && t.A.count('many') === 2, 'the next level counts on', t.A.count('many')); t.beat('e1'); ok(t.A.has('many') && t.pops.join() === 'many', 'and the third enemy gives it there', t.pops.join()); t.w.dispose();
  save.commit(); save = createSaveApi({ gameId: 'qa_ach', slot: 0 }); t = await play('l1'); ok(t.A.earned() === 2, 'a reload has them'); t.w.dispose(); deleteSave('qa_ach', 0);
  ok(duplicateGame(game).options.achievements.length === 3, 'a copy of the game has them'); ok(validateGame(JSON.stringify(game)).game.options.achievements.length === 3, 'a file has them');
  const old = structuredClone(game); old.options.achievements = undefined; old.levels.l2.min.x.achievements = LIST; const v = validateGame(old).game; ok(v.options.achievements.length === 3 && !v.levels.l2.min.x.achievements, 'stored levels give their lists up as well');
  const lv = LV(foes(), { achievements: LIST }), was = JSON.stringify(lv); putLevel(game, 'l3', lv); addLevelToGame(game, lv, { id: 'l4' }); ok(JSON.stringify(lv) === was, 'the level that was put in is not changed'); ok(game.options.achievements.length === 3, 'no doubles');
  const out = takeAchievements(getLevel(game, 'l2'), game); ok(levelAchievements(out).map((a) => a.id).join() === 'many,one', 'a level that leaves takes the ones its rules give', levelAchievements(out).map((a) => a.id).join());
});
await test('areas', async () => {
  const l = LV(foes(), { achievements: LIST.slice(0, 2) }), room = newRoom(l, 'Cave'); switchRoom(l, room, true);
  ok(levelAchievements(l).length === 2, 'the list of the main area counts in the cave'); const m = setLevelAchievements(l, LIST); ok(m.ext.atlas.achievements.length === 3 && !JSON.stringify(withoutAchievements(m)).includes('Hunter'), 'with areas it is kept where all share it');
  switchRoom(m, 'main', true); ok(levelAchievements(m).length === 3, 'so it is there from any area'); ok(levelAchievements(unminifyLevel(minifyLevel(m))).length === 3 && levelAchievements(LevelStore.validate(structuredClone(m)).level).length === 3, 'a saved level has it');
  switchRoom(m, room, true); m.ext.rules = [{ id: 'z', when: { on: 'levelStart' }, then: [{ do: 'addAchievement', achievement: 'many', value: 2 }] }]; const save = createSaveApi(), t = await open(structuredClone(m), save); t.step(30); ok(t.A.count('many') === 2, 'a rule in the cave adds to it', t.A.count('many')); t.w.dispose();
  const back = structuredClone(m); switchRoom(back, 'main', true); const u = await open(back, save); ok(u.A.count('many') === 2, 'the main area counts on', u.A.count('many')); u.beat('e1'); ok(u.A.has('many') && !!save.data.achieved.many, 'and it is earned', JSON.stringify(save.data.achieving)); u.w.dispose();
});
await test('undo', () => {
  const store = new LevelStore(), h = new History(store), was = JSON.stringify(store.getLevel().ext ?? null);
  h.push(new SetLevelAchievements([], LIST)); ok(levelAchievements(store.getLevel()).length === 3, 'set'); h.undo(); ok(!levelAchievements(store.getLevel()).length, 'undone', was); h.redo(); ok(levelAchievements(store.getLevel()).length === 3, 'done again');
});
await test('the two pieces', async () => {
  const t = await open(LV([...foes(), P('sticker_book', 'b', [30, 0, 0], { page: 'fr_meadow' }), P('sticker_wall', 'w', [35, 0, 0])], { achievements: LIST })); t.step(70);
  const dots = () => t.id('w').refs.slots.filter((o) => o.visible); ok(t.id('b') && dots().length === 3, 'an old book still loads, the board has a dot for each', dots().length); const grey = dots()[0].material; t.at(9); t.step(70); ok(dots()[0].material !== grey && dots()[1].material === grey, 'the earned one gets its colour'); t.w.dispose();
});
S.restore?.();
finish({ name: 'achievements', status: fails.length ? 'FAIL' : 'PASS', summary: `${n - fails.length}/${n} checks`, offenders: fails });
