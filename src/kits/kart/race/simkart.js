// W3-03 Kart race: SimKart = the race layer's own arcade kart body (kart.md 3.1-3.8), used by AI rivals whenever W3-02's kart
// physics is not available, so every racer has hop / slide drift with 3 mini-turbo tiers, one boost channel, hit reactions,
// coins (+1% top speed each), weight, wall scrape and off-road slowdown. Not an Entity: the owner (rival entity) shares `pos`.
//   new SimKart(owner, ctx, {stats, weight}) ; step(dt, ctl, env) with ctl = {steer -1..1, throttle 0..1, brake 0..1, drift, hop}
//   env = {top (m/s, class and coins applied), track?, offroad (0..1 extra slow), grip (0..1)}; boost(k, t, src); hitReact(kind) -> bool
//   fields: speed, yaw, airborne, driftDir, charge, tier (0..3), boostK, boostT, hitKind, hitT, frozen, spinVis
import * as THREE from 'three';
import { clamp, approach, wrapAngle, damp } from '../../../core/math.js';
import { BOOST, HIT, INVULN_AFTER_HIT } from './data.js';

const GRAV = 34;
export const TIER_CHARGE = [0, 0.9, 2.0, 3.4];
export const TIER_NAMES = ['', 'spark', 'flare', 'blaze'];
export const TIER_COLORS = [0xffffff, 0x4d9dff, 0xff9a2e, 0xb66bff];
const _f = new THREE.Vector3(), _r = new THREE.Vector3(), _p = new THREE.Vector3();

