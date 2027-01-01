// Checkpoint rewind (play/rewind.js): what a death puts back, by system, plus the options and the old levels. Headless, a few seconds.
//   node dev/qa/successor/rewind.test.mjs [--verbose]          every piece of the game, one by one: dev/qa/rewind.sweep.mjs
import { engine, makeWorld, stubInput, setInput, silence, finish, flag, log } from '../lib.mjs';
import { openGame } from '../lib_game.mjs';
const fails = []; let n = 0;
const ok = (c, what, extra = '') => { n++; if (!c) fails.push(what + (extra !== '' ? ` (${extra})` : '')); if (flag('verbose')) log((c ? '  ok   ' : '  FAIL ') + what + (extra !== '' ? ` (${extra})` : '')); };
const E = await engine(); const S = silence();
const P = (type, id, pos, props = {}, scale = [1, 1, 1]) => ({ type, id, pos, rot: 0, yaw: 0, scale, props });
const LV = (parts, settings = {}, ext = {}) => ({ version: 1, name: 'rewind', settings: { killY: -20, ...settings }, ext, parts: [P('block', 'floor', [0, -1, 0], {}, [120, 1, 60]), P('start', 's', [0, 0, 0]), ...parts] });
async function open(level) {
  const w = await makeWorld(level), inp = stubInput(); setInput(w, inp);
  const T = { w, inp, g: w.game, ctx: w.ctx, p: w.player, id: (i) => w.byId.get(i),
    step: (k = 1) => { for (let i = 0; i < k; i++) { w.update(1 / 60); inp.clearEdges?.(); } },
    at: (x, z = 0) => { w.player.teleport({ x, y: 0.05, z }); T.step(15); },
    die: () => { w.player.kill('test'); T.step(100); } };
  T.step(3); return T;
}
try { // (each block is one small level)
  { // coins, counters, boxes, enemies, keys, stars
    const t = await open(LV([P('coin', 'c1', [3, 0, 0]), P('coin', 'c2', [5, 0, 0]), P('checkpoint', 'cp', [9, 0, 0]), P('coin', 'c3', [14, 0, 0]), P('coin_line', 'cl', [18, 0, 0]), P('item_box', 'ib', [24, 2, 0]),
      P('key', 'k', [28, 0, 0]), P('bonus_star', 'st', [32, 0, 0], { $dies: 'back' }), P('enemy_walker', 'e0', [5, 0, 20]), P('enemy_walker', 'e1', [14, 0, 20])]));
    t.at(3); t.at(5); t.id('e0').die('poof'); t.step(60); t.at(9); const c0 = t.g.coins, checkpoint = t.g.checkpoint;
    ok(c0 === 2 && !!checkpoint, 'two coins and the checkpoint', c0);
    t.at(14); t.at(18); t.at(28); t.at(32); t.id('e1').die('poof'); t.id('ib').open?.(t.ctx); t.step(60);
    ok(t.g.coins > c0 && t.g.keys === 1 && t.g.stars === 1 && !t.id('e1'), 'played on after the checkpoint', [t.g.coins, t.g.keys]);
    t.die();
    ok(t.g.coins === c0, 'the coin count is what it was at the checkpoint', t.g.coins); ok(t.g.keys === 0 && t.g.stars === 0, 'the key and star counts too');
    ok(!!t.id('c3') && !t.id('c3').collected && t.id('c3').object3D.visible, 'a coin taken after the checkpoint is back'); ok(!t.id('c1') || t.id('c1').collected, 'a coin taken before it stays taken');
    ok(!!t.id('k') && !t.id('k').collected, 'the key is back'); ok(!!t.id('e1') && !t.id('e1').dead, 'an enemy beaten after the checkpoint is back'); ok(!t.id('e0'), 'an enemy beaten before it stays beaten');
    ok(Math.abs(t.p.pos.x - 9) < 1.5 && t.g.hearts === t.g.maxHearts, 'the hero is at the checkpoint with full hearts'); ok(t.g.deaths === 1, 'the death is counted');
    t.at(14); ok(t.g.coins === c0 + 1, 'the coin can be collected again', t.g.coins); t.die(); ok(t.g.coins === c0 && t.g.deaths === 2, 'a second death goes back to the same moment', t.g.coins);
    t.at(14); t.at(9); t.die(); ok(t.g.coins === c0, 'touching the same checkpoint again does not save again', t.g.coins); t.w.dispose();
  }
  { // no checkpoint yet; two checkpoints
    const t = await open(LV([P('coin', 'c1', [3, 0, 0]), P('checkpoint', 'a', [7, 0, 0]), P('coin', 'c2', [11, 0, 0]), P('checkpoint', 'b', [15, 0, 0]), P('coin', 'c3', [19, 0, 0])]));
    t.at(3); t.die(); ok(t.g.coins === 0 && !t.id('c1').collected && Math.abs(t.p.pos.x) < 1.5, 'before any checkpoint a death goes back to the level start');
    t.at(3); t.at(7); t.at(11); t.at(15); t.at(19); t.die(); ok(t.g.coins === 2 && Math.abs(t.p.pos.x - 15) < 1.5, 'with two checkpoints the newest one counts', t.g.coins); t.w.dispose();
  }
  { // switches, doors, platforms, props, rules, goals, timers
    const t = await open(LV([P('checkpoint', 'cp', [4, 0, 0]), P('switch', 'sw', [12, 0, 0], { channel: 'A' }), P('door', 'd', [16, 0, 8], { channel: 'A' }), P('moving_platform', 'mp', [30, 2, 10]),
      P('coin', 'c1', [20, 0, 0]), P('coin', 'c2', [24, 0, 0], { })], { objectives: [{ type: 'collect', tag: 'coin', count: 9 }] },
    { vars: { gold: { value: 5 }, kept: { value: 1, keep: true } }, rules: [{ id: 'r1', when: { on: 'collectedN', group: '#coin', n: 1 }, then: [{ do: 'addVar', name: 'gold', by: 10 }] }] }));
    t.at(4); const mp = t.id('mp').pos.clone(), tick0 = t.ctx.time;
    t.step(1); t.w.signals.set('A', true); t.at(20); t.ctx.rules.vars.set('gold', 15); t.ctx.rules.vars.set('kept', 7); t.ctx.rules.flags.set('met', true); t.step(90);
    ok(t.w.signals.get('A') && t.ctx.rules.vars.get('gold') !== 5 && t.ctx.objectives.list[0].n === 1, 'switch, counter and goal moved on', t.ctx.objectives.list[0].n);
    t.w.player.dead = true; t.w._respawnPlayer();
    ok(!t.w.signals.get('A'), 'the switch channel is off again'); ok(t.ctx.rules.vars.get('gold') === 5, 'a rule counter is back', t.ctx.rules.vars.get('gold')); ok(t.ctx.rules.vars.get('kept') === 7, 'a counter marked "keep" is not');
    ok(!t.ctx.rules.flags.get('met'), 'a flag is back'); ok(t.ctx.objectives.list[0].n === 0, 'goal progress is back'); ok(t.id('mp').pos.distanceTo(mp) < 0.2, 'the platform is where it was', t.id('mp').pos.distanceTo(mp).toFixed(2));
    ok(Math.abs(t.ctx.time - tick0) < 0.4, 'world time too'); t.w.dispose();
  }
  { // gear, ammo, spells, powerups
    const t = await open(LV([P('checkpoint', 'cp', [4, 0, 0])])); const pu = Object.keys((await import('../../../src/play/powerups.js')).POWERUPS)[0], q = t.ctx.equipment;
    const gun = E.registry.allDefs().map((d) => d.id).find((i) => i.startsWith('gear_') && (q.give(i.slice(5)), Number.isFinite(q.ammo(i.slice(5))))).slice(5);
    for (const id of [...q.list]) if (id !== gun) q.remove(id); t.p.givePowerup?.(pu); t.at(4); const a0 = q.ammo(gun), had = q.list.length, powers = t.p.powerups.length;
    q.fire?.(); q.give(gun); q.remove(gun); q.give(gun); q.addAmmo?.(gun, 7); for (const x of [...t.p.powerups]) t.p.removePowerup?.(x.id); t.step(5); t.die();
    ok(q.list.length === had && q.ammo(gun) === a0, 'gear and ammo are what they were', `${q.ammo(gun)} / ${a0}`); ok(powers === 1 && t.p.powerups.length === powers, 'powerups held at the checkpoint are back', `${t.p.powerups.length} / ${powers}`); t.w.dispose();
  }
  { // options and older levels
    const parts = [P('checkpoint', 'cp', [4, 0, 0]), P('coin', 'c', [9, 0, 0]), P('enemy_walker', 'e', [9, 0, 20])];
    const play = async (s, ext) => { const t = await open(LV(parts, s, ext)); t.at(4); t.at(9); t.id('e').die('poof'); t.step(60); t.w.player.dead = true; t.w._respawnPlayer(); const r = [t.g.coins, !!t.id('e')]; t.w.dispose(); return r.join(); };
    ok(await play({}) === '0,true', 'a level that never chose gets the new default'); ok(await play({ onDeath: 'keep' }) === '1,false', '"Keep progress" keeps coins and beaten enemies'); ok(await play({ onDeath: 'checkpoint' }) === '0,true', '"Rewind the level" chosen');
    ok(await play({ hostility: 'ffa' }) === '1,false' && await play({ hostility: 'ffa', onDeath: 'checkpoint' }) === '0,true', 'a match keeps going unless it says otherwise');
    const { deathRule } = await import('../../../src/play/deathRule.js');
    ok(['survive', 'score', 'versus', 'last', 'best', 'collect'].every((win) => deathRule({ ext: { mode: { win } } }) === 'keep') && deathRule({ ext: { mode: { win: 'goal' } } }) === 'checkpoint', 'modes sort into match and journey');
  }
  { // time limit, stopwatch, lives, the Retry key
    const t = await open(LV([P('checkpoint', 'cp', [4, 0, 0]), P('coin', 'c', [9, 0, 0])], { timeLimit: 60 })); t.at(4); const at = t.g.time; t.step(120); t.die(); ok(t.g.time < at + 1.5, 'a countdown goes back', t.g.time.toFixed(1)); t.g.time = 61; t.step(100); ok(t.g.time < 2, 'running out of time gives the full time again', t.g.time.toFixed(1)); t.w.dispose();
    const u = await open(LV([P('checkpoint', 'cp', [4, 0, 0]), P('coin', 'c', [9, 0, 0])])); u.at(4); u.step(120); const c = u.g.time; u.die(); ok(u.g.time > c, 'a stopwatch keeps running');
    u.at(9); const d = u.g.deaths; u.w._retryAsked = true; u.step(2); ok(u.g.coins === 0 && u.g.deaths === d, 'Retry rewinds without counting a death'); u.w.dispose();
    const m = await open(LV([P('checkpoint', 'cp', [4, 0, 0]), P('coin', 'c', [9, 0, 0])], {}, { mode: { win: 'goal', lives: 3, countIn: false, results: false } })); const M = m.ctx.kits.mode; m.step(5); m.at(4); m.at(9); m.die();
    ok(M.lives === 2 && m.ctx.rules.vars.get('Lives') === 2 && m.g.coins === 0, 'a lost life stays lost while the level goes back', M.lives); m.at(4); m.die(); m.die(); ok(M.state === 'over', 'out of lives still ends the game', M.state); m.w.dispose();
  }
  for (const back of [true, false]) { // inside a game: one-time collectibles and tries. A star saves progress, in the file too, unless it is told to come back
    const { makeGame } = await import('../../../src/game/GameProject.js');
    const level = LV([P('checkpoint', 'cp', [4, 0, 0]), P('bonus_star', 'st', [9, 0, 0], { $pid: 'one', ...(back && { $dies: 'back' }) }), P('goal_star', 'goal', [50, 0, 0])]);
    const game = makeGame({ title: 'QA', levels: { a: { ...level, settings: { ...level.settings, onDeath: 'checkpoint' } } }, options: { lives: 5, savesWhen: back ? 'always' : 'clear' } }), id = 'a';
    const star = () => G.world().entities.find((e) => e.part?.type === 'bonus_star');
    const G = await openGame(game, {}); if (G.levelId() !== id) G.travel(id); G.frames(5); ok(G.world().level.settings.onDeath === 'checkpoint', 'the choice survives being saved in a game'); const w = G.world(), save = G.save;
    const at = (x) => { w.player.teleport({ x, y: 0.05, z: 0 }); G.frames(15); };
    const pid = star().part.props.$pid; at(4); let commits = 0; const write = save.commit; save.commit = (...a) => { commits++; return write(...a); }; at(9); const wrote = commits; const got = save.isGot(id, pid); w.player.kill('test'); G.frames(100);
    if (!back) { ok(wrote === 1, 'taking it writes the file, also where only a cleared level does', wrote); ok(got && save.isGot(id, pid) && save.stars(id) === 1 && G.runner.run.freshStars === 1 && Math.abs(w.player.pos.x - 4) < 1.5, 'a star is his in the file after a death, and he stands at the checkpoint', [got, save.isGot(id, pid), save.stars(id), w.player.pos.x]); G.close(); continue; }
    ok(got && !save.isGot(id, pid) && star()?.collected === false, 'a one-time collectible is uncollected in the save as well', [got, save.isGot(id, pid)]);
    ok(save.stars(id) === 0 && G.runner.run.freshStars === 0, 'and the star count of the file'); ok(G.world().ctx.lives.left === 4, 'a life stays used', G.world().ctx.lives.left); at(9); ok(save.isGot(id, pid), 'and can be collected again'); G.close();
  }
} catch (e) { fails.push('crashed: ' + (e.stack || e)); }
S.restore?.();
finish({ name: 'rewind', status: fails.length ? 'FAIL' : 'PASS', summary: `${n - fails.length} of ${n} checks`, metrics: { checks: n }, offenders: fails, notes: [] });
