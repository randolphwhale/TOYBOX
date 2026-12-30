// Species: an enemy's kind and main colour carry level, rank, health, power and what is inside (parts/speciesRules.js, systems/toughness.js).
//   node dev/qa/successor/species.test.mjs
import assert from 'node:assert/strict';
import { mkWorld, P, flat, registry } from '../../A/movement.lib.mjs';
await registry.ensureAll?.();
const S = await import('../../../src/parts/speciesRules.js'), { settle, giveGame } = await import('../../../src/game/forPlay.js'), { kitsFor } = await import('../../../src/kits/load.js'), { validateGame, emptyGame } = await import('../../../src/game/GameProject.js');
let n = 0; const ok = (name) => { n++; console.log('ok ' + name); };
const only = (s, type) => s.w.entities.filter((e) => e.part?.type === type && e.alive !== false);
const RED = { palette: { aaaaaa: '#d03030' } }, red = { name: 'Fire Walker', kind: 'enemy_walker', keys: ['aaaaaa', 'bbbbbb'], orig: '#aaaaaa', hex: '#d03030', $hp: 3, $power: 2, $lvl: 4, $inside: { items: [{ piece: 'key' }] } };
const plain = { name: 'Walker', kind: 'enemy_walker', keys: ['aaaaaa'], orig: '#aaaaaa', hex: null, $hp: 2 };
const world = (parts, settings = {}, ext) => { const s = mkWorld([...flat(), ...parts], undefined, undefined, { settings, ext }); s.settle(5); return s; }, W = (props = {}, at = [0, 0, 5]) => P('enemy_walker', at, { props });

{ // which species a piece is
  const all = { red, plain }, of = (props, type = 'enemy_walker') => S.speciesOf({ type, props }, all)?.[0] ?? null;
  assert.equal(of({ $look: RED }), 'red'); assert.equal(of({ $look: { palette: { bbbbbb: '#D03030' } } }), 'red', 'any shade of the main colour'); assert.equal(of({ $look: { palette: { aaaaaa: '#d03031' } } }), null, 'exactly the same colour');
  assert.equal(of({}), 'plain', 'as made'); assert.equal(of({ $look: { palette: { aaaaaa: '#aaaaaa' } } }), 'plain'); assert.equal(of({ $look: { palette: { cccccc: '#123456' } } }), 'plain', 'another colour of it does not matter');
  assert.equal(of({ $look: RED, $species: false }), null, 'only the colour'); assert.equal(of({ $look: RED }, 'enemy_spinner'), null); assert.equal(S.speciesOf({ type: 'enemy_walker', props: {} }, undefined), null);
  const p = { type: 'enemy_walker', props: { $look: RED, $lvl: 9 } }, q = S.asSpecies(p, all); assert.deepEqual([q.props.$lvl, q.props.$hp, q.props.$inside.items.length], [9, 3, 1], 'its own setting wins'); assert.equal(p.props.$hp, undefined, 'the placed piece is untouched');
  assert.equal(S.asSpecies({ type: 'enemy_walker', props: { $look: RED, $loot: 'mine' } }, all).props.$inside, undefined, 'an older loot table of its own counts');
  const c = S.cleanSpecies({ red: { ...red, junk: 1, $hp: 'x' }, gone: null, 'b d': red }); assert.deepEqual([Object.keys(c), c.red.junk, c.red.$hp, c.red.$lvl], [['red', 'gone'], undefined, undefined, 4]);
}
ok('kind and exactly that colour; own settings win');

{ // health and power without RPG
  const hp0 = only(world([W()]), 'enemy_walker')[0].hp; let s = world([W({ $look: RED }), W({}, [3, 0, 5])], { species: { red } }); const [a, b] = only(s, 'enemy_walker'); assert(!s.w.ctx.kits?.rpg, 'a species does not turn RPG on');
  assert.equal(b.hp, hp0, 'another colour is as ever'); assert(a.hp >= hp0 * 3, 'three times the health and more for its level: ' + a.hp); const h = s.w.game.hearts; s.p.iframes = 0; s.p.hurt(1, { from: a.pos, attacker: a }); assert.equal(h - s.w.game.hearts, 3, 'twice the damage of level 4, in whole hearts');
  s = world([W({}, [0, 0, 3])], { species: { red } }); { const h = s.w.game.hearts; s.p.iframes = 0; s.p.hurt(1, { from: only(s, 'enemy_walker')[0].pos }); assert.equal(h - s.w.game.hearts, 1); }
  s = world([W({ $look: RED }, [0, 0, 2.5])], { species: { red }, health: { show: 'hearts', max: 9, hit: 1 } }); { const h = s.w.game.hearts; s.p.iframes = 0; s.p.hurt(1, { from: only(s, 'enemy_walker')[0].pos }); assert.equal(h - s.w.game.hearts, 3, 'the nearest one, when nobody says who it was'); }
  only(s, 'enemy_walker')[0].die('poof'); s.run(200); assert.equal(only(s, 'key').length, 1, 'what the species holds'); assert.deepEqual(s.errs, []);
  s = world([], { species: { plain } }); const e = s.w.ctx.spawn('enemy_walker', { pos: [0, 0, 6] }); assert(e.hp > hp0, 'one that a spawner makes too');
}
ok('no RPG: health, power, what is inside');

{ // with RPG
  const s = world([W({ $look: RED }), W({ $look: RED, $lvl: 1, $hp: 1 }, [3, 0, 5])], { species: { red } }, { rpg: { enemyLevel: 1, spread: 0 } }); s.run(5); const [a, b] = only(s, 'enemy_walker'); assert.deepEqual([a.rpg.lvl, b.rpg.lvl], [4, 1]); assert(a.hp > b.hp * 3); assert.deepEqual(s.errs, []);
}
ok('RPG: level and health');

{ // a level's own version over the game's; only the kinds a level has; what it holds brings its kit; stored with the game
  const g = emptyGame('T'); g.options.species = { red, plain, far: { ...red, kind: 'enemy_spinner' } }; const L = () => ({ version: 1, name: 'x', settings: { species: { plain: { ...plain, $hp: 5 } } }, parts: [W({ $look: RED })] });
  let l = settle(giveGame(L(), g)); assert.deepEqual([Object.keys(l.settings.species).sort(), l.settings.species.plain.$hp], [['plain', 'red'], 5]); l = L(); l.settings.species = { red: null }; assert.deepEqual(Object.keys(settle(giveGame(l, g)).settings.species), ['plain'], 'a level can do without one');
  assert.equal(settle({ version: 1, name: 'x', settings: {}, parts: [W()] }).settings.species, undefined, 'an old level has none');
  assert(kitsFor({ parts: [W()], settings: { species: { a: { ...red, $inside: { items: [{ piece: 'rpg_companion_recruit' }] } } } } }, true).includes('rpg'));
  assert.deepEqual(validateGame(JSON.parse(JSON.stringify(g))).game.options.species.red.$hp, 3);
}
ok('game and level');
console.log(n + ' groups passed');
