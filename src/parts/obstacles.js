// Stream E: obstacles (spikes, rolling logs, hammers, fire bars, lava, saws, crusher, flame jets, lasers, ...).
import { createRng } from '../core/rng.js';
import { crushPlayer, crushEnemiesIn } from '../systems/hazards.js';
import * as THREE from 'three';
import { box, cyl, sensor } from '../collision/shapes.js';
import { clamp, damp, DEG } from '../core/math.js';
import { Actor } from '../play/Actor.js';
import {
  Mech, V3, num, bool, str, vec3, chan, toWorld, toLocal, dirWorld, getPlayer, hurtPlayer, distToPlayer, sfx, burst, shake,
  glow, setMat, gear, gearUpright, lamp, rivets, stripes, arrowMesh, chanColor, spawnPart, capsuleHitsPlayer, segSegDist,
} from './mech_util.js';
import { line, dashed, arc, arrowHead, ghost, unscaled, track, channelLinks } from './mech_gizmo.js';
import { gameMaterial } from '../gfx/modelMaterial.js';
import spikeModel, { poseSpikes, spikeScale, spikesAcross, PLATE } from '../successor/models/pieces/spike_trap.js';
import moreHazards from './mech_hazards.js';

// Creation (e.g. the first sixteen wind streaks) also runs outside a world
// step. A separate per-piece stream keeps visual noise independent of damage,
// pickups and the order in which other parts are constructed or culled.
function fxRoll(e) {
  if (!e._fxRoll) {
    const p=e.part;
    const key='fx:' + p.type + ':' + (p.props?.$pid || p.pos?.join?.(',') || p.id);
    e._fxRoll=e.ctx?.rng?.fork?.(key) || createRng(key);
  }
  return e._fxRoll();
}
const OFF = 0x4a4f5c;
const timeOf = (e) => (Number.isFinite(e.ctx?.time) ? e.ctx.time : e.t);
// timed cycle helper: returns {on, warn, k}
function cycle(e, on, off, phase, warnT = 0.5) {
  const T = timeOf(e) + phase; const c = on + off; const t = ((T % c) + c) % c;
  return t < on ? { on: true, warn: false, k: t / on } : { on: false, warn: c - t < warnT, k: (t - on) / off };
}
const timedProps = (on, off) => ({
  onTime: { type: 'number', label: 'On (s)', default: on, min: 0.2, max: 10, step: 0.1 },
  offTime: { type: 'number', label: 'Off (s)', default: off, min: 0.2, max: 10, step: 0.1 },
  phase: { type: 'number', label: 'Phase offset (s)', default: 0, min: 0, max: 10, step: 0.1 },
});

// =====================================================================================
// Spikes
// =====================================================================================
function spikesMesh(part, kit) {
  const g = kit.group(); g.add(kit.roundedBox(2, 0.3, 2, 0.06, 'metalDark'));
  for (const sz of [-1, 1]) { const st = stripes(kit, 2, 0.08, 0.06, 8); st.position.set(0, 0.11, sz * 1.0); g.add(st); }
  const spikes = kit.group(); spikes.position.y = 0.28; g.add(spikes);
  // V2-11 any-size: stretched traps get MORE spikes of the same size (a 16x trap used to show 9 flattened 4 m pancake cones)
  const sc = Array.isArray(part?.scale) ? part.scale.map((v) => Math.abs(+v) || 1) : [1, 1, 1];
  const ni = Math.max(3, Math.min(48, Math.round((2 * sc[0]) / 0.62 - 0.2))), nj = Math.max(3, Math.min(48, Math.round((2 * sc[2]) / 0.62 - 0.2)));
  if (ni === 3 && nj === 3) { for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const c = kit.cone(0.26, 0.55, 'snow', 8); c.position.set((i - 1) * 0.62, 0, (j - 1) * 0.62); spikes.add(c); } }
  else {
    const geo = new THREE.ConeGeometry(0.26, 0.55, 8).translate(0, 0.275, 0); const im = new THREE.InstancedMesh(geo, kit.mat('snow'), ni * nj); im.castShadow = im.receiveShadow = true;
    const o = new THREE.Object3D(); let k = 0; const px = 1.86 / ni, pz = 1.86 / nj; // local pitch; counter-scaled cones stay 0.26 m
    for (let i = 0; i < ni; i++) for (let j = 0; j < nj; j++) { o.position.set((i - (ni - 1) / 2) * px, 0, (j - (nj - 1) / 2) * pz); o.scale.set(1 / sc[0], 1, 1 / sc[2]); o.updateMatrix(); im.setMatrixAt(k++, o.matrix); }
    im.computeBoundingSphere(); spikes.add(im);
  }
  g.userData.refs = { spikes };
  return g;
}
class SpikesEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.timed = str(part, 'mode', 'static') === 'timed'; this.onT = num(part, 'onTime', 2); this.offT = num(part, 'offTime', 2); this.phase = num(part, 'phase', 0); this.ext = 1; this.was = true; }
  step(dt) {
    let up = true, warn = false;
    if (this.timed) { const c = cycle(this, this.onT, this.offT, this.phase, 0.5); up = c.on; warn = c.warn; }
    this.ext = up ? Math.min(1, this.ext + dt / 0.08) : Math.max(0, this.ext - dt / 0.3);
    if (up !== this.was) { this.was = up; this.setColEnabled(1, up); if (up && this.player && this.player.pos.distanceTo(this.pos) < 14) this.sfx('shoot', { pitch: 1.6, volume: 0.4 }); }
    const s = this.refs.spikes; if (s) { s.position.y = 0.28 - (1 - this.ext) * 0.52 + (warn ? Math.abs(Math.sin(this.t * 40)) * 0.08 : 0); s.visible = this.ext > 0.02 || warn; }
  }
}
const spikes = {
  id: 'spikes', category: 'obstacles', label: 'Spike Trap', description: 'Ouch! Optionally pops in and out on a timer',
  size: [2, 0.85, 2], scaleMode: 'xz',
  props: { mode: { type: 'select', label: 'Mode', options: ['static', 'timed'], default: 'static' }, ...timedProps(2, 2) },
  buildMesh: spikesMesh,
  colliders: () => [box(2, 0.3, 2), box(1.9, 0.55, 1.9, [0, 0.3, 0], { solid:false, sensor:true, hazard: 'spike' })],
  create: (part, ctx) => new SpikesEnt(part, ctx),
};

// The remade Spike Trap. Its width and depth stretch the plate, which then has more spikes of the same size; its height is how large the
// whole thing is, spikes included (def.repeats: terrain/index.js clampScale, and the size rows in editor/PropsPanel.js).
// The model is built in units of one spike's size and scaled back to metres.
function trapSize(part) {
  const s = [0, 1, 2].map((i) => Math.abs(+part?.scale?.[i]) || 1), k = spikeScale(s);
  return { s, k, w: 2 * s[0] / k, d: 2 * s[2] / k };
}
function spikeTrapMesh(part, kit) {
  const g = kit.group(), { s, k, w, d } = trapSize(part), trap = spikeModel.build({ size: [w, spikeModel.size[1], d], $look: part?.props?.$look });
  trap.traverse((m) => { if (m.isMesh) m.material = gameMaterial(m.material); });
  trap.name = 'trap'; trap.scale.set(k / s[0], k / s[1], k / s[2]); g.add(trap); return g;
}
const FALL = 0.3, STRIKE = 0.08; // seconds
class SpikeTrapEnt extends SpikesEnt {
  constructor(part, ctx) { super(part, ctx); this.trap = this.object3D.getObjectByName('trap'); }
  step() {
    const c = this.timed ? cycle(this, this.onT, this.offT, this.phase) : { on: true, k: 1 };
    if (c.on !== this.was) { this.was = c.on; this.setColEnabled(1, c.on); if (c.on && this.player && this.player.pos.distanceTo(this.pos) < 14) this.sfx('shoot', { pitch: 1.6, volume: 0.4 }); }
    if (!this.trap || !this.timed) return;
    if (c.on) { const t = c.k * this.onT, r = t - STRIKE; return poseSpikes(this.trap, r < 0 ? t / STRIKE : 1 + Math.exp(-r * 9) * Math.sin(r * 32) * 0.15); }
    // down, then half a second of rattling and a short crouch before they strike again
    const t = c.k * this.offT, left = this.offT - t, fall = Math.min(FALL, this.offT * 0.6), f = Math.min(1, t / fall);
    poseSpikes(this.trap, left < 0.07 ? -0.06 * Math.min(1, (0.07 - left) / 0.04) : 1 - f * f, f === 1 && left < 0.5 && left > 0.07 ? Math.min(1, (0.5 - left) / 0.12) : 0, timeOf(this));
  }
}
const whenTimed = (props) => Object.fromEntries(Object.entries(props).map(([k, q]) => [k, { ...q, showIf: (part) => part.props?.mode === 'timed' }]));
const spikeTrap = {
  id: 'spike_trap', category: 'obstacles', label: 'Spike Trap', description: 'Ouch! Wider ones have more spikes, bigger ones have larger spikes. They can pop in and out on a timer',
  size: spikeModel.size, scaleMode: 'xyz', repeats: { what: 'spikes', count: (part) => { const { w, d } = trapSize(part); return spikesAcross(w, d); } },
  sizeFor: (part) => { const { s, k } = trapSize(part); return [2, spikeModel.size[1] * k / s[1], 2]; },
  palette: spikeModel.palette,
  props: { mode: { type: 'select', label: 'Mode', options: [{ value: 'static', label: 'Always up' }, { value: 'timed', label: 'Up and down' }], default: 'static' }, ...whenTimed(timedProps(2, 2)) },
  buildMesh: spikeTrapMesh,
  colliders: (part) => { const { s, k } = trapSize(part), y = k / s[1], in2 = 2 * PLATE.hurt * k; return [box(2, PLATE.top * y, 2), box(2 - in2 / s[0], PLATE.high * y, 2 - in2 / s[2], [0, PLATE.top * y, 0], { solid: false, sensor: true, hazard: 'spike' })]; },
  create: (part, ctx) => new SpikeTrapEnt(part, ctx),
};

