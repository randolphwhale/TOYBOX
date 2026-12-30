// Karts and rides (w, 25 December 2026): every piece on the successor's shelves that Lad can get on says which of the two it is, and
// every vehicle, mount and craft in the legacy library sorts into exactly one. The editor shows them as two shelves, Karts and Rides.
//   node dev/qa/successor/rideGroups.test.mjs
import { engine, makeWorld } from '../lib.mjs';
const { registry } = await engine(); await registry.ensureAll();
const { rideGroup, statedGroup, shelfOf } = await import('../../../src/systems/rideGroups.js');
let bad = 0; const ok = (yes, text) => { if (!yes) { bad++; console.log('  FAIL', text); } }, GROUPS = ['kart', 'ride'];
// fixed pieces that hold him the way a ride does, but go nowhere under him: a new one of these is added here with its reason
const FIXED = { cannon: 'he is loaded into it', swing_rope: 'he hangs from it', fun_arcade_hop_lane: 'he stands on it to play' };
const P = (id, type, pos, scale = [1, 1, 1]) => ({ id, type, pos, props: {}, scale, yaw: 0, rot: 0 });

// ---- the shelves: placed in a level, whatever turns out to be rideable must state its group
let rideable = 0;
for (const def of registry.allDefs().filter((d) => !registry.isLegacy(d.id))) {
  let w = null; try { w = await makeWorld({ version: 1, name: 'r', settings: { killY: -40 }, parts: [P('g', 'terrain_block', [0, -1, 0], [10, 1, 10]), P('s', 'start', [12, 0, 12]), P('r', def.id, [0, 0, 0])] }, { noBatch: true }); } catch (e) { continue; } // (other checks load every piece)
  const on = w.entities.some((e) => e.part?.id === 'r' && e.mountable), said = statedGroup(def); w.dispose?.();
  if (on && !FIXED[def.id]) rideable++;
  ok(!on || FIXED[def.id] || GROUPS.includes(said), `${def.id}: Lad can get on it, so its definition needs rideGroup: 'kart' or 'ride' (or, if it is fixed in place, a line in FIXED)`);
  ok(!said || GROUPS.includes(said), `${def.id}: rideGroup is '${said}', not 'kart' or 'ride'`);
}
ok(rideable >= 6, `only ${rideable} rideable pieces found on the shelves`);

// ---- the legacy library
const count = { kart: 0, ride: 0 }, all = registry.allDefs().filter((d) => d.vehicleClass || registry.getMount(d.id) || registry.getCraft(d.id));
for (const d of all) { const g = rideGroup(d); ok(GROUPS.includes(g), `${d.id}: no group`); if (g) count[g]++; }
for (const [id, g] of Object.entries({ kart_racer: 'kart', kart: 'kart', vh_sprocket: 'kart', champ_race_kart: 'kart', ride_ball: 'ride', travel_bounder: 'ride', vh_bumper_dodgem: 'ride', carni_bumper_car: 'ride', vh_bmx: 'ride', coin: null })) ok(rideGroup(registry.getDef(id)) === g, `${id}: ${rideGroup(registry.getDef(id))}, expected ${g}`);

// ---- the editor's shelves
const { CATEGORIES } = await import('../../../src/core/constants.js'), { parseQuery } = await import('../../../src/editor/Palette.js'), { META_JSON } = await import('../../../src/franchises/manifest.meta.gen.js');
registry.setShowLegacy(true);
const shelves = registry.byCategory(), on = (id) => new Set(shelves.find((s) => s.id === id)?.defs.map((d) => d.id)), K = on('karts'), R = on('rides'), names = CATEGORIES.map((c) => c.label);
ok(names.includes('Karts') && names.includes('Rides') && !names.includes('Vehicles') && !names.includes('Mounts'), 'the shelves are called ' + names.join(', '));
for (const d of registry.allDefs()) {
  ok(!['vehicles', 'mounts'].includes(shelfOf(d)), `${d.id}: still on the old shelf '${shelfOf(d)}'`);
  if (d.hidden) continue; const g = rideGroup(d); if (g) ok((g === 'kart') === K.has(d.id) && (g === 'ride') === R.has(d.id), `${d.id}: a ${g} on the wrong shelf`);
}
for (const id of ['garage_bay', 'kart_rival', 'ladmobile', 'lassmobile']) ok(K.has(id) && !R.has(id), `${id} must appear only on Karts`);
for (const id of ['stable_stall', 'stable_apple', 'dogfight_slalom_gate', 'vh_wind_sock']) ok(R.has(id), `${id} is not on Rides`);
ok(registry.getDef('travel_bounder').category === 'mounts' && registry.getDef('kart_racer').category === 'vehicles', 'the category itself changed: rules in saved levels say cat:mounts and cat:vehicles');
for (const [q, want] of [['cat:karts', 'karts'], ['cat:rides', 'rides'], ['cat:vehicles', 'rides'], ['cat:mounts', 'rides']]) ok(parseQuery(q).cat === want, `${q} finds ${parseQuery(q).cat}`);
// before its chunk has loaded, a legacy piece is only its line in the manifest: it must be on the same shelf already, or it would jump
for (const [id, [tags, , rest]] of Object.entries(JSON.parse(META_JSON))) if (['vehicles', 'mounts', 'sports'].includes(rest.category) && registry.getDef(id)) ok(shelfOf({ id, tags, ...rest }) === shelfOf(registry.getDef(id)), `${id}: on ${shelfOf({ id, tags, ...rest })} until it loads, then on ${shelfOf(registry.getDef(id))}`);
console.log(bad ? `rideGroups: ${bad} FAILED` : `rideGroups: ${rideable} rideable pieces on the shelves; legacy library ${count.kart} karts, ${count.ride} rides; shelves: Karts ${K.size}, Rides ${R.size}`); process.exit(bad ? 1 : 0);
