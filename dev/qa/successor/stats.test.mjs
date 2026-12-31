// Stats and skills without RPG: points, prices, what they do, who asks for them, shrines, gates, rules, dying (core/stats.js, play/growth.js, play/heroHits.js).
//   node dev/qa/successor/stats.test.mjs
import assert from 'node:assert/strict';
import { mkWorld, P, flat, registry } from '../../A/movement.lib.mjs';
await registry.ensureAll?.();
const C = await import('../../../src/core/stats.js'), { EFFECT_KINDS, effectText, nameStats } = await import('../../../src/play/effects.js'), { kitsFor } = await import('../../../src/kits/load.js'), { validateGame, emptyGame } = await import('../../../src/game/GameProject.js'), { heroPower } = await import('../../../src/play/heroHits.js');
let n = 0; const ok = (name) => { n++; console.log('ok ' + name); };
const world = (parts = [], settings = {}, ext) => { const s = mkWorld([...flat(), ...parts], undefined, undefined, { settings, ext }); s.settle(5); return s; }, on = { on: true };
const foe = (at = [0, 0, 5], props = {}) => P('enemy_walker', at, { props }), foes = (s) => s.w.entities.filter((e) => e.part?.type === 'enemy_walker' && e.alive !== false), kits = (s) => Object.keys(s.w.ctx.kits || {});
const shrine = (props) => P('rpg_stat_shrine', [3, 0, 0], { props }), one = (s, t) => s.w.entities.find((e) => e.part?.type === t);

{ // the usual ones make sense, and what is stored is clean
  const st = C.statsOf({}), sk = C.skillsOf({}); assert.deepEqual([st.list.length, sk.list.length, st.on, st.own], [6, 12, undefined, false]); nameStats(st.list);
  for (const x of [...st.list, ...sk.list]) { assert(x.gives.length, x.label); for (const g of x.gives) { assert(EFFECT_KINDS[g.id], `${x.label}: ${g.id}`); assert(!/undefined|NaN/.test(effectText([g]))); } if (x.after) assert(sk.list.some((y) => y.id === x.after)); }
  assert.equal(C.cleanStats({}), undefined); assert.deepEqual(C.cleanStats({ on: true }), { on: true }); const c = C.cleanStats({ on: true, list: [{ id: 'a', label: '  Charm ', color: 'red', gives: [{ id: 'hearts', value: '2', per: 3 }, { id: '<x>' }] }, { id: 'a' }, { id: 'B!' }] }); assert.equal(c.list.length, 1); assert.equal(c.list[0].label, 'Charm'); assert.deepEqual(c.list[0].gives, [{ id: 'hearts', value: 2, per: 3 }]);
  assert.deepEqual(C.statGives(st.list[3], 11), [{ id: 'hearts', value: 2 }, { id: 'harm', value: -22 }]); assert.equal(C.newId('Charm!', [{ id: 'charm' }]), 'charm_2'); assert.equal(effectText([{ id: 'stat:might', value: 3 }]), '+3 Might');
}
ok('records');

{ // stats: points from levels and from nothing else, and what a point does
  const s = world([foe([0, 0, 5], { $lvl: 20 })], { stats: on, levels: { on: true, first: 10, more: 0 } }), G = s.w.ctx.growth, E = s.w.ctx.effects; assert.deepEqual(kits(s), []); assert.equal(G.skills, null); assert.equal(G.points('stat'), 0); assert.equal(G.spend('might'), false);
  G.giveXp(10); s.run(3); assert.equal(G.points('stat'), 2, 'the usual two a level'); assert(G.spend('might') && G.spend('might') && !G.spend('might')); assert.equal(E.total('melee'), 1.08); assert.equal(+heroPower(s.w.ctx, { kind: 'blunt' }).toFixed(3), 1.08); assert.equal(heroPower(s.w.ctx, { kind: 'arrow' }), 1); assert.equal(+heroPower(s.w.ctx, { kind: 'stomp' }).toFixed(3), 1.06);
  E.set('hat', [{ id: 'stat:might', value: 5 }]); s.run(2); assert.deepEqual([G.own('might'), G.value('might')], [2, 7]); assert.equal(+E.total('melee').toFixed(2), 1.28, 'a hat with Might counts'); E.clear('hat'); s.run(2); assert.equal(+E.total('melee').toFixed(2), 1.08);
  G.raise('grit', 5); s.run(2); assert.equal(s.w.game.maxHearts, 5, 'one from the level, one from five Grit'); assert.equal(G.respec(), 2); assert.deepEqual([G.own('might'), G.own('grit')], [0, 5], 'what was given stays'); assert.deepEqual(s.errs, []);
}
{ const s = world([], { stats: { on: true, list: [{ id: 'charm', label: 'Charm', start: 2, top: 3, gives: [] }] } }), G = s.w.ctx.growth; assert.equal(G.hasLevels, false, 'no levels, no XP'); assert.equal(G.giveXp(50), 0); assert.equal(G.value('Charm'), 2); G.givePoints(5); assert(G.spend('charm')); assert(!G.spend('charm'), 'as high as it goes'); assert.deepEqual(s.errs, []); }
ok('stats');