// =====================================================================================
// Lava pool
// =====================================================================================
function lavaMesh(part, kit) {
  const g = kit.group(); const body = kit.box(4, 0.72, 4, 0xb8320f, { emissive: 0x5a1200 }); g.add(body);
  const geo = new THREE.PlaneGeometry(4, 4, 14, 14); geo.rotateX(-Math.PI / 2); geo.translate(0, 0.85, 0);
  const surf = new THREE.Mesh(geo, kit.mat('lava', { emissive: 0xff5a1f })); surf.receiveShadow = true; g.add(surf);
  const blobs = [];
  for (let i = 0; i < 5; i++) { const b = kit.sphere(0.18 + (i % 3) * 0.06, 'yellow', { emissive: 0xffa000 }); b.castShadow = false; b.position.set(Math.sin(i * 2.4) * 1.4, 0.7, Math.cos(i * 1.7) * 1.4); g.add(b); blobs.push(b); }
  const rocks = [];
  for (let i = 0; i < 3; i++) { const r = kit.roundedBox(0.6, 0.2, 0.45, 0.05, 0x5b2a1a); r.position.set(Math.sin(i * 2.1 + 1) * 1.2, 0.8, Math.cos(i * 2.1 + 1) * 1.1); r.rotation.y = i; g.add(r); rocks.push(r); }
  g.userData.refs = { surf, blobs, rocks };
  return g;
}
class LavaEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cd = 0; const s = this.refs.surf; this.base = s ? Float32Array.from(s.geometry.attributes.position.array) : null; }
  step(dt) {
    // damage + hop-out is routed by World from the hazard:'lava' collider (hurt + launch up, even during i-frames)
    // animated surface (only every other step to stay cheap)
    if ((this._f = (this._f || 0) + 1) % 2 === 0) {
      const s = this.refs.surf; if (s && this.base) { const a = s.geometry.attributes.position; const T = this.t;
        for (let i = 0; i < a.count; i++) { const x = this.base[i * 3], z = this.base[i * 3 + 2]; a.array[i * 3 + 1] = this.base[i * 3 + 1] + Math.sin(x * 1.7 + T * 2.1) * 0.05 + Math.cos(z * 2.3 - T * 1.6) * 0.05; }
        a.needsUpdate = true; s.geometry.computeVertexNormals(); }
    }
    (this.refs.blobs || []).forEach((b, i) => { const ph = (this.t * 0.6 + i * 0.37) % 1; b.position.y = 0.55 + ph * 0.45; b.scale.setScalar(ph < 0.85 ? 0.4 + ph : (1 - ph) * 8); if (ph > 0.97 && fxRoll(this) < 0.2) this.burst('fire', this.world(b.position.x, 0.95, b.position.z), { count: 2 }); });
    (this.refs.rocks || []).forEach((r, i) => { r.position.y = 0.8 + Math.sin(this.t * 1.3 + i * 2) * 0.05; r.rotation.y += dt * 0.1 * (i - 1); });
  }
  dispose() { /* geometry belongs to object3D; World disposes meshes */ }
}
const lava = {
  id: 'lava', category: 'obstacles', label: 'Lava Pool', description: 'Bubbling lava: touching it hurts and hops you up',
  size: [4, 0.9, 4], scaleMode: 'xyz', props: {},
  buildMesh: lavaMesh,
  colliders: () => [box(4, 0.85, 4, [0, 0, 0], { solid: false, hazard: 'lava' })],
  create: (part, ctx) => new LavaEnt(part, ctx),
};

// =====================================================================================
// Rolling log spawner + log actor
// =====================================================================================
function logMesh(kit, len = 3) {
  const g = kit.group(); const roll = kit.group(); roll.position.y = 0.6; g.add(roll);
  const body = kit.cyl(0.6, 0.6, len, 'wood', 14); body.rotation.z = Math.PI / 2; body.position.x = len / 2; roll.add(body);
  for (const sx of [-1, 1]) { const end = kit.cyl(0.5, 0.5, 0.04, 0xf0c98a, 14); end.rotation.z = Math.PI / 2; end.position.x = sx * (len / 2) + (sx > 0 ? 0.02 : -0.02) + (sx > 0 ? 0 : 0.04); roll.add(end); const ring = kit.cyl(0.25, 0.25, 0.05, 'woodDark', 12); ring.rotation.z = Math.PI / 2; ring.position.x = end.position.x + sx * 0.01; roll.add(ring); }
  for (let i = 0; i < 3; i++) { const k = kit.box(0.3, 0.08, 1.24, 'woodDark'); k.position.set(-0.8 + i * 0.8, 0, 0); k.rotation.x = i * 1.1; roll.add(k); }
  g.userData.refs = { roll };
  return g;
}
class LogActor extends Actor {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.6, height: 1.2, gravity: 40, hp: 1 });
    this.refs = this.object3D.userData?.refs || {}; this.speed = num(part, 'speed', 6); this.life = num(part, 'life', 14); this.age = 0; this.stuck = 0; this.startY = this.pos.y; this.stompable = false;
    const f = dirWorld(this.yaw, 0, 0, 1); this.body.vel.set(f.x * this.speed, 0, f.z * this.speed); this.fwd = f; this._l = new THREE.Vector3();
  }
  update(dt, ctx) {
    if (this.dead) return; ctx = ctx || this.ctx; this.age += dt;
    const b = this.body; b.vel.x = this.fwd.x * this.speed; b.vel.z = this.fwd.z * this.speed; b.vel.y -= this.gravity * dt; if (b.vel.y < -30) b.vel.y = -30;
    const before = b.pos.clone();
    if (ctx.world?.moveBody) { try { ctx.world.moveBody(b, dt); } catch (e) { b.pos.addScaledVector(b.vel, dt); } } else b.pos.addScaledVector(b.vel, dt);
    if (b.grounded && b.vel.y < 0) b.vel.y = 0;
    const moved = Math.hypot(b.pos.x - before.x, b.pos.z - before.z) / Math.max(dt, 1e-4);
    this.stuck = moved < this.speed * 0.3 ? this.stuck + dt : 0;
    this.setPose(b.pos, this.yaw);
    if (this.refs.roll) this.refs.roll.rotation.x += (moved / 0.6) * dt;
    // player contact (also handled by World via onPlayerContact)
    const p = getPlayer(ctx);
    if (p) { const l = toLocal(this, p.pos, this._l); const r = p.radius ?? 0.4;
      if (Math.abs(l.x) < 1.5 + r * 0.5 && Math.abs(l.z) < 0.6 + r && l.y < 1.2 && l.y > -(p.height ?? 1.6)) this.onPlayerContact(p, { kind: l.y > 0.85 && (p.vel?.y ?? 0) <= 0 ? 'stomp' : 'side' }, ctx); }
    if (this.stuck > 0.35 || this.age > this.life || b.pos.y < this.startY - 40) this.smash(this.stuck > 0.35);
  }
  onPlayerContact(p, c) {
    if (this.dead || !p) return;
    if (c?.kind === 'stomp') { if ((this._bt || 0) < this.age) { this._bt = this.age + 0.2; try { p.bounce?.(11); } catch (e) { /* */ } sfx(this.ctx, 'stomp', this.pos.clone(), { pitch: 0.8 }); } }
    else hurtPlayer(this.ctx, this.pos.clone().add(V3(0, 0.6, 0)).addScaledVector(this.fwd, -0.5), { knockback: 10 });
  }
  onHit(hit) { if (['fire', 'shell', 'star', 'explosion', 'pound', 'crush'].includes(hit?.kind)) this.smash(true); }
  smash(loud) {
    if (this.dead) return; this.dead = true;
    burst(this.ctx, 'debris', this.pos.clone().add(V3(0, 0.6, 0)), { count: 12, color: 0xb57a43 });
    const p = getPlayer(this.ctx); if (loud && p && p.pos.distanceTo(this.pos) < 25) sfx(this.ctx, 'break', this.pos.clone(), { pitch: 0.8 });
    this.destroy();
  }
}
function spawnerMesh(part, kit) {
  const g = kit.group();
  const back = kit.roundedBox(4.2, 2.2, 0.5, 0.1, 'woodDark'); back.position.z = -0.8; g.add(back);
  for (const sx of [-1, 1]) { const s = kit.roundedBox(0.4, 2.0, 2.0, 0.08, 'wood'); s.position.set(sx * 2.0, 0, 0); g.add(s); }
  const pile = kit.group(); g.add(pile);
  const l1 = logMesh(kit, 3.4); l1.position.set(0, 0.2 + 0.0, -0.1); l1.scale.setScalar(0.65); pile.add(l1);
  const l2 = logMesh(kit, 3.4); l2.position.set(0, 0.95, -0.3); l2.scale.setScalar(0.6); pile.add(l2);
  const sign = kit.roundedBox(1.4, 0.6, 0.1, 0.05, 'yellow'); sign.position.set(0, 2.25, -0.75); g.add(sign);
  const ar = arrowMesh(kit, 0.9, 'red', 0.06); ar.rotation.x = Math.PI / 2; ar.position.set(0, 2.55, -0.62); g.add(ar);
  const lp = lamp(kit, 'red', 0.12); lp.position.set(1.6, 2.3, -0.5); g.add(lp);
  g.userData.refs = { pile, lamp: lp };
  return g;
}
class LogSpawner extends Mech {
  constructor(part, ctx) { super(part, ctx); this.interval = Math.max(0.8, num(part, 'interval', 3.5)); this.speed = num(part, 'speed', 6); this.timer = this.interval * 0.5 + num(part, 'phase', 0); this.logs = []; }
  step(dt) {
    this.timer -= dt; const warn = this.timer < 0.5;
    if (this.refs.pile) this.refs.pile.position.y = warn ? Math.abs(Math.sin(this.t * 30)) * 0.05 : 0;
    if (this.refs.lamp) this.refs.lamp.visible = warn ? Math.floor(this.t * 12) % 2 === 0 : true;
    if (this.timer <= 0) {
      this.timer = this.interval; this.logs = this.logs.filter((l) => l && l.alive !== false && !l.dead);
      if (this.logs.length < 6) {
        const at = toWorld(this, V3(0, 0.1, 1.4)); const lg = spawnPart(this.ctx, 'mech_log', at, this.yaw, { speed: this.speed, life: num(this.part, 'life', 14) });
        if (lg) { this.logs.push(lg); const p = this.player; if (p && p.pos.distanceTo(this.pos) < 25) this.sfx('kick', { pitch: 0.6 }); this.burst('dust', at.clone().add(V3(0, 0.3, 0)), { count: 6 }); }
      }
    }
  }
}
const rollingLog = {
  id: 'rolling_log', category: 'obstacles', label: 'Log Roller', description: 'Sends rolling logs along its arrow every few seconds',
  size: [4.4, 2.6, 2], scaleMode: 'none',
  props: {
    interval: { type: 'number', label: 'Interval (s)', default: 3.5, min: 1, max: 12, step: 0.5 },
    speed: { type: 'number', label: 'Log speed', default: 6, min: 2, max: 14, step: 0.5 },
    life: { type: 'number', label: 'Log lifetime (s)', default: 14, min: 3, max: 40, step: 1 },
    phase: { type: 'number', label: 'Delay (s)', default: 0, min: 0, max: 10, step: 0.5 },
  },
  buildMesh: spawnerMesh,
  colliders: () => [box(4.2, 2.2, 0.5, [0, 0, -0.8]), box(0.4, 2, 2, [-2, 0, 0]), box(0.4, 2, 2, [2, 0, 0])],
  create: (part, ctx) => new LogSpawner(part, ctx),
  editorGizmo: (part, kit) => { const g = kit.group(); const L = num(part, 'speed', 6) * 2; g.add(dashed(V3(0, 0.6, 1), V3(0, 0.6, 1 + L), 0xffb347)); g.add(arrowHead(kit, V3(0, 0.6, 1 + L), V3(0, 0, 1), 0xffb347, 0.5)); return unscaled(g); },
};
const logDef = {
  id: 'mech_log', category: 'obstacles', label: 'Rolling Log', hidden: true, size: [3, 1.2, 1.2], scaleMode: 'none',
  props: { speed: { type: 'number', default: 6 }, life: { type: 'number', default: 14 } },
  buildMesh: (part, kit) => logMesh(kit, 3),
  create: (part, ctx) => new LogActor(part, ctx),
};

