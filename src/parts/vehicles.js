import {touches} from '../play/contactShape.js';
// Stream E: vehicles (Mountable entities): kart, hoverboard, boat.
// Mountable contract: mountable:true, seatOffset, drive(input, dt, ctx), onMount(player), onDismount(player).
// Physics runs in update(); drive() only records the input (falls back to ctx.input while ridden).
import * as THREE from 'three';
import { clamp, damp, approach, wrapAngle } from '../core/math.js';
import { Mech, V3, num, bool, toWorld, toLocal, dirWorld, getPlayer, sfx, burst, shake, glow, lamp, stripes, setMat } from './mech_util.js';
import { pedalGain, wheelInput } from './kart_axes.js';
import { box } from '../collision/shapes.js';
import { isFan } from '../systems/updraft.js';
import { rideBodyFields } from '../play/bouncy.js';
import { line, dashed, unscaled } from './mech_gizmo.js';

const GRAV = 40;
export class Vehicle extends Mech {
  constructor(part, ctx, o) {
    super(part, ctx);
    this.mountable = true; this.seatOffset = o.seat; this.isVehicle = true; this.usesJump = !!o.usesJump;
    this.body = { pos: this.pos, vel: new THREE.Vector3(), radius: o.radius, height: o.height, stepHeight: o.step ?? 0.35, grounded: false, owner: this };
    this.spd = 0; this.rider = null; this.inp = null; this.engineT = 0; this._n = new THREE.Vector3(0, 1, 0); this.vis = this.refs.vis || null;
    this.homeYaw = this.yaw;
  }
  get ridden() { const p = this.player; return !!p && (this.rider === p || p.mounted === this); }
  drive(input) { this.inp = input; }
  onMount(player) { this.rider = player; this.sfx('engine', { pitch: 0.8 }); this.burst('poof', this.world(0, 0.5, 0), { count: 6 }); }
  onDismount(player) { this.rider = null; this.inp = null; try { if (player?.vel) player.vel.y = Math.max(player.vel.y, 8); } catch (e) { /* */ } }
  input() { if (!this.ridden) return null; return this.inp || this.ctx.input || null; }
  move(dt) {
    const w = this.ctx.world; const b = this.body;
    if (w?.moveBody) { try { w.moveBody(b, dt); } catch (e) { console.error(e); b.pos.addScaledVector(b.vel, dt); } } else b.pos.addScaledVector(b.vel, dt);
  }
  seatRider() {
    if (!this.ridden) return; const p = this.player; const s = this.seatOffset;
    const v = this.vis; const lift = v ? v.position.y : 0;
    toWorld(this, V3(s[0], s[1] + lift, s[2]), p.pos); if (p.vel) p.vel.copy(this.body.vel); p.yaw = this.yaw;
  }
  respawnCheck() {
    const ky = this.ctx.world?.killY ?? -30;
    const zones = this.ctx.worldRef?.deathZones; // a rider past a side falls first, then the ride goes home
    const f = this.ctx.worldRef?.gravity?.inFrame, high = (v) => (f ? v.clone().applyQuaternion(f.q).y : v.y); // (as the world has it)
    if (high(this.pos) < Math.min(high(this.home) - 40, ky - 2) || (!this.ridden && zones?.wallPast(zones.worldPos(this.pos))) || !Number.isFinite(this.pos.x + this.pos.y + this.pos.z)) this.resetHome();
    // land vehicles can't swim: deep water dunks them (rider hops off) and they pop back home
    if (this.sinks) { let w = null; try { w = this.ctx.world?.waterAt?.(V3(this.pos.x, this.pos.y + 0.3, this.pos.z), 0); } catch (e) { /* */ }
      if (w && w.surfaceY - this.pos.y > 0.75) { this.sinkT = (this.sinkT || 0) + 1 / 100; if (this.sinkT > 0.15) { this.burst('splash', V3(this.pos.x, w.surfaceY, this.pos.z), { count: 16 }); this.sfx('splash'); const p = this.player; if (p && p.mounted === this) { try { p.dismount?.(); } catch (e) { /* */ } } this.resetHome(); } } else this.sinkT = 0; }
  }
  resetHome() { this.pos.copy(this.home); this.body.vel.set(0, 0, 0); this.spd = 0; this.yaw = this.homeYaw; this.sinkT = 0; this.burst('poof', this.world(0, 0.5, 0), { count: 10 }); }
  engine(dt, pitch) { this.engineT -= dt; if (this.ridden && this.engineT <= 0) { this.engineT = 0.32; this.sfx('engine', { pitch, volume: 0.35 }); } }
  // tilt visual to ground normal
  tiltTo(n, dt, extraRoll = 0) {
    if (!this.vis) return; const [lx, lz] = [n.x * Math.cos(-this.yaw) + n.z * Math.sin(-this.yaw), -n.x * Math.sin(-this.yaw) + n.z * Math.cos(-this.yaw)];
    const tx = -Math.atan2(lz, Math.max(0.2, n.y)), tz = -Math.atan2(lx, Math.max(0.2, n.y)) + extraRoll;
    this.vis.rotation.x = damp(this.vis.rotation.x, tx, 0.08, dt); this.vis.rotation.z = damp(this.vis.rotation.z, tz, 0.08, dt);
  }
}

