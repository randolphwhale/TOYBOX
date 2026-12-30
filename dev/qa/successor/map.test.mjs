// The one map (core/map.js, play/map.js): what turns it on, what he has seen, pins, Wayposts, and what is kept.
//   node dev/qa/successor/map.test.mjs
import assert from 'node:assert/strict';
import { mkWorld, P, flat, registry } from '../../A/movement.lib.mjs';
await registry.ensureAll?.();
const C = await import('../../../src/core/map.js'), { giveGame, settle } = await import('../../../src/game/forPlay.js');
let n = 0; const ok = (name) => { n++; console.log('ok ' + name); };
const world = (parts = [], settings = {}, ext) => { const s = mkWorld([...flat(), ...parts], undefined, undefined, { settings, ext }); s.settle(5); s.x = s.w.ctx; s.M = s.x.map; return s; }, one = (s, t, k = 0) => s.w.entities.filter((e) => e.part?.type === t)[k], clean = (s) => { assert.deepEqual(s.errs, []); assert.deepEqual(Object.keys(s.x.kits || {}).filter((k) => k !== 'quest'), []); };
const post = (name, at) => P('rpg_signpost', at, { props: { name } });

{ assert.equal(C.cleanMap(null), null); assert.deepEqual(C.cleanMap({ fog: false, travel: 'x', junk: 1 }), { fog: false }); assert.deepEqual(C.mapOf({ map: { fog: true } }, { ext: { rpg: { fog: false, map: false } } }), { on: false, fog: true, marks: true, travel: '' });
  const l = settle(giveGame({ version: 1, name: 'x', settings: { map: { fog: true, on: true } }, parts: [], ext: {} }, { options: { map: { on: true, fog: false } } })); assert.equal(C.mapOf(l.settings, l).fog, true);
  assert(!world().M.on); assert(!world([], { map: { on: false } }).M.on); assert(world([], { map: { on: true } }).M.on); assert(world([post('A', [3, 0, 0])]).M.on); assert(!world([post('A', [3, 0, 0])], { map: { on: false } }).M.on); assert(!world([P('rpg_map_marker', [3, 0, 0], { props: { pin: false } })]).M.on); assert(world([], { systems: { map: { on: true } } }).M.on); }
ok('what turns the map on');
{ const s = world([P('rpg_map_marker', [0, 0, -30], { props: { name: 'well', label: 'Old Well' } }), P('block', [0, -1, -30], { scale: [8, 1, 8] }), P('rpg_loot_chest', [0, 0, -34])], { map: { on: true } }), M = s.M; s.run(20);
  assert(M.seen(s.p.pos)); assert(!M.seen({ x: 0, z: -30 })); assert(M.part() > 0 && M.part() < 1); assert.deepEqual(M.pins(), []); M.reveal('chests'); assert.deepEqual(M.pins().map((p) => p.kind), ['chest']); s.p.teleport({ x: 0, y: 0.05, z: -26 }); s.run(30); assert(M.pins().some((p) => p.label === 'Old Well')); assert.equal(s.x.journal.has('map'), true); clean(s);
  const f = world([P('rpg_map_marker', [0, 0, -30], { props: { name: 'well' } })], { map: { fog: false, marks: false } }); assert.equal(f.M.part(), 1); assert(f.M.seen({ x: 0, z: -30 })); assert.deepEqual(f.M.pins(), []);
  const r = world([P('block', [0, -1, -40], { scale: [8, 1, 8] })], { map: { on: true } }, { rules: [{ id: 'r', when: { on: 'channelOn', channel: 'A' }, then: [{ do: 'revealMap', value: 'all' }] }] }); r.run(20); assert(r.M.part() < 1); r.w.signals.set('A', true); r.run(5); assert.equal(r.M.part(), 1); const b = world([P('block', [0, -1, -60], { scale: [8, 1, 8] })], { map: { on: true } }); b.run(20); const had = b.M.part(); b.x.bag.add('map_scrap'); assert(!b.x.bag.use('map_scrap')); assert(b.M.part() > had); clean(b); }
ok('seeing, pins, the rule and the scrap');
{ const s = world([post('Village', [6, 0, 0]), post('Mill', [-6, 0, 0])]), M = s.M; assert.deepEqual(M.posts(), []); s.p.teleport({ x: 6, y: 0.05, z: 1 }); s.run(20); assert.deepEqual(M.posts().map((w) => [w.label, w.near]), [['Village', true]]); s.p.teleport({ x: -6, y: 0.05, z: 1 }); s.run(20); assert.equal(M.posts().length, 2); assert(M.travel(M.posts()[0])); s.run(5); assert(Math.abs(s.p.pos.x - 6) < 0.5, String(s.p.pos.x)); clean(s);
  const q = world([post('Village', [6, 0, 0]), post('Mill', [-6, 0, 0])], { map: { travel: 'post' } }); for (const x of [6, -6, 0]) { q.p.teleport({ x, y: 0.05, z: 1 }); q.run(20); } assert.equal(q.M.mayTravel(), 'Stand at a Waypost first'); assert(!q.M.travel(q.M.posts()[0])); q.p.teleport({ x: 6, y: 0.05, z: 1 }); q.run(5); assert.equal(q.M.mayTravel(), null);
  const o = world([post('Village', [6, 0, 0])], { map: { travel: 'off' } }); o.p.teleport({ x: 6, y: 0.05, z: 1 }); o.run(20); assert.deepEqual(o.M.posts(), []); assert.deepEqual(o.M.pins(), []); }
ok('Wayposts');
{ // dying never takes the map away; quests show where to go
  const s = world([P('checkpoint', [3, 0, 0]), post('Mill', [-6, 0, 0]), P('rpg_map_marker', [0, 0, -9], { props: { name: 'well' } }), P('rpg_quest_giver', [0, 0, 7], { props: { name: 'Mo', wander: 0 } })], { onDeath: 'checkpoint', quests: { q: { name: 'Walk', start: 'level', steps: [{ type: 'reach', tag: 'well' }, { type: 'talk', tag: 'Mo' }] } } });
  s.p.teleport({ x: 3, y: 0.05, z: 0 }); s.run(20); assert.deepEqual(s.x.quests.targets().map((t) => [t.label, t.pos.z]), [['Walk', -9]]); s.p.teleport({ x: -6, y: 0.05, z: 1 }); s.run(20); assert.equal(s.M.posts().length, 1); const seen = s.M.part(); s.p.kill('test'); s.run(160); assert.equal(s.x.map.posts().length, 1); assert(s.x.map.part() >= seen); s.run(130); assert(s.x.save.data.map[s.M.key].f && s.x.save.data.map[s.M.key].p.length === 1); s.p.teleport({ x: 0, y: 0.05, z: -9 }); s.run(20); assert.equal(s.x.quests.targets()[0].pos.z, 7); assert(s.x.map.pins().some((p) => p.kind === 'quest')); clean(s); }
ok('dying, and where quests lead');
{ // Map Rooms are drawn on the same map
  const s = world([P('mv_room', [0, 0, 0], { props: { name: 'Hall', area: 'Keep' } }), P('mv_room', [0, 0, -40], { props: { name: 'Cellar', area: 'Deep' } })]); s.run(20); assert(s.M.on && s.M.rooms); assert(s.M.seen(s.p.pos)); assert(!s.M.seen({ x: 0, y: 1, z: -40 })); const t = s.M.rooms.tally(); assert.deepEqual(t.areas.map((a) => a.known), [true, false]); s.M.reveal('all'); assert(s.M.rooms.tally().areas.every((a) => a.known)); clean(s); }
ok('Map Rooms');
console.log(n + ' groups passed');
