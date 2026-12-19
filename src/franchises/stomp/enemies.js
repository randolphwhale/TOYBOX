// stomp enemies: the Defence Corps (tanks, jets, beam trucks, troopers, heli, missile battery, shrink truck, drill tank,
// bomb blimp), toy-street pests (wind-up mecha, cone hopper), rival monsters (Lumawing, Krabbadon, Gulpgantua + Gulplings)
// and the mini-boss Colonel Crankshaft's Crank Walker. Boss Titan-Bot Five lives in bosses.js.
import * as THREE from 'three';
import { rand } from '../../parts/enemies_base.js';
import { Unit, enemy, SPEED, PATROL, LOOT, fwd, yawOf, num } from './unit.js';
import { spawnPart } from '../../parts/mech_util.js';
import { C, S, tankMesh, jetMesh, truckMesh, heliMesh, soldierMesh, hazardStripes, ball, cylC, coneC, torusC, at } from './models.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3();
const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
const eyesAt = (F, style, x, y, z, s = 1) => { const e = F.eyes(style); e.position.set(x, y, z); e.scale.setScalar(s); return e; };
const n = (o, name) => o.getObjectByName(name);
const turretAim = (self, tur, dt, rate = 4) => { if (!tur) return; const d = self.toPlayer(_v); if (d === Infinity) return; const want = yawOf(_v.x, _v.z) - self.yaw; let a = want - tur.rotation.y; while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; tur.rotation.y += Math.max(-rate * dt, Math.min(rate * dt, a)); };
const muzzle = (self, node, out = new THREE.Vector3(), fwdOff = 0.9) => { if (node) { node.getWorldPosition(out); const y = self.yaw + (node.parent?.rotation?.y ?? 0); out.x += Math.sin(y) * fwdOff; out.z += Math.cos(y) * fwdOff; return out; } return out.copy(self.center()); };
const INTERVAL = (d) => ({ type: 'number', label: 'Fire every (s)', default: d, min: 0.5, max: 12, step: 0.5 });
const RANGE = (d) => ({ type: 'number', label: 'Range (m)', default: d, min: 4, max: 60, step: 1 });

// ============================================================ 1. Corps Tank
class CorpsTank extends Unit {
  constructor(part, ctx) { super(part, ctx, { radius: 0.7, height: 0.95, hp: 3, speed: 1.6, points: 15, team: 'corps', loot: null }); this.stompable = true; this.tur = n(this.object3D, 'turret'); this.bar = n(this.object3D, 'barrel'); this.cd = 1 + rand(); this.recoil = 0; }
  think(dt) {
    const d = this.toPlayer(_v); this.cd -= dt;
    if (d < num(this.props.range, 18)) { this.stopH(dt); turretAim(this, this.tur, dt, 2.5); if (d < 7) this.chase(dt, -this.speed); }
    else this.patrol(dt);
    if (this.cd <= 0 && d < num(this.props.range, 18)) { this.cd = num(this.props.interval, 2.6); const from = muzzle(this, this.bar, _w, 0.9); const dir = this.aimFrom(from, _u, 0.8); if (dir) { dir.y += 0.12; dir.normalize(); this.shoot('stomp_tank_shell', from.clone(), dir); this.sfx('cannon', { pitch: 1.4 }); this.fx('smoke', from.clone(), { count: 4 }); this.recoil = 0.25; } }
    if (d < num(this.props.range, 18) && this.cd < 0.5) { this._tell = true; this.glowColor.setHex(0xffa030); this.glow = Math.min(0.8, (0.5 - this.cd) * 1.6); } else if (this._tell) { this._tell = false; this.glow = 0; } // telegraph: glows before firing
  }
  animate(dt) { if (this.recoil > 0) this.recoil -= dt; if (this.bar) this.bar.position.z = 0.15 - Math.max(0, this.recoil) * 0.6; this.rig.spin.rotation.z = Math.sin(this.t * 20) * 0.01 * Math.min(1, Math.hypot(this.body.vel.x, this.body.vel.z)); }
}
export const corpsTank = enemy('stomp_corps_tank', 'Corps Tank', 'Tank Platoon trooper: rolls on patrol, swivels its turret and lobs shells at you (stomp it, or squash it as a monster)', [1.2, 1, 1.6],
  { tags: ['tank', 'corps', 'military', 'vehicle'], props: { patrol: PATROL, speed: SPEED(1.6), range: RANGE(18), interval: INTERVAL(2.6), loot: LOOT() } },
  (part, kit) => { const r = S(kit).rigBase(0.95); r.inner.add(tankMesh(kit, 0.85)); return r.root; }, CorpsTank);

// ============================================================ 2. Jet Wing
class JetWing extends Unit {
  constructor(part, ctx) { super(part, ctx, { radius: 0.8, height: 0.7, hp: 2, gravity: 0, points: 15, team: 'corps', stompable: true }); this.noPhysics = true; this.a = rand() * 6; this.flightHeight = num(this.props.height, 6); this.st = 'loop'; this.stt = 0; this.cd = 0; this.bank = 0; this.vis = n(this.object3D, 'jetVis'); }
  think(dt) {
    this.stt += dt; this.cd -= dt; const p = this.plr(); const R = num(this.props.radius, 10);
    if (this.st === 'loop') {
      this.a += dt * 0.55; _w.set(this.home.x + Math.cos(this.a) * R, (this.home.y + this.flightHeight) + Math.sin(this.t) * 0.5, this.home.z + Math.sin(this.a) * R * 0.6); this.flyTo(_w, dt, 9, 3);
      if (p && this.stt > 3 && p.pos.distanceTo(this.pos) < 30) { this.st = 'dive'; this.stt = 0; this.tgt = p.pos.clone().setY(p.pos.y + 3); this.showAlert(); this.sfx('thrust'); }
    } else if (this.st === 'dive') {
      this.flyTo(this.tgt, dt, 15, 4);
      if (this.cd <= 0 && this.stt > 0.4) { this.cd = 0.5; const dir = this.aimFrom(this.pos, _u, 0.8); if (dir) { this.shoot('stomp_jet_missile', this.center(), dir); this.sfx('whoosh', { pitch: 1.3 }); } }
      if (this.pos.distanceTo(this.tgt) < 1 || this.stt > 2.6) { this.st = 'climb'; this.stt = 0; }
    } else { _w.set(this.pos.x + Math.sin(this.yaw) * 6, (this.home.y + this.flightHeight) + 2, this.pos.z + Math.cos(this.yaw) * 6); this.flyTo(_w, dt, 12, 1.5); if (this.stt > 1.6) { this.st = 'loop'; this.stt = 0; } }
  }
  animate(dt) { const want = this.st === 'loop' ? 0.5 : this.st === 'climb' ? -0.3 : 0; this.bank += (want - this.bank) * Math.min(1, dt * 3); if (this.vis) this.vis.rotation.z = this.bank; }
}
export const jetWing = enemy('stomp_jet_wing', 'Jet Wing', 'Corps fighter: loops overhead, then dives at you firing homing mini-missiles', [2, 0.8, 2],
  { tags: ['jet', 'plane', 'flyer', 'corps', 'military'], props: { height: { type: 'number', label: 'Altitude', default: 6, min: 2, max: 20, step: 1 }, radius: { type: 'number', label: 'Loop radius', default: 10, min: 4, max: 30, step: 1 } } },
  (part, kit) => { const r = S(kit).rigBase(0.7); const v = kit.group(); v.name = 'jetVis'; v.add(jetMesh(kit, 0.9)); r.inner.add(v); return r.root; }, JetWing);

