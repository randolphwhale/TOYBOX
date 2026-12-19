// Headless tests for stream A's CollisionWorld.moveBody. Run: node dev/A/collision.test.mjs
import * as THREE from 'three';
import { CollisionWorld } from '../../src/collision/CollisionWorld.js';
import { box, ramp, surface, arcBridge, cyl, sensor, poly, sphere, sphereVolume, capsuleVolume, polyVolume, volume, climbVolume } from '../../src/collision/shapes.js';
import { MASK } from '../../src/core/constants.js';

const DT = 1 / 100, G = 62, TERM = 32;
let fails = 0, passes = 0;
const ok = (cond, name, info = '') => { if (cond) { passes++; console.log('  PASS', name, info); } else { fails++; console.log('  FAIL', name, info); } };
const f2 = (v) => v.toFixed(3);
const mkBody = (x, y, z, o = {}) => ({ pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(), radius: 0.4, height: 1.6, stepHeight: 0.35, snap: 0.35, grounded: false, ...o });
// one controller-like step: gravity, horizontal wish velocity, then moveBody
function step(w, b, wish = null, dt = DT) {
  if (!b.grounded || b.vel.y > 0) b.vel.y = Math.max(-TERM, b.vel.y - G * dt); else b.vel.y = -1; // grounded: small push down
  if (wish) { b.vel.x = wish[0]; b.vel.z = wish[1]; }
  w.moveBody(b, dt);
}
const mover = (x, y, z, yaw = 0) => ({ pos: new THREE.Vector3(x, y, z), yaw, scale: new THREE.Vector3(1, 1, 1), colliders: [] });
// World-style velocity derivation for a moved owner
function syncOwner(w, o, prev, dt) {
  for (const c of o.colliders) { w.refresh(c); c.vel.set((o.pos.x - prev.x) / dt, (o.pos.y - prev.y) / dt, (o.pos.z - prev.z) / dt); c.angVel = (o.yaw - prev.yaw) / dt; }
  prev.x = o.pos.x; prev.y = o.pos.y; prev.z = o.pos.z; prev.yaw = o.yaw;
}
const ground = (w, y = 0) => w.add(box(200, 1, 200, [0, y - 1, 0]));

console.log('1. fall onto a box');
{ const w = new CollisionWorld(); w.add(box(4, 1, 4)); const b = mkBody(0, 6, 0);
  for (let i = 0; i < 200; i++) step(w, b);
  ok(b.grounded && Math.abs(b.pos.y - 1) < 1e-3, 'lands on top y=1', 'y=' + f2(b.pos.y)); }

console.log('2. thin 0.25 m platforms at terminal fall speed (32 m/s), many offsets and dts');
{ let worst = 0, all = true;
  for (const dt of [1 / 100, 1 / 60, 1 / 30]) for (let k = 0; k < 40; k++) {
    const w = new CollisionWorld(); const py = 5 + k * 0.173; w.add(box(3, 0.25, 3, [0, py, 0]));
    const b = mkBody(((k * 0.37) % 1.8) - 0.9, py + 60, 0); b.vel.y = -TERM;
    for (let i = 0; i < 400; i++) { b.vel.y = -TERM; w.moveBody(b, dt); if (b.grounded) break; }
    const top = py + 0.25; worst = Math.max(worst, Math.abs(b.pos.y - top)); if (!b.grounded || Math.abs(b.pos.y - top) > 1e-3) all = false;
  }
  ok(all, 'never tunnels', 'max err ' + worst.toExponential(2)); }
{ // standing on platform edge, ledge forgiveness: centre 0.2 m outside edge still supported (0.6 r = 0.24)
  const w = new CollisionWorld(); w.add(box(2, 0.25, 2, [0, 2, 0])); const b = mkBody(1.2, 2.25, 0); b.grounded = true;
  for (let i = 0; i < 30; i++) step(w, b);
  ok(b.grounded && Math.abs(b.pos.y - 2.25) < 1e-3, 'ledge forgiveness 0.2 m past edge', 'y=' + f2(b.pos.y));
  const b2 = mkBody(1.35, 2.25, 0); b2.grounded = true; for (let i = 0; i < 30; i++) step(w, b2);
  ok(!b2.grounded && b2.pos.y < 2.2, 'falls when 0.35 m past edge (pushed off)', 'x=' + f2(b2.pos.x) + ' y=' + f2(b2.pos.y)); }

console.log('3. walk up a ramp (2 m over 8 m) and over the top');
{ const w = new CollisionWorld(); ground(w); w.add(ramp(4, 2, 8, [0, 0, 0])); w.add(box(4, 2, 4, [0, 0, 6]));
  const b = mkBody(0, 0, -7); b.grounded = true; let maxY = 0, airborneOnRamp = 0;
  for (let i = 0; i < 300 && b.pos.z < 6; i++) { step(w, b, [0, 6]); maxY = Math.max(maxY, b.pos.y); if (b.pos.z > -3.5 && b.pos.z < 3.5 && !b.grounded) airborneOnRamp++; }
  ok(Math.abs(b.pos.y - 2) < 1e-3 && b.pos.z >= 6, 'reaches top plateau y=2', 'pos=' + f2(b.pos.z) + ',' + f2(b.pos.y));
  ok(airborneOnRamp === 0, 'stays grounded on the slope'); 
  const nb = mkBody(0, 1.0, 0); nb.grounded = true; w.moveBody(nb, DT); ok(nb.groundNormal.z < -0.2 && nb.groundNormal.y > 0.9, 'ramp groundNormal tilts', `n=(${f2(nb.groundNormal.x)},${f2(nb.groundNormal.y)},${f2(nb.groundNormal.z)})`);
  // walking back down keeps ground contact (snap)
  let air = 0; for (let i = 0; i < 300; i++) { step(w, b, [0, -6]); if (b.pos.z > -3.5 && b.pos.z < 3.5 && !b.grounded) air++; }
  ok(air === 0 && Math.abs(b.pos.y) < 1e-3, 'walks down with ground snap', 'air steps ' + air); }

console.log('4. step onto a 0.3 m ledge; 0.5 m ledge blocks');
{ const w = new CollisionWorld(); ground(w); w.add(box(4, 0.3, 4, [0, 0, 4]));
  const b = mkBody(0, 0, 0); b.grounded = true;
  for (let i = 0; i < 100; i++) step(w, b, [0, 5]);
  ok(Math.abs(b.pos.y - 0.3) < 1e-3 && b.grounded, 'stepped up to 0.3', 'y=' + f2(b.pos.y) + ' z=' + f2(b.pos.z)); }
{ const w = new CollisionWorld(); ground(w); w.add(box(4, 0.5, 4, [0, 0, 4]));
  const b = mkBody(0, 0, 0); b.grounded = true;
  for (let i = 0; i < 100; i++) step(w, b, [0, 5]);
  ok(Math.abs(b.pos.y) < 1e-3 && Math.abs(b.pos.z - (2 - 0.4)) < 0.01, 'blocked by 0.5 ledge', 'z=' + f2(b.pos.z)); }