// =====================================================================================
// Kart
// =====================================================================================
function kartMesh(part, kit) {
  const g = kit.group(); const vis = kit.group(); g.add(vis);
  const ch = kit.roundedBox(1.4, 0.38, 2.3, 0.12, 'red'); ch.position.y = 0.22; vis.add(ch);
  const nose = kit.roundedBox(1.1, 0.3, 0.6, 0.1, 'yellow'); nose.position.set(0, 0.26, 1.2); vis.add(nose);
  const bump = kit.box(1.5, 0.16, 0.2, 'black'); bump.position.set(0, 0.24, 1.5); vis.add(bump);
  const seat = kit.roundedBox(0.8, 0.55, 0.35, 0.1, 'blue'); seat.position.set(0, 0.55, -0.55); vis.add(seat);
  const cush = kit.roundedBox(0.75, 0.12, 0.6, 0.05, 'blue'); cush.position.set(0, 0.6, -0.2); vis.add(cush);
  const col = kit.cyl(0.05, 0.05, 0.55, 'metalDark', 6); col.position.set(0, 0.55, 0.55); col.rotation.x = -0.6; vis.add(col);
  const wheel = kit.mesh(new THREE.TorusGeometry(0.2, 0.05, 6, 16), 'black'); wheel.position.set(0, 0.98, 0.32); wheel.rotation.x = -0.6 + Math.PI / 2 - 0.2; vis.add(wheel);
  const spo = kit.box(1.5, 0.08, 0.35, 'yellow'); spo.position.set(0, 1.0, -1.05); vis.add(spo);
  for (const sx of [-1, 1]) { const st = kit.box(0.08, 0.42, 0.12, 'metalDark'); st.position.set(sx * 0.5, 0.58, -1.0); vis.add(st); const ex = kit.cyl(0.08, 0.1, 0.35, 'metal', 8); ex.rotation.x = -Math.PI / 2 + 0.3; ex.position.set(sx * 0.3, 0.35, -1.15); vis.add(ex); const hl = lamp(kit, 'yellow', 0.09); hl.position.set(sx * 0.4, 0.35, 1.5); vis.add(hl); }
  const stripe = kit.box(0.3, 0.02, 1.4, 'white'); stripe.position.set(0, 0.6, 0.6); vis.add(stripe);
  const wheels = [], fronts = [];
  for (const [x, z, f] of [[-0.78, 0.8, 1], [0.78, 0.8, 1], [-0.8, -0.8, 0], [0.8, -0.8, 0]]) {
    const piv = kit.group(); piv.position.set(x, 0.32, z); vis.add(piv);
    const spin = kit.group(); piv.add(spin);
    const r = f ? 0.3 : 0.34, w = f ? 0.3 : 0.38;
    const t = kit.cyl(r, r, w, 'black', 14); t.geometry.translate(0, -w / 2, 0); t.rotation.z = Math.PI / 2; spin.add(t);
    const h = kit.cyl(r * 0.5, r * 0.5, w + 0.04, 'yellow', 8); h.geometry.translate(0, -(w + 0.04) / 2, 0); h.rotation.z = Math.PI / 2; spin.add(h);
    wheels.push(spin); if (f) fronts.push(piv);
  }
  g.userData.refs = { vis, wheels, fronts };
  return g;
}
const kartBasis = new THREE.Matrix4(), kartTilt = new THREE.Quaternion();
const kartUp = new THREE.Vector3(0, 1, 0), kartSlip = new THREE.Euler(0,0,0,'YXZ');
// Free-drive road multipliers match kit_kart_track without loading the race kit.
const kartRoads={grass:[.7,.85],sand:[.6,.8],mud:[.55,.7],ice:[1,.35],tar:[.45,1.2]};
class Kart extends Vehicle {
  constructor(part, ctx) { super(part, ctx, { seat: [0, 0.55, -0.25], radius: 0.85, height: 1.0, step: 0.4, usesJump: true }); this.sinks = true; this.max = num(part, 'speed', 16); this.vehicleClass = 'kart';
    this.steering=clamp(num(part,'steering',1),.4,2);
    this.acceleration=clamp(num(part,'acceleration',18),4,40);
    this.hopSpeed=clamp(num(part,'hopSpeed',5.5),0,16);
    this.chassis = new THREE.Quaternion(); this.driftYaw = 0; this.wheel = 0; this.slip = 0; this.drift = 0; this.charge = 0; this.boost = 0; this.steerVis = 0; this.hitCd = new Map(); }
  onMount(p) {
    super.onMount(p);
    this.offRide?.();
    this.offRide = this.ctx.registerSystem?.({
      name: 'terrainKartRider', update() {},
      frameUpdate: () => {
        const q = p.mounted === this && p.model?.root?.quaternion; if (!q) return;
        q.copy(this.chassis); if (p.gravityFrame) q.premultiply(p.gravityFrame.q); // the chassis tilt is measured on the ground he rides on
        this.ctx.worldRef?.gravity?.turning(q);
      }
    }, { phase: 'post' });
  }
  onDismount(p) {
    super.onDismount(p);
    this.offRide?.(); this.offRide = null;
    p.model?.root?.rotation.set(0, p.yaw, 0);
  }
  dispose() { this.offRide?.(); super.dispose?.(); }
  seatRider() {
    if (!this.ridden) return;
    const p = this.player;
    p.pos.fromArray(this.seatOffset).applyQuaternion(this.chassis).add(this.pos);
    p.vel?.copy(this.body.vel);
    p.yaw = this.yaw;
  }
  // Lift the intended map heading onto the support plane. Orthogonally
  // projecting it would turn the kart sideways on a diagonal ascent.
  terrainAxes(f, left) {
    const n = this.body.grounded && this.body.groundNormal?.y > 0.1 ? this.body.groundNormal : kartUp;
    f.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    f.y = -(f.x * n.x + f.z * n.z) / n.y;
    f.normalize();
    left.crossVectors(n, f).normalize();
    return n;
  }
  step(dt) {
    const inp = this.input(); const b = this.body; const x = inp?.move?.x ?? 0, z = inp?.move?.z ?? 0;
    const gain = pedalGain(x, z);
    const mx = clamp(x * gain, -1, 1), mz = clamp(z * gain, -1, 1);
    const g = b.grounded;
    const floor=g?b.groundCollider:null,flags=floor?.flags;
    const road=flags?.kartGrip||(flags?.makerFloor==='ice'?'ice':null);
    const surface=kartRoads[road],grip=surface?.[1]??1;
    if(road==='tar')this.boost=0;
    // throttle
    if (mz > 0.1) this.spd = approach(this.spd, this.max * (surface?.[0]??1) * mz + (this.boost > 0 ? 6 : 0), (this.spd < 0 ? 30 : this.acceleration*grip) * dt);
    else if (mz < -0.1) this.spd = approach(this.spd, -6, (this.spd > 0 ? 28 : 12) * dt);
    else this.spd = approach(this.spd, 0, 7 * dt);
    if (this.boost > 0) { this.boost -= dt; this.spd = Math.max(this.spd, this.max + 5); }
    // drift
    const wantDrift = !!(inp?.crouch?.held || inp?.jump?.held) && Math.abs(mx) > 0.3 && this.spd > 8;
    if (inp?.jump?.pressed && g && this.hopSpeed) { b.vel.y = this.hopSpeed*(road==='rubber'?1.5:1); this.sfx('jump', { pitch: 0.7, volume: 0.5 }); }
    if (wantDrift && !this.drift && g) { this.drift = Math.sign(mx); this.charge = 0; }
    if (this.drift && (!wantDrift || this.spd < 6)) {
      if (this.charge > 0.7) { this.boost = this.charge > 1.6 ? 1.1 : 0.7; this.sfx('whoosh', { pitch: 1.3 }); this.burst('fire', this.world(0, 0.4, -1.3), { count: 8 }); }
      this.drift = 0; this.charge = 0;
    }
    const speed = Math.abs(this.spd);
    const steer = wheelInput(this, mx, dt, speed, this.drift);
    let turn = steer * (2.35 - 0.48 * clamp(speed / Math.max(1, this.max), 0, 1)) * clamp(speed / 4, 0, 1) * Math.sign(this.spd || 1);
    if (this.drift) { this.charge += dt; turn = this.drift * 1.35 + mx * 1.05;
      // Local +X points left. Displace the tail to the outside of the bend.
      this.slip = damp(this.slip, this.drift * this.spd * 0.23, 0.15, dt);
      if (Math.random() < dt * 30) { const c = this.charge > 1.6 ? 0xff7a2e : this.charge > 0.7 ? 0x4d8dff : 0xffffff; for (const sx of [-1, 1]) this.burst('sparkle', this.world(sx * 0.8, 0.1, -0.85), { count: 1, color: c, speed: 3 }); } }
    else this.slip = damp(this.slip, 0, 0.12, dt);
    this.yaw = wrapAngle(this.yaw - turn * this.steering * dt * (g ? grip : 0.5));
    const f = V3(), s = V3(); this.terrainAxes(f, s);
    b.vel.x = f.x * this.spd + s.x * this.slip; b.vel.z = f.z * this.spd + s.z * this.slip; b.vel.y -= GRAV * dt;
    if(flags?.makerFloor==='moving belt'&&floor.conveyorWorld){
      b.vel.x+=floor.conveyorWorld[0];b.vel.z+=floor.conveyorWorld[1];
    }
    this.move(dt);
    if(b.grounded&&b.groundCollider?.flags?.makerFloor==='spring'){
      b.vel.y=b.groundCollider.flags.bouncy;b.grounded=false;
    }
    if (b.grounded && b.vel.y < 0) b.vel.y = 0;
    if (b.wallNormal && (b.wallNormal.x || b.wallNormal.z) && Math.abs(this.spd) > 4) {
      const dot = f.x * b.wallNormal.x + f.z * b.wallNormal.z; if (dot < -0.5) { this.spd = -this.spd * 0.25; this.sfx('kick', { pitch: 0.6 }); this.burst('star', this.world(0, 0.6, 1.4), { count: 4 }); } else this.spd *= 0.97;
    }
    this.respawnCheck(); this.setPose(this.pos, this.yaw);
    // bump enemies
    if (Math.abs(this.spd) > 6) {
      let list = []; try { list = this.ctx.world?.entitiesInRadius?.(this.pos, 1.5, (e) => e !== this && e.isActor && !e.dead) || []; } catch (e) { list = []; }
      for (const e of list) { if (e.dying||e.noContact||!touches(this,e)||(this.hitCd.get(e) || 0) > this.t) continue; this.hitCd.set(e, this.t + 0.5);
        try { e.onHit?.({ kind: 'shell', from: this.pos.clone(), dir: f.clone() }, this.ctx); } catch (err) { console.error(err); }
        this.sfx('kick'); this.spd *= 0.85; this.burst('star', e.pos?.clone?.() || this.pos.clone(), { count: 6 }); }
    }
    // visuals
    const { wheels = [], fronts = [] } = this.refs;
    for (const w of wheels) w.rotation.x += (this.spd / 0.32) * dt;
    this.steerVis = damp(this.steerVis, steer * 0.45, 0.06, dt); for (const fw of fronts) fw.rotation.y = -this.steerVis;
    const up = this.terrainAxes(f, s);
    this.chassis.setFromRotationMatrix(kartBasis.makeBasis(s, up, f));
    this.driftYaw = damp(this.driftYaw, this.drift ? -this.drift * 0.35 : 0, 0.1, dt);
    const lean = this.drift ? -this.drift * 0.1 : -steer * 0.045 * speed / this.max;
    this.chassis.multiply(kartTilt.setFromEuler(kartSlip.set(0, this.driftYaw, lean)));
    // World applies yaw to the outer root. The chassis holds the remainder.
    this.vis?.quaternion.copy(kartTilt.setFromAxisAngle(kartUp, -this.yaw)).multiply(this.chassis);
    if (this.ridden && Math.random() < dt * (3 + Math.abs(this.spd))) this.burst('smoke', this.world((Math.random() < 0.5 ? -1 : 1) * 0.3, 0.4, -1.3), { count: 1, size: 0.35, speed: 1 });
    if (b.grounded && Math.abs(this.spd) > 10 && Math.random() < dt * 8) this.burst('dust', this.world(0, 0.05, -1.1), { count: 1 });
    this.engine(dt, 0.6 + Math.abs(this.spd) / this.max);
    this.seatRider();
  }
}

