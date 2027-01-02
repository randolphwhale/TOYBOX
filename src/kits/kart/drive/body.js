// The new kart's driving (project plan "Kart racing", step 1). One set of rules decides speed, turning, sliding and boosts on every
// surface; only the finding of the ground differs: a track piece's own ribbon (_road) or whatever is solid (_ground).
// The nose and the way the kart travels are kept apart: steering turns the nose, and grip brings the travel after it.
// It takes over from physics/index.js KartBody, which it extends for what is not driving: zones, hazards, the crane, safe spots.
//   every kart Lad drives uses it; level.settings.kartDrive 'old' goes back (KartEntity). Rivals still use the old body.
// Reads: ctl = { steer -1..1 (+ right), throttle, brake, drift, respawn, park }. Extra fields for the picture: upV (eased up),
// lift (metres above pos), st (wheels), slip (travel against nose, + right).
import * as THREE from 'three';
import { clamp, damp, approach } from '../../../core/math.js';
import { SURFACES, SURF, FLAG } from '../../../parts/kit_kart_track.js';
import { FEEL, MIN_DRIFT, BRAKE, COAST, BACK } from '../../../play/kartFeel.js';
import { flow } from './flow.js';
import { pipe, isLip } from './pipe.js';
import { sevenOf, driveNumbers } from './stats.js';

const Y = new THREE.Vector3(0, 1, 0), WALLS = new Set(['wall', 'rail', 'bumper', 'ghost']), G = 34;
const _r = new THREE.Vector3(), _e = new THREE.Vector3(), _t = new THREE.Vector3(), _n = new THREE.Vector3(), _w = new THREE.Vector3(), _v = new THREE.Vector3(), _p0 = new THREE.Vector3(), _u0 = new THREE.Vector3(), _m = new THREE.Matrix4();
const set = (out, a) => out.set(a[0], a[1], a[2]), list = (v) => [v.x, v.y, v.z];
const FOLD = 0.3; // how far down the wheels reach for ground beside a road's edge, beyond its height