console.log('5. wall blocks, wall normal reported, slide along');
{ const w = new CollisionWorld(); ground(w); w.add(box(6, 3, 1, [0, 0, 3]));
  const b = mkBody(0, 0, 0); b.grounded = true; let wn = null;
  for (let i = 0; i < 100; i++) { step(w, b, [2, 6]); if (b.wallNormal) wn = b.wallNormal.clone(); }
  ok(Math.abs(b.pos.z - (2.5 - 0.4)) < 0.01, 'stopped at wall', 'z=' + f2(b.pos.z));
  ok(wn && wn.z < -0.99, 'wallNormal -Z', wn ? `(${f2(wn.x)},${f2(wn.z)})` : 'none');
  ok(b.pos.x > 1.9, 'slides along the wall', 'x=' + f2(b.pos.x)); }
{ // rotated wall at 45 degrees and a cylinder pillar
  const w = new CollisionWorld(); ground(w); const o = mover(0, 0, 3, Math.PI / 4); w.add(box(60, 3, 0.25, [0, 0, 0]), o);
  const b = mkBody(0, 0, 0); b.grounded = true; for (let i = 0; i < 200; i++) step(w, b, [0, 8]);
  const l = (b.pos.z - 3) * Math.cos(Math.PI / 4) + (b.pos.x) * Math.sin(Math.PI / 4);
  ok(Math.abs(l + 0.125 + 0.4) < 0.02, 'thin rotated wall: no tunnelling at 8 m/s', 'dist=' + f2(l));
  const w2 = new CollisionWorld(); ground(w2); w2.add(cyl(1, 3, [0, 0, 3])); const b2 = mkBody(0.01, 0, 0); b2.grounded = true;
  for (let i = 0; i < 200; i++) step(w2, b2, [0, 5]);
  ok(Math.hypot(b2.pos.x, b2.pos.z - 3) >= 1.399, 'cylinder pillar pushes out', 'd=' + f2(Math.hypot(b2.pos.x, b2.pos.z - 3))); }

console.log('6. ceiling');
{ const w = new CollisionWorld(); ground(w); w.add(box(4, 0.5, 4, [0, 3, 0]));
  const b = mkBody(0, 0, 0); b.grounded = true; b.vel.y = 14; b.grounded = false; let hit = false;
  for (let i = 0; i < 100; i++) { step(w, b); if (b.hitCeiling) hit = true; if (b.pos.y + 1.6 > 3.001) break; }
  ok(hit && b.pos.y + 1.6 <= 3.001, 'head stops at underside', 'head=' + f2(b.pos.y + 1.6)); }

console.log('7. moving platform carry (linear)');
{ const w = new CollisionWorld(); const o = mover(0, 2, 0); w.add(box(3, 0.25, 3), o); const prev = { x: 0, y: 2, z: 0, yaw: 0 };
  const b = mkBody(0.5, 2.25, 0.5); b.grounded = true; w.moveBody(b, DT); let t = 0, maxErr = 0, lost = 0;
  for (let i = 0; i < 400; i++) { t += DT; o.pos.set(Math.sin(t * 1.5) * 6, 2 + Math.sin(t * 2) * 1.5, Math.cos(t) * 2 - 2); syncOwner(w, o, prev, DT); step(w, b); if (!b.grounded) lost++;
    maxErr = Math.max(maxErr, Math.hypot(b.pos.x - o.pos.x - 0.5, b.pos.z - o.pos.z - 2.5 + 0 * 1)); }
  const rel = [b.pos.x - o.pos.x, b.pos.y - (o.pos.y + 0.25), b.pos.z - o.pos.z];
  ok(lost === 0, 'stays grounded on platform moving in xyz', 'lost=' + lost);
  ok(Math.abs(rel[0] - 0.5) < 0.02 && Math.abs(rel[2] - 0.5) < 0.02 && Math.abs(rel[1]) < 1e-3, 'keeps relative position', rel.map(f2).join(',')); }

console.log('8. rotating platform carry');
{ const w = new CollisionWorld(); const o = mover(0, 1, 0, 0); w.add(cyl(4, 0.5), o); const prev = { x: 0, y: 1, z: 0, yaw: 0 };
  const b = mkBody(3, 1.5, 0); b.grounded = true; let yawAcc = 0, lost = 0;
  for (let i = 0; i < 157; i++) { o.yaw += 1 * DT; syncOwner(w, o, prev, DT); step(w, b); yawAcc += b.carryYaw; if (!b.grounded) lost++; }
  const ang = Math.atan2(b.pos.x, b.pos.z); // three.js yaw convention: +yaw rotates +X toward -Z
  ok(lost === 0 && Math.abs(Math.hypot(b.pos.x, b.pos.z) - 3) < 0.02, 'stays at radius 3', 'r=' + f2(Math.hypot(b.pos.x, b.pos.z)));
  ok(Math.abs(b.pos.z + 3) < 0.05 && Math.abs(b.pos.x) < 0.05, 'rotated 90deg with platform (+X -> -Z)', `pos=(${f2(b.pos.x)},${f2(b.pos.z)}) carryYaw=${f2(yawAcc)}`);
  // rotating bar platform (box) with rider walking toward the pivot
  const w2 = new CollisionWorld(); const o2 = mover(10, 0, 0, 0); w2.add(box(8, 0.5, 1.5), o2); const pr2 = { x: 10, y: 0, z: 0, yaw: 0 };
  const b2 = mkBody(13, 0.5, 0); b2.grounded = true; let lost2 = 0;
  for (let i = 0; i < 300; i++) { o2.yaw += 0.8 * DT; syncOwner(w2, o2, pr2, DT); step(w2, b2); if (!b2.grounded) lost2++; }
  ok(lost2 === 0 && Math.abs(Math.hypot(b2.pos.x - 10, b2.pos.z) - 3) < 0.05, 'stays on rotating bar', 'r=' + f2(Math.hypot(b2.pos.x - 10, b2.pos.z)) + ' lost=' + lost2); }

console.log('9. one-way platform');
{ const w = new CollisionWorld(); ground(w); w.add(box(4, 0.25, 4, [0, 3, 0], { oneWay: true }));
  const b = mkBody(0, 0, 0); b.grounded = false; b.vel.y = 22; let maxY = 0, blocked = false;
  for (let i = 0; i < 200; i++) { const vy = b.vel.y; step(w, b); maxY = Math.max(maxY, b.pos.y); if (b.hitCeiling && vy > 0) blocked = true; }
  ok(!blocked && maxY > 3.25, 'passes through from below', 'maxY=' + f2(maxY));
  ok(b.grounded && Math.abs(b.pos.y - 3.25) < 1e-3, 'lands on it from above', 'y=' + f2(b.pos.y));
  const b2 = mkBody(-4, 0, 0); b2.grounded = true; for (let i = 0; i < 150; i++) step(w, b2, [5, 0]);
  ok(b2.pos.x > 3 && Math.abs(b2.pos.y) < 1e-3, 'walks underneath / no side block'); }

console.log('10. steep slope (60deg) cannot be walked up; reported steep');
{ const w = new CollisionWorld(); ground(w); w.add(ramp(4, 3.46, 2, [0, 0, 3]));
  const b = mkBody(0, 0, 0); b.grounded = true; for (let i = 0; i < 200; i++) step(w, b, [0, 6]);
  ok(b.pos.y < 0.4, 'blocked low on steep slope', 'y=' + f2(b.pos.y) + ' z=' + f2(b.pos.z));
  const b2 = mkBody(0, 6, 3); for (let i = 0; i < 100; i++) step(w, b2);
  ok(b2.grounded && b2.steep, 'landing on it reports steep', 'ny=' + f2(b2.groundNormal.y)); }

console.log('11. arch bridge: walk over it and under it');
{ const w = new CollisionWorld(); ground(w); w.add(arcBridge(3, 3, 10, 0.5, [0, 0, 0]));
  const b = mkBody(0, 0, -7); b.grounded = true; let maxY = 0; for (let i = 0; i < 300; i++) { step(w, b, [0, 5]); maxY = Math.max(maxY, b.pos.y); }
  ok(maxY > 2.95 && b.pos.z > 6, 'walks over the arch', 'maxY=' + f2(maxY));
  const b2 = mkBody(-5, 0, 0); b2.grounded = true; for (let i = 0; i < 300; i++) step(w, b2, [5, 0]);
  ok(b2.pos.x > 5 && Math.abs(b2.pos.y) < 1e-3, 'walks underneath the middle (2.5 m clearance)', 'x=' + f2(b2.pos.x)); }

