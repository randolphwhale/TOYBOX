// fern Wave 4 rides, suits and new items (franchises_A.md 7.6 to 7.8).
//   Vehicles (defineVehicle): Bone Buggy (drift kart, rally handbrake: mud never bogs it), Log Raft (boat, row on the beat),
//     Trilo Wheel (curled trilobite mono-wheel: spins on the spot).
//   Power suits (defineSuit): Raptor Hide (sprint, bark run up vine / plant walls, pounce lunge; Pecking rank 2 so small beasts
//     flee), Frond Glider (hold Jump to glide on a leaf, spore lifts and updrafts carry you; Action curls you into a leaf-ball
//     that rolls through spike ferns). Pickups fern_suit_raptor_hide / fern_suit_frond_glider.
//   Items: Fossil Bone (carry to a Fossil Bridge), Honeycomb (food every beast accepts), Dew Gourd (waters a Grow Vine pot),
//     Roar Shell (a one-shot rank-4 roar).
import * as THREE from 'three';
import { defineVehicle } from '../../systems/vehicles/index.js';
import { defineProp } from '../../systems/api.js';
import { defineSuit, hasTag } from '../../play/player/suits.js';
import { GLIDE_FROM, SUIT_STATES, CLIMB_STATES } from '../../play/player/states.js';
import { Collectible, toWorld, burst, sound } from '../../gfx/partkit.js';
import { sensorCyl } from '../../collision/shapes.js';
import { FERN, frond } from './models.js';
import { roar } from './pecking.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const approach = (v, t, d) => (v < t ? Math.min(t, v + d) : Math.max(t, v - d));

