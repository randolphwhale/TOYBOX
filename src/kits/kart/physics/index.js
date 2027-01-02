import {hazardRange} from '../../../systems/hazards.js';
// Wave 3 W3-02: KART PHYSICS (kart.md section 3). Karts drive in ribbon-surface coordinates (segment, arc length s, lateral u)
// on every kt_* track piece and drawn track ribbon, so they stick to loops, corkscrews, tubes and anti-grav (mag) rails; off the
// track they drive on ordinary colliders through ctx.world.moveBody, so a kart works in any level.
//
// API (W3-03's src/kits/kart/index.js imports this module; nothing here depends on the race layer):
//   install(ctx, world, kit) -> physics service (ctx.kits.kart.physics):
//     { kartType: 'kart_racer', createBody(owner, ctx, opts), createKart(part, ctx), spawnKart(ctx, opts), TUNE, HITS, karts() }
//   createBody(owner, ctx, {stats?, body?, wheels?, kite?, driver?, cc?, ai?, weight?}) -> KartBody
//     Same surface as race/simkart.js SimKart, so race rivals can drive on these physics:
//     step(dt, ctl, env)   ctl = {steer -1..1 (+ = right), throttle 0..1, brake 0..1, drift bool, hop bool, trick bool}
//                          env = {top? (m/s, overrides the stat top speed: race class / pace / coins), turboMul?}
//     boost(k, secs, src) -> bool, hitReact(kind) -> bool (spin | tumble | squash | wobble | stuck | launch | bump),
//     respawnAt(pos, yawRad), jump(vy), freeze via .frozen, crane(reason) (toy-crane recovery)
//     fields: pos (owner.pos), yaw (camera-friendly heading), quat (full orientation incl. loops), up, fwd, speed, lat, airborne,
//       mode ('track'|'free'|'crane'|'cannon'), seg/s/u (track coords), driftDir, charge, tier (0..3), boostK, boostT, hitKind,
//       invulnT, hopT, airT, gliding, trickT, steerVis, slipVis, surface (SURFACES entry), onMag, underwater, coins
//     callbacks (optional): onTier(t), onMiniTurbo(t), onLand(), onWall(hard), onTrick(kind), onCrane(), onBoost(src)
//   KartEntity (part kart_racer, created through kart_racer.create -> createKart): a mountable kart. Race-facing API:
//     isKart, pos, yaw, speed (get/set), topSpeed, boosting, boostT, boost(), hitReact(), freeze(on), respawnAt(), setTopMul(m),
//     jump(v), aiControl ({steer, throttle, brake, drift, hop} while set the rider's input is ignored), driftTier, airborne,
//     invulnT, hitKind, coins, surf {d (route distance), u}, startWindow (Wind-Up trait), vel (camera-friendly velocity), kb (body)
//   Controls (through the Input facade, so both control modes work): move.z throttle / brake, move.x steer, Jump = hop (hold to
//     drift), Crouch also drifts, Trick (vehicle binding) = air trick, Respawn held = call the crane. During a race the race
//     layer owns the horn / tow and items.
//   Recovery: an ORIGINAL toy crane (claw on a cable) lifts the kart from a fall, deep water or a stuck spot and sets it back on
//     the last safe stretch of track (about 2-3 s, -2 coins). Respawn Marker pieces override the drop spot. fx_kart: the claw drops
//     onto the kart where it was caught, lifts it straight up (sliding out first if it is under a road), carries it across at a
//     height clearing every road between (cranePath), lowers it straight down onto the road surface (a drop spot with no road
//     overhead: Track.respawnNear) while easing it onto the road's heading / normal, and releases it exactly there: the kart is never
//     taken below the road and nothing snaps at the end. crane = {t, from, to, up, yaw, path, tGrab, tCarry, tDown, D}.
//   kart.drifting (bool) on KartBody and the kart_racer entity (Wave 4 franchise pieces read it).
import * as THREE from 'three';
import { Entity } from '../../../play/Entity.js';
import { MASK } from '../../../core/constants.js';
import { clamp, damp, approach, wrapAngle } from '../../../core/math.js';
import { SURFACES, SURF, FLAG, kartStats, KART_CLASSES, setKartCore } from '../../../parts/kit_kart_track.js';
import { pedalGain, wheelInput } from '../../../parts/kart_axes.js';
import { trackFor } from '../track/index.js';
import { rewindTable } from '../../../play/rewindOrder.js';
import { SafeSpots } from '../../../play/safeSpots.js';
import { clearOf, driveBody } from '../drive/body.js';
import { DriveFx } from '../drive/fx.js';
import { HitLook } from '../drive/hits.js';
import { getFamily } from '../../../input/glyphs.js';
import { OWN_KARTS } from '../../../parts/ownKarts.js';
import { hereFor } from '../../../systems/pieceEra.js';
import { FEEL, USUAL, SLIDERS, SPARKS } from '../../../play/kartFeel.js';
import { STATS } from '../drive/stats.js';
import { Recorder } from '../drive/record.js';

export const TUNE = {
  G: 34, baseTop: 20, hopV: 4.6, minDrift: 8, tiers: [0, 0.9, 2.0, 3.4],
  tierBoost: [null, { k: 0.2, t: 0.5 }, { k: 0.25, t: 1.0 }, { k: 0.3, t: 1.6 }],
  trick: { k: 0.22, t: 0.7 }, pad: { k: 0.35, t: 1.0 }, strip: { k: 0.25, t: 0.35 }, ring: { k: 0.25, t: 0.8 }, slip: { k: 0.18, t: 1.5 },
  slipDist: 14, slipCone: 12, slipTime: 1.2, trickWindow: 0.2, flipAir: 0.7, fumble: 0.8,
  craneTime: 2.5, craneCoins: 2, stuckTime: 3, invuln: 1.5, scrape: 0.85, headOn: 0.77, headOnKeep: 0.15, stun: 0.3,
};
// hit reactions (kart.md 3.9): duration, speed multiplier at the hit, top-speed cap while it lasts, coins lost
export const HITS = {
  spin: { t: 1.0, speedTo: 0.35, cap: 0.6, coins: 3 }, tumble: { t: 1.6, speedTo: 0, cap: 0.3, coins: 3, up: 5 },
  squash: { t: 2.0, speedTo: 0.6, cap: 0.6, coins: 0 }, wobble: { t: 4.0, speedTo: 1, cap: 0.75, coins: 0 },
  stuck: { t: 1.5, speedTo: 0.5, cap: 0.5, coins: 0 }, launch: { t: 1.3, speedTo: 0.2, cap: 0.4, coins: 1, up: 11 },
  bump: { t: 0.35, speedTo: 0.8, cap: 0.85, coins: 0 },
};
export const TIER_COLORS = [0xffffff, 0x4d9dff, 0xff9a2e, 0xb66bff];
const WALLISH = new Set(['wall', 'rail', 'bumper', 'ghost']);
const UPV = new THREE.Vector3(0, 1, 0), _pose = new THREE.Euler(0, 0, 0, 'YXZ');
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
const V = (arr, out = new THREE.Vector3()) => out.set(arr[0], arr[1], arr[2]);
const A = (v) => [v.x, v.y, v.z];
const dotA = (v, a) => v.x * a[0] + v.y * a[1] + v.z * a[2];
const sfx = (ctx, n, o) => { try { ctx?.audio?.play?.(n, o || {}); } catch (e) { /* */ } };
const burst = (ctx, k, p, o) => { try { ctx?.particles?.burst?.(k, p.clone ? p.clone() : p, o || {}); } catch (e) { /* */ } };

// stats (1..10) -> driving numbers
export function tuneFromStats(st) {
  return {
    top: TUNE.baseTop * (0.9 + st.speed * 0.02), accelTime: 3.9 - st.accel * 0.14, hand: 1 + (st.handling - 5) * 0.05,
    grip: 0.85 + st.grip * 0.03, weight: st.weight, turbo: 1 + (st.turbo - 5) * 0.06,
  };
}