console.log('12. sensors / water / hazards / queries');
{ const w = new CollisionWorld(); ground(w); const s = w.add(sensor(1, 1, 1, [2, 0, 0])); const wa = w.add(box(6, 2, 6, [0, -2, 150], { water: true, solid: false }));
  const lava = w.add(box(2, 0.5, 2, [-3, 0, 0], { hazard: 'lava' }));
  const b = mkBody(2, 0, 0); b.grounded = true; w.moveBody(b, DT); ok(b.overlaps.includes(s), 'sensor overlap reported');
  const b2 = mkBody(0, -1, 150); w.moveBody(b2, DT); ok(b2.water && Math.abs(b2.water.surfaceY) < 1e-6, 'water reported with surfaceY');
  const b3 = mkBody(-3, 0.6, 0); for (let i = 0; i < 10; i++) step(w, b3); ok(b3.groundCollider === lava, 'standing on solid hazard -> groundCollider has hazard flag');
  const g = w.groundAt(0, 0, 10, 50); ok(g && Math.abs(g.y) < 1e-6, 'groundAt');
  const r = w.raycast(new THREE.Vector3(-10, 0.25, 0), new THREE.Vector3(1, 0, 0), 20); ok(r && r.collider === lava && Math.abs(r.dist - 6) < 1e-6 && r.normal.x < -0.99, 'raycast box side', r ? f2(r.dist) : 'miss');
  const w3 = new CollisionWorld(); w3.add(ramp(4, 2, 8)); const r2 = w3.raycast(new THREE.Vector3(0, 10, 0), new THREE.Vector3(0, -1, 0), 20);
  ok(r2 && Math.abs(r2.point.y - 1) < 1e-3 && r2.normal.z < -0.2, 'raycast surface top', r2 ? f2(r2.point.y) : 'miss');
  ok(w.overlapCylinder(new THREE.Vector3(2, 0, 0), 0.4, 1.6).includes(s), 'overlapCylinder');
  ok(w.waterAt(new THREE.Vector3(1, -0.5, 151))?.surfaceY === 0, 'waterAt'); }

console.log('13. perf: 600 static parts, 60 bodies, 100 substeps');
{ const w = new CollisionWorld(); ground(w);
  for (let i = 0; i < 600; i++) w.add(box(1 + (i % 3), 0.5 + (i % 4) * 0.5, 2, [((i * 7.3) % 100) - 50, 0, ((i * 13.1) % 100) - 50]));
  const bodies = []; for (let i = 0; i < 60; i++) { const b = mkBody(((i * 3.3) % 90) - 45, 0, ((i * 5.7) % 90) - 45); b.grounded = true; bodies.push(b); }
  const t0 = performance.now();
  for (let s = 0; s < 100; s++) for (const b of bodies) step(w, b, [Math.sin(s * 0.1 + b.pos.x) * 8, Math.cos(s * 0.07) * 8]);
  const ms = performance.now() - t0; ok(ms < 100, '6000 moveBody calls', ms.toFixed(1) + ' ms (' + (ms / 6000 * 1000).toFixed(1) + ' us each)'); }


console.log('14. extra: quarter pipe, pushing wall, fast elevator, rising platform catches a falling body');
{ const { quarterPipe } = await import('../../src/collision/shapes.js');
  const w = new CollisionWorld(); ground(w); w.add(quarterPipe(4, 3, 4, [0, 0, 3]));
  const b = mkBody(0, 0, 0); b.grounded = true; let maxY = 0; for (let i = 0; i < 300; i++) { step(w, b, [0, 8]); maxY = Math.max(maxY, b.pos.y); }
  ok(maxY < 1.6 && b.pos.z < 5 - 0.39, 'cannot walk up the vertical part of a quarter pipe', 'maxY=' + f2(maxY) + ' z=' + f2(b.pos.z)); }
{ const w = new CollisionWorld(); ground(w); const o = mover(0, 0, 2); w.add(box(4, 2, 1), o); const prev = { x: 0, y: 0, z: 2, yaw: 0 };
  const b = mkBody(0, 0, 0); b.grounded = true; for (let i = 0; i < 100; i++) { o.pos.z -= 0.04; syncOwner(w, o, prev, DT); step(w, b); }
  ok(b.pos.z <= o.pos.z - 0.5 - 0.4 + 0.01, 'moving wall pushes the body', 'gap=' + f2(o.pos.z - 0.5 - b.pos.z)); }
{ const w = new CollisionWorld(); const o = mover(0, 20, 0); w.add(box(3, 0.25, 3), o); const prev = { x: 0, y: 20, z: 0, yaw: 0 };
  const b = mkBody(0, 20.25, 0); b.grounded = true; w.moveBody(b, DT); let lost = 0;
  for (let i = 0; i < 100; i++) { o.pos.y -= 0.12; syncOwner(w, o, prev, DT); step(w, b); if (!b.grounded) lost++; }
  ok(lost === 0 && Math.abs(b.pos.y - (o.pos.y + 0.25)) < 1e-3, 'rides an elevator going down at 12 m/s', 'lost=' + lost); }
{ const w = new CollisionWorld(); const o = mover(0, 0, 0); w.add(box(3, 0.25, 3), o); const prev = { x: 0, y: 0, z: 0, yaw: 0 };
  const b = mkBody(0, 3, 0); let landed = false; for (let i = 0; i < 100; i++) { o.pos.y += 0.05; syncOwner(w, o, prev, DT); step(w, b); if (b.grounded) landed = true; }
  ok(landed && Math.abs(b.pos.y - (o.pos.y + 0.25)) < 1e-3, 'rising platform catches a falling body', 'y=' + f2(b.pos.y)); }
{ const w = new CollisionWorld(); ground(w); w.add(box(2, 0.25, 2, [0, 1.5, 0])); w.add(box(2, 0.25, 2, [3, 0, 0]));
  const a = mkBody(-3, 0, 0, { radius: 0.3, height: 0.8, stepHeight: 0.3 }); a.grounded = true; for (let i = 0; i < 200; i++) step(w, a, [3, 0]);
  ok(Math.abs(a.pos.y - 0.25) < 1e-3 || a.pos.x > 4, 'small actor walks under a 1.5 m platform and steps onto a 0.25 slab', 'pos=' + f2(a.pos.x) + ',' + f2(a.pos.y)); }

// ---------------------------------------------------------------- v3 (Collision stream V1-04)
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const polyDist = (c, x, z) => { const l = c.toLocal(x, z, [0, 0]); return c.footprintSD(l[0], l[1], [0, 0]); };
const L_SHAPE = [[-3, -3], [3, -3], [3, -1], [-1, -1], [-1, 3], [-3, 3]]; // concave L, 6 x 6

