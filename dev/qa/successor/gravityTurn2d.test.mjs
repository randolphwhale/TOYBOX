// Gravity turning on a 2D path, as it is seen: he runs off the ground and falls up to a ceiling, and then back down.
//   the camera never jumps, he rolls over in one even movement that is done as he lands, he comes out facing the way he goes, and his
//   face is turned to the lens on the way. And a bent planet carries him on what is drawn, also on the earth round its rim.
//   node dev/qa/successor/gravityTurn2d.test.mjs
import assert from 'node:assert/strict';
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry, THREE } = await engine(); await registry.ensureAll(); const V = THREE.Vector3;
let bad = 0; const check = (name, ok, info = '') => { console.log((ok ? '  ok   ' : '  FAIL ') + name + (info !== '' ? '  (' + info + ')' : '')); if (!ok) bad++; };
const part = (id, type, pos, props = {}, o = {}) => ({ id, type, pos, rot: 0, yaw: 0, scale: [1, 1, 1], props, ...o }), deg = (a, b) => Math.acos(Math.min(1, a.dot(b))) * 57.3;
for (const hz of [30, 60, 120]) for (const way of [1, -1]) {
  const slab = (id, x, y, wide) => part(id, 'terrain_block', [x * way, y, 0], {}, { scale: [wide / 8, 1, 1] });
  const w = await makeWorld({ version: 1, name: 't', settings: { killY: -30, timeLimit: 0 }, parts: [part('path', 'vw_path', [-80, 0, 0], { name: 'P', ends: 'wall', $path: { pts: [[0, 0, 0], [160, 0, 0]] } }), part('start', 'start', [0, 0, 0], {}, { yaw: 90 * way }),
    slab('a', 4, -2, 28), slab('c', 34, 9, 32), slab('d', 66, -2, 40), part('f', 'gravity_field', [34 * way, -4, 0], { direction: 'up' }, { scale: [2.7, 1.6, 1] })] });
  const p = w.player, k = stubInput(), R = []; setInput(w, k); const cam = w.camera.camera;
  for (let t = 0; t < 9 * hz && p.pos.x * way < 76; t++) {
    k.move.x = way; w.update(1 / hz); const q = p.model.root.quaternion;
    R.push({ t: t / hz, cam: cam.position.clone(), up: new V(0, 1, 0).applyQuaternion(q), nose: new V(0, 0, 1).applyQuaternion(q), g: p.grounded, tilt: w.ctx.kits.view.band.hold?.tilt || 0, lens: cam.position.clone().sub(p.pos).setY(0).normalize() });
  }
  let jolt = 0, turn = 0, face = 1; const flips = [];
  for (let i = 2; i < R.length; i++) {
    const [a, b, c] = [R[i - 2], R[i - 1], R[i]]; if (c.t > 0.5) jolt = Math.max(jolt, c.cam.clone().sub(b.cam).multiplyScalar(2).sub(c.cam.clone().sub(a.cam)).length() * hz); // m/s gained in one step
    turn = Math.max(turn, deg(b.up, c.up) * hz); if (Math.abs(c.tilt - b.tilt) > 2) flips.push(i);
  }
  const name = `${hz} Hz, going ${way > 0 ? 'right' : 'left'}`, land = flips.map((i) => R.findIndex((r, j) => j > i && r.g));
  for (const [n, i] of flips.entries()) if (land[n] > 0) face = Math.min(face, Math.max(...R.slice(i, land[n] + 1).map((r) => r.nose.dot(r.lens))));
  check(`${name}: he goes up to the ceiling and comes down again`, flips.length === 2 && land.every((i) => i > 0), `${flips.length} turns`);
  check(`${name}: the camera never jumps`, jolt < 8, `${jolt.toFixed(1)} m/s in one step`);
  check(`${name}: he rolls over evenly`, turn < 1300 && turn > 200, `${turn.toFixed(0)} deg/s at most`);
  check(`${name}: he is round as he lands, and faces the way he goes`, land.every((i) => { const r = R[Math.min(R.length - 1, i + Math.round(hz * 0.08))]; return Math.abs(Math.abs(r.up.y) - 1) < 0.05 && r.nose.x * way > 0.9; }), land.map((i) => R[i]?.up.y.toFixed(2)).join());
  check(`${name}: his face is seen on the way round`, face > 0.8, face.toFixed(2)); w.dispose();
}
// ---- the rim of a bent planet
for (const type of ['land_arch', 'land_tunnel', 'land_half_pipe']) for (const sides of ['stepped', 'covered']) {
  const [sx, sy, sz] = registry.getDef(type).size, w = await makeWorld({ version: 1, name: 't', settings: { killY: -60 }, parts: [part('a', type, [0, 20, 0], { planet: true, reach: 6, sides }), part('s', 'start', [0, 60, 0])] }), p = w.player, ray = new THREE.Raycaster(), off = [];
  const o = w.entities.find((x) => x.part?.id === 'a').object3D; o.updateMatrixWorld(true);
  for (const y of [0.3, 0.7]) for (const side of [-1, 1]) for (const x of [-0.9, 0.5]) {
    p.gravityFrame = null; p._gravityField = null; p.pos.set(x * sx / 2, 20 + y * sy, side * (sz / 2 + 1.5)); p.vel.set(0, 0, 0); p._apiMoved = true; p.grounded = false; for (let t = 0; t < 80; t++) w.update(1 / 60);
    if (!p.grounded || !p.gravityFrame) continue; const u = new V(0, 1, 0).applyQuaternion(p.gravityFrame.q); if (Math.abs(u.z) < 0.8) continue;
    ray.set(p.pos.clone().addScaledVector(u, 0.6), u.clone().negate()); const h = ray.intersectObject(o, true).find((q) => q.object.name !== 'grass-blades'); off.push(h ? h.distance - 0.6 : 9);
  }
  check(`${type}, ${sides}: on its rim he stands on what is drawn`, off.length >= 3 && off.every((v) => Math.abs(v) < 0.04), off.map((v) => v.toFixed(3)).join(' ')); w.dispose();
}
console.log(bad ? `${bad} failed` : 'all ok'); assert.equal(bad, 0);