// ================================================================== the body
export class KartBody {
  constructor(owner, ctx, o = {}) {
    this.owner = owner; this.ctx = ctx; this.pos = owner.pos; this.ai = !!o.ai;
    const st = o.stats || kartStats(o.body, o.wheels, o.kite, o.driver);
    this.setStats(st); this.cls = KART_CLASSES[o.cc] || KART_CLASSES.brisk; this.autoDrift = !!(o.autoDrift ?? this.cls.autoDrift); this.topMul = null;
    if (Number.isFinite(o.weight) && !o.stats) this.n.weight = o.weight;
    this.yaw = Number.isFinite(owner.yaw) ? owner.yaw : 0; this.camYaw = this.yaw;
    this.fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); this.up = new THREE.Vector3(0, 1, 0); this.quat = new THREE.Quaternion();
    this.speed = 0; this.lat = 0; this.v3 = new THREE.Vector3(); this.mode = 'free'; this.seg = -1; this.s = 0; this.u = 0; this.tv = -1;
    this.body = { pos: this.pos, vel: new THREE.Vector3(), radius: 0.8, height: 1.0, stepHeight: 0.45, grounded: false, owner };
    this.driftDir = 0; this.charge = 0; this.tier = 0; this.hopT = 0; this.airT = 0; this.airborne = false; this.groundT = 0;
    this.boostK = 0; this.boostT = 0; this.kickT = 0; this.hitKind = null; this.hitT = 0; this.hitCap = 1; this.invulnT = 0; this.stunT = 0;
    this.frozen = false; this.steerVis = 0; this.slipVis = 0; this.wallT = 0; this.vy = 0;
    this.trickT = 0; this.trickKind = null; this.trickDur = 0; this.trickArm = 0; this.trickPress = -9; this.tricked = false; this.flipVis = 0;
    this.gliding = false; this.kiteK = 0; this.lipFlags = 0; this.wheelie = 0; this.wheelieT = 0; this.autoT = 0;
    this.coins = 0; this.surface = SURFACES[0]; this.onMag = false; this.underwater = false; this.padCd = 0; this.ringCd = new Map();
    this.lastGood = null; this.safe = new SafeSpots(ctx, this.body.radius); this.home = this.pos.clone(); this.homeYaw = this.yaw; this.respawnZone = null;
    this.stuckT = 0; this.towHold = 0; this.crane = null; this.cannon = null; this.t = 0; this._sp = {}; this._f = {}; this.squash = 0;
    this.wheel = 0; this._hz = null; this._hzT = 0; this._zones = []; this._zT = 0; this._prevHop = false; this._prevTrick = false;
    ensureSystem(ctx);
  }
  get isKartBody() { return true; }
  get drifting() { return !!this.driftDir; } // Wave 4: franchise pieces read kart.drifting (black ice, teacup twister)
  setStats(st) { this.stats = st; this.n = tuneFromStats(st); this.traits = st.traits || {}; this.kite = st.kite || { sink: 1, speed: 1, turn: 1, dive: 1, updraft: 1 }; this.style = st.style || 'slide'; }
  get track() { const t = trackFor(this.ctx); t?.ensure(); return t; }
  get classMul() { return this.topMul ?? this.cls.scale ?? 1; }
  topBase(env) { return Number.isFinite(env?.top) ? env.top : this.n.top * this.classMul; }
  get boosting() { return this.boostT > 0; }
  // ---------------------------------------------------------------- race-facing
  boost(k, t, src = '') {
    if (this.hitKind === 'tumble' || this.hitKind === 'launch' || this.mode === 'crane') return false;
    if (this.hitKind === 'stuck' && src !== 'fizz') return false;
    if (src === 'start' && this.traits.startWindow) k *= 1.1;
    t *= this.traits.boostTime || 1;
    this.boostK = Math.max(this.boostT > 0 ? this.boostK : 0, k); this.boostT = Math.max(this.boostT, t); this.kickT = 0.15; this.onBoost?.(src);
    return true;
  }
  hitReact(kind) {
    const H = HITS[kind]; if (!H || this.mode === 'crane') return false;
    if (this.invulnT > 0 && kind !== 'bump' && kind !== 'wobble') return false;
    this.hitKind = kind; this.hitT = H.t; this.hitCap = H.cap; this.speed *= H.speedTo; this.lat *= H.speedTo;
    if (kind !== 'wobble' && kind !== 'bump') { this._dropDrift(); this.boostT = 0; this.invulnT = H.t + TUNE.invuln; this.coins = Math.max(0, this.coins - H.coins); }
    this.onHurt?.(kind, H.t);
    if (H.up) { if (this.mode === 'track' && !(this._flags() & (FLAG.STICK | FLAG.MAG))) this._takeoff(H.up); else if (this.mode === 'free') this.vy = H.up; }
    return true;
  }
  turnFrame(by) { this.fwd.applyAxisAngle(UPV, by); this.up.applyAxisAngle(UPV, by); this._orient(); } // the ground's own directions turned under it (play/gravity.js)
  jump(v) { if (this.mode === 'track') this._takeoff(v); else if (this.mode === 'free') { this.vy = Math.max(this.vy, v); this.v3.y = this.vy; } this.trickArm = TUNE.trickWindow * 2; }
  respawnAt(pos, yaw) {
    this._endCrane(); this.cannon = null; this.wheel = 0; this.autoT = 0;
    this.pos.copy(pos); this.speed = 0; this.lat = 0; this.vy = 0; this.v3.set(0, 0, 0); this.body.vel.set(0, 0, 0); this._dropDrift();
    this.hitKind = null; this.hitT = 0; this.hitCap = 1; this.invulnT = TUNE.invuln; this.gliding = false; this.trickT = 0; this.stuckT = 0;
    if (Number.isFinite(yaw)) { this.yaw = this.camYaw = yaw; this.fwd.set(Math.sin(yaw), 0, Math.cos(yaw)); }
    this.up.set(0, 1, 0); this.mode = 'free'; this.seg = -1; this._snapTrack(2.5, -2.5);
    this._orient();
  }
  // ---------------------------------------------------------------- helpers
  _dropDrift() { this.driftDir = 0; this.charge = 0; this.tier = 0; }
  _flags() { if (this.mode !== 'track') return 0; const T = this.track, seg = T?.segs[this.seg]; if (!seg) return 0; return T.frame(seg, this.s, this._f).flags; }
  _right(out) { return out.crossVectors(this.fwd, this.up).normalize(); }
  _projFwd(n) { const d = this.fwd.dot(n); this.fwd.addScaledVector(n, -d); if (this.fwd.lengthSq() < 1e-6) this.fwd.set(-n.z, 0, n.x).cross(n); this.fwd.normalize(); }
  _orient() {
    // full orientation from (fwd, up); camera heading held while upside down / vertical so the chase camera never flips
    const r = this._right(_a); const l = _b.copy(r).negate();
    _m.makeBasis(l, this.up, this.fwd); this.quat.setFromRotationMatrix(_m);
    const h = Math.hypot(this.fwd.x, this.fwd.z);
    if (this.up.y > 0.3 && h > 0.25) this.camYaw = Math.atan2(this.fwd.x, this.fwd.z);
    this.yaw = this.camYaw;
  }
  // try to put the kart onto the track (after a respawn / spawn / rebake)
  _snapTrack(maxH = 0.8, minH = -0.8, slack = 0.2) {
    const T = this.track; if (!T || !T.segs.length) return false;
    const loc = T.locate(A(this.pos), { maxH, minH, slack, fwd: A(this.fwd) }); if (!loc) return false;
    const sp = T.surfacePoint(loc.seg, loc.s, loc.u, 0, this._sp); if (sp.n[1] < 0.3 && !(sp.f.flags & (FLAG.STICK | FLAG.MAG))) return false;
    this.mode = 'track'; this.seg = loc.seg; this.s = loc.s; this.u = loc.u; this.tv = T.version; V(sp.pos, this.pos); V(sp.n, this.up); this._projFwd(this.up);
    this.airborne = false; this.vy = 0; return true;
  }
  // ---------------------------------------------------------------- step
  // the look of the road that covers the land here, if one does (terrain/roads.js)
  _carpet() { const R = this.ctx.worldRef?._roads; return R?.carpets.length ? R.kindAt([this.pos.x, this.pos.y, this.pos.z], [this.up.x, this.up.y, this.up.z]) : null; }
  step(dt, ctl, env = {}) {
    ctl = ctl || {}; this.t += dt; const b = this.body;
    if (this.mode === 'crane') { this._craneStep(dt); return; }
    if (this.mode === 'cannon') { this._cannonStep(dt); return; }
    // timers
    if (this.invulnT > 0) this.invulnT -= dt; if (this.stunT > 0) this.stunT -= dt; if (this.padCd > 0) this.padCd -= dt;
    if (this.hitT > 0) { this.hitT -= dt; if (this.hitT <= 0) { this.hitKind = null; this.hitCap = 1; } }
    if (this.boostT > 0) { this.boostT -= dt; if (this.boostT <= 0) this.boostK = 0; } if (this.kickT > 0) this.kickT -= dt; if (this.wallT > 0) this.wallT -= dt;
    if (this.hopT > 0) this.hopT -= dt; if (this.trickArm > 0) this.trickArm -= dt; if (this.squash > 0) this.squash -= dt;
    // a rebake (editor change, spawned piece) renumbers segments: find our place again
    const T = this.track;
    if (this.mode === 'track' && (!T || T.version !== this.tv || !T.segs[this.seg])) { this.mode = 'free'; this.seg = -1; this._snapTrack(1.2, -1.2); }
    if (this.frozen) { this.wheel = 0; this.speed = 0; this.lat = 0; this.v3.set(0, Math.min(0, this.v3.y), 0); if (this.mode === 'free') this._free(dt, 0, env, true); else this._orient(); return; }
    // inputs
    const hk = this.hitKind; const disabled = hk === 'spin' || hk === 'tumble' || hk === 'launch' || this.stunT > 0;
    let steer = clamp(ctl.steer || 0, -1, 1), thr = clamp(ctl.throttle || 0, 0, 1), brk = clamp(ctl.brake || 0, 0, 1);
    if (disabled) { steer = 0; thr = 0; brk = 0; }
    if (hk === 'wobble') steer = steer * 0.6 + Math.sin(this.t * 9) * 0.25;
    const hopEdge = !!ctl.hop && !this._prevHop; this._prevHop = !!ctl.hop; const trickEdge = !!ctl.trick && !this._prevTrick; this._prevTrick = !!ctl.trick;
    if (hopEdge || trickEdge) this.trickPress = this.t;
    // surface
    const surf = this.surface; const top0 = this.topBase(env);
    const boosting = this.boostT > 0;
    let top = top0 * (boosting ? 1 + this.boostK : 1);
    const offK = (this.traits.offroad ?? 1);
    if (!boosting && surf.top < 1) top *= 1 - (1 - surf.top) * offK;
    if (this.underwater && this.traits.water !== 0) top *= 0.85 + (this.traits.waterSpeed || 0);
    if (this.wheelie > 0.5) top *= 1.04;
    top *= this.hitCap;
    // throttle / brake (kart.md 3.1)
    const acc = (top0 / this.n.accelTime) * (surf.sticky ? 0.6 : 1); const air = this.airborne;
    if (!air || this.gliding) {
      if (thr > 0.05) {
        // Strong first gear and a smooth taper. If backing up, brake the
        // reverse motion first so a forward tap can get us out of a rail.
        const ratio = clamp(this.speed / Math.max(1, top0), 0, 1);
        const drive = this.speed < 0 ? 28 : acc * (1 + 1.12 * (1 - ratio) ** 2);
        this.speed = approach(this.speed, top * thr, (this.speed > top * thr ? acc * 1.35 : drive) * dt);
      }
      else if (brk > 0.05) this.speed = approach(this.speed, -6, (this.speed > 0 ? 28 : 10) * brk * dt);
      else this.speed = approach(this.speed, 0, (ctl.park ? 16 : 4.8) * dt); // parked (nobody aboard): hand brake on
      if (this.kickT > 0) this.speed = Math.min(top, this.speed + 60 * dt);
      if (this.speed > top + 0.01) this.speed = approach(this.speed, top, 14 * dt);
    }
    if (surf.cancelBoost && this.boostT > 0 && !air) { this.boostT = 0; this.boostK = 0; }
    // hop / drift (3.2). On the track the hop is a quick bounce that never leaves the surface (loops stay safe)
    const grounded = !air; const sp = Math.abs(this.speed);
    if (hopEdge && grounded && this.hopT <= 0 && !disabled) {
      this.hopT = 0.25 * (this.traits.hop ? 1 / this.traits.hop : 1);
      if (this.mode === 'free') { this.vy = TUNE.hopV * (this.traits.hop || 1); }
      if (surf.bounce && this.mode === 'track' && !(this._flags() & (FLAG.STICK | FLAG.MAG))) this._takeoff(TUNE.hopV * 2);
    }
    let wantDrift = !!ctl.drift || (this.cls.brakeDrift && brk > 0.3 && thr > 0.3);
    if (this.autoDrift && !this.ai && !ctl.drift) { if (Math.abs(steer) > 0.8 && sp > 11 && grounded) this.autoT += dt; else this.autoT = 0; if (this.autoT > 0.3 || (this.driftDir && Math.abs(steer) > 0.2)) wantDrift = true; }
    if (wantDrift && !disabled && this.speed > TUNE.minDrift && !this.driftDir && Math.abs(steer) > 0.25 && (grounded || this.hopT > 0) && !this.gliding) { this.driftDir = Math.sign(steer); this.charge = 0; this.tier = 0; this.wheelie = 0; }
    if (this.driftDir && (!wantDrift || this.speed < TUNE.minDrift - 1 || disabled)) {
      if (!disabled && this.tier > 0) { const B = TUNE.tierBoost[this.tier]; this.boost(B.k, B.t * this.n.turbo * (env.turboMul || 1), 'mt'); this.onMiniTurbo?.(this.tier); }
      this._dropDrift();
    }
    // steering (3.3): slide karts swing the tail out, carve bikes lean into tighter arcs
    const grip = this.traits.hover ? 0.8 : surf.id === 'ice' && this.traits.iceGrip ? this.n.grip : surf.grip * this.n.grip;
    const hand = this.n.hand; const carve = this.style === 'carve';
    steer = wheelInput(this, steer, dt, sp, this.ai || this.owner.aiControl || disabled || this.driftDir);
    let yawRate;
    if (this.driftDir) {
      const inward = steer * this.driftDir;
      yawRate = this.driftDir * (1.35 + (inward < 0 ? 1.00 : 0.75) * inward) * hand * (carve ? 1.12 : 1);
      this.charge += (0.5 + 1.0 * Math.max(0, inward)) * (surf.iceCharge || 1) * dt;
      const maxT = this.autoDrift ? 2 : 3; let t = this.charge >= TUNE.tiers[3] ? 3 : this.charge >= TUNE.tiers[2] ? 2 : this.charge >= TUNE.tiers[1] ? 1 : 0; t = Math.min(t, maxT);
      if (t > this.tier) { this.tier = t; this.onTier?.(t); }
      this.lat = damp(this.lat, -this.driftDir * sp * (carve ? 0.1 : 0.22), 0.2, dt);
    } else {
      yawRate = steer * (2.08 - 0.59 * clamp(sp / Math.max(1, top0), 0, 1)) * hand * clamp(sp / 3.8, 0, 1) * Math.sign(this.speed || 1) * (0.6 + 0.4 * Math.min(1, grip));
      this.lat = damp(this.lat, 0, 0.09 / Math.max(0.3, grip), dt);
    }
    // bikes: wheelie on a straight with the throttle held (small top-speed gain, cancelled by steering or a hit)
    if (carve && this.traits.bike && grounded && !this.driftDir && thr > 0.8 && Math.abs(steer) < 0.12 && sp > 8) { this.wheelieT += dt; if (this.wheelieT > 0.5) this.wheelie = Math.min(1, this.wheelie + dt * 3); }
    else { this.wheelieT = 0; this.wheelie = Math.max(0, this.wheelie - dt * 5); }
    this.steerVis = damp(this.steerVis, steer, 0.08, dt); this.slipVis = damp(this.slipVis, this.driftDir * (carve ? 0.18 : 0.42), 0.1, dt);
    // tricks (3.6): press Trick (or Hop) as you leave a lip, or any time in the air
    if (air && !this.tricked && !this.gliding && (trickEdge || hopEdge) && (this.trickArm > 0 || this.airT > 0.15)) this._startTrick(steer);
    if (this.trickT > 0) { this.trickT -= dt; this.flipVis = 1 - Math.max(0, this.trickT) / this.trickDur; }
    // move
    if (this.mode === 'track') this._trackStep(dt, yawRate, env, steer);
    else this._free(dt, yawRate, env, false, ctl, steer);
    if (this.airborne) this.airT += dt; else { this.airT = 0; this.groundT += dt; }
    // the world around the kart
    this._zonesStep(dt); this._hazardStep(dt);
    this._recoverStep(dt, ctl, thr);
    this._orient();
  }
  _startTrick(steer) {
    this.tricked = true; const air = this._airEstimate();
    this.trickKind = Math.abs(steer) > 0.5 ? (steer > 0 ? 'spinR' : 'spinL') : air >= TUNE.flipAir ? 'flip' : 'twirl';
    this.trickDur = this.trickKind === 'flip' ? 0.62 : 0.42; this.trickT = this.trickDur; this.flipVis = 0; this.onTrick?.(this.trickKind);
    sfx(this.ctx, 'whoosh', { pos: this.pos, pitch: 1.4, volume: 0.4 });
  }
  _airEstimate() { const vy = this.v3.y; const G = TUNE.G; return Math.max(0, (vy + Math.sqrt(Math.max(0, vy * vy + 2 * G * 1.0))) / G); }
  _land(n) {
    const wasAir = this.airT;
    this.airborne = false; this.vy = 0; this.squash = Math.min(0.18, 0.05 + wasAir * 0.1); this.onLand?.();
    if (this.tricked) { if (this.trickT > 0.05) { this.speed *= TUNE.fumble; this.onFumble?.(); } else this.boost(TUNE.trick.k, TUNE.trick.t, 'trick'); }
    this.tricked = false; this.trickT = 0; this.flipVis = 0; this.gliding = false; this.trickArm = 0; this.lipFlags = 0;
    if (wasAir > 0.5) sfx(this.ctx, 'land', { pos: this.pos, volume: 0.4 });
    void n;
  }
  // leave the surface with the current velocity (+ vUp along the surface normal)
  _takeoff(vUp = 0) {
    { const T = this.track, sg = T?.segs[this.seg]; this._lastSegs = sg ? new Set([sg.id, ...sg.next, ...(sg.gapNext || [])]) : null; } // landing prefers the road it left
    const r = this._right(_a); this.v3.copy(this.fwd).multiplyScalar(this.speed).addScaledVector(r, this.lat).addScaledVector(this.up, vUp + 0.2);
    this.mode = 'free'; this.airborne = true; this.body.grounded = false; this.vy = this.v3.y; this.seg = -1; this.airT = 0; this.groundT = 0;
    this.pos.addScaledVector(this.up, 0.12); // clear the deck colliders' rounded top so moveBody starts free
    this.launchSpeed = this.lipFlags & (FLAG.TRICK | FLAG.KITE) ? Math.abs(this.speed) : 0;
    if (this.lipFlags & FLAG.TRICK) { this.trickArm = TUNE.trickWindow; if (this.t - this.trickPress < TUNE.trickWindow) this._startTrick(0); }
    if (this.lipFlags & FLAG.KITE) this._openKite();
  }
  _openKite() { if (this.gliding) return; this.gliding = true; this.tricked = this.tricked && this.trickT > 0; sfx(this.ctx, 'whoosh', { pos: this.pos, pitch: 0.8 }); }
  // ---------------------------------------------------------------- track mode (surface coordinates)
  _trackStep(dt, yawRate, env, steer) {
    const T = this.track; let seg = T.segs[this.seg]; const G = TUNE.G;
    let sp = T.surfacePoint(seg, this.s, this.u, 0, this._sp); const f = sp.f; const flags = f.flags;
    const stick = (flags & FLAG.STICK) !== 0, mag = (flags & FLAG.MAG) !== 0, hold = T.holdAt(seg, this.s, this.owner);
    V(sp.n, this.up); this._projFwd(this.up);
    // bank assist: a banked (or stuck) corner turns the kart with the road
    const Tv = V(f.T, _c);
    // The baked axes are interpolated separately. Rebuild an orthogonal
    // pair to avoid integrating a tiny skew a thousand times in a spiral.
    if (mag) Tv.addScaledVector(this.up, -Tv.dot(this.up)).normalize();
    const fT = this.fwd.dot(Tv);
    const metric = Math.max(0.3, 1 - f.kg * sp.l - f.kn * sp.y);
    let assist = 0;
    if (!mag && Math.abs(f.kg) > 1e-4 && fT > 0.3) {
      const lh = _a.set(Tv.z, 0, -Tv.x); const lhl = lh.length(); let k = 0;
      if (stick) k = 1; else if (lhl > 0.1) { lh.multiplyScalar(1 / lhl); const bank = V(f.U, _b).dot(lh) * Math.sign(f.kg); k = clamp(bank / 0.42, 0, 1); }
      assist = (f.kg / metric) * this.speed * fT * k * 0.92;
    }
    this.fwd.applyAxisAngle(this.up, (-yawRate * (this.gliding ? 0 : 1) + assist) * dt).normalize();
    // gravity along the surface (on stuck sections mostly cancelled: the kart is held to the road)
    const r = this._right(_a);
    const gk = mag ? 0 : hold ? 1 - hold : stick ? 0.35 : 1;
    this.speed += -G * this.fwd.y * gk * dt;
    if (!stick && !mag) this.lat += -G * r.y * 0.6 * dt;
    // leaving the surface: normal force = curvature * v^2 + gravity into the surface
    const v2 = this.speed * this.speed + this.lat * this.lat; const eU = mag ? _b.crossVectors(this.up, Tv) : V(sp.eU, _b);
    const headingT = this.fwd.dot(Tv), fU = this.fwd.dot(eU); const kAlong = ((f.kn * sp.dl - f.kg * sp.dy) / metric) * fT * fT + (sp.k || 0) * fU * fU;
    const N = kAlong * v2 + G * this.up.y;
    const minV = seg.minSpeed ?? 9;
    if (!mag && !hold) {
      if (N < -2 && !(stick && Math.abs(this.speed) > minV)) { this.lipFlags = flags; this._takeoff(0); this._free(dt, 0, env, false); return; }
      if (stick && this.up.y < 0.3 && Math.abs(this.speed) < minV * 0.8) { this.lipFlags = 0; this._takeoff(0); this._free(dt, 0, env, false); return; }
    }
    // skim strip: too slow and the kart sinks through the water film
    if ((flags & FLAG.SKIM) && seg.skimSpeed && Math.abs(this.speed) < seg.skimSpeed) { this._noLand = { set: new Set([seg.id]), until: this.t + 0.6 }; this.lipFlags = 0; this._takeoff(-1); this.pos.addScaledVector(this.up, -0.4); this._free(dt, 0, env, false); return; }
    // move in (s, u)
    let ds = 0, du = 0;
    const vx = this.fwd.x * this.speed + r.x * this.lat, vy = this.fwd.y * this.speed + r.y * this.lat, vz = this.fwd.z * this.speed + r.z * this.lat;
    ds = (vx * Tv.x + vy * Tv.y + vz * Tv.z) * dt / metric; du = (vx * eU.x + vy * eU.y + vz * eU.z) * dt;
    // conveyors / currents / patches
    const patch = T.patchAt(seg.id, this.s, this.u);
    if (patch?.speed && SURFACES[patch.surf]?.conveyor) ds += patch.speed * dt;
    if ((flags & FLAG.CURRENT) && seg.current) ds += seg.current * dt;
    if (this._push) { ds += this._push.dot(Tv) * dt; du += this._push.dot(eU) * dt; this._push = null; }
    const lipBits = flags & (FLAG.TRICK | FLAG.KITE); const s0 = this.s;
    this.s += ds; this.u += du; let launched = false;
    // a kicker lip: leaving the flagged run-up at speed launches the kart along the ramp
    if (lipBits && ds > 0 && this.s <= seg.len && !(T.frame(seg, this.s, this._f).flags & lipBits) && Math.abs(this.speed) > 4) {
      // launch FROM the lip along its own pitch (the last flagged sample: an exact ramp tangent; frames past it belong to the drop
      // behind the kicker, inside the ramp's colliders), keeping the kart's heading across the road
      const fl = T.frame(seg, s0, this._f).flags;
      let li = Math.min(seg.n - 1, T.frame(seg, s0, {}).i); while (li > 0 && !(seg.flags[li] & lipBits)) li--; while (li + 1 < seg.n && (seg.flags[li + 1] & lipBits)) li++;
      this.s = Math.min(this.s, seg.len, seg.S[li]); sp = T.surfacePoint(seg, this.s, this.u, 0, this._sp); V(sp.pos, this.pos);
      const tl = V(seg.T[li], _d); const hx = this.fwd.x, hz = this.fwd.z, hl = Math.hypot(hx, hz);
      if (hl > 0.2 && tl.y > -0.2) { const cp = Math.sqrt(Math.max(0, 1 - tl.y * tl.y)); this.fwd.set((hx / hl) * cp, tl.y, (hz / hl) * cp).normalize(); this.up.set(0, 1, 0); this._projFwd(this.up); this.fwd.set((hx / hl) * cp, tl.y, (hz / hl) * cp).normalize(); }
      this.lipFlags = fl; this._takeoff(0); this._noLand = { set: new Set([seg.id]), until: this.t + 0.2 }; this._free(dt * 0.5, 0, env, false); return; // no instant re-landing on the lip itself
    }
    // segment ends
    for (let guard = 0; guard < 4; guard++) {
      if (this.s > seg.len) {
        const tr = T.transition(seg.id, 'end', A(this.pos), this.owner);
        if (!tr) { const over = this.s - seg.len; this.s = seg.len; sp = T.surfacePoint(seg, this.s, this.u, 0, this._sp); V(sp.pos, this.pos); this.lipFlags = sp.f.flags | this._lipNear(seg); this._takeoff(0); this.pos.addScaledVector(this.fwd, over); launched = true; break; }
        const over = this.s - seg.len; const nseg = T.segs[tr.seg];
        this.u = this._uOn(nseg, tr.s, this.pos); seg = nseg; this.seg = nseg.id; this.s = tr.s + over;
      } else if (this.s < 0) {
        const tr = T.transition(seg.id, 'start', A(this.pos), this.owner);
        if (!tr) { this.s = 0; this.lipFlags = 0; this._takeoff(0); launched = true; break; }
        const over = this.s; const nseg = T.segs[tr.seg]; this.u = this._uOn(nseg, tr.s, this.pos); seg = nseg; this.seg = nseg.id; this.s = tr.s + over;
      } else break;
    }
    if (launched) { this._free(dt * 0.5, 0, env, false); return; }
    // edges
    // Magnetic roads carry our steering angle through the *exact* change
    // in surface frame. Curvature integration alone accumulates lateral
    // error on vertical spirals and fails on a roll plus a tight yaw.
    if (mag) {
      const next = T.surfacePoint(seg, this.s, this.u, 0, this._sp);
      V(next.n, this.up);
      V(next.T, this.fwd);
      this._projFwd(this.up);
      const across = _b.crossVectors(this.up, this.fwd);
      this.fwd.multiplyScalar(headingT).addScaledVector(across, fU).normalize();
    }
    const i = T.frame(seg, this.s, this._f).i; const xp = T.xp(seg, i, this.s);
    if (xp.kind === 'flat') {
      const er = T.edgeRange(seg, i);
      if (this.u > er.left || this.u < -er.right) {
        const side = this.u > 0 ? 1 : -1; const kind = T.edgeAt(seg, this.s, side); const lim = side > 0 ? er.left : er.right;
        if (WALLISH.has(kind)) { this.u = side * lim; this._wallHit(V(T.surfacePoint(seg, this.s, this.u, 0, this._sp).eU, _c).multiplyScalar(-side), kind === 'bumper'); }
        else { sp = T.surfacePoint(seg, this.s, side * lim, 0, this._sp); V(sp.pos, this.pos); this.lipFlags = 0; this._takeoff(0); this.v3.addScaledVector(V(sp.eU, _c), side * 1.5); this._free(dt * 0.5, 0, env, false); return; }
      }
    } else if (xp.wrap) { const P = 2 * xp.umax; this.u = ((((this.u + xp.umax) % P) + P) % P) - xp.umax; }
    else if (this.u > xp.left || this.u < -xp.right) {
      const side = Math.sign(this.u); this.u = side > 0 ? xp.left : -xp.right; sp = T.surfacePoint(seg, this.s, this.u, 0, this._sp); V(sp.pos, this.pos); V(sp.n, this.up);
      if (seg.edgeL === 'open' || seg.edgeL === 'ghost') { this.lipFlags = 0; this._takeoff(0.5); this._free(dt * 0.5, 0, env, false); return; }
      this._wallHit(V(sp.eU, _c).multiplyScalar(-side), false);
    }
    // re-seat on the surface
    sp = T.surfacePoint(seg, this.s, this.u, 0, this._sp); V(sp.pos, this.pos); V(sp.n, this.up); this._projFwd(this.up);
    this.airborne = false; this.body.grounded = true; this.lipFlags = sp.f.flags;
    // surface under the wheels
    const si = T.surfaceAt(seg, this.s, this.u); this.surface = SURFACES[si] || SURFACES[0];
    this.onMag = !!(sp.f.flags & FLAG.MAG) || this.surface.id === 'mag';
    this.underwater = !!(sp.f.flags & FLAG.WATER);
    if ((this.surface.pad || (sp.f.flags & FLAG.BOOST)) && this.padCd <= 0) { this.boost(TUNE.pad.k, TUNE.pad.t, 'pad'); this.padCd = 0.6; sfx(this.ctx, 'whoosh', { pos: this.pos, pitch: 1.2 }); }
    if (this.surface.strip || (sp.f.flags & FLAG.STRIP)) this.boost(TUNE.strip.k, TUNE.strip.t, 'strip');
    if (this.surface.bounce && this.groundT > 0.35 && !(sp.f.flags & (FLAG.STICK | FLAG.MAG)) && Math.abs(this.speed) > 4) { this.groundT = 0; this.lipFlags = FLAG.TRICK; this._takeoff(TUNE.hopV * 1.6); return; }
    // obstacles standing on the road (tyre walls, crates, hazards' posts, breakable walls)
    this._obstacles();
    // remember the last safe place on the main track for the crane
    if (!(sp.f.flags & (FLAG.NORESPAWN | FLAG.WATER | FLAG.SKIM | FLAG.STICK)) && this.up.y > 0.85 && this.groundT > 0.3) {
      this.lastGood = this.lastGood || {}; this.lastGood.seg = seg.id; this.lastGood.s = this.s; this.lastGood.u = this.u; this.lastGood.v = T.version;
    }
    void steer;
  }
  _lipNear(seg) { let f = 0; const n = seg.n; for (let k = Math.max(0, n - 4); k < n; k++) f |= seg.flags[k]; return f & (FLAG.TRICK | FLAG.KITE); }
  // lateral position of a world point on segment seg at arc s
  _uOn(seg, s, pos) { const T = this.track; const f = T.frame(seg, s, {}); const d = [pos.x - f.P[0], pos.y - f.P[1], pos.z - f.P[2]]; const l = d[0] * f.L[0] + d[1] * f.L[1] + d[2] * f.L[2]; const x = T.xp(seg, f.i, s); if (x.kind === 'flat' || x.side && Math.sign(l) !== x.side) return l; const y = d[0] * f.U[0] + d[1] * f.U[1] + d[2] * f.U[2]; if (x.kind === 'tube') return x.r * Math.atan2(l, x.r - y); return Math.abs(l) <= x.f ? l : Math.sign(l) * (x.f + x.r * clamp(Math.atan2(Math.abs(l) - x.f, x.r - y), 0, x.phi)); }
  // wall / bumper response. wn = unit normal pointing back onto the road (world)
  _wallHit(wn, bouncy) {
    const r = this._right(_a); const vx = this.fwd.x * this.speed + r.x * this.lat, vy = this.fwd.y * this.speed + r.y * this.lat, vz = this.fwd.z * this.speed + r.z * this.lat;
    const into = vx * wn.x + vy * wn.y + vz * wn.z; if (into >= 0) return;
    const head = -this.fwd.dot(wn); const sp = Math.abs(this.speed);
    if (bouncy) { // soft bumpers throw the kart back
      const nv = _d.set(vx - 1.8 * into * wn.x, vy - 1.8 * into * wn.y, vz - 1.8 * into * wn.z); this.speed = nv.dot(this.fwd) * 0.9; this.lat = nv.dot(r);
      if (this.wallT <= 0) { this.onWall?.(false); sfx(this.ctx, 'boing', { pos: this.pos, volume: 0.4 }); } this.wallT = 0.2; return;
    }
    if (head > TUNE.headOn && sp > 6 && this.wallT <= 0) { // head-on: stop, short stun
      this.speed *= TUNE.headOnKeep; this.lat = 0; this.stunT = TUNE.stun; this.wallT = 0.3; this._dropDrift(); this.onWall?.(true);
      sfx(this.ctx, 'kick', { pos: this.pos, pitch: 0.6 }); try { if (!this.ai) this.ctx.camera?.shake?.(0.2, 160); } catch (e) { /* */ }
      return;
    }
    // glancing: scrape along it, losing speed, nose eased off the wall
    this.lat -= into * (r.x * wn.x + r.y * wn.y + r.z * wn.z) * 1.0;
    const latInto = this.lat * (r.x * wn.x + r.y * wn.y + r.z * wn.z); if (latInto < 0) this.lat = 0;
    if (this.fwd.dot(wn) < 0) { const ang = Math.min(0.06, -this.fwd.dot(wn) * 0.25); const sgn = Math.sign(r.dot(wn)) || 1; this.fwd.applyAxisAngle(this.up, -sgn * ang).normalize(); }
    this.speed *= Math.pow(TUNE.scrape, 1 / 60);
    if (this.driftDir && head > 0.3) this._dropDrift();
    if (this.wallT <= 0) this.onWall?.(false); this.wallT = 0.15;
  }
  // solid colliders near the kart while it drives on the track (track pieces themselves are skipped)
  _obstacles() {
    const w = this.ctx.world; if (!w?.overlapSphere) return;
    const c = _c.copy(this.pos).addScaledVector(this.up, 0.7); const R = 0.8;
    const road = this.track?.segs?.[this.seg]?.owner; // (no road is a wall to who drives on one, and its own barriers are the edge of the track already)
    let list; try { list = w.overlapSphere(c, R, MASK.SOLID, { filter: (col) => col.solid !== false && !col.flags?.water && col.owner !== this.owner && !col.flags?.kartBoard && !col.flags?.road && !(col.flags?.rail && col.owner === road) && !(this.ai && col.owner?.def?.kartRail) && !col.owner?.isKartTrackPiece && !(col.owner?.kartPiece && col.owner?.def?.kartTrack) }); } catch (e) { return; }
    for (const col of list || []) {
      if (typeof col.sdf !== 'function') continue; const o = col.owner;
      if (o?.def?.id === 'kt_breakable_wall' && (this.boostT > 0 || this.traits.crush)) { try { o.setBroken(true); } catch (e) { /* */ } continue; }
      if (o?.isKart || o?.isRival) continue; // karts bump each other in the kart system
      if (this.up.y > 0.8 && (col.minY > c.y - 0.2 || col.maxY < this.pos.y + 0.25)) continue; // overhead (road dipping under a slab) or underfoot
      if (Number.isFinite(col.minX) && this.pos.x > col.minX && this.pos.x < col.maxX && this.pos.z > col.minZ && this.pos.z < col.maxZ && this.pos.y > col.minY - 0.05 && this.pos.y < col.maxY - 0.05 && col.sdf(this.pos.x, this.pos.y, this.pos.z) < 0.3) continue; // the road runs through it (dips into a slab / terrain)
      const e = 0.05; const d0 = col.sdf(c.x, c.y, c.z); if (!(d0 < R) || d0 <= 0.02) continue; // embedded (road dipping into a slab / terrain): not a wall
      const g = _d.set(col.sdf(c.x + e, c.y, c.z) - col.sdf(c.x - e, c.y, c.z), col.sdf(c.x, c.y + e, c.z) - col.sdf(c.x, c.y - e, c.z), col.sdf(c.x, c.y, c.z + e) - col.sdf(c.x, c.y, c.z - e));
      if (g.lengthSq() < 1e-10) continue; g.normalize(); if (Math.abs(g.dot(this.up)) > 0.45) continue; // floors and ceilings
      g.addScaledVector(this.up, -g.dot(this.up)); if (g.lengthSq() < 1e-6) continue; g.normalize();
      const pen = Math.min(0.4, R - d0); this._push = (this._push || new THREE.Vector3()).addScaledVector(g, pen * 60);
      this._wallHit(g.clone(), !!col.flags?.bouncy);
    }
  }
  // ---------------------------------------------------------------- free mode (world colliders, air, gliding)
  _terrainHeading() {
    // Preserve the driver's XZ bearing while scaling travel to metres of
    // road, and keep the chassis basis orthogonal on diagonal grades.
    const f = this.fwd, n = this.up;
    if (Math.hypot(f.x, f.z) < 1e-5) f.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    f.y = -(f.x * n.x + f.z * n.z) / Math.max(0.1, n.y);
    f.normalize();
  }
  _free(dt, yawRate, env, frozen = false, ctl = null, steer = 0) {
    const b = this.body, G = TUNE.G, w = this.ctx.world;
    if (!this.airborne && !b.grounded && this.groundT > 0.1 && !this.afloat) this.airborne = true;
    const air = this.airborne;
    if (!air) {
      // driving on ordinary ground
      this.fwd.y = 0; if (this.fwd.lengthSq() < 1e-6) this.fwd.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); this.fwd.normalize();
      this.fwd.applyAxisAngle(UPV, -yawRate * dt).normalize();
      this._terrainHeading();
      const r = this._right(_a);
      this.vy -= G * dt * (this.underwater ? 0.45 : 1);
      b.vel.set(this.fwd.x * this.speed + r.x * this.lat, this.vy, this.fwd.z * this.speed + r.z * this.lat);
    } else {
      // air: ballistic, a little steering; the kite glides
      const hv = _b.set(this.v3.x, 0, this.v3.z); const hs = hv.length();
      if (this.gliding) {
        const K = this.kite, tr = this.traits; const pitch = ctl ? clamp((ctl.throttle || 0) - (ctl.brake || 0), -1, 1) : 0;
        const turn = 1.25 * (K.turn || 1) * (tr.kiteTurn || 1) * (ctl ? clamp(ctl.steer || 0, -1, 1) : steer);
        this.fwd.set(hs > 0.5 ? hv.x / hs : this.fwd.x, 0, hs > 0.5 ? hv.z / hs : this.fwd.z).normalize().applyAxisAngle(UPV, -turn * dt);
        const want = this.topBase(env) * 0.92 * (K.speed || 1) + Math.max(0, pitch) * 4 * (K.dive || 1);
        const nh = approach(hs, want, (hs < want ? 5 : 3) * dt);
        const sink = -3.2 * (K.sink || 1) * (tr.kiteSink || 1) - Math.max(0, pitch) * 5 * (K.dive || 1) + Math.max(0, -pitch) * 1.4;
        this.v3.set(this.fwd.x * nh, approach(this.v3.y, sink, 18 * dt), this.fwd.z * nh);
        this.speed = nh; this.kiteK = Math.min(1, this.kiteK + dt * 4);
      } else {
        if (hs > 1) { hv.applyAxisAngle(UPV, -yawRate * 0.35 * dt); this.v3.x = hv.x; this.v3.z = hv.z; }
        this.fwd.applyAxisAngle(UPV, -yawRate * 0.55 * dt);
        this.v3.y -= G * dt * (this.underwater ? 0.45 : 1);
        this.speed = this.v3.x * this.fwd.x + this.v3.z * this.fwd.z;
      }
      // level out in the air
      this.up.lerp(UPV, 1 - Math.exp(-dt * 3)).normalize(); this._projFwd(this.up);
      b.vel.copy(this.v3);
    }
    if(!air&&b.groundCollider?.flags?.makerFloor==='moving belt'){
      const cv=b.groundCollider.conveyorWorld;
      if(cv){b.vel.x+=cv[0];b.vel.z+=cv[1]}
    }
    if (frozen) { b.vel.x = 0; b.vel.z = 0; }
    if (w?.moveBody) { try { w.moveBody(b, dt); } catch (e) { this.pos.addScaledVector(b.vel, dt); } } else this.pos.addScaledVector(b.vel, dt);
    if (!Number.isFinite(this.pos.x + this.pos.y + this.pos.z)) { this.safe.toHere(this.home, this.pos); b.vel.set(0, 0, 0); this.v3.set(0, 0, 0); }
    // back onto the track?
    const T = this.track;
    if (T && T.segs.length) {
      const vdown = Math.max(0, -(b.vel.y)) * dt;
      const ex = this._noLand && this._noLand.until > this.t ? this._noLand.set : null;
      const hv = Math.hypot(b.vel.x, b.vel.z); const head = hv > 2 ? [b.vel.x / hv, 0, b.vel.z / hv] : A(this.fwd);
      const loc = T.locate(A(this.pos), { maxH: air ? 0.35 : 0.6, minH: -(0.9 + vdown * 2), slack: 0.05, exclude: ex, fwd: head, prefer: this._lastSegs });
      if (loc) {
        const sp = T.surfacePoint(loc.seg, loc.s, loc.u, 0, this._sp); const n = V(sp.n, _c);
        const fl = sp.f.flags; const ok = n.y > 0.35 || (fl & (FLAG.STICK | FLAG.MAG));
        const vn = b.vel.dot(n);
        if (ok && (!air || vn < -0.2 || (this.airT > 0.15 && vn < 0.5))) {
          const vel = _d.copy(b.vel); this.mode = 'track'; this.seg = loc.seg; this.s = loc.s; this.u = loc.u; this.tv = T.version;
          V(sp.pos, this.pos); this.up.copy(n);
          if (air) { const h = vel.clone().addScaledVector(n, -vn); if (h.lengthSq() > 4) { this.fwd.copy(h).normalize(); } }
          this._projFwd(this.up); const r = this._right(_a); this.speed = vel.dot(this.fwd); this.lat = clamp(vel.dot(r), -8, 8) * 0.5;
          if (air && this.launchSpeed && this.speed > 0) this.speed = Math.max(this.speed, this.launchSpeed * 0.95); this.launchSpeed = 0;
          if (air) this._land(n); this.airborne = false; this.vy = 0; return;
        }
      }
    }
    // ground contact
    if (b.grounded) {
      if (air) { this.speed = b.vel.x * this.fwd.x + b.vel.z * this.fwd.z; this._land(b.groundNormal); }
      this.airborne = false; this.vy = 0;
      const gn = b.groundNormal;
      this.up.copy(gn?.y > 0.1 ? gn : UPV).normalize();
      this._terrainHeading();
      const f=b.groundCollider?.flags;
      const road=f?.kartGrip||(f?.makerFloor==='ice'?'ice':null)||f?.road||this._carpet();
      this.surface=SURFACES[SURF[road]] || (this.ctx.worldRef?._roads?.carpets.length ? SURFACES[SURF.grass] : null) || (T && T.segs.length ? SURFACES[SURF.grass] : SURFACES[0]);
      if(!frozen&&f?.makerFloor==='spring')this.jump(f.bouncy);
      if (b.platformVel?.lengthSq() > 1e-6) this.safe.moves(b.groundCollider); if (b.groundNormal?.y > 0.9) this.safe.note(this.pos, this.fwd, dt, b.groundCollider);
      this.v3.copy(b.vel);
    } else if (!air && !this.afloat) {
      if (this.vy < -3 || this.groundT > 0.12) { this.airborne = true; this.v3.copy(b.vel); this.airT = 0; }
    } else this.v3.copy(b.vel);
    // walls
    if (!this.airborne && b.wallNormal && (b.wallNormal.x || b.wallNormal.z) && Math.abs(this.speed) > 3) {
      const wn = _c.set(b.wallNormal.x, 0, b.wallNormal.z).normalize(); const dot = this.fwd.x * wn.x + this.fwd.z * wn.z;
      if (dot < -TUNE.headOn && this.wallT <= 0) { this.speed *= TUNE.headOnKeep; this.stunT = TUNE.stun; this.wallT = 0.3; this._dropDrift(); this.onWall?.(true); sfx(this.ctx, 'kick', { pos: this.pos, pitch: 0.6 }); }
      else { this.speed *= Math.pow(TUNE.scrape, dt * 6); if (this.wallT <= 0) this.onWall?.(false); this.wallT = 0.15; if (this.driftDir && dot < -0.3) this._dropDrift(); }
    }
    // water: shallow is fine, deep water outside an underwater track sinks the kart (the crane fishes it out)
    let wa = null; try { wa = w?.waterAt?.(_d.set(this.pos.x, this.pos.y + 0.3, this.pos.z), 0); } catch (e) { wa = null; }
    this.afloat = false;
    if (wa && Number.isFinite(wa.surfaceY) && wa.surfaceY - this.pos.y > 0.25) {
      // deep water outside an underwater piece: the toy kart floats and paddles slowly (on a track the crane fishes it out)
      if (T && T.segs.length) { this._wetT = (this._wetT || 0) - dt; if (this._wetT <= 0) { this._wetT = 0.25; this._trackWater = T.inTrackWater(A(this.pos)); } } else this._trackWater = false;
      if (!this._trackWater) {
        this.afloat = true; const fy = wa.surfaceY - 0.25;
        this.pos.y = Math.min(fy, this.pos.y + Math.max(0.05, (fy - this.pos.y) * Math.min(1, dt * 6)));
        if (this.pos.y > fy - 0.05) { this.vy = Math.max(0, this.vy) * 0.3; if (this.airborne) { this.airborne = false; this.speed = this.v3.x * this.fwd.x + this.v3.z * this.fwd.z; } this.v3.y = 0; }
        this.speed = clamp(this.speed, -3, Math.max(4, this.topBase ? this.topBase(null) * 0.35 : 6));
        this.up.lerp(UPV, 1 - Math.exp(-dt * 4)).normalize(); this._projFwd(this.up);
      }
    }
    this.underwater = !this.afloat && !!(wa && wa.surfaceY - this.pos.y > 1.2);
    this.onMag = false;
  }
  // ---------------------------------------------------------------- zones (prop pieces) and hazards
  _zonesStep(dt) {
    const T = this.track; if (!T || !T.zones.length) return;
    this._zT -= dt; if (this._zT <= 0) { this._zT = 0.2; this._zones = T.zonesNear(A(this.pos), 6 + Math.abs(this.speed) * 0.2); }
    const p = A(this.pos);
    for (const z of this._zones) {
      const l = T.inZone(z, p, 0.2); if (!l) continue;
      const cd = this.ringCd.get(z) || 0; if (cd > this.t) continue;
      switch (z.kind) {
        case 'bumper': { const w = T.zoneWorld(z); const d = _c.set(this.pos.x - w.center[0], 0, this.pos.z - w.center[2]); if (d.lengthSq() < 1e-6) d.set(1, 0, 0); d.normalize(); this._kick(d, 9); this.hitReact('bump'); this.ringCd.set(z, this.t + 0.3); sfx(this.ctx, 'boing', { pos: this.pos }); break; }
        case 'spinner': if (this.hitReact('spin')) this.ringCd.set(z, this.t + 1); break;
        case 'updraft': {
          const lift = (z.lift || 26) * (this.kite.updraft || 1);
          if (this.mode === 'track' && !(this._flags() & (FLAG.STICK | FLAG.MAG))) { this.lipFlags = FLAG.KITE; this._takeoff(6); }
          else if (this.mode === 'free') { if (!this.airborne) { this.vy = 8; this.v3.y = 8; this.airborne = true; } if (!this.gliding) this._openKite(); this.v3.y = Math.min(14, this.v3.y + lift * dt * 1.5); }
          break;
        }
        case 'windRing': this.boost(TUNE.ring.k, TUNE.ring.t, 'ring'); if (this.airborne) this._openKite(); this.ringCd.set(z, this.t + 1); sfx(this.ctx, 'ring', { pos: this.pos }); break;
        case 'cannon': this._fireCannon(z); this.ringCd.set(z, this.t + 1.5); return;
        case 'bounce': {
          if (this.mode === 'track' && !(this._flags() & (FLAG.STICK | FLAG.MAG))) { this.lipFlags = FLAG.TRICK; this._takeoff(z.vy || 16); }
          else if (this.mode === 'free') { this.airborne = true; this.v3.y = z.vy || 16; this.trickArm = TUNE.trickWindow * 2; }
          this.ringCd.set(z, this.t + 0.5); sfx(this.ctx, 'boing', { pos: this.pos }); break;
        }
        case 'whirl': { const w = T.zoneWorld(z); const d = _c.set(w.center[0] - this.pos.x, 0, w.center[2] - this.pos.z); const dist = d.length(); if (dist > 0.3) { d.multiplyScalar(1 / dist); const sw = _d.set(-d.z, 0, d.x); this._push = (this._push || new THREE.Vector3()).addScaledVector(d, (z.pull || 6) * 0.6).addScaledVector(sw, (z.pull || 6)); } break; }
        case 'lift': { // bubble column: carries the kart up while it drifts through slowly
          if (this.mode === 'track') { this.lipFlags = 0; this._takeoff(z.vy || 9); }
          if (this.mode === 'free') { this.v3.y = Math.max(this.v3.y, z.vy || 9); this.airborne = true; const h = Math.hypot(this.v3.x, this.v3.z), cap = l.y < z.size[1] - 2 ? 2.5 : z.push || 6; if (h > cap) { this.v3.x *= cap / h; this.v3.z *= cap / h; } }
          if (Math.random() < 0.2) burst(this.ctx, 'bubble', this.pos, { count: 1 });
          break;
        }
        case 'breakable': if (this.boostT > 0 || this.traits.crush) { try { z.entity?.setBroken?.(true); } catch (e) { /* */ } this.ringCd.set(z, this.t + 1); } break;
        case 'toll': if (this.coins >= (z.coins || 5)) { this.coins -= z.coins || 5; try { z.entity?.openToll?.(); } catch (e) { /* */ } this.boost(TUNE.ring.k, TUNE.ring.t, 'toll'); sfx(this.ctx, 'coin', { pos: this.pos }); } this.ringCd.set(z, this.t + 3); break;
        case 'respawn': this.respawnZone = z; this.ringCd.set(z, this.t + 1); break;
        default: break;
      }
    }
  }
  _kick(dir, v) { if (this.mode === 'track') { this._push = (this._push || new THREE.Vector3()).addScaledVector(dir, v * 8); const r = this._right(_a); this.lat += dir.dot(r) * v; this.speed += dir.dot(this.fwd) * v * 0.5; } else { this.v3.addScaledVector(dir, v); this.lat += dir.dot(_a.set(-this.fwd.z, 0, this.fwd.x)) * v; } }
  _hazardStep(dt) {
    this._hzT -= dt;
    if (this._hzT <= 0 || !this._hz) {
      this._hzT = 1; const ents = this.ctx.worldRef?._liveEntities?.() || this.ctx.worldRef?.entities || this.ctx.entities || [];
      this._hz = []; for (const e of ents) if (e && e !== this.owner && typeof e.kartHit === 'function' && e.alive !== false && (e.def?.hazard || e.def?.kartHazard)) this._hz.push(e); // kartHazard: retro rigs (fern / fold pieces had no def.hazard and never hit a kart)
    }
    if (!this._hz.length || this.invulnT > 0) return;
    for (const e of this._hz) {
      if(e.alive===false||e.inactive)continue;
      const dx = this.pos.x - e.pos.x, dz = this.pos.z - e.pos.z, reach=hazardRange(e,20); if (dx * dx + dz * dz > reach*reach) continue;
      const c = Math.cos(e.yaw || 0), s = Math.sin(e.yaw || 0);
      const l = { x: dx * c - dz * s, y: this.pos.y - e.pos.y, z: dx * s + dz * c };
      let r = null; try { r = e.kartHit(l, this); } catch (err) { r = null; }
      if (!r) continue;
      if (typeof r === 'object' && r.launch) { if (this.mode === 'track' && !(this._flags() & (FLAG.STICK | FLAG.MAG))) { this.lipFlags = FLAG.TRICK; this._takeoff(r.launch); } else if (this.mode === 'free') { this.v3.y = r.launch; this.airborne = true; } continue; }
      this.hitReact(this.traits.crush && r !== 'squash' ? 'wobble' : r);
    }
  }
  // ---------------------------------------------------------------- cannon (kart.md 2.6)
  _fireCannon(z) {
    const T = this.track; const w = T.zoneWorld(z); const t = z.target || [0, 0, 60];
    const to = new THREE.Vector3(w.center[0] + t[0] * w.c + t[2] * w.s, w.center[1] + t[1], w.center[2] - t[0] * w.s + t[2] * w.c);
    const from = this.pos.clone(); const dur = Math.max(0.6, z.flight || 2.4);
    this.cannon = { from, to, t: 0, dur, h: Math.max(6, from.distanceTo(to) * 0.22) }; this.mode = 'cannon'; this.airborne = true; this.gliding = false; this._dropDrift();
    sfx(this.ctx, 'boom', { pos: this.pos }); burst(this.ctx, 'poof', this.pos, { count: 14 });
  }
  _cannonAt(q, out) { const c = this.cannon; out.lerpVectors(c.from, c.to, q); out.y += 4 * c.h * q * (1 - q); return out; }
  _cannonStep(dt) {
    const c = this.cannon; c.t += dt; const q = Math.min(1, c.t / c.dur);
    const p0 = this._cannonAt(Math.max(0, q - 0.01), _a.set(0, 0, 0)), p1 = this._cannonAt(Math.min(1, q + 0.01), _b.set(0, 0, 0));
    this._cannonAt(q, this.pos); const dir = _c.subVectors(p1, p0); const vlen = dir.length() / (0.02 * c.dur);
    if (dir.lengthSq() > 1e-8) { dir.normalize(); const h = Math.hypot(dir.x, dir.z); if (h > 0.1) this.fwd.set(dir.x / h, 0, dir.z / h); }
    this.speed = vlen; this.v3.copy(dir).multiplyScalar(vlen); this.body.vel.copy(this.v3); this.airT += dt; this._orient();
    if (q >= 1) { this.cannon = null; this.mode = 'free'; this.airborne = true; this.lipFlags = 0; this.v3.y = Math.min(this.v3.y, -2); }
  }
  // ---------------------------------------------------------------- recovery: the toy crane
  _recoverStep(dt, ctl, thr) {
    if (this.mode === 'crane' || this.mode === 'cannon') return;
    const w = this.ctx.world; const ky = w?.killY ?? -30; const T = this.track;
    let why = null;
    const zones = this.ctx.worldRef?.deathZones;
    if (this.safe.toWorld(this.pos, _a).y < ky + 6 || zones?.wallPast(zones.worldPos(this.pos), this.airborne ? -4 : -0.5)) why = 'fall';
    else if (this.airborne && this.airT > 0.9 && this.v3.y < -6) {
      // nothing under the kart: no track surface and no ground below
      // road below or just ahead (a gap jump, a lift's upper deck)?
      let hasTrack = false; if (T && T.segs.length) { const p = this.pos, ahead = [p.x + this.v3.x * 0.4, p.y, p.z + this.v3.z * 0.4]; T._near(ahead, 10, (si, i) => { const q = T.segs[si].P[i]; if (q[1] < p.y + 1 && q[1] > p.y - 40) hasTrack = true; }); }
      let g = null; if (!hasTrack) { try { g = w?.groundAt?.(this.pos.x, this.pos.z, this.pos.y, 60); } catch (e) { g = null; } }
      if (!hasTrack && !(g && Number.isFinite(g.y))) why = 'fall';
      else if (this.airT > 4.5) why = 'fall';
    }
    if (this.mode === 'free' && this.afloat && T?.segs.length) { this.sinkT = (this.sinkT || 0) + dt; if (this.sinkT > 1.2) why = 'water'; }
    else if (this.mode === 'free' && this.underwater && T?.segs.length) {
      // deep water that belongs to an underwater piece is fine (swim back down to the road); other water sinks the kart
      this._wetT = (this._wetT || 0) - dt; if (this._wetT <= 0) { this._wetT = 0.25; this._trackWater = T.inTrackWater(A(this.pos)); }
      if (!this._trackWater) { this.sinkT = (this.sinkT || 0) + dt; if (this.sinkT > 0.8) why = 'water'; } else this.sinkT = 0;
    } else this.sinkT = 0;
    if (!this.frozen && thr > 0.5 && Math.abs(this.speed) < 1.2 && !this.hitKind && !this.airborne) { this.stuckT += dt; if (this.stuckT > TUNE.stuckTime) why = 'stuck'; } else this.stuckT = Math.max(0, this.stuckT - dt);
    if (ctl?.respawn) { this.towHold += dt; if (this.towHold > 0.6) { why = 'tow'; this.towHold = -99; } } else this.towHold = 0;
    if (why) this.craneLift(why);
  }
  // where the crane sets the kart down: Respawn Marker > last safe stretch of the main route > last safe ground > home.
  // -> {pos (ON the road surface, never above / below it: the crane lowers the kart exactly there), up (surface normal), yaw}
  _dropSpot(reason) {
    const T = this.track; const onRoad = (loc) => { const sp = T.surfacePoint(loc.seg, loc.s, loc.u, 0.02, {}); return { pos: V(sp.pos), up: V(sp.n), yaw: Math.atan2(sp.T[0], sp.T[2]) }; };
    if (this.respawnZone && T) {
      const w = T.zoneWorld(this.respawnZone); const loc = T.segs.length ? T.locate([w.center[0], w.center[1] + 0.6, w.center[2]], { maxH: 3, minH: -3, slack: 1 }) : null;
      if (loc) { const r = onRoad(loc); r.yaw = w.yaw; return r; }
      return { pos: new THREE.Vector3(w.center[0], w.center[1] + 0.05, w.center[2]), up: UPV.clone(), yaw: w.yaw };
    }
    if (T && T.segs.length && this.lastGood && this.lastGood.v === T.version && T.segs[this.lastGood.seg]) {
      const g = this.lastGood; const d = T.route.length ? T.progress(g.seg, g.s) : null;
      let loc = d != null && T.segs[g.seg].D ? T.respawnNear(d, { u: 0 }) : null; if (!loc) loc = { seg: g.seg, s: g.s, u: 0 };
      return onRoad(loc);
    }
    const safe = this.safe.pick(reason === 'stuck' ? this.safe.toWorld(this.pos) : null); if (safe) return { pos: safe.pos.clone(), up: safe.up.clone(), fwd: safe.fwd.clone() };
    return { pos: this.home.clone(), up: UPV.clone(), yaw: this.homeYaw };
  }
  // The whole ride is worked out in the world's coordinates, in which "up" is the up of the place he is taken to: on the way there,
  // down can turn from one planet's to another's, and the kart's own coordinates turn with it.
  _onPlanet(spot) { return !!spot.fwd; } // (a road banks and climbs under him; only a place on a planet has an up of its own)
  craneLift(reason = 'tow') {
    if (this.mode === 'crane') return false;
    const S = this.safe, spot = this._dropSpot(reason), from = S.toWorld(this.pos), q0 = (S.frame ? S.frame.q.clone() : new THREE.Quaternion()).multiply(this.quat);
    const turn = new THREE.Quaternion().setFromUnitVectors(UPV, this._onPlanet(spot) ? spot.up : UPV), back = turn.clone().invert(), level = spot.up.y > 0.999 || !this._onPlanet(spot);
    const fw = spot.fwd || new THREE.Vector3(Math.sin(spot.yaw), 0, Math.cos(spot.yaw)); fw.addScaledVector(spot.up, -fw.dot(spot.up)).normalize();
    this.crane = { t: 0, from, to: spot.pos, up: spot.up, reason, mesh: craneMesh(this.ctx), q0, turn, back, path: cranePath(level ? this.track : null, from.clone().applyQuaternion(back), spot.pos.clone().applyQuaternion(back)) };
    const lf = new THREE.Vector3().crossVectors(spot.up, fw).normalize(); this.crane.q1 = new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(lf, spot.up, fw)); this.crane.fw = fw;
    const c = this.crane; c.tGrab = 0.45; c.tCarry = c.tGrab + 0.2; c.tDown = c.tCarry + clamp(0.9 + c.path.len / 70, 1.1, 2.0); c.D = c.tDown + 0.3;
    this.mode = 'crane'; this.airborne = true; this.speed = 0; this.lat = 0; this.v3.set(0, 0, 0); this.body.vel.set(0, 0, 0); this._dropDrift(); this.gliding = false; this.trickT = 0;
    this.coins = Math.max(0, this.coins - TUNE.craneCoins); this.onCrane?.(reason);
    try { this.ctx.events?.emit?.('kartCrane', { kart: this.owner, reason }); } catch (e) { /* */ }
    sfx(this.ctx, 'crane', { pos: this.pos }); return true;
  }
  // the crane: its claw drops onto the kart where it is (also mid-air or in the void), grabs it, lifts it straight up to a height that
  // clears every road between there and the drop spot, carries it across on a rounded arc, and lowers it straight down onto the road
  // surface (the drop spot has no road above it: respawnNear), tilting it onto the road's heading and normal on the way. The kart is
  // never moved below the road it is put on, and it lands exactly on the surface, so nothing snaps when it drives off.
  _craneStep(dt) {
    const c = this.crane; c.t += dt; const t = c.t;
    const sm = (x) => { x = clamp(x, 0, 1); return x * x * x * (x * (x * 6 - 15) + 10); };
    const S = this.safe, w = _a, bw = _c.set(0, 1, 0).applyQuaternion(c.turn); let claw = 1.2;
    if (t < c.tCarry) { // claw descends, then grabs; the kart hangs where it was caught
      claw += (1 - sm(t / c.tGrab)) * 14; w.copy(c.from); _q.copy(c.q0);
    } else {
      c.path.at(sm((t - c.tCarry) / (c.tDown - c.tCarry)), w).applyQuaternion(c.turn);
      // orientation: from the caught pose to the road's heading / normal over the carry
      _q.copy(c.q0).slerp(c.q1, sm((t - c.tCarry) / (c.tDown - c.tCarry - 0.15)));
      if (t > c.tDown) claw += sm((t - c.tDown) / (c.D - c.tDown)) * 10;
    }
    if (c.mesh) { c.mesh.position.copy(w).addScaledVector(bw, claw); c.mesh.quaternion.copy(c.turn); c.mesh.userData.setOpen?.(t < c.tGrab || t > c.tDown ? 1 : 0); c.mesh.visible = true; }
    S.toHere(w, this.pos); this.up.set(0, 1, 0).applyQuaternion(_q); this.fwd.set(0, 0, 1).applyQuaternion(_q); S.toHere(this.up, this.up); S.toHere(this.fwd, this.fwd);
    this.body.vel.set(0, 0, 0); this._orient();
    if (t >= c.D) { const spot = S.toHere(c.to), f = S.toHere(c.fw); this._endCrane(); this.respawnAt(spot, Math.atan2(f.x, f.z)); this.invulnT = TUNE.invuln; }
  }
  _endCrane() { const c = this.crane; if (!c) return; this.crane = null; if (c.mesh) { try { c.mesh.parent?.remove(c.mesh); c.mesh.traverse((o) => { o.geometry?.dispose?.(); }); } catch (e) { /* */ } } if (this.mode === 'crane') this.mode = 'free'; }
  dispose() { this._endCrane(); }
}