console.log('15. solid poly prism: tops, sides, concave corners, rotation + scale, raycasts');
{ const w = new CollisionWorld(); ground(w); const c = w.add(poly(L_SHAPE, 1.5));
  const b = mkBody(-2, 5, 2); for (let i = 0; i < 200; i++) step(w, b);
  ok(b.grounded && b.groundCollider === c && Math.abs(b.pos.y - 1.5) < 1e-3, 'lands on the flat poly top', 'y=' + f2(b.pos.y));
  const b2 = mkBody(1, 5, 1); for (let i = 0; i < 200; i++) step(w, b2);
  ok(Math.abs(b2.pos.y) < 1e-3, 'falls through the notch of the L (not on top)', 'y=' + f2(b2.pos.y));
  // walk into the inside corner of the notch from many directions: never penetrates
  let worst = 9;
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2, bb = mkBody(1.5 + Math.cos(a) * 1.2, 0, 1.5 + Math.sin(a) * 1.2); bb.grounded = true;
    for (let i = 0; i < 160; i++) { step(w, bb, [-4 + Math.sin(i * 0.13) * 2, -4 + Math.cos(i * 0.11) * 2]); worst = Math.min(worst, polyDist(c, bb.pos.x, bb.pos.z)); }
  }
  ok(worst > 0.4 - 2e-3, 'inside corner: body edge never enters the poly (24 approaches)', 'min clearance ' + f2(worst));
  // wall normal on a straight side
  const bw = mkBody(-2, 0, 5); bw.grounded = true; for (let i = 0; i < 60; i++) step(w, bw, [0, -5]);
  ok(bw.wallCollider === c && bw.wallNormal.z > 0.99 && Math.abs(bw.pos.z - 3.4) < 2e-3, 'side wall normal + stop distance', 'z=' + f2(bw.pos.z));
  // sliding along a side keeps speed (no sticky corners on straight edges)
  const bs = mkBody(-2.8, 0, 3.39); bs.grounded = true; for (let i = 0; i < 60; i++) step(w, bs, [5, -1]);
  ok(bs.pos.x > -0.6, 'slides along the side', 'x=' + f2(bs.pos.x));
  // steps: 0.3 m poly is stepped onto, 0.5 m blocks
  const w2 = new CollisionWorld(); ground(w2); w2.add(poly([[-2, 2], [2, 2], [0, 5]], 0.3)); w2.add(poly([[-2, -2], [0, -5], [2, -2]], 0.5));
  const up = mkBody(0, 0, 0); up.grounded = true; for (let i = 0; i < 100; i++) step(w2, up, [0, 4]);
  const blk = mkBody(0, 0, 0); blk.grounded = true; for (let i = 0; i < 100; i++) step(w2, blk, [0, -4]);
  ok(Math.abs(up.pos.y - 0.3) < 1e-3 && blk.pos.z > -2 + 0.1 && Math.abs(blk.pos.y) < 1e-3, 'steps onto 0.3 m poly, blocked by 0.5 m', `up ${f2(up.pos.y)} blk z ${f2(blk.pos.z)}`);
  // rotated + scaled: owner yaw 90 deg, scale (2,3,0.5)
  const w3 = new CollisionWorld(); const o = mover(10, 0, 0, Math.PI / 2); o.scale.set(2, 3, 0.5); const rc = w3.add(poly(L_SHAPE, 1), o);
  ok(Math.abs(rc.maxY - 3) < 1e-9 && Math.abs((rc.maxX - rc.minX) - 3) < 1e-6 && Math.abs((rc.maxZ - rc.minZ) - 12) < 1e-6, 'rotated / scaled AABB exact', `${f2(rc.maxX - rc.minX)} x ${f2(rc.maxZ - rc.minZ)}`);
  const rr = w3.raycast(V(10, 10, -4), V(0, -1, 0), 20); // local (x=+4/2=2? ) -> check against containsPoint
  ok(!!rr === rc.contains(10, -4) && (!rr || Math.abs(rr.point.y - 3) < 1e-6), 'raycast top agrees with contains()');
  const rs = w.raycast(V(-2, 0.5, 10), V(0, 0, -1), 20); ok(rs && rs.collider === c && Math.abs(rs.dist - 7) < 1e-6 && rs.normal.z > 0.99, 'raycast side hit + normal', rs ? f2(rs.dist) : 'miss');
  const rn = w.raycast(V(2, 0.5, 2), V(-1, 0, -0.5), 20); ok(rn && rn.collider === c && Math.abs(rn.point.x - -1) < 1e-6 && rn.normal.x > 0.99, 'raycast into the notch hits the inner side', rn ? `${f2(rn.point.x)},${f2(rn.point.z)}` : 'miss');
  const ri = w.raycast(V(-2, 0.5, 2), V(1, 0, 0), 20); ok(!ri || ri.collider !== c, 'ray starting inside is ignored');
  // fuzz: rays vs brute-force sampling of containsPoint
  let bad = 0; for (let k = 0; k < 300; k++) {
    const ox = Math.sin(k * 1.7) * 8, oz = Math.cos(k * 2.3) * 8, oy = 0.2 + (k % 7) * 0.4, dx = -ox + Math.sin(k) * 2, dz = -oz + Math.cos(k * 3) * 2, dy = (k % 5 - 2) * 0.3;
    const L = Math.hypot(dx, dy, dz), h = c.raycast(ox, oy, oz, dx / L, dy / L, dz / L, 20, new THREE.Vector3());
    let tb = -1; for (let t = 0; t <= 20; t += 0.002) if (c.containsPoint(ox + dx / L * t, oy + dy / L * t, oz + dz / L * t)) { tb = t; break; }
    if (c.containsPoint(ox, oy, oz)) continue;
    if ((h < 0) !== (tb < 0) || (h >= 0 && Math.abs(h - tb) > 0.003)) bad++;
  }
  ok(bad === 0, 'poly raycast fuzz agrees with sampling (300 rays)', 'bad ' + bad);
  // degenerate input never throws; falls back to a box over its bounds
  let threw = false, dg = null; try { dg = new CollisionWorld().add(poly([[0, 0], [2, 0], [2, 0]], 1)); } catch (e) { threw = true; }
  ok(!threw && dg.shape === 'box', 'degenerate poly -> box fallback');
  // spawned inside a tall poly: pushed out sideways through the nearest edge
  const w4 = new CollisionWorld(); ground(w4); const tall = w4.add(poly(L_SHAPE, 6)); const bi = mkBody(-2.6, 0, 0); bi.grounded = true; step(w4, bi);
  ok(polyDist(tall, bi.pos.x, bi.pos.z) > 0.39 && bi.pos.x < -3.3, 'embedded body pushed out of a tall poly', 'x=' + f2(bi.pos.x));
  // moving poly platform carries a rider
  const w5 = new CollisionWorld(); const om = mover(0, 2, 0); w5.add(poly([[-2, -2], [2, -2], [2, 2], [-2, 2], [-3, 0]], 0.5), om); const pv = { x: 0, y: 2, z: 0, yaw: 0 };
  const rd = mkBody(0, 2.5, 0); rd.grounded = true; for (let i = 0; i < 100; i++) { om.pos.x += 0.03; om.yaw += 0.01; syncOwner(w5, om, pv, DT); step(w5, rd); }
  ok(rd.grounded && Math.abs(rd.pos.x - om.pos.x) < 0.05 && Math.abs(rd.pos.y - 2.5) < 1e-3, 'moving + spinning poly carries its rider', `dx ${f2(rd.pos.x - om.pos.x)}`); }