// how far off a slope, wall or ceiling (n: which way it faces) an upright body of this size is clear of it
export const clearOf = (n, radius, height) => radius * Math.sqrt(Math.max(0, 1 - n.y * n.y)) + height * Math.max(0, -n.y) + 0.1;
export const driveBody = (Base, baseTop) => class DriveBody extends pipe(flow(Base)) {
  constructor(owner, ctx, o) {
    super(owner, ctx, o);
    this.drive = true; this.upV = this.up.clone(); this.lift = 0; this.off = 0; this.st = 0; this.slip = 0; this.pend = 0; this.wasDrift = false; this.turned = 0; this.fly = this.flyH = 0;
    this.soft = false; this.stillT = 0; this.looseT = 0; this.roll = 0; this.wheelY = 0; this.wasTrick = this.trickNow = false; this.wallTurn = 1; this.trickAir = 0; this.recorder = null;
  }
  // ---------------------------------------------------------------- what others ask of it
  setStats(st) { super.setStats(st); this.setSeven(sevenOf(st)); }
  setSeven(seven) { this.seven = { ...seven }; this.n = { ...this.n, ...driveNumbers(this.seven, baseTop) }; }
  boost(k, t, src = '') {
    const was = this.boostT > 0 && !this.soft, ok = super.boost(k, t, src);
    if (ok) this.soft = !was && (src === 'mt' || src === 'trick'); // a drift's own boost only softens rough ground
    return ok;
  }
  turnFrame(by) { this.upV.applyAxisAngle(Y, by); super.turnFrame(by); }
  respawnAt(pos, yaw) { super.respawnAt(pos, yaw); this.upV.copy(this.up); this.lift = this.off = this.st = this.slip = this.roll = 0; this.looseT = 0; this.pend = 0; this._orient(); }
  _orient() {
    const f = _e.copy(this.fwd).addScaledVector(this.upV, -this.fwd.dot(this.upV)); if (f.lengthSq() < 1e-6) return; f.normalize();
    this.quat.setFromRotationMatrix(_m.makeBasis(_t.crossVectors(this.upV, f), this.upV, f));
    if (this.up.y > 0.3 && Math.hypot(this.fwd.x, this.fwd.z) > 0.25) this.camYaw = Math.atan2(this.fwd.x, this.fwd.z);
    this.yaw = this.camYaw;
  }
  // ---------------------------------------------------------------- one step
  step(dt, ctl = {}, env = {}) {
    this.recorder?.note(this, dt, ctl);
    this.t += dt;
    if (this.mode === 'crane' || this.mode === 'cannon') { if (this.mode === 'crane') this._craneStep(dt); else this._cannonStep(dt); this.upV.copy(this.up); this.lift = this.off = 0; this._orient(); return; }
    for (const k of ['invulnT', 'stunT', 'padCd', 'kickT', 'wallT', 'trickArm', 'squash', 'pend']) if (this[k] > 0) this[k] -= dt;
    if (this.hitT > 0 && (this.hitT -= dt) <= 0) { this.hitKind = null; this.hitCap = 1; }
    if (this.boostT > 0 && (this.boostT -= dt) <= 0) { this.boostT = this.boostK = 0; this.soft = false; }
    const T = this.track;
    if (this.mode === 'track' && (!T || T.version !== this.tv || !T.segs[this.seg])) { this.mode = 'free'; this.seg = -1; this._snapTrack(1.2, -1.2); } // the track was built afresh
    _p0.copy(this.pos); _u0.copy(this.up); const flew = this.airborne;
    const hk = this.hitKind, out = this.frozen || hk === 'spin' || hk === 'tumble' || hk === 'launch' || this.stunT > 0;
    let steer = out ? 0 : clamp(ctl.steer || 0, -1, 1); if (hk === 'wobble') steer = steer * 0.6 + Math.sin(this.t * 9) * 0.25;
    this.st += (steer - this.st) * (1 - Math.exp(-dt / FEEL.react));
    if (this.frozen) { this.speed = this.lat = 0; this._dropDrift(); }
    { const t = !!(ctl.trick ?? ctl.drift); this.trickNow = t && !this.wasTrick; this.wasTrick = t; } // shaking the mouse; elsewhere the drift button does both
    if (this._flow(dt, ctl, steer, out)) { // on a rail or a wall, or over a half-pipe's lip
      this._turnVis(dt); if (this.trickT > 0) { this.trickT -= dt; this.flipVis = 1 - Math.max(0, this.trickT) / this.trickDur; }
      this._hazardStep(dt); this._pose(dt, true); this._orient(); return;
    }
    // Nobody aboard: where it is too steep to stand, a kart rolls down, and falls off once the road no longer carries it
    this.empty = !!ctl.park && this.owner.ridden === false && !this.owner.ai && !this.owner.driver; let loose = false; if (this.empty && this.mode === 'track' && !(this._flags() & FLAG.MAG)) { loose = this.up.y < 0.75; if (this.up.y < 0.5 && Math.abs(this.speed) < 9) this._drop(); }
    this._drift(dt, steer, !!ctl.drift, out);
    this._go(dt, out ? 0 : clamp(ctl.throttle || 0, 0, 1), out ? 0 : clamp(ctl.brake || 0, 0, 1), !!ctl.park && !loose, env);
    const yaw = this._turn(dt); this.turned += yaw * (this.speed < 0 ? -1 : 1) * dt; // the mouse steers by it (play/kartInput.js)
    this._turnVis(dt);
    if (this.trickT > 0) { this.trickT -= dt; this.flipVis = 1 - Math.max(0, this.trickT) / this.trickDur; }
    if (this._panels(dt)) { /* thrown into the air */ }
    else if (this.gliding) this._glide(dt, ctl);
    else if (this.mode === 'track' && !this.frozen) this._road(dt); else this._ground(dt, yaw);
    if (this.airborne) this.airT += dt; else { this.airT = 0; this.groundT += dt; }
    if (!this.frozen) { this._zonesStep(dt); this._hazardStep(dt); }
    this._recoverStep(dt, ctl, ctl.throttle || 0);
    if (this.mode !== 'crane') this._pose(dt, flew);
    this._orient();
  }
  _turnVis(dt) {
    this.steerVis = this.st; this.slipVis = damp(this.slipVis, this.driftDir * 0.12, 0.1, dt);
  }
  // ---------------------------------------------------------------- the rules: drift, speed, turning
  _drift(dt, steer, held, out) {
    const press = held && !this.wasDrift; this.wasDrift = held;
    if (this.trickNow) this.trickPress = this.t;
    if (this.trickNow && this.airborne && !this.tricked && !this.flown && (this.trickArm > 0 || this.airT > 0.12)) { this._startTrick(steer); return; }
    if (press) { if (!this.airborne && !out && this.hopT <= 0) { this.hopT = FEEL.hop; this.pend = FEEL.hop + 0.35; } }
    if (this.hopT > 0) this.hopT -= dt;
    if (!this.driftDir) this._chargeUp(dt, steer, held, !this.airborne && !out && this.speed > MIN_DRIFT);
    if (held && this.pend > 0 && !this.driftDir && !this.airborne && !out && this.speed > MIN_DRIFT && Math.abs(steer) > 0.25) { this.driftDir = Math.sign(steer); this.charge = 0; this.tier = 0; this.jumpT = 0; }
    if (!this.driftDir) return;
    const slow = this.speed < MIN_DRIFT - 2;
    if (!held || slow || out) {
      const n = this.tier; this._dropDrift();
      if (n && !out && !slow) { this.boost(FEEL['boost' + n] * this.n.kick, FEEL['time' + n] * this.n.turbo, 'mt'); this.onMiniTurbo?.(n); }
      return;
    }
    if (this.hopT > 0) return;
    this.charge += dt * FEEL.charge * this.n.charge * (this.surface.iceCharge || 1) * (0.5 + 0.5 * clamp((this.st * this.driftDir) / 0.5, 0, 1));
    const n = this.charge >= FEEL.tier3 ? 3 : this.charge >= FEEL.tier2 ? 2 : this.charge >= FEEL.tier1 ? 1 : 0;
    if (n > this.tier) { this.tier = n; this.onTier?.(n); }
  }
  _go(dt, thr, brk, park, env) {
    if (this.airborne || this.frozen) return;
    const top0 = this.topBase(env), S = this.surface, boosting = this.boostT > 0;
    if (S.cancelBoost && boosting) { this.boostT = this.boostK = 0; this.soft = false; }
    const rough = S.top < 1 ? clamp(1 - (1 - S.top) * FEEL.offroad * this.n.rough, 0.2, 1) : 1;
    let top = top0 * (this.boostT > 0 ? (1 + this.boostK) * (this.soft ? (1 + rough) / 2 : 1) : rough) * this.hitCap;
    if (this.underwater && this.traits.water !== 0) top *= 0.85 + (this.traits.waterSpeed || 0);
    if (!this.driftDir) top *= 1 - FEEL.turnCost * Math.abs(this.st); if (this.jumpT > 0) top *= 1 - FEEL.jumpSlow * clamp((this.jumpT - 0.15) / 0.3, 0, 1); // charging a jump
    let v = Math.hypot(this.speed, this.lat) * (this.speed < 0 ? -1 : 1); const v0 = v;
    if (this.boostT > 0 && v >= 0 && v < top) v = Math.min(top, v + FEEL.boostPush * dt);
    else if (thr > 0.05) {
      if (v < 0) v += BRAKE * dt; // (and on through nought: a hill may push it back again and again)
      else if (v < top * thr) v = Math.min(top * thr, v + top0 * FEEL.accel * this.n.pull * (S.sticky ? 0.6 : 1) * (1.15 - Math.min(1, v / top0)) * dt);
      else if (thr < 0.97 && v < top) v = Math.max(top * thr, v - COAST * 2.4 * dt); // eased back a little: it settles at that speed
    } else if (brk > 0.05) {
      this.stillT = Math.abs(v) < 0.3 ? this.stillT + dt : v < 0 ? 1 : 0;
      // (nose down a hill it creeps on a little every moment: once it stands, that is no driving forward, and it backs up all the same)
      if (v > 0 && !(this.stillT > 0.12 && v < 0.3)) v = Math.max(0, v - BRAKE * brk * dt); else if (this.stillT > 0.12) v = Math.max(-BACK * brk, v - (14 + G * FEEL.slope * Math.max(0, -this.fwd.y)) * dt);
    } else v = approach(v, 0, (park ? 16 : COAST) * dt);
    if (v > top) v = Math.max(top, v - (rough < 1 && !boosting ? 15 : 1.5 + 1.6 * (v - top)) * dt); // rough ground bites; a spent boost fades
    if (Math.abs(v0) > 1e-3) { const k = v / v0; this.speed *= k; this.lat *= k; } else { this.speed = v; this.lat = 0; }
  }
  // how fast the nose turns now (+ right); on the ground the travel follows it by grip, and keeps its speed doing so
  _turn(dt) {
    const v = Math.hypot(this.speed, this.lat), top = Math.max(1, this.topBase()), into = this.st * this.driftDir, hand = this.n.hand;
    const yaw = (this.driftDir ? this.driftDir * (FEEL.drift + (into > 0 ? FEEL.driftIn : FEEL.driftOut) * into)
      : this.st * FEEL.turn * (1 + FEEL.slowTurn * (1 - Math.min(1, v / top))) * clamp(v / 4, 0, 1) * (this.speed < 0 ? -1 : 1) * this.wallTurn) * hand;
    if (this.gliding) { const y = this.st * FEEL.glideTurn * (this.kite?.turn || 1) * (this.traits.kiteTurn || 1); this.fwd.applyAxisAngle(Y, -y * dt).normalize(); return y; }
    if (this.airborne) return yaw;
    this.fwd.applyAxisAngle(this.up, -yaw * dt).normalize();
    const back = this.speed < 0 ? -1 : 1, g = (this.driftDir ? FEEL.driftGrip : FEEL.grip) * (this.surface.id === 'ice' && this.traits.iceGrip ? 1 : (this.surface.grip < 1 ? 1 - (1 - this.surface.grip) * this.n.rough : this.surface.grip) ** 1.5) * this.n.grip;
    let s = Math.atan2(this.lat * back, this.speed * back) - yaw * dt; s = Math.atan2(Math.sin(s), Math.cos(s));
    s *= Math.exp(-g * dt); this.slip = s; this.speed = v * Math.cos(s) * back; this.lat = v * Math.sin(s) * back;
    return yaw;
  }
  // a hill's share of gravity: along the nose, and a little across it
  _hill(dt, r, share = 1) { this.speed -= G * this.fwd.y * FEEL.slope * share * dt; this.lat -= G * r.y * 0.25 * share * dt; }
  _velocity(out) { const r = this._right(_r); return out.copy(this.fwd).multiplyScalar(this.speed).addScaledVector(r, this.lat); }
  _take(v) { const r = this._right(_r); this.speed = v.dot(this.fwd); this.lat = v.dot(r); } // the kart now moves like this
  // brushing a wall slides along it, head-on bounces back; never sticks. wn points away from the wall
  _wallHit(wn, bouncy) {
    const v = this._velocity(_v), into = v.dot(wn); if (into >= 0) return;
    const sp = v.length(), square = clamp(-into / Math.max(1, sp), 0, 1), hard = square > 0.7 && sp > 6, fresh = this.wallT <= 0;
    v.addScaledVector(wn, -into * (bouncy ? 1.8 : hard ? 1.35 : 1.04));
    if (fresh && !bouncy) v.multiplyScalar(1 - 0.35 * square);
    if (!hard && !bouncy) { // ease the nose along the wall, so holding on slides on
      const nose = this.fwd.dot(wn); if (nose < 0) this.fwd.addScaledVector(wn, -nose * 0.12).normalize(); this._projFwd(this.up);
    }
    this._take(v); if (hard || (this.driftDir && square > 0.35)) this._dropDrift();
    if (fresh) { this.onWall?.(hard); if (hard) { this.ctx?.audio?.play?.('kick', { pos: this.pos, pitch: 0.6 }); try { this.ctx.camera?.shake?.(0.2, 160); } catch (e) { /* */ } } }
    this.wallT = 0.2;
  }
  _touch(n) { // touch down: what goes along the ground is kept
    const v = _v.copy(this.v3).addScaledVector(n, -this.v3.dot(n)); this.up.copy(n); this._projFwd(n); this._take(v);
    const now = Math.hypot(this.speed, this.lat); // a clean landing keeps the speed it left the ground with, however steep the ramp was
    if (n.y > 0.7 && now > 1 && this.fly > now && Math.hypot(this.v3.x, this.v3.z) > this.flyH * 0.93) { this.speed *= this.fly / now; this.lat *= this.fly / now; }
    this._land(n); this.looseT = 0; if (this.wasDrift && !this.driftDir) this.pend = 0.15; // drift still held: slide on from the landing
  }
  _leftGround() { this.fly = Math.hypot(this.speed, this.lat); this.flyH = Math.hypot(this.v3.x, this.v3.z); }
  _takeoff(up) { super._takeoff(up); this._leftGround(); if (!up) this._loft(); }
  _loft() { if (this.v3.y > 1) { this.v3.y *= this.n.loft; this.vy = this.v3.y; } } // a ramp throws a heavy kart less high
  // on wings: only at the panel, and it pays at once (flow.js)
  // a trick fits the flight that is left, and always pays when he lands: it never costs speed
  _startTrick(steer) {
    super._startTrick(steer); if (this.trickKind === 'twirl') this.trickKind = steer < 0 ? 'spinL' : 'spinR'; // always the whole way round
    const h = this.ctx.world?.groundAt?.(this.pos.x, this.pos.z, this.pos.y + 0.3, 40), y = h ? Math.max(0, this.pos.y - h.y) : 40, left = (this.v3.y + Math.sqrt(this.v3.y ** 2 + 2 * G * y)) / G;
    this._trickFits(left);
  }
  _trickFits(left) { this.trickAir = left; this.trickDur = this.trickT = clamp(left * 0.85, 0.2, FEEL.trickTime); }
  _land(n) { if (this.airT < 0.25) this.tricked = false; this.trickT = 0; super._land(n); }
  // ---------------------------------------------------------------- on a track piece: its own surface, so loops and banks hold
  _road(dt) {
    const T = this.track; let seg = T.segs[this.seg], sp = T.surfacePoint(seg, this.s, this.u, 0, this._sp); const f = sp.f, flags = f.flags, stick = !!(flags & FLAG.STICK), mag = !!(flags & FLAG.MAG);
    set(this.up, sp.n); this._projFwd(this.up); const hold = T.holdAt(seg, this.s, this.owner);
    const Tv = set(_t, f.T); if (mag) Tv.addScaledVector(this.up, -Tv.dot(this.up)).normalize();
    const fT = this.fwd.dot(Tv), metric = Math.max(0.3, 1 - f.kg * sp.l - f.kn * sp.y);
    // a banked or held corner carries the kart round with it
    if (!mag && Math.abs(f.kg) > 1e-4 && (fT > 0.3 || hold && fT < -0.3)) {
      let k = stick || hold > 0.5 ? 1 : 0; const hl = Math.hypot(Tv.z, Tv.x); if (!stick && hl > 0.1) k = clamp(((f.U[0] * Tv.z - f.U[2] * Tv.x) / hl) * Math.sign(f.kg) / 0.42, 0, 1);
      this.fwd.applyAxisAngle(this.up, (f.kg / metric) * this.speed * fT * k * 0.92 * dt).normalize();
    }
    const r = this._right(_r); if (!mag) this._hill(dt, r, hold ? 1 - hold : stick ? 0.4 : 1);
    const eU = mag ? _e.crossVectors(this.up, Tv) : set(_e, sp.eU), headingT = this.fwd.dot(Tv), headingU = this.fwd.dot(eU);
    const v2 = this.speed ** 2 + this.lat ** 2, N = (((f.kn * sp.dl - f.kg * sp.dy) / metric) * fT * fT + (sp.k || 0) * headingU * headingU) * v2 + G * this.up.y, least = seg.minSpeed ?? 9;
    if (!mag && !hold && ((N < -2 && !(stick && Math.abs(this.speed) > least)) || (stick && this.up.y < 0.3 && Math.abs(this.speed) < least * 0.8))) return this._leave(dt, N < -2 ? flags : 0);
    if ((flags & FLAG.SKIM) && seg.skimSpeed && Math.abs(this.speed) < seg.skimSpeed) { this._noLand = { set: new Set([seg.id]), until: this.t + 0.6 }; this.pos.addScaledVector(this.up, -0.4); return this._leave(dt, 0, -1); }
    const v = this._velocity(_v); let ds = (v.dot(Tv) * dt) / metric, du = v.dot(eU) * dt;
    const patch = T.patchAt(seg.id, this.s, this.u); if (patch?.speed && SURFACES[patch.surf]?.conveyor) ds += patch.speed * dt;
    if ((flags & FLAG.CURRENT) && seg.current) ds += seg.current * dt;
    if (this._push) { ds += this._push.dot(Tv) * dt; du += this._push.dot(eU) * dt; this._push = null; }
    const s0 = this.s, lip = flags & (FLAG.TRICK | FLAG.KITE); this.s += ds; this.u += du;
    // off the end of a jump: along the ramp's own slope
    if (lip && ds > 0 && this.s <= seg.len && !(T.frame(seg, this.s, this._f).flags & lip) && Math.abs(this.speed) > 4) {
      let i = Math.min(seg.n - 1, T.frame(seg, s0, {}).i); while (i > 0 && !(seg.flags[i] & lip)) i--; while (i + 1 < seg.n && (seg.flags[i + 1] & lip)) i++;
      this.s = Math.min(this.s, seg.len, seg.S[i]); sp = T.surfacePoint(seg, this.s, this.u, 0, this._sp); set(this.pos, sp.pos); set(this.up, sp.n); this._projFwd(this.up);
      const fl = T.frame(seg, s0, this._f).flags; this._leave(dt, fl); this._noLand = { set: new Set([seg.id]), until: this.t + 0.2 }; return;
    }
    for (let guard = 0; guard < 4 && (this.s > seg.len || this.s < 0); guard++) {
      const end = this.s > seg.len, tr = T.transition(seg.id, end ? 'end' : 'start', list(this.pos), this.owner), over = end ? this.s - seg.len : this.s;
      if (!tr) { this.s = end ? seg.len : 0; sp = T.surfacePoint(seg, this.s, this.u, 0, this._sp); set(this.pos, sp.pos); return this._roll(dt, _w.copy(Tv).multiplyScalar(end ? 1 : -1), end ? sp.f.flags | this._lipNear(seg) : 0); }
      seg = T.segs[tr.seg]; this.u = this._uOn(seg, tr.s, this.pos); this.seg = seg.id; this.s = tr.s + over;
    }
    if (mag) { const next = T.surfacePoint(seg, this.s, this.u, 0, this._sp); set(this.up, next.n); set(this.fwd, next.T); this._projFwd(this.up); const across = _w.crossVectors(this.up, this.fwd); this.fwd.multiplyScalar(headingT).addScaledVector(across, headingU).normalize(); }
    const i = T.frame(seg, this.s, this._f).i, xp = T.xp(seg, i, this.s);
    if (xp.kind === 'flat') {
      const er = T.edgeRange(seg, i);
      if (this.u > er.left || this.u < -er.right) {
        const side = this.u > 0 ? 1 : -1, kind = T.edgeAt(seg, this.s, side), lim = side > 0 ? er.left : er.right; sp = T.surfacePoint(seg, this.s, side * lim, 0, this._sp); set(_w, sp.eU).multiplyScalar(side);
        if (WALLS.has(kind)) { this.u = side * lim; set(this.up, sp.n); this._wallHit(_w.clone().negate(), kind === 'bumper'); }
        else { set(this.pos, sp.pos); return this._roll(dt, _w, 0); }
      }
    } else if (xp.wrap) { const P = 2 * xp.umax; this.u = ((((this.u + xp.umax) % P) + P) % P) - xp.umax; }
    else if (this.u > xp.left || this.u < -xp.right) {
      const side = Math.sign(this.u); this.u = side > 0 ? xp.left : -xp.right; sp = T.surfacePoint(seg, this.s, this.u, 0, this._sp); set(this.pos, sp.pos); set(this.up, sp.n);
      if (seg.edgeL === 'open' && isLip(xp, side)) { this._projFwd(this.up); if (this._pipeLip(seg, sp, side, this._velocity(_v))) return; }
      else if (xp.side) return this._roll(dt, set(_w, sp.eU).multiplyScalar(side), 0);
      else if (seg.edgeL === 'open' || seg.edgeL === 'ghost') return this._leave(dt, 0, 0.5);
      this._wallHit(set(new THREE.Vector3(), sp.eU).multiplyScalar(-side), false);
    }
    sp = T.surfacePoint(seg, this.s, this.u, 0, this._sp); set(this.pos, sp.pos); const turn = _w.crossVectors(this.up, set(_n, sp.n)); // carry the nose over the bend of the road
    if (turn.lengthSq() > 1e-14 && !mag) this.fwd.applyAxisAngle(_e.copy(turn).normalize(), Math.asin(Math.min(1, turn.length())));
    this.up.copy(_n); this._projFwd(this.up); this.airborne = false; this.body.grounded = true; this.vy = 0; this.lipFlags = sp.f.flags; this.looseT = 0;
    const S = (this.surface = SURFACES[T.surfaceAt(seg, this.s, this.u)] || SURFACES[0]), fl = sp.f.flags;
    this.onMag = !!(fl & FLAG.MAG) || S.id === 'mag'; this.underwater = !!(fl & FLAG.WATER);
    if ((S.pad || (fl & FLAG.BOOST)) && this.padCd <= 0) { this.boost(0.35, 1, 'pad'); this.padCd = 0.6; this.ctx?.audio?.play?.('whoosh', { pos: this.pos, pitch: 1.2 }); }
    if (S.strip || (fl & FLAG.STRIP)) this.boost(0.25, 0.35, 'strip');
    if (S.bounce && this.groundT > 0.35 && !(fl & (FLAG.STICK | FLAG.MAG)) && Math.abs(this.speed) > 4) { this.groundT = 0; return this._leave(dt, FLAG.TRICK, 7.4); }
    this._obstacles();
    if (!(fl & (FLAG.NORESPAWN | FLAG.WATER | FLAG.SKIM | FLAG.STICK)) && this.up.y > 0.85 && this.groundT > 0.3) this.lastGood = { seg: seg.id, s: this.s, u: this.u, v: T.version };
  }
  // off the road into the air
  _leave(dt, flags, up = 0) { if (this.empty && this.up.y < 0.5) return this._drop(); this.lipFlags = flags; this._left = this.track?.segs[this.seg]?.owner || null; this._takeoff(up); this._ground(dt * 0.5, 0); }
  // off a wall or a ceiling: moved clear of the road, so that it can turn upright without getting into it. Its picture eases there
  _drop() {
    const n = this.up.clone(), b = this.body, d = clearOf(n, b.radius, b.height); this._noLand = { set: new Set([this.seg]), until: this.t + 0.5 }; this.lipFlags = 0; this._left = this.track?.segs[this.seg]?.owner || null;
    this.pos.addScaledVector(n, d); this.off -= d; this.speed *= 0.3; this.lat *= 0.3; this._takeoff(0); this.v3.y = Math.min(this.v3.y, 0); this.v3.addScaledVector(n, 1); this.vy = this.v3.y; // (what is left of its speed would take it back into the bend)
    if (n.y < -0.9) { this.up.addScaledVector(this._right(_r), 0.3).normalize(); this._projFwd(this.up); } // hanging straight down it would not know which way to turn upright
  }
  // over the road's side or end: roll onto ground that lies close below, else fly
  _roll(dt, way, flags) {
    const q = _n.copy(this.pos).addScaledVector(way, 0.35), hit = this.up.y > 0.7 ? this.ctx.world?.groundAt?.(q.x, q.z, q.y + FOLD, FOLD * 2 + 0.35) : null;
    if (!hit || (flags & (FLAG.TRICK | FLAG.KITE))) return this._leave(dt, flags);
    this.mode = 'free'; this.seg = -1; this.airborne = false; this.body.grounded = true; this.vy = 0; this.looseT = 0; this.pos.addScaledVector(way, 0.08); this._ground(dt * 0.5, 0);
  }
  // ---------------------------------------------------------------- on anything solid, and in the air
  _ground(dt, yaw) {
    const b = this.body, w = this.ctx.world, air = this.airborne;
    if (air) {
      this.v3.applyAxisAngle(Y, -yaw * 0.3 * dt); this.fwd.applyAxisAngle(Y, -yaw * 0.6 * dt); this.v3.y -= G * dt * (this.underwater ? 0.45 : this.n.fall);
      this.up.lerp(Y, 1 - Math.exp(-dt * 3)).normalize(); this._projFwd(this.up); b.vel.copy(this.v3); this._take(this.v3);
    } else {
      this._terrainHeading(); const r = this._right(_r); if (!this.frozen && !this.looseT) this._hill(dt, r);
      if (this.looseT) this.vy -= G * dt; else this.vy = -G * dt * (this.underwater ? 0.45 : 1);
      this._velocity(b.vel); b.vel.y = this.vy; this._climb = this.fwd.y * this.speed + r.y * this.lat;
      const cv = b.groundCollider?.flags?.makerFloor === 'moving belt' && b.groundCollider.conveyorWorld; if (cv) { b.vel.x += cv[0]; b.vel.z += cv[1]; }
      if (this._push) { b.vel.addScaledVector(this._push, 0.12); this._push = null; }
      if (this.frozen) b.vel.x = b.vel.z = 0;
    }
    const vel = _w.copy(b.vel).clone(), from = air && this.airT < 0.15 ? this.pos.clone() : null;
    if (this.clearT > 0) this.clearT -= dt;
    if (air && this.clearT > 0 && !w?.groundAt?.(this.pos.x, this.pos.z, this.pos.y + 0.5, 0.8)) { this.pos.addScaledVector(b.vel, dt); b.grounded = false; b.wallNormal = null; }
    else if (w?.moveBody) w.moveBody(b, dt); else this.pos.addScaledVector(b.vel, dt);
    // the solid under a ramp's surface is a little squarer than the surface: the ramp it has just left can't catch it by the lip
    if (from && b.wallNormal && this._left && b.wallCollider?.owner === this._left && b.wallCollider.flags?.kartDeck) { this.pos.copy(from).addScaledVector(vel, dt); b.vel.copy(vel); b.wallNormal = null; }
    if (!Number.isFinite(this.pos.x + this.pos.y + this.pos.z)) { this.safe.toHere(this.home, this.pos); b.vel.set(0, 0, 0); this.v3.set(0, 0, 0); }
    if (this._join(vel, air)) return;
    const lip = air && b.grounded && this.airT < 0.1 && vel.dot(b.groundNormal || Y) > -0.5; // still brushing the lip it has just left: that is no landing
    if (lip) this.v3.copy(vel); else if (b.grounded) {
      const n = _n.copy(b.groundNormal?.y > 0.1 ? b.groundNormal : Y).normalize().clone();
      if (air) this._touch(n);
      this.airborne = false; this.looseT = 0; this.vy = 0; this.up.copy(n); this._terrainHeading();
      const f = b.groundCollider?.flags; this.surface = this._groundKind(b.groundCollider);
      if (!this.frozen && f?.makerFloor === 'spring') this.jump(f.bouncy);
      if (b.platformVel?.lengthSq() > 1e-6) this.safe.moves(b.groundCollider); if (n.y > 0.9) this.safe.note(this.pos, this.fwd, dt, b.groundCollider);
      this._velocity(this.v3);
    } else if (!air && !this.afloat) {
      // the ground went from under it: it flies on the way the slope sent it. A moment's miss is not yet a flight
      // (where the pull itself turns with the land, over a lip, the way "up" was a moment ago is no launch: with land close below it holds on)
      const round = this._rider()?.gravityFrame && w?.groundAt?.(this.pos.x, this.pos.z, this.pos.y + 0.3, 1.8);
      if (round) this.vy = Math.min(this.vy, 0); else if (!this.looseT) this.vy = Math.max(this._climb, -12);
      this.looseT += dt; if (this.looseT > (round ? 0.15 : 0.05)) { this.airborne = true; this.v3.set(vel.x, this.vy, vel.z); this.airT = 0; this.groundT = 0; this._leftGround(); this._loft(); }
    } else if (air) { this.v3.copy(b.vel); if (b.wallNormal) this.v3.set(b.vel.x, b.vel.y, b.vel.z); }
    if (b.wallNormal && !b.wallCollider?.owner?.isKart) { const wn = new THREE.Vector3(b.wallNormal.x, 0, b.wallNormal.z); if (wn.lengthSq() > 0.01) { wn.normalize(); if (!this.airborne) { wn.addScaledVector(this.up, -wn.dot(this.up)).normalize(); this._wallHit(wn, !!b.wallCollider?.flags?.bouncy); } } }
    this._water(dt); this.onMag = false;
  }
  // what it drives on follows from what it is: a road, a carpet of road over the land, or the land
  _groundKind(c) { const f = c?.flags, R = this.ctx.worldRef?._roads, road = f?.kartGrip || (f?.makerFloor === 'ice' ? 'ice' : null) || f?.road || this._carpet(), T = this.track; return SURFACES[SURF[road]] || (R?.carpets.length && !c?.owner?.def?.kartTrack ? SURFACES[SURF.grass] : null) || (c?.owner?.def?.kartTrack ? SURFACES[0] : T && T.segs.length ? SURFACES[SURF.grass] : SURFACES[0]); }
  _rider() { return this.owner.ridden ? this.ctx.player : null; }
  // back onto a track piece?
  _join(vel, air) {
    const T = this.track; if (!T || !T.segs.length) return false;
    const h = Math.hypot(vel.x, vel.z), ex = this._noLand && this._noLand.until > this.t ? this._noLand.set : null, head = h > 2 ? [vel.x / h, 0, vel.z / h] : list(this.fwd);
    const at = T.locate(list(this.pos), { maxH: air ? 0.35 : 0.6, minH: -(0.9 + Math.max(0, -vel.y) * 0.02), slack: 0.05, exclude: ex, fwd: head, prefer: this._lastSegs }); if (!at) return false;
    const sp = T.surfacePoint(at.seg, at.s, at.u, 0, this._sp), n = set(new THREE.Vector3(), sp.n), vn = vel.dot(n);
    if (air && this.airT < 0.1 && vn > -3) return false; // it has only just left the lip
    if (this.empty && n.y < 0.5 && !(sp.f.flags & FLAG.MAG)) return false; // (an empty kart is not caught by a wall or a ceiling)
    if (!(n.y > 0.35 || (sp.f.flags & (FLAG.STICK | FLAG.MAG))) || (air && !(vn < -0.2 || (this.airT > 0.15 && vn < 0.5)))) return false;
    this.mode = 'track'; this.seg = at.seg; this.s = at.s; this.u = at.u; this.tv = T.version; set(this.pos, sp.pos);
    if (air) { this.v3.copy(vel); this._touch(n); } else { this.up.copy(n); this._projFwd(n); }
    this.airborne = false; this.vy = 0; this.looseT = 0; this.launchSpeed = 0; return true;
  }
  _water(dt) {
    const w = this.ctx.world, T = this.track, at = w?.waterAt?.(_e.set(this.pos.x, this.pos.y + 0.3, this.pos.z), 0); this.afloat = false;
    if (at && Number.isFinite(at.surfaceY) && at.surfaceY - this.pos.y > 0.25) {
      if (T && T.segs.length) { this._wetT = (this._wetT || 0) - dt; if (this._wetT <= 0) { this._wetT = 0.25; this._trackWater = T.inTrackWater(list(this.pos)); } } else this._trackWater = false;
      if (!this._trackWater) { // a toy kart floats, and paddles slowly
        this.afloat = true; const y = at.surfaceY - 0.25; this.pos.y = Math.min(y, this.pos.y + Math.max(0.05, (y - this.pos.y) * Math.min(1, dt * 6)));
        if (this.pos.y > y - 0.05) { this.vy = Math.max(0, this.vy) * 0.3; this.v3.y = 0; this.airborne = false; }
        this.speed = clamp(this.speed, -3, Math.max(4, this.topBase() * 0.35)); this.lat *= Math.exp(-dt * 4); this.up.lerp(Y, 1 - Math.exp(-dt * 4)).normalize(); this._projFwd(this.up);
      }
    }
    this.underwater = !this.afloat && !!(at && at.surfaceY - this.pos.y > 1.2);
  }
  // ---------------------------------------------------------------- the picture: four wheels on the ground, leans and drops eased
  _pose(dt, flew) {
    const air = this.airborne, up = _n.copy(this.up); let want = 0;
    if (!air && !flew) { const jump = _e.copy(this.pos).sub(_p0).dot(_w.copy(_u0).add(this.up).normalize()); this.off = clamp(this.off - jump, -0.6, 0.6); } // a step in the ground is climbed, not cut
    else if (!air && flew) this.off = clamp(this.off, -0.1, 0.1);
    if (!air && this.up.y > 0.6 && (this.mode === 'free' || this._edge())) want = this._wheels(up);
    this.wheelY = want; this.off += (want - this.off) * (1 - Math.exp(-dt * 15));
    if (air) this.off *= Math.exp(-dt * 8);
    if (this.boardTilt) up.addScaledVector(this.fwd, -this.boardTilt).normalize(); const held = this.mode === 'rail' || this.mode === 'wall' || this.mode === 'pipe';
    this.upV.lerp(up, 1 - Math.exp(-dt * (held ? 18 : air ? 4 : 16))).normalize();
    const h = this.hopT > 0 ? 1 - this.hopT / FEEL.hop : 1; this.lift = this.off + (h < 1 ? 4 * h * (1 - h) * FEEL.hopHeight : 0) + this.board; if (this.railHop > 0) { const q = 1 - this.railHop / 0.5; this.lift = 4 * q * (1 - q) * 1.15; }
    this.roll = damp(this.roll, this.mode === 'pipe' ? 0 : held ? this.st * 0.3 + (this.mode === 'rail' ? Math.sin(this.t * 7) * 0.035 : 0) : this.gliding ? this.bank * 0.55 : air ? 0 : this.st * 0.05 * Math.min(1, Math.abs(this.speed) / 12) + this.driftDir * 0.07, 0.09, dt);
  }
  _edge() { const T = this.track, seg = T?.segs[this.seg]; if (!seg) return false; const i = T.frame(seg, this.s, this._f).i; if (T.xp(seg, i).kind !== 'flat') return false; const e = T.edgeRange(seg, i); return this.u > e.left - 1.1 || this.u < -(e.right - 1.1); }
  _wheels(up) { // the plane through the ground under the four wheels
    const f = this.fwd, h = Math.hypot(f.x, f.z) || 1, fx = f.x / h, fz = f.z / h, w = this.ctx.world, U = this.up, ys = []; if (!w?.groundAt) return 0;
    for (const [a, c] of [[0.75, 0.6], [0.75, -0.6], [-0.75, 0.6], [-0.75, -0.6]]) {
      const dx = fx * a - fz * c, dz = fz * a + fx * c, flat = this.pos.y - (U.x * dx + U.z * dz) / U.y, hit = w.groundAt(this.pos.x + dx, this.pos.z + dz, flat + 0.5, 0.95); ys.push(hit ? hit.y : flat);
    }
    const [a, b, c, d] = ys, along = (a + b - c - d) / 3, across = (a + c - b - d) / 2.4;
    _e.set(-fx * along + fz * across, 1, -fz * along - fx * across).normalize(); if (_e.dot(U) > 0.8) up.copy(_e);
    return clamp((a + b + c + d) / 4 - this.pos.y, -0.35, 0.35);
  }
};
