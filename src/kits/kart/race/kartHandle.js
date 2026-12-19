// W3-03 Kart race: one adapter over every kind of kart a racer can sit in, so items, start boosts, hits, freezes, tows and
// respawns work the same everywhere (kart.md: "items usable on any kart in any level").
//   kinds: 'kit' (W3-02 kart entity: isKart + boost()/hitReact()), 'sim' (race/simkart.js, AI rivals), 'classic' (the old
//   'kart' vehicle and other Vehicle rides with spd/max), 'mount' (defineMount creatures), 'foot' (no ride).
// handleFor(ent) caches one handle per entity. Handle: pos, yaw, speed, top, boost(k, t, src), hit(kind) -> bool, freeze(on),
//   respawn(pos, yaw), place(pos, yaw) (kinematic: tows / autopilot), setAI(ctl), post(dt) (call once per substep AFTER entities:
//   applies boost / hit caps, spin visuals and freezes to rides that do not support them natively), scaleVis(k) (Jumbo Juice).
import * as THREE from 'three';
import { HIT, INVULN_AFTER_HIT } from './data.js';
import { clamp, damp } from '../../../core/math.js';

const cache = new WeakMap();
// heading for SimKart (yaw) and W3-02 KartBody (yaw + camYaw + fwd vector)
function setBodyYaw(b, yaw) { b.yaw = yaw; if ('camYaw' in b) b.camYaw = yaw; if (b.fwd?.set) { b.fwd.set(Math.sin(yaw), 0, Math.cos(yaw)); if (b.up?.isVector3 && b.up.y > 0.9) b.up.set(0, 1, 0); } }
export function kindOf(ent) {
  if (!ent) return 'foot';
  if (ent.sim && ent.sim.isSim) return 'sim';
  if (ent.isKart && typeof ent.boost === 'function') return 'kit';
  if (ent.isMount) return 'mount';
  if (ent.isVehicle || Number.isFinite(ent.spd)) return 'classic';
  return 'foot';
}
export function handleFor(ent) {
  if (!ent) return null;
  let h = cache.get(ent); if (h && h.kind === kindOf(ent)) return h;
  h = new KartHandle(ent); cache.set(ent, h); return h;
}