console.log('15b. poly fuzz: random concave stars, rotated / scaled, 40 bodies wandering for 600 substeps');
{ const w = new CollisionWorld(); ground(w); const ps = [];
  for (let i = 0; i < 14; i++) {
    const n = 5 + (i % 6), pts = []; for (let k = 0; k < 2 * n; k++) { const a = (k / (2 * n)) * Math.PI * 2, rad = k % 2 ? 1.2 + (i % 3) * 0.4 : 3 + (i % 4) * 0.5; pts.push([Math.cos(a) * rad, Math.sin(a) * rad]); }
    const o = mover(((i % 5) - 2) * 12, 0, (Math.floor(i / 5) - 1) * 12, i * 0.7); o.scale.set(0.8 + (i % 3) * 0.3, 1, 1.2 - (i % 2) * 0.3);
    ps.push(w.add(poly(pts, 3), o));
  }
  const bodies = []; for (let i = 0; i < 40; i++) { const b = mkBody(((i * 7.7) % 60) - 30, 0, ((i * 4.3) % 36) - 18); b.grounded = true; bodies.push(b); }
  let worst = 9, nan = 0, aboveTop = 0;
  for (let s = 0; s < 600; s++) for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i], a = s * 0.02 + i; step(w, b, [Math.cos(a) * 7, Math.sin(a * 1.3) * 7]);
    if (!Number.isFinite(b.pos.x + b.pos.y + b.pos.z)) nan++;
    if (b.pos.y > 0.01) { aboveTop++; continue; } // popped on top (spawned inside): not a side contact
    if (s < 2) continue; // spawned overlapping: resolved over the first substep
    for (const c of ps) { const dd = polyDist(c, b.pos.x, b.pos.z); if (dd < worst) { worst = dd; if (process.env.DBG && dd < 0.37) console.log('pen', s, i, c.id, dd.toFixed(3), b.pos.x.toFixed(2), b.pos.z.toFixed(2), 'edge', c._edge); } }
  }
  ok(nan === 0 && worst > 0.4 - 0.02, 'never penetrates a star poly by more than 2 cm', 'min clearance ' + f2(worst) + ', on top ' + aboveTop); }

console.log('16. non-solid volumes: sphere / capsule / poly / box / cylinder water, blobs, currents, mover velocity');
{ const w = new CollisionWorld(); ground(w);
  const blob = w.add(sphereVolume(3, [0, 4, 0], { water: true, waterMode: 'blob' })); // centre y = 7
  const under = mkBody(0, 2.6, 0); w.moveBody(under, DT); // head at 4.2 pokes into the blob bottom (4)
  ok(under.overlaps.includes(blob) && !under.water, 'head poking into a floating blob from below is not swimming');
  const inb = mkBody(0, 6.2, 0); w.moveBody(inb, DT);
  ok(inb.water && inb.water.mode === 'blob' && inb.water.inside && Math.abs(inb.water.surfaceY - 10) < 1e-6, 'inside the blob: mode blob, fully submerged, surface = blob top', inb.water ? f2(inb.water.surfaceY) : 'none');
  const side = mkBody(2.2, 6.2, 0); w.moveBody(side, DT); const en = side.water?.exitNormal;
  ok(en && en.x > 0.9 && Math.abs(en.y) < 0.2, 'exitNormal points out through the nearest blob side', en ? `${f2(en.x)},${f2(en.y)},${f2(en.z)}` : 'none');
  const top = mkBody(0, 9.0, 0); w.moveBody(top, DT); ok(top.water && !top.water.inside && top.water.exitNormal.y > 0.9 && top.water.frac > 0.5 && top.water.frac < 0.7, 'near the top: partly wet, exit upward', top.water ? 'frac ' + f2(top.water.frac) : 'none');
  const beside = mkBody(3.3, 7, 0); w.moveBody(beside, DT); ok(!beside.water && beside.overlaps.includes(blob), 'grazing the blob side: overlap but not in water');
  const far = mkBody(3.9, 4.0, 3.9); w.moveBody(far, DT); ok(!far.overlaps.includes(blob), 'outside the sphere but inside its bounding box: no overlap');
  ok(w.waterAt(V(0, 7, 0))?.mode === 'blob' && !w.waterAt(V(0, 11.5, 0)) && w.waterAt(V(0, 10.5, 0)), 'waterAt: blob point + floater tolerance');
  // ellipsoid via owner scale
  const oe = mover(30, 0, 0); oe.scale.set(2, 1, 1); const el = w.add(sphereVolume(2, [0, 0, 0], { water: true, waterMode: 'blob' }), oe);
  ok(el.containsPoint(33.5, 2, 0) && !el.containsPoint(30, 2, 2.5) && Math.abs(el.sdf(34.5, 2, 0) - 0.5) < 0.3, 'scaled sphere = ellipsoid');
  // horizontal capsule tube along x
  const tube = w.add(capsuleVolume(1.5, 10, 'x', [0, 1, 20], { water: true, waterMode: 'blob' })); // centre y 2.5, segment x -3.5..3.5
  ok(tube.containsPoint(4.5, 2.5, 20) && !tube.containsPoint(4.5, 2.5, 21.2) && Math.abs(tube.worldTop(0, 20) - 4) < 1e-6 && Math.abs(tube.sdf(0, 6, 20) - 2) < 1e-6, 'capsule tube: caps, top, exact distance');
  const vc = w.add(capsuleVolume(1, 6, 'y', [0, 0, 40], { sensor: true }));
  ok(vc.containsPoint(0, 5.5, 40) && !vc.containsPoint(0.9, 5.9, 40) && Math.abs(vc.sdf(3, 3, 40) - 2) < 1e-6, 'vertical capsule');
  // poly lake: surface + inside test follow the polygon
  const wl = new CollisionWorld(); const lake = wl.add(polyVolume(L_SHAPE, 2, [60, -2, 0], { water: true }));
  const sw = mkBody(58, -1.5, 2); wl.moveBody(sw, DT); const dry = mkBody(61.5, -1.5, 1.5); wl.moveBody(dry, DT);
  ok(sw.water && sw.water.collider === lake && sw.water.mode === 'pool' && Math.abs(sw.water.surfaceY) < 1e-6 && sw.water.exitNormal.y === 1, 'poly lake: pool water with flat surface');
  ok(!dry.water, 'poly lake: the notch is dry');
  // currents rotate with the part; mover velocity (linear + spin) and flags.vel reach body.water.vel
  const om = mover(100, 0, 0, Math.PI / 2); const cur = w.add(volume({ shape: 'cylinder', size: [6, 3, 6] }, { water: true, current: [0, 0, 2], vel: [1, 0, 0] }), om);
  const pv = { x: 100, y: 0, z: 0, yaw: Math.PI / 2 }; om.pos.z += 0.05; om.yaw += 0.01; syncOwner(w, om, pv, DT);
  const sc = mkBody(102, 0.5, 0); w.moveBody(sc, DT); const wc = sc.water;
  ok(wc && Math.abs(wc.current.x - 2) < 1e-3 && Math.abs(wc.current.z + 2 * Math.sin(0.01)) < 1e-6, 'current [0,0,2] at yaw 90 -> world +X', wc ? `${f2(wc.current.x)},${f2(wc.current.z)}` : 'none');
  // vel = (0,0,5) linear + spin 1 rad/s at r=(2,0,0) -> (0,0,-2) + flags.vel [1,0,0] rotated -> (cos90, ., -sin90) = (0,0,-1)
  ok(wc && Math.abs(wc.vel.z - (5 - 2 - 1)) < 0.02 && Math.abs(wc.vel.x - -0.06) < 0.005, 'volume velocity = mover + spin + flags.vel', wc ? `${f2(wc.vel.x)},${f2(wc.vel.z)}` : 'none');
  // box + cylinder volumes from volume()
  const bx = w.add(volume({ shape: 'box', size: [2, 2, 2], offset: [0, 0, -30] }, { trigger: 'gate' }));
  ok(bx.solid === false && (bx.mask & MASK.SENSOR) && w.volumesAt(V(0.5, 1, -30), 'trigger')[0] === bx, 'volume() box trigger + volumesAt');
  // enter / leave
  const tb = mkBody(-3, 0, -30); tb.grounded = true; const evs = [];
  for (let i = 0; i < 160; i++) { step(w, tb, [4, 0]); if (tb.entered.includes(bx)) evs.push('enter@' + i); if (tb.left.includes(bx)) evs.push('leave@' + i); }
  ok(evs.length === 2 && evs[0].startsWith('enter') && evs[1].startsWith('leave'), 'trigger enter then leave exactly once', evs.join(' '));
  const t1 = w.add(volume({ shape: 'poly', poly: [[0, 0], [10, 0], [10, 10]], size: [1, 4, 1], offset: [0, 0, 80] }, { territory: 'yard' }));
  ok(w.volumesNamed('territory', 'yard')[0] === t1 && w.volumesNamed('territory', 'nope').length === 0 && t1.containsPoint(8, 1, 82) && !t1.containsPoint(2, 1, 88), 'territory by name + containsPoint');
  ok(w.overlapSphere(V(0, 7, 3.2), 0.5).includes(blob) && !w.overlapSphere(V(0, 7, 3.6), 0.5).includes(blob), 'overlapSphere exact on spheres'); }

