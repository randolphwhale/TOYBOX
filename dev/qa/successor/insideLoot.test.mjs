// Loot tables in "Inside" (parts/lootRules.js, systems/inside.js, play/loot.js): pieces, rewards, shared tables, enemies and chests.
//   node dev/qa/successor/insideLoot.test.mjs
import assert from 'node:assert/strict';
import { mkWorld, P, flat, registry } from '../../A/movement.lib.mjs';
await registry.ensureAll?.();
const R = await import('../../../src/parts/lootRules.js'), { insideOf, eachInside } = await import('../../../src/parts/insideRules.js'), { kitsFor } = await import('../../../src/kits/load.js');
const { rollRewards } = await import('../../../src/systems/items/tables.js');
let n = 0; const ok = (name) => { n++; console.log('ok ' + name); };
const seeded = (s = 5) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
const only = (s, type) => s.w.entities.filter((e) => e.part?.type === type && e.alive !== false);
const clean = (s) => assert.deepEqual(s.errs, []);
const E = (x, w, n = [1, 1]) => (/^(sparks|xp|nothing|gear:|table:|heart_tonic)/.test(x) ? { give: x, w, n } : { piece: x, w, n });
const table = (entries, guaranteed, rolls = 1) => ({ rolls, entries, ...(guaranteed && { guaranteed }) }), holds = (t, x = {}) => ({ $inside: { table: t, ...x } });

// ---- chances
{
  const t = table([E('heart', 50), E('key', 25), E('nothing', 25)]); R.setChance(t, 0, 60); assert.deepEqual(t.entries.map((e) => e.w), [60, 25, 15], 'nothing makes room');
  R.setChance(t, 0, 90); assert.deepEqual(t.entries.map((e) => e.w), [90, 10, 0], 'then the others'); R.setChance(t, 0, 20); assert.deepEqual(t.entries.map((e) => e.w), [20, 10, 70]);
  const u = table([E('heart', 30), E('key', 10)]); R.setChance(u, 0, 40); assert.deepEqual(u.entries.map((e) => e.w), [40, 60]); R.addEntry(u, E('gem', 0)); assert.equal(Math.round(R.total(u)), 100); assert.equal(Math.round(R.chanceOf(u, 2)), 33);
  R.addEntry(u, E('nothing', 0)); assert.equal(Math.round(R.chanceOf(u, 3)), 50); R.dropEntry(u, 3); assert.equal(Math.round(R.total(u)), 100);
  const one = table([]); R.addEntry(one, E('heart', 0)); assert.equal(one.entries[0].w, 100); R.addEntry(one, E('key', 0)); assert.deepEqual(one.entries.map((e) => e.w), [50, 50]);
  const f = R.tableFrom([{ piece: 'key' }, { piece: 'coin', count: 3 }], 'all'); assert.deepEqual([f.guaranteed.length, f.entries.length, f.guaranteed[1].n], [2, 0, [3, 3]]); assert.deepEqual(R.itemsFrom(f), { items: [{ piece: 'key' }, { piece: 'coin', count: 3 }], pick: 'all' });
  assert.deepEqual(R.tableFrom([{ piece: 'key' }, { piece: 'gem' }], 'one').entries.map((e) => e.w), [50, 50]);
  const count = {}, rng = seeded(3), z = table([E('heart', 70), E('key', 10), E('nothing', 20)]); for (let i = 0; i < 4000; i++) for (const d of R.rollPieces(z, {}, rng)) count[d.item.piece] = (count[d.item.piece] || 0) + 1;
  assert(Math.abs(count.heart / 40 - 70) < 3 && Math.abs(count.key / 40 - 10) < 2, JSON.stringify(count));
}
ok('chances add up to 100 and come true');

