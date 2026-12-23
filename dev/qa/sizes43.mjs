// Fixed creature sizes: rules in src/parts/sizes.js, then every creature that has them, live, at every size.
// node dev/qa/sizes43.mjs [--secs 2] [--shard=1/4] [id filter]
import assert from 'node:assert/strict';
import { registry } from '../../src/registry.js';
import { SIZES, hasFixedSizes, sizeOf, sizePatch, sizeSpec, nearestSize, sizedName, installSizes } from '../../src/parts/sizes.js';
import { scaleLimitsOf } from '../../src/terrain/index.js';
import { LevelStore, minifyLevel, unminifyLevel } from '../../src/core/LevelStore.js';
import { sanitize } from '../../src/core/share/sanitize.js';
import { makeWorld, silence, opt, FILTER, log } from './lib.mjs';

const def = (id) => registry.getDef(id), W = def('enemy_walker');
const at = (size, scale) => ({ type: 'enemy_walker', scale, props: size ? { $size: size } : {} });
// which pieces
for (const id of ['enemy_walker', 'enemy_turret', 'cw_flipshell', 'npc_meadow_baker', 'travel_bounder', 'bt_world_pet']) assert(hasFixedSizes(def(id)), id);
for (const id of ['ground_slab', 'tree', 'coin', 'pu_boots', 'stable_apple', 'base_crate', 'signpost', 'territory', 'boss_core', 'kart_racer']) assert(!hasFixedSizes(def(id)), id);
// names
assert.deepEqual(['s', 'm', 'l', 'xl'].map((s) => { const p = sizePatch(W, s); return sizedName(W, { scale: p.scale, props: p.props }); }), ['Tiny Wobbler', 'Wobbler', 'Big Wobbler', 'Huge Wobbler']);
assert.equal(sizedName({ ...W, label: 'The Carousel Cavalry' }, at('xl', [2.4, 2.4, 2.4])), 'The Huge Carousel Cavalry');
assert.equal(sizedName(def('tree'), { scale: [2.4, 2.4, 2.4], props: { $size: 'xl' } }), 'Tree');
// a scale from an older level: no size, plain name, even when it matches one of ours
for (const k of [0.6, 1.37, 1.6, 2.4, 5]) { assert.equal(sizeOf(W, at(null, [k, k, k])), null); assert.equal(sizedName(W, at(null, [k, k, k])), 'Wobbler'); }
assert.equal(sizeOf(W, at(null, undefined)), 'm');
for (const [k, s] of [[0.3, 's'], [0.7, 's'], [0.9, 'm'], [1.2, 'm'], [1.4, 'l'], [1.8, 'l'], [2.1, 'xl'], [9, 'xl']]) assert.equal(nearestSize(W, k), s, k);
// store, undo style patches, share codes and the import cleaner keep the size
const store = new LevelStore({ version: 1, name: 'x', settings: {}, parts: [{ id: 'p1', type: 'enemy_walker', pos: [0, 0, 0], scale: [1.37, 1.37, 1.37], props: {} }] });
assert.deepEqual(store.get('p1').scale, [1.37, 1.37, 1.37]);
store.patchParts([{ id: 'p1', patch: sizePatch(W, 'l') }]); assert.equal(store.get('p1').props.$size, 'l');
const back = unminifyLevel(JSON.parse(JSON.stringify(minifyLevel(store.toJSON())))); assert.equal(sizeOf(W, back.parts[0]), 'l');
{ const r = sanitize(back), l = r?.value || r; assert.equal(l.parts[0].props.$size, 'l'); }
store.patchParts([{ id: 'p1', patch: sizePatch(W, 'm') }]); assert(!('$size' in store.get('p1').props)); assert.deepEqual(store.get('p1').scale, [1, 1, 1]);
// a def's own sizes: scale, name, look and behaviour, only for a piece that really has the size
{
  const d = { id: 'zz_test', category: 'enemies', label: 'Tester', scaleMode: 'uniform', buildMesh: () => ({ look: 0 }), create: () => ({ hp: 1 }),
    sizes: { xl: { scale: 3, name: 'King Tester', look: (r) => { r.look = 1; }, setup: (e) => { e.hp = 9; } } } };
  installSizes(d); const p = sizePatch(d, 'xl'), big = { type: d.id, ...p };
  assert.deepEqual(p.scale, [3, 3, 3]); assert.equal(sizedName(d, big), 'King Tester'); assert.equal(d.buildMesh(big).look, 1); assert.equal(d.create(big).hp, 9);
  const old = { type: d.id, scale: [3, 3, 3], props: {} }; assert.equal(d.buildMesh(old).look, 0); assert.equal(d.create(old).hp, 1); assert.equal(d.buildMesh(undefined).look, 0);
}
log('rules, names, saves and per-size looks: ok');

// live sweep
const SECS = +opt('secs', 2), list = registry.allDefs({ hidden: true }).filter((d) => hasFixedSizes(d) && !d.hidden && (!FILTER || d.id.includes(FILTER)));
const [si, sn] = String(opt('shard', '1/1')).split('/').map(Number); for (let i = list.length - 1; i >= 0; i--) if (i % sn !== si - 1) list.splice(i, 1);
const bad = []; let n = 0; const count = {};
for (const d of list) {
  count[d.category] = (count[d.category] || 0) + 1; const heights = [];
  const [lo, hi] = scaleLimitsOf(d);
  for (const s of SIZES) {
    n++; const k = sizeSpec(d, s.id).scale; if (k < lo || k > hi) bad.push(`${d.id} ${s.id}: outside its own size limits`);
    const q = silence(); let w;
    try {
      w = await makeWorld({ version: 1, name: 's', settings: { killY: -60 }, parts: [{ id: 'g', type: 'ground_slab', pos: [0, -1, 0], rot: 0, yaw: 0, scale: [8, 1, 8], props: {} }, { id: 'a', type: 'start', pos: [0, 0, 12], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }, { id: 'e', type: d.id, pos: [0, 0.05, 0], rot: 0, yaw: 0, ...sizePatch(d, s.id) }] }, { scene: false });
      const e = w.byId.get('e'); if (e) heights.push(+(e.body?.height ?? 0));
      for (let f = 0; f < SECS * 60; f++) w.update(1 / 60);
      if (e && ![e.pos.x, e.pos.y, e.pos.z].every(Number.isFinite)) bad.push(`${d.id} ${s.id}: position is not a number`);
    } catch (err) { bad.push(`${d.id} ${s.id}: ${String(err).slice(0, 120)}`); }
    finally { try { w?.dispose(); } catch (e) {} q.restore(); }
    if (q.errs.length) bad.push(`${d.id} ${s.id}: ${q.errs[0].slice(0, 140)}`);
  }
  if (heights.length === 4 && heights[1] > 0 && !(heights[0] < heights[1] && heights[1] < heights[2] && heights[2] < heights[3])) bad.push(`${d.id}: body does not grow with its size (${heights.map((h) => h.toFixed(2)).join(' ')})`);
}
log(`${list.length} creatures ${JSON.stringify(count)}, ${n} live runs, ${bad.length} problems`); for (const b of bad.slice(0, 60)) log('  ' + b);
process.exit(bad.length ? 1 : 0);