console.log('17. climbables, wall flags');
{ const w = new CollisionWorld(); ground(w);
  const wall = w.add(box(4, 6, 1, [0, 0, 3], { climb: 'net' }));
  const b = mkBody(0, 0, 0); b.grounded = true; for (let i = 0; i < 60; i++) step(w, b, [0, 4]);
  ok(b.climb && b.climb.kind === 'net' && b.climb.collider === wall && b.climb.normal.z < -0.99, 'touching a climb wall -> body.climb {kind, normal toward body}');
  const pole = w.add(climbVolume('pole', 0.3, 8, 0.3, [10, 0, 0]));
  const pb = mkBody(10.5, 1, 0); w.moveBody(pb, DT);
  ok(pb.climb && pb.climb.kind === 'pole' && pb.climb.normal.x > 0.99 && pole.flags.camIgnore, 'pole volume: radial normal, camIgnore');
  const lad = w.add(climbVolume('ladder', 1.2, 5, 0.4, [-10, 0, 0])); const lb = mkBody(-10, 1, 0.3); w.moveBody(lb, DT);
  ok(lb.climb && lb.climb.kind === 'ladder' && lb.climb.normal.z > 0.99, 'ladder volume faces climbDir');
  const sl = w.add(box(1, 6, 4, [20, 0, 0], { slick: true })); const sb = mkBody(18, 0, 0); sb.grounded = true; for (let i = 0; i < 60; i++) step(w, sb, [4, 0]);
  ok(sb.wallCollider === sl && sb.wallCollider.flags.slick === true && !sb.climb, 'slick flag on the wall collider');
  // moving climbable: velocity carried
  const om = mover(0, 0, 40); const rope = w.add(climbVolume('rope', 0.2, 6, 0.2, [0, 0, 0]), om); const pv = { x: 0, y: 0, z: 40, yaw: 0 };
  om.pos.x += 0.03; syncOwner(w, om, pv, DT); const rb = mkBody(0.3, 1, 40); w.moveBody(rb, DT);
  ok(rb.climb?.collider === rope && Math.abs(rb.climb.vel.x - 3) < 1e-6, 'rope on a mover: climb.vel', rb.climb ? f2(rb.climb.vel.x) : 'none'); }

console.log('18. sweepSphere (camera probe)');
{ const w = new CollisionWorld(); ground(w); const wall = w.add(box(10, 6, 1, [0, 0, 10]));
  const h = w.sweepSphere(V(0, 2, 0), V(0, 0, 1), 20, 0.3);
  ok(h && h.collider === wall && Math.abs(h.dist - 9.2) < 2e-3 && h.normal.z < -0.99 && Math.abs(h.contact.z - 9.5) < 2e-3, 'hits a wall face at dist - r with normal', h ? f2(h.dist) : 'miss');
  ok(!w.sweepSphere(V(0, 2, 0), V(0, 0, 1), 9.0, 0.3), 'stops short when max < distance');
  const c = w.sweepSphere(V(4.9 + 0.29, 2, 0), V(0, 0, 1), 20, 0.3); ok(c && c.dist > 9.2 && c.dist < 9.5, 'grazing the wall corner hits on the rounded edge', c ? f2(c.dist) : 'miss');
  ok(!w.sweepSphere(V(5.4, 2, 0), V(0, 0, 1), 20, 0.3), 'passes beside the wall');
  const dn = w.sweepSphere(V(0, 10, 10), V(0, -1, 0), 20, 0.5); ok(dn && Math.abs(dn.point.y - 6.5) < 2e-3 && dn.normal.y > 0.99, 'from above onto the top', dn ? f2(dn.point.y) : 'miss');
  // starting against a wall: moving away is free, moving in is a 0-distance hit
  const away = w.sweepSphere(V(0, 2, 9.3), V(0, 0, -1), 5, 0.3); ok(!away, 'starting overlap, moving away: no hit');
  const into = w.sweepSphere(V(0, 2, 9.3), V(0, 0, 1), 5, 0.3); ok(into && into.dist < 0.01 && into.startOverlap, 'starting overlap, moving in: immediate hit');
  // camera options and masks
  w.add(box(2, 0.3, 2, [0, 3, 5], { oneWay: true })); w.add(box(2, 2, 0.5, [0, 1, 3], { camIgnore: true })); w.add(box(4, 3, 4, [0, 0, -6], { water: true, solid: false }));
  const cm = w.sweepSphere(V(0, 2, 0), V(0, 0, 1), 20, 0.3, MASK.SOLID, { camera: true }); ok(cm && cm.collider === wall, 'camera sweep ignores camIgnore + one-way');
  const ns = w.sweepSphere(V(0, 2, 0), V(0, 0, 1), 20, 0.3); ok(ns && ns.dist < 3, 'plain sweep hits the camIgnore box');
  const wm = w.sweepSphere(V(0, 1, 0), V(0, 0, -1), 20, 0.3, MASK.WATER); ok(wm && Math.abs(wm.dist - 3.7) < 2e-3, 'water mask hits the water volume', wm ? f2(wm.dist) : 'miss');
  // poly, ramp surface, sphere solid: after a hit the sphere never overlaps (exact contact), and sampling agrees
  const w2 = new CollisionWorld(); w2.add(poly(L_SHAPE, 2, [0, 0, 0])); w2.add(ramp(4, 2, 6, [10, 0, 0])); w2.add(sphere(1.5, [-10, 0, 0])); w2.add(box(200, 1, 200, [0, -1, 0]));
  let bad = 0, hits = 0;
  for (let k = 0; k < 240; k++) {
    const tx = [0, 10, -10][k % 3], o = V(tx + Math.sin(k * 1.3) * 7, 1 + (k % 5), Math.cos(k * 1.9) * 7), d = V(tx - o.x + Math.sin(k) * 1.5, (k % 3) - 1.5, -o.z + Math.cos(k * 2.1) * 1.5);
    if (w2.overlapSphere(o, 0.31, MASK.SOLID).length) continue;
    const hh = w2.sweepSphere(o, d, 15, 0.3); const dl = d.clone().normalize();
    let tb = -1; for (let t = 0; t <= 15; t += 0.004) { if (w2.overlapSphere(o.clone().addScaledVector(dl, t), 0.3, MASK.SOLID).length) { tb = t; break; } }
    if (hh) hits++;
    if ((!hh) !== (tb < 0) || (hh && Math.abs(hh.dist - tb) > 0.03)) bad++;
  }
  ok(bad <= 2 && hits > 100, 'sweep fuzz vs sampling on poly / ramp / sphere (240 casts)', `bad ${bad}, hits ${hits}`);
  // perf: 5 casts per frame budget
  const t0 = performance.now(); for (let i = 0; i < 2000; i++) w2.sweepSphere(V(Math.sin(i) * 8, 2, Math.cos(i) * 8), V(-Math.sin(i), 0.1, -Math.cos(i)), 12, 0.3);
  const ms = performance.now() - t0; ok(ms < 400, '2000 sweeps', ms.toFixed(1) + ' ms (' + (ms / 2).toFixed(1) + ' us each)'); }