export const DriveBody = driveBody(KartBody, TUNE.baseTop); // the new driving (drive/body.js)

// the crane's carry path: straight up from `from` (sideways first if a road is overhead), across at a height that clears every road
// surface between the two points, straight down onto `to`; corners rounded. -> {len, at(k 0..1, out)} (arc-length parametrised)
export function cranePath(T, from, to, o = {}) {
  const clearH = o.clear ?? 3.2, R = o.round ?? 2.5; const segs = T?.segs || [];
  // highest road surface over an xz point (only roads whose footprint covers it), optionally only those above y0
  const roadY = (x, z, y0 = -Infinity) => { let m = -Infinity; if (!segs.length) return m; T._near([x, 0, z], 16, (si, i) => { const sg = segs[si], p = sg.P[i]; if (p[1] <= y0) return; const dx = x - p[0], dz = z - p[2]; const al = dx * sg.T[i][0] + dz * sg.T[i][2], ac = dx * sg.L[i][0] + dz * sg.L[i][2]; if (Math.abs(al) < 1 && Math.abs(ac) < sg.W[i] / 2 + 0.8 && p[1] > m) m = p[1]; }); return m; };
  const pts = [from.clone()];
  // caught under a road (a kart stuck below a bridge): slide out sideways first
  if (roadY(from.x, from.z, from.y + 0.5) > -Infinity) {
    let best = null;
    for (let r = 4; r <= 30 && !best; r += 3) for (let a = 0; a < 16; a++) { const ang = (a / 16) * Math.PI * 2; const x = from.x + Math.cos(ang) * r, z = from.z + Math.sin(ang) * r; if (roadY(x, z, from.y + 0.5) === -Infinity) { best = new THREE.Vector3(x, from.y, z); break; } }
    if (best) pts.push(best);
  }
  const a = pts[pts.length - 1]; let top = Math.max(a.y, to.y);
  const n = Math.max(2, Math.ceil(Math.hypot(to.x - a.x, to.z - a.z) / 1.5));
  for (let i = 0; i <= n; i++) { const k = i / n; top = Math.max(top, roadY(a.x + (to.x - a.x) * k, a.z + (to.z - a.z) * k)); }
  const Y = Math.max(top + clearH + R, to.y + 4.5, a.y + 2);
  pts.push(new THREE.Vector3(a.x, Y, a.z), new THREE.Vector3(to.x, Y, to.z), to.clone());
  // drop zero-length legs, then build a polyline with rounded corners (quadratic arcs), sampled densely
  const P = pts.filter((p, i) => i === 0 || p.distanceTo(pts[i - 1]) > 0.05);
  const out = [P[0].clone()];
  for (let i = 1; i < P.length - 1; i++) {
    const p = P[i], ia = P[i - 1], ib = P[i + 1]; const da = p.distanceTo(ia), db = p.distanceTo(ib); const r = Math.min(R, da * 0.45, db * 0.45);
    const A = p.clone().addScaledVector(ia.clone().sub(p).normalize(), r), B = p.clone().addScaledVector(ib.clone().sub(p).normalize(), r);
    for (let j = 0; j <= 8; j++) { const q = j / 8; out.push(new THREE.Vector3().addScaledVector(A, (1 - q) * (1 - q)).addScaledVector(p, 2 * q * (1 - q)).addScaledVector(B, q * q)); }
  }
  out.push(P[P.length - 1].clone());
  const L = [0]; for (let i = 1; i < out.length; i++) L.push(L[i - 1] + out[i].distanceTo(out[i - 1]));
  const len = L[L.length - 1] || 0;
  return { len, pts: out, top: Y, at(k, o2 = new THREE.Vector3()) {
    if (!(len > 1e-6)) return o2.copy(out[out.length - 1]); const d = clamp(k, 0, 1) * len; let lo = 0, hi = L.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (L[m] <= d) lo = m; else hi = m; }
    const f = (d - L[lo]) / Math.max(1e-9, L[hi] - L[lo]); return o2.lerpVectors(out[lo], out[hi], f);
  } };
}
// the toy crane: a striped boom tip, a cable and a three-finger claw (an original recovery helper)
let CRANE_MATS = null;
function craneMesh(ctx) {
  const parent = ctx?.root || ctx?.scene; if (!parent || typeof parent.add !== 'function') return null;
  if (!CRANE_MATS) CRANE_MATS = { yellow: new THREE.MeshStandardMaterial({ color: 0xffc61a, roughness: 0.5 }), red: new THREE.MeshStandardMaterial({ color: 0xe8453c, roughness: 0.5 }), steel: new THREE.MeshStandardMaterial({ color: 0xc8d0dc, metalness: 0.3, roughness: 0.4 }), dark: new THREE.MeshStandardMaterial({ color: 0x2b2d33, roughness: 0.6 }) };
  const M = CRANE_MATS; const g = new THREE.Group(); g.name = 'kartCrane';
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 30, 6).translate(0, 15.6, 0), M.dark); g.add(cable);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 0.5, 14).translate(0, 0.4, 0), M.yellow); g.add(hub);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 8).translate(0, 0.7, 0), M.red); g.add(cap);
  const boom = new THREE.Group(); boom.position.y = 30.6; const arm = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 8).translate(0, 0, -3.5), M.yellow); boom.add(arm);
  for (let k = 0; k < 4; k++) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.5), M.red); st.position.z = -k * 2; boom.add(st); } g.add(boom);
  const fingers = [];
  for (let k = 0; k < 3; k++) {
    const piv = new THREE.Group(); piv.rotation.y = (k * Math.PI * 2) / 3; const hinge = new THREE.Group(); hinge.position.set(0.4, 0.2, 0); piv.add(hinge);
    const up1 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.9, 0.18).translate(0, -0.45, 0), M.steel); hinge.add(up1);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5, 0.18).translate(0, -0.25, 0), M.steel); tip.position.y = -0.9; tip.rotation.z = 0.7; hinge.add(tip);
    g.add(piv); fingers.push(hinge);
  }
  g.userData.setOpen = (o) => { for (const h of fingers) h.rotation.z = damp(h.rotation.z, o ? 0.75 : 0.1, 0.06, 1 / 60); };
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  parent.add(g); return g;
}