// ---- without RPG: pieces only
const crate = (props, ext, seed) => { const s = mkWorld([...flat(), P('wooden_crate', [0, 0, 2], { props })], undefined, undefined, { ext }); s.settle(5); if (seed) s.w.ctx.rng = seeded(seed); only(s, 'wooden_crate')[0].onHit({ kind: 'slash', from: s.p, damage: 1 }, s.w.ctx); s.run(200); return s; };
{
  let s = crate(holds(table([E('heart', 100)], [E('key', 1), E('coin', 1, [3, 3])]))); assert.deepEqual([only(s, 'heart').length, only(s, 'key').length, only(s, 'coin').length], [1, 1, 3], 'the always row and the roll'); assert(!s.w.ctx.kits?.rpg); clean(s);
  s = crate(holds(table([E('sparks', 50), E('gear:@any', 50)], [E('xp', 1)]))); assert(!s.w.ctx.kits?.rpg, 'a table with RPG things does not turn RPG on'); clean(s);
  s = crate(holds('loot'), { tables: { loot: table([E('table:more', 100)]), more: table([E('gem', 100)]) } }); assert.equal(only(s, 'gem').length, 1, 'a shared table, with another in it'); assert(!s.w.ctx.kits?.rpg); clean(s);
  s = crate(holds('gone')); clean(s);
  const from = new Set(); for (let k = 1; k < 25; k++) { s = crate(holds(table([E('coin', 100, [1, 4])])), undefined, k * 977); from.add(only(s, 'coin').length); } assert.deepEqual([...from].sort(), [1, 2, 3, 4], 'from 1 to 4 of them');
  assert(kitsFor({ parts: [{ type: 'wooden_crate', props: holds(table([{ piece: 'bt_storage', w: 1 }])) }] }, true).includes('battle'), 'a piece in a table brings its kit');
  assert(!kitsFor({ parts: [{ type: 'wooden_crate', props: holds('treasure_s') }], ext: { tables: { a: table([E('heart', 1)]) } } }, true).includes('rpg'));
  const goal = []; eachInside(holds(table([E('goal_star', 100)], [E('goal_star', 1)])), (i, d, sure) => goal.push(sure)); assert.deepEqual(goal, [true, false], 'only an always one is certain');
}
ok('no RPG: pieces, shared tables, amounts');

// ---- rare drops more often (the effect `rareDrops`: clothes, rules)
{
  const share = (t, rare, o = {}) => { const c = {}, rng = seeded(9), N = 40000; for (let i = 0; i < N; i++) R.rollSlots(t, { rng, rare, find: (x) => o.tables?.[x], one: (e, k, sure, fav) => { const g = R.giveOf(e) + (fav ? '*' : ''); c[g] = (c[g] || 0) + 100 / N; } }); return c; };
  const is = (got, want, what) => { for (const [k, v] of Object.entries(want)) assert(Math.abs((got[k] || 0) - v) < Math.max(0.35, v * 0.05), `${what}: ${k} ${got[k]} for ${v}`); };
  const t = table([E('heart', 60), E('gem', 6), E('key', 2), E('nothing', 32)]);
  is(share(t, 1), { 'piece:heart': 60, 'piece:gem': 6, 'piece:key': 2 }, 'as made'); is(share(t, 1.5), { 'piece:gem*': 9, 'piece:key*': 3, 'piece:heart': 60 * 88 / 92 }, 'half as often again'); is(share(t, 0.5), { 'piece:gem*': 3, 'piece:key*': 1 }, 'half as often');
  is(share(table([E('heart', 80), E('gem', 20)]), 3), { 'piece:heart': 80, 'piece:gem': 20 }, 'nothing rare: no change'); is(share(table([E('heart', 97), E('nothing', 3)]), 4), { 'piece:heart': 97 }, '"Nothing" is never a rare drop');
  is(share(table([E('heart', 60), ...['key', 'gem', 'coin', 'crown_x'].map((x) => ({ piece: x, w: 10, n: [1, 1] }))]), 4), { 'piece:heart': 10, 'piece:key*': 22.5 }, 'the others never vanish'); is(share(table(Array.from({ length: 10 }, (_, i) => ({ piece: 'p' + i, w: 1 }))), 4), { 'piece:p0': 10 }, 'all alike: no change');
  const inner = { in: table([E('heart', 90), E('gem', 10)]) }; is(share(table([E('coin', 95), E('table:in', 5)]), 2, { tables: inner }), { 'piece:gem*': 1, 'piece:heart*': 9 }, 'counted once through a rare table'); is(share(table([E('coin', 50), E('table:in', 50)]), 2, { tables: inner }), { 'piece:gem*': 10, 'piece:heart': 40 }, 'and inside a common one');
}
ok('rare drops come as much more often as it says');