{ // skills: points, coins, an order, a gift, a move
  const list = [{ id: 'a', label: 'A', price: { of: 'points', n: 2 }, gives: [{ id: 'damage', value: 50 }] }, { id: 'b', label: 'B', price: { of: 'coins', n: 10 }, after: 'a', gives: [{ id: 'move:wallKick', value: true }] }, { id: 'c', label: 'C', price: { of: 'gift' }, gives: [{ id: 'hearts', value: 1 }] }];
  const s = world([], { skills: { on: true, list } }, { rules: [{ id: 'r', when: { on: 'skillLearned', group: 'b' }, then: [{ do: 'setVar', var: 'b', value: 1 }] }, { id: 't', when: { on: 'channelOn', channel: 'A' }, if: [{ skill: 'skill:b', is: true }], then: [{ do: 'teachSkill', value: 'skill:c' }] }] }), G = s.w.ctx.growth, g = s.w.game; assert.equal(G.stats, null); assert.deepEqual(kits(s), []);
  assert.equal(s.p.moveEnabled('wallKick'), false); assert.equal(G.whyNot('a'), 'Costs 2 points'); assert.equal(G.whyNot('b'), 'Needs A'); assert.equal(G.learn('c'), false); G.givePoints(3, 'skill'); assert(G.learn('a')); assert.equal(G.points('skill'), 1); assert.equal(s.w.ctx.effects.total('damage'), 1.5);
  assert.equal(G.whyNot('b'), 'Costs 10 coins'); g.earnCoins(12); assert(G.learn('b')); assert.equal(g.coins, 2, 'a skill bought without any points'); assert.equal(s.p.moveEnabled('wallKick'), true); s.run(3); assert.equal(s.w.ctx.rules.vars.get('b'), 1); s.w.signals.set('A', true); s.run(3); assert(G.knows('c')); assert.equal(g.maxHearts, 4);
  assert.equal(G.respec(), 2); assert.deepEqual([G.knows('a'), G.knows('b'), G.knows('c')], [false, true, true], 'points come back; bought and given ones stay'); assert.deepEqual(s.errs, []);
}
ok('skills');

{ // who asks, and only that part
  const rule = (then) => ({ rules: [{ id: 'r', when: { on: 'levelStart' }, then: [then] }] });
  for (const [parts, ext, set, want] of [[[shrine({ mode: 'point' })], null, {}, 'stats'], [[shrine({ mode: 'skill' })], null, {}, 'skills'], [[P('rpg_level_gate', [0, 0, -8], { props: { need: 'stat', stat: 'grit', value: 3 } })], null, {}, 'stats'], [[], rule({ do: 'raiseStat', stat: 'stat:zip', value: 2 }), {}, 'stats'], [[], rule({ do: 'teachSkill', value: 'skill:scrappy' }), {}, 'skills'], [[], null, { wardrobe: { clothes: { 'hat:cap': [{ id: 'stat:luck', value: 2 }] } } }, 'stats']]) {
    const s = world(parts, set, ext || undefined), G = s.w.ctx.growth; assert(G?.[want], want); assert.deepEqual([!!G.stats, !!G.skills, G.hasLevels], [want === 'stats', want === 'skills', false], 'nothing else comes along'); assert.deepEqual(kits(s), []); assert.deepEqual(s.errs, []);
  }
  assert.equal(world([foe()]).w.ctx.growth, null); assert.deepEqual(kitsFor({ parts: [shrine({ mode: 'respec' })], settings: {} }, true), []);
}
ok('only what is used');

{ // shrines and gates
  const s = world([shrine({ mode: 'point', amount: 3 }), P('rpg_level_gate', [0, 0, -8], { props: { need: 'stat', stat: 'grit', value: 3 } })]), G = s.w.ctx.growth, a = one(s, 'rpg_stat_shrine'), gate = one(s, 'rpg_level_gate'); assert(a.canInteract()); a.interact(); assert.equal(G.points('stat'), 3); assert(!a.canInteract(), 'once'); assert(!gate.open); for (let i = 0; i < 3; i++) G.spend('grit'); s.run(3); assert(gate.open); assert.deepEqual(s.errs, []);
  const b = world([shrine({ mode: 'blessing', stat: 'might' })], { stats: on }); one(b, 'rpg_stat_shrine').interact(); b.run(2); assert.equal(b.w.ctx.growth.value('might'), 3); b.run(60 * 181); assert.equal(b.w.ctx.growth.value('might'), 0, 'it wears off'); assert.deepEqual(b.errs, []);
}
ok('shrines and gates');

