// Stream B dev harness: mock World implementing the moveBody contract on a few boxes, a ramp, a steep slope and water.
import * as THREE from 'three';
import { kit } from '../../src/gfx/meshkit.js';
import { Events } from '../../src/core/Events.js';
import { Input } from '../../src/play/Input.js';
import { PlayerController } from '../../src/play/PlayerController.js';
import { ThirdPersonCamera } from '../../src/play/ThirdPersonCamera.js';

const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(1); renderer.shadowMap.enabled = true;
renderer.outputColorSpace = THREE.SRGBColorSpace;
app.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x8fd3ff); scene.fog = new THREE.Fog(0x8fd3ff, 40, 120);
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 400);
scene.add(new THREE.HemisphereLight(0xffffff, 0x88aa66, 1.6));
const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(10, 20, 8); sun.castShadow = true;
sun.shadow.camera.left = sun.shadow.camera.bottom = -25; sun.shadow.camera.right = sun.shadow.camera.top = 25; sun.shadow.mapSize.set(1024, 1024);
scene.add(sun, sun.target);
const root = new THREE.Group(); scene.add(root);
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

// ---------------- mock collision ----------------
// collider: {x0,x1,z0,z1,y0,top(x,z), flags, owner, vel}
const colliders = [];
const log = [];
function addBox(x, y, z, w, h, d, color, flags = {}, owner = null) {
  const c = { x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0: y, top: () => y + h, flags: { solid: true, ...flags }, owner, vel: new THREE.Vector3() };
  colliders.push(c);
  if (color != null) { const m = kit.box(w, h, d, color); m.position.set(x, y, z); root.add(m); c.mesh = m; }
  return c;
}
function addRamp(x, y, z, w, h, d, color, flags = {}) { // rises toward +Z
  const c = { x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0: y, top: (px, pz) => y + h * clamp01((pz - (z - d / 2)) / d), flags: { solid: true, ...flags }, owner: null, vel: new THREE.Vector3() };
  colliders.push(c);
  const m = kit.wedge(w, h, d, color); m.position.set(x, y, z); root.add(m);
  return c;
}
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const water = { x0: -24, x1: -10, z0: -6, z1: 8, y0: -3, surfaceY: 0.0 };