// =====================================================================================
// Hoverboard
// =====================================================================================
function hoverMesh(part, kit) {
  const g = kit.group(); const vis = kit.group(); vis.position.y = 0.0; g.add(vis);
  const deck = kit.roundedBox(0.8, 0.14, 1.7, 0.06, 'teal'); deck.position.y = 0.2; vis.add(deck);
  for (const sz of [-1, 1]) { const tip = kit.cyl(0.4, 0.4, 0.14, 'teal', 20); tip.scale.z = 0.7; tip.position.set(0, 0.2, sz * 0.85); vis.add(tip); }
  const st = kit.box(0.18, 0.02, 2.0, 'pink'); st.position.y = 0.34; vis.add(st);
  const st2 = kit.box(0.06, 0.021, 2.0, 'yellow'); st2.position.set(0.2, 0.34, 0); vis.add(st2); const st3 = st2.clone(); st3.position.x = -0.2; vis.add(st3);
  for (const sx of [-1, 1]) { const fin = kit.box(0.04, 0.25, 0.3, 'pink'); fin.position.set(sx * 0.32, 0.34, -0.95); fin.rotation.z = sx * 0.4; vis.add(fin); }
  const pads = [];
  for (const z of [-0.6, 0.6]) { const p = kit.cyl(0.26, 0.2, 0.12, 0x9ff3ff, 16, { emissive: 0x33ddff }); p.position.set(0, 0.08, z); vis.add(p); pads.push(p); }
  g.userData.refs = { vis, pads };
  return g;
}
class Hoverboard extends Vehicle {
  constructor(part, ctx) { super(part, ctx, { seat: [0, 0.34, 0], radius: 0.5, height: 0.5, step: 0.45, usesJump: true }); this.max = num(part, 'speed', 13); this.hoverH = 0.5; this.onSupport = false; this.jumpT = 0; this.lean = 0; this.splashT = 0; }
  support() {
    const w = this.ctx.world; let y = -Infinity, water = false;
    try { const g = w?.groundAt?.(this.pos.x, this.pos.z, this.pos.y + 0.6, 3); if (g && Number.isFinite(g.y)) y = g.y; } catch (e) { /* */ }
    try { const wa = w?.waterAt?.(V3(this.pos.x, this.pos.y + 0.2, this.pos.z)) || w?.waterAt?.(V3(this.pos.x, this.pos.y - 1.2, this.pos.z)); if (wa && Number.isFinite(wa.surfaceY) && wa.surfaceY > y) { y = wa.surfaceY; water = true; } } catch (e) { /* */ }
    return { y, water };
  }
  step(dt) {
    const inp = this.input(); const b = this.body; const ix = inp?.move?.x ?? 0, iz = inp?.move?.z ?? 0;
    const gain = this.aiControl ? 1 : pedalGain(ix, iz), mx = ix * gain, mz = iz * gain;
    if (mz > 0.1) this.spd = approach(this.spd, this.max * mz, 16 * dt); else if (mz < -0.1) this.spd = approach(this.spd, -4, 18 * dt); else this.spd = approach(this.spd, 0, 4 * dt);
    const turn = mx * 2.8 * clamp(0.4 + Math.abs(this.spd) / 8, 0, 1.2); this.yaw = wrapAngle(this.yaw - turn * dt);
    const f = dirWorld(this.yaw, 0, 0, 1);
    // carve: velocity follows heading with some slide
    b.vel.x = damp(b.vel.x, f.x * this.spd, 0.12, dt); b.vel.z = damp(b.vel.z, f.z * this.spd, 0.12, dt);
    const sp = this.support(); const gap = this.pos.y - sp.y;
    // water surfaces may sit above us (water box on flat ground): rise onto them
    this.onSupport = Number.isFinite(sp.y) && gap < 1.3 && gap > (sp.water ? -1.8 : -0.6) && !(b.vel.y > 2 && this.jumpT > 0);
    if (this.jumpT > 0) this.jumpT -= dt;
    b.vel.y -= GRAV * dt;
    if (this.onSupport) {
      const target = sp.y + this.hoverH + Math.sin(this.t * 3) * 0.04; b.vel.y += ((target - this.pos.y) * 140 - b.vel.y * 16) * dt + GRAV * dt * 0.9;
      if (this.pos.y < sp.y + 0.15) { this.pos.y = sp.y + 0.15; if (b.vel.y < 0) b.vel.y = 0; }
      if (inp?.jump?.pressed) { b.vel.y = 13; this.jumpT = 0.6; this.onSupport = false; this.sfx('jump', { pitch: 1.2 }); this.burst(sp.water ? 'splash' : 'dust', this.pos.clone(), { count: 8 }); }
      if (sp.water && Math.abs(this.spd) > 3 && (this.splashT -= dt) <= 0) { this.splashT = 0.08; this.burst('splash', this.world(0, -0.4, -0.9), { count: 2, speed: 2 }); }
    }
    this.move(dt); if (b.grounded && b.vel.y < 0) b.vel.y = 0;
    if (b.wallNormal && (b.wallNormal.x || b.wallNormal.z) && Math.abs(this.spd) > 5) { const d = f.x * b.wallNormal.x + f.z * b.wallNormal.z; if (d < -0.5) { this.spd *= -0.3; this.sfx('kick', { pitch: 1.2 }); } }
    this.respawnCheck(); this.setPose(this.pos, this.yaw);
    this.lean = damp(this.lean, -mx * 0.35 * clamp(Math.abs(this.spd) / 6, 0.3, 1), 0.1, dt);
    if (this.vis) { this.vis.rotation.z = this.lean; this.vis.rotation.x = damp(this.vis.rotation.x, clamp(-b.vel.y * 0.02, -0.3, 0.3) - (mz > 0.1 ? 0.06 : 0), 0.1, dt); }
    const pulse = 1 + Math.sin(this.t * 18) * 0.12; for (const p of this.refs.pads || []) p.scale.set(pulse, 1, pulse);
    if (this.onSupport && Math.random() < dt * 10) this.burst('sparkle', this.world((Math.random() - 0.5) * 0.4, 0, (Math.random() - 0.5) * 1.2), { count: 1, color: 0x66e0ff, speed: 1 });
    this.engine(dt, 1.3 + Math.abs(this.spd) / this.max * 0.6);
    this.seatRider();
  }
}

