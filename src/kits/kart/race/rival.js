// W3-03 Kart race: the AI rival entity (part kart_rival). Its brain is race/ai.js (driven by the race service through the kart
// handle: handle.setAI(ctl) -> this.ctl); its body is a SimKart (race/simkart.js) unless W3-02's kart physics offers one
// (physics.createBody(owner, ctx, opts) with the same step/boost/hitReact surface), so rivals drive the player's physics when it exists.
// Visuals: wheel spin + steer, drift slip angle and tier-coloured sparks, boost flames, landing squash, and the four hits (drive/hits.js).
import * as THREE from 'three';
import { Entity } from '../../../play/Entity.js';
import { clamp, damp } from '../../../core/math.js';
import { HitLook } from '../drive/hits.js';
import { SimKart, TIER_COLORS } from './simkart.js';

const _v = new THREE.Vector3();
const _q = new THREE.Quaternion(), _qe = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), UPV = new THREE.Vector3(0, 1, 0);
const burst = (ctx, k, p, o) => { try { ctx?.particles?.burst?.(k, p, o || {}); } catch (e) {} };
const sfx = (ctx, n, o) => { try { ctx?.audio?.play?.(n, o || {}); } catch (e) {} };

export class RivalKart extends Entity {
  constructor(part, ctx) {
    super(part, ctx);
    this.alwaysActive = true; this.noSlow = true; this.isRival = true; this.isKartRacer = true; this.pausable = false;
    const phys = ctx.kits?.kart?.physics; let body = null;
    try { body = phys?.createBody?.(this, ctx, { ai: true, weight: +part.props?.weight || 5 }) || null; } catch (e) { body = null; }
    this.sim = body && typeof body.step === 'function' ? body : new SimKart(this, ctx, { weight: +part.props?.weight || 5 });
    if (!this.sim.isSim) Object.defineProperty(this.sim, 'isSim', { value: true });
    this.sim.yaw = this.yaw; this.ctl = { steer: 0, throttle: 0, brake: 0, drift: false, hop: false };
    this.refs = this.object3D.userData?.refs || {}; this.topNow = 20; this.t = 0; this.sparkT = 0; this.engineT = Math.random();
    const s = this.sim; this.hurt = new HitLook(); s.onHurt = (kind, secs) => this.hurt.start(kind, secs, s.lat);
    s.onTier = (t) => { burst(ctx, 'sparkle', this.pos.clone().setY(this.pos.y + 0.2), { count: 6, color: TIER_COLORS[t] }); };
    s.onMiniTurbo = (t) => { burst(ctx, 'fire', this._behind(1.3), { count: 6 + t * 3 }); };
    s.onLand = () => { this.squash = 0.18; };
    s.onWall = (hard) => { burst(ctx, 'star', this.pos.clone().setY(this.pos.y + 0.6), { count: hard ? 5 : 1 }); };
    s.onTrick = () => { this.trickSpin = 1; };
    this.race = ctx.kits?.kart?.race || null; this.race?.addRival(this);
  }
  _behind(d) { return _v.set(this.pos.x - Math.sin(this.sim.yaw) * d, this.pos.y + 0.35, this.pos.z - Math.cos(this.sim.yaw) * d).clone(); }
  update(dt, ctx) {
    this.t += dt; const R = this.race, s = this.sim;
    const rec = R?.racers.find((r) => r.ent === this) || null;
    const env = this._env || (this._env = { top: 20, track: null, proj: null, offroad: 0, grip: 1, chargeMul: 1 });
    env.top = this.topNow || R?.baseTop || 20; env.track = R?.track || null; env.proj = rec && R?.track ? { s: rec.s, u: rec.u } : null;
    const T = R?.track;
    env.offroad = rec && T && rec.s != null && Math.abs(rec.u) > T.halfWidth(rec.s) + 0.5 && !(rec.fx.star > 0) ? 0.3 : 0;
    env.grip = rec?.iceT > 0 ? 0.35 : 1; env.chargeMul = rec?.iceT > 0 ? 1.5 : 1;
    const racing = R && R.ctrl && (R.state === 'racing' || R.state === 'done');
    s.step(dt, racing ? this.ctl : { steer: 0, throttle: 0, brake: 1 }, env);
    this.yaw = s.yaw;
    if (!Number.isFinite(this.pos.x + this.pos.y + this.pos.z)) { this.pos.set(0, 5, 0); }
    if (rec) rec.hitKindNow = s.hitKind;
    this.setPose(this.pos, this.yaw);
    this._visuals(dt, ctx, rec);
  }
  _visuals(dt, ctx, rec) {
    const s = this.sim, r = this.refs; const sp = s.speed;
    for (const w of r.wheels || []) w.rotation.x += (sp / 0.3) * dt;
    for (const f of r.fronts || []) f.rotation.y = -s.steerVis * 0.45;
    if (r.drum) r.drum.rotation.x += (sp / 0.42) * dt;
    const vis = r.vis; if (vis) {
      this.squash = Math.max(0, (this.squash || 0) - dt);
      const sq = this.squash > 0 ? 1 - Math.sin((this.squash / 0.18) * Math.PI) * 0.18 : 1;
      vis.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
      let ry = -s.slipVis, rx = 0, rz = s.driftDir * 0.08;
      if (this.trickSpin > 0) { this.trickSpin = Math.max(0, this.trickSpin - dt * 2.2); rz += (1 - this.trickSpin) * Math.PI * 2 * (this.trickSpin > 0 ? 1 : 0); }
      if (r.bike) rz = -s.steerVis * 0.35 * clamp(sp / 12, 0, 1);
      // W3-02 bodies carry their full orientation (sim.quat: loops, walls, mag rails): apply it relative to the World's yaw
      if (s.quat?.isQuaternion) { _q.setFromAxisAngle(UPV, this.yaw).invert().multiply(s.quat); _qe.setFromEuler(_e.set(rx, ry, rz, 'YXZ')); vis.quaternion.copy(_q).multiply(_qe); }
      else vis.rotation.set(rx, ry, rz);
      this.hopY = s.hopT > 0 ? Math.sin((s.hopT / 0.25) * Math.PI) * 0.15 : damp(this.hopY || 0, 0, 0.05, dt); vis.position.set(0, this.hopY, 0);
      if (s.mode === 'crane') this.hurt.stop(); const beat = this.hurt.update(dt); this.hurt.wear(vis);
      if (beat) burst(ctx, beat === 'land' ? 'poof' : 'star', this.pos.clone().setY(this.pos.y + 0.3), { count: beat === 'land' ? 10 : 5 });
    }
    // drift sparks by tier, boost flame, dust and exhaust
    this.sparkT -= dt;
    if (this.sparkT <= 0) {
      this.sparkT = 0.05;
      if (s.driftDir && s.tier > 0) { const c = TIER_COLORS[s.tier]; for (const sx of [-0.75, 0.75]) burst(ctx, 'sparkle', _v.set(this.pos.x + Math.cos(s.yaw) * sx - Math.sin(s.yaw) * 0.8, this.pos.y + 0.1, this.pos.z - Math.sin(s.yaw) * sx - Math.cos(s.yaw) * 0.8).clone(), { count: 1, color: c, speed: 2 }); }
      if (s.boostT > 0) burst(ctx, 'fire', this._behind(1.25), { count: 2, size: 0.8 });
      else if (sp > 4 && Math.random() < 0.3) burst(ctx, 'smoke', this._behind(1.2), { count: 1, size: 0.3, speed: 0.6 });
      if (!s.airborne && sp > 13 && rec && rec.u != null && this.race?.track && Math.abs(rec.u) > this.race.track.halfWidth(rec.s)) burst(ctx, 'dust', this._behind(0.9), { count: 1 });
    }
    // engine hum near the player
    this.engineT -= dt; const P = ctx.player;
    if (this.engineT <= 0 && P?.pos && P.pos.distanceToSquared(this.pos) < 400) { this.engineT = 0.45; sfx(ctx, 'engine', { pos: this.pos, pitch: 0.7 + Math.abs(sp) / 30, volume: 0.15 }); }
  }
  onHit(hit, ctx) {
    // weapons / stomps / shells from the platformer side spin the kart out
    const rec = this.race?.racers.find((r) => r.ent === this);
    const kind = hit?.kind === 'explosion' ? 'tumble' : 'spin';
    if (rec) this.race.hitRacer(rec, kind, null, { item: hit?.kind || 'hit' }); else this.sim.hitReact(kind);
    return true;
  }
  dispose() { this.race?.removeRival(this); }
}
