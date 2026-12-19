import {rideRecord} from '../systems/tuning.js';
import { interceptPoint } from './flightLead.js';
import { pedalGain } from '../parts/kart_axes.js';
// S3 Engine & travel owns. Flying vehicles / spacecraft / water craft from defineCraft (systems/api.js).
// Controls while ridden (PLAN2 3e, "6DOF-lite"):
//   fighter / plane: move.x yaws with a visual bank, move.z pitches (forward = nose down; auto-levels when released),
//     jump held = boost (uses craft.fuel), crouch held = air brake; below stall speed the nose drops. Can taxi on the ground.
//   hover / heli / broom: move.z drives forward/back, move.x yaws (with bank), jump = ascend, crouch = descend, else holds
//     altitude; heli tilts into travel and spins its 'rotor'. broom pitches its nose with speed.
//   balloon: jump = burner (rise; idle = slow sink), move.z drifts forward/back, move.x turns slowly; 'flame' child flickers.
//   spec.water (jet-ski style, any model): rides on water surfaces (jump = hop), crawls on land, cannot fly.
//   ramming an enemy faster than 4 m/s bowls it over (blunt 1). No weapons: attack = horn (shoves enemies, 2 s cooldown).
//   Fighters/planes auto-lift the nose when rolling fast on the ground (take-off). Children named wing*/rotor_<n> flap.
//   attack fires spec.weapons [{projectile, rate, mounts:[[x,y,z]], spread?}] via ctx.combat.fire (else ctx.spawn); action exits.
// Hull: craft.hull / craft.maxHull (spec.hull). Hits from enemies, hard crashes (wall/ground faster than 13 m/s) damage it; at
//   0 it explodes, ejects the rider upward and respawns at home (last landing pad visited) after 5 s.
// Fuel: craft.fuel / craft.maxFuel (100): boost drains 22/s, regenerates 6/s; landing pads refill hull and fuel.
// W7-04 feel pass: yaw / pitch rates ease in (yawRate / pitchRate), brake-turns are tighter and boosting turns wider;
//   boost has hysteresis (empty tank locks boost until 25% refilled) and a kick (sound, shake, trail ring); winged craft park
//   on the ground (crouch brakes to a stop; mounting a grounded craft starts parked until you press jump or a direction),
//   gentle touchdowns (nose-down below 9 m/s) settle instead of bouncing. Hooks for systems/dogfight.js: craft.lockTarget
//   (an actor: shots lead it when within ~30 degrees of the nose), ctx.events 'craftFire' {craft} after each volley.
// Camera: ThirdPersonCamera switches to its 'flight' chase mode automatically while you ride a craft (isCraft).
// Named children animated if present: 'vis' (bank/pitch), 'rotor' (spin Y), 'prop' (spin Z), 'flame' (balloon burner),
//   'thrust' (engine glow scaled by throttle). craftModel(kit, model, colors) builds a default model for each type.
import * as THREE from 'three';
const _nose = new THREE.Vector3(), _lead = new THREE.Vector3();
import { Actor } from '../play/Actor.js';
import { approach, clamp, damp, wrapAngle } from '../core/math.js';
import { migratedFor, createVehicle } from './vehicles/registry.js'; // W3-01: legacy ids rebuilt on a vehicle class
import { getAim } from './aim.js';
import { getProjectile } from './api.js';