function footHit(c, x, z, r) { // circle footprint overlaps rect
  const cx = Math.max(c.x0, Math.min(x, c.x1)), cz = Math.max(c.z0, Math.min(z, c.z1));
  return (x - cx) ** 2 + (z - cz) ** 2 < r * r;
}
function topNear(c, x, z) { const cx = Math.max(c.x0, Math.min(x, c.x1)), cz = Math.max(c.z0, Math.min(z, c.z1)); return c.top(cx, cz); }
const world = {
  moveBody(b, dt) {
    const r = b.radius, h = b.height, step = b.stepHeight ?? 0.35, snap = 0.35;
    b.wallNormal = null; b.hitCeiling = false; b.ceilingCollider = null; b.overlaps = [];
    // carry by ground
    if (b.grounded && b.groundCollider?.vel) b.pos.addScaledVector(b.groundCollider.vel, dt);
    // horizontal in sub-moves
    const n = Math.max(1, Math.ceil((Math.hypot(b.vel.x, b.vel.z) * dt) / (0.5 * r)));
    for (let i = 0; i < n; i++) {
      b.pos.x += (b.vel.x * dt) / n; b.pos.z += (b.vel.z * dt) / n;
      for (const c of colliders) {
        if (!c.flags.solid || c.flags.oneWay) continue;
        if (!footHit(c, b.pos.x, b.pos.z, r)) continue;
        const top = topNear(c, b.pos.x, b.pos.z);
        if (b.pos.y + step >= top || b.pos.y + h <= c.y0) continue;
        // push out
        const cx = Math.max(c.x0, Math.min(b.pos.x, c.x1)), cz = Math.max(c.z0, Math.min(b.pos.z, c.z1));
        let dx = b.pos.x - cx, dz = b.pos.z - cz; let d = Math.hypot(dx, dz);
        if (d < 1e-6) { // centre inside: push along smallest axis
          const pen = [[b.pos.x - c.x0, -1, 0], [c.x1 - b.pos.x, 1, 0], [b.pos.z - c.z0, 0, -1], [c.z1 - b.pos.z, 0, 1]].sort((a, q) => a[0] - q[0])[0];
          dx = pen[1]; dz = pen[2]; d = 0; b.pos.x += dx * (pen[0] + r); b.pos.z += dz * (pen[0] + r);
        } else { dx /= d; dz /= d; b.pos.x += dx * (r - d); b.pos.z += dz * (r - d); }
        b.wallNormal = new THREE.Vector3(dx, 0, dz);
        const into = b.vel.x * dx + b.vel.z * dz; if (into < 0) { b.vel.x -= into * dx; b.vel.z -= into * dz; }
      }
    }
    // vertical
    const vy = b.vel.y;
    b.pos.y += vy * dt;
    let best = null, bestTop = -Infinity;
    for (const c of colliders) {
      if (!c.flags.solid) continue;
      if (!footHit(c, b.pos.x, b.pos.z, r * 0.6)) continue;
      const top = topNear(c, b.pos.x, b.pos.z);
      if (vy > 0) {
        if (b.pos.y < c.y0 && b.pos.y + h > c.y0 && footHit(c, b.pos.x, b.pos.z, r * 0.8)) { b.pos.y = c.y0 - h; b.vel.y = 0; b.hitCeiling = true; b.ceilingCollider = c; }
        continue;
      }
      const lo = top - step - Math.max(0, -vy * dt), hi = top + (b.grounded ? snap : 0.02);
      if (b.pos.y >= lo && b.pos.y <= hi && top > bestTop) { best = c; bestTop = top; }
    }
    if (best && vy <= 0) {
      b.pos.y = bestTop; b.vel.y = 0; b.grounded = true; b.groundCollider = best;
      const e = 0.2, hx = best.top(b.pos.x + e, b.pos.z) - best.top(b.pos.x - e, b.pos.z), hz = best.top(b.pos.x, b.pos.z + e) - best.top(b.pos.x, b.pos.z - e);
      b.groundNormal = new THREE.Vector3(-hx / (2 * e), 1, -hz / (2 * e)).normalize();
    } else { b.grounded = false; b.groundCollider = null; b.groundNormal = null; }
    b.water = this.waterAt(b.pos);
  },
  groundAt(x, z, yFrom, maxDrop = 100) {
    let best = null;
    for (const c of colliders) { if (!c.flags.solid || x < c.x0 || x > c.x1 || z < c.z0 || z > c.z1) continue; const t = c.top(x, z); if (t <= yFrom + 0.01 && t >= yFrom - maxDrop && (!best || t > best.y)) best = { y: t, normal: new THREE.Vector3(0, 1, 0), collider: c }; }
    return best;
  },
  raycast(o, dir, max = 50) {
    for (let d = 0; d < max; d += 0.1) {
      const x = o.x + dir.x * d, y = o.y + dir.y * d, z = o.z + dir.z * d;
      for (const c of colliders) if (c.flags.solid && x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1 && y > c.y0 && y < c.top(x, z)) return { dist: d, point: new THREE.Vector3(x, y, z), normal: new THREE.Vector3(0, 1, 0), collider: c };
    }
    return null;
  },
  overlapCylinder() { return []; },
  entitiesInRadius(pos, r, filter) { return entities.filter((e) => e.pos.distanceTo(pos) < r && (!filter || filter(e))); },
  waterAt(p) { return p.x > water.x0 && p.x < water.x1 && p.z > water.z0 && p.z < water.z1 && p.y < water.surfaceY && p.y > water.y0 ? { surfaceY: water.surfaceY } : null; },
  addCollider() { return {}; }, removeCollider() {},
};