export class KartHandle {
  constructor(ent) {
    this.ent = ent; this.kind = kindOf(ent);
    this.boostK = 0; this.boostT = 0; this.hitKind = null; this.hitT = 0; this.invulnT = 0; this.frozen = false; this.hold = null;
    this.spin = 0; this.visK = 1; this.baseMax = null; this.topMul = 1;
  }
  get pos() { return this.ent.pos; }
  get yaw() { const e = this.ent; return this.kind === 'sim' ? e.sim.yaw : e.yaw; }
  get speed() {
    const e = this.ent;
    switch (this.kind) {
      case 'sim': return e.sim.speed;
      case 'kit': return +(e.speed ?? e.spd ?? 0) || 0;
      case 'classic': return +(e.spd ?? 0) || 0;
      case 'mount': return +(e.speed ?? 0) || 0;
      default: { const v = e.vel || e.body?.vel; return v ? Math.hypot(v.x, v.z) : 0; }
    }
  }
  get top() {
    const e = this.ent;
    switch (this.kind) {
      case 'sim': return e.topNow || 20;
      case 'kit': return +(e.topSpeed ?? e.maxSpeed ?? 20) || 20;
      case 'classic': return +(e.max ?? 16) || 16;
      case 'mount': return +(e.rec?.gait?.run ?? 14) || 14;
      default: return 8;
    }
  }
  get airborne() { const e = this.ent; if (this.kind === 'sim') return e.sim.airborne; if (e.airborne != null) return !!e.airborne; const b = e.body; return b ? !b.grounded : false; }
  get invulnerable() { const e = this.ent; if (this.kind === 'sim') return e.sim.invulnT > 0; if (this.kind === 'kit' && e.invulnT != null) return e.invulnT > 0; return this.invulnT > 0; }
  get hitting() { const e = this.ent; if (this.kind === 'sim') return e.sim.hitKind; if (this.kind === 'kit') return e.hitKind ?? this.hitKind; return this.hitKind; }
  get driftTier() { const e = this.ent; if (this.kind === 'sim') return e.sim.tier; return +(e.driftTier ?? (e.drift ? (e.charge > 1.6 ? 2 : e.charge > 0.7 ? 1 : 0) : 0)) || 0; }
  // the multiplier the race applies to the top speed (class, coins, Starburst / Jumbo): sim + classic honour it here
  setTopMul(m) {
    this.topMul = m; const e = this.ent;
    if (this.kind === 'classic') { if (this.baseMax == null) this.baseMax = +(e.max ?? 16) || 16; e.max = this.baseMax * m; }
    else if (this.kind === 'kit' && typeof e.setTopMul === 'function') e.setTopMul(m);
  }
  boost(k, t, src = '') {
    const e = this.ent;
    if (this.kind === 'sim') return e.sim.boost(k, t, src);
    if (this.kind === 'kit') { try { return e.boost(k, t, src) !== false; } catch (err) { return false; } }
    if (this.hitKind === 'tumble' || this.hitKind === 'spin') return false;
    this.boostK = Math.max(this.boostT > 0 ? this.boostK : 0, k); this.boostT = Math.max(this.boostT, t);
    if (this.kind === 'classic' && 'boost' in e) e.boost = Math.max(+e.boost || 0, Math.min(t, 0.4));
    if (this.kind === 'mount') { e._raceBoostT = Math.max(e._raceBoostT || 0, t); e._raceBoostMul = 1 + k * 1.6; }
    if (this.kind === 'foot') { const p = e; const f = new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw)); p.vel?.addScaledVector?.(f, 10 * k + 3); }
    return true;
  }
  hit(kind) {
    const H = HIT[kind]; if (!H) return false; const e = this.ent;
    if (this.kind === 'sim') return e.sim.hitReact(kind);
    if (this.kind === 'kit') { try { const r = e.hitReact?.(kind); return r !== false; } catch (err) { return false; } }
    if (this.invulnT > 0 && kind !== 'bump' && kind !== 'wobble') return false;
    this.hitKind = kind; this.hitT = H.t; if (kind !== 'wobble' && kind !== 'bump') this.invulnT = H.t + INVULN_AFTER_HIT; this.boostT = 0;
    if (this.kind === 'classic') { e.spd = (e.spd || 0) * H.speedTo; e.drift = 0; e.charge = 0; if (H.up && e.body) e.body.vel.y = H.up; }
    else if (this.kind === 'mount') { e.speed = (e.speed || 0) * H.speedTo; if (H.up && e.body) e.body.vel.y = H.up; }
    else if (this.kind === 'foot') { try { e.stun?.(Math.min(1, H.t * 0.5)); } catch (err) {} }
    return true;
  }
  freeze(on) {
    const e = this.ent; on = !!on; if (this.frozen === on) return; this.frozen = on;
    if (this.kind === 'sim') { e.sim.frozen = on; return; }
    if (this.kind === 'kit' && typeof e.freeze === 'function') { try { e.freeze(on); } catch (err) {} return; }
    this.hold = on ? e.pos.clone() : null;
  }
  respawn(pos, yaw) {
    const e = this.ent;
    if (this.kind === 'sim') { e.sim.respawnAt(pos, yaw); e.yaw = yaw; return; }
    if (this.kind === 'kit' && typeof e.respawnAt === 'function') { try { e.respawnAt(pos, yaw); return; } catch (err) {} }
    this.place(pos, yaw);
    if (this.kind === 'classic') { e.spd = 0; e.drift = 0; e.charge = 0; }
    if (this.kind === 'mount') e.speed = 0;
    const v = e.body?.vel || e.vel; v?.set?.(0, 0, 0);
    this.invulnT = 1.5; this.hitKind = null; this.hitT = 0;
  }
  place(pos, yaw) {
    const e = this.ent;
    if (this.kind === 'sim') { e.sim.pos.copy(pos); if (Number.isFinite(yaw)) { setBodyYaw(e.sim, yaw); e.yaw = yaw; } return; }
    // W3-02 kart: move its body (heading included) without a respawn's side effects (speed, invulnerability)
    if (this.kind === 'kit' && e.kb) { const b = e.kb; b.pos.copy(pos); if (Number.isFinite(yaw)) { setBodyYaw(b, yaw); e.yaw = yaw; } try { b._snapTrack?.(1.5, -1.5); } catch (err) {} e.setPose?.(e.pos, e.yaw); try { e.seatRider?.(); } catch (err) {} return; }
    if (typeof e.setPose === 'function') e.setPose(pos, Number.isFinite(yaw) ? yaw : e.yaw); else { e.pos.copy(pos); if (Number.isFinite(yaw)) e.yaw = yaw; }
    if (this.hold) this.hold.copy(pos);
    try { e.seatRider?.(); } catch (err) {}
  }
  setSpeed(v) { const e = this.ent; if (this.kind === 'sim') e.sim.speed = v; else if (this.kind === 'classic') e.spd = v; else if (this.kind === 'mount') e.speed = v; else if (this.kind === 'kit' && 'speed' in e) e.speed = v; }
  // vertical kick (Pogo Spring, Jack-in-the-Box): every kind of ride
  jump(v) {
    const e = this.ent;
    if (this.kind === 'sim') { e.sim.vy = Math.max(e.sim.vy, v); e.sim.airborne = true; e.sim.trickQ = true; return; }
    if (this.kind === 'kit' && typeof e.jump === 'function') { try { e.jump(v); return; } catch (err) {} }
    const b = e.body || e; if (b.vel) b.vel.y = Math.max(b.vel.y || 0, v); if (b.grounded != null) b.grounded = false;
  }
  setAI(ctl) { const e = this.ent; if (this.kind === 'kit') e.aiControl = ctl; else if (this.kind === 'sim') e.ctl = ctl; }
  scaleVis(k) {
    if (Math.abs(k - this.visK) < 1e-3) return; this.visK = k; const o = this.ent.object3D; if (!o) return;
    if (this.ent.visScale) this.ent.visScale.setScalar(k); else o.scale.setScalar(k);
  }
  // per substep after entities: emulate boosts / hits / freezes on rides without native support
  post(dt) {
    const e = this.ent; if (this.invulnT > 0) this.invulnT -= dt;
    if (this.kind === 'sim' || this.kind === 'kit') return;
    if (this.boostT > 0) {
      this.boostT -= dt;
      if (this.kind === 'classic' && this.hitKind == null) { const m = +(e.max ?? 16); e.spd = Math.max(e.spd || 0, m * (1 + this.boostK)); }
      if (this.kind === 'mount' && this.hitKind == null && e.rec?.gait) { e.speed = Math.max(e.speed || 0, e.rec.gait.run * (1 + this.boostK * 1.6)); e._momT = Math.max(e._momT || 0, 0.12); }
    }
    if (this.hitT > 0) {
      this.hitT -= dt; const H = HIT[this.hitKind];
      const cap = H ? H.cap : 1;
      if (this.kind === 'classic') { const m = +(e.max ?? 16); e.spd = clamp(e.spd || 0, -6, m * cap); }
      if (this.kind === 'mount' && e.rec?.gait) e.speed = Math.min(e.speed || 0, e.rec.gait.run * cap);
      if (this.hitKind === 'spin' || this.hitKind === 'tumble' || this.hitKind === 'launch') this.spin += dt * (this.hitKind === 'spin' ? 14 : 10);
      if (this.hitT <= 0) this.hitKind = null;
    } else this.spin = damp(this.spin % (Math.PI * 2), 0, 0.08, dt);
    const vis = e.vis || e.refs?.vis;
    if (vis && (this.hitT > 0 || Math.abs(this.spin) > 1e-3)) { if (this.hitKind === 'tumble' || this.hitKind === 'launch') vis.rotation.x = this.spin; else vis.rotation.y = this.spin; }
    if (this.frozen && this.hold) {
      e.pos.x = this.hold.x; e.pos.z = this.hold.z; if (e.pos.y > this.hold.y + 0.5) e.pos.y = this.hold.y;
      if (this.kind === 'classic') e.spd = 0; if (this.kind === 'mount') e.speed = 0;
      const v = e.body?.vel || e.vel; if (v) { v.x = 0; v.z = 0; }
      try { e.seatRider?.(); } catch (err) {}
    }
  }
}