// ================================================================== the mountable kart (part kart_racer)
const DRIVER_FOR = (ctx, pr) => (pr.driver && pr.driver !== 'auto' ? pr.driver : (ctx?.player?.scale || 1) < 0.85 ? 'feather' : (ctx?.player?.scale || 1) > 1.2 ? 'hefty' : 'middle');
export class KartEntity extends Entity {
  constructor(part, ctx) {
    super(part, ctx);
    const pr = part.props || {};
    this.mountable = true; this.isKart = true; this.usesJump = true; this.seatOffset = [0, 0.55, -0.25]; this.riderPose = 'sit'; this.alwaysActive = true; this.noSlow = true;
    this.stats = kartStats(OWN_KARTS[part.type] ? part.type : pr.body || 'sprocket', pr.wheels || 'standard', pr.kite || 'standard', DRIVER_FOR(ctx, pr));
    this.refs = this.object3D.userData?.refs || {}; this.vis = this.refs.vis || null; if (this.refs.boxes) this.rideBoxes = this.refs.boxes; this.vel = new THREE.Vector3(); this.aiControl = null;
    this.rider = null; this.inp = null; this.sparkT = 0; this.engineT = 0; this.t = 0; this.startWindow = this.stats.traits.startWindow || 1;
    this._ctl = { steer: 0, throttle: 0, brake: 0, drift: false, hop: false, trick: false, respawn: false }; this.hurt = new HitLook();
    this.setDrive(ctx.level?.settings?.kartDrive !== 'old'); // 'old': the driving before 28 December 2026, kept to compare with and for the rivals
  }
  // the new driving or the old one, also while it is being driven: it goes on from the same place at the same speed
  setSeven(seven) { this.stats = { ...this.stats, ...seven }; this.kb.setStats(this.stats); } // its seven stats, changed while it stands there (the garage; the test page)
  setDrive(on) {
    const was = this.kb, ctx = this.ctx, pr = this.part.props || {}, self = this;
    if (was && !!was.drive === !!on) return;
    const k = this.kb = new (on ? DriveBody : KartBody)(this, ctx, { stats: this.stats, cc: pr.cc || 'brisk', autoDrift: !!pr.autoDrift || undefined });
    if (on) k.recorder = new Recorder(); else { this.fx?.dispose(); this.fx = null; }
    if (was) { const { speed, coins, home, homeYaw, topMul, frozen } = was; const yaw = was.yaw; was.dispose(); Object.assign(k, { coins, home, homeYaw, topMul, frozen }); k.respawnAt(this.pos.clone(), yaw); k.speed = speed; k.invulnT = 0; }
    k.onTier = (t) => { burst(ctx, 'sparkle', self.pos.clone().setY(self.pos.y + 0.3), { count: 8, color: (k.drive ? SPARKS : TIER_COLORS)[t] }); if (self.ridden) sfx(ctx, 'ui', { pitch: 1 + t * 0.2, volume: 0.3 }); };
    k.onMiniTurbo = (t) => { if (!k.drive) burst(ctx, 'fire', self._behind(1.3), { count: 6 + t * 4 }); sfx(ctx, 'whoosh', { pos: self.pos, pitch: 1 + t * 0.15 }); };
    k.onWall = (hard) => { if (hard) burst(ctx, 'star', self.pos.clone().setY(self.pos.y + 0.6), { count: 5 }); else if (Math.random() < 0.3) burst(ctx, 'sparkle', self.pos.clone().setY(self.pos.y + 0.3), { count: 1, color: 0xffd23f }); };
    k.onHurt = (kind, secs) => { this.hurt.start(kind, secs, k.lat); this.heroTrick = null; };
    k.onTrick = () => { if (k.drive) self.heroTrick = { t: 0, dur: 0, q: 0, up: 0 }; burst(ctx, 'sparkle', self.pos.clone().setY(self.pos.y + 0.8), { count: 6, color: 0xffffff }); };
    k.onCrane = () => { if (self.ridden) { try { ctx.ui?.toast?.('Crane lift! (-2 coins)', 'info', 1200); } catch (e) { /* */ } } };
  }
  rideHint() { return this.kb.drive ? [['kart:steer', 'steer'], ['kart:trick', getFamily() === 'km' ? 'shake in the air for a trick' : 'trick in the air'], ['kart:drift', 'drift'], ['kart:brake', 'slow down, twice to back up'], ['kart:look', 'look behind'], ['action', 'get out']] : null; }
  get ridden() { const p = this.ctx.player; return !!p && (this.rider === p || p.mounted === this); }
  // race-facing API -------------------------------------------------
  get speed() { return this.kb.speed; } set speed(v) { this.kb.speed = v; }
  get topSpeed() { return this.kb.topBase({}) * (1 + (this.kb.boostT > 0 ? this.kb.boostK : 0)); }
  get boosting() { return this.kb.boostT > 0; } get boostT() { return this.kb.boostT; }
  get airborne() { return this.kb.airborne; } get driftTier() { return this.kb.driftDir ? this.kb.tier : 0; } get drifting() { return !!this.kb.driftDir; } get drift() { return this.kb.driftDir; } get charge() { return this.kb.charge; }
  get invulnT() { return this.kb.invulnT; } get hitKind() { return this.kb.hitKind; }
  get coins() { return this.kb.coins; } set coins(v) { this.kb.coins = v; }
  get body() { return this.kb.body; }
  get surf() { const k = this.kb, T = k.track; if (k.mode !== 'track' || !T?.segs[k.seg]) return null; return { d: T.progress(k.seg, k.s), u: k.u, seg: k.seg, s: k.s }; }
  get camUp() { return this.kb.upV || this.kb.up; }
  get camFwd() { return this.kb.fwd; } // CameraRig kart roll (with camUp)
  boost(k, t, src) { return this.kb.boost(k, t, src); }
  hitReact(kind) { return this.kb.hitReact(kind); }
  freeze(on) { this.kb.frozen = !!on; }
  respawnAt(pos, yaw) { this.hurt.stop(); this.kb.respawnAt(pos, yaw); this.yaw = this.kb.yaw; this.setPose(this.pos, this.yaw); this.seatRider(); }
  setTopMul(m) { this.kb.topMul = Number.isFinite(m) ? m : null; }
  jump(v) { this.kb.jump(v); }
  crane(reason) { return this.kb.craneLift(reason); }
  // mount protocol --------------------------------------------------
  drive(input) { this.inp = input; }
  onMount(p) {
    const type=this.ctx.level?.ext?.kart?.setup?.type;
    if(type&&this.part.props?.$raceKart){
      const def=this.ctx.registry.getDef(type);
      if(!this.pilot && def?.buildMesh){
        const mesh=def.buildMesh({type,props:{},scale:[1,1,1]},this.ctx.kit);
        const box=new THREE.Box3().setFromObject(mesh);
        const k=1.45/Math.max(.5,box.max.y-box.min.y);
        mesh.scale.multiplyScalar(k);
        mesh.position.set(0,.18-k*box.min.y,-.25);
        this.pilot=mesh;
        this.vis.add(mesh);
      }
      if(this.pilot)this.hidePlayer=this.pilot.visible=true;
    }
    this.rider = p; sfx(this.ctx, 'engine', { pitch: 0.8 }); burst(this.ctx, 'poof', this.pos.clone().setY(this.pos.y + 0.5), { count: 6 }); }
  onDismount(p) {
    // out on a wall or a ceiling he drops clear of the road, to the side with more road, so that the kart doesn't come down on him
    const k = this.kb, n = k.up, steep = k.drive && k.mode === 'track' && n.y < 0.5; this.exitHop = steep ? Math.max(-1, 5 * n.y) : undefined;
    if (steep) { const away = clearOf(n, p.radius, p.height), side = k._right(new THREE.Vector3()); if (k.fwd.dot(new THREE.Vector3(...k.track.frame(k.track.segs[k.seg], k.s, {}).T)) * k.u < 0) side.negate(); p.pos.copy(k.pos).addScaledVector(n, away).addScaledVector(side, k.body.radius + p.radius + 0.3); p.pos.y -= 0.25; }
    this.kb.wheel = 0; if(this.pilot)this.hidePlayer=this.pilot.visible=false; this.rider = null; this.inp = null; resetRider(p); }
  seatRider() {
    if (!this.ridden) return; const p = this.ctx.player; const s = this.seatOffset; const k = this.kb;
    const lift = k.drive ? k.lift + (this.heroTrick ? 0.8 * this.heroTrick.up : 0) : this.hopY || 0;
    this.hurt.move(_a.set(s[0], s[1] + lift, s[2])).applyQuaternion(k.quat); p.pos.copy(this.pos).add(_a); p.yaw = this.yaw; if (p.vel) p.vel.copy(this.vel);
  }
  _behind(d) { const k = this.kb; return this.pos.clone().addScaledVector(k.fwd, -d).addScaledVector(k.up, 0.35); }
  _controls() {
    const c = this._ctl;
    if (this.aiControl) { const a = this.aiControl; c.steer = a.steer || 0; c.throttle = a.throttle || 0; c.brake = a.brake || 0; c.drift = !!a.drift; c.hop = !!a.hop; c.trick = !!a.trick; c.respawn = false; c.park = !!a.park; return c; }
    const inp = this.ridden ? this.inp || this.ctx.input : null;
    if (!inp) { c.steer = 0; c.throttle = 0; c.brake = 0; c.park = true; c.drift = false; c.hop = false; c.trick = false; c.respawn = false; return c; }
    const K = k_input(this, inp); if (K) { c.park = false; c.steer = K.steer; c.throttle = K.go; c.brake = K.brake; c.drift = K.drift; c.trick = K.trick; c.park = !!K.park; c.tilt = K.tilt; c.side = K.side; c.drop = !!K.drop; c.hop = false; c.respawn = !!inp.respawn?.held; return c; }
    const mx = inp.move?.x ?? 0, mz = inp.move?.z ?? 0;
    const gain = pedalGain(mx, mz);
    c.park = false; c.steer = clamp(mx * gain, -1, 1);
    c.throttle = clamp(mz * gain, 0, 1); c.brake = clamp(-mz * gain, 0, 1);
    c.hop = !!inp.jump?.held; c.drift = !!(inp.jump?.held || inp.crouch?.held); c.trick = !!(inp.trick?.held || inp.trick?.pressed) || (this.kb.drive && c.drift);
    c.respawn = !!(inp.respawn?.held) || (!!inp.whistle?.held && !this._raceBusy());
    return c;
  }
  _raceBusy() { const R = this.ctx.kits?.kart?.race; return !!(R && R.ctrl && R.state && R.state !== 'idle'); }
  update(dt, ctx) {
    this.t += dt; const k = this.kb;
    if (DRIVE && this.t < 0.5) takeDrive(this);
    k.step(dt, this._controls(), {});
    this.yaw = k.yaw;
    // camera-friendly velocity: heading * speed (+ vertical), so the chase camera never flips on loops
    this.vel.set(Math.sin(this.yaw) * k.speed, k.airborne ? k.v3.y : 0, Math.cos(this.yaw) * k.speed);
    this.setPose(this.pos, this.yaw);
    this._visuals(dt, ctx);
    this.seatRider();
  }
  _visuals(dt, ctx) {
    const k = this.kb, r = this.refs, sp = k.speed;
    if (k.drive && !this.fx) this.fx = new DriveFx(this);
    if (this.heroTrick) { // he hops up out of the seat, strikes his pose over the turning kart and is back in it for the landing
      const h = this.heroTrick, down = !k.airborne && k.mode !== 'rail' && k.mode !== 'pipe'; h.dur ||= clamp(k.trickAir * 0.9, 0.3, 0.72); h.t += dt * (down ? 4 : 1); h.q = h.t / h.dur;
      const e = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }; h.up = e(h.q / 0.24) * e((1 - h.q) / 0.26);
      if (!h.kiss && h.q > 0.45 && this.rider?.model?.who === 'lass' && this.rider.model.lad?.kartTrick) { h.kiss = true; this.fx?.kiss(this, ctx); }
      if (h.q >= 1) this.heroTrick = null;
    }
    (r.wheels || []).forEach((w, i) => { w.rotation.x += (sp / (r.radii?.[i] || 0.32)) * dt; });
    if (r.helm) r.helm.rotation.z = k.steerVis * 0.9;
    for (const f of r.fronts || []) f.rotation.y = -k.steerVis * 0.45;
    if (r.drum) r.drum.rotation.x += (sp / 0.5) * dt;
    if (r.key) r.key.rotation.z += dt * (2 + Math.abs(sp) * 0.3);
    if (r.pads) r.pads.visible = k.onMag;
    if (r.prop) { r.prop.visible = k.underwater; if (k.underwater) r.prop.rotation.z += dt * (6 + Math.abs(sp)); }
    if (r.kite && !k.drive) { const want = k.gliding ? 1 : 0; const cur = r.kite.scale.x; const nx = damp(cur, Math.max(0.01, want), 0.08, dt); r.kite.scale.setScalar(nx); r.kite.visible = nx > 0.05; }
    const vis = this.vis;
    if (vis) {
      // full orientation relative to the yaw the World applies, then slip, hop, tricks, hits and bike lean on top
      _q.setFromAxisAngle(UPV, this.yaw).invert().multiply(k.quat); vis.quaternion.copy(_q);
      let rx = -k.wheelie * 0.35, ry = -k.slipVis, rz = k.drive ? -k.roll : k.driftDir * 0.08;
      if (k.trickT > 0 || k.flipVis > 0) { const a = Math.min(1, k.flipVis) * Math.PI * 2; if (k.drive) { const q = Math.min(1, k.flipVis), a = (1 - (1 - q) ** 2) * Math.PI * 2, s = Math.sin(q * Math.PI); if (k.trickKind === 'twirl') { ry += Math.sin(a) * 0.6; rx -= s * 0.35; } else { ry += k.trickKind === 'spinR' ? -a : a; rx -= s * (k.trickKind === 'flip' ? 0.5 : 0.2); } } else if (k.trickKind === 'flip') rx -= a; else if (k.trickKind === 'spinL') ry += a; else if (k.trickKind === 'spinR') ry -= a; else rz += a; }
      if (k.traits.bike) rz += -k.steerVis * 0.35 * clamp(Math.abs(sp) / 12, 0, 1);
      _q.setFromEuler(_pose.set(rx, ry, rz)); vis.quaternion.multiply(_q);
      const sq = k.squash > 0 ? 1 - Math.sin((k.squash / 0.18) * Math.PI) * 0.18 : 1; vis.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
      const hop = k.drive ? k.lift : k.hopT > 0 ? Math.sin((k.hopT / 0.25) * Math.PI) * 0.3 : 0; this.hopY = hop * k.up.y; vis.position.copy(k.upV || k.up).multiplyScalar(hop).applyQuaternion(_q.setFromAxisAngle(UPV, -this.yaw));
      if (k.mode === 'crane') this.hurt.stop(); const beat = this.hurt.update(dt); this.hurt.wear(vis);
      if (beat) { burst(ctx, beat === 'land' ? 'poof' : 'star', this.pos.clone().addScaledVector(k.up, 0.3), { count: beat === 'land' ? 10 : 5 }); sfx(ctx, beat === 'land' ? 'land' : 'spring', { pos: this.pos, volume: 0.6 }); }
    }
    if (this.fx) { this.fx.update(dt, ctx); return; }
    // particles: drift sparks by tier, boost flame, dust, bubbles
    this.sparkT -= dt;
    if (this.sparkT <= 0) {
      this.sparkT = 0.05;
      if (k.driftDir) { const c = TIER_COLORS[k.tier]; const rgt = _b.crossVectors(k.fwd, k.up); for (const sx of [-0.75, 0.75]) burst(ctx, 'sparkle', this.pos.clone().addScaledVector(rgt, sx).addScaledVector(k.fwd, -0.8).addScaledVector(k.up, 0.1), { count: 1, color: c, speed: 2 }); }
      if (k.boostT > 0) burst(ctx, 'fire', this._behind(1.25), { count: 2, size: 0.8 });
      else if (Math.abs(sp) > 4 && Math.random() < 0.25 && this.ridden) burst(ctx, 'smoke', this._behind(1.2), { count: 1, size: 0.3, speed: 0.6 });
      if (!k.airborne && Math.abs(sp) > 9 && (k.surface.offroad || k.surface.powder)) burst(ctx, 'dust', this._behind(0.9), { count: k.surface.powder ? 2 : 1, color: k.surface.dust });
      if (k.underwater && Math.random() < 0.4) burst(ctx, 'bubble', this.pos.clone().addScaledVector(k.up, 1), { count: 1 });
    }
    this.engineT -= dt; if (this.ridden && this.engineT <= 0) { this.engineT = 0.32; sfx(ctx, 'engine', { pitch: 0.6 + Math.abs(sp) / 30, volume: 0.3 }); }
  }
  onHit(hit) { const kind = hit?.kind === 'explosion' ? 'tumble' : 'spin'; return this.kb.hitReact(kind); }
  dispose() { this.kb.dispose(); this.fx?.dispose(); if (this.rider) resetRider(this.rider); }
}
const k_input = (e, inp) => (e.kb.drive ? inp.kart : null); // play/kartInput.js
// For a trick the hero's pose turns to look back over the kart. The camera is there on a road, but not over a half-pipe or beside a
// wall, where the kart points up or across. So while the trick lifts them from the seat, whoever it is turns the way the camera
// looks, and the same pose ends up facing the player everywhere (w, 30 December 2026).
const _face = new THREE.Quaternion(), LEVEL = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.24, 0, 0)), ROUND = new THREE.Quaternion(0, 1, 0, 0);
function faceCamera(root, trick, cam) { if (trick?.up > 0 && cam) root.quaternion.slerp(_face.copy(cam.quaternion).multiply(ROUND).multiply(LEVEL), trick.up); }
function resetRider(p) { const root = p?.model?.root; if (root) { root.rotation.x = 0; root.rotation.z = 0; } }