// ============================================================ 3. Beam Truck
class BeamTruck extends Unit {
  constructor(part, ctx) { super(part, ctx, { radius: 0.7, height: 1.3, hp: 3, speed: 3, points: 18, team: 'corps', stompable: true }); this.dish = n(this.object3D, 'dish'); this.glowN = n(this.object3D, 'dishGlow'); this.setState('drive'); this.k = 0; }
  think(dt) {
    const d = this.toPlayer(_v), s = this.state, st = this.stateT;
    if (s === 'drive') { if (d < 8) this.chase(dt, this.speed, -1); else if (d < 22) { this.stopH(dt); this.turnToPlayer(3, dt); if (st > 1.2) this.setState('charge'); } else this.patrol(dt); return; }
    if (s === 'charge') { this.stopH(dt); this.turnToPlayer(2, dt); this.glow = st / 1.2; if (st > 1.2) { this.setState('fire'); this.k = 0; } return; }
    if (s === 'fire') { this.glow = 0.8; const k = Math.floor(st / 0.18); if (k !== this.k && k < 3) { this.k = k; const from = _w.copy(this.pos).setY(this.pos.y + 1.6); const dir = this.aimFrom(from, _u, 0.8); if (dir) this.shoot('stomp_corps_ray', from.clone(), dir); this.sfx('laser', { pitch: 0.8 }); } if (st > 0.7) { this.glow = 0; this.setState('drive'); } }
  }
  animate() { if (this.dish) this.dish.rotation.y = this.state === 'drive' ? this.t * 2 : 0; if (this.glowN) this.glowN.visible = this.state !== 'drive'; }
}
export const beamTruck = enemy('stomp_beam_truck', 'Beam Truck', 'Corps truck with a dish: keeps its distance, charges up (dish glows) and fires a 3-shot ray burst', [1.2, 1.6, 1.8],
  { tags: ['truck', 'beam', 'corps', 'vehicle'], props: { patrol: PATROL, speed: SPEED(3) } },
  (part, kit) => { const r = S(kit).rigBase(1.3); r.inner.add(truckMesh(kit, 0.85)); const d = kit.group(); d.name = 'dish'; d.position.set(0, 0.55, -0.3); const st = kit.cyl(0.05, 0.05, 0.4, C.steel, 6); d.add(st); const dish = kit.cone(0.45, 0.2, C.white, 14); dish.rotation.x = Math.PI * 0.75; dish.position.set(0, 0.5, 0); d.add(dish); const g = ball(kit, 0.12, 0x7fe8ff, { emissive: 0x7fe8ff }); g.name = 'dishGlow'; g.position.set(0, 0.62, 0.15); g.visible = false; d.add(g); r.inner.add(d); return r.root; }, BeamTruck);

// ============================================================ 4. Corps Trooper
class CorpsTrooper extends Unit {
  constructor(part, ctx) { super(part, ctx, { radius: 0.3, height: 0.9, hp: 1, speed: 2, points: 5, team: 'corps' }); this.cd = 1 + rand(); this.arm = n(this.object3D, 'gunArm'); }
  think(dt, ctx) {
    const d = this.toPlayer(_v); this.cd -= dt;
    if (this.monster && d < 10) { if (!this._fled) { this._fled = true; this.showAlert(); this.sfx('whistle', { pitch: 2 }); } this.chase(dt, this.speed * 2.2, -1, 9); return; }
    this._fled = false;
    if (d < 13) { this.stopH(dt); this.turnToPlayer(6, dt); if (this.cd <= 0) { this.cd = num(this.props.interval, 1.8); const from = this.center().setY(this.pos.y + 0.6); const dir = this.aimFrom(from, _u, 0.8); if (dir) { this.shoot('stomp_corps_bolt', from, dir); this.sfx('laser', { pitch: 1.6, volume: 0.5 }); } } }
    else this.patrol(dt);
  }
  animate() { if (this.arm) this.arm.rotation.x = this.cd > 1.5 ? -1.6 : -1.3; this.rig.spin.rotation.z = Math.sin(this.t * 12) * 0.06 * Math.min(1, Math.hypot(this.body.vel.x, this.body.vel.z)); }
}
export const corpsTrooper = enemy('stomp_corps_trooper', 'Corps Trooper', 'Tiny toy soldier with a blaster. Panics and runs when you show up as a monster!', [0.6, 1, 0.6],
  { tags: ['soldier', 'corps', 'shooter', 'tiny'], props: { patrol: PATROL, speed: SPEED(2), interval: INTERVAL(1.8), loot: LOOT('stomp_bolt_coin') } },
  (part, kit) => { const F = S(kit); const r = F.rigBase(0.9); const b = soldierMesh(kit, 1); r.inner.add(b); r.inner.add(eyesAt(F, 'round', 0, 0.86, 0.15, 0.5)); const arm = kit.group(); arm.name = 'gunArm'; arm.position.set(0.22, 0.55, 0); const gun = kit.box(0.08, 0.08, 0.35, C.ink); gun.position.set(0, -0.2, 0.05); arm.add(gun); r.inner.add(arm); return r.root; }, CorpsTrooper);