// ------------------------------------------------------------------ default models (front +Z, bottom-centre origin)
export function craftModel(kit, model, o = {}) {
  const c = o.color ?? 0xe8ecf4, a = o.accent ?? 0xff7a2a, g = o.glass ?? 0x7fe0ff, d = o.dark ?? 0x39404e, r = o.r ?? 1;
  const vis = kit.group(); vis.name = 'vis';
  const glass = (rr) => kit.sphere(rr, g, { emissive: 0x1a5a70 });
  const thrust = (x, y, z, rr) => { const t = kit.cyl(rr, rr * 0.7, 0.25, kit.glow ? kit.glow(o.glow ?? 0x6ff6ff) : 0x6ff6ff, 10); t.rotation.x = -Math.PI / 2; t.position.set(x, y, z); t.name = 'thrust'; return t; };
  if (model === 'fighter') {
    const hull = kit.cone(0.42 * r, 2.6 * r, c, 8); hull.rotation.x = Math.PI / 2; hull.position.set(0, 0.55 * r, -1.1 * r); vis.add(hull);
    const back = kit.roundedBox(0.9 * r, 0.55 * r, 1.0 * r, 0.15, c); back.position.set(0, 0.3 * r, -0.9 * r); vis.add(back);
    for (const sx of [-1, 1]) {
      const w = kit.wedge(1.5 * r, 0.12 * r, 1.3 * r, a); w.rotation.y = Math.PI; w.position.set(sx * 1.05 * r, 0.42 * r, -0.7 * r); vis.add(w);
      const tip = kit.box(0.12 * r, 0.5 * r, 0.6 * r, c); tip.position.set(sx * 1.8 * r, 0.3 * r, -0.9 * r); vis.add(tip);
      const gun = kit.cyl(0.06 * r, 0.06 * r, 0.8 * r, d, 6); gun.rotation.x = Math.PI / 2; gun.position.set(sx * 0.8 * r, 0.42 * r, 0.1 * r); vis.add(gun);
    }
    const canopy = glass(0.32 * r); canopy.scale.set(1, 0.8, 1.6); canopy.position.set(0, 0.65 * r, -0.2 * r); vis.add(canopy);
    vis.add(thrust(0, 0.5 * r, -1.45 * r, 0.3 * r));
  } else if (model === 'plane') {
    const hull = kit.capsule(0.38 * r, 1.9 * r, c); hull.rotation.x = Math.PI / 2; hull.position.set(0, 0.62 * r, -1.0 * r); vis.add(hull);
    for (const y of [0.35, 1.05]) { const w = kit.roundedBox(4.2 * r, 0.1 * r, 0.8 * r, 0.04, a); w.position.set(0, y * r, 0.15 * r); vis.add(w); }
    for (const sx of [-1.4, 1.4]) for (const z of [-0.15, 0.45]) { const s = kit.cyl(0.03 * r, 0.03 * r, 0.7 * r, d, 5); s.position.set(sx * r, 0.42 * r, z * r); vis.add(s); }
    const tail = kit.roundedBox(1.4 * r, 0.08 * r, 0.5 * r, 0.03, a); tail.position.set(0, 0.7 * r, -1.25 * r); vis.add(tail);
    const fin = kit.roundedBox(0.08 * r, 0.6 * r, 0.5 * r, 0.03, a); fin.position.set(0, 0.72 * r, -1.25 * r); vis.add(fin);
    const prop = kit.group(); prop.name = 'prop'; prop.position.set(0, 0.62 * r, 1.0 * r);
    const bl = kit.box(1.3 * r, 0.12 * r, 0.05 * r, d); bl.position.y = -0.06 * r; prop.add(bl); const hub = kit.sphere(0.12 * r, a); hub.position.set(0, -0.12 * r, 0); prop.add(hub); vis.add(prop);
    for (const sx of [-1, 1]) { const wh = kit.cyl(0.18 * r, 0.18 * r, 0.1 * r, d, 12); wh.rotation.z = Math.PI / 2; wh.position.set(sx * 0.5 * r, 0.18 * r, 0.35 * r); vis.add(wh); }
  } else if (model === 'heli') {
    const cab = kit.sphere(0.75 * r, c); cab.scale.set(1, 0.9, 1.25); cab.position.y = 0.2 * r; vis.add(cab);
    const win = glass(0.5 * r); win.scale.set(1.1, 0.8, 1); win.position.set(0, 0.55 * r, 0.45 * r); vis.add(win);
    const boom = kit.cyl(0.1 * r, 0.18 * r, 1.8 * r, c, 8); boom.rotation.x = -Math.PI / 2; boom.position.set(0, 0.75 * r, -0.6 * r); vis.add(boom);
    const fin = kit.roundedBox(0.08 * r, 0.6 * r, 0.4 * r, 0.03, a); fin.position.set(0, 0.6 * r, -2.3 * r); vis.add(fin);
    for (const sx of [-1, 1]) { const sk = kit.roundedBox(0.08 * r, 0.08 * r, 1.6 * r, 0.03, d); sk.position.set(sx * 0.55 * r, 0, 0); vis.add(sk); }
    const mast = kit.cyl(0.06 * r, 0.06 * r, 0.35 * r, d, 6); mast.position.y = 1.45 * r; vis.add(mast);
    const rotor = kit.group(); rotor.name = 'rotor'; rotor.position.y = 1.78 * r;
    for (const ang of [0, Math.PI / 2]) { const b = kit.box(3.4 * r, 0.05 * r, 0.18 * r, d); b.rotation.y = ang; rotor.add(b); }
    vis.add(rotor);
  } else if (model === 'balloon') {
    const env = kit.sphere(1.6 * r, c); env.scale.set(1, 1.2, 1); env.position.y = 2.1 * r; vis.add(env);
    for (let i = 0; i < 6; i++) { const s = kit.roundedBox(0.12 * r, 3.3 * r, 0.12 * r, 0.04, a); const ang = (i / 6) * Math.PI * 2; s.position.set(Math.sin(ang) * 1.45 * r, 2.3 * r, Math.cos(ang) * 1.45 * r); s.rotation.set(Math.cos(ang) * 0.25, 0, -Math.sin(ang) * 0.25); vis.add(s); }
    const basket = kit.roundedBox(1.0 * r, 0.6 * r, 1.0 * r, 0.08, 0xb07a40); vis.add(basket);
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const rope = kit.cyl(0.02 * r, 0.02 * r, 1.4 * r, d, 4); rope.position.set(x * 0.42 * r, 0.6 * r, z * 0.42 * r); vis.add(rope); }
    const flame = kit.cone(0.2 * r, 0.6 * r, kit.glow ? kit.glow(0xffa020) : 0xffa020, 8); flame.name = 'flame'; flame.position.y = 1.45 * r; vis.add(flame);
  } else if (model === 'broom') {
    const stick = kit.cyl(0.06 * r, 0.06 * r, 2.4 * r, 0x8a5a2a, 8); stick.rotation.x = Math.PI / 2; stick.position.set(0, 0.55 * r, -1.0 * r); vis.add(stick);
    const bristle = kit.cone(0.35 * r, 0.9 * r, 0xe0b050, 10); bristle.rotation.x = Math.PI / 2; bristle.position.set(0, 0.55 * r, -1.6 * r); vis.add(bristle);
    const band = kit.cyl(0.12 * r, 0.12 * r, 0.12 * r, a, 10); band.rotation.x = Math.PI / 2; band.position.set(0, 0.55 * r, -1.05 * r); vis.add(band);
  } else { // hover
    const hull = kit.cyl(1.1 * r, 1.3 * r, 0.35 * r, c, 24); hull.position.y = 0.25 * r; vis.add(hull);
    const rim = kit.torus(1.25 * r, 0.08 * r, a); rim.rotation.x = Math.PI / 2; rim.position.y = 0.32 * r; vis.add(rim);
    const dome = glass(0.55 * r); dome.position.y = 0.45 * r; vis.add(dome);
    const glow = kit.cyl(0.7 * r, 0.5 * r, 0.12 * r, kit.glow ? kit.glow(o.glow ?? 0x6ff6ff) : 0x6ff6ff, 16); glow.position.y = 0.12 * r; glow.name = 'thrust'; vis.add(glow);
  }
  return kit.group(vis);
}