// ================================================================== per-World kart system: rider roll, kart bumps, slipstream
const SYSTEMS = new WeakMap();
const KARTS = rewindTable(new WeakMap());
export function kartsOf(ctx) { let s = KARTS.get(ctx); if (!s) { s = new Set(); KARTS.set(ctx, s); } return s; }
function ensureSystem(ctx) {
  if (!ctx || SYSTEMS.has(ctx)) return; SYSTEMS.set(ctx, true);
  const sys = {
    name: 'kartPhysics',
    update: (dt) => systemUpdate(ctx, dt),
    // after the player model posed itself: roll the rider with the kart on loops, banks and mag rails
    frameUpdate: () => {
      const p = ctx.player, m = p?.mounted, root = p?.model?.root; if (!root) return;
      if (m?.isKart && m.kb) { root.quaternion.copy(m.kb.quat); if (p.gravityFrame) root.quaternion.premultiply(p.gravityFrame.q); ctx.worldRef?.gravity?.turning(root.quaternion); root.userData.kartRolled = true;
        m.hurt.wearRider(root); faceCamera(root, m.heroTrick, ctx.camera?.camera); }
      else if (root.userData.kartRolled) { root.userData.kartRolled = false; root.rotation.x = 0; root.rotation.z = 0; }
    },
    dispose: () => { SYSTEMS.delete(ctx); },
  };
  try { ctx.registerSystem?.(sys, { phase: 'post', name: 'kartPhysics', pausable: true, builtin: true }); } catch (e) { /* */ }
}
// karts (players' and rivals' bodies) shove each other by weight; slipstream behind another kart. A race layer that runs its
// own contacts / slipstream (ctx.kits.kart.race with a controller) takes over and this stays quiet.
function systemUpdate(ctx, dt) {
  const R = ctx.kits?.kart?.race; if (R && R.ctrl) return;
  const list = []; const ents = ctx.worldRef?.entities || ctx.entities || [];
  for (const e of ents) { const b = e?.kb || (e?.sim?.isKartBody ? e.sim : null); if (b && e.alive !== false && b.mode !== 'crane') list.push(b); }
  if (list.length < 2) return;
  for (let i = 0; i < list.length; i++) {
    const a = list[i]; let slip = false;
    for (let j = 0; j < list.length; j++) {
      if (i === j) continue; const b = list[j];
      const dx = b.pos.x - a.pos.x, dy = b.pos.y - a.pos.y, dz = b.pos.z - a.pos.z; const d = Math.hypot(dx, dy, dz);
      if (j > i && d < 1.7 && d > 1e-4) { // bump
        const wa = a.n.weight, wb = b.n.weight; const ka = wb / (wa + wb), kb = wa / (wa + wb); const nx = dx / d, nz = dz / d; const push = (1.7 - d) * 0.5;
        a.pos.x -= nx * push * ka * 2; a.pos.z -= nz * push * ka * 2; b.pos.x += nx * push * kb * 2; b.pos.z += nz * push * kb * 2;
        const dir = _c.set(nx, 0, nz); a._kick(dir.clone().negate(), 4 * ka); b._kick(dir, 4 * kb);
        if (a.onMag && b.onMag) { a.boost(0.12, 0.4, 'bump'); b.boost(0.12, 0.4, 'bump'); }
        sfx(ctx, 'kick', { pos: a.pos, volume: 0.3 });
      }
      if (a.speed > 10 && d < TUNE.slipDist && d > 2) { const c = (dx * a.fwd.x + dy * a.fwd.y + dz * a.fwd.z) / d; if (c > Math.cos(TUNE.slipCone * Math.PI / 180)) slip = true; }
    }
    if (slip) { a.slipT = (a.slipT || 0) + dt; a.slipAt = a.slipT / TUNE.slipTime; if (a.slipT > TUNE.slipTime) { a.slipT = 0; a.boost(TUNE.slip.k, TUNE.slip.t, 'slip'); } } else { a.slipT = Math.max(0, (a.slipT || 0) - dt * 2); a.slipAt = 0; }
  }
}

