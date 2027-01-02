// The seven kart stats (kits/kart/drive/stats.js): each is clearly felt, alone, from 2 to 8, and leaves the others alone.
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry, THREE } = await engine(); await registry.ensureAll();
const { STATS, sevenOf } = await import('../../../src/kits/kart/drive/stats.js'), { kartStats, SURFACES, SURF } = await import('../../../src/parts/kit_kart_track.js');
let bad = 0, n = 0; const check = (what, ok, saw = '') => { n++; if (!ok) { bad++; console.log('FAIL', what, saw); } }, loud = process.argv.includes('--show');
const V = (x, y, z) => new THREE.Vector3(x, y, z), part = (id, type, pos, props = {}, scale = [1, 1, 1]) => ({ id, type, pos, rot: 0, yaw: 0, scale, props }), EVEN = Object.fromEntries(STATS.map(([k]) => [k, 5]));
const w = await makeWorld({ version: 1, settings: { kartDrive: 'new' }, parts: [part('s', 'start', [3, 0, 0]), part('g', 'terrain_block', [0, -2, 0], {}, [300, 2, 300]), part('k', 'ladmobile', [0, 0.1, 0]), part('k2', 'ladmobile', [100, 0.1, 100]), part('r', 'kt_kicker_big', [-60, 0, 20])] }, { noBatch: true, scene: false });
const I = stubInput(); setInput(w, I); const [e, e2] = w.entities.filter((x) => x.isKart), dt = 1 / 60; w.update(dt); w.player.mount(e); w.update(dt); const k = e.kb;
const secs = (s, f) => { for (let i = 0; i < Math.round(s * 60); i++) { w.update(dt); if (f?.() === false) break; } }, on = (id) => { k._groundKind = () => SURFACES[SURF[id] || 0]; }; // bare ground beside a track counts as grass
const fresh = (x = 0, z = 0) => { I.move.x = 0; I.move.z = 1; I.jump.held = false; e.respawnAt(V(x, 0.1, z), 0); k.boostT = 0; k.invulnT = 0; };
const head = () => Math.atan2(k.v3.x, k.v3.z), radius = () => { let a = head(), d = 0, round = 0; secs(1, () => { const b = head(); round += Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))); a = b; d += Math.hypot(k.speed, k.lat) * dt; }); return d / round; };
const measure = (seven) => {
  e.setSeven({ ...EVEN, ...seven }); const m = {}; on(); fresh(0, -120); let t = 0; m.quick = 0; secs(6, () => { t += dt; if (!m.quick && k.speed > 15) m.quick = t; }); m.top = k.speed;
  fresh(); secs(2.5); I.move.x = 1; secs(0.6); m.turn = radius();
  fresh(); secs(2.5); I.move.x = 1; secs(0.1); I.jump.held = true; t = 0; m.spark = 0; secs(1.6, () => { t += dt; if (!m.spark && k.tier) m.spark = t; }); m.drift = radius(); I.jump.held = false; w.update(dt); w.update(dt); m.boost = k.boostT * k.boostK / (k.tier || 1); m.tier = k.tier;
  fresh(0, -60); on('grass'); secs(4); m.grass = k.speed; on('ice'); fresh(); secs(2.5); I.move.x = 1; secs(0.5); m.slide = Math.abs(k.slip); on();
  fresh(-60, -25); let y = 0, air = 0; secs(6, () => { if (k.airborne) { air += dt; y = Math.max(y, k.pos.y); } else if (air > 0.2) return false; }); m.high = y; m.air = air;
  // bumped by an ordinary kart
  fresh(); I.move.z = 0; e2.respawnAt(V(1.2, 0.1, 0), 0); const x = k.pos.x; secs(0.5); m.shoved = Math.abs(k.pos.x - x); e2.respawnAt(V(100, 0.1, 100), 0); secs(0.1); return m;
};
const even = measure({}), R = {}; for (const [s] of STATS) R[s] = [measure({ [s]: 2 }), measure({ [s]: 8 })];
if (loud) { const show = (m) => Object.fromEntries(Object.entries(m).map(([a, b]) => [a, +b.toFixed(2)])); console.table({ even: show(even), ...Object.fromEntries(Object.entries(R).flatMap(([s, [a, b]]) => [[s + ' 2', show(a)], [s + ' 8', show(b)]])) }); }
const more = (what, s, key, by) => check(what, R[s][1][key] > even[key] * (1 + by) && even[key] > R[s][0][key] * (1 + by), [R[s][0][key], even[key], R[s][1][key]]), less = (what, s, key, by) => check(what, R[s][1][key] < even[key] * (1 - by) && even[key] < R[s][0][key] * (1 - by), [R[s][0][key], even[key], R[s][1][key]]);
more('speed: a higher top speed', 'speed', 'top', 0.06); less('acceleration: up to speed sooner', 'accel', 'quick', 0.2);
less('handling: a tighter turn', 'handling', 'turn', 0.1); less('handling: a tighter drift too', 'handling', 'drift', 0.1);
more('off-road: faster on grass', 'offroad', 'grass', 0.12); less('off-road: slides less on ice', 'offroad', 'slide', 0.1);
less('weight: less high off a ramp', 'weight', 'high', 0.04); less('weight: and down sooner', 'weight', 'air', 0.05); less('weight: shoved less', 'weight', 'shoved', 0.1);
less('turbo: sparks sooner', 'turbo', 'spark', 0.05); more('turbo: more boost', 'turbo', 'boost', 0.2);
const OWN = { speed: ['top', 'quick', 'turn', 'drift', 'grass', 'high', 'air', 'slide', 'boost'], accel: ['quick', 'grass', 'high', 'air', 'turn', 'drift', 'boost'], handling: ['turn', 'drift', 'slide', 'boost', 'shoved'], offroad: ['grass', 'slide'], weight: ['high', 'air', 'shoved'], turbo: ['spark', 'boost', 'tier'], arsenal: [] };
for (const [s] of STATS) for (const key in even) if (!OWN[s].includes(key)) for (const m of R[s]) check(`${s} leaves "${key}" alone`, Math.abs(m[key] - even[key]) <= Math.abs(even[key]) * 0.02 + 1e-6, [even[key], m[key]]);
// ---- older karts, whose bodies and wheels know grip instead
const dune = sevenOf(kartStats('dune')), both = sevenOf(kartStats('dune', 'monsters')), slick = sevenOf(kartStats('sprocket', 'slicks'));
check('a Dune Hopper is good off the road, better on Monsters', dune.offroad > 7 && both.offroad > dune.offroad, [dune, both]); check('grip counts as handling', dune.handling > 5 && slick.handling <= 5, [dune, slick]);
for (const b of ['sprocket', 'needle', 'saucer', 'ladmobile', 'lassmobile']) check(`${b}: seven whole stats`, STATS.every(([s]) => { const v = sevenOf(kartStats(b))[s]; return Number.isInteger(v) && v >= 1 && v <= 10; }), sevenOf(kartStats(b)));
console.log(`${n - bad} of ${n} ok`); process.exit(bad ? 1 : 0);