// =====================================================================================
// Boat
// =====================================================================================
function boatMesh(part, kit) {
  const g = kit.group(); const vis = kit.group(); g.add(vis);
  const hull = kit.roundedBox(1.6, 0.6, 2.2, 0.18, 'white'); hull.position.set(0, 0, -0.3); vis.add(hull);
  const bow = kit.cyl(0.8, 0.8, 0.6, 'white', 20); bow.scale.z = 0.9; bow.position.set(0, 0, 0.75); vis.add(bow);
  const keel = kit.roundedBox(1.64, 0.2, 2.25, 0.08, 'blue'); keel.position.set(0, 0, -0.3); vis.add(keel);
  const keel2 = kit.cyl(0.82, 0.82, 0.2, 'blue', 20); keel2.scale.z = 0.9; keel2.position.set(0, 0, 0.75); vis.add(keel2);
  for (const sx of [-1, 1]) { const r = kit.box(0.12, 0.14, 2.2, 'orange'); r.position.set(sx * 0.76, 0.6, -0.3); vis.add(r); }
  const rb = kit.box(1.64, 0.14, 0.12, 'orange'); rb.position.set(0, 0.6, -1.36); vis.add(rb);
  const rf = kit.mesh(new THREE.TorusGeometry(0.76, 0.07, 6, 20, Math.PI), 'orange'); rf.rotation.x = -Math.PI / 2; rf.scale.y = 0.9; rf.position.set(0, 0.67, 0.75); vis.add(rf);
  const inside = kit.box(1.4, 0.04, 2.0, 'wood'); inside.position.set(0, 0.6, -0.3); vis.add(inside);
  const inside2 = kit.cyl(0.7, 0.7, 0.04, 'wood', 20); inside2.scale.z = 0.85; inside2.position.set(0, 0.6, 0.75); vis.add(inside2);
  const bench = kit.box(1.4, 0.1, 0.4, 'woodDark'); bench.position.set(0, 0.72, -0.5); vis.add(bench);
  const motor = kit.group(); motor.position.set(0, 0.45, -1.38); vis.add(motor);
  motor.add(kit.roundedBox(0.45, 0.5, 0.45, 0.08, 'red')); const shaft = kit.box(0.1, 0.7, 0.1, 'metalDark'); shaft.position.y = -0.6; motor.add(shaft);
  const prop = kit.group(); prop.position.set(0, -0.55, -0.08); motor.add(prop);
  for (let i = 0; i < 3; i++) { const bl = kit.box(0.06, 0.32, 0.03, 'metal'); bl.position.y = -0.16; const w = kit.group(bl); w.rotation.z = (i / 3) * Math.PI * 2; prop.add(w); }
  const pole = kit.cyl(0.03, 0.03, 1.1, 'metalDark', 6); pole.position.set(0.6, 0.55, 0.4); vis.add(pole);
  const flag = kit.cone(0.2, 0.5, 'yellow', 3); flag.rotation.z = -Math.PI / 2; flag.scale.set(1, 1, 0.15); flag.position.set(0.6, 1.45, 0.4); vis.add(flag);
  const buoy = kit.mesh(new THREE.TorusGeometry(0.2, 0.07, 6, 14), 'red'); buoy.rotation.y = Math.PI / 2; buoy.position.set(0.83, 0.35, -0.3); vis.add(buoy);
  g.userData.refs = { vis, prop, flag };
  return g;
}
class Boat extends Vehicle {
  constructor(part, ctx) { super(part, ctx, { seat: [0, 0.6, -0.4], radius: 0.95, height: 0.9, step: 0.1 }); this.max = num(part, 'speed', 9); this.splashT = 0; this.rock = 0; }
  water(at) { try { const w = this.ctx.world?.waterAt?.(V3(at.x, at.y + 0.3, at.z)) || this.ctx.world?.waterAt?.(V3(at.x, at.y - 0.6, at.z)); return w && Number.isFinite(w.surfaceY) ? w : null; } catch (e) { return null; } }
  step(dt) {
    const inp = this.input(); const b = this.body; const ix = inp?.move?.x ?? 0, iz = inp?.move?.z ?? 0;
    const gain = this.aiControl ? 1 : pedalGain(ix, iz), mx = ix * gain, mz = iz * gain;
    const wHere = this.water(this.pos);
    if (wHere) {
      if (mz > 0.1) this.spd = approach(this.spd, this.max * mz, 7 * dt); else if (mz < -0.1) this.spd = approach(this.spd, -3.5, 8 * dt); else this.spd = approach(this.spd, 0, 3 * dt);
      this.yaw = wrapAngle(this.yaw - mx * 1.5 * clamp(0.35 + Math.abs(this.spd) / 6, 0, 1) * dt * Math.sign(this.spd || 1));
    } else this.spd = approach(this.spd, 0, 20 * dt);
    const f = dirWorld(this.yaw, 0, 0, 1);
    // only allow moving onto water
    const ahead = this.pos.clone().addScaledVector(f, Math.sign(this.spd) * 1.3 + this.spd * dt);
    if (wHere && Math.abs(this.spd) > 0.1 && !this.water(ahead)) { if (Math.abs(this.spd) > 3) { this.sfx('kick', { pitch: 0.5, volume: 0.5 }); this.burst('splash', ahead, { count: 6 }); } this.spd = -this.spd * 0.2; const fv = b.vel.x * f.x + b.vel.z * f.z; if (fv * Math.sign(this.spd || -1) < 0) { b.vel.x -= f.x * fv; b.vel.z -= f.z * fv; } }
    b.vel.x = damp(b.vel.x, f.x * this.spd, 0.25, dt); b.vel.z = damp(b.vel.z, f.z * this.spd, 0.25, dt);
    if (wHere) { const target = wHere.surfaceY - 0.22; b.vel.y = (target - this.pos.y) * 8; } else b.vel.y -= GRAV * dt;
    const prevX = this.pos.x, prevZ = this.pos.z;
    this.move(dt);
    if (wHere && !this.water(this.pos)) { this.pos.x = prevX; this.pos.z = prevZ; b.vel.x = 0; b.vel.z = 0; if (Math.abs(this.spd) > 3) this.sfx('kick', { pitch: 0.5, volume: 0.5 }); this.spd = 0; } // never beach itself
    if (wHere) { const target = wHere.surfaceY - 0.22; if (Math.abs(this.pos.y - target) < 0.6) this.pos.y = damp(this.pos.y, target, 0.1, dt); }
    if (b.grounded && b.vel.y < 0) b.vel.y = 0;
    if (b.wallNormal && (b.wallNormal.x || b.wallNormal.z) && Math.abs(this.spd) > 2) { this.spd *= -0.3; this.sfx('kick', { pitch: 0.5 }); }
    this.respawnCheck(); this.setPose(this.pos, this.yaw);
    // visuals: bob + pitch with throttle + roll into turns
    if (this.vis) { const bob = wHere ? Math.sin(this.t * 2.2) * 0.06 : 0; this.vis.position.y = bob; this.vis.rotation.x = damp(this.vis.rotation.x, (wHere ? Math.sin(this.t * 1.7) * 0.04 : 0) - this.spd * 0.012, 0.3, dt); this.vis.rotation.z = damp(this.vis.rotation.z, (wHere ? Math.sin(this.t * 1.3) * 0.05 : 0) + mx * 0.12 * Math.abs(this.spd) / this.max, 0.25, dt); }
    if (this.refs.prop) this.refs.prop.rotation.z += (this.ridden ? 10 + Math.abs(this.spd) * 4 : 0) * dt;
    if (this.refs.flag) this.refs.flag.rotation.y = Math.sin(this.t * 6) * 0.25;
    if (wHere && Math.abs(this.spd) > 2 && (this.splashT -= dt) <= 0) { this.splashT = 0.1; this.burst('splash', this.world((Math.random() - 0.5) * 1.2, 0.1, -1.4), { count: 2, speed: 2 }); if (Math.random() < 0.1) this.sfx('splash', { volume: 0.25 }); }
    this.engine(dt, 0.5 + Math.abs(this.spd) / this.max * 0.5);
    this.seatRider();
  }
}