// ============================================================ 5. Heli Spotter
class HeliSpotter extends Unit {
  constructor(part, ctx) { super(part, ctx, { radius: 0.9, height: 1.2, hp: 2, gravity: 0, points: 15, team: 'corps' }); this.noPhysics = true; this.rotor = n(this.object3D, 'rotor'); this.tr = n(this.object3D, 'tailRotor'); this.beam = n(this.object3D, 'searchBeam'); this.cd = 2; this.alt = num(this.props.height, 7); }
  think(dt) {
    const p = this.plr(); this.cd -= dt;
    const tgt = p && p.pos.distanceTo(this.home) < num(this.props.range, 26) ? _w.set(p.pos.x - Math.sin(this.t * 0.5) * 3, p.pos.y + this.alt, p.pos.z - Math.cos(this.t * 0.5) * 3) : _w.set(this.home.x + Math.sin(this.t * 0.3) * 4, this.home.y + this.alt, this.home.z);
    this.flyTo(tgt, dt, 4.5, 2);
    if (p) this.turnToPlayer(2, dt);
    if (p && this.cd <= 0 && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 5) { this.cd = num(this.props.interval, 3); const e = this.shoot('stomp_fizz_bomb', this.pos.clone(), _u.set(0, -1, 0)); this.sfx('whistle', { pitch: 0.8 }); }
  }
  animate(dt) { if (this.rotor) this.rotor.rotation.y += dt * 25; if (this.tr) this.tr.rotation.x += dt * 30; if (this.beam) this.beam.rotation.z = Math.sin(this.t * 1.5) * 0.2; this.rig.spin.rotation.x = 0.12; }
}
export const heliSpotter = enemy('stomp_heli_spotter', 'Heli Spotter', 'Searchlight chopper: hovers above you and drops fizz bombs', [2.2, 1.6, 2.2],
  { tags: ['helicopter', 'flyer', 'corps', 'bomber'], props: { height: { type: 'number', label: 'Hover height', default: 7, min: 3, max: 20, step: 1 }, range: RANGE(26), interval: INTERVAL(3) } },
  (part, kit) => { const r = S(kit).rigBase(1.2); r.inner.add(heliMesh(kit, 0.85)); const b = kit.cone(1.1, 5, kit.mat(C.lemon, { transparent: true, opacity: 0.18, emissive: C.lemon, emissiveIntensity: 0.5 }), 16); b.name = 'searchBeam'; b.castShadow = false; b.position.y = -4.8; r.inner.add(b); return r.root; }, HeliSpotter);

// ============================================================ 6. Missile Battery
class MissileBattery extends Unit {
  constructor(part, ctx) { super(part, ctx, { radius: 0.9, height: 1.4, hp: 4, points: 20, team: 'corps', stompable: false, heavy: true, contactDamage: 0 }); this.tur = n(this.object3D, 'pod'); this.cd = 2; }
  think(dt) { this.stopH(dt); const d = this.toPlayer(_v); turretAim(this, this.tur, dt, 1.5); this.cd -= dt; if (d < num(this.props.range, 24) && this.cd <= 0) { this.cd = num(this.props.interval, 4); this.salvo = 2; this.sT = 0; } if (this.salvo > 0 && (this.sT -= dt) <= 0) { this.salvo--; this.sT = 0.35; const from = _w.copy(this.pos).setY(this.pos.y + 1.7); this.shoot('stomp_jet_missile', from.clone(), _u.set(Math.sin(this.yaw + (this.tur?.rotation.y ?? 0)), 0.9, Math.cos(this.yaw + (this.tur?.rotation.y ?? 0))).normalize()); this.sfx('whoosh'); this.fx('smoke', from.clone(), { count: 4 }); } }
}
export const missileBattery = enemy('stomp_missile_battery', 'Missile Battery', 'Fixed Corps launcher: fires pairs of homing missiles (hit it with heavy attacks)', [1.8, 1.8, 1.8],
  { tags: ['turret', 'missile', 'corps', 'stationary'], props: { range: RANGE(24), interval: INTERVAL(4) } },
  (part, kit) => { const r = S(kit).rigBase(1.4); const base = kit.roundedBox(1.6, 0.5, 1.6, 0.1, C.olive); r.inner.add(base); const st = hazardStripes(kit, 1.62, 0.12, 1.62); st.position.y = 0.38; r.inner.add(st);
    const pod = kit.group(); pod.name = 'pod'; pod.position.y = 0.5; r.inner.add(pod); const box = kit.roundedBox(1.1, 0.7, 0.9, 0.1, C.corps); box.position.y = 0.1; box.rotation.x = -0.4; pod.add(box);
    for (let i = 0; i < 4; i++) { const t = cylC(kit, 0.1, 0.1, 0.1, C.red, 8); t.rotation.x = Math.PI / 2 - 0.4; t.position.set(-0.25 + (i % 2) * 0.5, 0.55 + Math.floor(i / 2) * 0.25, 0.35 - Math.floor(i / 2) * 0.1); pod.add(t); }
    return r.root; }, MissileBattery);

// ============================================================ 7. Shrink-Ray Truck
class ShrinkTruck extends BeamTruck {
  constructor(part, ctx) { super(part, ctx); this.points = 25; }
  think(dt) {
    const d = this.toPlayer(_v), s = this.state, st = this.stateT;
    if (s === 'fire') { this.glow = 0.8; if (st > 0.15 && !this._shot) { this._shot = true; const from = _w.copy(this.pos).setY(this.pos.y + 1.6); const dir = this.aimFrom(from, _u, this.monster ? this.monster.body.height * 0.6 : 0.8); if (dir) this.shoot('stomp_shrink_bolt', from.clone(), dir); this.sfx('zap', { pitch: 0.6 }); } if (st > 0.6) { this._shot = false; this.glow = 0; this.setState('drive'); } return; }
    super.think(dt);
  }
}
export const shrinkTruck = enemy('stomp_shrink_truck', 'Shrink-Ray Truck', 'Corps anti-monster truck: its pink ray knocks a monster DOWN a size. Wreck it first!', [1.2, 1.6, 1.8],
  { tier: 1, tags: ['truck', 'shrink', 'corps', 'vehicle'], props: { patrol: PATROL, speed: SPEED(3) } },
  (part, kit) => { const r = S(kit).rigBase(1.3); r.inner.add(truckMesh(kit, 0.85, 0xff7ab8)); const d = kit.group(); d.name = 'dish'; d.position.set(0, 0.55, -0.3); const coil = kit.cyl(0.12, 0.2, 0.6, C.steel, 10); d.add(coil); for (let i = 0; i < 3; i++) { const ring = kit.torus(0.18 - i * 0.03, 0.03, kit.mat(0xff7ab8, { emissive: 0xff7ab8 })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.4 + i * 0.12; d.add(ring); } const g = ball(kit, 0.14, 0xff7ab8, { emissive: 0xff7ab8 }); g.name = 'dishGlow'; g.position.set(0, 0.85, 0); g.visible = false; d.add(g); r.inner.add(d); return r.root; }, ShrinkTruck);

// ============================================================ 8. Wind-Up Mecha
class WindUpMecha extends Unit {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.2, hp: 3, speed: 1.8, points: 8, team: 'robot' }); this.key = n(this.object3D, 'key'); this.legs = [n(this.object3D, 'mLegL'), n(this.object3D, 'mLegR')]; }
  think(dt) { this.walk(this.speed); if (this._wall || (this.body.grounded && this.ledgeAhead(0.5))) { this._wall = false; this.yaw += Math.PI / 2 + (rand() < 0.5 ? 0 : Math.PI); this.poke(-0.3); } }
  onHit(hit, ctx) { const d = hit?.dir; if (d && !this.dead) { const f = fwd(this.yaw); if (f.x * d.x + f.z * d.z > 0.3) { this.fx('sparkle', this.center(), { count: 10, color: C.hazard }); this.sfx('clang', { pitch: 0.8 }); this.die('launch', hit); return true; } } return super.onHit(hit, ctx); }
  animate(dt) { if (this.key) this.key.rotation.z += dt * 6; this.legs.forEach((l, i) => { if (l) l.rotation.x = Math.sin(this.t * 8 + i * Math.PI) * 0.5; }); }
}
export const windUpMecha = enemy('stomp_windup_mecha', 'Wind-Up Mecha', 'Clockwork toy robot marching in straight lines; turns at walls. Hit its wind-up key from behind for a one-hit KO', [0.9, 1.4, 0.9],
  { tags: ['robot', 'toy', 'walker', 'clockwork'], props: { speed: SPEED(1.8) } },
  (part, kit) => { const F = S(kit); const r = F.rigBase(1.2); const body = kit.roundedBox(0.7, 0.6, 0.5, 0.1, C.steel); body.position.y = 0.45; r.inner.add(body); const head = kit.roundedBox(0.45, 0.35, 0.4, 0.08, C.red); head.position.y = 1.05; r.inner.add(head); r.inner.add(eyesAt(F, 'visor', 0, 1.25, 0.21, 0.7));
    const ant = kit.cyl(0.02, 0.02, 0.2, C.ink, 5); ant.position.y = 1.4; r.inner.add(ant); const tip = ball(kit, 0.05, C.hazard, { emissive: C.hazard }); tip.position.y = 1.62; r.inner.add(tip);
    for (const sx of [-1, 1]) { const l = kit.group(); l.name = sx < 0 ? 'mLegL' : 'mLegR'; l.position.set(sx * 0.18, 0.45, 0); const lm = kit.box(0.16, 0.45, 0.2, C.ink); lm.position.y = -0.45; l.add(lm); r.inner.add(l); }
    const key = kit.group(); key.name = 'key'; key.position.set(0, 0.75, -0.3); const k1 = kit.box(0.05, 0.05, 0.25, C.hazard); k1.position.z = -0.12; key.add(k1); for (const sx of [-1, 1]) { const lob = ball(kit, 0.1, C.hazard); lob.scale.set(1, 1, 0.3); lob.position.set(sx * 0.11, -0.05, -0.27); key.add(lob); } r.inner.add(key);
    return r.root; }, WindUpMecha);

