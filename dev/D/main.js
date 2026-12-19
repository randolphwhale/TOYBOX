import * as THREE from 'three';
import { kit } from '../../src/gfx/meshkit.js';
import { createEnvironment } from '../../src/gfx/environment.js';
import { Particles } from '../../src/gfx/particles.js';
import { makeThumbnail } from '../../src/gfx/thumbnails.js';
import { sfx } from '../../src/audio/Sfx.js';
import land from '../../src/parts/land.js';
import water from '../../src/parts/water.js';
import items from '../../src/parts/items.js';
import pickups from '../../src/parts/pickups.js';
import { Entity } from '../../src/play/Entity.js';
import { SFX_NAMES, PARTICLE_KINDS } from '../../src/core/constants.js';

const defs = new Map(); for (const d of [...land, ...water, ...items, ...pickups]) defs.set(d.id, d);
const registry = { getDef: (id) => defs.get(id), allDefs: () => [...defs.values()] };
const r = new THREE.WebGLRenderer({ antialias: true });
r.setPixelRatio(1); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
document.getElementById('c').appendChild(r.domElement);
const scene = new THREE.Scene(); const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 600);
r.setSize(innerWidth, innerHeight);
const env = createEnvironment(scene, r); const particles = new Particles(scene);
const root = new THREE.Group(); scene.add(root);
const entities = [];
const log = [];
const player = { pos: new THREE.Vector3(0, -100, 0), vel: new THREE.Vector3(), radius: 0.4, height: 1.6, grounded: true, givePowerup: (id) => log.push('power:' + id), hasPowerup: () => false };
const ctx = { scene, root, time: 0, kit, registry, player,
  world: { addCollider: (d, o) => ({ desc: d, owner: o, enabled: true }), removeCollider() {}, groundAt: () => null },
  spawn: (type, o) => add({ type, pos: o.pos, props: o.props || {}, rot: 0, yaw: 0, scale: [1, 1, 1] }),
  despawn: (e) => { e.alive = false; root.remove(e.object3D); },
  audio: { play: (n, o) => { log.push('sfx:' + n); sfx.play(n, o); } }, particles,
  game: { addCoins: (n) => log.push('coins+' + n), addKey: () => log.push('key'), heal: () => log.push('heal'), win: () => log.push('WIN'), setCheckpoint: (p) => log.push('cp'), toast() {} },
  camera: { shake() {} }, events: { emit() {}, on() {} } };
function add(part) {
  const def = defs.get(part.type);
  const e = def.create ? def.create(part, ctx) : new Entity(part, ctx);
  e.object3D.position.copy(e.pos); e.object3D.rotation.y = e.yaw; e.object3D.scale.copy(e.scale);
  e.colliders = (e.colliderDescs || []).map((d) => ({ desc: d, owner: e, enabled: true }));
  root.add(e.object3D); entities.push(e); return e;
}
// layout
add({ type: 'ground_slab', pos: [0, -1, 0], scale: [6, 1, 4], props: {} });
const list = [...defs.values()].filter((d) => d.id !== 'ground_slab');
let x = -22, z = -8, rowMax = 0;
for (const d of list) {
  const w = d.size[0]; if (x + w > 22) { x = -22; z += rowMax + 2.5; rowMax = 0; }
  const props = {}; for (const [k, p] of Object.entries(d.props || {})) props[k] = p.default;
  add({ type: d.id, pos: [x + w / 2, 0, z], rot: 0, yaw: 0, scale: [1, 1, 1], props }); x += w + 1.2; rowMax = Math.max(rowMax, d.size[2]);
}
camera.position.set(0, 16, 34); camera.lookAt(0, 0, 2);
const focus = new THREE.Vector3(0, 0, 2);
let last = performance.now();
function frame(dt) { ctx.time += dt; for (const e of entities) if (e.alive && e.update) { e.update(dt, ctx); e.object3D.position.copy(e.pos); } particles.update(dt); env.update(dt, focus); r.render(scene, camera); }
r.setAnimationLoop(() => { const n = performance.now(); frame(window.H?.paused ? 0 : Math.min(0.05, (n - last) / 1000)); last = n; });
window.H = { env, camera, entities, particles, log, player, ctx, frame, sfx,
  sky: (s) => { env.setSky(s, true); },
  view: (px, py, pz, tx, ty, tz) => { camera.position.set(px, py, pz); camera.lookAt(tx, ty, tz); focus.set(tx, ty, tz); },
  thumbs: () => { const el = document.getElementById('thumbs'); for (const d of defs.values()) { const div = document.createElement('div'); const img = new Image(); img.src = makeThumbnail(d, r); div.append(img, d.id); el.append(div); } return defs.size; },
  bursts: (p) => { PARTICLE_KINDS.forEach((k, i) => particles.burst(k, new THREE.Vector3(-14 + i * 3, 1, 10), {})); },
  sfxCheck: () => { sfx.unlock(); for (const n of SFX_NAMES) sfx.play(n); return SFX_NAMES.length; },
  touchAll: () => { const out = []; for (const e of [...entities]) { if (!e.alive) continue; player.pos.copy(e.pos); player.pos.y += 0.1; for (let i = 0; i < 3; i++) frame(0.02); e.onPlayerContact?.(player, { kind: 'head' }, ctx); e.onHit?.({ kind: 'pound' }, ctx); for (let i = 0; i < 30; i++) frame(0.02); } player.pos.set(0, -100, 0); return log.join(','); },
};