console.log('19. sweepBody (roll / dash bonk) and canStand (crouch -> stand)');
{ const w = new CollisionWorld(); ground(w); const wall = w.add(box(6, 3, 1, [0, 0, 6])); w.add(box(6, 0.3, 1, [0, 0, 3]));
  const b = mkBody(0, 0, 0);
  const s = w.sweepBody(b, 0, 1, 10); ok(s && s.collider === wall && Math.abs(s.dist - 5.1) < 2e-3 && s.normal.z < -0.99, 'ignores the 0.3 m step, bonks the wall', s ? f2(s.dist) : 'miss');
  ok(!w.sweepBody(b, 0, 1, 4), 'clear path within dist');
  const bt = mkBody(0, 0, 5.1); ok(!w.sweepBody(bt, 0, -1, 2) && w.sweepBody(bt, 0, 1, 2)?.dist < 0.01, 'touching: away free, into = 0');
  const lowC = w.add(box(4, 1, 4, [10, 1.0, 0])); // underside at 1.0
  ok(!w.canStand(V(10, 0, 0), 0.4, 1.6) && w.canStand(V(10, 0, 0), 0.4, 0.95) && w.canStand(V(13, 0, 0), 0.4, 1.6) && w.standBlocker(V(10, 0, 0), 0.4, 1.6) === lowC, 'canStand under a 1 m ceiling: crawl fits, standing does not');
  ok(w.canStand(V(0, 0, 0), 0.4, 1.6), 'canStand ignores the ground under the feet');
  // variable height in moveBody: a 0.9 m crawling body passes under, a 1.6 m one is blocked
  const cr = mkBody(6, 0, 0, { height: 0.9 }); cr.grounded = true; for (let i = 0; i < 100; i++) step(w, cr, [4, 0]);
  const st = mkBody(6, 0, 0); st.grounded = true; for (let i = 0; i < 100; i++) step(w, st, [4, 0]);
  ok(cr.pos.x > 9 && st.pos.x < 7.7, 'crawl capsule fits under, standing capsule blocked', `${f2(cr.pos.x)} / ${f2(st.pos.x)}`); }

console.log('20. spatial hash: scale-64 terrain, unlimited water, levels, correctness, perf');
{ const w = new CollisionWorld();
  const sea = w.add(box(4000, 20, 4000, [0, -20, 0], { water: true, solid: false }));
  const huge = w.add(box(1e7, 1, 1e7, [0, -60, 0]));
  const terr = []; for (let i = 0; i < 64; i++) { const o = mover(((i % 8) - 4) * 300, 0, (Math.floor(i / 8) - 4) * 300); o.scale.set(64, 1, 64); terr.push(w.add(box(4, 2, 4), o)); }
  const small = []; for (let i = 0; i < 2000; i++) small.push(w.add(box(1, 1, 1, [((i * 37.1) % 2400) - 1200, 0, ((i * 91.7) % 2400) - 1200])));
  const st = w.stats();
  ok(sea._big && huge._big && terr.every((c) => c._lvl === 1) && st.fine === 2000 && st.huge === 2, 'levels: small fine, scale-64 terrain coarse, sea + 1e7 m slab huge', JSON.stringify(st));
  // query == brute force on random rects (incl. very large)
  let bad = 0; const all = [...w.all];
  for (let k = 0; k < 400; k++) {
    const cx = Math.sin(k * 7.1) * 1500, cz = Math.cos(k * 3.7) * 1500, hw = k % 10 === 0 ? 900 : 0.5 + (k % 13) * 3;
    const got = new Set(w.query(cx - hw, cz - hw, cx + hw, cz + hw));
    const want = all.filter((c) => c.maxX >= cx - hw && c.minX <= cx + hw && c.maxZ >= cz - hw && c.minZ <= cz + hw);
    if (got.size !== want.length || want.some((c) => !got.has(c))) bad++;
  }
  ok(bad === 0, 'query matches brute force (400 rects)', 'bad ' + bad);
  ok(w.query(-Infinity, -Infinity, Infinity, Infinity).length === all.length && w.query(NaN, 0, 1, 1).length === all.length, 'unbounded / NaN queries return everything (never silently empty)');
  // a part scaled up and down through all three levels stays findable
  const o = mover(500, 0, 500); const grow = w.add(box(4, 2, 4), o); let lost = 0; const lv = new Set();
  for (const sc of [1, 8, 30, 64, 200, 600, 64, 2, 1]) { o.scale.set(sc, 1, sc); w.refresh(grow); lv.add(grow._big ? 2 : grow._lvl); if (!w.query(500, 500, 500.01, 500.01).includes(grow) || !w.query(grow.maxX - 0.01, grow.maxZ - 0.01, grow.maxX, grow.maxZ).includes(grow)) lost++; }
  ok(lost === 0 && lv.size === 3, 'rescaling through fine / coarse / huge keeps it findable', 'levels ' + [...lv].join(','));
  w.remove(grow); ok(!w.query(499, 499, 501, 501).includes(grow) && !w.big.includes(grow), 'removed collider gone from every level');
  // bodies walking on scale-64 terrain and swimming in the sea
  const tb = mkBody(terr[27].cx, 2, terr[27].cz); tb.grounded = true; for (let i = 0; i < 100; i++) step(w, tb, [6, 3]);
  ok(tb.grounded && Math.abs(tb.pos.y - 2) < 1e-3, 'walks on a 256 m (scale 64) terrain slab');
  const sb = mkBody(1700, -5, 1700); w.moveBody(sb, DT); ok(sb.water?.collider === sea && Math.abs(sb.water.surfaceY) < 1e-6, 'swims in a 4 km sea');
  const g = w.groundAt(1900, 1900, 10, 200); ok(g && g.collider === huge, 'groundAt finds the 1e7 m slab');
  // perf: 60 bodies x 100 substeps among 2000 small + 64 scale-64 + huge colliders
  const bodies = []; for (let i = 0; i < 60; i++) { const b = mkBody(terr[i].cx + 3, 2, terr[i].cz + 3); b.grounded = true; bodies.push(b); }
  const t0 = performance.now();
  for (let s = 0; s < 100; s++) for (const b of bodies) step(w, b, [Math.sin(s * 0.1 + b.pos.x) * 8, Math.cos(s * 0.07) * 8]);
  const ms = performance.now() - t0; ok(ms < 150, '6000 moveBody calls on big terrain', ms.toFixed(1) + ' ms (' + (ms / 6000 * 1000).toFixed(1) + ' us each)');
  // huge surface (scale-64 hill) raycast precision
  const w2 = new CollisionWorld(); const oh = mover(0, 0, 0); oh.scale.set(64, 8, 64); const hill = w2.add(surface(4, 2, 4, (u, v) => 0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, Math.hypot(u, v)))), oh);
  let worst = 0; for (let k = 0; k < 40; k++) { const x = Math.sin(k) * 90, z = Math.cos(k * 1.3) * 90; const r = w2.raycast(V(x, 40, z), V(0.3, -1, 0.2), 200); if (!r) { worst = 99; continue; } worst = Math.max(worst, Math.abs(r.point.y - hill.worldTop(r.point.x, r.point.z))); }
  ok(worst < 0.02, 'raycast on a scale-64 hill lands on the surface', 'max err ' + worst.toFixed(4)); }

