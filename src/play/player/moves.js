// V1-03 Feel stream owns. Run, punches, spin (ground / air), twirl jump, roll + roll jump, dive / pound-cancel dive and ring / contact hits.
// Installed on PlayerController.prototype (methods use `this` = the controller). Numbers live in ./tuning.js (feel.md 5.3-5.5).
// Hit kinds sent to entity.onHit: 'spin' (ring r 1.3, band 0.2-1.4 m), 'roll' and 'dive' (contact in front), damage 1.
// Every hit freezes the hero alone for 3 f (loadout.hitstopT) and confirms with a star burst.
import * as THREE from 'three';
import { angleApproach } from '../../core/math.js';
import { AIRSPIN_FROM, PUNCH_GROUND, PUNCH_AIR, PUNCH_KEEP } from './states.js';
import { PUNCHES } from './tuning.js';

const _c = new THREE.Vector3(), _d = new THREE.Vector3();
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export const MovesMixin = {
  _unarmed() {
    try { return !this.loadout?.wantsAttack?.() && !this.mounted?.usesAttack && !this.loadout?.carry?.item && !this.loadout?.aiming; } catch (e) { return true; }
  },
  // One press of the empty-handed attack, for input that has no spin button: recordings from before it, bots and test stubs.
  // Powerup "use" (blaster) first, then spin / air spin / swim dash.
  _tryAttack(input, t) {
    if (this.controlLock > 0 || this.held) return false;
    if (this.state === 'swim') return this._swimDash?.(t) || false;
    return this._powerupUse() || this._trySpin(input, t);
  },
  _powerupUse() {
    if (this.state === 'pound' || this.state === 'hurt') return false;
    const sorted = [...this.powerups].sort((a, b) => b.order - a.order);
    for (const p of sorted) { const d = this._POWERUPS?.[p.id]; if (d?.onAction) { try { if (d.onAction(this, this.ctx)) return true; } catch (e) { console.error(e); } } }
    return false;
  },
  // The two buttons. Spin works with gear in hand: a swing that is still landing finishes first, then the spin takes over. Attack
  // during a spin waits for the spin's hits to end (see _attackView). Both keep each other's place in the combo.
  _spinPressed(input, t) {
    if (this.controlLock > 0 || this.held) return false;
    if (this.state === 'swim') return this._swimDash?.(t) || false;
    const lo = this.loadout;
    if (lo?.carry?.item || lo?.blocking || lo?.grapple) return false;
    if (lo?.wantsAttack?.() && !this.moveEnabled('weaponSpin')) return false;
    if (lo?.swingLanding?.() || this.punch && this.punch.t < this.punch.active[1]) { this._spinWait = 0.3; return false; }
    if (!this._trySpin(input, t)) return false;
    lo?.cancelSwing?.(); this._endPunch();
    return true;
  },
  _trySpin(input, t) {
    if (this.controlLock > 0 || this.held) return false;
    const st = this.state;
    if (!this.moveEnabled('spin')) return false;
    if (this.grounded && !this._isAir(st)) {
      if (st === 'slide' || st === 'getup' || st === 'roll' || st === 'poundLand' || st === 'slopeslide' || st === 'crouchslide') return false;
      if (st === 'spin' || this._spinCd > 0) { if (st === 'spin' && this.stateTime > t.spinTime * 0.7) this._spinQueued = true; return false; }
      this._startSpin(t); return true;
    }
    if (!this.grounded && this.moveEnabled('airSpin') && !this._launchFlight && !(st === 'pound' && this.poundPhase !== 0) && this.canFollow('airSpin', AIRSPIN_FROM.has(st) && !this.airSpinUsed)) { this._startAirSpin(t, this._wish(input)); return true; }
    return false;
  },
  // ---------- run ----------
  // Called first in every ground substep. sprinting (kept through jumps begun at a run), sprintT = seconds since the run began.
  _runGate(input, w, t) {
    const lo = this.loadout, st = this.state;
    const want = !!input.run?.held && w.mag > t.sprintMinStick && !input.crouch?.held && !input.tiptoe?.held && !this._forcedLow
      && !lo?.aiming && !lo?.blocking && t.sprintSpeed > t.runSpeed && this.moveEnabled('run');
    if (st === 'skid') return; // the slide owns the ground; the run picks up again when it ends
    if (want && !this.sprinting && (st === 'run' || st === 'idle' || st === 'land')) this._startRun(t);
    else if (!want && this.sprinting) { this.sprinting = false; this._runFade = w.mag > 0 && !input.crouch?.held && !lo?.aiming && !lo?.blocking; }
    if (this._runFade && (this.hSpeed <= t.runSpeed || w.mag <= 0)) this._runFade = false;
    this._airCap = this.sprinting || this._runFade ? Math.min(t.sprintSpeed, Math.max(t.runSpeed, this.hSpeed)) : 0;
  },
  _startRun(t) {
    this.sprinting = true; this.sprintT = 0; this._runFade = false;
    if (this._puffCd > 0) return;
    this._puffCd = t.sprintPuffCd;
    const s = this.scale, w = this._w, bx = this.pos.x - w.x * 0.4 * s, bz = this.pos.z - w.z * 0.4 * s;
    this._burst('dust', _c.set(bx, this.pos.y + 0.1 * s, bz), { count: 9, speed: 2.6, size: 0.75 * s });
    this._burst('smoke', _c.set(bx, this.pos.y + 0.15 * s, bz), { count: 5, speed: 0.55, size: 0.7 * s, color: 0xf4efe4 });
    this._audio('whoosh', { pitch: 0.85, volume: 0.4 }); this._audio('land', { pitch: 0.7, volume: 0.35 });
    this.model?.squash?.(0.88);
    this._move_('run');
  },
  // above walk speed the hero steers in an arc instead of sliding sideways; returns true when it moved the velocity itself
  _runStep(dt, w, t) {
    const sp = this.hSpeed; this.sprintT += dt;
    if (sp < t.runSpeed * 0.6) return false;
    const a = Math.atan2(this.vel.x, this.vel.z), d = wrap(Math.atan2(w.x, w.z) - a);
    const turn = Math.sign(d) * Math.min(Math.abs(d), t.sprintTurn * dt), na = a + turn;
    const top = t.sprintSpeed * w.mag, loss = Math.abs(turn) * t.sprintTurnLoss;
    let ns = sp < top ? Math.min(top, sp + (sp < t.runSpeed ? t.groundAccel : t.sprintAccel) * dt) : Math.max(top, sp - t.sprintDecel * dt);
    ns = Math.max(Math.min(sp, t.runSpeed), ns - loss);
    this.vel.x = Math.sin(na) * ns; this.vel.z = Math.cos(na) * ns;
    this._faceToward(w.x, w.z, t.turnRate * 0.8 * dt);
    this._dustTick(dt, 0.09, 1);
    return true;
  },

  // ---------- punches ----------
  // Attack with empty hands: left, right, left upper hook (lifts what it hits). An overlay like a weapon swing, not a state: Lad keeps running or jumping, and a
  // punch never adds height or distance in the air. player.punch = { n: 1..3, t, dur, active: [a0, a1] } | null while one plays.
  _tryPunch(input, t) {
    if (this.controlLock > 0 || this.held) return false;
    if (this.state === 'swim') return this._swimDash?.(t) || false;
    if (this._powerupUse()) return true;
    if (!this.moveEnabled('punch')) return this._spinPressed(input, t);
    if (this.punch) { this._punchWait = t.punchBuffer; return false; }
    const air = !this.grounded || this._isAir(this.state);
    let ok = air ? this.moveEnabled('airPunch') && PUNCH_AIR.has(this.state) && !this._launchFlight : PUNCH_GROUND.has(this.state) && !this._forcedLow;
    if (air && this.moveEnabled('airPunch')) ok = this.canFollow('punch', ok); // on the ground a punch follows nothing
    if (!ok) return false;
    this._startPunch(t, air); return true;
  },
  _startPunch(t, air) {
    const n = this._punchGap < t.punchChain && this._punchN < PUNCHES.length && this.moveEnabled('punchCombo') ? this._punchN + 1 : 1;
    const d = PUNCHES[n - 1]; this._punchN = n; this._punchWait = 0; this._spinWait = 0;
    this.punch = { n, t: 0, dur: d.dur, active: d.active, def: d, hits: new Set(), landed: false, from: this.state };
    if (air) this._airPunched = true;
    // face the foe in reach, else the way the stick points
    const tgt = this.faceLock == null ? this.ctx.combat?.autoAim?.(_c.set(this.pos.x, this.pos.y + 0.8 * this.scale, this.pos.z), this.yaw, { deg: 70, range: (d.range + 1.2) * this.scale }) : null;
    const w = this._wish(this._lastInput || {});
    if (tgt?.pos) this.yaw = Math.atan2(tgt.pos.x - this.pos.x, tgt.pos.z - this.pos.z);
    else if (w.mag > 0.3 && !air) this.yaw = Math.atan2(w.x, w.z);
    if (!air) { // lean in: at least this much speed along the punch, never past what the hero already had
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), along = this.vel.x * fx + this.vel.z * fz;
      const gap = tgt?.pos ? Math.hypot(tgt.pos.x - this.pos.x, tgt.pos.z - this.pos.z) - (tgt.body?.radius ?? 0.4) * 0.7 - d.range * 0.8 * this.scale : 0;
      const step = gap > 0 ? Math.max(d.step, Math.min(6.5, Math.sqrt(2 * t.groundDecel * gap))) : d.step; // a foe just out of reach: step in
      // a step the punch gave him stops at a ledge the way tiptoe does (_edgeGuard); speed the player brought himself does not
      this._lunge = along < step || !!this._lunge && !w.mag && this.hSpeed > 0.3;
      if (along < step) { this.vel.x += fx * (step - along); this.vel.z += fz * (step - along); }
    }
    this.model?.punchAnim?.({ n, dur: d.dur, active: d.active, heavy: !!d.heavy });
    this._audio('whoosh', { pitch: d.pitch, volume: d.heavy ? 0.6 : 0.42 });
    this._move_(air ? 'airPunch' : n === 3 ? 'punchHook' : 'punch', air ? 'airPunch' : n === 3 ? 'punchCombo' : 'punch');
  },
  _endPunch() {
    if (!this.punch) return;
    this.punch = null; this._punchGap = 0;
  },
  _punchStep(dt, input, t) {
    if (!this.punch) { // a spin between two punches does not break the combo
      if (!this.isSpinning) this._punchGap = Math.min(9, this._punchGap + dt);
      return;
    }
    const P = this.punch; P.t += dt;
    if (this._punchWait > 0) this._punchWait -= dt;
    if (!PUNCH_KEEP.has(this.state) && this.state !== P.from) { this._endPunch(); return; }
    if (P.t >= P.active[0] && P.t <= P.active[1] + dt) this._punchHits(P, t);
    if (this._spinWait > 0 && P.t > P.active[1]) return;
    if (this._punchWait > 0 && P.t >= P.def.next && this.moveEnabled('punchCombo')) { this._endPunch(); this._tryPunch(input, t); return; }
    if (P.t >= P.dur) { const again = this._punchWait > 0; this._endPunch(); if (again) this._tryPunch(input, t); }
  },
  _punchHits(P, t) {
    const d = P.def, s = this.scale, before = P.hits.size;
    const list = this.ctx.combat?.meleeArc?.(this.pos, this.yaw, { range: d.range * s, arcDeg: d.arcDeg, height: (d.height ?? 1.5) * s, owner: this, exclude: P.hits, knock: d.knock, statics: true, staticKind: 'blunt', juice: false,
      hit: { kind: 'blunt', damage: d.damage, knock: d.knock, launch: d.launch || 0, punch: P.n, big: s > 1.2 } }) || [];
    if (P.hits.size === before || !list.length) return;
    const foe = list.find((e) => e.isActor && !e.isProp), hit = foe || list[0];
    if (!P.landed) {
      P.landed = true;
      const stop = d.heavy ? 0.07 : t.punchHitstop;
      if (this.ctx.combat?.hitstop) this.ctx.combat.hitstop(stop); else this._stopT = stop;
      this._shake(d.heavy ? 0.22 : 0.09, d.heavy ? 170 : 80);
    }
    const y = foe ? foe.pos.y + (foe.body?.height ?? 1) * 0.55 : this.pos.y + 0.85 * s;
    const at = _d.set((hit.pos.x + this.pos.x) / 2 + Math.sin(this.yaw) * 0.25, y, (hit.pos.z + this.pos.z) / 2 + Math.cos(this.yaw) * 0.25);
    this._burst('star', at, { count: d.heavy ? 9 : 4 }); if (d.heavy) this._burst('ring', at, { count: 1, size: 0.8 });
    this._audio('kick', { pitch: d.heavy ? 0.85 : 1.15 + 0.1 * P.n, volume: d.heavy ? 0.9 : 0.65 });
  },

  // ---------- spin ----------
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
    // scenery with something inside is struck where it stands, however far off its middle is
    for (const e of this.ctx.inside?.reached(this.pos, null, R) || []) if (!this._spinHits.has(e) && !e.isActor) { this._spinHits.add(e); this._hitConfirm(e, { kind: 'spin', damage: 1, from: this, dir: _d.copy(e.pos).sub(this.pos).setY(0).normalize().clone(), pos: this.pos.clone() }, t, _d.multiplyScalar(R * 0.8).add(this.pos)); }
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
  _hitConfirm(e, hit, t, at = e.pos) {
    try { e.onHit(hit, this.ctx); } catch (err) { console.error(err); }
    if (this.loadout) this.loadout.hitstopT = Math.max(this.loadout.hitstopT || 0, t.hitstop); else this._stopT = t.hitstop;
    this._burst('star', _c.copy(at).setY(at.y + 0.6), { count: 5 });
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
    if (this.groundCollider?.carriesAir) return null; // a planet takes him along in the air too, so a jump adds nothing (gravity.js)
    const pv = this.body.platformVel;
    return pv && pv.lengthSq?.() > 0 ? pv : this.groundCollider?.vel || null;
  },
};
