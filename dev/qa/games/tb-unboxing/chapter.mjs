import assert from 'node:assert/strict';
import { loadBuiltinGame } from '../../../../src/games/index.js';
import { gameTotals, isUnlocked, levelStats, getLevel, isHub } from '../../../../src/game/GameProject.js';

import { emptySave, migrateSave } from '../../../../src/game/GameSave.js';

const game = await loadBuiltinGame('tb-unboxing');
assert.equal(Object.keys(game.levels).length, 69);
assert.equal(gameTotals(game).starsMax, 170);
const save = { cleared: {}, stars: {}, kinds: {} };
assert(!isUnlocked(game, save, 'w1-hub'));
save.cleared.prologue = true;
for (let n = 1; n <= 8; n++) {
  const world = 'w' + n, kind = world + 'buttons';
  const threshold = [0,8,18,30,44,58,72,88][n - 1];
  save.stars = { attic: threshold - 1 };
  if (threshold) assert(!isUnlocked(game, save, world + '-hub'));
  save.stars.attic = threshold;
  assert(isUnlocked(game, save, world + '-hub'));
  save.kinds[kind] = {};
  for (let i = 1; i <= 5; i++) {
    const id = world + '-c' + i;
    const stats = levelStats(game, id);
    assert.equal(stats.starsMax, 3, id);
    assert.equal(stats.kinds[kind].length, 3, id);
    assert.equal(isUnlocked(game, save, world + '-boss'), i > 3);
    assert(!isUnlocked(game, save, world + '-secret'));
    save.stars[id] = 1;
    save.kinds[kind][id] = stats.kinds[kind];
  }
  assert(isUnlocked(game, save, world + '-secret'));
  assert(!isUnlocked(game, save, 'rafters'));
  save.cleared[world + '-boss'] = true;
}
assert(isUnlocked(game, save, 'rafters'));
assert(!isUnlocked(game, save, 'sorting'));
save.cleared.rafters = true;
assert(isUnlocked(game, save, 'sorting'));
assert(!isUnlocked(game, save, 'sorter'));
save.cleared.sorting = true;
assert(isUnlocked(game, save, 'sorter'));
for (const id of Object.keys(game.levels)) for (const p of getLevel(game, id).parts) {
  if (p.type === 'progress_door') {
    assert(game.levels[p.props.target], id);
    if (p.props.entrance) assert(levelStats(game, p.props.target).entrances.some(e => e.name === p.props.entrance), id);
  }
}
console.log('PASS • 69 levels, 170 stars, 120 buttons, 8 Lid Keys, return doors and finale locks');

// Size-only fixture. This test never loads the fixture into a runner or exercises a route.
const fixture = emptySave();
for (const id of Object.keys(game.levels)) {
  const stats = levelStats(game, id);
  assert.equal(stats.pids.length, new Set(stats.pids).size, id + ' has duplicate pickup IDs');
  fixture.got[id] = stats.pids;
  for (const [kind, pids] of Object.entries(stats.kinds)) (fixture.kinds[kind] ??= {})[id] = pids;
  fixture.stars[id] = stats.stars.length + (isHub(game, id) ? 0 : 1);
  if (!isHub(game, id)) fixture.cleared[id] = true;
  fixture.stats.best[id] = { time: 1234.56, coins: 100 };
  fixture.fails[id] = 15;
}
const json = JSON.stringify(fixture);
assert.deepEqual(migrateSave(JSON.parse(json)), fixture);
assert(Buffer.byteLength(json) < 40 * 1024);
console.log('PASS • save fixture round-trips with all pickup IDs in ' + Buffer.byteLength(json) + ' bytes');
