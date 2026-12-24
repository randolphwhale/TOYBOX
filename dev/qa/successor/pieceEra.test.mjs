// Legacy pieces beside their remakes (src/systems/pieceEra.js): legacy levels keep the legacy ones, successor levels get the new ones.
//   node dev/qa/successor/pieceEra.test.mjs
import assert from 'node:assert/strict';
import { registry, THREE, mkWorld, P, flat } from '../../A/movement.lib.mjs';
import { SPLITS, PIECES_VERSION } from '../../../src/systems/pieceEra.js';
await registry.ensureAll?.();
const { kit } = await import('../../../src/gfx/meshkit.js');
const part = (def, props = {}, s = 1) => ({ id: 'x', type: def.id, pos: [0, 0, 0], scale: [s, s, s], props });
const box = (o) => { o.updateMatrixWorld(true); return new THREE.Box3().setFromObject(o); };
let n = 0; const ok = (name) => { n++; console.log('ok ' + name); };

{
  const { LevelStore, setRegistryForValidation, minifyLevel, unminifyLevel, emptyLevel } = await import('../../../src/core/LevelStore.js'); setRegistryForValidation(registry);
  const L = (types, settings = {}) => ({ version: 1, name: 'T', settings: { sky: 'day', ...settings }, parts: types.map((t, i) => ({ id: 'p' + (i + 1), type: t[0], pos: [i * 3, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: { ...t[1] } })) });
  const open = (l) => LevelStore.validate(l).level, types = (l) => l.parts.map((p) => p.type).join(), round = { variant: 'round' }, made = { variant: 'round', height: 6, shape: 'bell', leaves: 'smooth' }, pine = { variant: 'pine' };
  const box8 = ['ground_slab', { sides: 'v2' }];
  const cases = [
    ['a legacy level', L([['grass_block'], ['tree', round], ['tree', pine], ['bush']]), 'grass_block,tree,tree,bush', 'legacy'],
    ['a legacy level of plain pieces', L([['ground_slab'], ['tree', round], ['bush'], ['coin']]), 'ground_slab,tree,bush,coin', 'legacy'],
    ['a successor level', L([['ground_slab'], ['tree', made], ['tree', round], ['tree', pine], ['bush']], { skybox: { v: 1, base: 'grass' }, furniture: 2 }), 'terrain_block,land_tree,land_tree,tree,land_bush', 'successor'],
    ['one with legacy pieces in it', L([['grass_block'], ['bush']], { skybox: { v: 1, base: 'grass' } }), 'grass_block,land_bush', 'successor'],
    ['one from before skyboxes', L([box8, ['bush'], ['tree', round]]), 'terrain_block,land_bush,land_tree', 'successor'],
    ['one saved with furniture', L([['ground_slab'], ['bush']], { furniture: 2 }), 'terrain_block,land_bush', 'successor'],
    ['a legacy level saved here once', L([['grass_block'], ['bush'], ['tree', round], ['tree', made]], { furniture: 2 }), 'grass_block,bush,tree,land_tree', 'legacy'],
  ];
  for (const [name, l, want, from] of cases) { const once = open(l); assert.equal(types(once), want, name); assert.equal(once.settings.pieces.from, from, name);
    assert.equal(types(open(unminifyLevel(minifyLevel(once)))), want, name + ', opened again');
    const more = structuredClone(once); more.parts.push({ ...more.parts[0], id: 'x1', type: 'tree', props: round }, { ...more.parts[0], id: 'x2', type: 'bush', props: {} }); assert.equal(types(open(more)), want + ',tree,bush', name + ': a legacy tree placed later stays one'); }
  assert.deepEqual(open(cases[2][1]).parts[1].props, { height: 6, shape: 'bell', leaves: 'smooth' }, 'height and looks are kept'); assert.equal(open(emptyLevel()).settings.pieces.from, 'successor');
  const ruled = L([['ground_slab']], { skybox: { v: 1 } }); ruled.ext = { rules: [{ then: [{ do: 'spawn', part: 'bush' }] }] }; assert.equal(open(ruled).ext.rules[0].then[0].part, 'land_bush', 'also when a rule brings it in');
  const old = registry.getDef('tree'), oldBush = registry.getDef('bush'); assert(registry.isLegacy('tree') && registry.isLegacy('bush') && !registry.isLegacy('land_tree') && !registry.isLegacy('land_bush'), 'the legacy ones are only in the legacy library');
  assert.equal(box(old.buildMesh(part(old, round), kit)).max.y.toFixed(2), '3.76', 'the legacy tree keeps its size'); assert(box(oldBush.buildMesh(part(oldBush), kit)).max.x < 0.95, 'the legacy bush keeps its size');
  for (const v of ['round', 'pine', 'palm']) { const cs = old.colliders(part(old, { variant: v })); assert(!cs.some((c) => c.climb)); assert.equal(cs.filter((c) => c.flags.solid !== false && !c.flags.sensor).length, 1, 'only its trunk is solid'); }
  ok('legacy levels keep the legacy tree and bush, successor levels the new ones');

  // every split: both exist, only the new one is offered with the legacy library off
  for (const s of SPLITS) { assert(registry.getDef(s.from) && registry.getDef(s.to), s.from); assert(registry.isLegacy(s.from) && !registry.isLegacy(s.to), `${s.from} is legacy, ${s.to} is not`); assert(s.v >= 1 && s.v <= PIECES_VERSION);
    assert.equal(types(open(L([['grass_block'], [s.from]]))), 'grass_block,' + s.from); assert.equal(types(open(L([['ground_slab'], [s.from]], { furniture: 2 }))), 'terrain_block,' + s.to);
    for (const k of s.look || []) assert.equal(types(open(L([['grass_block'], [s.from, { $look: { palette: { [k]: '#ff8800' } } }]]))), 'grass_block,' + s.to, `${s.to} with its own ${k} colour`); }
  ok(`${SPLITS.length} pieces have a legacy one and a remake`);
  // a level sorted when only the tree and bush were split: the later ones follow what it was
  for (const [from, want] of [['successor', 'grass_block,tree,spring_pad'], ['legacy', 'grass_block,tree,spring']]) assert.equal(types(open(L([['grass_block'], ['tree', round], ['spring']], { pieces: { v: 1, from } }))), want);
  // gear and words
  const g = L([['ground_slab'], ['vendor_stall', { stock: 'gear_base_wooden_sword:5, heart:2' }], ['signpost', { text: 'It is spring by the tree' }]], { skybox: { v: 1 }, startGear: ['base_wooden_sword'] });
  const o = open(g); assert.equal(o.parts[1].props.stock, 'gear_wooden_sword:5, heart:2'); assert.equal(o.parts[2].props.text, 'It is spring by the tree'); assert.deepEqual(o.settings.startGear, ['wooden_sword']); assert(registry.getWeapon('wooden_sword') && registry.getWeapon('base_wooden_sword'));
  ok('stalls and starting gear follow, words stay');

  // real legacy levels: every built-in showcase comes through with its pieces as they were
  const m = await import('../../../src/franchises/manifest.shows.gen.js');
  const shows = [...JSON.parse(m.SHOWCASES_JSON), ...Object.values(JSON.parse(m.SPECIALS_JSON)).flat()].filter((x) => x?.level?.parts?.length); let hit = 0;
  for (const sc of shows) { const was = sc.level, now = open(structuredClone(was)), count = (l) => SPLITS.map((s) => l.parts.filter((p) => p.type === s.from).length); assert.deepEqual(count(now), count(was), sc.name || was.name); assert(!now.parts.some((p) => SPLITS.some((s) => s.to === p.type)), was.name); if (count(was).some(Boolean)) hit++; }
  const { listBuiltinGames, loadBuiltinGame } = await import('../../../src/games/index.js');
  let levels = 0, kept = 0; const olds = new Set(SPLITS.map((s) => s.from)), news = new Set(SPLITS.map((s) => s.to));
  for (const g of listBuiltinGames()) for (const e of Object.values((await loadBuiltinGame(g.id)).levels)) { const l = unminifyLevel(e.min); levels++; assert.equal(l.settings.pieces?.from, 'legacy', `${g.id}, ${l.name}: a legacy level`); for (const p of l.parts) { assert(!news.has(p.type), `${g.id}, ${l.name}: ${p.type}`); if (olds.has(p.type)) kept++; } }
  assert(levels > 200 && kept > 100); ok(`${shows.length} built-in showcases and ${levels} levels of the built-in games stay legacy (${kept} of these pieces in the games)`);
  // ready-made scenes the successor's editor offers use the remakes
  const { TEMPLATES } = await import('../../../src/editor/templates.js'), { BUILTIN_STAMPS } = await import('../../../src/editor/stamps_builtin.js');
  for (const p of [...TEMPLATES.flatMap((t) => t.parts()), ...BUILTIN_STAMPS.flatMap((x) => x.parts)]) assert(!olds.has(p.type) || p.props.variant, p.type); ok('templates and blueprint stamps use the remakes');
  // the legacy ones still play
  { const w = mkWorld([...flat(), P('spring', [0, 0, 0])], [0, 0.05, -6], 0), p = w.p; w.settle(5); p.pos.set(0, 2.5, 0); p.vel.set(0, 0, 0); p._apiMoved = true; p.setState('fall'); p.grounded = p.body.grounded = false; p.body.groundCollider = null; let hi = 0, up = false; w.run(200, () => { if (p.vel.y > 5) up = true; if (up) hi = Math.max(hi, p.pos.y); }); assert(hi > 4, 'the legacy spring bounces: ' + hi); }
  for (const keys of [0, 1]) { const w = mkWorld([...flat(), P('locked_door', [0, 0, 0])], [0, 0.05, -4], 0), e = w.w.entities.find((q) => q.part?.type === 'locked_door'); w.settle(5); w.w.game.keys = keys; w.run(240, (f, p, i) => { i.move.z = 1; }); assert.equal(e.open, keys, 'the legacy door opens with a key only'); assert.equal(w.p.pos.z > 1, !!keys, 'and lets Lad through only then: ' + w.p.pos.z); }
  { const w = mkWorld([...flat(), P('gear_base_wooden_sword', [0, 0, 0]), P('base_crate', [3, 0, 3])], [0, 0.05, -3], 0); w.settle(5); w.run(150, (f, p, i) => { i.move.z = 1; }); assert.equal(w.w.ctx.equipment.active, 'base_wooden_sword', 'the legacy sword is picked up'); }
  ok('the legacy spring, door and sword still work');
}
console.log(`ok ${n} groups`);