// =====================================================================================
// Hang glider: run off a ledge to glide; forward dives (faster), back flares (slower, floatier); fans give lift
// =====================================================================================
function gliderMesh(part, kit) {
  const g = kit.group(); const vis = kit.group(); g.add(vis);
  const wing = kit.group(); wing.position.y = 2.45; vis.add(wing);
  const shape = new THREE.Shape(); shape.moveTo(0, 1.6); shape.lineTo(2.6, -0.9); shape.quadraticCurveTo(0, -0.45, -2.6, -0.9); shape.closePath();
  const wg = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false }); wg.rotateX(-Math.PI / 2); wg.translate(0, 0, 0);
  const sail = kit.mesh(wg, 'orange', { side: THREE.DoubleSide }); wing.add(sail);
  const sg = new THREE.ShapeGeometry(shape); sg.rotateX(-Math.PI / 2); sg.scale(0.55, 1, 0.55); sg.translate(0, 0.06, -0.15);
  const stripe = kit.mesh(sg, 'yellow', { side: THREE.DoubleSide }); wing.add(stripe);
  const keel = kit.box(0.08, 0.08, 2.6, 'metalDark'); keel.geometry.translate(0, -0.04, 0); keel.position.z = 0.35; wing.add(keel);
  const cross = kit.box(4.6, 0.06, 0.06, 'metalDark'); cross.geometry.translate(0, -0.03, 0); cross.position.z = -0.4; wing.add(cross);
  for (const sx of [-1, 1]) { const tip = kit.sphere(0.09, 'red'); tip.position.set(sx * 2.55, -0.09, -0.92); wing.add(tip); }
  // A-frame control bar the rider holds
  const bar = kit.cyl(0.04, 0.04, 1.2, 'metal', 6); bar.rotation.z = Math.PI / 2; bar.position.set(0.6, 1.35, 0.25); vis.add(bar);
  for (const sx of [-1, 1]) { const s = kit.cyl(0.03, 0.03, 1.15, 'metal', 6); s.position.set(sx * 0.58, 1.35, 0.25); s.rotation.z = sx * 0.45; vis.add(s); }
  g.userData.refs = { vis, wing };
  return g;
}
class Glider extends Vehicle {
  constructor(part, ctx) { super(part, ctx, { seat: [0, 0, 0], radius: 0.45, height: 1.6, step: 0.35, usesJump: true }); this.flies = true; this.max = num(part, 'speed', 11); this.sinkBase = num(part, 'sink', 2.2); this.bank = 0; this.pitch = 0; this.airT = 0; this.windT = 0; this.cd = 0; this.sinks = true; }
  lift() {
    let up = 0; let list = [];
    try { list = this.ctx.world?.entitiesInRadius?.(this.pos, 2.2, isFan) || []; } catch (e) { list = []; }
    for (const f of list) { const dy = this.pos.y - f.pos.y; const H = f.height ?? 8; if (dy > -0.5 && dy < H + 4 && Math.hypot(this.pos.x - f.pos.x, this.pos.z - f.pos.z) < (f.r ?? 1.3) + 0.6) up = Math.max(up, (f.strength ?? 12) * 0.8 * clamp(1 - dy / (H + 4), 0.25, 1)); }
    return up;
  }
  step(dt) {
    const inp = this.input(); const b = this.body; const ix = inp?.move?.x ?? 0, iz = inp?.move?.z ?? 0;
    const gain = this.aiControl ? 1 : pedalGain(ix, iz), mx = ix * gain, mz = iz * gain; const g = b.grounded; this.cd -= dt;
    if (!this.ridden) { this.spd = approach(this.spd, 0, 12 * dt); }
    else if (g) {
      this.airT = 0;
      this.spd = approach(this.spd, mz > 0.1 ? 6.5 * mz : mz < -0.1 ? -2.5 : 0, (Math.abs(this.spd) > 7 ? 14 : 10) * dt);
      this.yaw = wrapAngle(this.yaw - mx * 2.4 * dt);
      if (inp?.jump?.pressed && this.cd <= 0) { b.vel.y = 9.5; this.spd = Math.max(this.spd, 7); this.cd = 0.3; this.sfx('jump', { pitch: 0.9 }); this.burst('dust', this.pos.clone(), { count: 6 }); }
    } else {
      this.airT += dt;
      const target = mz > 0.1 ? this.max + 5 * mz : mz < -0.1 ? this.max * 0.6 : this.max;
      this.spd = approach(this.spd, target, (this.spd < target ? 6 : 4) * dt);
      this.yaw = wrapAngle(this.yaw - mx * 1.5 * dt);
    }
    const f = dirWorld(this.yaw, 0, 0, 1);
    b.vel.x = f.x * this.spd; b.vel.z = f.z * this.spd;
    if (g || !this.ridden) b.vel.y -= GRAV * dt;
    else {
      const sink = mz > 0.1 ? this.sinkBase + 3 * mz : mz < -0.1 ? this.sinkBase * 0.55 : this.sinkBase; const up = this.lift();
      if (up > 0) { b.vel.y = approach(b.vel.y, up, 30 * dt); if ((this.windT -= dt) <= 0) { this.windT = 0.25; this.sfx('whoosh', { volume: 0.25, pitch: 1.2 }); } }
      else if (b.vel.y > -sink) b.vel.y = Math.max(-sink, b.vel.y - 30 * dt); else b.vel.y = approach(b.vel.y, -sink, 25 * dt);
    }
    this.move(dt); if (b.grounded && b.vel.y < 0) { if (this.airT > 0.4) { this.sfx('land', { pitch: 0.8 }); this.burst('dust', this.pos.clone(), { count: 8 }); } b.vel.y = 0; }
    if (b.wallNormal && (b.wallNormal.x || b.wallNormal.z) && Math.abs(this.spd) > 5) { const d = f.x * b.wallNormal.x + f.z * b.wallNormal.z; if (d < -0.5) { this.spd = -this.spd * 0.25; this.sfx('kick', { pitch: 0.7 }); this.burst('star', this.world(0, 2.2, 0.6), { count: 4 }); } }
    this.respawnCheck(); this.setPose(this.pos, this.yaw);
    this.bank = damp(this.bank, b.grounded ? 0 : -mx * 0.45, 0.15, dt); this.pitch = damp(this.pitch, b.grounded ? 0 : mz * 0.2 + clamp(b.vel.y * 0.03, -0.15, 0.2) * -1, 0.2, dt);
    if (this.vis) { this.vis.rotation.z = this.bank; this.vis.rotation.x = this.pitch; }
    if (this.refs.wing) this.refs.wing.position.y = 2.45 + (b.grounded ? 0 : Math.sin(this.t * 3) * 0.04);
    if (!b.grounded && this.ridden && Math.random() < dt * 6) this.burst('sparkle', this.world((Math.random() < 0.5 ? -1 : 1) * 2.5, 2.4, -0.9), { count: 1, color: 0xffffff, speed: 1 });
    this.seatRider();
  }
}