// ============================================================ 9. Cone Hopper
class ConeHopper extends Unit {
  constructor(part, ctx) { super(part, ctx, { radius: 0.35, height: 0.9, hp: 1, points: 4 }); this.hopT = rand(); }
  think(dt) { const d = this.toPlayer(_v); if (this.body.grounded) { this.stopH(dt, 20); this.hopT -= dt; if (this.hopT <= 0 && d < 14) { this.hopT = 0.7; this.turnToPlayer(20, 1); this.walk(3.5); this.body.vel.y = 7; this.body.grounded = false; this.poke(0.5); this.sfx('bounce', { pitch: 1.6, volume: 0.4 }); } } }
}
export const coneHopper = enemy('stomp_cone_hopper', 'Cone Hopper', 'A hazard cone that bounds at you. One stomp flattens it', [0.7, 1, 0.7],
  { tags: ['cone', 'hopper', 'street', 'tiny'] },
  (part, kit) => { const F = S(kit); const r = F.rigBase(0.9); const base = kit.box(0.6, 0.08, 0.6, C.ink); r.inner.add(base); const c = kit.cone(0.3, 0.85, C.orange, 14); c.position.y = 0.08; r.inner.add(c); for (const y of [0.3, 0.55]) { const b = kit.cyl(0.3 - y * 0.33, 0.3 - y * 0.3, 0.1, C.white, 14); b.position.y = y; r.inner.add(b); } r.inner.add(eyesAt(F, 'angry', 0, 0.45, 0.2, 0.55)); return r.root; }, ConeHopper);

// ============================================================ 10. Bomb Blimp
class BombBlimp extends Unit {
  constructor(part, ctx) { super(part, ctx, { radius: 1.2, height: 1.4, hp: 3, gravity: 0, points: 20, team: 'corps', stompable: true, weak: { pierce: 3, shot: 1.5 } }); this.noPhysics = true; this.prop = n(this.object3D, 'prop'); this.cd = 2; this.a = rand() * 6; }
  think(dt) {
    const p = this.plr(); this.cd -= dt; this.a += dt * 0.25; const alt = this.home.y + num(this.props.height, 8);
    const near = p && Math.hypot(p.pos.x - this.home.x, p.pos.z - this.home.z) < 22;
    _w.set(near ? p.pos.x : this.home.x + Math.cos(this.a) * 5, alt, near ? p.pos.z : this.home.z + Math.sin(this.a) * 5); this.flyTo(_w, dt, 2.6, 1.2);
    if (near && this.cd <= 0 && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 3.5) { this.cd = 2.2; this.shoot('stomp_fizz_bomb', _u.copy(this.pos).setY(this.pos.y - 0.2), _v.set(0, -1, 0)); this.sfx('whoosh', { pitch: 0.7 }); }
  }
  onDefeat() { this.fx('confetti', this.center(), { count: 20 }); this.sfx('pop'); }
  animate(dt) { if (this.prop) this.prop.rotation.z += dt * 12; this.rig.spin.rotation.z = Math.sin(this.t) * 0.06; }
}
export const bombBlimp = enemy('stomp_bomb_blimp', 'Bomb Blimp', 'Slow Corps blimp that drifts over you dropping fizz bombs. Pops easily to darts and shots', [3, 1.8, 1.6],
  { tags: ['blimp', 'balloon', 'flyer', 'bomber', 'corps'], props: { height: { type: 'number', label: 'Altitude', default: 8, min: 3, max: 25, step: 1 } } },
  (part, kit) => { const r = S(kit).rigBase(1.4); const b = kit.blob(0.7, C.white, undefined, 1, 0.85, 2); b.position.y = 0.4; r.inner.add(b); const band = kit.cyl(0.62, 0.62, 0.2, C.corps, 16); band.rotation.x = Math.PI / 2; band.position.set(0, 1.0, 0); r.inner.add(band);
    const gond = kit.roundedBox(0.4, 0.25, 0.7, 0.06, C.hazard); gond.position.set(0, 0.1, 0); r.inner.add(gond); for (const sx of [-1, 1]) { const fin = kit.box(0.04, 0.4, 0.4, C.corps); fin.position.set(sx * 0.25, 0.9, -1.3); fin.rotation.z = sx * 0.6; r.inner.add(fin); }
    const prop = kit.group(); prop.name = 'prop'; prop.position.set(0, 0.95, -1.45); for (let i = 0; i < 2; i++) { const bl = kit.box(0.6, 0.08, 0.03, C.ink); bl.rotation.z = (i * Math.PI) / 2; prop.add(bl); } r.inner.add(prop); return r.root; }, BombBlimp);