// =====================================================================================
// Swing hammer + pendulum axe
// =====================================================================================
const SWING = {
  hammer: { axis: 'x', L: 3.3, pivotY: 4.8, headR: 0.75, amp: 65, period: 2.6 },
  axe: { axis: 'z', L: 3.3, pivotY: 5.6, headR: 0.75, amp: 55, period: 2.8, headOff: 0.35 },
};
function swingMesh(part, kit, kind) {
  const c = SWING[kind]; const g = kit.group();
  if (kind === 'hammer') {
    for (const sx of [-1, 1]) { const p = kit.roundedBox(0.45, c.pivotY + 0.37, 0.45, 0.08, 'woodDark'); p.position.x = sx * 1.8; g.add(p); const f = kit.box(0.9, 0.2, 0.9, 'stoneDark'); f.position.x = sx * 1.8; g.add(f); }
    const bar = kit.roundedBox(4.2, 0.4, 0.5, 0.08, 'wood'); bar.position.y = c.pivotY; g.add(bar);
  } else {
    for (const sx of [-1, 1]) { const p = kit.roundedBox(0.5, c.pivotY + 0.4, 0.5, 0.08, 'stoneDark'); p.position.x = sx * 3.5; g.add(p); }
    const bar = kit.roundedBox(7.44, 0.45, 0.6, 0.08, 'stone'); bar.position.y = c.pivotY; g.add(bar);
  }
  const pivot = kit.group(); pivot.position.y = c.pivotY; g.add(pivot);
  const hub = gearUpright(kit, 0.35, 0.25, 'yellow', 8); if (kind === 'hammer') hub.rotation.y = Math.PI / 2; hub.position[kind === 'hammer' ? 'x' : 'z'] = 0.3; pivot.add(hub);
  const arm = kit.box(0.16, c.L, 0.16, 'metal'); arm.position.y = -c.L; pivot.add(arm);
  const head = kit.group(); head.position.y = -c.L; pivot.add(head);
  if (kind === 'hammer') {
    const h = kit.cyl(0.62, 0.62, 1.5, 'red', 18); h.rotation.z = Math.PI / 2; h.position.x = 0.75; head.add(h);
    for (const sx of [-1, 1]) { const b = kit.cyl(0.66, 0.66, 0.16, 'yellow', 18); b.rotation.z = Math.PI / 2; b.position.x = sx * 0.62 + 0.08 * (sx > 0 ? 1 : 0) - (sx < 0 ? 0 : 0.08); head.add(b); }
    const st = kit.cyl(0.5, 0.5, 0.05, 'white', 5); st.rotation.x = Math.PI / 2; st.position.z = 0.6; head.add(st);
  } else {
    const sh = new THREE.Shape(); sh.absarc(0, 0.35, 1.05, Math.PI + 0.42, Math.PI * 2 - 0.42, false); sh.closePath();
    const bg = new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1, curveSegments: 20 }); bg.translate(0, 0, -0.05);
    const blade = kit.mesh(bg, 'snow'); head.add(blade);
    const edge = kit.box(1.4, 0.06, 0.2, 'metalDark'); edge.position.y = -0.1; head.add(edge);
    const back = kit.roundedBox(0.6, 0.5, 0.3, 0.06, 'metalDark'); back.position.y = -0.05; head.add(back);
  }
  g.userData.refs = { pivot, cfg: c };
  return g;
}
class Swinger extends Mech {
  constructor(part, ctx, kind) { super(part, ctx); this.c = SWING[kind]; this.kind = kind; this.amp = num(part, 'angle', this.c.amp) * DEG; this.period = Math.max(0.6, num(part, 'period', this.c.period)); this.phase = num(part, 'phase', 0); this._wasSide = 0; }
  step(dt) {
    const T = timeOf(this) + this.phase; const th = this.amp * Math.sin((T / this.period) * Math.PI * 2); const om = this.amp * Math.cos((T / this.period) * Math.PI * 2);
    const pv = this.refs.pivot; if (pv) { if (this.c.axis === 'x') pv.rotation.x = th; else pv.rotation.z = th; }
    // head position (local)
    // head as a capsule that matches the mesh: hammer = drum along local X (r 0.62), axe = blade edge across the swing plane
    const L = this.c.L + (this.c.headOff || 0); const sn = Math.sin(th), cs = Math.cos(th); const py = this.c.pivotY;
    let hl, ha, hb, rad;
    if (this.c.axis === 'x') { hl = V3(0, py - L * cs, -L * sn); ha = hl.clone().setX(-0.75); hb = hl.clone().setX(0.75); rad = 0.62; }
    else {
      const rot = (x, y) => V3(x * cs - y * sn, py + x * sn + y * cs, 0); const yb = -this.c.L - 0.3;
      hl = rot(0, yb); ha = rot(-0.75, yb); hb = rot(0.75, yb); rad = 0.4;
    }
    const hw = toWorld(this, hl);
    if (capsuleHitsPlayer(this.ctx, toWorld(this, ha), toWorld(this, hb), rad)) {
      const sv = this.c.axis === 'x' ? dirWorld(this.yaw, 0, 0, -Math.sign(om) || 1) : dirWorld(this.yaw, Math.sign(om) || 1, 0, 0);
      if (hurtPlayer(this.ctx, hw.clone().addScaledVector(sv, -1), { knockback: 12 })) { this.sfx('kick', { pitch: 0.7 }); shake(this.ctx, 0.15, 120); this.burst('star', hw, { count: 5 }); }
    }
    const side = Math.sign(th); if (side !== this._wasSide && this.player && this.player.pos.distanceTo(this.pos) < 12) this.sfx('whoosh', { volume: 0.35, pitch: 0.7 }); this._wasSide = side;
  }
}
const swingGizmo = (part, kit, kind) => { const c = SWING[kind]; const a = num(part, 'angle', c.amp) * DEG; const g = kit.group(); g.add(c.axis === 'x' ? arc([0, c.pivotY, 0], c.L, -a, a, 'yz', 0xff8a65) : arc([0, c.pivotY, 0], c.L, -a, a, 'xy', 0xff8a65)); return unscaled(g); };
const swingProps = (k) => ({
  angle: { type: 'number', label: 'Swing angle (deg)', default: SWING[k].amp, min: 10, max: 85, step: 5 },
  period: { type: 'number', label: 'Period (s)', default: SWING[k].period, min: 0.8, max: 8, step: 0.1 },
  phase: { type: 'number', label: 'Phase (s)', default: 0, min: 0, max: 8, step: 0.1 },
});
const swingHammer = {
  id: 'swing_hammer', category: 'obstacles', label: 'Swing Hammer', description: 'A giant mallet swinging along the path; knocks you back',
  size: [4.2, 5.2, 1], scaleMode: 'none', props: swingProps('hammer'),
  buildMesh: (part, kit) => swingMesh(part, kit, 'hammer'),
  colliders: () => [box(0.45, 5.2, 0.45, [-1.8, 0, 0]), box(0.45, 5.2, 0.45, [1.8, 0, 0])],
  create: (part, ctx) => new Swinger(part, ctx, 'hammer'),
  editorGizmo: (part, kit) => swingGizmo(part, kit, 'hammer'),
};
const pendulumAxe = {
  id: 'pendulum_axe', category: 'obstacles', label: 'Pendulum Blade', description: 'A blade swinging across the path; time your dash',
  size: [7.5, 6, 1], scaleMode: 'none', props: swingProps('axe'),
  buildMesh: (part, kit) => swingMesh(part, kit, 'axe'),
  colliders: () => [box(0.5, 6, 0.5, [-3.5, 0, 0]), box(0.5, 6, 0.5, [3.5, 0, 0])],
  create: (part, ctx) => new Swinger(part, ctx, 'axe'),
  editorGizmo: (part, kit) => swingGizmo(part, kit, 'axe'),
};

