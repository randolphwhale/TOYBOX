// Stream E harness: renders every mechanism part (buildMesh, optionally live-simulated) in a grid.
// URL hash: #page=N&per=12&sim=1&gizmo=1&only=id1,id2&t=3
import * as THREE from 'three';
import { kit } from '../../src/gfx/meshkit.js';
import { Entity } from '../../src/play/Entity.js';
const DEG = Math.PI / 180;
import contraptions from '../../src/parts/contraptions.js';
import obstacles from '../../src/parts/obstacles.js';
import vehicles from '../../src/parts/vehicles.js';

const all = [...contraptions, ...obstacles, ...vehicles];
const defs = new Map(all.map((d) => [d.id, d]));
const registry = { getDef: (id) => defs.get(id), allDefs: () => all };
const q = Object.fromEntries(location.hash.slice(1).split('&').filter(Boolean).map((s) => s.split('=')));
const per = +(q.per || 12), page = +(q.page || 0), SIM = q.sim === '1', GIZ = q.gizmo === '1', T = +(q.t || 3);
let list = all.filter((d) => (q.hidden === '1' ? true : !d.hidden));
if (q.only) list = q.only.split(',').map((id) => defs.get(id)).filter(Boolean);
else list = list.slice(page * per, page * per + per);

const r = new THREE.WebGLRenderer({ antialias: true }); r.setSize(innerWidth, innerHeight); r.shadowMap.enabled = true; r.outputColorSpace = THREE.SRGBColorSpace; document.body.appendChild(r.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x87ceeb);
scene.add(new THREE.HemisphereLight(0xffffff, 0x88aa66, 1.3)); const sun = new THREE.DirectionalLight(0xffffff, 1.8); sun.position.set(20, 40, 25); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60 }); scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshLambertMaterial({ color: 0x7fcf6a })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
const cols = +(q.cols || Math.ceil(Math.sqrt(list.length * 1.6))); const SP = +(q.sp || 11);
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 500);
const rows = Math.ceil(list.length / cols);
const dist = SP * Math.max(cols, rows) * 0.75 + 4; camera.position.set(0, dist * 0.55, dist * 0.8); camera.lookAt(0, 1, 0);
if (q.cam) { const c = q.cam.split(',').map(Number); camera.position.set(c[0], c[1], c[2]); camera.lookAt(c[3] || 0, c[4] || 0, c[5] || 0); }

function label(text) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 48; const g = c.getContext('2d'); g.fillStyle = '#0008'; g.fillRect(0, 0, 256, 48); g.fillStyle = '#fff'; g.font = 'bold 24px sans-serif'; g.textAlign = 'center'; g.fillText(text, 128, 32);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false })); s.scale.set(5, 0.95, 1); return s;
}
// ---- mock runtime ----
const errors = []; const counts = {};
let curId = '-'; const count = (k) => { const c = (counts[curId] ||= {}); c[k] = (c[k] || 0) + 1; };
function makeCtx(entities) {
  const sig = new Map();
  const ctx = {
    scene, root: scene, time: 0, kit, registry, level: { parts: [] },
    input: { move: { x: 0, z: 0 }, jump: { pressed: false, held: false }, crouch: { pressed: false, held: false }, action: { pressed: false } },
    world: {
      moveBody(b, dt) { b.pos.addScaledVector(b.vel, dt); const gy = ctx.floorAt(b.pos); if (b.pos.y <= gy) { b.pos.y = gy; b.grounded = true; b.groundNormal = new THREE.Vector3(0, 1, 0); } else b.grounded = false; b.wallNormal = null; },
      groundAt(x, z, y) { return { y: ctx.floorAt({ x, z }), normal: new THREE.Vector3(0, 1, 0) }; },
      raycast() { return null; }, overlapCylinder() { return []; },
      entitiesInRadius(p, rad, f) { return entities.filter((e) => e.pos.distanceTo(p) < rad && (!f || f(e))); },
      waterAt(p) { return ctx.water && Math.abs(p.x - ctx.water.x) < 6 && Math.abs(p.z - ctx.water.z) < 6 ? { surfaceY: ctx.water.y } : null; },
      addCollider(d, o) { return { desc: d, owner: o, enabled: true, flags: d.flags }; }, removeCollider() {},
    },
    floorAt: () => ctx.floorY ?? 0,
    spawn(type, o) { count('spawn:' + type); const d = defs.get(type); const part = { type, pos: o.pos, rot: o.rot || 0, yaw: o.yaw || 0, props: o.props || {}, vel: o.vel };
      if (!d) { count('spawnMissing:' + type); return null; } const e = d.create ? d.create(part, ctx) : new Entity(part, ctx); addEnt(e, ctx); return e; },
    despawn(e) { e.alive = false; e.object3D.parent?.remove(e.object3D); },
    events: { on() {}, off() {}, emit() {} },
    signals: { get: (c) => !!sig.get(c), set: (c, v) => { sig.set(c, v); for (const e of entities) e.onSignal?.(c, v, ctx); count('signal'); }, toggle: (c) => ctx.signals.set(c, !sig.get(c)) },
    audio: { play: (n) => count('sfx:' + n) }, particles: { burst: (k) => count('fx:' + k) },
    game: { keys: 1, useKey: () => { count('useKey'); return true; }, toast: (t) => count('toast'), addCoins() {} },
    camera: { yaw: 0, shake: () => count('shake') },
  };
  ctx.player = { pos: new THREE.Vector3(999, 0, 999), vel: new THREE.Vector3(), radius: 0.4, height: 1.6, yaw: 0, grounded: true, groundCollider: null, state: 'idle', invincible: false, mounted: null, dead: false, object3D: new THREE.Group(),
    hurt: () => count('hurt'), bounce: (v) => { count('bounce'); ctx.player.vel.y = v; }, launch: (v) => { count('launch'); ctx.player.vel.copy(v); }, teleport: (p) => { count('teleport'); ctx.player.pos.copy(p); }, addExternalVelocity: () => count('extVel') };
  ctx.entities = entities; return ctx;
}
function addEnt(e, ctx) { e.colliders = (e.colliderDescs || []).map((d) => ctx.world.addCollider(d, e)); ctx.entities.push(e); scene.add(e.object3D); }
function sync(e) { e.object3D.position.copy(e.pos); e.object3D.rotation.y = e.yaw; e.object3D.scale.copy(e.scale); }