// ================================================================== editor "Drive from here": the first kart to wake up in play takes the hero there
let DRIVE = null;
export function requestDrive(req) { DRIVE = req ? { ...req, t: req.t || Date.now() } : null; }
function takeDrive(kart) {
  const r = DRIVE; if (!r) return; if (Date.now() - r.t > 20000) { DRIVE = null; return; }
  const p = kart.ctx.player; if (!p || p.mounted) return; DRIVE = null;
  kart.respawnAt(new THREE.Vector3(r.pos[0], r.pos[1] + 0.2, r.pos[2]), r.yaw); kart.kb.invulnT = 0;
  try { p.mount(kart); } catch (e) { /* */ }
}

// ================================================================== factory + kit hook
export function createBody(owner, ctx, o = {}) { return new KartBody(owner, ctx, o); }
export function createKart(part, ctx) { return new KartEntity(part, ctx); }
export function spawnKart(ctx, o = {}) {
  const p = o.pos || [0, 0, 0]; const yaw = Number.isFinite(o.yawRad) ? o.yawRad : 0;
  return ctx.spawn?.(o.props?.body ? 'kart_racer' : hereFor('kart_racer', ctx.level), { pos: Array.isArray(p) ? p : [p.x, p.y, p.z], yaw: (yaw * 180) / Math.PI, yawRad: yaw, props: { ...(o.props || {}) } }) || null;
}
export function install(ctx) {
  ensureSystem(ctx);
  return { kartType: hereFor('kart_racer', ctx.level), FEEL, USUAL, SLIDERS, STATS, createBody, createKart, spawnKart, TUNE, HITS, TIER_COLORS, karts: () => (ctx.worldRef?.entities || []).filter((e) => e?.isKart && e.kb) };
}
export const id = 'kart_physics';
setKartCore({ createKart, createBody, spawnKart, TUNE });
export default { install, createBody, createKart, spawnKart, TUNE, HITS };