// =====================================================================================
// Fire bar
// =====================================================================================
function fireBarMesh(part, kit) {
  const n = Math.round(clamp(num(part, 'length', 6), 2, 14)); const dbl = bool(part, 'double', false); const g = kit.group();
  g.add(kit.roundedBox(1, 1, 1, 0.1, 'brick')); const bolt = kit.sphere(0.2, 'metal'); bolt.position.y = 0.95; g.add(bolt);
  for (let i = 0; i < 4; i++) { const r = kit.sphere(0.07, 'metalDark'); r.position.set(i % 2 ? 0.51 : -0.51, 0.5, 0); r.position.z = i < 2 ? 0 : 0; if (i >= 2) { r.position.set(0, 0.5, i % 2 ? 0.51 : -0.51); } g.add(r); }
  const arm = kit.group(); arm.position.y = 0.5; g.add(arm); const balls = [];
  for (const side of dbl ? [1, -1] : [1]) for (let i = 0; i < n; i++) { const b = kit.sphere(0.27, i % 2 ? 'orange' : 'yellow', { emissive: i % 2 ? 0xff6a00 : 0xffb000 }); b.castShadow = false; b.geometry = b.geometry.clone().translate(0, -0.27, 0); b.position.z = side * (0.7 + i * 0.52); arm.add(b); balls.push(b); }
  g.userData.refs = { arm, balls };
  return g;
}
class FireBarEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.speed = num(part, 'speed', 90) * DEG; this.ang = num(part, 'start', 0) * DEG; this._w = new THREE.Vector3(); }
  step(dt) {
    this.ang += this.speed * dt; const { arm, balls = [] } = this.refs; if (arm) arm.rotation.y = this.ang;
    const p = this.player; const near = p && p.pos.distanceTo(this.pos) < balls.length * 0.6 + 4;
    balls.forEach((b, i) => {
      b.scale.setScalar(0.85 + Math.sin(this.t * 20 + i * 1.3) * 0.15);
      if (near) { const d = b.position.z; toWorld(this, V3(Math.sin(this.ang) * d, 0.5, Math.cos(this.ang) * d), this._w); if (distToPlayer(this.ctx, this._w) < 0.22) { if (hurtPlayer(this.ctx, this._w.clone())) this.burst('fire', this._w.clone(), { count: 8 }); } }
    });
    if (balls.length && fxRoll(this) < dt * 6) { const b = balls[Math.floor(fxRoll(this) * balls.length)]; const d = b.position.z; this.burst('fire', toWorld(this, V3(Math.sin(this.ang) * d, 0.5, Math.cos(this.ang) * d)), { count: 1, size: 0.5 }); }
  }
}
const fireBar = {
  id: 'fire_bar', category: 'obstacles', label: 'Fire Bar', description: 'A spinning chain of fireballs',
  size: [1, 1, 1], scaleMode: 'none',
  props: {
    length: { type: 'number', label: 'Length (balls)', default: 6, min: 2, max: 14, step: 1 },
    speed: { type: 'number', label: 'Speed (deg/s)', default: 90, min: -360, max: 360, step: 10 },
    start: { type: 'number', label: 'Start angle', default: 0, min: 0, max: 360, step: 15 },
    double: { type: 'bool', label: 'Double-ended', default: false },
  },
  buildMesh: fireBarMesh, colliders: () => [box(1, 1, 1)],
  create: (part, ctx) => new FireBarEnt(part, ctx),
  editorGizmo: (part, kit) => { const R = 0.7 + (Math.round(clamp(num(part, 'length', 6), 2, 14)) - 1) * 0.52 + 0.27; const g = kit.group(); g.add(arc([0, 0.5, 0], R, 0, Math.PI * 2, 'xz', 0xff8a3d, 48)); return unscaled(g); },
};

// =====================================================================================
// Saw blade on a track
// =====================================================================================
function sawBlade(kit) {
  const b = kit.group(); const disc = kit.cyl(0.85, 0.85, 0.1, 'metal', 28); disc.rotation.z = Math.PI / 2; disc.position.x = -0.05; b.add(disc);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; const t = kit.cone(0.13, 0.28, 'snow', 4); t.position.set(0, Math.cos(a) * 0.8, Math.sin(a) * 0.8); t.rotation.x = a; t.position.y += 0; b.add(t); }
  const hub = kit.cyl(0.25, 0.25, 0.22, 'red', 12); hub.rotation.z = Math.PI / 2; hub.position.x = -0.11; b.add(hub);
  const holes = kit.cyl(0.55, 0.55, 0.12, 'metalDark', 6); holes.rotation.z = Math.PI / 2; holes.position.x = -0.06; holes.scale.set(1, 1, 1); b.add(holes);
  return b;
}
function sawMesh(part, kit) {
  const o = vec3(part, 'offset', [0, 0, 6]); const end = V3(...o); const g = kit.group();
  const len = Math.hypot(o[0], o[2]); const yawT = Math.atan2(o[0], o[2]);
  if (len > 0.1 && Math.abs(o[1]) < 0.01) { const tr = kit.box(0.35, 0.12, len + 1.2, 'black'); tr.position.set(o[0] / 2, 0, o[2] / 2); tr.rotation.y = yawT; g.add(tr);
    for (const s of [-1, 1]) { const rl = kit.box(0.12, 0.16, len + 1.2, 'yellow'); rl.position.set(o[0] / 2 + Math.cos(yawT) * s * 0.25, 0, o[2] / 2 - Math.sin(yawT) * s * 0.25); rl.rotation.y = yawT; g.add(rl); } }
  else { const ln = end.length(); if (ln > 0.1) { const rod = kit.cyl(0.05, 0.05, ln, 'metalDark', 6); rod.geometry.translate(0, 0, 0); rod.quaternion.setFromUnitVectors(V3(0, 1, 0), end.clone().normalize()); rod.position.set(0, 0.3, 0); g.add(rod); } }
  const mover = kit.group(); mover.position.y = 0.3; mover.rotation.y = len > 0.1 ? yawT : 0; g.add(mover);
  const spin = sawBlade(kit); const sp = kit.group(spin); mover.add(sp);
  g.userData.refs = { mover, spin, end, sp };
  return g;
}
class SawEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.end = this.refs.end || V3(0, 0, 6); this.speed = Math.max(0.2, num(part, 'speed', 4)); this.pause = num(part, 'pause', 0.3); this.s = 0; this.dir = 1; this.wait = 0; this.len = Math.max(0.01, this.end.length()); this._w = new THREE.Vector3(); }
  step(dt) {
    if (this.wait > 0) this.wait -= dt; else { this.s += (this.dir * this.speed * dt) / this.len; if (this.s >= 1) { this.s = 1; this.dir = -1; this.wait = this.pause; } if (this.s <= 0) { this.s = 0; this.dir = 1; this.wait = this.pause; } }
    const e = this.s * this.s * (3 - 2 * this.s); const { mover, sp } = this.refs;
    if (mover) mover.position.set(this.end.x * e, 0.3 + this.end.y * e, this.end.z * e);
    if (sp) sp.rotation.x -= dt * 18;
    if (mover) { toWorld(this, mover.position, this._w); if (distToPlayer(this.ctx, this._w) < 0.75) { if (hurtPlayer(this.ctx, this._w.clone(), { knockback: 10 })) { this.sfx('break', { pitch: 1.8, volume: 0.5 }); this.burst('sparkle', this._w.clone(), { count: 8, color: 0xffd23f }); } } }
    if (fxRoll(this) < dt * 8 && mover) this.burst('sparkle', toWorld(this, V3(mover.position.x, mover.position.y - 0.25, mover.position.z)), { count: 1, color: 0xffe066, speed: 3 });
  }
}
const saw = {
  id: 'saw', category: 'obstacles', label: 'Buzz Saw', description: 'A spinning blade that zips along its track',
  size: [1.8, 1.2, 1.8], scaleMode: 'none',
  props: { offset: { type: 'vec3', label: 'Track end', default: [0, 0, 6] }, speed: { type: 'number', label: 'Speed', default: 4, min: 0.5, max: 14, step: 0.5 }, pause: { type: 'number', label: 'Pause (s)', default: 0.3, min: 0, max: 4, step: 0.1 } },
  buildMesh: sawMesh,
  create: (part, ctx) => new SawEnt(part, ctx),
  editorGizmo: (part, kit) => { const o = vec3(part, 'offset', [0, 0, 6]); const g = kit.group(); g.add(line([V3(0, 0.3, 0), V3(o[0], o[1] + 0.3, o[2])], 0xff6a6a)); const gh = ghost(kit, sawBlade(kit), 0xff6a6a, 0.3); gh.position.set(o[0], o[1] + 0.3, o[2]); gh.rotation.y = Math.atan2(o[0], o[2]); g.add(gh); return unscaled(g); },
};