// ============================================================ 11. Drill Tank
class DrillTank extends Unit {
  constructor(part, ctx) { super(part, ctx, { radius: 0.6, height: 0.9, hp: 2, points: 15, team: 'corps', stompable: true }); this.drill = n(this.object3D, 'drill'); this.mark = n(this.object3D, 'digMark'); this.setState('under'); this.rig.inner.visible = false; this.contactDamage = 0; }
  immune() { return this.state === 'under'; }
  think(dt) {
    const s = this.state, st = this.stateT; const d = this.toPlayer(_v);
    if (s === 'under') { this.rig.inner.visible = false; this.stompable = false; this.contactDamage = 0; if (d < 18) this.chase(dt, 5, 1, 8); else this.stopH(dt); if (rand() < dt * 8) this.fx('dust', this.pos.clone(), { count: 1 }); if (d < 1.2 || st > 6) this.setState('warn'); return; }
    if (s === 'warn') { this.stopH(dt, 60); if (rand() < dt * 20) this.fx('dust', this.pos.clone(), { count: 2, speed: 2 }); if (st > 0.7) { this.setState('up'); this.rig.inner.visible = true; this.body.vel.y = 9; this.body.grounded = false; this.sfx('pound'); this.fx('debris', this.pos.clone(), { count: 10, color: C.asphalt }); if (this.toPlayer(_v) < 1.6) this.hurtPlayer(1, 1.5); } return; }
    if (s === 'up') { this.stompable = true; this.contactDamage = 1; this.stopH(dt); this.turnToPlayer(4, dt); if (st > 2.4) { this.setState('under'); this.sfx('whoosh', { pitch: 0.5 }); this.fx('dust', this.pos.clone(), { count: 10 }); } }
  }
  animate(dt) { if (this.drill) this.drill.rotation.z += dt * (this.state === 'up' ? 8 : 20); if (this.mark) this.mark.visible = this.state !== 'up'; }
}
export const drillTank = enemy('stomp_drill_tank', 'Drill Tank', 'Burrows under the street (watch the dust trail), then bursts up beneath you. Stomp it while it is up', [1.2, 1, 1.4],
  { tier: 1, tags: ['drill', 'burrow', 'corps', 'ambush'] },
  (part, kit) => { const r = S(kit).rigBase(0.9); const t = kit.group(); t.add(tankMesh(kit, 0.75, C.olive)); const tur = t.getObjectByName('turret'); if (tur) tur.visible = false; const dr = kit.group(); dr.name = 'drill'; dr.position.set(0, 0.45, 0.6); const cone = coneC(kit, 0.32, 0.8, C.steel, 10); cone.rotation.x = Math.PI / 2; cone.position.z = 0.4; dr.add(cone); for (let i = 0; i < 3; i++) { const ri = torusC(kit, 0.25 - i * 0.07, 0.03, C.hazard); ri.position.z = 0.15 + i * 0.2; dr.add(ri); } t.add(dr); r.inner.add(t);
    const root = r.root; const mk = kit.cyl(0.6, 0.6, 0.06, C.asphaltDark, 16); mk.name = 'digMark'; mk.castShadow = false; root.add(mk); for (let i = 0; i < 5; i++) { const pb = ball(kit, 0.12, C.rock); pb.position.set(Math.cos(i * 1.3) * 0.4, 0.05, Math.sin(i * 1.3) * 0.4); mk.add(pb); } return root; }, DrillTank);

// ============================================================ rival monsters (big, tough, team-aware)
class Rival extends Unit {
  constructor(part, ctx, o) { super(part, ctx, { stompable: false, contactDamage: 1, heavy: true, ...o }); this.tough = true; this.isBigMonster = true; this.setState('intro'); this.cd = 1; }
  intro(ctx, msg) { if (this.state === 'intro' && this.toPlayer(_v) < 22) { toast(ctx, msg); this.sfx('roar', { pitch: 0.8 }); this.setState('idle'); } return this.state === 'intro'; }
  owner() { return this.team === 'player' ? this.ctx.player : this; }
  shootT(proj, from, dir) { try { return this.ctx.combat?.fire(proj, { from, dir, owner: this.owner() }); } catch (e) { return null; } }
}
// 12. Lumawing (moth)
class Lumawing extends Rival {
  constructor(part, ctx) { super(part, ctx, { radius: 1.2, height: 2.2, hp: 10, gravity: 0, points: 60, team: 'moth' }); this.noPhysics = true; this.wings = [n(this.object3D, 'mwL'), n(this.object3D, 'mwR')]; this.alt = num(this.props.height, 5); this.a = 0; }
  think(dt, ctx) {
    if (this.intro(ctx, 'LUMAWING the moth monster! Its dust clouds home in: hit it when it swoops low')) { this.flyTo(_w.set(this.home.x, this.home.y + this.alt + Math.sin(this.t) * 0.4, this.home.z), dt, 3); return; }
    const p = this.plr(), s = this.state, st = this.stateT; this.a += dt * 0.7;
    if (s === 'idle') { _w.set((p ? p.pos.x : this.home.x) + Math.cos(this.a) * 7, this.home.y + this.alt + Math.sin(this.t * 2) * 0.6, (p ? p.pos.z : this.home.z) + Math.sin(this.a) * 7); this.flyTo(_w, dt, 5, 3); if (p) this.turnToPlayer(3, dt);
      if (st > 2.2) this.setState(rand() < 0.55 ? 'dust' : 'swoop'); return; }
    if (s === 'dust') { this.flyTo(_w.copy(this.pos), dt, 0); this.turnToPlayer(4, dt); const k = Math.floor(st / 0.3); if (k !== this._k && k < 4) { this._k = k; const from = this.center(); const dir = this.aimFrom(from, _u, 0.8); if (dir) { const a = (k - 1.5) * 0.25, c = Math.cos(a), sn = Math.sin(a); this.shootT('stomp_moth_dust', from, _v.set(dir.x * c - dir.z * sn, dir.y, dir.x * sn + dir.z * c)); } this.sfx('whoosh', { pitch: 1.5 }); } if (st > 1.5) { this._k = -1; this.setState('idle'); } return; }
    if (s === 'swoop') { if (!this.tgt && p) this.tgt = p.pos.clone().setY(p.pos.y + 0.6); if (this.tgt) this.flyTo(this.tgt, dt, 12, 5); if (st > 0.3 && p && p.pos.distanceTo(this.center()) < 2.2 && !this._hit) { this._hit = true; this.hurtPlayer(1, 2); } if (st > 1.6 || (this.tgt && this.pos.distanceTo(this.tgt) < 0.5)) { this.tgt = null; this._hit = false; this.setState('rest'); } return; }
    if (s === 'rest') { this.glow = 0.3; if (st > 1.4) { this.glow = 0; this.setState('idle'); } }
  }
  immune(hit) { return this.state === 'idle' && hit?.kind === 'slash' && rand() < 0.5; }
  animate() { const sp = this.state === 'swoop' ? 22 : 9; this.wings.forEach((w, i) => { if (w) w.rotation.z = (i ? -1 : 1) * Math.sin(this.t * sp) * 0.6; }); }
}
export const lumawing = enemy('stomp_lumawing', 'Lumawing', 'Rival monster: a huge fuzzy moth. Circles you, fires homing dust clouds, swoops low (then rests: strike!)', [4, 2.6, 2],
  { tier: 1, tags: ['monster', 'rival', 'moth', 'flyer', 'kaiju'], props: { height: { type: 'number', label: 'Flight height', default: 5, min: 2, max: 15, step: 1 }, loot: LOOT('stomp_grow_candy') } },
  (part, kit) => { const F = S(kit); const r = F.rigBase(2.2); const b = kit.blob(0.55, C.moth, undefined, 1, 1.6, 1); b.position.y = 0.4; r.inner.add(b); const fluff = kit.blob(0.5, C.cream, undefined, 1.2, 0.6, 1); fluff.position.y = 1.4; r.inner.add(fluff);
    const head = kit.blob(0.38, C.moth, undefined, 1, 0.9, 1); head.position.set(0, 1.7, 0.25); r.inner.add(head); r.inner.add(eyesAt(F, 'glow', 0, 2.0, 0.6, 1.4));
    for (const sx of [-1, 1]) { const ant = kit.cyl(0.02, 0.03, 0.6, C.ink, 5); ant.position.set(sx * 0.15, 2.3, 0.4); ant.rotation.z = -sx * 0.5; r.inner.add(ant); const fe = kit.blob(0.1, C.moth, undefined, 1.6, 0.4, 0.6); fe.position.set(sx * 0.45, 2.75, 0.4); r.inner.add(fe);
      const w = kit.group(); w.name = sx < 0 ? 'mwL' : 'mwR'; w.position.set(sx * 0.4, 1.3, -0.1); const wm = kit.blob(0.9, C.mothWing, undefined, 1.1, 0.06, 0.9); wm.position.set(sx * 0.95, 0, 0); w.add(wm); const spot = kit.blob(0.25, C.purple, undefined, 1, 0.08, 1); spot.position.set(sx * 1.1, 0.04, 0); w.add(spot); const eye = kit.blob(0.1, C.hazard, { emissive: C.hazard }, 1, 0.1, 1); eye.position.set(sx * 1.1, 0.08, 0); w.add(eye); r.inner.add(w); }
    return r.root; }, Lumawing);

