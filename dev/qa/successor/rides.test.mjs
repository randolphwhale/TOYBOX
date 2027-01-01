// What he rides or holds, in the middle of something else: it goes through doors with him, lets go of him when it vanishes, reaches the Goal
// Pole, and a glass pipe has no hold on him after a restart.   Run: node dev/qa/successor/rides.test.mjs
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry, THREE } = await engine(); await registry.ensureAll();
let pass = 0, fail = 0; const ok = (c, m, d = '') => { if (c) pass++; else { fail++; console.log('  FAIL', m, d); } };
const kart = registry.getDef('ladmobile') ? 'ladmobile' : 'kart_racer', at = (v) => v.toArray().map((x) => x.toFixed(1)).join();
const P = (type, id, pos, props = {}, o = {}) => ({ type, id, pos, rot: 0, yaw: 0, scale: [1, 1, 1], props, ...o });
async function stage(parts, ext = {}) {
  const w = await makeWorld({ version: 1, name: 'Rides', settings: { killY: -30 }, ext, parts: [P('block', 'floor', [0, -1, 0], {}, { scale: [200, 1, 200] }), P('start', 's', [0, 0, -20]), ...parts] });
  const input = stubInput(); setInput(w, input); const run = (n, f) => { for (let i = 0; i < n; i++) { f?.(i); w.update(1 / 60); } }; run(20); return { w, p: w.player, input, run, get: (id) => w.byId.get(id) };
}
const drive = (S) => () => { S.input.kart = { go: 1, brake: 0, steer: 0, drift: false, tilt: 0, side: 0, drop: false, trick: false }; S.input.move.z = 1; };

// ---- through a door in the same area: both arrive, standing still, and he is still riding
for (const ride of [kart, 'travel_bounder', 'travel_zoomstrut']) for (const door of ['gateway_enter', 'hub_portal', 'link_door', 'progress_door']) {
  const prop = registry.getDef(door).doorway?.prop || 'target', S = await stage([P(door, 'a', [0, 0, 20], { [prop]: '@here', entrance: '@b' }, { yaw: 180 }), P(door, 'b', [60, 0, 20], { [prop]: '@here', entrance: '@a' }, { yaw: 180 }), P(ride, 'r', [0, 0.1, 8])]);
  const { p } = S, r = S.get('r'), name = `${ride}, ${door}`; p.mount(r); S.run(5); ok(p.mounted === r, name + ': he rides'); let there = false, fast = 0;
  S.run(300, () => { drive(S)(); if (!there && p.pos.x > 40) { there = true; fast = Math.hypot(r.vel?.x || 0, r.vel?.z || 0); } });
  ok(there, name + ': he goes through', at(p.pos)); ok(p.mounted === r && r.pos.distanceTo(p.pos) < 3, name + ': on the same ride', `${at(p.pos)} ${at(r.pos)}`); ok(fast < 3, name + ': it arrives slowly', fast);
}
// Stop on a Departure Pad. Starting the trip requires three quarters of a second on solid ground.
for (const ride of [kart, 'lassmobile', 'travel_bounder']) {
  const S = await stage([P('gateway_stand', 'a', [0, 0, 20], { target: '@here', entrance: '@b' }),
    P('gateway_stand', 'b', [60, 0, 20], { target: '@here', entrance: '@a' }), P(ride, 'r', [0, 0.1, 8])]);
  const r = S.get('r'), p = S.p;
  p.mount(r); S.run(5); p.teleport(new THREE.Vector3(0, 1.2, 20), 0); S.run(3);
  const body = r.kb?.body || r.body;
  ok(!body.grounded && S.get('a').wait === 0, ride + ': no departure countdown in midair', [body.grounded, S.get('a').wait]);
  S.run(33);
  ok(p.mounted === r && Math.abs(p.pos.x) < 2, ride + ': waits before departing', at(p.pos));
  S.run(84);
  ok(p.mounted === r && p.pos.x > 55 && r.pos.x > 55, ride + ': pad takes both rider and ride',
    [at(p.pos), at(r.pos), p.grounded, r.kb?.body?.grounded, r.body?.grounded, S.get('a').wait]);
  S.run(90);
  ok(p.pos.x > 55 && p.mounted === r, ride + ': the destination pad does not send them back', at(p.pos));
  S.w.dispose();
}
// the camera has room between the door and the kart. Where a wall or drop is near, he comes out close to the door
for (const [what, more, far] of [['open ground', [], true], ['a wall', [P('block', 'wall', [60, 0, 14], {}, { scale: [6, 4, 1] })], false], ['a drop', null, false]]) {
  const parts = [P('progress_door', 'a', [0, 0, 20], { target: '@here', entrance: '@b' }, { yaw: 180 }), P('progress_door', 'b', [60, 0, 20], { target: '@here', entrance: '@a' }, { yaw: 180 }), P(kart, 'r', [0, 0.1, 12]), ...(more || [])];
  if (!more) { parts[1].pos = [60, 10, 20]; parts.push(P('block', 'ledge', [60, 9, 20], {}, { scale: [8, 1, 7] })); }
  const S = await stage(parts); S.p.mount(S.get('r')); S.run(5); let first = null; S.run(240, () => { if (first) return; drive(S)(); if (S.p.pos.x > 40) first = S.get('r').pos.clone(); });
  const out = first ? 20 - first.z : -1; ok(far ? out > 5.5 : out > 2 && out < 3.5, 'comes out at ' + what, out); if (far) { S.input.kart = null; S.input.move.z = 0; S.run(30); ok(S.w.deps.camera.position.distanceTo(S.p.pos) > 4.5, 'the camera is not in his neck', S.w.deps.camera.position.distanceTo(S.p.pos)); }
}
{ // a rule's teleport takes the ride, but what is fixed to its place stays there
  const S = await stage([P(kart, 'k', [0, 0.1, 0]), P('cannon', 'c', [12, 0, 0])]), k = S.get('k'), c = S.get('c'), to = new THREE.Vector3(30, 0.1, 30);
  S.p.mount(k); S.run(5); S.p.teleport(to.clone(), 0); S.run(20); ok(S.p.mounted === k && k.pos.distanceTo(to) < 2, 'a teleport takes the kart along', at(k.pos));
  S.p.dismount(true); S.run(40); const was = c.pos.clone(); S.p.mount(c); S.run(5); S.p.teleport(to.clone(), 0); S.run(20); ok(!S.p.mounted && c.pos.distanceTo(was) < 0.1 && S.p.pos.distanceTo(to) < 3, 'a cannon stays where it is', at(S.p.pos));
}
// ---- it vanishes under him, or out of his hands, and works again when it is back
for (const ride of [kart, 'travel_bounder', 'boat', 'cannon', 'swing_rope']) {
  const S = await stage([P(ride, 'r', [0, 0.1, 0])]), r = S.get('r'); S.p.mount(r); S.run(5); ok(S.p.mounted === r, ride + ': he rides'); S.w.setEntityActive(r, false); S.run(60); ok(!S.p.mounted && !S.p.dead, ride + ': he is off it when it vanishes');
  S.w.setEntityActive(r, true); S.run(60); ok(r.colliders.length === 0 || r.colliders.some((c) => c.enabled) || ride === 'swing_rope', ride + ': solid again when it is back');
}
{ const S = await stage([P('base_barrel', 'b', [0, 0, 0])]), b = S.get('b'); S.p.teleport({ x: 0, y: 0.05, z: -1 }, 0); S.p.loadout.carry.pickUp(b); S.run(10); ok(S.p.loadout.carry.item === b, 'he carries a barrel');
  S.w.setEntityActive(b, false); S.run(20); ok(!S.p.loadout.carry.item && !b.carriedBy, 'his hands are empty when it vanishes'); S.w.setEntityActive(b, true); S.run(20); ok(S.p.loadout.carry.pickUp(b), 'he can pick it up again when it is back'); }