// ---- in the game: a cap that finds rare drops
{
  const cap = (effects) => ({ settings: { wardrobe: { effects, clothes: { 'hat:cap': [{ id: 'rareDrops', value: 300 }] } } } }), t = table([E('heart', 90), E('gem', 10)]);
  const run = (effects, wears) => { const s = mkWorld([...flat(), P('wooden_crate', [0, 0, 2], { props: holds(t) })], undefined, undefined, cap(effects)); s.settle(5); if (wears) s.w.ctx.wardrobe.wear('hat', ['cap']); return s; };
  const gems = (s) => { const c = s.w.ctx; let g = 0; c.rng = seeded(21); for (let i = 0; i < 2000; i++) g += c.loot.roll(t).filter((d) => d.item?.piece === 'gem').length; return g / 20; };
  const on = run(true, true), off = run(false, true), bare = run(true, false); assert.deepEqual([on, off, bare].map((s) => s.w.ctx.effects.total('rareDrops')), [4, 1, 1], 'only when worn, and only where clothes have effects');
  assert(!on.w.ctx.kits?.rpg); assert(Math.abs(gems(on) - 40) < 4 && Math.abs(gems(bare) - 10) < 2.5); on.w.ctx.wardrobe.takeOff('hat:cap'); assert.equal(on.w.ctx.effects.total('rareDrops'), 1, 'off with the cap');
  // the crate itself, broken in play: the same draw gives the rare one only with the cap on
  const smash = (wears) => { const s = run(true, wears); s.w.ctx.rng = () => 0.8; only(s, 'wooden_crate')[0].onHit({ kind: 'slash', from: s.p, damage: 1 }, s.w.ctx); s.run(200); clean(s); return [only(s, 'heart').length, only(s, 'gem').length]; };
  assert.deepEqual([smash(false), smash(true)], [[1, 0], [0, 1]], 'a broken crate');
}
ok('clothes that find rare drops');