export class SimKart {
  constructor(owner, ctx, o = {}) {
    this.owner = owner; this.ctx = ctx; this.pos = owner.pos;
    this.yaw = owner.yaw || 0; this.speed = 0; this.vy = 0; this.lat = 0; // lateral slide speed
    this.weight = o.weight ?? 5; this.accelTime = o.accelTime ?? 3.2; this.handling = o.handling ?? 5;
    this.body = { pos: this.pos, vel: new THREE.Vector3(), radius: 0.8, height: 1.0, stepHeight: 0.5, grounded: false, owner };
    this.driftDir = 0; this.charge = 0; this.tier = 0; this.hopT = 0; this.airT = 0; this.airborne = false;
    this.boostK = 0; this.boostT = 0; this.kickT = 0; this.hitKind = null; this.hitT = 0; this.hitCap = 1; this.invulnT = 0;
    this.frozen = false; this.spinVis = 0; this.tumble = 0; this.trickQ = false; this.trickT = 0; this.lastGround = new THREE.Vector3().copy(this.pos);
    this.steerVis = 0; this.slipVis = 0; this.wallT = 0;
  }
  get isSim() { return true; }
  boost(k, t, src = '') {
    if (this.hitKind === 'tumble' || this.hitKind === 'launch') return false;
    if (this.hitKind === 'stuck' && src !== 'fizz') return false;
    this.boostK = Math.max(this.boostT > 0 ? this.boostK : 0, k); this.boostT = Math.max(this.boostT, t); this.kickT = 0.15; return true;
  }
  hitReact(kind) {
    const H = HIT[kind]; if (!H) return false;
    if (this.invulnT > 0 && kind !== 'bump' && kind !== 'wobble') return false;
    this.hitKind = kind; this.hitT = H.t; this.hitCap = H.cap; this.speed *= H.speedTo;
    if (kind !== 'wobble' && kind !== 'bump') { this.driftDir = 0; this.charge = 0; this.tier = 0; this.boostT = 0; this.invulnT = H.t + INVULN_AFTER_HIT; }
    if (H.up) { this.vy = H.up; this.airborne = true; }
    if (kind === 'tumble') this.vy = Math.max(this.vy, 5);
    return true;
  }
  respawnAt(pos, yaw) { this.pos.copy(pos); this.yaw = yaw; this.speed = 0; this.vy = 0; this.lat = 0; this.body.vel.set(0, 0, 0); this.driftDir = 0; this.charge = 0; this.hitKind = null; this.hitT = 0; this.invulnT = 1.5; }
  step(dt, ctl, env = {}) {
    const b = this.body, top0 = env.top ?? 20; ctl = ctl || {};
    if (this.frozen) { this.speed = 0; this.lat = 0; b.vel.set(0, Math.min(0, b.vel.y), 0); this._move(dt, env); return; }
    // timers
    if (this.invulnT > 0) this.invulnT -= dt;
    if (this.hitT > 0) { this.hitT -= dt; if (this.hitT <= 0) { this.hitKind = null; this.hitCap = 1; } }
    if (this.boostT > 0) this.boostT -= dt; if (this.kickT > 0) this.kickT -= dt;
    const hitK = this.hitKind; const disabled = hitK === 'spin' || hitK === 'tumble' || hitK === 'launch';
    let steer = clamp(ctl.steer || 0, -1, 1), thr = clamp(ctl.throttle || 0, 0, 1), brk = clamp(ctl.brake || 0, 0, 1);
    if (disabled) { steer = 0; thr = 0; brk = 0; }
    if (hitK === 'wobble') steer = steer * 0.6 + Math.sin(this.ctx.time * 9) * 0.25;
    // top speed: boost, off-road (ignored while boosting), hit cap
    const boosting = this.boostT > 0;
    let top = top0 * (boosting ? 1 + this.boostK : 1);
    if (!boosting && env.offroad) top *= 1 - env.offroad;
    top *= this.hitCap;
    // throttle / brake
    const acc = top0 / this.accelTime;
    if (thr > 0.05) this.speed = approach(this.speed, top * thr, (this.speed > top * thr ? acc * 1.6 : acc * (this.speed < top0 * 0.3 ? 1.5 : 1)) * dt);
    else if (brk > 0.05) this.speed = approach(this.speed, -6, (this.speed > 0 ? 28 : 10) * brk * dt);
    else this.speed = approach(this.speed, 0, 6 * dt);
    if (this.kickT > 0) this.speed = Math.min(top, this.speed + 60 * dt);
    if (this.speed > top + 0.01) this.speed = approach(this.speed, top, 14 * dt);
    // hop / drift (kart.md 3.2)
    const grounded = !this.airborne;
    if (ctl.hop && grounded && this.hopT <= 0 && !disabled) { this.vy = 4.2; this.airborne = true; this.hopT = 0.25; this.trickQ = this.airT === 0 && !!env.lip; }
    if (this.hopT > 0) this.hopT -= dt;
    if (ctl.drift && !disabled && this.speed > 8) {
      if (!this.driftDir && Math.abs(steer) > 0.25 && (grounded || this.hopT > 0)) { this.driftDir = Math.sign(steer); this.charge = 0; this.tier = 0; }
    }
    if (this.driftDir && (!ctl.drift || this.speed < 7 || disabled)) {
      if (!disabled && this.tier > 0) { const B = BOOST[['', 'spark', 'flare', 'blaze'][this.tier]]; this.boost(B.k, B.t * (env.turboMul || 1), 'mt'); this.onMiniTurbo?.(this.tier); }
      this.driftDir = 0; this.charge = 0; this.tier = 0;
    }
    // steering
    const sp = Math.abs(this.speed), spK = clamp(sp / 5, 0, 1), grip = env.grip ?? 1;
    const hand = 1 + (this.handling - 5) * 0.04;
    let yawRate;
    if (this.driftDir) {
      const inward = steer * this.driftDir; // +1 = steering into the drift
      yawRate = this.driftDir * (1.35 + 0.75 * inward) * hand;
      this.charge += (0.5 + 1.0 * Math.max(0, inward)) * (env.chargeMul || 1) * dt;
      const t = this.charge >= TIER_CHARGE[3] ? 3 : this.charge >= TIER_CHARGE[2] ? 2 : this.charge >= TIER_CHARGE[1] ? 1 : 0;
      if (t > this.tier) { this.tier = t; this.onTier?.(t); }
      this.lat = damp(this.lat, -this.driftDir * sp * 0.22, 0.2, dt);
    } else {
      yawRate = steer * (1.9 - 0.6 * clamp(sp / Math.max(1, top0), 0, 1)) * hand * spK * Math.sign(this.speed || 1) * (0.6 + 0.4 * grip);
      this.lat = damp(this.lat, 0, 0.12 / Math.max(0.3, grip), dt);
    }
    if (hitK === 'spin') this.spinVis += dt * 14; else if (hitK === 'tumble' || hitK === 'launch') this.tumble += dt * 9;
    else { this.spinVis = damp(this.spinVis % (Math.PI * 2), 0, 0.08, dt); this.tumble = damp(this.tumble % (Math.PI * 2), 0, 0.08, dt); }
    this.yaw = wrapAngle(this.yaw - yawRate * dt * (grounded ? 1 : 0.55));
    this.steerVis = damp(this.steerVis, steer, 0.08, dt); this.slipVis = damp(this.slipVis, this.driftDir * 0.42, 0.1, dt);
    // velocity
    _f.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); _r.set(-_f.z, 0, _f.x); // _r = driver right; lat > 0 slides right
    b.vel.x = _f.x * this.speed + _r.x * this.lat; b.vel.z = _f.z * this.speed + _r.z * this.lat;
    this.vy -= GRAV * dt * (env.underwater ? 0.45 : 1); b.vel.y = this.vy;
    const wasAir = this.airborne;
    this._move(dt, env);
    if (this.airborne) this.airT += dt; else this.airT = 0;
    if (wasAir && !this.airborne) { this.onLand?.(); if (this.trickT > 0) { this.trickT = 0; this.boost(BOOST.trick.k, BOOST.trick.t, 'trick'); } }
    if (this.trickQ && this.airborne && this.airT > 0.35) { this.trickQ = false; this.trickT = 0.6; this.onTrick?.(); }
    if (this.trickT > 0) this.trickT -= dt;
    // walls: glancing scrape or head-on stop
    if (b.wallNormal && (b.wallNormal.x || b.wallNormal.z) && sp > 3) {
      const dot = _f.x * b.wallNormal.x + _f.z * b.wallNormal.z;
      if (dot < -0.77 && this.wallT <= 0) { this.speed *= 0.15; this.wallT = 0.3; this.driftDir = 0; this.charge = 0; this.tier = 0; this.onWall?.(true); }
      else { this.speed *= Math.pow(0.85, dt * 6); this.yaw = wrapAngle(this.yaw + Math.sign(_r.x * b.wallNormal.x + _r.z * b.wallNormal.z) * dt * 0.8); if (this.wallT <= 0) this.onWall?.(false); this.wallT = 0.15; if (this.driftDir && dot < -0.3) { this.driftDir = 0; this.charge = 0; this.tier = 0; } }
    }
    if (this.wallT > 0) this.wallT -= dt;
  }
  _move(dt, env) {
    const b = this.body, w = this.ctx.world;
    if (w?.moveBody) { try { w.moveBody(b, dt); } catch (e) { b.pos.addScaledVector(b.vel, dt); } } else b.pos.addScaledVector(b.vel, dt);
    let ground = !!b.grounded;
    // road without colliders (or loose samples): ride the track surface when over the road
    const T = env.track;
    if (!ground && T && env.proj) {
      const pr = env.proj, hw = T.halfWidth(pr.s) + 1.2;
      if (Math.abs(pr.u) < hw) { T.world(pr.s, pr.u, _p); if (this.pos.y <= _p.y + 0.05 && this.pos.y > _p.y - 2.5) { this.pos.y = _p.y; ground = true; } }
    }
    if (ground) { if (this.vy < 0) this.vy = 0; b.vel.y = 0; this.lastGround.copy(this.pos); }
    this.airborne = !ground;
  }
}