// =====================================================================================
// Thwomper (crusher block)
// =====================================================================================
function thwMesh(part, kit) {
  const g = kit.group(); const body = kit.group(); g.add(body);
  body.add(kit.roundedBox(2.4, 2.4, 2.4, 0.18, 0x8a7fb0));
  for (const y of [0.35, 2.05]) { const band = kit.box(2.46, 0.22, 2.46, 'metalDark'); band.position.y = y - 0.11; body.add(band); }
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; for (const y of [0.25, 1.95]) { const r = kit.sphere(0.08, 'metal'); r.position.set(Math.sin(a) * 1.73, y, Math.cos(a) * 1.73); body.add(r); } }
  const face = kit.group(); face.position.set(0, 1.25, 1.21); body.add(face);
  const eyes = kit.eyes(0.26, 0.42); eyes.position.y = 0.15; face.add(eyes);
  const brows = []; for (const sx of [-1, 1]) { const b = kit.box(0.55, 0.13, 0.12, 'black'); b.position.set(sx * 0.42, 0.5, 0.05); b.rotation.z = sx * 0.35; face.add(b); brows.push(b); }
  const mouth = kit.box(1.1, 0.34, 0.08, 'black'); mouth.position.set(0, -0.55, 0); face.add(mouth);
  for (let i = 0; i < 5; i++) { const t = kit.box(0.18, 0.28, 0.06, 'white'); t.position.set(-0.4 + i * 0.2, -0.52, 0.04); face.add(t); }
  const bottom = kit.box(2.2, 0.1, 2.2, 'metalDark'); bottom.position.y = -0.04; body.add(bottom);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const sp = kit.cone(0.16, 0.22, 'metal', 6); sp.rotation.x = Math.PI; sp.position.set((i - 1) * 0.7, 0.18, (j - 1) * 0.7); body.add(sp); }
  g.userData.refs = { body, brows, eyes };
  return g;
}
class Thwomper extends Mech {
  constructor(part, ctx) { super(part, ctx); this.state = 'idle'; this.timer = 0; this.vy = 0; this.range = num(part, 'range', 1.2); this.drop = num(part, 'drop', 12); this.waitT = num(part, 'wait', 1); this.cd = 0; this._p = this.home.clone(); }
  findFloor() {
    const w = this.ctx.world; const sy = this.scale?.y || 1; let y = this.home.y - this.drop;
    try { const g = w?.groundAt?.(this.home.x, this.home.z, this.home.y - 0.05, this.drop); if (g && Number.isFinite(g.y)) y = Math.max(y, g.y); } catch (e) { /* */ }
    void sy; return y;
  }
  step(dt) {
    const p = this.player; const l = this.playerLocal(); const half = 1.2 * (this.scale?.x || 1); const pr = p?.radius ?? 0.4;
    const under = l && Math.abs(l.x) < 1.2 + pr && Math.abs(l.z) < 1.2 + pr;
    this.cd -= dt; const { body, brows = [] } = this.refs;
    if (this.state === 'idle') {
      if (body) body.position.y = Math.sin(this.t * 2) * 0.05;
      if (this.cd <= 0 && l && Math.abs(l.x) < 1.2 + this.range && Math.abs(l.z) < 1.2 + this.range && l.y < -0.2 && l.y > -this.drop - 1) { this.state = 'warn'; this.timer = 0; this.floorY = this.findFloor(); this.sfx('pound', { pitch: 1.8, volume: 0.4 }); }
    } else if (this.state === 'warn') {
      this.timer += dt; if (body) { body.position.x = Math.sin(this.t * 80) * 0.06; body.position.y = this.timer * 0.4; }
      if (this.timer > 0.35) { this.state = 'fall'; this.vy = 0; if (body) body.position.set(0, 0, 0); }
    } else if (this.state === 'fall') {
      this.vy = Math.max(this.vy - 90 * dt, -32); this._p.copy(this.pos); this._p.y += this.vy * dt;
      // crush check: player between our bottom and the floor
      if (p && under && l.y < 0 && l.y + (p.height ?? 1.6) > this.vy * dt) {
        if (this._p.y - p.pos.y < (p.height ?? 1.6)) {
          // shared crush primitive (systems/hazards.js): flattened + dizzy, shoved out sideways; then out of the block's footprint
          const dx = l.x >= 0 ? 1 : -1; crushPlayer(this.ctx, p, { from: this._p.clone().add(V3(0, 2, 0)), away: toWorld(this, V3(dx, 0, 0)).sub(this.pos), by: this });
          if (!p.dead) p.pos.copy(toWorld(this, V3(dx * (half + pr + 0.2), Math.max(l.y, this.floorY - this.pos.y), l.z)));
        }
      }
      crushEnemiesIn(this.ctx, this, 4, (q) => Math.abs(q.x) < 1.3 && Math.abs(q.z) < 1.3 && q.y < 0 && q.y + 1.2 > this._p.y - this.pos.y - 0.2);
      if (this._p.y <= this.floorY) {
        this._p.y = this.floorY; this.state = 'rest'; this.timer = 0;
        shake(this.ctx, 0.45, 300); this.sfx('pound', { pitch: 0.7 }); this.sfx('land', { pitch: 0.5 });
        for (const [x, z] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3], [0, 0]]) this.burst('dust', toWorld(this, V3(x, 0.1, z)).setY(this.floorY + 0.1), { count: 5, speed: 5 });
        this.burst('ring', V3(this.pos.x, this.floorY + 0.1, this.pos.z), { count: 1, size: 3 });
      }
      this.setPose(this._p, this.yaw);
    } else if (this.state === 'rest') {
      this.timer += dt; if (body) { const k = Math.max(0, 1 - this.timer * 6); body.scale.set(1 + 0.08 * k, 1 - 0.1 * k, 1 + 0.08 * k); }
      if (this.timer > this.waitT) this.state = 'rise';
    } else if (this.state === 'rise') {
      this._p.copy(this.pos); this._p.y = Math.min(this.home.y, this._p.y + 3 * dt); this.setPose(this._p, this.yaw);
      if (this._p.y >= this.home.y) { this.state = 'idle'; this.cd = 0.4; }
    }
    const angry = this.state === 'warn' || this.state === 'fall'; brows.forEach((b, i) => { b.rotation.z = (i ? -1 : 1) * -(angry ? 0.6 : 0.3); b.position.y = angry ? 0.42 : 0.5; });
  }
}
const thwomper = {
  id: 'thwomper', category: 'obstacles', label: 'Crusher Block', description: 'Grumpy stone block that slams down when you pass underneath',
  size: [2.4, 2.4, 2.4], scaleMode: 'none',
  props: { range: { type: 'number', label: 'Detect margin', default: 1.2, min: 0, max: 6, step: 0.2 }, drop: { type: 'number', label: 'Max drop', default: 12, min: 2, max: 30, step: 1 }, wait: { type: 'number', label: 'Rest time (s)', default: 1, min: 0.2, max: 5, step: 0.1 } },
  buildMesh: thwMesh, colliders: () => [box(2.4, 2.4, 2.4)],
  create: (part, ctx) => new Thwomper(part, ctx),
  editorGizmo: (part, kit) => { const d = num(part, 'drop', 12); const g = kit.group(); for (const [x, z] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) g.add(dashed(V3(x, 0, z), V3(x, -d, z), 0xb39ddb, 0.6)); g.add(arrowHead(kit, V3(0, -1, 0), V3(0, -1, 0), 0xb39ddb, 0.6)); return unscaled(g); },
};