// level
addBox(15, -2, 0, 50, 2, 80, 0x6cd24a);                // floor top y=0 (x -10..40)
addBox(4, 0, 6, 3, 1, 3, 0xd8743a);                      // low box
addBox(8, 0, 6, 3, 2.5, 3, 0x4d8dff);                    // tall box
addBox(14, 0, -2, 1, 7, 10, 0xb9c2cf);                   // wall A
addBox(17.2, 0, -2, 1, 7, 10, 0xb9c2cf);                 // wall B (wall-jump shaft)
addRamp(-4, 0, 10, 4, 2, 6, 0xffd23f);                   // walkable ramp
addRamp(-10, 0, 18, 4, 5, 3, 0xff7ab8);                  // steep slope (59 deg)
const brick = addBox(0, 3.2, -5, 1, 1, 1, 0xd8743a, {}, { onHit(h) { log.push('brick ' + h.kind); }, part: { type: 'brick' } }); // ceiling brick
addBox(4, 0, -10, 6, 0.4, 6, 0xbfeaff, { ice: true });   // ice
// water basin (floor lowered under water)
addBox(-32, -2, 0, 16, 2, 80, 0x6cd24a);               // x -40..-24
addBox(-17, -5, 1, 14, 2, 14, 0xf2d98d);                 // lake floor top y=-3
addBox(-17, -2, -21, 14, 2, 28, 0x6cd24a); addBox(-17, -2, 22.5, 14, 2, 15, 0x6cd24a);
const wm = new THREE.Mesh(new THREE.BoxGeometry(14, 3, 14), new THREE.MeshToonMaterial({ color: 0x3fb7ff, transparent: true, opacity: 0.55, depthWrite: false }));
wm.position.set(-17, -1.5, 1); root.add(wm);

// dummy actor + mountable
const entities = [];
const dummyMesh = kit.sphere(0.5, 0xff4d4d); dummyMesh.position.set(6, 0, -3); root.add(dummyMesh);
entities.push({ isActor: true, pos: dummyMesh.position, alive: true, onHit(h) { log.push('actor ' + h.kind); dummyMesh.scale.y = 0.4; } });
const cart = kit.box(1.4, 0.6, 2, 0xffc61a); cart.position.set(-3, 0, -4); root.add(cart);
const cartE = { mountable: true, seatOffset: [0, 0.6, 0], pos: cart.position, yaw: 0, vel: new THREE.Vector3(), alive: true,
  drive(input, dt) { const a = input.move.z * 12; this.yaw -= input.move.x * 2 * dt; this.vel.set(Math.sin(this.yaw) * a, 0, Math.cos(this.yaw) * a); this.pos.addScaledVector(this.vel, dt); cart.rotation.y = this.yaw; },
  onMount() { log.push('mount'); }, onDismount() { log.push('dismount'); } };
entities.push(cartE);

// ---------------- ctx ----------------
const events = new Events();
events.on('powerup', (e) => log.push('powerup ' + e.id + ' ' + e.gained));
const ctx = {
  scene, root, time: 0, kit, registry: { getDef: () => null }, world, events,
  audio: { play: (n) => { log.push('sfx ' + n); } },
  particles: { burst: () => {} },
  spawn: (type, o) => { log.push('spawn ' + type); return { alive: true }; }, despawn() {},
  signals: { get: () => false, set() {}, toggle() {} },
  game: { hearts: 3, maxHearts: 3, heal(n) { this.hearts = Math.min(this.maxHearts, this.hearts + n); }, checkpoint: null },
};
const input = new Input(renderer.domElement);
ctx.input = input;
const player = new PlayerController(ctx, { pos: new THREE.Vector3(0, 0, 0), yaw: 0 });
ctx.player = player;
const cam = new ThirdPersonCamera(camera, ctx);
ctx.camera = cam;
cam.snapBehind();
renderer.domElement.addEventListener('click', () => { try { renderer.domElement.requestPointerLock(); } catch (e) {} });