// 13. Krabbadon (crab)
class Krabbadon extends Rival {
  constructor(part, ctx) { super(part, ctx, { radius: 1.4, height: 1.9, hp: 12, speed: 2.5, points: 70, team: 'crab', stepHeight: 0.6 }); this.claws = [n(this.object3D, 'kcL'), n(this.object3D, 'kcR')]; }
  immune(hit) { const d = hit?.dir; if (!d || ['crush', 'explosion', 'pound'].includes(hit.kind)) return false; const f = fwd(this.yaw); return f.x * d.x + f.z * d.z < -0.4 && this.state !== 'tired'; }
  think(dt, ctx) {
    if (this.intro(ctx, 'KRABBADON the crab monster! Its shell blocks from the front: get behind it or wait until it is tired')) { this.stopH(dt); return; }
    const d = this.toPlayer(_v), s = this.state, st = this.stateT;
    if (s === 'idle') { this.turnToPlayer(2.5, dt); const side = Math.sin(this.t * 0.8) > 0 ? 1 : -1; const f = fwd(this.yaw); this.body.vel.x = f.z * side * this.speed; this.body.vel.z = -f.x * side * this.speed;
      if (st > 2) this.setState(d < 6 ? 'pinch' : rand() < 0.5 ? 'charge' : 'bubbles'); return; }
    if (s === 'pinch') { this.turnToPlayer(4, dt); this.stopH(dt); if (st > 0.5 && !this._p) { this._p = true; this.walk(6); this.sfx('clang', { pitch: 0.6 }); this.strike(3.2, 0.1, 1, 2); } if (st > 1.1) { this._p = false; this.setState('tired'); } return; }
    if (s === 'charge') { if (st < 0.5) { this.stopH(dt); this.turnToPlayer(6, dt); this.poke(-0.2); return; } this.walk(9); if (this.toPlayer(_v) < 2.4 && !this._p) { this._p = true; this.hurtPlayer(1, 2.4); } if (this._wall || st > 2.2) { this._wall = false; this._p = false; if (st < 2.2) { this.shake(0.3, 200); this.fx('star', this.center(), { count: 6 }); } this.setState('tired'); } return; }
    if (s === 'bubbles') { this.stopH(dt); this.turnToPlayer(3, dt); const k = Math.floor(st / 0.4); if (k !== this._k && k < 3) { this._k = k; const from = this.center().setY(this.pos.y + 1.4); const dir = this.aimFrom(from, _u, 0.6); if (dir) this.shootT('stomp_crab_bubble', from, dir); this.sfx('bounce', { pitch: 0.6 }); } if (st > 1.4) { this._k = -1; this.setState('idle'); } return; }
    if (s === 'tired') { this.stopH(dt); this.glow = 0.25; if (st > 2.2) { this.glow = 0; this.setState('idle'); } }
  }
  animate() { this.claws.forEach((c, i) => { if (c) c.rotation.x = this.state === 'pinch' ? -0.8 + Math.sin(this.stateT * 20) * 0.3 : Math.sin(this.t * 3 + i) * 0.15; }); this.rig.spin.rotation.z = this.state === 'tired' ? Math.sin(this.t * 6) * 0.08 : 0; }
}
export const krabbadon = enemy('stomp_krabbadon', 'Krabbadon', 'Rival monster: a giant crab. Shell blocks hits from the front; it sidesteps, pinches, charges and blows bubbles', [3, 2, 2.6],
  { tier: 1, tags: ['monster', 'rival', 'crab', 'kaiju'], props: { speed: SPEED(2.5), loot: LOOT('stomp_grow_candy') } },
  (part, kit) => { const F = S(kit); const r = F.rigBase(1.9); const sh = kit.blob(1.1, C.crab, undefined, 1.25, 0.6, 1); sh.position.y = 0.6; r.inner.add(sh); const top = kit.blob(0.8, 0xff8a7a, undefined, 1.2, 0.4, 0.9); top.position.y = 1.15; r.inner.add(top);
    for (let i = 0; i < 4; i++) { const sp = coneC(kit, 0.12, 0.35, C.cream, 5); sp.position.set(-0.6 + i * 0.4, 1.55, -0.2); r.inner.add(sp); }
    for (const sx of [-1, 1]) { const st = kit.cyl(0.05, 0.05, 0.5, C.crab, 6); st.position.set(sx * 0.35, 1.4, 0.7); r.inner.add(st); const e = ball(kit, 0.14, 0xffffff); e.position.set(sx * 0.35, 1.95, 0.7); r.inner.add(e); const pu = ball(kit, 0.07, C.ink); pu.position.set(sx * 0.35, 1.97, 0.82); r.inner.add(pu);
      for (let i = 0; i < 3; i++) { const l = kit.cyl(0.08, 0.05, 1.0, 0xd9503f, 6); l.position.set(sx * 1.25, 0.35, -0.5 + i * 0.45); l.rotation.z = sx * 0.9; r.inner.add(l); }
      const c = kit.group(); c.name = sx < 0 ? 'kcL' : 'kcR'; c.position.set(sx * 1.0, 0.9, 1.0); const arm = kit.cyl(0.12, 0.15, 0.6, C.crab, 8); arm.rotation.x = Math.PI / 2; arm.position.z = 0.2; c.add(arm); const p1 = kit.blob(0.35, C.crab, undefined, 1, 0.7, 1.3); p1.position.set(0, -0.2, 0.7); c.add(p1); const p2 = kit.blob(0.22, 0xff8a7a, undefined, 1, 0.5, 1.4); p2.position.set(0, 0.15, 0.75); c.add(p2); r.inner.add(c); }
    return r.root; }, Krabbadon);