// =====================================================================================
// Flame jet
// =====================================================================================
function flameMesh(part, kit) {
  const g = kit.group(); g.add(kit.cyl(0.6, 0.7, 0.3, 'metalDark', 8));
  const noz = kit.cyl(0.32, 0.4, 0.25, 'metal', 10); noz.position.y = 0.3; g.add(noz);
  const hole = kit.cyl(0.24, 0.24, 0.02, 'black', 10); hole.position.y = 0.55; g.add(hole);
  const flame = kit.group(); flame.position.y = 0.55; g.add(flame);
  const outer = kit.cone(0.6, 3.4, 0xff4a1a, 7, { emissive: 0xff3000, transparent: true, opacity: 0.75 }); outer.castShadow = false; flame.add(outer);
  const inner = kit.cone(0.38, 2.6, 'orange', 7, { emissive: 0xff8a00 }); inner.castShadow = false; flame.add(inner);
  const core = kit.cone(0.2, 1.5, 0xfff3b0, 6, { emissive: 0xffe060 }); core.castShadow = false; flame.add(core);
  for (let i = 0; i < 3; i++) { const t = kit.sphere(0.16, 'yellow', { emissive: 0xffb000 }); t.castShadow = false; t.position.set(Math.sin(i * 2.1) * 0.35, 0.4 + i * 0.6, Math.cos(i * 2.1) * 0.35); inner.add(t); }
  const lp = lamp(kit, 'red', 0.08); lp.position.set(0.55, 0.3, 0); g.add(lp);
  g.userData.refs = { flame, outer, inner, lamp: lp };
  return g;
}
class FlameJet extends Mech {
  constructor(part, ctx) { super(part, ctx); this.onT = num(part, 'onTime', 1.5); this.offT = num(part, 'offTime', 2); this.phase = num(part, 'phase', 0); this.h = num(part, 'height', 3.5); this.was = false; }
  step(dt) {
    const c = cycle(this, this.onT, this.offT, this.phase, 0.6); const { flame, outer, inner, lamp: lp } = this.refs;
    if (c.on !== this.was) { this.was = c.on; if (c.on && this.player && this.player.pos.distanceTo(this.pos) < 16) this.sfx('fire', { pitch: 0.8 }); }
    if (flame) {
      const grow = c.on ? Math.min(1, c.k * this.onT / 0.12) * (c.k > 0.9 ? (1 - c.k) * 10 : 1) : c.warn ? 0.12 + fxRoll(this) * 0.06 : 0;
      flame.visible = grow > 0.01; const s = this.h / 3.4; flame.scale.set(0.9 + fxRoll(this) * 0.2, Math.max(0.01, grow * s * (0.92 + fxRoll(this) * 0.16)), 0.9 + fxRoll(this) * 0.2);
      if (inner) inner.rotation.y += dt * 9; if (outer) outer.rotation.y -= dt * 6;
    }
    if (lp) lp.visible = c.warn ? Math.floor(this.t * 14) % 2 === 0 : c.on;
    if (c.warn && fxRoll(this) < dt * 10) this.burst('smoke', this.world(0, 0.7, 0), { count: 1, size: 0.5 });
    if (c.on) {
      if (fxRoll(this) < dt * 14) this.burst('fire', this.world(0, 0.6 + fxRoll(this) * this.h, 0), { count: 1 });
      const l = this.playerLocal(); if (l && Math.hypot(l.x, l.z) < 0.55 + 0.4 && l.y < 0.55 + this.h && l.y > -1.2) hurtPlayer(this.ctx, this.world(0, l.y - 0.5, 0), { knockback: 9 });
    }
  }
}
const flameJet = {
  id: 'flame_jet', category: 'obstacles', label: 'Flame Jet', description: 'Sputters a warning, then blasts a pillar of fire',
  size: [1.4, 0.55, 1.4], scaleMode: 'none',
  props: { ...timedProps(1.5, 2), height: { type: 'number', label: 'Flame height', default: 3.5, min: 1, max: 8, step: 0.5 } },
  buildMesh: flameMesh, colliders: () => [cyl(0.65, 0.55)],
  create: (part, ctx) => new FlameJet(part, ctx),
};

// =====================================================================================
// Laser gate
// =====================================================================================
const BEAM_Y = [0.45, 1.15, 1.85];
function laserMesh(part, kit) {
  const g = kit.group(); const sig = str(part, 'mode', 'timed') === 'signal'; const c = sig ? chanColor(chan(part)) : 0xff3355;
  for (const sx of [-1, 1]) { const p = kit.roundedBox(0.5, 2.4, 0.5, 0.08, 'metalDark'); p.position.x = sx * 2; g.add(p); const cap = kit.cyl(0.28, 0.3, 0.2, 'red', 12); cap.position.set(sx * 2, 2.4, 0); g.add(cap);
    for (const y of BEAM_Y) { const em = kit.cyl(0.11, 0.11, 0.12, c, 10, { emissive: c }); em.rotation.z = Math.PI / 2; em.position.set(sx * 1.75 + (sx < 0 ? 0.12 : 0), y, 0); g.add(em); } }
  const beams = kit.group(); g.add(beams);
  for (const y of BEAM_Y) { const b = kit.cyl(0.045, 0.045, 3.5, 0xff6680, 8, { emissive: 0xff2050 }); b.castShadow = false; b.geometry.translate(0, -1.75, 0); b.rotation.z = Math.PI / 2; b.position.y = y; beams.add(b); }
  if (sig) track(part, g.children[0], 'receiver');
  g.userData.refs = { beams };
  return g;
}
class LaserGate extends Mech {
  constructor(part, ctx) { super(part, ctx); this.mode = str(part, 'mode', 'timed'); this.channel = chan(part); this.sig = false; try { this.sig = !!ctx.signals?.get?.(this.channel); } catch (e) { /* */ } this.onT = num(part, 'onTime', 2); this.offT = num(part, 'offTime', 1.5); this.phase = num(part, 'phase', 0); this.was = true; }
  onSignal(ch, on) { if (ch === this.channel) this.sig = !!on; }
  step(dt) {
    let on = true, warn = false;
    if (this.mode === 'signal') on = !this.sig; else { const c = cycle(this, this.onT, this.offT, this.phase, 0.5); on = c.on; warn = c.warn; }
    const b = this.refs.beams;
    if (b) { b.visible = on || (warn && Math.floor(this.t * 16) % 2 === 0); b.children.forEach((m, i) => { m.scale.set(1, 1, 1); m.scale.x = on ? 1 + Math.sin(this.t * 40 + i) * 0.25 : 0.4; m.scale.z = m.scale.x; }); }
    if (on !== this.was) { this.was = on; if (this.player && this.player.pos.distanceTo(this.pos) < 14) this.sfx('shoot', { pitch: on ? 1.8 : 0.9, volume: 0.35 }); }
    if (on) { const l = this.playerLocal(); const p = this.player;
      if (l && Math.abs(l.x) < 1.75 && Math.abs(l.z) < 0.1 + (p.radius ?? 0.4) && BEAM_Y.some((y) => y > l.y && y < l.y + (p.height ?? 1.6))) {
        if (hurtPlayer(this.ctx, this.world(l.x, l.y + 0.8, -Math.sign(l.z || 1) * 0.6), { knockback: 8 })) { this.burst('sparkle', this.world(l.x, l.y + 1, 0), { count: 10, color: 0xff3355 }); this.sfx('fire', { pitch: 1.5 }); }
      } }
  }
}
const laserGate = {
  id: 'laser_gate', category: 'obstacles', label: 'Laser Gate', description: 'Beams blink on and off (or switch off by signal)',
  size: [4.5, 2.6, 0.6], scaleMode: 'none', linkGroup: 'receiver',
  props: { mode: { type: 'select', label: 'Mode', options: ['timed', 'signal'], default: 'timed' }, channel: { type: 'channel', label: 'Channel (signal mode: ON disables)', default: 'A' }, ...timedProps(2, 1.5) },
  buildMesh: laserMesh, colliders: () => [box(0.5, 2.4, 0.5, [-2, 0, 0]), box(0.5, 2.4, 0.5, [2, 0, 0])],
  create: (part, ctx) => new LaserGate(part, ctx),
  editorGizmo: (part) => (str(part, 'mode', 'timed') === 'signal' ? channelLinks(part, ['switch'], 1.2) : new THREE.Group()),
};

