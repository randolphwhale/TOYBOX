// The companions who come along (play/helpers.js), and older RPG levels, which open with every part in use (core/oldRpg.js).
//   node dev/qa/successor/helpers.test.mjs
import assert from 'node:assert/strict';
import { mkWorld, P, flat, registry } from '../../A/movement.lib.mjs';
await registry.ensureAll?.();
const { HELPERS, ROLES } = await import('../../../src/parts/helperKinds.js'), { rpgShowcase } = await import('../../../src/parts/kit_rpg.js'), { KIT_NAMES } = await import('../../../src/kits/load.js');
const { asksForLevels } = await import('../../../src/core/levels.js'), { asksForStats, asksForSkills } = await import('../../../src/core/stats.js'), { asksForMap } = await import('../../../src/core/map.js');
let n = 0; const ok = (name) => { n++; console.log('ok ' + name); };
const world = (parts = [], settings = {}, ext) => { const s = mkWorld([...flat(), ...parts], undefined, undefined, { settings, ext }); s.settle(5); s.x = s.w.ctx; s.H = s.x.helpers; return s; }, one = (s, t, k = 0) => s.w.entities.filter((e) => e.part?.type === t)[k];
const who = (archetype, at, props = {}) => P('rpg_companion_recruit', at, { props: { archetype, wander: 0, ...props } });

assert(!KIT_NAMES.includes('rpg')); assert.equal(Object.keys(HELPERS).length, 12); assert.equal(new Set(Object.values(HELPERS).map((a) => a.role)).size, Object.keys(ROLES).length);
{ // they come along, walk with him and leave again
  const s = world([who('retired_knight', [3, 0, 0]), who('cloud_cadet', [-3, 0, 0]), who('herbalist', [0, 0, 4], { cost: 5 }), who('banjo_ghost', [0, 0, -5], { minLevel: 3 })]), [k, c, m, b] = [0, 1, 2, 3].map((i) => one(s, 'rpg_companion_recruit', i));
  assert(s.x.growth?.hasLevels, 'a companion who asks for a level brings levels'); assert.equal(s.H.join(b), 'level'); assert.equal(s.H.join(m), 'coins'); assert.equal(s.H.list.length, 0); s.x.game.addCoins(6); assert.equal(s.H.join(m), ''); assert.equal(s.x.game.coins, 1); assert(m.joined && m.isHelper);
  assert.equal(s.H.join(k), ''); assert.equal(s.H.join(c), 'full'); s.p.teleport({ x: 12, y: 0.05, z: 12 }); s.run(240); assert(k.pos.distanceTo(s.p.pos) < 5, 'he follows: ' + k.pos.distanceTo(s.p.pos).toFixed(1));
  s.H.leave(m); assert(!m.joined && s.H.list.length === 1 && s.x.save?.data !== null); assert.equal(s.H.join(c), ''); assert.equal(s.x.effects.total('rareDrops'), 1.3); s.H.leave(c); assert.equal(s.x.effects.total('rareDrops'), 1);
  s.H.leave(k); assert.equal(s.H.join(k), ''); assert.equal(s.x.effects.total('damage'), 1); }
ok('joining, following, leaving');
{ // they fight and heal, and grow closer
  const s = world([who('retired_knight', [2, 0, 0]), P('enemy_walker', [4, 0, 3], { props: { $health: 300 } })]), k = one(s, 'rpg_companion_recruit'), e = one(s, 'enemy_walker'); s.H.join(k); s.p.invuln = 1e9; const hp = e.hp; s.run(420); assert(e.dead || e.alive === false || e.hp < hp, 'he fights');
  const f = world([who('herbalist', [2, 0, 0])]), h = one(f, 'rpg_companion_recruit'); f.H.join(h); f.x.game.hearts = 1; f.run(60 * 20); assert(f.x.game.hearts > 1, 'she heals');
  f.H.item({ companion: 'bond' }); assert.equal(f.H.bondRank(f.H.list[0].bond), 2); f.x.events.emit('enemyDied', { entity: { pos: f.p.pos.clone() } }); assert.equal(f.H.list[0].bond, 4); }
ok('fighting, healing, bond');
{ // someone who came along in another level is there; a rewind follows the save
  const t = world(); const d = t.x.save?.data || t.x._helperMem; d.helpers = [{ key: 'far', arch: 'cloud_cadet', name: 'Cirrus', look: '', bond: 3 }]; t.run(3); assert.equal(t.H.list.length, 1); assert.equal(t.H.list[0].entity.displayName, 'Cirrus'); assert(t.H.list[0].entity.joined);
  const r = world([P('checkpoint', [3, 0, 0]), who('retired_knight', [6, 0, 0])], { onDeath: 'checkpoint' }), k = one(r, 'rpg_companion_recruit'); r.p.teleport({ x: 3, y: 0.05, z: 0 }); r.run(30); r.H.join(k); assert.equal(r.H.list.length, 1); r.p.kill('test'); r.run(200); const alive = one(r, 'rpg_companion_recruit'); assert.equal(r.H.list.length, 0); assert(!alive.joined); }
ok('travelling, dying');
{ // the words of older conversations still work
  const { npcHub } = await import('../../../src/systems/npc.js'), s = world([who('retired_knight', [2, 0, 0])], { levels: { on: true } }), k = one(s, 'rpg_companion_recruit');
  npcHub(s.x).openTree(k, { nodes: [{ id: 'a', say: 'Hi', do: [{ do: 'rpgJoin' }, { do: 'rpgXp', value: 5 }, { do: 'rpgItem', value: 'heart_tonic', n: 2 }], goto: '$end' }] }, {}); s.run(10); for (let i = 0; i < 200 && !k.joined; i++) { npcHub(s.x).dlg?.next?.(); s.run(2); }
  assert(k.joined && s.x.growth.xp === 5 && s.x.bag.count('heart_tonic') === 2); }
ok('older conversations');
{ // an older RPG level opens with every part in use; quests and loot alone ask for nothing; a maker's no wins
  for (const f of [asksForLevels, asksForStats, asksForSkills, asksForMap]) { assert(f({ parts: [], ext: { rpg: { cap: 20 } } })); assert(f({ parts: [], settings: { systems: { rpg: { on: true } } } })); assert(!f({ parts: [], ext: { rpg: { quests: [], loot: {} } } })); assert(!f({ parts: [], settings: {} })); assert(!f({ parts: [], ext: { rpg: { cap: 20 } }, settings: { systems: { rpg: { on: false } } } })); }
  const l = structuredClone(rpgShowcase()), s = mkWorld(l.parts, undefined, undefined, { settings: l.settings, ext: l.ext }), x = s.w.ctx; s.run(60); assert(!x.kits.rpg); assert(x.growth.hasLevels && x.growth.stats && x.growth.skills && x.map.on && x.journal.any); assert.equal(x.quests.log().length, 5);
  const o = world([], { stats: { on: false } }, { rpg: { cap: 20 } }); assert(!o.x.growth.stats && o.x.growth.hasLevels); }
ok('older RPG levels');
console.log(`PASS helpers (${n} groups)`); process.exit(0);
