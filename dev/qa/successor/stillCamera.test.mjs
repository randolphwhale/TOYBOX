// The picture while Lad stands still. He is put on the ground all round the foot of every solid piece, and a little way in under
// or onto it. Once he stands still and the view has had time to settle, the camera must rest too: it may still glide to its place,
// but never jump to and fro. (Not counted: the short shake that a heavy piece coming down gives the picture on purpose.)
//   node dev/qa/successor/stillCamera.test.mjs [part/parts | id,id ...]     (2/4: the second quarter of the pieces)
import assert from 'node:assert/strict';
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry, THREE } = await engine(); await registry.ensureAll();
const V = THREE.Vector3, arg = process.argv[2] || '', share = arg.match(/^(\d+)\/(\d+)$/), only = arg && !share ? arg.split(',') : [];
const CATS = new Set(['land', 'obstacles', 'decor', 'mechanisms', 'platforms']), BIG = 40;
const SPOTS = { land_half_pipe: [[7.19, -7.09, 2.74]] }; // x, z, view: where w saw it
const part = (id, type, pos, scale = [1, 1, 1], props = {}) => ({ id, type, pos, props, scale, yaw: 0, rot: 0 });
const solid = (d) => { try { return d.colliders({ id: 'x', type: d.id, props: {}, scale: [1, 1, 1], pos: [0, 0, 0] }).some((c) => c.flags?.solid !== false); } catch { return false; } };
const ids = registry.allDefs().filter((d) => d.franchise === 'meadow' && CATS.has(d.category) && !d.isEnemy && d.colliders && d.size && Math.max(...d.size) >= 2 && solid(d)).map((d) => d.id);
const list = only.length ? only : share ? ids.filter((_, i) => i % +share[2] === +share[1] - 1) : ids;

async function check(type, k) {
  const [W, , D] = registry.getDef(type).size.map((v) => v * k), shakes = []; let stands = 0;
  const w = await makeWorld({ name: 'still', version: 1, settings: { killY: -400 }, parts: [part('start', 'start', [0, 0.05, -D / 2 - 8]), part('floor', 'terrain_block', [0, -1, 0], [14, 1, 14]), part('t', type, [0, 0, 0], [k, k, k])] }, { noBatch: true });
  const p = w.player, rig = w.camera.rig, cam = w.camera.camera, I = stubInput(); setInput(w, I); p.invincible = true;
  for (let i = 0; i < 40 + (SPOTS[type]?.length || 0); i++) {
    // round the outline, at five depths: 0.9 m out to 1.6 m in
    const side = i % 4, f = ((i >> 2) + 0.5) / 5 - 1, out = [0.9, 0.35, -0.2, -0.8, -1.6][i % 5], a = side < 2 ? W / 2 : D / 2, sg = side & 1 ? -1 : 1;
    const spot = i < 40 || k > 1 ? null : SPOTS[type][i - 40]; let x = side < 2 ? sg * (a + out) : f * W / 2, z = side < 2 ? f * D / 2 : sg * (a + out), yaw = i * 2.4; if (spot) [x, z, yaw] = spot;
    p.pos.set(x, 0.02, z); p.vel.set(0, 0, 0); p.airBase.set(0, 0, 0); p.setState('fall'); p.grounded = p.body.grounded = false; p.body.groundCollider = null; rig.yaw = rig.inputYaw = p.yaw = yaw;
    let still = 0; const last = p.pos.clone();
    for (let t = 0; t < 110; t++) { w.update(1 / 60); still = p.pos.distanceTo(last) < 0.01 ? still + 1 : 0; last.copy(p.pos); }
    if (still < 60) continue; stands++;
    const c = cam.position.clone(), step = new V(), was = new V(); let turns = 0, most = 0;
    for (let t = 0; t < 45; t++) { w.update(1 / 60); step.copy(cam.position).sub(c); c.copy(cam.position); if (step.dot(was) < 0 && step.length() > 0.02 && was.length() > 0.005) { turns++; most = Math.max(most, step.length()); } was.copy(step); if (rig.shakeT > 0) turns = 0; }
    if (turns > 2 && p.pos.distanceTo(last) < 0.02) shakes.push(`${turns} turns, up to ${most.toFixed(2)} m, Lad at ${p.pos.toArray().map((v) => v.toFixed(2)).join(' ')}, view ${yaw.toFixed(1)}`);
  }
  w.dispose(); return { shakes, stands };
}
let wrong = 0, stands = 0;
for (const id of list) for (const k of [1, 2]) {
  if (Math.max(...registry.getDef(id).size) * k > BIG && k > 1) continue;
  const r = await check(id, k); stands += r.stands; if (r.shakes.length) { wrong++; console.log(`FAIL ${id} x${k}: the camera shakes, ${r.shakes.length} times. ${r.shakes[0]}`); }
}
console.log(`${wrong ? 'FAIL' : 'ok'} ${list.length} pieces, ${stands} places he stood, ${wrong} wrong`);
assert.equal(wrong, 0); assert.ok(stands > 0);
