// The bag, items, loot and bonuses without RPG (play/bag.js, play/loot.js, systems/items/).
//   node dev/qa/successor/bag.test.mjs
import assert from 'node:assert/strict';
import { mkWorld, P, flat, registry } from '../../A/movement.lib.mjs';
await registry.ensureAll?.();
const I = await import('../../../src/systems/items/items.js'), T = await import('../../../src/systems/items/tables.js'), B = await import('../../../src/systems/items/bonus.js'), W = await import('../../../src/systems/items/wearables.js'), { EFFECT_KINDS, effectText } = await import('../../../src/play/effects.js'), { healthOf } = await import('../../../src/core/health.js'), { kitsFor } = await import('../../../src/kits/load.js'), { SIX } = await import('../../../src/core/stats.js');
let n = 0; const ok = (name) => { n++; console.log('ok ' + name); };
const world = (parts = [], settings = {}, ext) => { const s = mkWorld([...flat(), ...parts], undefined, undefined, { settings, ext }); s.settle(5); return s; }, one = (s, t) => s.w.entities.find((e) => e.part?.type === t), clean = (s) => { assert.deepEqual(s.errs, []); assert.deepEqual(Object.keys(s.w.ctx.kits || {}), []); };
const known = (list, what) => { for (const e of list) assert(EFFECT_KINDS[e.id] || SIX.some((s) => 'stat:' + s.id === e.id), `${what}: ${e.id}`); }, points = { health: { show: 'number', max: 100, hit: 10 } };

{ // every item says what it does, in every kind of level
  const full = { health: healthOf({}), stats: SIX.map((s) => s.id), levels: true, spells: true, map: true, friends: true }, none = { health: healthOf(points), stats: [], levels: false, spells: false, map: false, friends: false };
  for (const c of I.CONSUMABLES) for (const [w, U] of [['all parts', full], ['none', none]]) { const d = I.itemDoes(c, U, (l) => effectText(l, U.health)); known(d.list, c.id); assert(d.text && !/undefined|NaN|HP/.test(d.text), `${c.id}, ${w}: ${d.text}`); if (U === full && !['pep_whistle', 'growth_gummy', 'bond_biscuit'].includes(c.id)) assert(d.works, c.id + ' does nothing'); if (U === none) assert(!d.list.some((e) => e.id.startsWith('stat:') || e.id === 'xp')); }
  const say = (id, U) => I.itemDoes(I.itemInfo(id), U, (l) => effectText(l, U.health)).text; assert.equal(say('heart_tonic', full), 'Heals 1 heart'); assert.equal(say('heart_tonic', none), 'Heals 25 health'); assert.equal(say('root_stew', none), 'Heals 30 health', 'a meal that raises a missing stat only heals'); assert.equal(say('honey_toast', none), 'Heals 10 health'); assert.match(say('fury_brew', none), /30% harder for 45 seconds/);
  for (const w of W.WEARABLES) { known(w.gives, w.id); assert(w.gives.length, w.id); } for (const r of B.RANDOM) assert(EFFECT_KINDS[r[0]] && r[1] <= r[2], r[0]);
}
ok('every item, in every kind of level');

{ // the bag itself
  const s = world([], points), b = s.w.ctx.bag, g = s.w.game; assert.equal(b.any, false); assert.equal(s.w.ctx.journal.any, false, 'no journal for an empty bag'); assert.equal(b.add('heart_tonic', 2), 2); assert.equal(b.add('no_such'), 0); assert.equal(b.add('heart_tonic', 99), 18, 'a pile has an end'); assert.deepEqual(s.w.ctx.journal.pages().map((p) => p.id), ['bag']);
  assert.equal(b.use('heart_tonic'), 'Nothing to heal'); g.hearts = 2; assert.equal(b.use('heart_tonic'), ''); assert.equal(g.health, 45); assert.equal(b.count('heart_tonic'), 19); assert.equal(b.use('grand_tonic'), 'You have none left'); assert.equal(b.use('old_key'), 'This is to keep');
  b.add('fury_brew'); b.add('owl_brew'); b.add('fury_brew'); b.use('fury_brew'); b.use('owl_brew'); const E = s.w.ctx.effects; assert.equal(E.total('damage'), 1.3); assert.equal(E.total('crit'), 15); b.use('fury_brew'); assert.equal(E.total('damage'), 1.3, 'the same brew again lasts longer, not stronger'); assert.equal(b.buffs().length, 2); s.run(60 * 46); assert.equal(E.total('damage'), 1);
  b.add('corn_chowder'); b.add('miners_pasty'); g.hearts = 1; b.use('corn_chowder'); const h = g.health; s.run(60 * 30); assert(g.health >= h + 4 && g.health <= h + 6, 'it heals by itself: ' + (g.health - h)); b.use('miners_pasty'); assert.equal(E.total('regen'), 0, 'one meal at a time'); assert.equal(E.total('rareDrops'), 1.2); clean(s);
}
{ // throwing, warping, a stat
  const s = world([P('enemy_walker', [0, 0, 3.5])], { stats: { on: true } }), b = s.w.ctx.bag; for (const c of I.CONSUMABLES) b.add(c.id, 1, { quiet: true }); s.run(60); b.use('fuse_bomb'); s.run(3); assert(!s.w.entities.some((e) => e.part?.type === 'enemy_walker' && !e.dead && e.alive !== false && !e.dying), 'the bomb hit'); b.use('chilli_bowl'); assert.equal(s.w.ctx.growth.value('might'), 4); b.use('mystery_hotpot'); assert.equal(s.w.ctx.growth.stats.reduce((a, x) => a + s.w.ctx.growth.value(x.id), 0), 6);
  s.p.teleport({ x: 5, y: 0.05, z: 0 }); s.w.game.hearts = 1; for (const c of I.CONSUMABLES) { const why = b.use(c.id); assert(typeof why === 'string'); s.run(1); } s.run(5); clean(s);
}
ok('the bag');

