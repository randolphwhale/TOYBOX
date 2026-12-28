// Faults found by playing the combined successor build, where two new parts met. Each check failed before its fix.
//   the camera never goes under the ground on a fast look down; a glider is not a long fall; what Lad carried when he
//   reached a checkpoint is back in his arms, and what he rode waits for him; hats made for the classic head sit on the new one.
import * as THREE from 'three';
import { engine, makeWorld, stubInput, setInput, silence } from '../lib.mjs';
await engine(); silence();
const { PlayerModel } = await import('../../../src/play/PlayerModel.js');
let pass = 0, fail = 0;
const ok = (n, c, d = '') => { c ? pass++ : fail++; process.stdout.write(`  ${c ? 'PASS' : 'FAIL'} ${n}${d ? '  (' + d + ')' : ''}\n`); };
const P = (id, type, pos, scale = [1, 1, 1], props = {}) => ({ id, type, pos, rot: 0, yaw: 0, scale, props });
async function play(parts, settings = {}, ext = {}) {
  const w = await makeWorld({ version: 1, name: 'combined', settings: { killY: -20, ...settings }, ext, parts }), inp = stubInput(); setInput(w, inp);
  const t = { w, inp, get p() { return w.player; }, step(n = 1) { for (let i = 0; i < n; i++) { w.update(1 / 60); inp.clearEdges?.(); } },
    press(b) { inp[b].pressed = inp[b].held = true; t.step(2); inp[b].held = false; inp[b].released = true; t.step(1); }, to(x, z = 0) { t.p.teleport({ x, y: 0.05, z }); t.step(20); } };
  t.step(5); return t;
}

