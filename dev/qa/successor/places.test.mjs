// The remade Map Marker, Level Gate and Campsite, and the Level Zone: what they do in play, and what becomes of the legacy ones.
//   node dev/qa/successor/places.test.mjs
import assert from 'node:assert/strict';
import { mkWorld, P, flat, registry } from '../../A/movement.lib.mjs';
await registry.ensureAll?.();
const { sortPieces } = await import('../../../src/systems/pieceEra.js'), { neededIn } = await import('../../../src/game/systems.js');
let n = 0; const ok = (name) => { n++; console.log('ok ' + name); };
const world = (parts = [], settings = {}, ext) => { const s = mkWorld([...flat(), ...parts], undefined, undefined, { settings, ext }); s.settle(5); return s; }, one = (s, t, k = 0) => s.w.entities.filter((e) => e.part?.type === t)[k], clean = (s) => assert.deepEqual(s.errs, []);

{ const gate = (props) => P('level_gate', [0, 0, -8], { props }), solid = (g) => g.colliders[3].enabled !== false, at = (g, k) => g.object3D.getObjectByName(k);
  const s = world([gate({ need: 'level', value: 2 })]), g = one(s, 'level_gate'); assert(s.w.ctx.growth, 'it gives him levels'); assert(solid(g)); assert(at(g, 'dark').visible); assert.equal(at(g, 'tier0').position.y, 0);
  s.w.ctx.growth.giveXp(500); s.run(5); assert(!solid(g), 'he can go through'); assert(at(g, 'lit').visible && !at(g, 'dark').visible); s.run(100); for (const t of ['tier0', 'tier1', 'tier2']) assert(at(g, t).position.y >= 3.2 && at(g, t).position.y + 1.2 < 4.6, t + ' is inside the beam'); clean(s);
  const b = world([gate({ need: 'item', item: 'old_key' }), P('level_gate', [9, 0, -8], { props: { need: 'stat', stat: 'grit', value: 3 } })]), [i, st] = [0, 1].map((k) => one(b, 'level_gate', k)); assert(solid(i)); b.w.ctx.bag.add('old_key', 1); b.run(5); assert(!solid(i)); assert(solid(st)); clean(b);
  assert(neededIn({ parts: [gate({ need: 'level' })], settings: {} }).has('levels')); assert(!neededIn({ parts: [gate({ need: 'quest' })], settings: {} }).has('levels'));
} ok('the gate: shut, open, tucked away in its beam');

{ const at = (props) => P('campsite', [0, 0, -5], { props }), s = world([at({})]), c = one(s, 'campsite'); s.w.game.hearts = 1; const said = []; s.w.ctx.rules && (s.w.ctx.rules.fire = ((f) => (e, d) => { said.push(e); return f?.(e, d); })(s.w.ctx.rules.fire.bind(s.w.ctx.rules)));
  s.p.teleport({ x: 0, y: 0.05, z: -3 }); s.run(5); assert(c.canInteract()); c.interact(); s.run(20); assert(s.p.mounted?.isSeat, 'he lies down'); assert(Math.abs(s.p.mounted.pos.x + 0.72) < 0.3, 'on the bedroll'); s.run(130); assert.equal(s.w.game.hearts, 3); assert(said.includes('slept')); s.run(60); clean(s);
  assert(s.w.game.checkpoint, 'he starts here from now on');
  const t = world([at({ heals: false, checkpoint: false })]), d = one(t, 'campsite'), was = JSON.stringify(t.w.game.checkpoint ?? null); t.w.game.hearts = 1; t.p.teleport({ x: 0, y: 0.05, z: -3 }); t.run(5); d.interact(); t.run(200); assert.equal(t.w.game.hearts, 1); assert.equal(JSON.stringify(t.w.game.checkpoint ?? null), was); clean(t);
} ok('the campsite: he lies down, wakes up well and starts here; each can be turned off');

{ const Q = { q: { name: 'Q', start: 'level', steps: [{ type: 'reach', tag: 'Old Well' }] } }, s = world([P('map_marker', [8, 0, 0], { props: { name: 'Old Well' } })], { quests: Q }), m = one(s, 'map_marker'); assert.equal(m.label, 'Old Well'); assert(s.w.ctx.map.on, 'its pin brings the map'); assert.equal(s.w.ctx.quests.state('q') === 'done', false); s.p.teleport({ x: 8, y: 0.05, z: 1 }); s.run(30); assert.equal(s.w.ctx.quests.state('q'), 'done'); clean(s);
  const a = world([P('map_marker', [8, 0, 0], { props: { flag: false, pin: false } })]), h = one(a, 'map_marker'); assert(!h.object3D.visible); assert.equal(h.colliders.length, 0); assert(!a.w.ctx.map?.on); clean(a);
  const two = world([P('map_marker', [8, 0, 0]), P('map_marker', [-8, 0, 0])]), g = [0, 1].map((k) => one(two, 'map_marker', k).object3D.getObjectByName('pennant').children[0].geometry); assert.notEqual(g[0], g[1], 'each waves by itself'); clean(two);
} ok('the marker: goals, the map, and nothing standing there');

{ const parts = () => [P('rpg_map_marker', [0, 0, 0], { props: { name: 'well', color: '#4d9dff', visible: false } }), P('rpg_level_gate', [0, 0, 0], { props: { need: 'stat', value: 7 } }), P('rpg_rest_spot', [0, 0, 0], { props: { name: 'Inn' } }), P('rpg_level_zone', [0, 0, 0])];
  const l = sortPieces({ settings: { pieces: { v: 13, from: 'successor' } }, parts: parts() }); assert.deepEqual(l.parts.map((p) => p.type), ['map_marker', 'level_gate', 'campsite', 'rpg_level_zone']);
  assert.deepEqual(l.parts[0].props, { name: 'well', flag: false, $look: { palette: { pin: '#4d9dff' } } }); assert.equal(l.parts[1].props.value, 7); assert.equal(l.parts[2].props.name, 'Inn');
  assert.deepEqual(sortPieces({ settings: { pieces: { v: 13, from: 'legacy' } }, parts: parts() }).parts.map((p) => p.type), parts().map((p) => p.type), 'a legacy level keeps its own');
  for (const id of ['map_marker', 'level_gate', 'campsite', 'rpg_level_zone']) assert(!registry.isLegacy(id), id); for (const id of ['rpg_map_marker', 'rpg_level_gate', 'rpg_rest_spot']) assert(registry.isLegacy(id), id);
} ok('older levels');
console.log(`places.test: PASS (${n} groups)`); process.exit(0);