// 14. Gulpgantua (slime) + 15. Gulpling
class Gulpgantua extends Rival {
  constructor(part, ctx) { super(part, ctx, { radius: 1.3, height: 2.2, hp: 10, points: 70, team: 'slime', resist: { pierce: 0.3, slash: 0.6 }, weak: { fire: 2, shock: 1.5 } }); }
  think(dt, ctx) {
    if (this.intro(ctx, 'GULPGANTUA the slime monster! Splits when popped. Fire and zaps hurt it most')) { this.stopH(dt); return; }
    const d = this.toPlayer(_v), s = this.state, st = this.stateT;
    if (s === 'idle') { if (this.body.grounded) { this.stopH(dt, 10); if (st > 1.1) { this.turnToPlayer(20, 1); this.walk(Math.min(6, d * 0.8)); this.body.vel.y = d < 7 ? 15 : 9; this.body.grounded = false; this.poke(0.8); this.setState(d < 7 ? 'slam' : 'hop'); } } return; }
    if (s === 'hop' || s === 'slam') { if (this.body.grounded && st > 0.3) { this.sfx('pound', { pitch: 0.7 }); this.poke(-1); this.stopH(dt, 100); if (s === 'slam') { this.fx('ring', this.pos.clone(), { size: 4.5, color: C.slime }); this.shake(0.35, 240); const p = this.plr(); if (p && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 4.5 && Math.abs(p.pos.y - this.pos.y) < 1.2) this.hurtPlayer(1, 2); } this.setState(rand() < 0.4 ? 'spit' : 'idle'); } return; }
    if (s === 'spit') { this.stopH(dt); this.turnToPlayer(4, dt); const k = Math.floor(st / 0.35); if (k !== this._k && k < 3) { this._k = k; const from = this.center().setY(this.pos.y + 1.8); const p = this.plr(); if (p) { const dd = Math.hypot(p.pos.x - from.x, p.pos.z - from.z); _u.set(p.pos.x - from.x, 0, p.pos.z - from.z).normalize(); _u.y = 0.5 + Math.min(0.6, dd * 0.02); this.shootT('stomp_slime_glob', from, _u.normalize()); } this.sfx('splash', { pitch: 0.7 }); } if (st > 1.2) { this._k = -1; this.setState('idle'); } }
  }
  onDefeat() { for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; spawnPart(this.ctx, 'stomp_gulpling', _v.set(this.pos.x + Math.cos(a) * 1.2, this.pos.y + 0.5, this.pos.z + Math.sin(a) * 1.2), a, { team: this.team ?? 'default' }, { x: Math.cos(a) * 4, y: 8, z: Math.sin(a) * 4 }); } this.fx('splash', this.center(), { count: 20, color: C.slime }); }
  animate() { const s = 1 + Math.sin(this.t * 3) * 0.04; this.rig.inner.scale.set(s, 2 - s, s); }
}
const slimeMesh = (kit, s, F) => { const g = kit.group(); const b = kit.blob(1.0 * s, C.slime, { transparent: true, opacity: 0.88 }, 1.15, 1, 1.1); g.add(b); const core = ball(kit, 0.3 * s, C.purple); core.position.set(0, 0.8 * s, 0); g.add(core); const e = F.eyes('round'); e.scale.setScalar(2.2 * s); e.position.set(0, 1.35 * s, 0.85 * s); g.add(e); const m = kit.box(0.5 * s, 0.08 * s, 0.05, C.greenDark); m.position.set(0, 1.0 * s, 1.05 * s); g.add(m); return g; };
export const gulpgantua = enemy('stomp_gulpgantua', 'Gulpgantua', 'Rival monster: a wobbling slime giant. Hops, belly-slams (shockwave), spits globs, and splits into Gulplings', [2.8, 2.4, 2.8],
  { tier: 1, tags: ['monster', 'rival', 'slime', 'kaiju', 'splits'], props: { loot: LOOT('stomp_grow_candy') } },
  (part, kit) => { const F = S(kit); const r = F.rigBase(2.2); r.inner.add(slimeMesh(kit, 1.1, F)); return r.root; }, Gulpgantua);
class Gulpling extends Unit {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 0.8, hp: 1, points: 6, resist: { pierce: 0.5 } }); this.hopT = 0.5 + rand(); }
  think(dt) { const d = this.toPlayer(_v); if (this.body.grounded) { this.stopH(dt, 20); if ((this.hopT -= dt) <= 0 && d < 16) { this.hopT = 0.9; this.turnToPlayer(20, 1); this.walk(3); this.body.vel.y = 6; this.body.grounded = false; this.poke(0.6); } } }
}
export const gulpling = enemy('stomp_gulpling', 'Gulpling', 'Bite-size slime that hops after you (Gulpgantua splits into these)', [0.9, 0.9, 0.9],
  { tags: ['slime', 'tiny', 'hopper'] },
  (part, kit) => { const F = S(kit); const r = F.rigBase(0.8); r.inner.add(slimeMesh(kit, 0.42, F)); return r.root; }, Gulpling);