// ---------------- loop ----------------
const H = (window.H = { player, cam, ctx, log, input, paused: false, world, colliders });
const STEP = 1 / 100;
const clock = new THREE.Clock();
const info = document.getElementById('info');
function frame() {
  const dt = Math.min(clock.getDelta(), 1 / 20);
  if (!H.paused) {
    input.poll(dt);
    let acc = dt; let first = true;
    while (acc > 1e-6) { const h = Math.min(STEP, acc); acc -= h; player.fixedUpdate(h, input); if (first) { input.clearEdges(); first = false; } }
    player.frameUpdate(dt);
    cam.update(dt, input);
  }
  sun.position.set(player.pos.x + 10, player.pos.y + 20, player.pos.z + 8); sun.target.position.copy(player.pos);
  info.textContent = `state ${player.state}  pos ${player.pos.x.toFixed(2)},${player.pos.y.toFixed(2)},${player.pos.z.toFixed(2)}  vel ${player.vel.length().toFixed(2)}  hearts ${ctx.game.hearts}`;
  renderer.render(scene, camera);
}
renderer.setAnimationLoop(frame);

// ---------------- scripted simulation (deterministic, no rendering) ----------------
// script: [[seconds, {mx, mz, jump, crouch, action}], ...]; returns samples
H.sim = (script, opts = {}) => {
  H.paused = true;
  const fake = { move: { x: 0, z: 0 }, jump: { pressed: false, held: false, released: false }, crouch: { pressed: false, held: false }, action: { pressed: false, held: false }, respawn: { pressed: false }, look: { dx: 0, dy: 0 }, zoom: 0 };
  const out = []; let maxY = -1e9, time = 0;
  for (const [dur, s] of script) {
    const steps = Math.round(dur / STEP);
    for (let i = 0; i < steps; i++) {
      fake.move.x = s.mx || 0; fake.move.z = s.mz || 0;
      for (const b of ['jump', 'crouch', 'action']) { const h = !!s[b]; fake[b].pressed = h && !fake[b].held; fake[b].released = !h && fake[b].held; fake[b].held = h; }
      player.fixedUpdate(STEP, fake); time += STEP;
      maxY = Math.max(maxY, player.pos.y);
      if (opts.every && i % opts.every === 0) out.push([time.toFixed(2), player.state, player.pos.x.toFixed(2), player.pos.y.toFixed(2), player.pos.z.toFixed(2)]);
      if (i % 2 === 0) { player.frameUpdate(STEP * 2); cam.update(STEP * 2, fake); }
    }
  }
  return { maxY: +maxY.toFixed(3), pos: player.pos.toArray().map((v) => +v.toFixed(2)), state: player.state, samples: out };
};
H.reset = (p = [0, 0, 0], yaw = 0) => { player.respawn(p, yaw); player.iframes = 0; log.length = 0; H.sim([[0.3, {}]]); log.length = 0; };
// put the model in a pose for screenshots
H.pose = (state, o = {}) => {
  H.paused = true;
  player.state = state; player.stateTime = o.t ?? 0.3; player.vel.set(...(o.vel || [0, 0, 0])); player.grounded = o.grounded ?? true;
  if (o.pos) player.pos.set(...o.pos);
  if (o.yaw != null) player.yaw = o.yaw;
  if (o.poundPhase != null) player.poundPhase = o.poundPhase;
  if (o.powerups) for (const id of o.powerups) player.givePowerup(id);
  for (let i = 0; i < 40; i++) { player.model.time += 0.0; player.frameUpdate(1 / 60); }
  const pr = player.model.phase; if (o.phase != null) { player.model.phase = o.phase; player.model._pose(0, player, Math.hypot(player.vel.x, player.vel.z)); player.model._apply(1, player, 0); }
  player.model.sq = o.sq ?? 1; player.model.sqV = 0; player.model.update(1e-4, player);
  cam.yaw = o.camYaw ?? player.yaw + 0.6; cam.pitch = o.pitch ?? 0.25; cam.dist = cam.distTarget = o.dist ?? 4.5; cam.focus.set(player.pos.x, player.pos.y + 0.9, player.pos.z); cam.lockY = cam.focus.y; cam.clipDist = cam.dist; cam._place(0);
  renderer.render(scene, camera);
  return state;
};
// key simulation for interactive-style tests
H.key = (code, down) => input.simulateKey(code, down);
