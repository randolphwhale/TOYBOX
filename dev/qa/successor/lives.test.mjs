// What dying costs (game/dying.js, play/lives.js): lives, coins, game over, and exceptions by level, area, zone and rule. Headless, a few seconds.
//   node dev/qa/successor/lives.test.mjs [--verbose]
import { engine, makeWorld, stubInput, setInput, silence, finish, flag, log } from '../lib.mjs';
import { openGame } from '../lib_game.mjs';
import { cleanDying, describeDying, fullDying, gameDying, mergeDying, ownDying, FREE } from '../../../src/game/dying.js';
import { belowOf, giveGame, settingsOf } from '../../../src/game/forPlay.js';
import { makeGame, validateGame } from '../../../src/game/GameProject.js';
const fails = []; let n = 0;
const ok = (c, what, extra = '') => { n++; if (!c) fails.push(what + (extra !== '' ? ` (${extra})` : '')); if (flag('verbose')) log((c ? '  ok   ' : '  FAIL ') + what + (extra !== '' ? ` (${extra})` : '')); };
await engine(); const S = silence(); const tick = () => new Promise((r) => setTimeout(r, 0));
const P = (type, id, pos, props = {}, scale = [1, 1, 1]) => ({ type, id, pos, rot: 0, yaw: 0, scale, props });
const row = (from, count, z = 0) => Array.from({ length: count }, (_, i) => P('coin', `c${from}_${i}`, [from + i * 0.4, 0, z]));
const LV = (parts, settings = {}, ext = {}) => ({ version: 1, name: 'lives', settings: { killY: -20, ...settings }, ext, parts: [P('block', 'floor', [0, -1, 0], {}, [120, 1, 60]), P('start', 's', [0, 0, 0]), ...parts] });
const drive = (world, step) => ({
  step, L: () => world().ctx.lives, coins: () => world().game.coins, give: (k) => world().game.earnCoins(k),
  at: (x, z = 0, y = 0.05) => { world().player.teleport({ x, y, z }); step(15); },
  die: (r = 'test') => { world().player.kill(r); step(125); }, // the respawn (1.2 s) and the coins going (0.45 s)
});
async function level(parts, settings, ext) {
  const w = await makeWorld(giveGame(LV(parts, settings, ext), null)), inp = stubInput(); setInput(w, inp);
  const t = { w, inp, ...drive(() => w, (k = 1) => { for (let i = 0; i < k; i++) { w.update(1 / 60); inp.clearEdges?.(); } }) }; t.step(3); return t;
}
async function play(levels, options, worlds, o = {}) {
  const G = await openGame(makeGame({ title: 'QA', levels, ...(worlds ? { worlds } : {}), options }), o), t = { G, w: () => G.world(), ...drive(() => G.world(), (k = 1) => G.frames(k)) };
  t.overs = []; t.watch = () => { const w = G.world(); if (!w || w._watched) return; w._watched = true; w.ctx.events.on('gameOver', (p) => t.overs.push(p)); }; t.watch(); t.step(5); return t;
}
const HUB = [{ id: 'w1', name: 'W', hub: 'hub', levels: ['a', 'b'], select: 'hub', chain: false }], CARRY = { purse: 'game' };
try {
  { // the record itself
    ok(cleanDying({ lives: 400, coins: '12', short: 'x', life: 0 }).lives === 99 && cleanDying({ coins: '12' }).coins === 12 && cleanDying({ short: 'x', life: 0 }) === undefined && cleanDying(null) === undefined, 'tidies what is stored');
    ok(JSON.stringify(gameDying({ lives: 5 })) === '{"lives":5,"per":"level","overTo":"leave"}' && gameDying({ lives: 0 }) === undefined, 'a game made before reads as lives in each level, then back to the hub');
    const g = validateGame({ format: 'toybox-game', v: 1, title: 'x', levels: { a: LV([]) }, options: { lives: 4, onDeath: 'keep' } }).game; ok(g.options.dying.lives === 4 && !('lives' in g.options) && g.options.onDeath === 'keep', 'and is stored in the new way');
    ok(validateGame(JSON.parse(JSON.stringify(g))).game.options.dying.lives === 4, 'saving twice changes nothing');
    const own = settingsOf({ settings: { dying: { coins: 0 } }, ext: { gameSettings: { dying: { lives: 9, per: 'game', coins: 10, short: 'over' } } } }).dying;
    ok(own.lives === 9 && own.per === 'game' && own.coins === 0 && own.short === 'over', 'a level changes one thing and keeps the rest', JSON.stringify(own));
    ok(ownDying({ settings: {}, ext: { mode: { lives: 3 } } }).overTo === 'over' && ownDying({ settings: { dying: { lives: 0 } }, ext: { mode: { lives: 3 } } }).lives === 0, 'the Game mode card and the setting are one stock; the setting wins');
    ok(mergeDying({ lives: 5, coins: 10 }, FREE).lives === 5, 'Free is an exception, not another stock');
    const s = describeDying({ lives: 3, per: 'game', coins: 10, overCoins: 50, overTo: 'leave' }, { inGame: true }); ok(/3 lives for the whole game/.test(s) && /a life and 10 coins/.test(s) && /50 more coins/.test(s) && /hub or map/.test(s), 'says it in words', s);
    ok(fullDying({ overTo: 'leave' }, false).overTo === 'over', 'a level on its own has no hub to go back to');
  }
  { // coins: they go when he is back, survive the rewind, and never go below zero
    const t = await level([...row(3, 6), P('checkpoint', 'cp', [9, 0, 0]), ...row(14, 4)], { dying: { coins: 5 } }); t.at(3); t.at(4.6); t.give(20); t.at(9); const had = t.coins(); t.at(14); const more = t.coins(); ok(more > had, 'more coins after the checkpoint', [had, more]);
    t.w.player.kill('test'); t.step(60); ok(t.w.player.dead && t.coins() === more, 'nothing is taken while he is down', t.coins()); t.step(16); ok(!t.w.player.dead && t.coins() === had, 'he is back with what he had at the checkpoint', t.coins()); t.step(45); ok(t.coins() === had - 5, 'then the coins go', t.coins());
    t.die(); ok(t.coins() === had - 10, 'a second death at the same checkpoint costs again', t.coins()); for (let i = 0; i < 7; i++) t.die(); ok(t.coins() === 0 && !t.L().over, 'never below zero, and he may go on', t.coins()); t.w.dispose();
    const k = await level([P('checkpoint', 'cp', [9, 0, 0])], { onDeath: 'keep', dying: { coins: 5 } }); k.give(12); k.at(9); k.give(3); k.die(); ok(k.coins() === 10, 'the same where progress is kept', k.coins()); k.w.dispose();
    const u = await level([], {}); u.give(7); u.die(); ok(u.coins() === 0 && !u.L().costly && !u.L().limited, 'without the setting everything is as before', u.coins()); u.w.dispose();
  }
  { // "you can die as much as you want, as long as you can pay the coin price, but die with less than ten coins, and that's a game over"
    const t = await level([P('checkpoint', 'cp', [3, 0, 0])], { dying: { coins: 10, short: 'over', overTo: 'restart' } }); let over = null; t.w.ctx.events.on('gameOver', (p) => { over = p; }); t.give(25); t.at(3);
    t.die(); t.die(); ok(t.coins() === 5 && !over, 'two deaths paid', t.coins()); t.w.player.kill('test'); ok(over?.reason === 'coins', 'the third cannot be paid: game over', JSON.stringify(over)); t.step(60); ok(t.w.player.dead, 'he stays down'); const old = t.L(); t.step(60); await tick(); ok(t.L() !== old && !t.w.player.dead, 'and the level starts again'); t.step(70); ok(t.coins() === 0, 'with nothing owed', t.coins()); t.w.dispose();
    const x = await level([], { dying: { coins: 10, short: 'over', overTo: 'restart' } }); x.give(10); let o2 = 0; x.w.ctx.events.on('gameOver', () => o2++); x.w.player.kill('t'); ok(!o2, 'exactly ten is enough'); x.w.dispose();
  }
  { // 99 lives for a whole game; coins -10 each death, -50 and back to the hub at game over
    const lv = () => LV([P('checkpoint', 'cp', [4, 0, 0])]), t = await play({ hub: LV([]), a: lv(), b: lv() }, { memory: CARRY, dying: { lives: 99, per: 'game', coins: 10, overCoins: 50, overTo: 'leave' } }, HUB);
    ok(t.L().left === 99 && t.L().limited, '99 lives'); t.G.travel('a'); t.step(5); t.give(300); t.at(4); t.die(); ok(t.L().left === 98 && t.coins() === 290, 'one death: 98 lives, 10 coins less', [t.L().left, t.coins()]);
    t.G.travel('b'); t.step(5); ok(t.L().left === 98 && t.coins() === 290, 'the same stock in another level', [t.L().left, t.coins()]); t.die(); t.G.app.restartPlay(); t.step(5); ok(t.L().left === 97 && t.coins() === 280, 'restarting gives nothing back', [t.L().left, t.coins()]);
    ok(JSON.parse(JSON.stringify(t.G.save.data)).lives.game === 97, 'and it is in the save file');
    const c0 = t.coins(); t.L().set(1); t.w().player.kill('test'); ok(t.L().over?.to === 'leave' && t.G.phase() === 'out', 'the last life: game over'); t.step(115); await tick(); ok(t.G.levelId() === 'hub', 'back in the hub', t.G.levelId());
    ok(t.L().left === 99, 'with a new stock', t.L().left); ok(t.coins() === c0, 'the coins are still there as he arrives', [c0, t.coins()]); t.step(70); ok(t.coins() === c0 - 60, 'then ten for the death and fifty for the game over go', t.coins()); t.step(60); ok(t.coins() === c0 - 60 && t.G.save.data.owed === undefined, 'once');
    t.G.travel('a'); t.step(5); ok(t.coins() === c0 - 60, 'and stay gone', t.coins()); t.G.close();
  }
  { // lives that each level hands out; quitting does not get out of a price; the hub loses none
    const t = await play({ hub: LV([]), a: LV([]), b: LV([]) }, { lives: 3 }, HUB); ok(!t.L().limited, 'no lives in the hub'); t.G.travel('a'); t.step(5); t.die(); ok(t.L().left === 2, 'an older game: three tries', t.L().left); t.G.app.restartPlay(); t.step(3); ok(t.L().left === 2, 'kept over a restart from the pause menu');
    t.G.travel('b'); t.step(3); ok(t.L().left === 3, 'three again in the next level'); t.die(); t.die(); t.w().player.kill('t'); t.step(115); await tick(); ok(t.G.levelId() === 'hub', 'then back to the hub'); t.G.close();
    const q = await play({ hub: LV([]), a: LV([]) }, { memory: CARRY, dying: { coins: 10 } }, HUB); q.G.travel('a'); q.step(3); q.give(40); q.w().player.kill('t'); q.step(5); q.G.travel('hub'); q.step(3); ok(q.coins() === 40, 'leaving while he is down', q.coins()); q.step(60); ok(q.coins() === 30, 'is paid at the next place', q.coins()); q.G.close();
    const h = await play({ hub: LV([]), a: LV([]) }, { dying: { lives: 2, per: 'game', overTo: 'over' } }, HUB); h.G.travel('a'); h.step(3); h.die(); h.w().player.kill('t'); ok(h.L().over?.to === 'over' && h.G.save.data.lives.game === undefined, 'the Game over screen'); h.step(115); await tick(); ok(!h.G.levelId(), 'leads to the title', h.G.levelId()); h.G.close();
  }
  { // "falling into a pit and dying in that gauntlet just harmlessly sends you back to the beginning of the floor of the tower you were on"
    const tower = P('vw_move_zone', 'tower', [30, -2, 0], { $dying: { ...FREE } }, [1, 1, 1]), t = await play({ a: LV([tower, P('checkpoint', 'out', [4, 0, 0]), P('checkpoint', 'floor2', [30, 0, 0])]), b: LV([], { dying: FREE }), c: LV([]) }, { dying: { lives: 5, per: 'game', coins: 10 } });
    if (t.G.levelId() !== 'a') t.G.travel('a'); t.step(5); t.give(100); t.at(4); t.die(); ok(t.L().left === 4 && t.coins() === 90, 'outside the tower a death costs', [t.L().left, t.coins()]); t.give(50);
    t.at(30); ok(!t.L().costly, 'in the tower it is free'); const back = t.coins(); t.w().player.teleport({ x: 90, y: -4, z: 0 }); t.step(20); t.step(150); ok(t.L().left === 4 && t.coins() === back && Math.abs(t.w().player.pos.x - 30) < 1.5, 'falling out of it is judged by where he stood: back at the floor, nothing lost', [t.L().left, t.coins(), t.w().player.pos.x.toFixed(1)]);
    t.w().player.pos.x = 38.3; t.w().player.pos.z = 0; t.step(2); ok(!t.L().costly, 'with his toes over the edge of the zone he still stands in it', t.w().player.pos.x.toFixed(2));
    t.at(10); ok(t.L().costly, 'outside it counts again'); t.G.travel('b'); t.step(3); t.die(); ok(t.L().left === 4 && t.L().limited && !t.L().costly, 'a whole level can be free', t.L().left); t.G.travel('c'); t.step(3); t.die(); ok(t.L().left === 3, 'the next one is not'); t.G.close();
    // an area
    const main = LV([], { dying: { lives: 6, coins: 2 } }), cave = { ...LV([]), settings: { inherit: 'level', dying: { life: false } } };
    main.ext.atlas = { v: 1, entry: 'main', current: 'cave', rooms: [{ id: 'main', label: 'Main', level: { ...main, ext: {} } }, { id: 'cave', label: 'Cave', level: null }] }; const L2 = { ...cave, ext: { atlas: main.ext.atlas } };
    const sub = settingsOf(L2).dying; ok(sub?.lives === 6 && sub.per === 'level' && sub.coins === 2 && sub.life === false, 'an area changes only what it says', JSON.stringify(sub)); ok(belowOf(L2).dying.life === undefined, 'and knows what it would go back to');
  }
  { // a rule; the Retry key; giving and taking lives
    const t = await level([P('checkpoint', 'cp', [3, 0, 0])], { dying: { lives: 3, coins: 1, overTo: 'restart' } }, { rules: [{ id: 'r', when: { on: 'channelOn', channel: 'A' }, then: [{ do: 'dying', value: 'nothing' }] }, { id: 'g', when: { on: 'channelOn', channel: 'B' }, then: [{ do: 'give', value: 'life', n: 2 }] }, { id: 'o', when: { on: 'gameOver' }, then: [{ do: 'setChannel', channel: 'C', value: 'on' }] }] });
    t.at(3); t.w.signals.set('B', true); t.step(3); ok(t.L().left === 5, 'a rule gives lives', t.L().left); t.w.signals.set('A', true); t.step(3); ok(!t.L().costly, 'a rule makes dying free'); t.die(); ok(t.L().left === 5 && t.L().costly, 'and goes back with the level at a checkpoint', [t.L().left, t.L().costly]);
    t.inp.respawn = { pressed: true, held: true }; t.w.player.fixedUpdate(1 / 60, t.inp); ok(t.w.player.dead, 'Retry is a death where dying costs something'); t.inp.respawn = { pressed: false, held: false }; t.step(125); ok(t.L().left === 4, 'it costs a life', t.L().left);
    t.L().lose(9); t.step(3); ok(t.w.signals.get('C') && t.L().over && !t.w.player.dead, 'taking the last life is game over too, and a rule can answer'); const old = t.L(); t.step(120); await tick(); t.step(2); ok(t.L() !== old && t.L().left === 3 && !t.w.player._holds?.size, 'the level starts again with its three', t.L().left); t.w.dispose();
  }
  { // the coin bonus gives a life, once for the same coins
    const t = await level([P('checkpoint', 'cp', [3, 0, 0]), ...row(8, 3)], { coinBonus: { every: 3, give: 'life' }, dying: { lives: 3 } }); t.at(3); t.at(8.4); t.step(30); ok(t.coins() === 3 && t.L().left === 4, 'three coins, one more life', [t.coins(), t.L().left]); t.die(); ok(t.coins() === 0 && t.L().left === 3, 'a death takes it'); t.at(8.4); t.step(30); ok(t.coins() === 3 && t.L().left === 3, 'the same coins give no second life', [t.coins(), t.L().left]);
    t.w.dispose(); const u = await level(row(8, 3), { coinBonus: { every: 3, give: 'life' } }); u.w.game.hearts = 1; u.at(8.4); u.step(30); ok(u.w.game.hearts === 2, 'a heart where lives are unlimited', u.w.game.hearts); u.w.dispose();
  }
  { // a match with rounds: out of lives loses the round, and the next one starts with all of them
    const t = await level([], {}, { mode: { win: 'survive', lives: 2, rounds: 3, time: 90, countIn: false, results: false } }), M = t.w.ctx.kits.mode; t.step(5); t.die(); ok(M.lives === 1 && M.running, 'one life lost', M.lives); t.w.player.kill('t'); ok(M.state === 'roundEnd' && M.wins.rival === 1, 'the round is lost', M.state); t.step(300); ok(M.round === 2 && M.lives === 2 && M.running, 'the next round has both lives', [M.round, M.lives]); t.w.dispose();
  }
} catch (e) { fails.push('crashed: ' + (e.stack || e)); }
S.restore?.();
finish({ name: 'lives', status: fails.length ? 'FAIL' : 'PASS', summary: `${n - fails.length} of ${n} checks`, metrics: { checks: n }, offenders: fails, notes: [] });