const sims = [];
list.forEach((d, i) => {
  const x = ((i % cols) - (cols - 1) / 2) * SP, z = (Math.floor(i / cols) - (rows - 1) / 2) * SP;
  const yoff = ['thwomper', 'falling_icicle'].includes(d.id) ? 5 : 0;
  const part = { id: 'p' + i, type: d.id, pos: [x, yoff, z], rot: 0, yaw: +(q.yaw || 0), scale: [1, 1, 1], props: Object.fromEntries(Object.entries(d.props || {}).map(([k, v]) => [k, structuredClone(v.default)])) };
  if (d.id === 'teleporter' || d.id === 'warp_tube') part.props.channel = 'B';
  const lb = label(d.id); lb.position.set(x, -0.5 + 0.1, z + SP * 0.42); lb.position.y = 0.3; scene.add(lb);
  if (!SIM) {
    try { const m = d.buildMesh(part, kit); m.position.set(...part.pos); scene.add(m); if (GIZ && d.editorGizmo) { const gz = d.editorGizmo(part, kit); m.add(gz); } } catch (e) { errors.push(d.id + ': ' + e.message); console.error(d.id, e); }
  } else {
    const ents = []; const ctx = makeCtx(ents); if (d.id === 'boat' || d.id === 'hoverboard') ctx.water = { x, z, y: 0.5 };
    try { const e = d.create ? d.create(part, ctx) : new Entity(part, ctx); addEnt(e, ctx); sims.push({ ctx, e, d, part }); }
    catch (err) { errors.push(d.id + ' create: ' + err.message); console.error(d.id, err); }
  }
});
// simulate: phases far / on top / beside / below, and mounted for vehicles
function simulate(sec) {
  const dt = 1 / 100; const n = Math.round(sec / dt);
  for (const s of sims) {
    const { ctx, e, d } = s; const p = ctx.player; curId = d.id; const top = (d.size?.[1] ?? 1);
    for (let i = 0; i < n; i++) {
      const ph = Math.floor((i / n) * 4); ctx.time += dt;
      if (ph === 0) p.pos.set(e.pos.x + 30, 0, e.pos.z);
      else if (ph === 1) { p.pos.set(s.part.pos[0], s.part.pos[1] + top, s.part.pos[2]); p.grounded = true; p.groundCollider = e.colliders[0] || null; p.isPounding = i % 50 < 5; }
      else if (ph === 2) { p.pos.set(s.part.pos[0] + 0.3, 0, s.part.pos[2] + 0.3); p.groundCollider = null; p.grounded = true; }
      else { p.pos.set(s.part.pos[0], 0, s.part.pos[2] - 1); if (e.mountable) { p.mounted = e; ctx.input.move.z = 1; ctx.input.move.x = 0.6; ctx.input.crouch.held = true; ctx.input.jump.pressed = i % 100 === 0; } }
      p.vel.set(0, 0, 0);
      for (const en of [...ctx.entities]) { if (en.alive === false) continue; try { en.update?.(dt, ctx); } catch (err) { errors.push(d.id + ' update: ' + err.message); console.error(d.id, err); } }
      ctx.entities = ctx.entities.filter((x) => x.alive !== false);
    }
    p.mounted = null; ctx.input.move.z = 0;
    // stop near the end in a representative pose
    for (const en of ctx.entities) sync(en);
  }
}
if (SIM) simulate(T);
// targeted interaction tests (shared ctx)
if (q.test === '1') {
  const ents = []; const ctx = makeCtx(ents); const res = [];
  const mk = (type, pos, props = {}, yaw = 0) => { const d = defs.get(type); const part = { id: type + pos.join(), type, pos, rot: 0, yaw, scale: [1, 1, 1], props }; const e = d.create(part, ctx); addEnt(e, ctx); return e; };
  const run = (sec, fn) => { for (let i = 0; i < sec * 100; i++) { ctx.time += 0.01; fn?.(i); for (const e of [...ents]) if (e.alive !== false) e.update?.(0.01, ctx); } };
  const p = ctx.player;
  const t1 = mk('teleporter', [0, 0, 0], { channel: 'C' }), t2 = mk('teleporter', [20, 0, 5], { channel: 'C' });
  p.pos.set(0, 0.36, 0); run(1, () => { if (p.pos.x < 10) p.pos.set(0, 0.36, 0); }); res.push('tele->' + p.pos.toArray().map((v) => v.toFixed(1)));
  const sw = mk('switch', [40, 0, 0], { channel: 'D' }), dr = mk('door', [44, 0, 0], { channel: 'D' }); p.pos.set(40, 0.5, 0); p.grounded = true; p.groundCollider = sw.colliders[0];
  run(1.2); res.push('door open=' + dr.open.toFixed(2) + ' col=' + dr.colliders[3].enabled);
  p.groundCollider = null; p.pos.set(100, 0, 0); run(0.2); p.pos.set(40, 0.5, 0); p.groundCollider = sw.colliders[0]; run(1.2); res.push('door after 2nd press open=' + dr.open.toFixed(2) + ' col=' + dr.colliders[3].enabled);
  const w1 = mk('warp_tube', [60, 0, 0], { channel: 'E' }), w2 = mk('warp_tube', [70, 0, 0], { channel: 'E' }); p.groundCollider = null;
  ctx.input.crouch.held = true; p.pos.set(60, 1.5, 0); run(1, () => { if (p.pos.x < 65 && p.pos.y > 1) p.pos.set(60, 1.5, 0); }); ctx.input.crouch.held = false; res.push('warp->' + p.pos.toArray().map((v) => v.toFixed(1)) + ' vy=' + p.vel.y);
  const mp = mk('moving_platform', [80, 2, 0], { offset: [0, 0, 6], speed: 3, pause: 0.5 }); run(2.5); res.push('platform z=' + mp.pos.z.toFixed(2));
  const el = mk('elevator', [90, 0, 0], { offset: [0, 8, 0], speed: 4 }); p.pos.set(90, 0.5, 0); p.groundCollider = el.colliders[0]; run(3, () => { p.pos.y = el.pos.y + 0.5; }); res.push('elevator y=' + el.pos.y.toFixed(2)); p.groundCollider = null; p.pos.set(0, 50, 0); run(6); res.push('elevator back y=' + el.pos.y.toFixed(2));
  const zp = mk('zipline', [110, 4, 0], { offset: [0, -2, 12] }); p.grounded = false; p.pos.set(110, 4 + 3.6 - 1.95, 0.4); run(2); res.push('zip->' + p.pos.toArray().map((v) => v.toFixed(1)) + ' riding=' + zp.riding);
  const ss = mk('seesaw', [130, 0, 0]); p.grounded = true; p.groundCollider = ss.colliders[0]; p.pos.set(132.5, 1.6, 0); run(1.5); res.push('seesaw theta=' + (ss.S.theta / DEG).toFixed(1));
  const kt = mk('kart', [150, 0, 0]); p.mounted = kt; ctx.input.move.z = 1; run(2); res.push('kart z=' + kt.pos.z.toFixed(1) + ' spd=' + kt.spd.toFixed(1) + ' player=' + p.pos.toArray().map((v) => v.toFixed(1)));
  p.mounted = null; ctx.input.move.z = 0;
  console.error('TESTS\n' + res.join('\n'));
}
document.getElementById('info').textContent = `${list.length} parts | errors: ${errors.length} ${errors.join(' ; ')} | ${SIM ? JSON.stringify(counts) : ''}`;
if (SIM) console.error('COUNTS\n' + Object.entries(counts).map(([k, v]) => k + ' ' + JSON.stringify(v)).join('\n'));
if (errors.length) console.error('HARNESS ERRORS', errors.join('\n'));
window.harness = { errors, counts };
let last = performance.now();
r.setAnimationLoop(() => { const now = performance.now(); const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (SIM && q.live === '1') for (const s of sims) { s.ctx.time += dt; for (const en of s.ctx.entities) { en.update?.(dt, s.ctx); sync(en); } }
  r.render(scene, camera); });