{ // loot without RPG: every kind of it
  const s = world(), L = s.w.ctx.loot, b = s.w.ctx.bag, g = s.w.game; for (const name of T.BUILTIN_LOOT_NAMES) for (let i = 0; i < 6; i++) for (const d of L.roll(name)) { assert(['item', 'sparks', 'weapon', 'clothes', 'charm', 'xp'].includes(d.kind), d.kind); }
  for (let i = 0; i < 12; i++) L.drop(s.p.pos, L.roll('treasure_l')); s.run(400); assert.equal(s.w.entities.filter((e) => e.isRpgDrop && e.alive !== false).length, 0, 'they all came to him'); assert(g.coins >= 400); assert(Object.keys(b.things).length >= 1); assert(b.gear.length >= 1); clean(s);
  const t = { rolls: 1, guaranteed: [{ give: 'clothes:hat:cap', w: 1, bonus: { name: 'Storm Cap', gives: [{ id: 'speed', value: 20 }] } }], entries: [] }; const c = world(), cb = c.w.ctx.bag; c.w.ctx.loot.drop(c.p.pos, c.w.ctx.loot.roll(t)); c.run(200); assert(c.w.ctx.wardrobe.wearing('hat:cap')); assert.equal(cb.gear[0].name, 'Storm Cap'); assert.equal(c.w.ctx.effects.total('speed'), 1.2); c.w.ctx.wardrobe.takeOff('hat:cap'); c.run(2); assert.equal(c.w.ctx.effects.total('speed'), 1, 'only while he wears it'); c.w.ctx.wardrobe.putOn('hat:cap'); c.run(2);
  cb.found('clothes:hat:cap', { name: 'Old Cap', gives: [{ id: 'jump', value: 10 }] }); assert.equal(cb.gear.length, 2); assert.equal(c.w.ctx.effects.total('jump'), 1, 'one of a kind counts'); cb.wear(cb.gear[1].uid); assert.equal(c.w.ctx.effects.total('jump'), 1.1); assert.equal(c.w.ctx.effects.total('speed'), 1);
  for (const id of ['a', 'b', 'c']) cb.found('charm:' + id, { name: id, gives: [{ id: 'crit', value: 10 }] }); assert.equal(c.w.ctx.effects.total('crit'), 20, 'two charms count'); clean(c);
}
{ // random bonuses, and a placed weapon with one
  let k = 0; const r = B.rollBonus({ random: 3 }, 'Sword', () => (k = (k * 7 + 0.31) % 1), {}); assert.equal(r.gives.length, 3); assert.equal(new Set(r.gives.map((g) => g.id)).size, 3); assert.match(r.name, /^\w+ Sword$/); assert.equal(B.cleanBonus({}), null); assert.equal(B.cleanBonus({ random: 9 }).random, 3);
  const id = registry.getDef('gear_base_sword') ? 'gear_base_sword' : 'gear_base_wooden_sword', s = world([P(id, [2, 0, 0], { props: { $bonus: { gives: [{ id: 'melee', value: 50 }], random: 1 } } })]); s.p.teleport({ x: 2, y: 0.05, z: 0 }); s.run(30); const g = s.w.ctx.bag.gear[0]; assert(g, 'picked up'); assert.equal(g.gives.length, 2); assert(s.w.ctx.effects.total('melee') >= 1.5); s.w.ctx.equipment.remove(g.key.slice(7)); s.run(2); assert.equal(s.w.ctx.effects.total('melee'), 1); assert.equal(s.w.ctx.bag.gear.length, 0); clean(s);
}
ok('loot and bonuses');