// =====================================================================================
// Falling icicles
// =====================================================================================
function icicleMesh(part, kit) {
  const g = kit.group(); const top = kit.roundedBox(1.4, 0.35, 1.4, 0.12, 'snow'); top.position.y = 1.6; g.add(top);
  const drop = kit.group(); g.add(drop);
  for (const [x, z, h] of [[0, 0, 1.6], [0.4, 0.3, 1.0], [-0.42, 0.25, 1.2], [0.1, -0.42, 0.9], [-0.3, -0.3, 0.7]]) { const c = kit.cone(0.2 + h * 0.06, h, 'ice', 6, { transparent: true, opacity: 0.88 }); c.rotation.x = Math.PI; c.position.set(x, 1.6, z); drop.add(c); }
  g.userData.refs = { drop };
  return g;
}
class Icicle extends Mech {
  constructor(part, ctx) { super(part, ctx); this.state = 'idle'; this.timer = 0; this.vy = 0; this.y = 0; this.respawn = num(part, 'respawn', 4); }
  step(dt) {
    const d = this.refs.drop; const l = this.playerLocal();
    if (this.state === 'idle') {
      if (d) { d.position.set(0, 0, 0); }
      if (l && Math.hypot(l.x, l.z) < 1.4 && l.y < 0 && l.y > -16) { this.state = 'shake'; this.timer = 0; this.sfx('break', { pitch: 2, volume: 0.3 }); const g = (() => { try { return this.ctx.world?.groundAt?.(this.pos.x, this.pos.z, this.pos.y - 0.05, 30); } catch (e) { return null; } })(); this.floor = g && Number.isFinite(g.y) ? g.y - this.pos.y : -20; }
    } else if (this.state === 'shake') {
      this.timer += dt; if (d) d.position.x = Math.sin(this.t * 70) * 0.05; if (this.timer > 0.45) { this.state = 'fall'; this.vy = 0; this.y = 0; }
    } else if (this.state === 'fall') {
      this.vy -= 40 * dt; this.y += this.vy * dt; if (d) d.position.set(0, this.y, 0);
      const tip = this.world(0, this.y + 0.6, 0); if (distToPlayer(this.ctx, tip) < 0.5) { if (hurtPlayer(this.ctx, tip.clone().add(V3(0, 1, 0)), { knockback: 6 })) this.shatter(); }
      if (this.y <= this.floor) this.shatter();
    } else if (this.state === 'gone') {
      this.timer += dt; if (this.timer > this.respawn) { this.state = 'grow'; this.timer = 0; if (d) { d.visible = true; d.position.set(0, 0, 0); } }
    } else if (this.state === 'grow') {
      this.timer += dt; const k = Math.min(1, this.timer / 0.6); if (d) { d.scale.set(1, k, 1); d.position.y = 1.6 * (1 - k); } if (k >= 1) this.state = 'idle';
    }
  }
  shatter() { const d = this.refs.drop; const at = this.world(0, this.y + 0.3, 0); this.state = 'gone'; this.timer = 0; if (d) d.visible = false; this.burst('debris', at, { count: 12, color: 0xbfeaff }); this.burst('sparkle', at, { count: 6, color: 0xffffff }); const p = this.player; if (p && p.pos.distanceTo(at) < 20) sfx(this.ctx, 'break', at, { pitch: 1.5 }); }
}
const icicles = {
  id: 'falling_icicle', category: 'obstacles', label: 'Icicle Drop', description: 'Hangs high and drops when you walk beneath it',
  size: [1.4, 1.95, 1.4], scaleMode: 'none',
  props: { respawn: { type: 'number', label: 'Regrow (s)', default: 4, min: 1, max: 20, step: 0.5 } },
  buildMesh: icicleMesh, colliders: () => [box(1.4, 0.35, 1.4, [0, 1.6, 0])],
  create: (part, ctx) => new Icicle(part, ctx),
  editorGizmo: (part, kit) => { const g = kit.group(); g.add(dashed(V3(0, 0, 0), V3(0, -8, 0), 0xbfeaff)); g.add(arrowHead(kit, V3(0, -8, 0), V3(0, -1, 0), 0xbfeaff, 0.4)); return unscaled(g); },
};

// =====================================================================================
// Cannonball launcher (spawns proj_cannonball from stream C, falls back to mech_cannonball)
// =====================================================================================
function launcherMesh(part, kit) {
  const g = kit.group(); g.add(kit.roundedBox(2, 1.4, 2, 0.12, 'black'));
  const band = kit.box(2.06, 0.25, 2.06, 'red'); band.position.y = 0.55; g.add(band);
  const skull = kit.group(); skull.position.set(0, 0.9, -1.02); g.add(skull);
  const head = kit.roundedBox(1.0, 0.9, 1.0, 0.25, 'black'); head.position.y = 0.6; g.add(head);
  const barrel = kit.group(); barrel.position.set(0, 1.05, 0); g.add(barrel);
  const tube = kit.cyl(0.42, 0.48, 1.4, 'metalDark', 16); tube.rotation.x = Math.PI / 2; barrel.add(tube);
  const lip = kit.mesh(new THREE.TorusGeometry(0.43, 0.1, 8, 20), 'red'); lip.position.z = 1.4; barrel.add(lip);
  const eyesL = kit.eyes(0.13, 0.22); eyesL.position.set(0, 1.2, 0.5); g.add(eyesL);
  const lp = lamp(kit, 'yellow', 0.1); lp.position.set(0, 1.55, 0); g.add(lp);
  void skull; g.userData.refs = { barrel, lamp: lp };
  return g;
}
class Launcher extends Mech {
  constructor(part, ctx) { super(part, ctx); this.interval = Math.max(0.8, num(part, 'interval', 3)); this.speed = num(part, 'speed', 8); this.timer = this.interval * 0.6 + num(part, 'phase', 0); this.range = num(part, 'range', 30); }
  step(dt) {
    this.timer -= dt; const { barrel, lamp: lp } = this.refs; const p = this.player; const inRange = p && p.pos.distanceTo(this.pos) < this.range;
    const warn = this.timer < 0.5 && inRange;
    if (barrel) { const k = warn ? 1 - this.timer / 0.5 : 0; barrel.scale.set(1 + k * 0.15, 1 + k * 0.15, 1 - k * 0.1); barrel.position.z = damp(barrel.position.z, 0, 0.1, dt); }
    if (lp) lp.visible = warn ? Math.floor(this.t * 14) % 2 === 0 : true;
    if (this.timer <= 0) {
      this.timer = this.interval; if (!inRange) return;
      const muzzle = toWorld(this, V3(0, 1.05 - 0.45, 1.6)); const v = dirWorld(this.yaw, 0, 0, this.speed);
      const type = this.ctx.registry?.getDef?.('proj_cannonball') ? 'proj_cannonball' : 'mech_cannonball';
      spawnPart(this.ctx, type, muzzle, this.yaw, { speed: this.speed }, v);
      if (barrel) barrel.position.z = -0.35;
      this.sfx('cannon', { volume: 0.7 }); this.burst('smoke', toWorld(this, V3(0, 1.05, 1.7)), { count: 10, size: 0.9 }); shake(this.ctx, p && p.pos.distanceTo(this.pos) < 8 ? 0.15 : 0, 120);
    }
  }
}
class Cannonball extends Actor {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.45, height: 0.9, gravity: 0, hp: 1 }); this.age = 0;
    const v = part.vel; const sp = num(part, 'speed', 8); if (Array.isArray(v)) this.body.vel.set(+v[0] || 0, +v[1] || 0, +v[2] || 0); else this.body.vel.copy(dirWorld(this.yaw, 0, 0, sp));
    this.v0 = this.body.vel.clone();
  }
  update(dt, ctx) {
    if (this.dead) return; ctx = ctx || this.ctx; this.age += dt; const b = this.body;
    b.pos.addScaledVector(this.v0, dt); this.setPose(b.pos, this.yaw);
    let hitWall = false; try { const r = ctx.world?.raycast?.(b.pos.clone().add(V3(0, 0.45, 0)), this.v0.clone().normalize(), 0.5, 1); hitWall = !!r; } catch (e) { /* */ }
    const p = getPlayer(ctx);
    if (p) { const c = this.pos.clone().add(V3(0, 0.45, 0)); const d = distToPlayer(ctx, c); if (d < 0.45) this.onPlayerContact(p, { kind: p.pos.y > c.y + 0.1 && (p.vel?.y ?? 0) <= 0 ? 'stomp' : 'side' }); }
    if (hitWall || this.age > 10) this.die('poof');
  }
  onPlayerContact(p, c) { if (this.dead) return; if (c?.kind === 'stomp') { try { p.bounce?.(12); } catch (e) { /* */ } sfx(this.ctx, 'stomp', this.pos.clone()); this.die('squash'); } else hurtPlayer(this.ctx, this.pos.clone().add(V3(0, 0.45, 0)), { knockback: 9 }); }
  onHit() { this.die('poof'); }
  die() { if (this.dead) return; this.dead = true; burst(this.ctx, 'poof', this.pos.clone().add(V3(0, 0.45, 0)), { count: 8 }); this.destroy(); }
}
const launcher = {
  id: 'cannonball_launcher', category: 'obstacles', label: 'Boom Blaster', description: 'Fires cannonballs straight ahead on a timer',
  size: [2, 2, 2], scaleMode: 'none',
  props: { interval: { type: 'number', label: 'Interval (s)', default: 3, min: 1, max: 12, step: 0.5 }, speed: { type: 'number', label: 'Ball speed', default: 8, min: 3, max: 20, step: 0.5 }, phase: { type: 'number', label: 'Delay (s)', default: 0, min: 0, max: 10, step: 0.5 }, range: { type: 'number', label: 'Wake range', default: 30, min: 8, max: 80, step: 2 } },
  buildMesh: launcherMesh, colliders: () => [box(2, 1.5, 2)],
  create: (part, ctx) => new Launcher(part, ctx),
  editorGizmo: (part, kit) => { const g = kit.group(); g.add(dashed(V3(0, 0.6, 1.2), V3(0, 0.6, 12), 0xff6a6a)); g.add(arrowHead(kit, V3(0, 0.6, 12), V3(0, 0, 1), 0xff6a6a, 0.5)); return unscaled(g); },
};
const cannonballDef = {
  id: 'mech_cannonball', category: 'obstacles', label: 'Cannonball', hidden: true, size: [0.9, 0.9, 0.9], scaleMode: 'none', props: {},
  buildMesh: (part, kit) => { const g = kit.group(kit.sphere(0.45, 'black')); const s = kit.sphere(0.12, 'white'); s.position.set(-0.18, 0.65, 0.25); g.add(s); return g; },
  create: (part, ctx) => new Cannonball(part, ctx),
};

