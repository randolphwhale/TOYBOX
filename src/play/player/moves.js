// V1-03 Feel stream owns. Spin (ground / air), twirl jump, roll + roll jump, dive / pound-cancel dive and ring / contact hits.
// Installed on PlayerController.prototype (methods use `this` = the controller). Numbers live in ./tuning.js (feel.md 5.3-5.5).
// Hit kinds sent to entity.onHit: 'spin' (ring r 1.3, band 0.2-1.4 m), 'roll' and 'dive' (contact in front), damage 1.
// Every hit freezes the hero alone for 3 f (loadout.hitstopT) and confirms with a star burst.
import * as THREE from 'three';
import { angleApproach } from '../../core/math.js';
import { AIRSPIN_FROM } from './states.js';

const _c = new THREE.Vector3(), _d = new THREE.Vector3();

export const MovesMixin = {
  _unarmed() {
    try { return !this.loadout?.wantsAttack?.() && !this.mounted?.usesAttack && !this.loadout?.carry?.item && !this.loadout?.aiming; } catch (e) { return true; }
  },
  // unarmed attack press: powerup "use" (blaster) first, then spin / air spin / swim dash
  _tryAttack(input, t) {
    if (this.controlLock > 0 || this.held) return false;
    const st = this.state;
    if (st === 'swim') return this._swimDash?.(t) || false;
    if (st !== 'pound' && st !== 'hurt') {
      const sorted = [...this.powerups].sort((a, b) => b.order - a.order);
      for (const p of sorted) { const d = this._POWERUPS?.[p.id]; if (d?.onAction) { try { if (d.onAction(this, this.ctx)) return true; } catch (e) { console.error(e); } } }
    }
    if (!this.moveEnabled('spin')) return false;
    if (this.grounded && !this._isAir(st)) {
      if (st === 'slide' || st === 'getup' || st === 'roll' || st === 'poundLand' || st === 'slopeslide' || st === 'crouchslide') return false;
      if (st === 'spin' || this._spinCd > 0) { if (st === 'spin' && this.stateTime > t.spinTime * 0.7) this._spinQueued = true; return false; }
      this._startSpin(t); return true;
    }
    if (!this.grounded && this.moveEnabled('airSpin') && !this._launchFlight && !(st === 'pound' && this.poundPhase !== 0) && this.canFollow('airSpin', AIRSPIN_FROM.has(st) && !this.airSpinUsed)) { this._startAirSpin(t, this._wish(input)); return true; }
    return false;
  },
  _startSpin(t) {
    this.setState('spin'); this._spinHits.clear(); this._spinQueued = false;
    this._audio('whoosh', { pitch: 1.55, volume: 0.6 });
    this._burst('sparkle', _c.copy(this.pos).setY(this.pos.y + 0.7 * this.scale), { count: 8, speed: 3, size: 0.3, color: 0xfff3a0 });
    this.model?.squash?.(0.92);
    this._move_('spin');
  },
  _startAirSpin(t, w) {
    this.setState('airspin'); this._spinHits.clear();
    this.airSpinUsed = true; this._airSpun = true; this.diveUsed = true; this.jumpCutDone = true; this.poundPhase = 0; // _airSpun: cleared only by ground / bounce / launch / climb / water
    this.vel.y = Math.max(this.vel.y, t.airSpinVy);
    if (w.mag > 0.3) { // heading snaps to the held direction, speed kept (gap correction)
      const sp = Math.hypot(this.vel.x - this.airBase.x, this.vel.z - this.airBase.z);
      this.vel.x = this.airBase.x + w.x * sp; this.vel.z = this.airBase.z + w.z * sp; this.yaw = Math.atan2(w.x, w.z);
    }
    this._audio('whoosh', { pitch: 1.8, volume: 0.55 });
    this._burst('sparkle', _c.copy(this.pos).setY(this.pos.y + 0.7 * this.scale), { count: 6, speed: 2.5, size: 0.25, color: 0xfff3a0 });
    this._move_('spin', 'airSpin');
  },
  // ground spin substep (called from _groundStep while state === 'spin'); returns true when it handled the step
  _spinGroundStep(dt, input, w, t) {
    const s = this.stateTime;
    if (this.bufferT > 0 && s >= t.spinActive0 && s <= t.spinActive1 && this.moveEnabled('twirl')) { this._startTwirl(t); return true; }
    if (this.bufferT > 0) return false; // recovery: a normal jump
    this._accelH(dt, w, t.runSpeed * t.spinRunMul, t.groundAccel, t.groundDecel, t.groundGrip, t.skidAccel);
    if (w.mag > 0) this._faceToward(w.x, w.z, t.turnRate * dt);
    if (s >= t.spinActive0 && s <= t.spinActive1) this._spinRing(t);
    if (s >= t.spinTime) { this._spinCd = t.spinCooldown; this.setState(this.hSpeed > 0.3 || w.mag > 0 ? 'run' : 'idle'); if (this._spinQueued) { this._spinCd = 0; this._startSpin(t); } }
    return true;
  },
  _startTwirl(t) {
    this.bufferT = 0; this.coyoteT = 1; this.grounded = false; this.jumpCutDone = true; this.chain = 0;
    this.airJumpsLeft = t.airJumps; this.diveUsed = true; this.airSpinUsed = true;
    this.vel.y = t.twirlVy;
    const gv = this._groundVel();
    this.airBase.set(0, 0, 0); if (gv) { this.vel.x += gv.x || 0; this.vel.z += gv.z || 0; this.airBase.set(gv.x || 0, 0, gv.z || 0); }
    this.setState('twirl');
    this._audio('jump2', { pitch: 1.3 }); this._audio('whoosh', { pitch: 1.2, volume: 0.4 });
    this._dust(5, 1.8); this._burst('sparkle', this.pos, { count: 10, speed: 2, color: 0xfff3a0 });
    this.model?.squash?.(1.2);
    this._move_('twirl');
  },
  // ring hitbox: radius spinRadius, height band 0.2-1.4 m (x scale); each target once per spin
  _spinRing(t) {
    const s = this.scale, R = t.spinRadius * s;
    let list = [];
    try { list = this.ctx.world?.entitiesInRadius?.(_c.copy(this.pos).setY(this.pos.y + 0.8 * s), R + 1, (e) => e && e !== this && e.alive !== false && !e.dead) || []; } catch (e) { list = []; }
    for (const e of list) {
      if (this._spinHits.has(e) || !e.pos) continue;
      const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d > R + (e.spinContactRadius || 0)) continue;
      const eh = e.height ?? e.body?.height ?? 1;
      if (e.pos.y > this.pos.y + 1.4 * s || e.pos.y + eh < this.pos.y + 0.2 * s) continue;
      if (typeof e.collect === 'function' && e.collected === false) { this._spinHits.add(e); try { e.collect(this.ctx); } catch (err) { console.error(err); } continue; }
      if (typeof e.onHit !== 'function' || !(e.isActor || e.breakable || e.poundable || e.spinnable)) continue;
      this._spinHits.add(e);
      _d.set(d > 1e-3 ? dx / d : Math.sin(this.yaw), 0.3, d > 1e-3 ? dz / d : Math.cos(this.yaw));
      this._hitConfirm(e, { kind: 'spin', damage: 1, from: this, dir: _d.clone(), pos: this.pos.clone(), big: this.scale > 1.2 }, t);
    }
  },
  _hitConfirm(e, hit, t) {
    try { e.onHit(hit, this.ctx); } catch (err) { console.error(err); }
    if (this.loadout) this.loadout.hitstopT = Math.max(this.loadout.hitstopT || 0, t.hitstop); else this._stopT = t.hitstop;
    this._burst('star', _c.copy(e.pos).setY(e.pos.y + 0.6), { count: 5 });
    this._audio('stomp', { pitch: 1.3 + 0.08 * Math.min(6, this._hitCombo = (this._hitCombo || 0) + 1), volume: 0.6 });
    this._shake(0.1, 80);
  },

  // ---------- roll ----------
  _startRoll(t, boost = false) {
    const w = this._w;
    let dx, dz;
    if (w.mag > 0.3) { dx = w.x; dz = w.z; } else { dx = Math.sin(this.yaw); dz = Math.cos(this.yaw); }
    const cur = this.hSpeed;
    let sp = boost ? Math.min(Math.max(cur, t.rollFloor) + t.rollBoost, Math.max(t.rollCap, Math.min(cur, t.rollSlopeCap))) : Math.max(cur, t.rollSpeed);
    const perfect = boost && this.stateTime >= t.rollPerfect0;
    this.yaw = Math.atan2(dx, dz);
    this.vel.x = dx * sp; this.vel.z = dz * sp;
    this._rollN = boost ? (this._rollN || 0) + 1 : 0;
    this.setState('roll'); this._diveHits.clear();
    this._audio('whoosh', { pitch: 0.8 + Math.min(0.5, this._rollN * 0.08), volume: 0.55 });
    if (perfect) { this._burst('sparkle', _c.copy(this.pos).setY(this.pos.y + 0.4), { count: 10, speed: 3, color: 0xffe066 }); this._audio('coin', { pitch: 1 + Math.min(0.6, this._rollN * 0.1), volume: 0.35 }); }
    this._dust(boost ? 6 : 4, 2);
    this.model?.squash?.(0.85);
    this._move_('roll');
  },
  _rollStep(dt, input, w, t, n, ice) {
    let sp = this.hSpeed;
    let a = sp > 1e-3 ? Math.atan2(this.vel.x, this.vel.z) : this.yaw;
    if (w.mag > 0.2) a = angleApproach(a, Math.atan2(w.x, w.z), t.rollTurn * dt * w.mag);
    const dx = Math.sin(a), dz = Math.cos(a);
    // slopes: downhill adds 0.6 g sin(slope) along the roll, uphill takes it away
    const hn = Math.hypot(n.x, n.z);
    if (hn > 0.02) { const along = (n.x * dx + n.z * dz) / hn, sin = Math.sqrt(Math.max(0, 1 - n.y * n.y)); sp += 0.6 * t.gravityDown * sin * along * dt; }
    else if (sp > t.rollFloor) sp = Math.max(t.rollFloor, sp - (ice ? 0.5 : t.rollDecay) * dt);
    sp = Math.min(Math.max(sp, 0), t.rollSlopeCap);
    this.vel.x = dx * sp; this.vel.z = dz * sp; this.yaw = a;
    this._diveHitCheck('roll');
    this._dustTick(dt, 0.07, 1);
    if ((this._rollSndT = (this._rollSndT || 0) - dt) <= 0) { this._rollSndT = 0.16; this._audio('land', { pitch: 1.2 + sp * 0.04, volume: 0.06 }); }
    if (this.bufferT > 0) { if(this.moveEnabled('rollJump')){this._rollJump(t);return} this.bufferT=0; }
    const s = this.stateTime;
    if ((!input.crouch?.held && s > t.rollRelease) || s >= t.rollTime || sp < 2) {
      if (this._forcedLow || input.crouch?.held) this.setState(sp > 3 ? 'crouchslide' : 'crouch');
      else this.setState(sp > 0.3 ? 'run' : 'idle');
    }
  },
  _rollJump(t) {
    const sp = Math.min(t.rollJumpMax, Math.max(t.rollJumpMin, this.hSpeed));
    this._ljKind = 'roll';
    return this._doLongJump(t, sp, true);
  },
  _doLongJump(t, fwd, fromRoll = false) {
    if (this.sinceLand < t.chainWindow && (this._lastLandKind === 'longjump')) fwd = Math.min(fwd, t.longJumpChainCap);
    this.bufferT = 0; this.coyoteT = 1; this.grounded = false; this._armCut(); this.jumpCutDone = true;
    this.airJumpsLeft = t.airJumps; this.diveUsed = false; this.airSpinUsed = false; this.chain = 0;
    const w = this._w;
    if (w.mag > 0.3 && !fromRoll) this.yaw = angleApproach(this.yaw, Math.atan2(w.x, w.z), 0.6);
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    this.vel.set(fx * fwd, t.longJumpVy, fz * fwd);
    const gv = this._groundVel(); this.airBase.set(0, 0, 0);
    if (gv && fromRoll) { this.vel.x += gv.x || 0; this.vel.z += gv.z || 0; this.airBase.set(gv.x || 0, 0, gv.z || 0); }
    this.setState('longjump');
    this._audio('whoosh'); this._audio('jump', { pitch: 0.85 });
    this._dust(6, 1.5); this.model?.squash?.(1.15);
    this._move_(fromRoll ? 'rollJump' : 'longJump');
    return true;
  },

  // ---------- dive ----------
  _startDive(t, fromPound = false) {
    const w = this._wish(this._lastInput || {});
    if (w.mag > 0.3) this.yaw = Math.atan2(w.x, w.z);
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const sp = fromPound ? t.poundDiveFwd : Math.max(t.diveFwd, Math.min(this.hSpeed + 2, t.diveMaxFwd));
    this.vel.x = fx * sp; this.vel.z = fz * sp;
    this.vel.y = fromPound ? t.poundDiveVy : this.grounded ? t.diveVy : Math.max(this.vel.y * 0.3, 0) + t.diveVy * 0.85;
    this.grounded = false; this.diveUsed = this._dove = true; this.airSpinUsed = true; this.coyoteT = 1; this.poundPhase = 0;
    this._diveHits.clear();
    this.setState('dive');
    this._audio('whoosh', { pitch: fromPound ? 0.9 : 1 });
    this.model?.squash?.(1.15);
    this._move_(fromPound ? 'poundDive' : 'dive', 'dive');
  },
  _diveHitCheck(kind = 'dive') {
    let list = [];
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), s = this.scale;
    const c = _c.set(this.pos.x + fx * 0.55 * s, this.pos.y + 0.4 * s, this.pos.z + fz * 0.55 * s);
    try { list = this.ctx.world?.entitiesInRadius?.(c, 0.95 * s, (e) => e && ((e.isActor && e.alive !== false && !e.dead) || (kind === 'roll' && (e.breakable || e.spinnable) && typeof e.onHit === 'function'))) || []; } catch (e) { list = []; }
    for (const e of list) {
      if (this._diveHits.has(e)) continue; this._diveHits.add(e);
      this._hitConfirm(e, { kind, damage: 1, from: this, dir: new THREE.Vector3(fx, 0, fz), pos: this.pos.clone() }, this._t);
    }
  },
  _groundVel() {
    const pv = this.body.platformVel;
    return pv && pv.lengthSq?.() > 0 ? pv : this.groundCollider?.vel || null;
  },
};