// ================================================================== vehicles
function buggyMesh(kit) {
  const g = kit.group();
  const frame = kit.group(); frame.position.y = 0.55;
  for (const sx of [-1, 1]) { const rail = kit.cyl(0.08, 0.08, 2.4, FERN.bone, 6); rail.rotation.x = Math.PI / 2; rail.position.set(sx * 0.5, 0, -1.2); frame.add(rail); }
  for (const z of [-0.9, 0, 0.9]) { const rib = kit.cyl(0.06, 0.06, 1.1, FERN.bone, 6); rib.rotation.z = Math.PI / 2; rib.position.set(0.55, 0, z); frame.add(rib); }
  const seat = kit.roundedBox(0.8, 0.25, 0.8, 0.1, FERN.clay); seat.position.set(0, 0, -0.3); frame.add(seat);
  const skull = kit.blob(0.35, FERN.bone, undefined, 1, 0.8, 1.2); skull.position.set(0, -0.05, 1.25); frame.add(skull);
  for (const sx of [-1, 1]) { const horn = kit.cone(0.07, 0.4, FERN.bone, 6); horn.rotation.x = Math.PI / 2.4; horn.position.set(sx * 0.22, 0.15, 1.5); frame.add(horn); }
  const leaf = kit.blob(0.45, FERN.leaf, undefined, 1, 0.12, 1.6); leaf.position.set(0, 0.5, -1.0); leaf.rotation.x = -0.5; frame.add(leaf);
  g.add(frame);
  for (const [x, z, r] of [[-0.75, 0.8, 0.32], [0.75, 0.8, 0.32], [-0.8, -0.8, 0.42], [0.8, -0.8, 0.42]]) { const w = kit.mesh(new THREE.CylinderGeometry(r, r, 0.3, 12).rotateZ(Math.PI / 2), FERN.mud); w.position.set(x, r, z); g.add(w); const hub = kit.mesh(new THREE.CylinderGeometry(r * 0.45, r * 0.45, 0.34, 8).rotateZ(Math.PI / 2), FERN.bone); hub.position.set(x, r, z); g.add(hub); }
  g.userData.seat = [0, 0.95, -0.3];
  return g;
}
function raftMesh(kit) {
  const g = kit.group();
  for (let i = 0; i < 5; i++) { const l = kit.cyl(0.22, 0.22, 3.2, i % 2 ? FERN.mud : 0xa8703f, 10); l.rotation.x = Math.PI / 2; l.position.set(-0.9 + i * 0.45, 0.22, -1.6); g.add(l); }
  for (const z of [-1, 1]) { const tie = kit.box(2.3, 0.08, 0.14, FERN.jungle); tie.position.set(0, 0.4, z); g.add(tie); }
  const pole = kit.cyl(0.04, 0.04, 2.6, FERN.bone, 6); pole.rotation.z = 0.4; pole.position.set(0.8, 0.45, -0.6); g.add(pole);
  const sail = kit.blob(0.6, FERN.leaf, undefined, 0.1, 1.4, 1); sail.position.set(0, 0.5, -1.1); g.add(sail);
  g.userData.seat = [0, 0.48, 0.2];
  return g;
}
function triloWheelMesh(kit) {
  const g = kit.group(); const wheel = kit.group(); wheel.position.y = 0.75;
  // p2_reds (p2_coherence): it read as a ring of plain tiles; now a curled trilobite: banded segments with a raised axial lobe
  // and side spines, a domed head shield with compound eyes and feelers meeting the fan tail, a bone hub and a saddle
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU; const seg = kit.group(); seg.position.set(0, Math.cos(a) * 0.62, Math.sin(a) * 0.62); seg.rotation.x = -a; wheel.add(seg);
    seg.add(kit.roundedBox(0.66, 0.16, 0.42, 0.07, i % 2 ? 0x6a8aa8 : 0x5a7a98));
    const lobe = kit.roundedBox(0.22, 0.12, 0.4, 0.05, 0x8aa6c0); lobe.position.y = 0.1; seg.add(lobe);
    for (const sx of [-1, 1]) { const sp = kit.cone(0.05, 0.22, 0x3f5a74, 5); sp.rotation.z = -sx * Math.PI / 2; sp.position.set(sx * 0.4, 0.02, 0); seg.add(sp); }
  }
  for (const sx of [-1, 1]) { const hub = kit.cyl(0.16, 0.16, 0.08, 0xe6dcc0, 10); hub.rotation.z = Math.PI / 2; hub.position.set(sx * 0.3, 0, 0); wheel.add(hub); }
  g.add(wheel); const seat = kit.roundedBox(0.5, 0.18, 0.5, 0.06, FERN.clay); seat.position.set(0, 1.0, -0.1); g.add(seat);
  const head = kit.sphere(0.3, 0x7a98b6); head.scale.set(1.25, 0.6, 0.9); head.position.set(0, 1.0, 0.55); g.add(head);
  const eyes = kit.group(); for (const sx of [-1, 1]) { const e = kit.sphere(0.09, 0xffffff); e.position.set(sx * 0.17, 1.12, 0.66); eyes.add(e); const pu = kit.sphere(0.045, 0x1a1a22); pu.position.set(sx * 0.18, 1.13, 0.74); eyes.add(pu);
    const ant = kit.cyl(0.015, 0.02, 0.45, 0x3f5a74, 5); ant.position.set(sx * 0.12, 1.08, 0.86); ant.rotation.set(1.1, 0, -sx * 0.35); eyes.add(ant); } g.add(eyes);
  const tail = kit.cone(0.26, 0.3, 0x5a7a98, 7); tail.rotation.x = -2.4; tail.position.set(0, 1.08, -0.62); g.add(tail);
  g.userData.seat = [0, 1.25, -0.1];
  return g;
}
export const boneBuggy = defineVehicle({ id: 'fern_vh_bone_buggy', label: 'Bone Buggy', class: 'kart', franchise: 'fern', stats: { top: 19, acc: 3.0, turn: 2.0, mass: 5, hull: 5 }, traits: ['rally'], tier: 1,
  description: 'Fossil-framed kart on chunky log-roller wheels. Handbrake drifts on any surface, so mud and tar never bog it down. Press Interact next to it to get in', tags: ['fern', 'kart', 'bone', 'jungle'], buildMesh: (kit) => buggyMesh(kit) });