// =====================================================================================
// Rocket cart: hop in, it counts down and blasts along its rail, flinging you off the end
// =====================================================================================
const cartEnd = (part) => { const o = part?.props?.offset; return Array.isArray(o) && o.length >= 3 && o.every((x) => Number.isFinite(+x)) ? V3(+o[0], +o[1], +o[2]) : V3(0, 0, 24); };
function railGroup(part, kit) {
  const g = kit.group(); const E = cartEnd(part); const len = Math.max(0.5, E.length()); const dir = E.clone().normalize(); const side = V3(dir.z, 0, -dir.x).normalize(); if (side.lengthSq() < 0.5) side.set(1, 0, 0);
  for (const sx of [-1, 1]) { const A = side.clone().multiplyScalar(sx * 0.6).add(V3(0, 0.12, 0)); const B = A.clone().add(E); const d = B.clone().sub(A); const r = kit.cyl(0.06, 0.06, d.length(), 'metal', 6); r.position.copy(A); r.quaternion.setFromUnitVectors(V3(0, 1, 0), d.normalize()); g.add(r); }
  const n = Math.floor(len / 1.2);
  for (let i = 0; i <= n; i++) { const P = E.clone().multiplyScalar(i / Math.max(1, n)); const sl = kit.box(1.7, 0.12, 0.3, 'woodDark'); sl.position.copy(P); sl.rotation.y = Math.atan2(dir.x, dir.z); g.add(sl); }
  const buf = kit.roundedBox(1.8, 0.6, 0.4, 0.08, 'red'); buf.position.copy(dir.clone().multiplyScalar(-1.5)); buf.rotation.y = Math.atan2(dir.x, dir.z); g.add(buf);
  const kick = kit.wedge(1.8, 0.5, 1.0, 'yellow'); kick.position.copy(E.clone().add(dir.clone().multiplyScalar(0.5))); kick.rotation.y = Math.atan2(dir.x, dir.z); g.add(kick);
  return g;
}
function cartMesh(part, kit) {
  const g = kit.group(); const rails = railGroup(part, kit); g.add(rails);
  const E = cartEnd(part); const pitch = -Math.atan2(E.y, Math.hypot(E.x, E.z) || 1); const yawR = Math.atan2(E.x, E.z);
  const ori = kit.group(); ori.rotation.y = yawR; g.add(ori); const vis = kit.group(); vis.rotation.x = pitch; ori.add(vis);
  const body = kit.roundedBox(1.5, 0.6, 2.1, 0.12, 'blue'); body.position.y = 0.3; vis.add(body);
  const trim = kit.box(1.56, 0.12, 2.16, 'yellow'); trim.position.y = 0.75; vis.add(trim);
  const seat = kit.roundedBox(1.1, 0.5, 0.3, 0.08, 'red'); seat.position.set(0, 0.8, -0.75); vis.add(seat);
  const rocket = kit.group(); rocket.position.set(0, 0.65, -1.2); vis.add(rocket);
  const tube = kit.cyl(0.32, 0.38, 0.9, 'white', 14); tube.rotation.x = -Math.PI / 2; tube.position.z = 0.45; rocket.add(tube);
  const nozzle = kit.cyl(0.38, 0.25, 0.25, 'metalDark', 14); nozzle.rotation.x = -Math.PI / 2; nozzle.position.z = -0.45; rocket.add(nozzle);
  for (const sx of [-1, 1]) { const fin = kit.wedge(0.06, 0.4, 0.5, 'red'); fin.position.set(sx * 0.35, 0.1, 0); rocket.add(fin); }
  const flame = kit.group(); flame.position.z = -0.7; rocket.add(flame);
  const fo = kit.cone(0.3, 1.4, 0xff6a1a, 8, { emissive: 0xff4a00, transparent: true, opacity: 0.85 }); fo.rotation.x = -Math.PI / 2; fo.castShadow = false; flame.add(fo);
  const fi = kit.cone(0.18, 0.9, 'yellow', 8, { emissive: 0xffc000 }); fi.rotation.x = -Math.PI / 2; fi.castShadow = false; flame.add(fi);
  flame.visible = false;
  const wheels = []; for (const [x, z] of [[-0.6, 0.7], [0.6, 0.7], [-0.6, -0.7], [0.6, -0.7]]) { const w = kit.cyl(0.18, 0.18, 0.12, 'black', 12); w.geometry.translate(0, -0.06, 0); w.rotation.z = Math.PI / 2; w.position.set(x, 0.12, z); vis.add(w); wheels.push(w); }
  g.userData.refs = { rails, ori, vis, flame, wheels };
  return g;
}
class RocketCart extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.E = dirWorld(this.yaw, ...cartEnd(part).toArray()); this.len = Math.max(0.5, this.E.length()); this.dir = this.E.clone().divideScalar(this.len);
    this.top = num(part, 'speed', 26); this.fling = bool(part, 'launch', true); this.delay = num(part, 'delay', 0.7);
    this.mountable = true; this.usesJump = true; this.isVehicle = true; this.onRails = true; this.vel = new THREE.Vector3();
    const yawR = Math.atan2(cartEnd(part).x, cartEnd(part).z); this.seatOffset = [Math.sin(yawR) * -0.35, 0.75, Math.cos(yawR) * -0.35];
    this.state = 'idle'; this.s = 0; this.v = 0; this.timer = 0; this.engineT = 0; this._p = new THREE.Vector3(); this._l = new THREE.Vector3();
  }
  get ridden() { const p = this.player; return !!p && p.mounted === this; }
  drive() {}
  onMount() { if (this.state === 'idle') { this.state = 'count'; this.timer = 0; this.sfx('switch', { pitch: 0.8 }); } }
  onDismount() { this.vel.set(0, 0, 0); }
  place() { this._p.copy(this.home).addScaledVector(this.dir, this.s * this.len); this.setPose(this._p, this.yaw); const r = this.refs.rails; if (r) { const l = this._l.set(this.home.x - this.pos.x, this.home.y - this.pos.y, this.home.z - this.pos.z); const c = Math.cos(-this.yaw), sn = Math.sin(-this.yaw); r.position.set(l.x * c + l.z * sn, l.y, -l.x * sn + l.z * c); } }
  step(dt) {
    const p = this.player; const { flame, wheels = [], vis } = this.refs; const prevS = this.s;
    if (this.state === 'count') {
      this.timer += dt; if (vis) vis.position.x = Math.sin(this.t * 60) * 0.03;
      if (Math.random() < dt * 30) this.burst('sparkle', this.world(0, 0.6, -1.9), { count: 1, color: 0xffb000, speed: 3 });
      if (Math.floor(this.timer * 4) !== Math.floor((this.timer - dt) * 4)) this.sfx('switch', { pitch: 1 + this.timer, volume: 0.4 });
      if (this.timer >= this.delay) { this.state = 'run'; this.v = 4; if (vis) vis.position.x = 0; this.sfx('cannon', { pitch: 1.4 }); shake(this.ctx, 0.2, 200); }
    } else if (this.state === 'run') {
      this.v = Math.min(this.top, this.v + 30 * dt); this.s = Math.min(1, this.s + (this.v * dt) / this.len);
      if ((this.engineT -= dt) <= 0) { this.engineT = 0.12; this.sfx('engine', { pitch: 1 + this.v / this.top, volume: 0.4 }); }
      if (Math.random() < dt * 40) this.burst('fire', this.world(0, 0.6, -2.0), { count: 1, speed: 2 });
      if (this.ridden && this.ctx.input?.jump?.pressed) { const v = this.dir.clone().multiplyScalar(this.v * 0.8); v.y = Math.max(v.y, 0) + 12; try { p.launch?.(v, { lockMs: 200 }); } catch (e) { /* */ } }
      if (this.s >= 1) {
        if (this.ridden && this.fling) { const v = this.dir.clone().multiplyScalar(this.v); v.y = Math.max(v.y, 0) + 9; try { p.launch?.(v, { lockMs: 600 }); } catch (e) { /* */ } this.sfx('whoosh', { pitch: 0.8 }); this.burst('star', this.pos.clone().add(V3(0, 1, 0)), { count: 10 }); }
        this.state = this.fling ? 'gone' : 'stop'; this.timer = 0; this.v = 0;
        if (this.fling && this.refs.ori) { this.refs.ori.visible = false; this.burst('poof', this.world(0, 0.5, 0), { count: 12 }); this.setCollidersEnabled(false); }
      }
    } else if (this.state === 'stop') {
      if (!this.ridden) { this.timer += dt; if (this.timer > 1.5) this.state = 'return'; }
    } else if (this.state === 'return') {
      if (this.ridden) { this.state = 'stop'; this.timer = 0; }
      else { this.s = Math.max(0, this.s - (5 * dt) / this.len); if (this.s <= 0) this.state = 'idle'; }
    } else if (this.state === 'gone') {
      this.timer += dt; if (this.timer > 1.2) { this.s = 0; this.state = 'idle'; if (this.refs.ori) this.refs.ori.visible = true; this.setCollidersEnabled(true); this.place(); this.burst('poof', this.world(0, 0.5, 0), { count: 10 }); }
    }
    if (this.s !== prevS) this.place();
    this.vel.copy(this.dir).multiplyScalar(((this.s - prevS) * this.len) / Math.max(dt, 1e-4));
    if (flame) { flame.visible = this.state === 'run'; if (flame.visible) flame.scale.set(1, 1, 0.8 + Math.random() * 0.4); }
    const sp = (this.s - prevS) * this.len / 0.18; for (const w of wheels) w.rotation.x += sp;
  }
}

