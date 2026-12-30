// XP and levels without RPG: what gives XP, what a level gives, who asks for one, dying, a game's levels, the RPG kit (core/levels.js, play/growth.js).
//   node dev/qa/successor/levels.test.mjs
import assert from 'node:assert/strict';
import { mkWorld, P, flat, registry } from '../../A/movement.lib.mjs';
await registry.ensureAll?.();
const L = await import('../../../src/core/levels.js'), { kitsFor } = await import('../../../src/kits/load.js'), { settle, giveGame } = await import('../../../src/game/forPlay.js'), { validateGame, emptyGame } = await import('../../../src/game/GameProject.js'), { systemsIn, neededIn } = await import('../../../src/game/systems.js');
let n = 0; const ok = (name) => { n++; console.log('ok ' + name); };
const world = (parts = [], settings = {}, ext) => { const s = mkWorld([...flat(), ...parts], undefined, undefined, { settings, ext }); s.settle(5); return s; };
const on = (o = {}) => ({ levels: { on: true, ...o } }), foe = (at = [0, 0, 5], props = {}) => P('enemy_walker', at, { props }), foes = (s) => s.w.entities.filter((e) => e.part?.type === 'enemy_walker' && !e.dead && !e.dying && e.alive !== false), beat = (s, e) => { e.die?.('squash'); s.run(3); };
const gate = (props) => P('rpg_level_gate', [0, 0, -8], { props });

{ // the numbers
  const l = L.levelsOf({}); assert.equal(l.on, undefined); assert.deepEqual([1, 2, 3].map((k) => L.xpFor(l, k)), [50, 75, 100]); assert.equal(L.cleanLevels({}), undefined, 'nothing said is not stored'); assert.deepEqual(L.cleanLevels({ on: false, top: 5 }), { on: false });
  const g = L.levelsOf(on({ gives: [{ id: 'hearts', value: 1, every: 2 }, { id: 'damage', value: 10 }, { id: 'move:wallKick', at: 3 }, { id: '<b>' }, 5] })); assert.equal(g.gives.length, 3);
  assert.deepEqual(L.givenBy(g, 1), [{ id: 'move:wallKick', value: false }]); assert.deepEqual(L.givenBy(g, 5), [{ id: 'hearts', value: 2 }, { id: 'damage', value: 40 }, { id: 'move:wallKick', value: true }]);
}
ok('numbers');

{ // who has levels
  assert.equal(world([foe()]).w.ctx.growth, null, 'an ordinary level has none'); assert.equal(world([foe()], { enemyLevel: 5 }).w.ctx.growth, null, 'nor for a tough enemy');
  for (const [parts, ext] of [[[gate({ need: 'level', value: 2 })]], [[], { rules: [{ id: 'r', when: { on: 'levelStart' }, then: [{ do: 'giveXp', value: 60 }] }] }], [[], { rules: [{ id: 'r', when: { on: 'levelReached', group: 2 }, then: [{ do: 'toast', text: 'x' }] }] }]]) {
    const s = world(parts, {}, ext); assert(s.w.ctx.growth, 'something asks'); assert.deepEqual(Object.keys(s.w.ctx.kits || {}), [], 'and brings nothing else'); assert.deepEqual(s.errs, []); assert(systemsIn(s.w.level).has('levels'));
    assert.equal(world(parts, { levels: { on: false } }, ext).w.ctx.growth, null, 'off is off');
  }
  assert(neededIn({ parts: [gate({ need: 'level', value: 2 })], settings: {} }).has('levels')); assert.deepEqual(kitsFor({ parts: [gate({ need: 'quest', quest: 'x' })], settings: {} }, true), ['rpg'], 'a quest still needs its kit');
}
ok('only where something uses them');