export const logRaft = defineVehicle({ id: 'fern_vh_log_raft', label: 'Log Raft', class: 'boat', franchise: 'fern', stats: { top: 9, acc: 2.4, turn: 1.4, mass: 4, hull: 6 }, traits: ['oars'], tier: 0, water: 'float',
  description: 'Five lashed palm logs and a leaf sail: pole it down rapids, row on the beat (alternate Jump taps) for long strokes. Press Interact next to it to get in', tags: ['fern', 'raft', 'river', 'rapids'], buildMesh: (kit) => raftMesh(kit) });
export const triloWheel = defineVehicle({ id: 'fern_vh_trilo_wheel', label: 'Trilo Wheel', class: 'bike', franchise: 'fern', stats: { top: 18, acc: 2.4, turn: 3.0, mass: 2, hull: 3 }, traits: ['spin'], tier: 1,
  description: 'A tame giant trilobite curled into a wheel with a saddle on top: zippy, turns on the spot, rolls up and down temple slides. Press Interact next to it to get in', tags: ['fern', 'trilobite', 'wheel', 'mono'], buildMesh: (kit) => triloWheelMesh(kit) });
export const VEHICLE_DEFS = [boneBuggy, logRaft, triloWheel].filter(Boolean);

// ================================================================== power suits
const isAir = (p) => !p.grounded || p._isAir(p.state);
const BUSY = new Set(['swim', 'ledge', 'climb', 'pound', 'poundLand', 'hurt', 'bonk', 'held', 'mounted', 'dead']);
const plainAir = (p) => isAir(p) && !SUIT_STATES.has(p.state) && !BUSY.has(p.state) && !CLIMB_STATES?.has?.(p.state);
const intoWall = (p, w) => p.wallT < 0.06 && w.mag > 0.2 && (w.x * p.wallN.x + w.z * p.wallN.z) < -0.4;
defineSuit({
  id: 'fern_raptor_hide', label: 'Raptor Hide', color: 0x3f8f6a, accent: 0xd9692b, P: 1, franchise: 'fern', aspects: ['nature'], tags: ['fern', 'raptor'],
  verb: 'Sprint like a raptor and run straight up bark, vines and leafy walls; small beasts of Thunderfern (Pecking rank 1) flee from you',
  actionHint: 'Pounce: a lunging leap that bowls over what it hits (once per jump)', limit: 'Bark runs only work on plants: stone stays stone',
  course: 'Jungle trunks and vine walls, pounce gaps',
  tune(t) { t.runSpeed *= 1.25; t.groundAccel *= 1.25; },
  step(p, dt, input, w, t) {
    const d = p.suit.data; if (p.grounded) { d.bark = 0; d.pounced = false; }
    if (d.lunge > 0) { d.lunge -= dt; p.suitHitAround?.(1.1, 'dash', { skip: d.hits || (d.hits = new Set()), up: 0.4 }); if (p.grounded && d.lunge < 0.25) d.lunge = 0; }
    else d.hits?.clear?.();
    // bark run: into a plant wall while airborne -> keep climbing for up to 0.9 s
    if (isAir(p) && !BUSY.has(p.state) && intoWall(p, w) && (d.bark || 0) < 0.9 && hasTag(p.body?.wallCollider, 'plant')) {
      d.bark = (d.bark || 0) + dt; p.vel.y = Math.max(p.vel.y, 8.5); if ((d.fxT = (d.fxT || 0) - dt) <= 0) { d.fxT = 0.08; p._burst?.('leaf', p.pos, { count: 2, speed: 2 }); p._audio?.('step_grass', { volume: 0.4 }); }
    }
    return false;
  },
  action(p, input, t) {
    const d = p.suit.data; if (d.pounced || BUSY.has(p.state)) return false;
    d.pounced = isAir(p); const f = p.forward; p.vel.x = f.x * 14; p.vel.z = f.z * 14; p.vel.y = Math.max(p.vel.y, 7); p.grounded = false; if (p.body) p.body.grounded = false;
    p.setState('jump'); p.jumpCutDone = true; d.lunge = 0.55; d.hits = new Set();
    p._audio?.('roar', { pitch: 2, volume: 0.5 }); p._burst?.('dust', p.pos, { count: 8 }); p.model?.squash?.(1.3); p._move_?.('pounce'); return true;
  },
});
defineSuit({
  id: 'fern_frond_glider', label: 'Frond Glider', color: 0x5cc04a, accent: 0xffb02e, P: 1, franchise: 'fern', aspects: ['nature', 'air'], tags: ['fern', 'glide', 'leaf'],
  verb: 'Hold Jump while falling to glide on a giant leaf; spore lifts and updrafts carry you up',
  actionHint: 'Curl into a leaf-ball: roll fast, bowl over small foes and pass through spike ferns. Press again to uncurl', limit: 'Rain soaks the leaf: you sink twice as fast',
  course: 'Canopy gaps, spore lifts, spike fern mazes',
  gauge: (p) => (p.state === 'hover' ? clamp(1 + p.vel.y / 6, 0, 1) : null),
  step(p, dt, input, w, t) {
    if (plainAir(p) && input.jump?.held && p.vel.y < 0 && (GLIDE_FROM.has(p.state) || p.state === 'longjump') && p.controlLock <= 0) { p.setState('hover'); p._audio?.('glide', { volume: 0.5 }); return true; }
    return false;
  },
  states: {
    hover(p, dt, input, w, t) {
      const wet = p.ctx.weather?.wet ? 2 : 1, sink = -2.0 * wet;
      p.vel.y = p.ext.y > 0 ? Math.max(p.vel.y, p.ext.y) : approach(p.vel.y, sink, 18 * dt);
      const top = t.runSpeed * 1.05; if (w.mag > 0) { p.vel.x = approach(p.vel.x, w.x * top, 14 * dt); p.vel.z = approach(p.vel.z, w.z * top, 14 * dt); p.yaw = Math.atan2(p.vel.x, p.vel.z); }
      if (!input.jump?.held || p.grounded) { p.setState(p.grounded ? 'idle' : 'fall'); return; }
      p._suitMove(dt, input, t);
      if (p.state === 'hover' && p.wallT === 0) p.setState('fall');
    },
    curl(p, dt, input, w, t) {
      const d = p.suit.data;
      if (p.grounded) { if (w.mag > 0) { p.vel.x += w.x * 16 * dt; p.vel.z += w.z * 16 * dt; } const sp = p.hSpeed, cap = t.runSpeed * 1.5; if (sp > cap) { p.vel.x *= cap / sp; p.vel.z *= cap / sp; } else if (w.mag < 0.1 && sp > 0) { const ns = Math.max(0, sp - 4 * dt); p.vel.x *= ns / sp; p.vel.z *= ns / sp; } p.vel.y = Math.min(p.vel.y, 0); if (p.bufferT > 0) { p.bufferT = 0; p.vel.y = t.jumpVel * 0.8; p.grounded = false; } }
      else p.vel.y = Math.max(p.vel.y - t.gravityDown * dt, -t.terminal);
      if (p.hSpeed > 0.5) p.yaw = Math.atan2(p.vel.x, p.vel.z);
      if (p.hSpeed > 6) p.suitHitAround?.(0.9, 'roll', { skip: d.hits || (d.hits = new Set()), up: 0.4 }); else d.hits?.clear?.();
      p._suitMove(dt, input, t);
    },
  },
  action(p, input, t) {
    const d = p.suit.data;
    if (p.state === 'curl') { p.setState(p.grounded ? 'idle' : 'fall'); p._audio?.('pop', { pitch: 1.3, volume: 0.5 }); return true; }
    if (BUSY.has(p.state)) return false;
    p.setState('curl'); d.hits = new Set(); p._audio?.('whoosh', { pitch: 1.4, volume: 0.5 }); p._burst?.('leaf', p.pos, { count: 8, speed: 3 }); p.model?.squash?.(0.7); p._move_?.('leafBall'); return true;
  },
  tune(t, p) { if (p.state === 'curl') t.lowHeight = 0.9; },
});