const mountProps = (sp, lbl) => ({ ...rideBodyFields(), speed: { type: 'number', label: lbl, default: sp, min: 4, max: 30, step: 0.5 } });
export default [
  { id: 'kart', category: 'vehicles', label: 'Go-Kart', description: 'Hop in (action). Steer with move; hold jump/crouch while turning to drift, release for a boost. Bonks enemies!',
    size: [1.8, 1.2, 2.8], scaleMode: 'none', props: {...mountProps(16,'Top speed'),
      acceleration:{type:'number',label:'Acceleration',min:4,max:40,default:18,step:.5},
      steering:{type:'number',label:'Steering ×',min:.4,max:2,default:1,step:.05},
      hopSpeed:{type:'number',label:'Hop speed',min:0,max:16,default:5.5,step:.5}},
    buildMesh: kartMesh, create: (part, ctx) => new Kart(part, ctx) },
  { id: 'hoverboard', category: 'vehicles', label: 'Hoverboard', description: 'Floats over land and water; jump to hop',
    size: [0.9, 0.5, 2.2], scaleMode: 'none', props: mountProps(13, 'Top speed'),
    buildMesh: hoverMesh, create: (part, ctx) => new Hoverboard(part, ctx) },
  { id: 'boat', category: 'vehicles', label: 'Motorboat', description: 'Putters around on water only',
    size: [1.8, 1.2, 3.2], scaleMode: 'none', props: mountProps(9, 'Top speed'),
    buildMesh: boatMesh, create: (part, ctx) => new Boat(part, ctx) },
  { id: 'hang_glider', category: 'vehicles', label: 'Hang Glider', description: 'Grab it (action), run off a ledge and glide. Forward dives, back flares; fans lift you',
    size: [5.2, 2.6, 2.6], scaleMode: 'none',
    props: { speed: { type: 'number', label: 'Glide speed', default: 11, min: 5, max: 20, step: 0.5 }, sink: { type: 'number', label: 'Sink rate', default: 2.2, min: 0.5, max: 6, step: 0.1 } },
    buildMesh: gliderMesh, create: (part, ctx) => new Glider(part, ctx) },
  { id: 'rocket_cart', category: 'vehicles', label: 'Rocket Cart', description: 'Hop in (action): it counts down, blasts along its rail and flings you off the end',
    size: [1.8, 1.4, 3], scaleMode: 'none',
    props: {
      offset: { type: 'vec3', label: 'Rail end', default: [0, 0, 24] },
      speed: { type: 'number', label: 'Top speed', default: 26, min: 8, max: 45, step: 1 },
      launch: { type: 'bool', label: 'Fling rider off the end', default: true },
      delay: { type: 'number', label: 'Countdown (s)', default: 0.7, min: 0, max: 3, step: 0.1 },
    },
    buildMesh: cartMesh, colliders: () => [box(1.5, 0.7, 2.1)], create: (part, ctx) => new RocketCart(part, ctx),
    editorGizmo: (part, kit) => { const E = cartEnd(part); const g = kit.group(); g.add(dashed(V3(0, 0.5, 0), E.clone().setY(E.y + 0.5), 0x7ff3ff)); if (part?.props?.launch !== false) { const d = E.clone().normalize().multiplyScalar(num(part, 'speed', 26)); d.y = Math.max(d.y, 0) + 9; const pts = [E.clone().setY(E.y + 0.9)]; const p = pts[0].clone(), v = d.clone(); for (let i = 0; i < 120 && p.y > E.y - 8; i++) { v.y -= (v.y > 0 ? 38 : 62) * 0.03; p.addScaledVector(v, 0.03); pts.push(p.clone()); } g.add(line(pts, 0xffb347)); } return unscaled(g); } },
];