{ // pieces that needed RPG and do not any more; rules
  const s = world([P('rpg_loot_chest', [3, 0, 0], { props: { table: 'potions' } }), P('rpg_level_gate', [0, 0, -8], { props: { need: 'item', item: 'moonpetal' } }), P('rpg_rest_spot', [-6, 0, 0])], {}, { rules: [{ id: 'r', when: { on: 'channelOn', channel: 'A' }, then: [{ do: 'give', value: 'Moonpetal', n: 2 }, { do: 'give', value: 'silver bell', n: 1 }] }, { id: 'q', when: { on: 'channelOn', channel: 'B' }, if: [{ item: 'moonpetal', n: 2 }], then: [{ do: 'take', value: 'moonpetal', n: 2 }, { do: 'setVar', var: 'v', value: 1 }] }] });
  clean(s); const c = one(s, 'rpg_loot_chest'); assert(c.canInteract()); c.interact(); s.run(200); assert(Object.keys(s.w.ctx.bag.things).length >= 1, 'the chest gave'); assert(!c.canInteract()); const gate = one(s, 'rpg_level_gate'); assert(!gate.open); s.w.signals.set('A', true); s.run(4); assert(gate.open); assert.equal(s.w.ctx.bag.count('moonpetal'), 2); assert.deepEqual(s.w.ctx.bag.named(), [{ label: 'silver bell', n: 1 }]); s.w.signals.set('B', true); s.run(4); assert.equal(s.w.ctx.rules.vars.get('v'), 1); assert.equal(s.w.ctx.bag.count('moonpetal'), 0);
  s.w.game.hearts = 1; one(s, 'rpg_rest_spot').interact(); assert.equal(s.w.game.hearts, 3); clean(s);
  for (const parts of [[P('rpg_loot_chest', [0, 0, 0])], [P('enemy_walker', [0, 0, 0], { props: { $loot: 'boss' } })], [P('vendor_stall', [0, 0, 0], { props: { stock: 'rpg:heart_tonic:8' } })]]) assert.deepEqual(kitsFor({ parts, settings: {} }, true), []);
}
{ // a shop, and an enemy with a table
  const { describeGive, grant } = await import('../../../src/systems/shop.js'); const s = world([P('enemy_walker', [0, 0, 6], { props: { $inside: { when: 'defeated', table: { rolls: 1, guaranteed: [{ give: 'heart_tonic', w: 1, n: [2, 2] }], entries: [] } } } })]); const it = { give: 'rpg:fish_pie', ...describeGive(s.w.ctx, 'rpg:fish_pie') }; assert.equal(it.label, 'Fish Pie'); assert.equal(it.blurb, 'Heals 2 hearts'); assert.equal(grant(s.w.ctx, {}, it), ''); assert.equal(s.w.ctx.bag.count('fish_pie'), 1);
  one(s, 'enemy_walker').die('squash'); s.run(300); assert.equal(s.w.ctx.bag.count('heart_tonic'), 2); clean(s);
}
ok('chests, gates, camps, shops, rules');

{ // crafting uses the same bag; dying at a checkpoint; the RPG kit
  const s = world([P('satchel_wood', [2, 0, 0]), P('checkpoint', [6, 0, 0], {})], { onDeath: 'checkpoint' }), b = s.w.ctx.bag; s.p.teleport({ x: 2, y: 0.05, z: 0 }); s.run(60); assert(b.count('wood') >= 1, 'wood is in the bag'); assert.equal(s.w.ctx.satchel.count('wood'), b.count('wood')); s.p.teleport({ x: 6, y: 0.05, z: 0 }); s.run(15); b.add('fish_pie'); b.found('charm:x', { name: 'x', gives: [{ id: 'crit', value: 10 }] }); s.p.kill('test'); s.run(150); assert.equal(s.w.ctx.bag.count('fish_pie'), 0); assert(s.w.ctx.bag.count('wood') >= 1); assert.equal(s.w.ctx.effects.total('crit'), 0); assert.deepEqual(s.errs, []);
  const k = world([P('enemy_walker', [0, 0, 6], { props: { $inside: { when: 'defeated', table: 'potions' } } })], {}, { rpg: { on: true } }); assert.equal(k.w.ctx.bag, null); one(k, 'enemy_walker').die('squash'); k.run(300); assert.deepEqual(k.errs, []);
}
ok('crafting, dying, the RPG kit');
console.log(n + ' groups passed');