// suit pickups (a leafy pod on a stump; collecting puts the suit on)
class SuitPod extends Collectible {
  constructor(part, ctx, id) { super(part, ctx, { spinRate: 1.2, bobAmp: 0.1, radius: 0.8, centerY: 0.8 }); this.suitId = id; this.respawnT = Math.max(0, +(part.props?.respawn ?? 8)); this.away = 0; }
  update(dt, ctx) { if (this.away > 0) { this.away -= dt; if (this.away <= 0) { this.collected = false; this.object3D.visible = true; } return; } const p = ctx.player; if (p?.suit?.id === this.suitId && !this.collected) { this.spinNode && (this.spinNode.rotation.y += dt); return; } super.update(dt, ctx); }
  collect(ctx) { if (ctx.player?.suit?.id === this.suitId) return; super.collect(ctx); }
  onCollect(ctx) { try { ctx.player?.giveSuit?.(this.suitId); } catch (e) {} const p = toWorld(this, 0, 0.8, 0); sound(ctx, 'powerup', { pos: p }); burst(ctx, 'leaf', p, { count: 16, speed: 4 }); if (this.respawnT > 0) { this.away = this.respawnT; } }
  gone() { if (this.respawnT > 0) { this.object3D.visible = false; return; } super.gone?.(); }
}
function podMesh(kit, color, accent) {
  const root = kit.group(); const stump = kit.cyl(0.45, 0.55, 0.35, FERN.mud, 10); root.add(stump);
  const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.9; const pod = kit.blob(0.42, color, undefined, 1, 1.3, 1); pod.position.y = -0.5; spin.add(pod);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; const l = kit.blob(0.3, i % 2 ? FERN.leaf : FERN.jungle, undefined, 0.6, 0.12, 1.6); l.position.set(Math.sin(a) * 0.35, -0.55, Math.cos(a) * 0.35); l.rotation.y = a; l.rotation.x = 0.7; spin.add(l); }
  const band = kit.torus(0.38, 0.04, accent); band.rotation.x = Math.PI / 2; band.position.y = -0.1; spin.add(band); root.add(spin); return root;
}
const suitPickup = (id, suitId, label, color, accent, blurb) => ({ id, category: 'powerups', label, description: blurb, size: [1.2, 1.6, 1.2], scaleMode: 'none', tier: 1, tags: ['fern', 'suit', 'powerup', 'costume'],
  props: { respawn: { type: 'number', label: 'Comes back after (s)', default: 8, min: 0, max: 120, step: 1, tip: 'Seconds until the pod regrows after being taken (0 = once only)' } },
  buildMesh: (part, kit) => podMesh(kit, color, accent), colliders: () => [sensorCyl(0.7, 1.6)], create: (part, ctx) => new SuitPod(part, ctx, suitId) });