// ---- the Goal Pole from the ground, on foot and driving
for (const ride of [null, kart, 'travel_bounder', 'ride_ball']) for (const dx of [0, 6]) {
  const S = await stage([P('ch_goal_pole', 'e', [0, 0, 0], { winLevel: false }), P('ch_start_gate', 'g', [0, 0, -14], { startOn: 'levelStart', countdown: false }), ...(ride ? [P(ride, 'r', [dx, 0.1, -8])] : [])]), e = S.get('e'), name = `${ride || 'on foot'} ${dx} m aside`;
  if (ride) { S.p.mount(S.get('r')); S.run(5); } else S.p.teleport({ x: dx, y: 0.05, z: -8 }, 0);
  S.run(dx ? 150 : 240, drive(S)); ok(!!e.grabbed === !dx, 'Goal Pole, ' + name, at(S.p.pos));
}
{ const S = await stage([P('ch_goal_flag', 'e', [0, 0, 0], { winLevel: false }), P('ch_start_gate', 'g', [0, 0, -14], { startOn: 'levelStart', countdown: false })]); S.p.teleport({ x: 0, y: 0.05, z: -3 }, 0); S.run(120, drive(S)); ok(!S.get('e').grabbed, 'the legacy pole is caught as it always was'); }
// ---- a restart while he is held
{ const S = await stage([]); S.p.hold('glass', { hide: true }); S.run(5); S.w.restart(); const p = S.w.player; let seen = 0; S.run(60, () => { seen += p.object3D.visible; }); ok(!p._holds?.size && !p.held && seen > 20, 'nothing of the last run holds him'); const a = p.pos.clone(); S.run(60, () => { S.input.move.z = 1; }); ok(p.pos.distanceTo(a) > 2, 'and he can walk'); }
console.log(`rides: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
