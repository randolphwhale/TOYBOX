import * as THREE from 'three';
import { kit } from '../../src/gfx/meshkit.js';
import enemies from '../../src/parts/enemies.js';
import projectiles from '../../src/parts/projectiles.js';
import { Actor } from '../../src/play/Actor.js';

const r = new THREE.WebGLRenderer({ antialias: true }); r.setSize(innerWidth, innerHeight); r.shadowMap.enabled = true;
r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(r.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x8fd3ff);
scene.add(new THREE.HemisphereLight(0xffffff, 0x88aa66, 1.3));
const sun = new THREE.DirectionalLight(0xffffff, 1.7); sun.position.set(8, 20, 14); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20 }); scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshLambertMaterial({ color: 0x6cd24a })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
const cam = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 500);
const defs = [...enemies, ...projectiles];
const registry = { getDef: (id) => defs.find((d) => d.id === id) };
const labels = document.getElementById('labels');
const items = [];

function lineup(ids, perRow = 7, dist = 13, sp = 3.0) {
  for (const { m } of items) scene.remove(m); items.length = 0;
  const list = ids ? ids.map((id) => defs.find((d) => d.id === id || d.label === id)).filter(Boolean) : defs.filter((d) => d.id !== 'enemy_boss');
  let i = 0; const rows = Math.ceil(list.length / perRow);
  for (const d of list) {
    const row = Math.floor(i / perRow), col = i % perRow;
    const part = { type: d.id, pos: [0, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} };
    const m = d.buildMesh(part, kit);
    m.position.set((col - (Math.min(perRow, list.length) - 1) / 2) * sp, 0, -row * sp * 1.3);
    m.rotation.y = 0.35; scene.add(m); items.push({ m, d }); i++;
  }
  const midZ = -(rows - 1) * sp * 0.65;
  cam.position.set(0, dist * 0.45, midZ + dist); cam.lookAt(0, 0.6, midZ);
  setTimeout(placeLabels, 30);
}
window.lineup = lineup;
function placeLabels() {
  labels.innerHTML = '';
  for (const { m, d } of items) { const p = m.position.clone(); p.y -= 0.3; p.project(cam); const el = document.createElement('div'); el.textContent = d.label; el.style.left = ((p.x + 1) / 2) * innerWidth + 'px'; el.style.top = ((1 - p.y) / 2) * innerHeight + 'px'; labels.appendChild(el); }
}

// ---------- simulation with a mock world ----------
const errors = [];
function makeCtx() {
  const ents = [];
  const player = { pos: new THREE.Vector3(0, 0, 3), vel: new THREE.Vector3(), yaw: Math.PI, radius: 0.4, height: 1.6, invincible: false, isPounding: false, isDiving: false, dead: false, hurts: 0, bounces: 0,
    hurt(n) { this.hurts += n; }, bounce() { this.bounces++; } };
  const ctx = { scene, root: scene, time: 0, level: { settings: { killY: -30 } }, kit, registry, player,
    world: {
      moveBody(b, dt) { b.pos.addScaledVector(b.vel, dt); b.wallNormal = null; if (Math.abs(b.pos.x) > 30) { b.pos.x = Math.sign(b.pos.x) * 30; b.wallNormal = new THREE.Vector3(-Math.sign(b.pos.x), 0, 0); }
        b.grounded = false; const wy = waterBox(b.pos) ? -100 : 0; if (b.pos.y <= wy && b.vel.y <= 0) { b.pos.y = wy; b.vel.y = 0; b.grounded = true; } },
      groundAt(x, z) { return { y: 0, normal: new THREE.Vector3(0, 1, 0) }; },
      raycast() { return null; }, overlapCylinder() { return []; },
      entitiesInRadius(p, rad, f) { return ents.filter((e) => e.alive && e.pos.distanceTo(p) < rad && (!f || f(e))); },
      waterAt(p) { return waterBox(p) ? { surfaceY: 0 } : null; }, addCollider() { return {}; }, removeCollider() {},
    },
    spawn(type, o) { const d = registry.getDef(type); if (!d) { return null; } const part = { type, pos: o.pos, rot: o.rot || 0, yaw: o.yaw || 0, scale: [1, 1, 1], props: o.props || {}, vel: o.vel }; return add(part); },
    despawn(e) { e.alive = false; scene.remove(e.object3D); e.dispose?.(); },
    events: { on() {}, off() {}, emit() {} }, signals: { get() {}, set() {}, toggle() {} },
    audio: { play() {} }, particles: { burst() {} },
    game: { toast(t) { console.log('toast', t); } }, camera: { yaw: 0, shake() {} } };
  function waterBox(p) { return p.x > 14 && p.x < 22 && p.z > -4 && p.z < 4; }
  function add(part) {
    const d = registry.getDef(part.type); const e = d.create(part, ctx); e.alive = true; ents.push(e); scene.add(e.object3D); return e;
  }
  return { ctx, ents, add, player };
}
Actor.prototype.physicsStep = function (dt, ctx) { this.body.vel.y -= this.gravity * dt; ctx.world.moveBody(this.body, dt); };