export const SUIT_DEFS = [
  suitPickup('fern_suit_raptor_hide', 'fern_raptor_hide', 'Raptor Hide Pod', 0x3f8f6a, 0xd9692b, 'Puts on the Raptor Hide suit: sprint, run up bark and vine walls, pounce (Action). Small Thunderfern beasts flee from you'),
  suitPickup('fern_suit_frond_glider', 'fern_frond_glider', 'Frond Glider Pod', 0x5cc04a, 0xffb02e, 'Puts on the Frond Glider suit: hold Jump to glide, ride spore lifts; Action curls you into a leaf-ball that rolls through spike ferns'),
];

// ================================================================== items
export const fossilBone = defineProp({ id: 'fern_fossil_bone', franchise: 'fern', label: 'Fossil Bone', category: 'items', description: 'A big old thigh bone: carry it to a Fossil Bridge pedestal (or throw it, it is heavy)',
  radius: 0.3, height: 0.5, mass: 1.6, bounce: 0.15, shape: 'box', carry: 'overhead', throwSpeed: 9, hit: { kind: 'blunt', damage: 1 }, tags: ['bone', 'fossil', 'carry', 'quest'],
  buildMesh: (kit) => { const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.25; const s = kit.cyl(0.09, 0.09, 0.9, FERN.bone, 8); s.rotation.z = Math.PI / 2; s.position.set(0.45, -0.1, 0); spin.add(s); for (const sx of [-1, 1]) for (const z of [-0.09, 0.09]) { const k = kit.sphere(0.14, FERN.bone); k.position.set(sx * 0.48, -0.25, z); spin.add(k); } return kit.group(spin); } });