// ---- enemies, chests, and a weapon at least every N draws
{
  const watch = (s) => { const c = s.w.ctx, spawn = c.spawn; s.rolled = []; c.spawn = function (type, o) { if (type === 'rpg_drop') s.rolled.push(o.props.drop); return spawn.call(this, type, o); }; return s; };
  const foe = (props, x = {}) => { const s = mkWorld([...flat(), P('enemy_walker', [0, 0, 4], { props })], undefined, undefined, { ext: x, settings: { levels: { on: true } } }); s.settle(5); return watch(s); }, beat = (s) => { only(s, 'enemy_walker')[0].die('poof'); s.run(200); return s; };
  let s = beat(foe(holds(table([E('sparks', 100, [5, 5])], [E('key', 1), E('xp', 1, [7, 7])])))); assert.equal(only(s, 'key').length, 1, 'a piece lands'); assert.deepEqual(s.rolled.map((d) => d.kind).sort(), ['sparks', 'xp'], 'beside other rewards'); assert(s.w.ctx.growth.xp > 7, 'the experience of the fight comes as well'); clean(s);
  const def = registry.getDef('enemy_walker'); assert.equal(insideOf(def, { $loot: 'mine' }).table, 'mine'); assert.equal(insideOf(def, {}).table, null);
  s = beat(foe({ $loot: 'mine' }, { rpg: { enemyLevel: 3, loot: { mine: table([E('gem', 100)], [E('sparks', 1)]) } } })); assert.equal(only(s, 'gem').length, 1, 'the table of an older RPG level'); assert.equal(s.rolled.filter((d) => d.kind === 'sparks').length, 1); clean(s);
  const chest = (props) => { const s = mkWorld([...flat(), P('rpg_loot_chest', [0, 0, 3], { props })]); s.settle(5); watch(s); only(s, 'rpg_loot_chest')[0].interact(); s.run(200); return s; };
  assert.equal(insideOf(registry.getDef('rpg_loot_chest'), {}).table, 'treasure_s'); s = chest({}); assert(s.rolled.length > 0, 'as made'); s = chest(holds(table([E('gear:@any', 100)], [E('heart', 1)]))); assert.deepEqual([only(s, 'heart').length, s.rolled.length, s.rolled[0].kind], [1, 1, 'weapon'], 'a piece and a weapon'); clean(s);
  const t = { rolls: 1, pity: 3, entries: [E('heart_tonic', 99.99), E('gear:@any', 0.01)] }, w = foe({}), got = []; for (let i = 0; i < 9; i++) got.push(...w.w.ctx.loot.roll(structuredClone(t)).map((d) => d.kind)); assert.deepEqual(got.map((x) => x === 'weapon'), [false, false, true, false, false, true, false, false, true]);
  s.w.ctx.loot.take({ kind: 'piece', item: { piece: 'gem' } }); s.run(120); assert.equal(only(s, 'gem').length, 1, 'a quest that gives a piece'); clean(s);
}
ok('enemies, chests, a weapon at least every N draws');
// ---- conditions, as in a rule: for one thing, for the whole table
{
  const night = { if: [{ time: 'night' }] }, day = { if: [{ time: 'day' }] }, t = { ...table([E('heart', 50), { ...E('gem', 50), ...night }]), cases: [{ if: [{ time: 'night' }, { chance: 0 }], ...table([E('coin', 100)]) }, { ...night, ...table([E('key', 30), E('nothing', 70)], [E('gem', 1)]) }] };
  const count = (o) => { const n = {}, rng = seeded(8); for (let i = 0; i < 2000; i++) for (const d of R.rollPieces(t, {}, rng, 1, o)) n[d.item.piece] = (n[d.item.piece] || 0) + 1; return n; }, is = (time) => (list, any) => { const f = (c) => c.time === time; return any ? list.some(f) : list.every(f); };
  assert.deepEqual(count(is('day')), { heart: 2000 }, 'by day: its own contents, without what only comes at night'); const n = count(is('night')); assert.equal(n.gem, 2000); assert(Math.abs(n.key / 20 - 30) < 4 && !n.heart && !n.coin, JSON.stringify(n));
  const seen = []; eachInside(holds(t), (i, d, sure) => seen.push([i.piece, sure])); assert.deepEqual(seen.map((x) => x[0]), ['heart', 'gem', 'coin', 'gem', 'key'], 'all of it is known beforehand'); assert(seen.every((x) => !x[1]), 'and none of it is certain');
  assert.deepEqual(R.rollPieces({ ...table([{ ...E('key', 1), if: [{ time: 'x' }, { time: 'day' }], any: true }]) }, {}, seeded(1), 1, is('day')).length, 1, 'any of them');
  // in a level: its clock decides, and so do counters, with no rule in the level
  const play = (start, vars) => { const s = mkWorld([...flat(), P('wooden_crate', [0, 0, 2], { props: holds({ ...table([E('heart', 100)]), cases: [{ if: [{ var: 'Bells', op: '>=', value: 3 }], ...table([E('coin', 100)]) }, { ...night, ...table([E('gem', 100)]) }] }) })], undefined, undefined, { settings: { time: { v: 1, mode: 'still', start } }, ext: { vars: { Bells: vars } } }); s.settle(5); only(s, 'wooden_crate')[0].onHit({ kind: 'slash', from: s.p, damage: 1 }); s.run(120); clean(s); return ['heart', 'coin', 'gem'].filter((x) => only(s, x).length).join(); };
  assert.deepEqual([play(12, 0), play(23, 0), play(23, 3)], ['heart', 'gem', 'coin']);
}
ok('conditions decide what one line and the whole table give');

// ---- a chest that a signal opens
{
  const s = mkWorld([...flat(), P('rpg_loot_chest', [0, 0, 2], { props: { locked: true, $inside: { items: [{ piece: 'gem' }], when: 'signal', channel: 'C' } } })]); s.settle(5); const chest = only(s, 'rpg_loot_chest')[0];
  chest.interact(); s.run(30); assert.equal(chest.opened, false, 'not by hand'); assert.match(chest.bubble || '', /by hand/); assert.equal(only(s, 'gem').length, 0);
  s.w.ctx.signals.set('C', true, 'test'); s.run(150); assert.equal(chest.opened, true, 'the signal opens it, lock or not'); assert.equal(only(s, 'gem').length, 1); clean(s);
}
ok('a signal opens a chest');
console.log(n + ' groups passed');