console.log('F4. height fields with walls inside the footprint (Wall Ledge, tube shells, quarter pipe lips)');
{ // Wall Ledge: one surface collider, back 40% a 4 m wall (top 1), front 60% a thin shelf (bottom 0.47, top 0.55) over open space
  const ledge = () => surface(3, 4, 2, (u, v) => (v < -0.2 ? 1 : 0.55), [0, 0, 0], {}, (u, v) => (v < -0.2 ? 0 : 0.47));
  let behind = 0, embedded = 0, runs = 0, worstPen = 0;
  for (const yaw of [0, 0.4, 1.1, Math.PI / 2, 2.6, Math.PI]) for (const sc of [0.5, 1, 2.5]) for (const ang of [-1.2, -0.7, -0.3, 0, 0.3, 0.7, 1.2]) for (const sp of [3, 8.5, 14, 30]) {
    const w = new CollisionWorld(); ground(w); const o = mover(0, 0, 0, yaw); o.scale.set(sc, sc, sc); const c = w.add(ledge(), o);
    // start in front of the shelf (local +Z), run toward the wall at angle ang from the face normal
    const s = Math.sin(yaw), co = Math.cos(yaw), lz = 1 * sc + 1.5, lx = Math.tan(ang) * (lz + 0.2 * sc);
    const b = mkBody(lx * co + lz * s, 0, -lx * s + lz * co); b.grounded = true;
    const dx = -Math.sin(ang), dz = -Math.cos(ang), wx = dx * co + dz * s, wz = -dx * s + dz * co;
    let around = false;
    for (let i = 0; i < 300; i++) {
      step(w, b, [wx * sp, wz * sp]);
      const l = c.toLocal(b.pos.x, b.pos.z, [0, 0]);
      if (Math.abs(l[0]) > 1.5 * sc + 0.38) around = true; // walked round the end of the wall (legal)
      if (!around && l[1] < -0.2 * sc) behind++; // centre inside or behind the wall without going round it
      if (Math.abs(l[0]) < 1.5 * sc && l[1] > -sc) worstPen = Math.max(worstPen, -0.2 * sc + 0.4 - l[1]);
      if (Math.abs(l[0]) < 1.5 * sc - 0.4 && l[1] > -sc && l[1] < -0.2 * sc + 0.4 - 0.02) embedded++;
      if (i > 20 && Math.hypot(b.vel.x, b.vel.z) < 0.01 && b.wallNormal == null) break;
    }
    runs++;
  }
  ok(behind === 0, 'never walks into / through the wall behind the shelf', `${runs} runs, frames behind ${behind}`);
  ok(embedded === 0 && worstPen < 0.03, 'body stays a full radius off the wall face (no half-body clipping)', `embedded frames ${embedded}, worst ${worstPen.toFixed(3)} m`);
  // from behind (the plain back face) and standing on the shelf: the wall still holds
  const w = new CollisionWorld(); ground(w); w.add(ledge());
  const b1 = mkBody(0, 0, -3); b1.grounded = true; for (let i = 0; i < 120; i++) step(w, b1, [0, 9]);
  ok(b1.pos.z < -1 - 0.4 + 1e-3, 'back face blocks', 'z=' + f2(b1.pos.z));
  const b2 = mkBody(0.3, 2.2, 0.8); b2.grounded = true; let cliff = false;
  for (let i = 0; i < 120; i++) { step(w, b2, [0, -9]); if (b2.wallCliff) cliff = true; }
  ok(Math.abs(b2.pos.y - 2.2) < 1e-3 && b2.pos.z > -0.2 + 0.4 - 1e-3 && cliff, 'on the shelf: wall holds, reported as a cliff (no pipe-lip launch)', `y=${f2(b2.pos.y)} z=${f2(b2.pos.z)} cliff=${cliff}`);
  // jumping straight up the wall from the ground, pressing into it, stays outside the whole way
  const b3 = mkBody(0, 0, 1.4); b3.grounded = true; b3.vel.y = 20; b3.grounded = false; let inside = 0;
  for (let i = 0; i < 120; i++) { step(w, b3, [0, -6]); const l = [b3.pos.x, b3.pos.z]; if (l[1] < -0.2 + 0.38 && b3.pos.y < 4 && b3.pos.y + 1.6 > 0) inside++; }
  ok(inside === 0, 'jumping while pressed into the wall never clips it', 'frames ' + inside);
  // queries see the wall inside the footprint too
  ok(!w.canStand(V(0, 0, 0.1), 0.4, 1.6), 'canStand: false with the disc overlapping the wall behind the shelf');
  ok(w.canStand(V(0, 0, 0.6), 0.4, 1.6), 'canStand: true under the shelf, clear of the wall');
  ok(w.overlapCylinder(V(0, 0.3, 0.05), 0.4, 1.2, MASK.SOLID).length === 1, 'overlapCylinder finds the wall from under the shelf');
  const sb = w.sweepBody(mkBody(0, 0, 0.9), 0, -1, 3); ok(sb && Math.abs(sb.dist - 0.7) < 0.03, 'sweepBody stops a radius off the inner wall', sb ? 'dist ' + f2(sb.dist) : 'no hit');
}
{ // half-tube shell (tunnel along Z): a 2 m wide kart driving at it from the side must not be shoved through the shell
  const tube = () => surface(3, 1.5, 6, (u) => Math.sqrt(Math.max(0, 1 - u * u)), [0, 0, 0], {}, (u) => { const x = u * 1.5; return Math.abs(x) < 1.25 ? Math.sqrt(1.5625 - x * x) / 1.5 : 0; });
  let inTube = 0, runs = 0;
  for (const ang of [0.3, 0.6, 0.9, 1.2]) for (const sp of [10, 30]) for (const dt of [1 / 60, 1 / 30]) {
    const w = new CollisionWorld(); ground(w); const c = w.add(tube());
    const b = mkBody(5 * Math.sin(ang), 0, -5 * Math.cos(ang) + 1, { radius: 1, height: 1 }); b.grounded = true;
    for (let i = 0; i < 90; i++) { step(w, b, [-Math.sin(ang) * sp, Math.cos(ang) * sp], dt); const l = c.toLocal(b.pos.x, b.pos.z, [0, 0]); if (Math.abs(l[0]) < 1.25 && Math.abs(l[1]) < 2.8 && b.pos.y < 0.3) inTube++; }
    runs++;
  }
  ok(inTube === 0, 'kart never ends up inside a tube it does not fit', `${runs} runs, frames inside ${inTube}`);
  // the hero does fit: walking in along the tube axis works
  const w = new CollisionWorld(); ground(w); w.add(tube()); const b = mkBody(0, 0, -5); b.grounded = true; b.height = 0.9;
  for (let i = 0; i < 160; i++) step(w, b, [0, 6]);
  ok(b.pos.z > 4, 'a low body walks through the tube along its axis', 'z=' + f2(b.pos.z));
}
{ // wide body vs a small quarter pipe: one long sub-move must not hop over the lip and get pushed out the back
  const w = new CollisionWorld(); ground(w); w.add(surface(1, 1, 1, (u, v) => { const t = (v + 1) / 2; return 1 - Math.sqrt(Math.max(0, 1 - t * t)); }));
  const b = mkBody(0, 0, -3, { radius: 1, height: 1 }); b.grounded = true; let past = false;
  for (let i = 0; i < 60; i++) { step(w, b, [0, 30], 1 / 60); if (b.pos.z > 0.5 && b.pos.y < 0.9) past = true; }
  ok(!past, 'kart at 30 m/s does not pass through a 1 m quarter pipe', `z=${f2(b.pos.z)} y=${f2(b.pos.y)}`);
}

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
