// Enemy strength without Rank: Level moves health, damage and XP, each can be adjusted alone, Auto follows a zone, the place or Lad, and
// none of it turns RPG on (systems/enemyLevels.js, systems/toughness.js).
//   node dev/qa/successor/enemyStrength.test.mjs
import assert from 'node:assert/strict';
import { mkWorld, P, flat, registry } from '../../A/movement.lib.mjs';
await registry.ensureAll?.();
const E = await import('../../../src/systems/enemyLevels.js'), { powerOf } = await import('../../../src/systems/toughness.js'), { kitsFor } = await import('../../../src/kits/load.js'), { settle, giveGame } = await import('../../../src/game/forPlay.js'), { validateGame, emptyGame } = await import('../../../src/game/GameProject.js');
let n = 0; const ok = (name) => { n++; console.log('ok ' + name); };
const W = (props = {}, at = [0, 0, 5]) => P('enemy_walker', at, { props }), foes = (s) => s.w.entities.filter((e) => e.part?.type === 'enemy_walker' && e.alive !== false);
const world = (parts, settings = {}, ext) => { const s = mkWorld([...flat(), ...parts], undefined, undefined, { settings, ext }); s.settle(5); return s; };

{ // the numbers
  assert.deepEqual(E.strengthOf({}, 1), { lvl: 1, health: 1, damage: 1, xp: 1 }); const at = (l, p) => { const s = E.strengthOf(p, l); return [s.health, s.damage, s.xp].map((x) => +x.toFixed(3)); };
  assert.deepEqual(at(6, {}), [2.1, 1.75, 6], 'Level moves all three'); assert.deepEqual(at(6, { $hp: 2 }), [4.2, 1.75, 6], 'one alone'); assert.deepEqual(at(11, { $hp: 2 }), [6.4, 2.5, 11], 'and it is kept when Level moves');
  for (const [key, field] of [['$hp', 'health'], ['$power', 'damage'], ['$xp', 'xp']]) { const k = E.adjustTo({}, key, 7, 6); assert(Math.abs(E.strengthOf({ [key]: k }, 6)[field] - 7) < 0.02, 'what the bar says is what it is: ' + key); }
  assert.equal(E.adjustTo({}, '$hp', E.ofLevel.$hp(6), 6), undefined, 'as the level gives is not stored'); assert.equal(E.strengthOf({ $xp: 0 }, 3).xp, 0, 'no XP is a choice');
  assert.deepEqual(at(1, { $rank: 'elite' }), [2.2, 1, 3], 'an old elite'); assert.deepEqual(at(1, { $rank: 'boss' }), [1.5, 1, 10]);
}
ok('one bar moves three, each adjusts alone');

{ // in play, without RPG
  const s = world([W(), W({ $lvl: 11 }, [3, 0, 5]), W({ $lvl: 11, $hp: 0.1 }, [6, 0, 5])]), [a, b, c] = foes(s), hp = a.hp; assert.deepEqual(Object.keys(s.w.ctx.kits || {}), [], 'a level on an enemy brings no RPG');
  assert.equal(b.hp, Math.max(hp + 1, Math.round(hp * 3.2))); assert.equal(c.hp, 1); assert.deepEqual([a, b].map((e) => powerOf(s.w.ctx, e)), [1, 2.5]);
  const hit = (e) => { const h = s.w.game.hearts; s.p.iframes = 0; s.p.hurt(1, { from: e.pos, attacker: e }); const d = h - s.w.game.hearts; s.w.game.fillHearts(); return d; }; assert.equal(hit(a), 1); assert.equal(hit(b), 3, 'hearts are whole: 2.5 rounds');
  a.onHit({ kind: 'stomp', damage: 1, from: s.p }, s.w.ctx); assert(a.dead || a.dying, 'as made: one stomp'); const t = world([W({ $lvl: 20 })]), e = foes(t)[0], was = e.hp; e.onHit({ kind: 'stomp', damage: 1, from: t.p }, t.w.ctx); assert(!e.dead && !e.dying && e.hp < was, 'tougher: a stomp takes some'); assert.deepEqual([...s.errs, ...t.errs], []);
}
ok('play: health, damage, stomps');

{ // Auto
  const zone = P('rpg_level_zone', [0, 0, 5], { props: { min: 8, max: 8 }, scale: [1, 1, 1] }), lvl = (s) => foes(s).map((e) => e.strength.lvl);
  assert.deepEqual(lvl(world([W(), W({ $lvl: 3 }, [3, 0, 5])], { enemyLevel: 6 })), [6, 3], 'the level of the place, unless its own'); let s = world([zone, W(), W({}, [9, 0, 5]), W({ $lvl: 2 }, [1, 0, 5])], { enemyLevel: 6 }); assert.deepEqual(lvl(s), [8, 6, 2], 'a zone comes before the place'); assert.deepEqual(Object.keys(s.w.ctx.kits || {}), []);
  assert.deepEqual(lvl(world([W()])), [1], 'nothing set: Lad’s own level, and he has one'); s = world([]); s.w.ctx.growth = { level: 9 }; assert.equal(s.w.ctx.spawn('enemy_walker', { pos: [0, 0, 6] }).strength.lvl, 9, 'follows Lad');
  for (const p of [W({ $lvl: 5 }), W({ $rank: 'elite' }), zone]) assert.deepEqual(kitsFor({ parts: [p], settings: {} }, true), []);
}
ok('Auto: zone, place, Lad');

{ // game, level, area
  const g = emptyGame('T'); g.options.enemyLevel = 7; const L = (settings = {}) => settle(giveGame({ version: 1, name: 'x', settings, parts: [] }, g)).settings; assert.equal(E.placeLevel(L()), 7); assert.equal(E.placeLevel(L({ enemyLevel: 3 })), 3); assert.equal(E.placeLevel(L({ enemyLevel: 0 })), 0, 'Auto here, whatever the game says');
  assert.equal(validateGame(JSON.parse(JSON.stringify(g))).game.options.enemyLevel, 7); assert.equal(E.placeLevel({}, { rpg: { enemyLevel: 4 } }), 4, 'an older RPG level'); assert.equal(E.placeLevel({}, { rpg: { enemyLevel: 'auto' } }), 0);
}
ok('game, level and area');

{ // an older RPG level: rank is only more health and XP; the game's own balance counts on top
  const s = world([W({ $lvl: 4 }), W({ $lvl: 4, $xp: 3 }, [3, 0, 5]), W({ $rank: 'elite', $lvl: 4 }, [6, 0, 5])], { enemyLevel: 5 }, { rpg: { spread: 0 } }); s.run(5); const [a, b, c] = foes(s); assert.equal(b.strength.xp, 3 * a.strength.xp); assert(c.hp > a.hp); assert.deepEqual(s.errs, []);
  const t = world([W({ $lvl: 4 })], {}, { balance: { health: 2, damage: 3 } }), [d] = foes(t); assert(d.hp > a.hp); assert.equal(+(d.strength.damage / a.strength.damage).toFixed(3), 3);
}
ok('an older RPG level, the game balance');
console.log(n + ' groups passed');
