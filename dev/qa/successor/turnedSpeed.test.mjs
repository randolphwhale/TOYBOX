// Every solid piece, lying at a slant as a gravity field sees it, must say quickly how high it is on a spot. Lad, his kart and the camera
// ask thousands of times a frame, and a hollow tunnel in a gravity field once slowed the whole game to a crawl (w, 25 December).
// node turnedSpeed.test.mjs [piece id]
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry, THREE } = await engine(); await registry.ensureAll();
const { Collider } = await import('../../../src/collision/Collider.js');
const only = process.argv[2], LIMIT = 16, PLANET = 80; // times the yardstick below; the slowest pieces stand at about 9
let seed = 5, bad = 0; const rest = () => new Promise((f) => setTimeout(f, 700)); const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(1.2, 0.3, 0.9)).toArray();
const cost = (d, layer, n = 300) => { // microseconds a spot
  const c = new Collider(d, { pos: { x: 3, y: 2, z: 1 }, yaw: 0, scale: null, _colTilt: turn }); if (layer) c.setLayer?.(-1, c.y0 + c.h * 0.6);
  const go = () => { const t = performance.now(); for (let i = 0; i < n; i++) c.topLocal((rnd() * 1.6 - 0.8) * c.hx, (rnd() * 1.6 - 0.8) * c.hz); return (performance.now() - t) / n * 1000; };
  go(); return Math.min(go(), go());
};
// The yardstick, so that a slow or busy computer does not matter: a plain hill
const hill = registry.getDef('shape_hill').colliders({ id: 'h', type: 'shape_hill', pos: [0, 0, 0], scale: [1, 1, 1], props: {} })[0], yard = () => Math.min(cost(hill, 0, 2000), cost(hill, 0, 2000), cost(hill, 0, 2000));
yard(); let one = yard(), n = 0; const slow = [];
const PLANETS = [['land_ring', { planet: true, round: 100 }], ['land_hill', { planet: true, dome: 50 }], ['land_drawn', { planet: true }], ['vw_path_land', { planet: true, $band: { pts: [[-22, 7], [-8, -5], [8, 5], [22, -7]], closed: false, curve: 'smooth', s: 25 } }], ['vw_path_land', { planet: true, rise: 4, $band: { pts: [[-22, 7], [-8, -5], [8, 5], [22, -7]], closed: false, curve: 'smooth', s: 25 } }]]; // planets work out their heights each time, and only the one he is on is asked: they may take longer
for (const [def, props] of [...registry.allDefs().map((d) => [d, {}]), ...PLANETS.map(([id, props]) => [registry.getDef(id), props])]) {
  if (only && def.id !== only) continue;
  let list; try { list = (def.colliders?.({ id: 'x', type: def.id, pos: [0, 0, 0], scale: [1, 1, 1], props }) || []).filter((c) => c.flags?.solid !== false && !c.flags?.sensor && c.shape !== 'box' && c.shape !== 'sphere'); } catch { continue; }
  if (!list.length) continue; n++; const most = props.planet ? PLANET : LIMIT;
  const worst = () => Math.max(...list.slice(0, 3).flatMap((d) => [cost(d, 0), cost(d, 1)])); let k = worst() / one;
  // Other checks run beside this one and can take the processor away for a moment. A slow answer counts only if it is slow every time
  for (let i = 0; i < 5 && k > most; i++) { await rest(); one = yard(); k = Math.min(k, worst() / one); }
  slow.push([k, def.id + (props.planet ? ` (planet${props.rise ? ', climbing' : ''})` : '')]); if (k > most) { bad++; console.log('  FAIL', def.id, `takes ${k.toFixed(0)} times as long as a hill; the limit is ${most}`); }
}
slow.sort((a, b) => b[0] - a[0]);
console.log(`${n} pieces that are not plain boxes or balls; a hill takes ${one.toFixed(1)} microseconds a spot. Slowest: ${slow.slice(0, 5).map(([k, id]) => `${id} ${k.toFixed(1)}`).join(', ')} times that`);
// And the drive that crawled: a kart in the crease between the ground and the side of a hollow piece, in a ball of gravity
const part = (id, type, pos, props = {}, scale = [1, 1, 1]) => ({ id, type, pos, props, scale, yaw: 0, rot: 0 }), V = THREE.Vector3, FRAME = 9, // thousand spots of a hill in one frame of 1/20 s
  STILL_SLOW = { kt_bowl_turn: 80, terrain_ribbon: 24 }; // built of many overlapping discs; about 500 and 100 before. Better is welcome, worse is not
for (const type of only ? [] : ['land_tunnel', 'land_arch', 'land_half_pipe', 'land_pipe', 'land_slope', 'land_hill', 'land_ring', 'land_loop', 'shape_loop', 'kt_bowl_turn', 'terrain_ribbon']) {
  if (!registry.getDef(type)) continue;
  const [W, H, D] = registry.getDef(type).size, m = Math.max(W, H, D) + 1;
  const w = await makeWorld({ name: 't', version: 1, settings: { killY: -90 }, parts: [part('s', 'start', [W, 1, D]), part('g', 'terrain_block', [0, -1, 0], {}, [9, 2, 9]), part('k', 'kart_racer', [W, 1, D + 3]), part('x', type, [0, 1, 0]), part('f', 'gravity_shape', [0, 1 + (H - m) / 2, 0], { shape: 'sphere' }, [m / 8, m / 8, m / 8])] }, { noBatch: true });
  const p = w.player, k = w.entities.find((e) => e.part?.id === 'k'), input = stubInput(); setInput(w, input); p.invincible = true; for (let i = 0; i < 5; i++) w.update(1 / 20); p.mount(k); input.move.z = 1;
  const drive = () => { let t = 0; for (const x of [W / 2 + 1, -W / 2 - 1]) { k.respawnAt(new V(x, 1.05, D / 2), Math.PI); for (let i = 0; i < 40; i++) { const t0 = performance.now(); w.update(1 / 20); t += performance.now() - t0; } } return t / 80; };
  const most = STILL_SLOW[type] || FRAME; let ms, r = Infinity; drive();
  for (let i = 0; i < 5 && r > most; i++) { if (i) await rest(); const a = yard(), t = Math.min(drive(), drive()), q = t / Math.max(a, yard()); if (q < r) { r = q; ms = t; } } w.dispose?.();
  if (r > most) bad++; console.log(r > most ? '  FAIL' : '  ok  ', `a kart in the crease beside ${type}, in a gravity field: ${ms.toFixed(1)} ms a frame, as much as ${r.toFixed(1)} thousand spots of a hill; the limit is ${most}`);
}
console.log(bad ? `${bad} FAILED` : 'all ok'); process.exit(bad ? 1 : 0);