window.runSim = (seconds = 6, withHits = true) => {
  for (const { m } of items) scene.remove(m); items.length = 0; labels.innerHTML = '';
  const { ctx, ents, add, player } = makeCtx();
  let i = 0;
  for (const d of enemies) { const x = (i % 8 - 3.5) * 3.2, z = -Math.floor(i / 8) * 5; const y = d.id === 'enemy_flyer' || d.id === 'enemy_jelly' ? 2 : 0; add({ type: d.id, pos: d.id === 'enemy_fish' ? [18, -0.5, 0] : [x, y, z], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }); i++; }
  const step = 1 / 100; let t = 0; const hitKinds = ['stomp', 'fire', 'pound', 'shell', 'star', 'dive', 'explosion', 'crush'];
  const fire = add({ type: 'proj_fireball', pos: [-10, 0.5, 2], yaw: 90, props: {} });
  add({ type: 'proj_cannonball', pos: [-12, 0.5, -3], yaw: 90, props: {}, vel: [6, 0, 0] });
  add({ type: 'proj_shell', pos: [-8, 0, -6], yaw: 0, props: {}, vel: [12, 0, 0] });
  while (t < seconds) {
    t += step; ctx.time = t;
    // move player around in a circle so things react
    player.pos.set(Math.cos(t * 0.5) * 6, 0, Math.sin(t * 0.5) * 6 - 3); player.yaw = t * 2;
    for (const e of [...ents]) { if (!e.alive) continue; try { e.update(step, ctx); } catch (err) { errors.push(e.part.type + ': ' + err.message + ' ' + err.stack.split('\n')[1]); e.alive = false; } }
    // contacts
    for (const e of [...ents]) { if (!e.alive || !e.isActor) continue; if (e.pos.distanceTo(player.pos) < 1) { try { e.onPlayerContact(player, { kind: Math.random() < 0.5 ? 'stomp' : 'side' }, ctx); } catch (err) { errors.push(e.part.type + ' contact: ' + err.message); } } }
    if (withHits && Math.abs(t - seconds * 0.6) < step / 2) for (const e of [...ents]) { if (!e.alive) continue; const k = hitKinds[(Math.random() * hitKinds.length) | 0]; try { e.onHit({ kind: k, from: player, dir: new THREE.Vector3(1, 0, 0) }, ctx); } catch (err) { errors.push(e.part.type + ' hit ' + k + ': ' + err.message); } }
  }
  cam.position.set(0, 14, 16); cam.lookAt(0, 0, -4);
  return { errors: errors.slice(0, 20), alive: ents.filter((e) => e.alive).map((e) => e.part.type + ':' + (e.state || '') + ':' + e.pos.toArray().map((v) => v.toFixed(1)).join(',')), hurts: player.hurts, bounces: player.bounces };
};
// run each def through every hit kind & contact on fresh instances
window.hitMatrix = () => {
  const out = []; const { ctx, ents, add, player } = makeCtx();
  for (const d of defs) for (const k of ['stomp', 'pound', 'fire', 'star', 'shell', 'dive', 'explosion', 'crush', 'contact-stomp', 'contact-side']) {
    try {
      const e = add({ type: d.id, pos: [0, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} });
      for (let i = 0; i < 5; i++) e.update(0.01, ctx);
      if (k.startsWith('contact')) e.onPlayerContact(player, { kind: k.slice(8) }, ctx); else e.onHit({ kind: k, from: player, dir: new THREE.Vector3(0, 0, 1) }, ctx);
      for (let i = 0; i < 250; i++) if (e.alive) e.update(0.01, ctx);
      out.push(d.id + ' ' + k + ' -> ' + (e.alive ? 'alive:' + (e.mode || e.state) + (e.hp !== undefined ? ' hp' + e.hp : '') : 'dead'));
      if (e.alive) ctx.despawn(e);
    } catch (err) { out.push('ERR ' + d.id + ' ' + k + ': ' + err.message + ' ' + (err.stack || '').split('\n')[1]); }
  }
  return out;
};
lineup();
r.setAnimationLoop(() => { r.render(scene, cam); });
setTimeout(placeLabels, 50);