// =====================================================================================
// Wind gust zone
// =====================================================================================
function windMesh(part, kit) {
  const g = kit.group(); const zone = kit.box(4, 3, 4, 0xbfeaff, { transparent: true, opacity: 0.12 }); zone.castShadow = false; zone.receiveShadow = false; g.add(zone);
  const arrows = kit.group(); g.add(arrows);
  for (const x of [-1.2, 0, 1.2]) { const a = arrowMesh(kit, 2.2, 'white', 0.07); a.rotation.x = Math.PI / 2; a.position.set(x, 0.08, -1.1); arrows.add(a); }
  g.userData.refs = { zone, arrows };
  return g;
}
class WindZone extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.strength = num(part, 'strength', 7); this.mode = str(part, 'mode', 'gusts'); this.onT = num(part, 'onTime', 2); this.offT = num(part, 'offTime', 2); this.phase = num(part, 'phase', 0); this.pow = 0;
    if (this.refs.zone) this.refs.zone.visible = false; if (this.refs.arrows) this.refs.arrows.visible = false;
    const m = ctx.kit.mat(0xffffff, { transparent: true, opacity: 0.6 }); this.geo = new THREE.BoxGeometry(0.04, 0.04, 1.1); this.streaks = [];
    for (let i = 0; i < 16; i++) { const s = new THREE.Mesh(this.geo, m); s.position.set((fxRoll(this) - 0.5) * 3.6, 0.3 + fxRoll(this) * 2.4, (fxRoll(this) - 0.5) * 4); s.userData.passable = "wind streak"; s.userData.v = 0.8 + fxRoll(this) * 0.5; this.object3D.add(s); this.streaks.push(s); }
  }
  step(dt) {
    const on = this.mode === 'constant' ? true : cycle(this, this.onT, this.offT, this.phase, 0.4).on; this.pow = damp(this.pow, on ? 1 : 0, 0.25, dt);
    const sz = this.scale?.z || 1;
    for (const s of this.streaks) { s.position.z += (this.strength * s.userData.v * (0.15 + this.pow) * dt) / sz; if (s.position.z > 2) { s.position.z = -2; s.position.x = (fxRoll(this) - 0.5) * 3.6; } s.scale.z = 0.3 + this.pow * 1.2; s.visible = this.pow > 0.05 || fxRoll(this) < 0.3; }
    const p = this.player; const l = this.playerLocal();
    if (p && l && this.pow > 0.05 && Math.abs(l.x) < 2 && Math.abs(l.z) < 2 && l.y > -1 && l.y < 3) {
      const v = dirWorld(this.yaw, 0, 0, this.strength * this.pow);
      try { if (p.addExternalVelocity) p.addExternalVelocity(v); else p.pos.addScaledVector(v, dt); } catch (e) { /* */ }
      if (fxRoll(this) < dt * 2) this.sfx('whoosh', { volume: 0.25 });
    }
  }
  dispose() { this.geo?.dispose(); }
}
const windZone = {
  id: 'wind_zone', category: 'obstacles', label: 'Gust Zone', description: 'Invisible wind that pushes you along its arrows in gusts',
  size: [4, 3, 4], scaleMode: 'xyz',
  props: { strength: { type: 'number', label: 'Push speed', default: 7, min: 1, max: 20, step: 0.5 }, mode: { type: 'select', label: 'Mode', options: ['gusts', 'constant'], default: 'gusts' }, ...timedProps(2, 2) },
  buildMesh: windMesh,
  create: (part, ctx) => new WindZone(part, ctx),
};

// =====================================================================================
// Electric floor
// =====================================================================================
function elecMesh(part, kit) {
  const g = kit.group(); g.add(kit.roundedBox(2, 0.3, 2, 0.05, 'metalDark'));
  const plate = kit.trim(kit.box(1.8, 0.04, 1.8, 0x2a3550)); plate.position.y = 0.3; g.add(plate); // V2-11: trims win over the base at any size
  for (let i = -1; i <= 1; i++) { const a = kit.trim(kit.box(1.8, 0.02, 0.06, 'teal'), 2); a.position.set(0, 0.34, i * 0.6); g.add(a); const b = kit.trim(kit.box(0.06, 0.02, 1.8, 'teal'), 2); b.position.set(i * 0.6, 0.34, 0); g.add(b); }
  const bolts = kit.group(); g.add(bolts);
  // Keep the arcs narrow even when a builder stretches just one axis.
  const sx = Math.max(1, Math.abs(part.scale?.[0] || 1));
  const sz = Math.max(1, Math.abs(part.scale?.[2] || 1));
  bolts.scale.set(1 / sx, 1, 1 / sz);
  for (let i = 0; i < 6; i++) { const b = kit.box(0.06, 0.55, 0.06, 0xbff6ff, { emissive: 0x66e0ff }); b.castShadow = false; bolts.add(b); }
  bolts.visible = false;
  g.userData.refs = { plate, bolts, sx, sz };
  return g;
}
class ElecFloor extends Mech {
  constructor(part, ctx) { super(part, ctx); this.onT = num(part, 'onTime', 1.5); this.offT = num(part, 'offTime', 2); this.phase = num(part, 'phase', 0); this.was = false; }
  step(dt) {
    const c = cycle(this, this.onT, this.offT, this.phase, 0.6); const { plate, bolts } = this.refs; const kit = this.ctx.kit;
    if (c.on !== this.was) { this.was = c.on; if (plate) { setMat(plate, c.on ? glow(kit, 0x66e0ff) : kit.mat(0x2a3550)); kit.trim(plate); } if (c.on && this.player && this.player.pos.distanceTo(this.pos) < 14) this.sfx('shoot', { pitch: 0.6, volume: 0.4 }); }
    if (bolts) {
      // Keep a steady warning pulse. Reposition each group of sparks together
      // so slow frames and fast displays see the same rate of change.
      const tick = Math.floor(this.t * 18);
      const visible = c.on || (c.warn && tick % 6 < 3);
      if (visible && (!bolts.visible || tick !== this.sparkTick || c.on !== this.sparkLive)) {
        this.sparkTick = tick; this.sparkLive = c.on;
        bolts.children.forEach((b,i) => {
          const x = (i % 3 - 1) * .56 + (fxRoll(this) - .5) * .46;
          const z = (i < 3 ? -.4 : .4) + (fxRoll(this) - .5) * .64;
          b.position.set(x * this.refs.sx, .39, z * this.refs.sz);
          b.rotation.set((fxRoll(this) - .5) * .94, fxRoll(this) * 3, (fxRoll(this) - .5) * .94);
          b.scale.y = c.on ? .6 + fxRoll(this) : .4;
        });
      }
      bolts.visible = visible;
    }
    if (c.warn && fxRoll(this) < dt * 8) this.burst('sparkle', this.world((fxRoll(this) - 0.5) * 1.6, 0.35, (fxRoll(this) - 0.5) * 1.6), { count: 1, color: 0x66e0ff });
    if (c.on) { const l = this.playerLocal(); if (l && Math.abs(l.x) < 1.05 && Math.abs(l.z) < 1.05 && l.y < 0.6 && l.y > -0.5) { if (hurtPlayer(this.ctx, this.world(l.x * 0.5, -0.5, l.z * 0.5), { knockback: 6 })) { this.burst('sparkle', this.world(l.x, 0.6, l.z), { count: 14, color: 0x66e0ff }); this.sfx('hurt', { pitch: 1.6 }); } } }
  }
}
const elecFloor = {
  id: 'electric_floor', category: 'obstacles', label: 'Zap Floor', description: 'Crackles with electricity on a timer',
  size: [2, 0.35, 2], scaleMode: 'xz', props: timedProps(1.5, 2),
  buildMesh: elecMesh, colliders: () => [box(2, 0.32, 2)],
  create: (part, ctx) => new ElecFloor(part, ctx),
};

export default [spikes, spikeTrap, lava, rollingLog, swingHammer, pendulumAxe, fireBar, saw, thwomper, flameJet, laserGate, icicles, launcher, windZone, elecFloor, logDef, cannonballDef, ...moreHazards];