// ============================================================ 16. MB Colonel Crankshaft's Crank Walker
class CrankWalker extends Unit {
  constructor(part, ctx) { super(part, ctx, { radius: 1.3, height: 3, hp: 14, speed: 2, points: 120, team: 'corps', stompable: false, heavy: true, stepHeight: 0.6 }); this.isBoss = true; this.tough = true; this.hp = this.maxHp = num(this.props.hp, 14);
    const o = this.object3D; this.shield = n(o, 'shield'); this.legs = [n(o, 'cwLegL'), n(o, 'cwLegR')]; this.tur = n(o, 'cwTurret'); this.vent = n(o, 'vent'); this.setState('intro'); this.loot = 'stomp_corps_keycard'; }
  get phase2() { return this.hp <= this.maxHp / 2; }
  immune(hit) { return this.state === 'shield' || this.state === 'intro'; }
  think(dt, ctx) {
    const d = this.toPlayer(_v), s = this.state, st = this.stateT;
    if (s === 'intro') { this.stopH(dt); if (d < 20) { toast(ctx, 'COLONEL CRANKSHAFT in the Crank Walker! Wait for the vents to pop open, then let him have it'); this.sfx('roar', { pitch: 1.5 }); this.setState('walk'); } return; }
    if (s === 'walk') { this.chase(dt, this.speed * (this.phase2 ? 1.4 : 1), 1, 2); turretAim(this, this.tur, dt, 2); if (st > 3) this.setState(this.phase2 && rand() < 0.5 ? 'stomp' : 'mortar'); return; }
    if (s === 'mortar') { this.stopH(dt); const k = Math.floor(st / 0.4); const N = this.phase2 ? 6 : 4; if (k !== this._k && k < N) { this._k = k; const p = this.plr(); if (p) { const from = _w.copy(this.pos).setY(this.pos.y + 3.2); const a = rand() * Math.PI * 2, rr = rand() * 2.5; const tx = p.pos.x + Math.cos(a) * rr, tz = p.pos.z + Math.sin(a) * rr; const dd = Math.hypot(tx - from.x, tz - from.z); const T = Math.max(0.8, dd / 10); _u.set((tx - from.x) / T, (p.pos.y - from.y) / T + 0.5 * 6 * T, (tz - from.z) / T); const sp = _u.length(); const sh = this.shoot('stomp_tank_shell', from.clone(), _u.normalize()); sh?.body?.vel?.setLength?.(sp); this.sfx('cannon', { pitch: 0.8 }); this.fx('smoke', from.clone(), { count: 5 }); } } if (st > N * 0.4 + 0.4) { this._k = -1; this.setState('shield'); } return; }
    if (s === 'stomp') { this.stopH(dt); if (st > 0.6 && !this._st) { this._st = true; this.sfx('pound', { pitch: 0.6 }); this.fx('ring', this.pos.clone(), { size: 6, color: C.hazard }); this.shake(0.45, 300); const p = this.plr(); if (p && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 6 && Math.abs(p.pos.y - this.pos.y) < 1.2) this.hurtPlayer(1, 2.5); } if (st > 1.2) { this._st = false; this.setState('shield'); } return; }
    if (s === 'shield') { this.stopH(dt); if (st < 0.1) { for (let i = 0; i < (this.phase2 ? 2 : 1); i++) spawnPart(ctx, 'stomp_cone_hopper', _v.set(this.pos.x + (i ? 2 : -2), this.pos.y + 0.5, this.pos.z + 1.5), 0, {}); } if (st > 2.5) { this.setState('vented'); this.sfx('whistle', { pitch: 0.5 }); toast(ctx, 'Vents open: STRIKE!'); } return; }
    if (s === 'vented') { this.stopH(dt); this.glow = 0.5 + Math.sin(st * 12) * 0.3; if (rand() < dt * 10) this.fx('smoke', this.center().setY(this.pos.y + 2.8), { count: 1 }); if (st > (this.phase2 ? 2.2 : 3)) { this.glow = 0; this.setState('walk'); } }
  }
  onDefeat() { toast(this.ctx, 'Colonel Crankshaft retreats! He dropped a keycard'); this.fx('confetti', this.center(), { count: 30 }); }
  animate() { if (this.shield) this.shield.visible = this.state === 'shield' || this.state === 'intro'; if (this.vent) this.vent.rotation.x = this.state === 'vented' ? -1.1 : 0; const sp = Math.hypot(this.body.vel.x, this.body.vel.z); this.legs.forEach((l, i) => { if (l) l.rotation.x = Math.sin(this.t * 4 + i * Math.PI) * Math.min(0.5, sp * 0.2); }); }
}
export const crankWalker = enemy('stomp_crank_walker', 'Colonel Crankshaft (Crank Walker)', 'Mini-boss: a walking Corps tank. Mortar barrages, stomp shockwaves, then hides behind a shield until its vents pop open', [3, 3.4, 3],
  { tier: 2, boss: true, tags: ['miniboss', 'boss', 'walker', 'corps', 'tank'], props: { hp: { type: 'number', label: 'HP', default: 14, min: 4, max: 60, step: 1 } } },
  (part, kit) => { const F = S(kit); const r = F.rigBase(3);
    for (const sx of [-1, 1]) { const l = kit.group(); l.name = sx < 0 ? 'cwLegL' : 'cwLegR'; l.position.set(sx * 0.8, 1.5, 0); const up = kit.roundedBox(0.4, 1.0, 0.5, 0.08, C.olive); up.position.y = -0.9; l.add(up); const ft = kit.roundedBox(0.7, 0.3, 1.0, 0.08, C.ink); ft.position.set(0, -1.5, 0.15); l.add(ft); const kn = ball(kit, 0.22, C.hazard); kn.position.y = -0.5; l.add(kn); r.inner.add(l); }
    const body = tankMesh(kit, 1.6, C.olive, { wide: true }); body.position.y = 1.4; const tur = body.getObjectByName('turret'); if (tur) tur.name = 'cwTurret'; r.inner.add(body);
    const cmd = soldierMesh(kit, 0.8, C.olive); cmd.position.set(0, 2.55, -0.1); r.inner.add(cmd); const mus = kit.box(0.2, 0.04, 0.04, 0xf4f6fb); mus.position.set(0, 3.12, 0.04); r.inner.add(mus); r.inner.add(eyesAt(F, 'angry', 0, 3.25, 0.12, 0.5));
    const vent = kit.group(); vent.name = 'vent'; vent.position.set(0, 2.2, -0.9); const vp = kit.box(1.0, 0.05, 0.5, C.hazard); vp.position.z = -0.25; vent.add(vp); r.inner.add(vent); const core = ball(kit, 0.25, C.red, { emissive: C.red }); core.position.set(0, 2.1, -1.0); r.inner.add(core);
    const sh = kit.sphere(2.0, kit.mat(0x7fe8ff, { transparent: true, opacity: 0.25, emissive: 0x7fe8ff, emissiveIntensity: 0.4 })); sh.name = 'shield'; sh.castShadow = false; sh.scale.set(1, 0.95, 1); sh.position.y = -0.2; r.inner.add(sh);
    return r.root; }, CrankWalker);

export const ENEMIES = [corpsTank, jetWing, beamTruck, corpsTrooper, heliSpotter, missileBattery, shrinkTruck, windUpMecha, coneHopper, bombBlimp, drillTank, lumawing, krabbadon, gulpgantua, gulpling, crankWalker];