export function craftMesh(rec, kit, part) {
  if (typeof rec.buildMesh === 'function') { try { const m = rec.buildMesh(kit, part); if (m) return m; } catch (e) { console.error('[craft buildMesh ' + rec.id + ']', e); } }
  return craftModel(kit, rec.model, { color: rec.color, accent: rec.accent, r: rec.radius });
}

const _v = new THREE.Vector3(), _f = new THREE.Vector3(), _m = new THREE.Vector3(), _cv = new THREE.Vector3();
const WINGED = new Set(['fighter', 'plane']);
export class Craft extends Actor {
  constructor(part, ctx, rec) {
    // W3-01: an id listed in a defineVehicle `was` drives on its vehicle class (keeps this record's mesh, seat and size)
    if (migratedFor(rec?.id)) { const e = createVehicle(rec.id, part, ctx, { seat: rec.seat || [0, (rec.height ?? 1) * 0.6, 0], body: { radius: rec.radius, height: rec.height }, legacy: rec }); if (e) return e; }
    rec=rideRecord(part,rec,true);
    super(part, ctx, { radius: rec.radius, height: rec.height, gravity: 40, hp: rec.hull, stompable: false, contactDamage: 0 });
    this.accFactor=Math.min(2,Math.max(.5,Number(part.props?.accMul)||1));this.rec = rec; this.isCraft = true; this.isVehicle = true; this.mountable = true; this.noContact = true; this.noSeparate = true;
    this.seatOffset = rec.seat || [0, rec.height * 0.6, 0]; this.seatYaw = 0; this.riderPose = rec.riderPose || 'pilot'; this.usesJump = true; this.usesAttack = true; // no weapons: attack = horn (never falls through to dismount)
    this.protectsPlayer = rec.protectsPlayer ?? true; this.hidePlayer = !!rec.hidePlayer;
    this.speed = 0; this.pitch = 0; this.bank = 0; this.fireCd = 0; this.home = this.pos.clone(); this.homeYaw = this.yaw; this.downT = 0; this.maxHull = rec.hull;
    this.maxFuel = rec.fuel ?? 100; this.fuel = this.maxFuel; this.boosting = false; this.throttle = 0; this.crashCd = 0; this.vy = 0; this.t = 0;
    this.water = !!rec.water; this.winged = !this.water && WINGED.has(rec.model);
    const o = this.object3D, n = (k) => o.getObjectByName(k) || null;
    this.vis = n('vis') || o.children[0] || null; this.rotor = n('rotor'); this.prop = n('prop'); this.flame = n('flame'); this.thrustFx = n('thrust');
    this._muzzle = 0; this._hornCd = 0; this.yawRate = 0; this.pitchRate = 0; this.boostLock = false; this.parked = false; this.lockTarget = null;
    // flapping wings: children named wingL / wingR / wing* / rotor_<n> (creature craft such as bats, dragons, birds)
    this.flappers = []; o.traverse((c) => { if (c !== o && /^(wing|rotor_)/.test(c.name || '')) this.flappers.push({ o: c, side: Math.sign(c.position.x) || (c.name.endsWith('L') || c.name.endsWith('_0') ? -1 : 1), z0: c.rotation.z }); });
  }
  get hull() { return Math.max(0, this.hp); }
  set hull(v) { this.hp = v; }
  get ridden() { const p = this.ctx.player; return !!p && p.mounted === this; }
  get alwaysActive() { return this.ridden || this.downT > 0; }
  drive(input) { this.inp = input; }
  onMount(p) {
    this.yawRate = 0; this.pitchRate = 0;
    if (this.winged && this.body.grounded && Math.abs(this.speed) < 3) { this.parked = true; this.speed = 0; }
    try { this.ctx.lastCraft = this; this.ctx.camera?.setMode?.('flight'); this.ctx.audio?.play('thrust', { pos: this.pos }); this.ctx.events?.emit('mount', { entity: this, on: true, kind: 'craft' }); } catch (e) {}
  }
  onDismount() { this.inp = null; this.boosting = false; this.parked = false; this.lockTarget = null; try { this.ctx.camera?.setMode?.('follow'); this.ctx.events?.emit('mount', { entity: this, on: false, kind: 'craft' }); } catch (e) {} }
  sfx(name, o = {}) { try { this.ctx.audio?.play(name, { pos: this.pos, ...o }); } catch (e) {} }
  fx(kind, pos, o = {}) { try { this.ctx.particles?.burst(kind, pos || this.pos.clone(), o); } catch (e) {} }
  update(dt, ctx = this.ctx) {
    this.t += dt;
    if (this.downT > 0) { this.downT -= dt; if (this.downT <= 0) this._respawn(); return; }
    if (this.invuln > 0) this.invuln -= dt;
    if (this.crashCd > 0) this.crashCd -= dt;
    this._flashStep(dt);
    const b = this.body, rec = this.rec;
    if (this.fireCd > 0) this.fireCd -= dt;
    if (!this.boosting) this.fuel = Math.min(this.maxFuel, this.fuel + (rec.fuelRegen ?? 6) * dt);
    const gs = ctx.gravityScale ?? 1;
    if (!this.ridden) {
      this.inp = null; this.boosting = false; this.throttle = approach(this.throttle, 0, dt);
      this.speed = approach(this.speed, 0, 12 * dt); this.pitch = damp(this.pitch, 0, 0.2, dt); this.bank = damp(this.bank, 0, 0.2, dt);
      b.vel.x = Math.sin(this.yaw) * this.speed; b.vel.z = Math.cos(this.yaw) * this.speed;
      const fallG = rec.model === 'balloon' ? 3 : 40;
      b.vel.y -= fallG * gs * dt; if (b.vel.y < -this.terminal) b.vel.y = -this.terminal;
      if (rec.model === 'balloon' && b.vel.y < -2) b.vel.y = -2;
      if (this.water) this._float(dt, null); else this._buoy(dt);
      ctx.world.moveBody(b, dt); if (b.grounded && b.vel.y < 0) b.vel.y = 0;
      this._visual(dt); return;
    }
    const inp = this.inp || ctx.input || {}, m = inp.move || { x: 0, z: 0 };
    const gain = pedalGain(m.x || 0, m.z || 0), mx = (m.x || 0) * gain;
    let mz = (m.z || 0) * gain;
    const up = !!inp.jump?.held, down = !!inp.crouch?.held;
    const sp = rec.speed;
    if (this.winged) {
      if (this.parked && (up || Math.abs(mx) > 0.2 || Math.abs(mz) > 0.2 || !b.grounded)) this.parked = false;
      const wasBoost = this.boosting;
      if (this.fuel <= 0.5) this.boostLock = true; else if (this.boostLock && this.fuel >= this.maxFuel * 0.25) this.boostLock = false;
      this.boosting = up && this.fuel > 0 && !this.boostLock && !this.parked;
      if (this.boosting) this.fuel = Math.max(0, this.fuel - (rec.fuelDrain ?? 22) * dt);
      if (this.boosting && !wasBoost) this._boostKick();
      // turn rate eases in; braking tightens the turn, boosting widens it
      const turnK = (b.grounded ? 0.7 : 1) * (down && !b.grounded ? 1.3 : this.boosting ? 0.85 : 1);
      this.yawRate = damp(this.yawRate, -mx * rec.turn.yaw * turnK, 0.06, dt);
      this.yaw += this.yawRate * dt;
      this.bank = damp(this.bank, clamp(this.yawRate / Math.max(0.5, rec.turn.yaw), -1.2, 1.2) * 0.8, 0.1, dt);
      const target = this.parked ? 0 : down ? (b.grounded ? 0 : Math.max(sp.min, sp.cruise * 0.35)) : this.boosting ? sp.boost : sp.cruise;
      this.speed = approach(this.speed, target, (target > this.speed ? (this.boosting ? 24 : 12) : b.grounded && down ? 20 : 16) * this.accFactor * dt);
      if (b.grounded && down && this.speed < 0.6) { this.speed = 0; this.parked = true; }
      if (b.grounded && !down && this.speed > Math.max(5, sp.min * 1.1)) {
        this.pitch = Math.min(this.pitch, -0.3);
        this.pitchRate = Math.min(this.pitchRate, 0);
        this.launchT = 0.85;
      }
      if (mz <= 0.05 || down) this.launchT = 0;
      if (this.launchT > 0) { mz = 0; this.launchT -= dt; }
      this.pitchRate = damp(this.pitchRate, mz * rec.turn.pitch, 0.06, dt);
      if (Math.abs(mz) > 0.05) this.pitch = clamp(this.pitch + this.pitchRate * dt, -1.15, 1.15); // pitch > 0 = nose down
      else this.pitch = damp(this.pitch, 0, 0.9, dt); // auto-level
      if (b.grounded && this.pitch > 0) this.pitch = 0;
      const stall = Math.max(4, sp.min * 0.9);
      if (this.speed < stall && !b.grounded) this.pitch = approach(this.pitch, 0.6, 1.2 * dt);
      const cp = Math.cos(this.pitch);
      b.vel.set(Math.sin(this.yaw) * cp * this.speed, -Math.sin(this.pitch) * this.speed, Math.cos(this.yaw) * cp * this.speed);
      if (this.speed < stall && !b.grounded) b.vel.y -= 8 * gs;
      if (b.grounded && this.pitch >= 0) b.vel.y = Math.min(b.vel.y, -1);
      this.throttle = approach(this.throttle, this.boosting ? 1 : this.parked ? 0.1 : down ? 0.2 : 0.6, 3 * dt);
    } else if (rec.model === 'balloon') {
      this.yaw -= mx * rec.turn.yaw * 0.5 * dt;
      this.speed = approach(this.speed, mz * sp.cruise, 3 * this.accFactor * dt);
      this.vy = approach(this.vy, up ? 3.5 : down ? -3.5 : -0.9 * gs, (up ? 3 : 2) * dt);
      b.vel.set(Math.sin(this.yaw) * this.speed, this.vy, Math.cos(this.yaw) * this.speed);
      this.bank = damp(this.bank, Math.sin(this.t * 0.8) * 0.04 - mx * 0.08, 0.5, dt); this.pitch = damp(this.pitch, -mz * 0.06, 0.5, dt);
      this.throttle = up ? 1 : 0.15;
      if (up && Math.random() < dt * 6) this.sfx('fire', { volume: 0.25, pitch: 0.6 });
    } else {
      // hover / heli / broom / water
      this.yawRate = damp(this.yawRate, -mx * rec.turn.yaw, 0.05, dt);
      this.yaw += this.yawRate * dt;
      this.bank = damp(this.bank, -mx * (rec.model === 'broom' ? 0.6 : 0.35) * Math.min(1, 0.3 + Math.abs(this.speed) / Math.max(1, sp.cruise)), 0.15, dt);
      const wasBoost = this.boosting;
      if (this.fuel <= 0.5) this.boostLock = true; else if (this.boostLock && this.fuel >= this.maxFuel * 0.25) this.boostLock = false;
      this.boosting = up && mz > 0.5 && (this.water || rec.model === 'broom') && this.fuel > 0 && !this.boostLock;
      if (this.boosting && !wasBoost) this._boostKick();
      if (this.boosting) this.fuel = Math.max(0, this.fuel - (rec.fuelDrain ?? 22) * dt);
      const target = mz * (this.boosting ? sp.boost : sp.cruise) * (this.water && !b.water ? 0.25 : 1);
      this.speed = approach(this.speed, target, (rec.accel ?? (this.water ? 14 : 16)) * this.accFactor * dt);
      const tilt = rec.model === 'heli' ? 0.3 : rec.model === 'broom' ? 0.18 : 0.12;
      this.pitch = damp(this.pitch, clamp(this.speed / Math.max(1, sp.cruise), -1, 1.3) * tilt, 0.2, dt);
      b.vel.x = Math.sin(this.yaw) * this.speed; b.vel.z = Math.cos(this.yaw) * this.speed;
      if (this.water) this._float(dt, inp);
      else b.vel.y = approach(b.vel.y, up ? (rec.climb ?? 7) : down ? -(rec.climb ?? 7) : 0, 25 * dt);
      this.throttle = approach(this.throttle, Math.min(1, 0.35 + Math.abs(mz) * 0.5 + (up ? 0.3 : 0)), 3 * dt);
    }
    if (!this.water) this._buoy(dt);
    const preSpeed = b.vel.length();
    ctx.world.moveBody(b, dt);
    this._crashCheck(preSpeed, ctx);
    if (inp.attack?.held && this.fireCd <= 0 && rec.weapons.length) this._fire(ctx);
    if (this._hornCd > 0) this._hornCd -= dt;
    if (Math.abs(this.speed) > 4) this._ram(ctx);
    if (inp.attack?.pressed && !rec.weapons.length && this._hornCd <= 0) this._horn(ctx);
    if (this.boosting && Math.random() < dt * 30) this.fx('trail', this._rel(0, rec.height * 0.5, -rec.radius * 1.4, _m).clone(), { count: 1, color: 0x8ff6ff });
    if (this.speed > 0.5 && b.grounded && !this.winged && !this.water && Math.random() < dt * 10) this.fx('dust', null, { count: 1 });
    this._visual(dt);
  }
  // S2 sweep: every craft floats. Water is a floor for the hull (it used to be ignored: a plane parked on a lake sank to the bed,
  // a balloon or a diving fighter flew on under water). Rising out is free; going down is stopped at the waterline and the
  // hull bobs back up to it.
  _buoy(dt) {
    const b = this.body, w = this.ctx.world.waterAt?.(this.pos, 1.2); if (!w) return;
    const target = w.surfaceY - this.rec.height * 0.15;
    if (this.pos.y + Math.min(0, b.vel.y) * dt < target + 0.05) {
      // a floor, not a drag: never cross the waterline going down; below it, spring back up to it
      b.vel.y = Math.max(b.vel.y, (target - this.pos.y) / Math.max(dt, 1e-3) * (this.pos.y < target ? 0.1 : 1));
      if (!this._wet) { this._wet = true; this.sfx('splash'); this.fx('splash', _m.set(this.pos.x, w.surfaceY, this.pos.z), { count: 6, size: 1 }); }
      if (this.winged && this.pitch > 0) this.pitch = damp(this.pitch, 0, 0.1, dt);
    } else if (this.pos.y > target + 0.6) this._wet = false;
  }
  // jet-ski: ride on the water surface; jump hops
  _float(dt, inp) {
    const b = this.body, w = this.ctx.world.waterAt?.(this.pos, 1.2);
    if (w) {
      const target = w.surfaceY - this.rec.height * 0.15;
      if (this.pos.y < target + 0.25) { b.vel.y = approach(b.vel.y, (target - this.pos.y) * 6, 60 * dt); }
      else b.vel.y -= 40 * dt;
      if (inp?.jump?.pressed && this.pos.y < target + 0.4) { b.vel.y = this.rec.hop ?? 9; this.sfx('splash'); }
      if (Math.abs(this.speed) > 3 && Math.random() < dt * 12) this.fx('splash', _m.set(this.pos.x - Math.sin(this.yaw) * this.rec.radius, w.surfaceY, this.pos.z - Math.cos(this.yaw) * this.rec.radius), { count: 2, size: 0.7 });
    } else b.vel.y -= 40 * (this.ctx.gravityScale ?? 1) * dt;
  }
  _crashCheck(preSpeed, ctx) {
    const b = this.body, wn = b.wallNormal;
    let impact = 0;
    if (wn && (Math.abs(wn.x) + Math.abs(wn.z)) > 0.3) impact = Math.abs(this.speed) * 0.9;
    if (b.landed && (b.landingSpeed ?? 0) > 12 && (this.winged ? this.pitch > 0.35 : true)) impact = Math.max(impact, b.landingSpeed);
    else if (b.landed && this.winged && this.ridden && (b.landingSpeed ?? 0) > 2) { // touchdown: settle the nose, puff of dust
      this.pitch = Math.min(this.pitch, 0); if ((b.landingSpeed ?? 0) > 4) { this.fx('dust', null, { count: 6 }); this.sfx('land', { volume: 0.5 }); }
    }
    if (b.hitCeiling) impact = Math.max(impact, preSpeed * 0.5);
    if (impact > (this.rec.crashSpeed ?? 13) && this.crashCd <= 0) {
      this.crashCd = 0.8; this.speed *= -0.25; this.pitch = Math.min(this.pitch, 0);
      if (wn) { b.vel.x += wn.x * 6; b.vel.z += wn.z * 6; }
      b.vel.y = Math.max(b.vel.y, 4);
      this.fx('debris', null, { count: 8 }); this.fx('smoke', null, { count: 6 }); this.sfx('break'); ctx.camera?.shake?.(0.5, 300);
      this.damage(Math.max(1, Math.floor(impact / 14)));
    } else if (impact > 6 && this.crashCd <= 0) { this.crashCd = 0.3; this.speed *= 0.5; this.sfx('kick', { volume: 0.5 }); }
  }
  // flying into an enemy at speed bowls it over (blunt 1, 0.6 s per enemy) instead of knocking the pilot off
  _ram(ctx) {
    const t = ctx.time ?? 0, r = this.rec.radius + 0.5; let n = 0;
    const list = ctx.world?.entitiesInRadius?.(this.pos, r, (e) => e.isEnemy && !e.dead && !e.dying) || [];
    if (!list.length) return;
    const m = (this._rams ||= new Map());
    for (const e of list) {
      if ((m.get(e) ?? -1) > t) continue; m.set(e, t + 0.6); n++;
      const d = new THREE.Vector3(e.pos.x - this.pos.x, 0, e.pos.z - this.pos.z); if (d.lengthSq() < 1e-4) d.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); d.normalize();
      try { e.onHit?.({ kind: 'blunt', damage: 1, knock: 8 + Math.abs(this.speed) * 0.3, from: ctx.player, dir: d }, ctx); } catch (err) { console.error(err); }
    }
    if (m.size > 32) for (const [k, v] of m) if (v < t) m.delete(k);
    if (n) { this.sfx('kick'); this.fx('star', null, { count: 4 }); ctx.camera?.shake?.(0.15, 120); }
  }
  // weaponless craft: attack = horn that shoves nearby enemies away (2 s cooldown)
  _horn(ctx) {
    this._hornCd = 2; this.sfx(this.rec.hornSound ?? 'whistle', { pitch: 0.7 }); this.fx('ring', this.pos.clone().setY(this.pos.y + this.rec.height * 0.5), { size: 5 });
    for (const e of ctx.world?.entitiesInRadius?.(this.pos, 5, (e) => e.isEnemy && !e.dead && !e.dying) || []) {
      const d = new THREE.Vector3(e.pos.x - this.pos.x, 0, e.pos.z - this.pos.z); if (d.lengthSq() < 1e-4) d.set(0, 0, 1); d.normalize();
      if (e.body?.vel && !e.heavy && !e.isBoss) { e.body.vel.x = d.x * 10; e.body.vel.z = d.z * 10; e.body.vel.y = Math.max(e.body.vel.y, 5); e.body.grounded = false; if ('knockT' in e) e.knockT = 0.4; } // shove only, no damage
    }
  }
  _boostKick() {
    this.sfx('thrust', { volume: 0.7, pitch: 1.1 });
    if (this.ridden) { try { this.ctx.camera?.shake?.(0.12, 160); } catch (e) {} }
    this.fx('ring', this._rel(0, this.rec.height * 0.5, -this.rec.radius * 1.3, _m).clone(), { size: 1.6, color: 0x8ff6ff });
  }
  _rel(x, y, z, out) { // craft-local offset -> world (yaw, plus pitch lift along the nose)
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    return out.set(this.pos.x + x * c + z * s, this.pos.y + y - z * Math.sin(this.pitch), this.pos.z - x * s + z * c);
  }
  _fire(ctx) {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), cp = Math.cos(this.pitch);
    const dir = _f.set(s * cp, -Math.sin(this.pitch), c * cp);
    // gentle aim assist toward an enemy within ~10 degrees of the nose
    let best = null, bd = 0.985;
    for (const e of ctx.world?.entitiesInRadius?.(this.pos, 60, (e) => e.isEnemy && !e.dead && !e.dying) || []) {
      _v.set(e.pos.x - this.pos.x, e.pos.y + (e.body?.height ?? 1) * 0.5 - this.pos.y - this.rec.height * 0.5, e.pos.z - this.pos.z); const d = _v.length(); if (d < 1) continue;
      const k = _v.dot(dir) / d; if (k > bd) { bd = k; best = _v.clone().divideScalar(d); }
    }
    if (best) dir.lerp(best, 0.8).normalize();
    const nose = _nose.set(s * cp, -Math.sin(this.pitch), c * cp);
    // F3: every gun mount converges on ONE point: what the (assisted) nose ray meets, else 45 m ahead (aim.craftConverge).
    // The HUD flight reticle is drawn at that point's projection, so the reticle shows exactly where the guns hit;
    // parallel mounts used to fly wide of it by the mount offsets and the camera's height above the craft.
    const aimSvc = getAim(ctx); const conv = aimSvc ? aimSvc.craftConverge(this, dir, _cv) : null;
    for (const w of this.rec.weapons) {
      if (!w?.projectile) continue;
      this.fireCd = 1 / Math.max(0.5, w.rate ?? 4);
      const mounts = w.mounts || [[0, 0.5, 1]];
      const list = w.alternate === false ? mounts : [mounts[this._muzzle++ % mounts.length]];
      for (const mp of list) {
        const from = new THREE.Vector3(this.pos.x + mp[0] * c + mp[2] * s, this.pos.y + mp[1] - mp[2] * Math.sin(this.pitch), this.pos.z - mp[0] * s + mp[2] * c);
        const spdMul = 1 + Math.max(0, this.speed) / 40;
        const dd = dir.clone();
        const pj = getProjectile(w.projectile), speed = (pj?.speed ?? 30) * spdMul;
        const target = interceptPoint(from, nose, this.lockTarget, speed, _lead) || conv;
        if (target && aimSvc) aimSvc.shotDir(from, target, speed, pj?.gravity || 0, dd);
        else if (target) dd.copy(target).sub(from).normalize();
        if (w.spread) { dd.x += (Math.random() - 0.5) * w.spread; dd.y += (Math.random() - 0.5) * w.spread; dd.normalize(); }
        let e = null;
        try {
          if (ctx.combat?.fire) e = ctx.combat.fire(w.projectile, { from, dir: dd, owner: ctx.player, speedMul: spdMul, aimed: true });
          else e = ctx.spawn?.(w.projectile, { pos: [from.x, from.y, from.z], yawRad: Math.atan2(dd.x, dd.z), vel: [dd.x * speed, dd.y * speed, dd.z * speed], owner: ctx.player });
        } catch (err) { console.error(err); }
        if (e) { e.spawner = this; if (e.owner == null) e.owner = ctx.player; }
        this.fx('muzzle', from, { count: 2, color: 0xffe08a });
      }
      this.sfx(w.sound ?? (this.rec.model === 'plane' ? 'shoot' : 'laser'), { volume: 0.5 });
    }
    try { ctx.events?.emit('craftFire', { craft: this }); } catch (e) {}
  }
  _visual(dt) {
    const v = this.vis;
    if (v) { v.rotation.z = this.bank; v.rotation.x = this.pitch; if (this.rec.model === 'balloon' || this.rec.model === 'hover') v.position.y = Math.sin(this.t * 2) * 0.06; }
    const spin = (this.ridden ? 1 : 0.15) * (0.4 + this.throttle);
    if (this.rotor) this.rotor.rotation.y += dt * 28 * spin;
    if (this.prop) this.prop.rotation.z += dt * 40 * spin;
    if (this.flame) { const on = this.ridden && this.throttle > 0.5; this.flame.visible = on; if (on) this.flame.scale.set(1, 0.8 + Math.random() * 0.5, 1); }
    if (this.flappers.length) {
      const air = !this.body.grounded || this.ridden, rate = this.boosting ? 16 : 9 + this.throttle * 5;
      for (const f of this.flappers) f.o.rotation.z = f.z0 + f.side * (air ? Math.sin(this.t * rate) * 0.55 + 0.1 : -0.35);
    }
    if (this.thrustFx) { const k = 0.6 + this.throttle * 0.8 + (this.boosting ? 0.4 : 0); this.thrustFx.scale.set(k, k, k * (this.boosting ? 1.6 : 1)); }
  }
  damage(n = 1) {
    if (this.downT > 0) return;
    this.hp -= n; this.invuln = 0.5; this.hitFlash(0.4);
    try { this.ctx.events?.emit('mount', { entity: this, on: this.ridden, hull: this.hull, maxHull: this.maxHull, kind: 'craft' }); } catch (e) {}
    if (this.hp <= 0) this._explode();
  }
  onHit(hit, ctx = this.ctx) {
    if (!hit || this.downT > 0 || this.invuln > 0) return false;
    const p = ctx.player, from = hit.from?.owner ?? hit.from;
    if (from === p || hit.from?.isPlayer || hit.owner === p) return false; // our own shots / the pilot
    this.damage(Number.isFinite(hit.damage) ? hit.damage : 1);
    this.sfx('clang'); this.fx('debris', null, { count: 4 });
    return true;
  }
  // ridden craft absorb what would hurt the pilot (PlayerController calls this when present; see report)
  onRiderHurt(n = 1) { if (this.invuln > 0) return true; this.damage(n); return true; }
  _explode() {
    const ctx = this.ctx, c = this.pos.clone().setY(this.pos.y + this.rec.height * 0.5);
    try { ctx.particles?.burst('fire', c, { count: 30, speed: 7, size: 1.4 }); ctx.particles?.burst('smoke', c, { count: 14 }); ctx.particles?.burst('debris', c, { count: 12 }); ctx.particles?.burst('ring', c, { size: 4 }); ctx.audio?.play('explode', { pos: this.pos }); ctx.camera?.shake?.(0.7, 450); } catch (e) {}
    const p = ctx.player;
    if (this.ridden && p) {
      try { p.dismount?.(true); } catch (e) {}
      try { const v = new THREE.Vector3(-Math.sin(this.yaw) * 3, 15, -Math.cos(this.yaw) * 3); if (typeof p.launch === 'function') p.launch(v, { lockMs: 300 }); else p.bounce?.(15); } catch (e) {}
      try { ctx.game?.toast?.('Ejected! Your craft returns in 5 s'); } catch (e) {}
    }
    this.object3D.visible = false; this.mountable = false; this.downT = 5; this.setCollidersEnabled(false);
  }
  _respawn() {
    this.pos.copy(this.home); this.yaw = this.homeYaw; this.body.vel.set(0, 0, 0); this.speed = 0; this.pitch = 0; this.bank = 0; this.vy = 0; this.yawRate = 0; this.pitchRate = 0; this.boostLock = false;
    this.hp = this.maxHull; this.fuel = this.maxFuel; this.object3D.visible = true; this.mountable = true; this.setCollidersEnabled(true); this.invuln = 1;
    this.fx('sparkle', this.pos.clone().setY(this.pos.y + 1), { count: 14 }); this.sfx('powerup', { pitch: 1.2 });
  }
  // landing pads call this every substep a craft rests on them
  refuel(dt, pad) {
    const was = this.hp < this.maxHull || this.fuel < this.maxFuel - 1;
    this.fuel = Math.min(this.maxFuel, this.fuel + 60 * dt);
    if (this.hp < this.maxHull) { this._repT = (this._repT || 0) + dt; if (this._repT > 0.5) { this._repT = 0; this.hp = Math.min(this.maxHull, this.hp + 1); this.fx('sparkle', null, { count: 4 }); this.sfx('heal', { volume: 0.4 }); } }
    if (pad) { this.home.copy(pad.pos); this.home.y += 0.3; this.homeYaw = pad.yaw; }
    return was;
  }
  onPlayerContact() {}
}