{ // XP, a level, what it gives
  const s = world([foe(), foe([3, 0, 5], { $xp: 5 }), foe([6, 0, 5])], on({ first: 45, more: 0, top: 3, gives: [{ id: 'hearts', value: 1, every: 1 }, { id: 'damage', value: 50, every: 1 }, { id: 'move:wallKick', at: 2 }] })), G = s.w.ctx.growth, [a, b, c] = foes(s), g = s.w.game, said = []; const t = g.toast; g.toast = (x) => { said.push(x); t?.call(g, x); };
  assert.equal(s.p.moveEnabled('wallKick'), false, 'his later'); beat(s, a); assert.deepEqual([G.level, G.xp], [1, 8]); const was = g.maxHearts; beat(s, b); s.run(3); assert.deepEqual([G.level, G.xp], [2, 3], 'five times the XP'); assert.equal(g.maxHearts, was + 1); assert.equal(g.hearts, g.maxHearts); assert.equal(s.p.moveEnabled('wallKick'), true);
  assert(said.some((x) => /^Level 2! \+1 heart, hits 50% harder, Wall kick$/i.test(x)), said.join('|')); c.hp = 9; c.onHit({ kind: 'blunt', damage: 2, from: s.p }, s.w.ctx); assert.equal(c.hp, 6, '2 and half again'); c.onHit({ kind: 'blunt', damage: 2, from: a, owner: a }, s.w.ctx); assert(c.hp === 6 || c.hp === 4, 'only his own hits');
  G.giveXp(9999); s.run(3); assert.deepEqual([G.level, G.xp, G.part, G.giveXp(5)], [3, 0, 1, 0], 'the highest is the highest'); s.w.ctx.effects.set('hat', [{ id: 'xp', value: 100 }]); assert.deepEqual(s.errs, []);
}
{ const s = world([], on()); s.w.ctx.effects.set('hat', [{ id: 'xp', value: 100 }]); assert.equal(s.w.ctx.growth.giveXp(10), 20, 'clothes can give more XP'); s.w.ctx.events.emit('coin', { added: 3 }); assert.equal(s.w.ctx.growth.xp, 20, 'coins give none unless set'); }
{ const s = world([], on({ from: { enemy: 0, coin: 1, star: 5, goal: 7 } })), G = s.w.ctx.growth; s.w.ctx.events.emit('coin', { added: 3 }); s.w.ctx.events.emit('star', {}); s.w.ctx.events.emit('objective', { done: true, index: 0, list: [] }); assert.equal(G.xp, 15); }
{ // a tougher foe and a stomp: his level counts
  const s = world([foe([0, 0, 5], { $lvl: 30 })], on({ gives: [{ id: 'damage', value: 100, every: 1 }] })), e = foes(s)[0], hit = () => { const h = e.hp; e.onHit({ kind: 'stomp', damage: 1, from: s.p }, s.w.ctx); e.invuln = 0; return h - e.hp; }; const one = hit(); s.w.ctx.growth.giveXp(50); s.run(3); assert.equal(one, 2); assert.equal(hit(), 4); }
ok('XP, levels and what they give');

{ // rules and gates
  const s = world([gate({ need: 'level', value: 3 })], on({ first: 10, more: 0 }), { rules: [{ id: 'a', when: { on: 'levelReached', group: 2 }, then: [{ do: 'setVar', var: 'two', value: 1 }] }, { id: 'b', when: { on: 'levelReached', group: '3' }, then: [{ do: 'addVar', var: 'three', value: 1 }] }, { id: 'c', when: { on: 'channelOn', channel: 'A' }, if: [{ stat: 'level', op: '>=', value: 3 }], then: [{ do: 'setVar', var: 'asked', value: 1 }] }] });
  const v = (k) => s.w.ctx.rules.vars.get(k), G = s.w.entities.find((e) => e.part?.type === 'rpg_level_gate'), A = () => { s.w.signals.set?.('A', true); s.run(3); s.w.signals.set?.('A', false); s.run(3); };
  A(); assert(!v('asked')); s.w.ctx.growth.giveXp(35); s.run(5); assert.deepEqual([v('two'), v('three')], [1, 1], 'a level jumped over counts too'); s.w.ctx.growth.giveXp(10); s.run(5); assert.equal(v('three'), 1, 'only once'); A(); assert(v('asked')); assert(G.open, 'the gate'); assert.deepEqual(s.errs, []);
}
ok('rules and gates');

{ // where it is set
  const g = emptyGame('T'); g.options.levels = { on: true, top: 5, junk: 1 }; const l = (settings = {}) => settle(giveGame({ version: 1, name: 'x', settings, parts: [] }, g)).settings; assert.equal(L.levelsOf(l()).top, 5); assert.equal(L.levelsHere({ parts: [], settings: l({ levels: { on: false } }) }), false);
  const kept = validateGame(JSON.parse(JSON.stringify(g))).game.options.levels; assert.equal(kept.top, 5); assert.equal(kept.junk, undefined);
}
{ const s = world([foe()], on(), { rpg: { on: true } }); assert.equal(s.w.ctx.growth, null, 'the RPG kit has its own'); assert(s.w.ctx.kits.rpg.level >= 1); assert.deepEqual(s.errs, []); }
ok('game, level, and the RPG kit');

{ // dying goes back to the checkpoint, and what comes along
  const { createGrowth } = await import('../../../src/play/growth.js'), ctx = { settings: {}, level: { parts: [], settings: {} }, save: { data: { growth: { v: 1, who: { me: { lvl: 4, xp: 3 } } } } }, events: { on: () => () => {}, emit() {} } }; assert.equal(createGrowth(ctx).level, 4, 'a later level of the game knows his level'); ctx.settings = { levels: { on: false } }; assert.equal(createGrowth(ctx), null);
  for (const [stay, want] of [[undefined, 1], ['stay', 2]]) {
    const s = world([P('checkpoint', [6, 0, 0], {})], { ...on({ first: 10 }), onDeath: 'checkpoint', ...(stay ? { comeBack: { enemies: 'stay' } } : {}) }), G = () => s.w.ctx.growth; s.p.teleport({ x: 6, y: 0.05, z: 0 }); s.run(15); G().giveXp(12); s.run(3); assert.equal(G().level, 2); s.p.kill('test'); s.run(150); assert(!s.p.dead); assert.equal(G().level, want, 'after dying, enemies ' + (stay || 'come back')); assert.equal(s.w.game.maxHearts, 2 + want); assert.deepEqual(s.errs, []);
  }
}
ok('dying, and the next level');
console.log(n + ' groups passed');