{ // a stat that teaches a move, a move that comes with a weapon, and no stat that raises a stat
  const list = [{ id: 'zip', label: 'Zip', start: 0, top: 9, gives: [{ id: 'move:dive', per: 2 }, { id: 'stat:zip', value: 1 }, { id: 'speed', value: 5 }] }], c = C.statsOf({ stats: { list } }).list[0]; assert.deepEqual(c.gives.map((g) => g.id), ['move:dive', 'speed']);
  const kinds = { base_toy_mallet: { effects: [{ id: 'move:wallKick', value: true }] } }, s = world([], { stats: { on: true, list }, weapons: { kinds } }), G = s.w.ctx.growth, E = s.w.ctx.effects, told = []; s.w.ctx.events.on('playerKnack', (e) => told.push(e.name));
  G.givePoints(3); assert.equal(E.move('dive'), false); G.spend('zip'); assert.equal(E.move('dive'), false, 'one point is not enough'); assert(!s.p.moveEnabled('dive')); G.spend('zip'); assert.equal(E.move('dive'), true); assert(s.p.moveEnabled('dive')); assert.deepEqual(told, ['dive'], 'it is announced once'); G.spend('zip'); assert.equal(told.length, 1);
  assert.equal(E.move('wallKick'), false, 'not without the sword'); s.w.ctx.equipment.give('base_toy_mallet'); s.run(5); assert.equal(E.move('wallKick'), true); assert.equal(E.move('jump'), undefined, 'the rest is as it was');
  assert.equal(effectText([{ id: 'move:dive', value: true }]), 'new move: Dive'); assert.equal(effectText([{ id: 'move:dive', value: false }]), ''); assert.deepEqual(s.errs, []);
}
ok('moves from stats and weapons');

{ // the new things an effect can do
  const s = world([foe([0, 0, 5], { $lvl: 20 }), foe([1, 0, 5], { $lvl: 20 }), foe([9, 0, 5])], { health: { show: 'number', max: 100, hit: 10 } }), E = s.w.ctx.effects, g = s.w.game, [a, b, c] = foes(s), hurt = () => { s.p.iframes = 0; const h = g.health; s.p.hurt(1, {}); return h - g.health; };
  assert.equal(hurt(), 10); E.set('x', [{ id: 'harm', value: -50 }]); assert.equal(hurt(), 5); E.set('x', [{ id: 'dodge', value: 90 }]); s.w.ctx.rng = () => 0.1; assert.equal(hurt(), 0); s.w.ctx.rng = () => 0.95; assert.equal(hurt(), 10);
  E.set('x', [{ id: 'crit', value: 100 }]); s.w.ctx.rng = () => 0.5; const h0 = a.hp; a.onHit({ kind: 'blunt', damage: 1, from: s.p }, s.w.ctx); assert.equal(h0 - a.hp, 2); a.invuln = 0; b.invuln = 0;
  E.set('x', [{ id: 'wave', value: 3 }]); const hb = b.hp; a.onHit({ kind: 'stomp', damage: 1, from: s.p }, s.w.ctx); assert.equal(hb - b.hp, 1, 'the ring reaches the one beside it');
  E.set('x', [{ id: 'spoils', value: 100 }]); const was = g.health; c.die('squash'); s.run(2); assert.equal(g.health, was + 10); E.set('x', [{ id: 'coins', value: 50 }]); g.coins = 0; for (let i = 0; i < 4; i++) g.addCoins(1); assert.equal(g.coins, 6, 'half coins add up'); assert.equal(g.found, 4, 'found is what lay there');
  E.set('x', [{ id: 'revive', value: true }]); g.hearts = 0.3; s.p.iframes = 0; s.p.hurt(1, {}); assert(!s.p.dead); assert.equal(g.health, 1); s.p.iframes = 0; s.p.hurt(1, {}); assert(s.p.dead, 'only once'); assert.deepEqual(s.errs, []);
}
ok('what effects can do');

{ // dying at a checkpoint, a game
  const s = world([P('checkpoint', [6, 0, 0], {})], { stats: on, skills: on, onDeath: 'checkpoint' }), G = s.w.ctx.growth; G.givePoints(1); G.spend('might'); s.p.teleport({ x: 6, y: 0.05, z: 0 }); s.run(15); G.givePoints(3); G.spend('might'); G.givePoints(1, 'skill'); G.learn('scrappy'); s.p.kill('test'); s.run(150); assert.deepEqual([G.own('might'), G.points('stat'), G.knows('scrappy')], [1, 0, false]); assert.equal(+s.w.ctx.effects.total('melee').toFixed(2), 1.04); assert.deepEqual(s.errs, []);
  const g = emptyGame('T'); g.options.stats = { on: true, list: [{ id: 'charm', label: 'Charm', x: 1 }] }; g.options.skills = { on: false, list: [] }; const o = validateGame(JSON.parse(JSON.stringify(g))).game.options; assert.equal(o.stats.list[0].id, 'charm'); assert.deepEqual(o.skills, { on: false });
}
ok('dying, a game');
console.log(n + ' groups passed');