export const honeycomb = defineProp({ id: 'fern_honeycomb', franchise: 'fern', label: 'Honeycomb', category: 'items', description: 'Dripping wild honeycomb: EVERY Thunderfern beast loves it, meat-eater or plant-eater. Throw it near one to tame it a step',
  radius: 0.28, height: 0.45, mass: 0.5, bounce: 0.1, shape: 'box', carry: 'hand', throwSpeed: 12, tags: ['food', 'tame', 'honey'],
  buildMesh: (kit) => { const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.22; for (let i = 0; i < 7; i++) { const a = (i / 6) * TAU; const c = kit.cyl(0.11, 0.11, 0.36, FERN.amber, 6, { emissive: 0x6a4410 }); c.position.set(i ? Math.cos(a) * 0.19 : 0, -0.18, i ? Math.sin(a) * 0.19 : 0); spin.add(c); } const drip = kit.blob(0.06, 0xffd060, undefined, 1, 1.6, 1); drip.position.set(0.1, -0.3, 0.1); spin.add(drip); return kit.group(spin); } });
export const dewGourd = defineProp({ id: 'fern_dew_gourd', franchise: 'fern', label: 'Dew Gourd', category: 'items', description: 'A gourd of morning dew: set it down (or throw it) by a Grow Vine pot and the vine shoots up for good',
  radius: 0.3, height: 0.6, mass: 0.7, bounce: 0.2, shape: 'oval', carry: 'hand', throwSpeed: 11, tags: ['water', 'gourd', 'grow', 'carry'],
  buildMesh: (kit) => { const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.3; const b = kit.blob(0.28, 0xc8a050, undefined, 1, 1, 1); b.position.y = -0.3; spin.add(b); const n = kit.cyl(0.08, 0.1, 0.22, 0xa8803a, 8); n.position.y = 0.1; spin.add(n); const cork = kit.cyl(0.06, 0.06, 0.06, FERN.mud, 6); cork.position.y = 0.3; spin.add(cork); const band = kit.torus(0.27, 0.025, FERN.teal); band.rotation.x = Math.PI / 2; band.position.y = -0.05; spin.add(band); return kit.group(spin); } });
class RoarShell extends Collectible {
  constructor(part, ctx) { super(part, ctx, { spinRate: 2, radius: 0.6, centerY: 0.5 }); }
  onCollect(ctx) { const p = ctx.player; const at = p?.pos ? p.pos.clone() : toWorld(this, 0, 0.5, 0); roar(ctx, at, Math.round(+(this.part.props?.rank ?? 4)) || 4, 12, { owner: p, color: 0xffd060 }); }
}
export const roarShell = { id: 'fern_roar_shell', category: 'items', label: 'Roar Shell', description: 'A spiral conch: grabbing it blows one mighty roar of the set Pecking rank around you (beasts below it scatter, spike ferns fold flat)', size: [0.9, 1, 0.9], scaleMode: 'none', tier: 0, tags: ['fern', 'roar', 'pecking order', 'shell'],
  props: { rank: { type: 'number', label: 'Roar rank', default: 4, min: 1, max: 5, step: 1, tip: 'Pecking rank of the roar' } },
  buildMesh: (part, kit) => { const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.45; for (let i = 0; i < 6; i++) { const s = kit.sphere(0.24 - i * 0.03, i % 2 ? 0xf6d8b8 : 0xe8a878); s.position.set(Math.cos(i * 1.2) * 0.08 * i, -0.3 + i * 0.07, Math.sin(i * 1.2) * 0.08 * i); spin.add(s); } const lip = kit.cone(0.2, 0.3, 0xffe6d0, 10); lip.rotation.z = Math.PI / 2; lip.position.set(-0.2, -0.25, 0); spin.add(lip); return kit.group(spin); },
  colliders: () => [sensorCyl(0.5, 1)], create: (part, ctx) => new RoarShell(part, ctx) };
export const ITEM2_DEFS = [fossilBone, honeycomb, dewGourd, roarShell].filter(Boolean);
