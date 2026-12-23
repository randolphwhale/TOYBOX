// Dying in a level made of several areas: back to how the area was on arrival; the other area keeps what was done there.
import { openGame, resolveGame } from '../lib_game.mjs';
import { newRoom, room, switchRoom } from '../../../src/game/Areas.js';
import assert from 'node:assert/strict';
const game = await resolveGame('tb-school');
const { putLevel } = await import('../../../src/game/GameProject.js');
game.id = 'qa-rewind-areas'; game.saveSlots = 3; game.options.memory = { purse: 'level', loot: 'area', foes: 'area', signals: 'area', rules: 'area', gear: 'game' };
const [a] = Object.keys(game.levels);
const P = (type, x, props = {}) => ({ id: 't' + x, type, scale: [1, 1, 1], pos: [x, 1, 0], yaw: 0, rot: 0, props });
const l = { version: 1, name: 'Atrium', settings: {}, ext: {}, parts: [P('start', 0), { ...P('block', 1), pos: [0, 0, 0], scale: [40, 1, 20] }, P('coin', 6)] };
const id = newRoom(l, 'Loft');
room(l, id).level.parts = [P('start', 0), { ...P('block', 1), pos: [0, 0, 0], scale: [40, 1, 20] }, P('coin', 5), P('coin', 7), P('checkpoint', 9), P('coin', 12)];
putLevel(game, a, l);
const G = await openGame(game, { from: a, unlockAll: true, quiet: false });
const ctx = () => G.world().ctx, coin = (t) => G.world().entities.find((e) => e.part?.id === t), taken = (t) => { const e = coin(t); return !e || !!e.collected || !!e.inactive; };
const die = () => { G.world().player.dead = true; G.world()._respawnPlayer(); G.frames(3); };
try {
  G.frames(5); ctx().game.coins = 20; coin('t6').collect(ctx()); G.frames(5); assert.equal(ctx().game.coins, 21);
  assert.ok(G.runner.travelTo('area:' + id)); G.frames(5); assert.equal(ctx().game.coins, 21, 'the purse travels');
  coin('t5').collect(ctx()); G.frames(5); assert.equal(ctx().game.coins, 22);
  die(); assert.equal(ctx().game.coins, 21, 'back to the arrival purse'); assert.ok(!taken('t5'), 'the coin is back');
  coin('t5').collect(ctx()); G.world().player.teleport({ x: 9, y: 1.05, z: 0 }); G.frames(20); coin('t12').collect(ctx()); G.frames(5);
  const n = ctx().game.coins; die(); assert.equal(ctx().game.coins, n - 1, 'back to the checkpoint in this area'); assert.ok(taken('t5') && !taken('t12'));
  assert.ok(G.runner.travelTo('area:main')); G.frames(5); assert.equal(ctx().game.coins, n - 1); assert.ok(taken('t6'), 'the first area keeps what was taken there');
  die(); assert.ok(taken('t6')); assert.equal(ctx().game.coins, n - 1);
  assert.ok(G.runner.travelTo('area:' + id)); G.frames(5); assert.ok(taken('t5') && !taken('t12'), 'a coin given back by a death is still there on return');
  console.log('PASS dying in a level with several areas');
} finally { G.close(); }
process.exit(0);