{ // camera: every quick look down and round, on open ground, by a wall and up on a block
  const FLOOR = P('g', 'terrain_block', [0, -1, 0], [8, 1, 8]);
  for (const [name, y, extra] of [['open ground', 0, []], ['beside a wall', 0, [P('b', 'block', [0, 0, -4], [4, 5, 1])]], ['on a block', 5, [P('b', 'block', [0, 0, 0], [3, 5, 3])]]]) {
    const t = await play([FLOOR, P('s', 'start', [0, y, 0]), ...extra]), cam = t.w.camera, eye = cam.rig.camera; t.step(60);
    let low = Infinity, seed = 5; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 60; k++) { cam.pitch = k % 2 ? -1.2 : 0.2 + R() * 0.8; cam.yaw += (R() - 0.5) * 3; for (let i = 0; i < 25; i++) { t.step(); low = Math.min(low, eye.position.y); } }
    ok(`camera stays above the ground: ${name}`, low > 0.05, 'lowest ' + low.toFixed(2)); t.w.dispose?.();
  }
}
{ // the long-falls rule while gliding
  const t = await play([P('s', 'start', [0, 41, 0]), P('g', 'terrain_block', [0, 40, 0], [0.5, 1, 0.5]), P('h', 'hang_glider', [0, 41, 0])], { killY: -60, deathZones: { fall: { on: true, max: 12 } } });
  t.press('action'); t.step(5); const on = !!t.p.mounted, y0 = t.p.pos.y; t.inp.move.z = 1; let died = false;
  for (let i = 0; i < 1500 && !died && y0 - t.p.pos.y < 30; i++) { t.step(); died = t.p.dead; }
  ok('a hang glider can go down 30 m under a 12 m fall rule', on && !died && y0 - t.p.pos.y >= 30, `on ${on}, down ${(y0 - t.p.pos.y).toFixed(1)} m`); t.w.dispose?.();
}
for (const type of ['wooden_crate', 'base_bomb', 'base_beach_ball']) {
  const t = await play([P('g', 'terrain_block', [0, -1, 0], [8, 1, 4]), P('s', 'start', [0, 0, 0]), P('c', type, [10, 0, 0]), P('cp', 'checkpoint', [-12, 0, 0])]);
  t.to(9); t.p.yaw = Math.PI / 2; t.inp.action.pressed = t.inp.action.held = true; t.step(20); const had = t.p.loadout.carry.item === t.w.byId.get('c'); t.to(-12); const reached = !!t.w.game.checkpoint;
  t.to(0); t.inp.action.held = false; t.inp.action.released = true; t.step(40); const gone = !t.p.loadout.carry.item; t.p.kill('test'); t.step(115);
  ok(`${type}: carried at the checkpoint, thrown, carried again after dying`, had && reached && gone && t.p.loadout.carry.item === t.w.byId.get('c'), `had ${had}, checkpoint ${reached}, thrown ${gone}, now ${!!t.p.loadout.carry.item}`); t.w.dispose?.();
}
for (const type of ['kart', 'hoverboard', 'vh_sprocket', 'vh_comet_dart', 'ride_ball']) {
  const t = await play([P('g', 'terrain_block', [0, -1, 0], [8, 1, 8]), P('s', 'start', [0, 0, 0]), P('r', type, [0, 0, -10]), P('cp', 'checkpoint', [0, 0, 8], [4, 1, 1])]), r = t.w.byId.get('r');
  t.p.teleport({ x: 1.8, y: 0.05, z: -10 }); t.step(20); t.press('action'); t.step(40); const on = !!t.p.mounted;
  for (let i = 0; i < 500 && !t.w.game.checkpoint; i++) { t.inp.move.z = 1; t.w.camera.yaw = 0; t.step(); }
  t.inp.move.z = 0; const z = r.pos.z; t.step(30); t.p.kill('test'); t.step(290); const now = t.w.byId.get('r')?.pos.z;
  ok(`${type}: ridden through a checkpoint, it waits there after a death`, on && !!t.w.game.checkpoint && !t.p.mounted && Math.abs(now - z) < 0.5, `at ${z.toFixed(1)}, now ${now?.toFixed(1)}`); t.w.dispose?.();
}
{ // hats: the dome covers the crown of the head it sits on
  const m = new PlayerModel(null, {}), size = (o) => new THREE.Box3().setFromObject(o, true); m.root.updateMatrixWorld(true);
  const { SUIT_IDS } = await import('../../../src/play/player/suits.js'), low = [];
  for (const id of SUIT_IDS) { m.setSuit(id); m.root.updateMatrixWorld(true); if (!m.hatObj) continue; const hat = size(m.hatObj), hair = size(m.hair.pressed[0]); if (hat.max.y < hair.max.y - 0.005 || !m.hair.pressed[0].visible || m.hat.visible) low.push(id); }
  ok('every suit hat reaches over the top of Lad\'s head', !low.length, low.join() || SUIT_IDS.length + ' suits');
  m.setSuit(null); ok('the beanie and its hair come back', m.hat.visible && m.hair.pressed[0].visible && m.hair.fringe[0].visible && !m.hair.loose[0].visible); m.dispose();
}
{ // on a planet, a frame in which no time passes leaves the picture alone
  const t = await play([P('g', 'terrain_block', [0, -1, 0], [1, 1, 1]), P('s', 'start', [0, 0, 0]), P('pl', 'gravity_planetoid', [0, -16, 12])]);
  t.inp.move.z = 1; t.step(150); t.inp.move.z = 0; t.step(30); const c = t.w.camera.camera, a = c.position.clone(); t.w.update(0);
  ok('a frame of no length keeps the Planetoid camera', !!t.p.gravityFrame && a.distanceTo(c.position) < 1e-6, `on it ${!!t.p.gravityFrame}, moved ${a.distanceTo(c.position).toFixed(3)} m`); t.w.dispose?.();
}
{ // first person: a planet catching Lad turns the view over a moment, at the player's Gravity turns speed; walking on is exact
  for (const [speed, most] of [['normal', 6], ['instant', 180]]) {
    const t = await play([P('g', 'terrain_block', [0, -1, 0], [1, 1, 3]), P('s', 'start', [0, 0, 4]), P('pl', 'gravity_planetoid', [0, -6, 26])], {}, { view: { preset: 'first' } });
    const rig = t.w.camera.rig, set = rig.refreshSettings.bind(rig), c = rig.camera; rig.refreshSettings = () => { set(); rig.settings.gravityTurn = speed; return rig.settings; }; rig.refreshSettings();
    t.step(20); let q = c.quaternion.clone(), top = 0; for (let i = 0; i < 300; i++) { t.inp.move.z = 1; t.step(); top = Math.max(top, c.quaternion.angleTo(q) * 57.3); q.copy(c.quaternion); }
    const lean = new THREE.Vector3(0, 1, 0).applyQuaternion(c.quaternion).angleTo(new THREE.Vector3(0, 1, 0).applyQuaternion(t.p.gravityFrame?.q || q)) * 57.3;
    ok(`first person, ${speed}: caught by a Planetoid`, t.w.ctx.kits?.view?.key === 'first' && !!t.p.gravityFrame && top < most && lean < 3, `fastest ${top.toFixed(1)} degrees a frame, ${lean.toFixed(1)} from upright at the end`); t.w.dispose?.();
  }
}
{ // teleports off a planet land where they were sent, and enemies and rides on a planet behave like Lad
  const far = P('g', 'terrain_block', [0, -10, 60], [2, 1, 2]), up = (e) => new THREE.Vector3(0, 1, 0).applyQuaternion(e.gravityFrame?.q || new THREE.Quaternion());
  const t = await play([far, P('s', 'start', [0, 5.1, 0]), P('pl', 'block', [0, 0, 0], [6, 5, 6], { planet: true })], { killY: -80 });
  t.inp.move.z = 1; for (let i = 0; i < 400 && up(t.p).y > -0.95; i++) t.step(); t.inp.move.z = 0; const y = up(t.p).y;
  t.p.teleport({ x: 0, y: -9, z: 60 }); t.step(); const off = t.p.pos.distanceTo(new THREE.Vector3(0, -9, 60)); t.step(60);
  ok('teleporting from the underside of a planet lands on the spot', y < -0.95 && off < 0.1 && Math.abs(t.p.pos.y + 9) < 0.1, `up was ${y.toFixed(2)}, ${off.toFixed(2)} m off`); t.w.dispose?.();
  for (const [name, props, want] of [['a new planet turns enemies without being told', { planet: true }, true], ['unless that is switched off', { planet: true, enemies: false }, false], ['an older moon only when it says so', { surfaceMoon: true }, false]]) {
    const t = await play([P('s', 'start', [0, 5.1, -3]), P('pl', 'block', [0, 0, 0], [6, 5, 6], props), P('e', 'enemy_walker', [0, 5.05, 2])]); t.step(10);
    ok(name, !!t.w.byId.get('e').gravityFrame === want); t.w.dispose?.();
  }
  for (const [name, planet] of [['a planet', P('pl', 'block', [0, 0, 0], [6, 5, 6], { planet: true })], ['a Planetoid', P('pl', 'gravity_planetoid', [0, -8, 0], [1, 1, 1], { enemies: true })]]) {
    const missed = [];
    for (const type of ['kart', 'hoverboard', 'ride_ball']) for (const side of [0, 90, 180, 270]) {
      const t = await play([P('s', 'start', [0, 12, 0]), planet], { killY: -80 }), a = side * Math.PI / 180, mid = new THREE.Vector3(0, planet.type === 'block' ? 2.5 : 0, 0);
      t.p.teleport(mid.clone().add(new THREE.Vector3(Math.sin(a), Math.cos(a), 0).multiplyScalar(planet.type === 'block' ? 6 : 10))); t.step(120);
      const q = t.p.gravityFrame.q.clone(), r = t.w.ctx.spawn(type, { pos: t.p.pos.clone().addScaledVector(up(t.p), 0.2) }); t.step(2);
      t.p.teleport(r.pos.clone().add(new THREE.Vector3(1.4, 0.1, 0).applyQuaternion(q))); t.step(20); t.press('action'); t.step(10); if (t.p.mounted !== r) missed.push(type + ' at ' + side); t.w.dispose?.();
    }
    ok(`karts and boards can be boarded on every side of ${name}`, !missed.length, missed.join(', '));
  }
}
{ // no move climbs a slope Lad should slide down, and a pound jump still works on ground he can stand on
  for (const [deg, h, climbs] of [[45, 2, true], [56, 3, false], [72, 6, false]]) for (const move of ['crouch', 'attack', 'action']) {
    if (climbs && move !== 'crouch') continue;
    const top = 3 * h, t = await play([P('g', 'terrain_block', [0, -1, 0], [8, 1, 8]), P('s', 'start', [0, 0, -20]), P('pl', 'shape_slope45', [0, 0, 0], [3, 1.5 * h, 3])]); let hi = 0;
    t.to(0, -6); for (let i = 0; i < 900 && hi < top; i++) { // jump, then the move at the top of the hop, for 15 seconds
      const c = i % 24, set = (b, on) => { t.inp[b].pressed = on; t.inp[b].held = on; }; t.inp.move.z = 1; t.w.camera.yaw = 0;
      if (c === 0) set('jump', true); if (c === 8) set('jump', false); if (c === 12) set(move, true); if (c === 16) set(move, false); t.step(); hi = Math.max(hi, t.p.pos.y); }
    ok(`${deg} degrees, jumping with ${move}: ${climbs ? 'he gets up' : 'he does not get up'}`, climbs ? hi >= top - 0.2 : hi < top * 0.8, `${hi.toFixed(1)} of ${top} m`); t.w.dispose?.();
  }
}
{ // driving over a planet's edges: the view keeps up, so the camera stays outside the planet
  const inside = (e, v) => { const u = e._surface, c = v.clone().sub(e.pos).applyQuaternion(u.inv), k = u.shape.core(c, new THREE.Vector3()); return c.distanceTo(k) < u.shape.rad(c, k); };
  for (const ride of ['on foot', 'kart', 'kart_racer']) for (const size of [[6, 5, 6], [3, 3, 3]]) {
    const t = await play([P('s', 'start', [0, size[1] + 0.1, 0]), P('pl', 'block', [0, 0, 0], size, { planet: true }), ...(ride === 'on foot' ? [] : [P('r', ride, [0, size[1] + 0.1, 1.4])])], { killY: -80 });
    t.step(20); if (ride !== 'on foot') { t.press('action'); t.step(20); } const on = ride === 'on foot' || !!t.p.mounted, pl = t.w.byId.get('pl'), eye = t.w.camera.rig.camera, Y = new THREE.Vector3(0, 1, 0); let bad = 0, tilt = 0;
    for (let i = 0; i < 600; i++) { t.inp.move.z = 1; t.step(); if (inside(pl, eye.position)) bad++; if (i > 30) tilt = Math.max(tilt, Y.clone().applyQuaternion(t.p.model.root.quaternion).angleTo(Y.clone().applyQuaternion(t.p.gravityFrame.q)) * 57.3); }
    if (ride !== 'on foot') ok(`${ride}, round a planet ${size[0] * 2} m wide: Lad sits upright in it`, tilt < 20, `at most ${tilt.toFixed(0)} degrees off`);
    ok(`${ride}, round a planet ${size[0] * 2} m wide: the camera never goes inside it`, on && !bad, `${on ? '' : 'not riding, '}${bad} of 600 frames`); t.w.dispose?.();
  }
}
process.stdout.write(`combined: ${pass} passed, ${fail} failed\n`); process.exit(fail ? 1 : 0);
