// Lad's animation (successor model). Replaces PlayerModel's classic poses for every hero state; the classic code still runs
// for the classic model (SUCCESSOR_LAD.on = false).
//
// How a frame is made:
//   1. pose()   picks targets for the state: joint angles in m.tgt (same names as the classic poses, so suits and gear keep
//               working, plus elbows, knees, ankles and body offsets) and, where a hand or foot has to touch something,
//               a contact point (hand() / foot()).
//   2. apply()  eases the joints, places the body, then bends each limb so that hands and feet land exactly on their contacts
//               (ladrig.js reach()). Contacts never lag; a change of contact is blended out over a few frames instead.
// Climbing, ledges and bars use Grips: a hand stays where it took hold while the body moves, then reaches for the next hold.
// So nothing slides, at any speed or direction, and on moving supports too.
//
// Sides: index 0 = -X = Lad's right, index 1 = +X = Lad's left (the classic names armL / armR are the other way round).
import { WeaponStance } from './weaponStance.js';
import { discPose } from './discPose.js';
import * as THREE from 'three';
import { clamp, wrapAngle } from '../../core/math.js';
import { reach } from './ladrig.js';
import { HINGE } from './drape.js';
import { barkOf } from './climb.js';
import { idles } from './idles.js';
import { LadSwoosh } from './ladswoosh.js';
import { ChargeLines } from './chargelines.js';
import { LadCarry } from './ladcarry.js';
import { STRIKES } from './tuning.js';
import { LIFT, ZOOM, ankle } from './ladpowers.js';
import { RIDE_GRIPS, gripFrom, rideSize, hangsFrom, rideType, worksAt } from './ridegrips.js';

export const LAD_JOINTS = ['headZ', 'armLY', 'armRY', 'elbL', 'elbR', 'legLY', 'legRY', 'kneeL', 'kneeR', 'footLX', 'footRX', 'footLY', 'footRY', 'handLX', 'handRX', 'handLZ', 'handRZ', 'bodyX', 'bodyZ', 'pivD', 'hatS', 'fistL', 'fistR', 'bootL', 'bootR', 'strL', 'strR'];
const TAU = Math.PI * 2, PIV = 0.8;
const ANKLE = 0.14375, HIP = 0.43125, HAND = 0.124; // sole to ankle, floor to hip, wrist to the middle of the mitten
// His limbs keep close to their natural length: no more than this much longer, the shoulder no further out of its place. Only a
// punch may go beyond (w: "his arms freakishly distort"). What is out of reach is met by his body moving closer (drawIn), or
// the hold slips along (slip). A pose that needs more must be posed differently. Checked by dev/qa/successor/limb_length.test.mjs.
export const LIMB_MAX = 1.4, SHRUG = 0.06;
// The one other exception, for hanging from monkey bars only: how long the arms get, how much the mittens grow (a punch: 0.55), how
// far apart they hold and how far below the bar.
export const BARS = { reach: 1.5, shrug: 0.14, apart: 0.47, gap: 0.39 };
const TAUT = 0.985; // the chord of a limb that still has its hair of bend
const V3 = THREE.Vector3, Q = THREE.Quaternion;
const lerp = (a, b, k) => a + (b - a) * k;
const sat = (x) => clamp(x, 0, 1);
const smooth = (x) => { x = sat(x); return x * x * (3 - 2 * x); };
const easeOut = (x) => { x = sat(x); return 1 - (1 - x) ** 3; };
const bump = (x) => Math.sin(Math.PI * sat(x));
const N = ['L', 'R'], SG = [-1, 1];
const _v = new V3(), _w = new V3(), _a = new V3(), _b = new V3(), _pole = new V3(), _q = new Q(), _q2 = new Q(), _m = new THREE.Matrix4(), _inv = new THREE.Matrix4(), _e = new THREE.Euler(), _s = new V3();
const _l = [0, 0], _l2 = [0, 0], RES = { q: new Q(), bend: 0, stretch: 1 };
const ON_SOLES = new Set(['idle', 'land', 'getup', 'run', 'skid', 'crouch', 'jump', 'walljump', 'bounce', 'airjump', 'jump2', 'jump3', 'rollout', 'poundjump', 'backflip', 'sideflip', 'longjump', 'spin', 'airspin', 'twirl', 'tiptoe', 'slopeslide', 'hurt', 'bonk', 'fall', 'polePerch']); // the thick soles of the Zoom Boots raise him by LIFT; on his seat, his belly, a hold or a mount they do not
const CLIMBS = new Set(['ladder', 'net', 'pole', 'bars', 'rope', 'ledge', 'climb', 'climbUp']); // both hands are on what he climbs
const FLIPS = new Set(['roll', 'jump3', 'rollout', 'launched', 'pound', 'poundjump']);
const SETTLES = new Set(['idle', 'run', 'land', 'brake', 'fall', 'crouch']); // where a spin punch still swings out

class Contact {
  constructor() { this.w = 0; this.on = false; this.tag = ''; this.pos = new V3(); this.off = new V3(); this.last = new V3(); this.pole = new V3(); this.dir = new V3(); this.palm = new V3(); this.pitch = 0; this.yaw = 0; this.lp = 0; this.ly = 0; this.op = 0; this.oy = 0; this.space = 'body'; this.aim = false; this.fast = false; this.k = 1; this.max = LIMB_MAX; this.big = 1; this.shrug = SHRUG; }
}

export class LadAnim {
  constructor(m) {
    this.m = m;
    this.hands = [new Contact(), new Contact()]; this.feet = [new Contact(), new Contact()];
    this.shoulder = m.arms.map((a) => a.position.clone()); this.hip = m.legs.map((a) => a.position.clone());
    this.grips = new Map(); this.punch = null; this.tug = new V3(); this.loose = [0, 0]; this.long = [LIMB_MAX, LIMB_MAX]; this.st = 'idle'; this.prev = 'idle'; this.landT = 9; this.landK = 0; this.air = false; this.vy = 0;
    this.idleT = 0; this.aloneT = 0; this.dozeK = 0; this.fid = 0; this.turn = 0; this.shim = 0; this.lat = 0; this.last = new V3(); this.sprintK = 0; this.latV = 0; this.fwdV = 0; this.zoom = false; this.thick = 0; this.step = [0, 0];
    m.sockets && this.placeSockets(); this.stance = new WeaponStance(); this.swoosh = new LadSwoosh(m.root); this.lines = new ChargeLines(m.root); this.load = new LadCarry(m);
  }
  placeSockets() { for (const s of [this.m.sockets.handR, this.m.sockets.handL]) s.position.set(0, -HAND + 0.01, 0.01); }

  // ------------------------------------------------------------ small vocabulary the poses are written in
  // arm: x = swing (negative forward / up), o = away from the body, e = elbow bend, y = turn the elbow (positive folds the hand inward)
  arm(j, x, o, e = 0.3, y = 0, h = 0) { const T = this.m.tgt, n = N[j], g = SG[j]; T['arm' + n + 'X'] = x; T['arm' + n + 'Z'] = g * o; T['elb' + n] = e; T['arm' + n + 'Y'] = -g * y; T['hand' + n + 'X'] = h; }
  stretch(a, b = a) { this.m.tgt.strL = a; this.m.tgt.strR = b; } // cartoon reach, 0.3 = 30 % longer arms
  arms(x, o, e, y, h) { this.arm(0, x, o, e, y, h); this.arm(1, x, o, e, y, h); }
  // leg: x = swing (negative forward), k = knee, o = apart, f = toes down, y = knee and toes turned out
  leg(j, x, k = 0.2, o = 0, f = 0, y = 0) { const T = this.m.tgt, n = N[j], g = SG[j]; T['leg' + n + 'X'] = x; T['leg' + n + 'Z'] = g * o; T['knee' + n] = k; T['foot' + n + 'X'] = f; T['leg' + n + 'Y'] = g * y; }
  legs(x, k, o, f, y) { this.leg(0, x, k, o, f, y); this.leg(1, x, k, o, f, y); }
  // foot contact in body space (feet of the model at y 0): x is outward, pitch > 0 lifts the heel
  foot(j, x, z, { y = 0, pitch = 0, yaw = 0.12, tag = 'stand', knee = 0.35, fast = false, slip = false } = {}) {
    const c = this.feet[j], g = SG[j]; c.on = true; c.space = 'body'; c.fast = fast; c.k = 1; c.slip = slip;
    const lift = pitch > 0 ? Math.sin(pitch) * 0.2 : -Math.sin(pitch) * 0.09;
    c.set = tag; c.pos.set(g * x, y + (this.zoom ? ankle(pitch) : ANKLE + lift), z); c.pitch = pitch; c.yaw = g * yaw; c.pole.set(g * knee, 0.1, 1);
  }
  stand(w = 0.165, z0 = 0, z1 = 0, o = {}) { this.foot(0, w, z0, o); this.foot(1, w, z1, o); }
  // hand contact: the middle of the mitten goes to (x, y, z). dir = where the fingers point, palm = where the palm faces
  hand(j, x, y, z, { space = 'body', tag = space, dir = null, palm = null, pole = null, k = 1, fast = false, slip = false, near = 1, max = LIMB_MAX, big = 1, shrug = SHRUG } = {}) { // space 'body' moves with his body, 'foot' is the floor he stands on, 'world' the level. slip: out of reach, the hold slides up or down
    const c = this.hands[j], g = SG[j]; c.on = true; c.space = space; c.set = tag; c.k = k; c.fast = fast; c.slip = slip; c.near = near; c.max = max; c.big = big; c.shrug = shrug;
    if (space === 'world') c.pos.set(x, y, z); else c.pos.set(g * x, y, z);
    if (pole) c.pole.copy(pole); else c.pole.set(g * 0.8, -0.7, -0.5);
    c.aim = !!dir; if (dir) { c.dir.copy(dir); c.palm.copy(palm || _s.set(0, -1, 0)); }
  }
  drop(list, j) { list[j].on = false; }

  // Grips: `homes` = where each hold would ideally be now, in the support's own flat coordinates. Returns held positions + lift.
  hold(key, homes, vu, vv, dt, { thr = 0.17, ahead = 0.24, snap = null, reset = false, rush = 0, lead = -1, quick = 1, over = 0 } = {}) { // rush: a hold left this far behind is let go even while the other limb is moving; over: land this much of the reach's own time further ahead, sideways
    let G = this.grips.get(key);
    if (!G || reset || G.frame !== this.frameN - 1) this.grips.set(key, (G = { list: homes.map(([u, v]) => { const q = { u, v, t: 1, d: 0.1, fu: u, fv: v, tu: u, tv: v, lift: 0 }; if (snap) snap(q); q.tu = q.u; q.tv = q.v; return q; }), last: -1 }));
    G.frame = this.frameN;
    const sp = Math.hypot(vu, vv); let busy = false;
    G.list.forEach((q, i) => {
      if (Math.hypot(homes[i][0] - q.u, homes[i][1] - q.v) > 1.1) { q.u = homes[i][0]; q.v = homes[i][1]; q.t = 1; if (snap) snap(q); q.tu = q.u; q.tv = q.v; }
      if (q.t < 1 && sp < 0.15) { // he stopped in the middle of a reach that was meant to run ahead of him: end it where he needs it now
        const k = smooth(q.t); if (k < 0.85) { const u = q.u, v = q.v; q.u = homes[i][0]; q.v = homes[i][1]; if (snap) snap(q); q.tu = q.u; q.tv = q.v; q.fu = (u - q.tu * k) / (1 - k); q.fv = (v - q.tv * k) / (1 - k); q.u = u; q.v = v; }
      }
      if (q.t < 1) { q.t = Math.min(1, q.t + dt / q.d); const k = smooth(q.t); q.u = lerp(q.fu, q.tu, k); q.v = lerp(q.fv, q.tv, k); q.lift = bump(q.t); busy = q.t < 0.8 || busy; } else q.lift = 0;
    });
    if (!busy || rush) {
      let best = -1, far = busy ? rush : sp > 0.15 ? thr : thr * 0.55;
      G.list.forEach((q, i) => { const e = Math.hypot(homes[i][0] - q.u, homes[i][1] - q.v) - (i === G.last && G.list.length > 1 ? (over && lead >= 0 ? 0.03 : 0.12) : 0) + (i === lead ? (over ? 0.06 : 0.04) : 0); if (q.t >= 1 && e > far) { far = e; best = i; } });
      if (best >= 0) {
        const q = G.list[best], a = sp > 0.15 ? ahead / sp : 0; q.fu = q.u; q.fv = q.v; q.t = 0; q.d = sp > 0.15 ? clamp((0.4 * quick) / (sp + 0.6), 0.085, 0.2) : 0.13;
        const keepU = q.u, keepV = q.v; q.u = homes[best][0] + vu * (a + over * q.d); q.v = homes[best][1] + vv * a; if (snap) snap(q); q.tu = q.u; q.tv = q.v; q.u = keepU; q.v = keepV; G.last = best;
        if (Math.hypot(q.tu - q.fu, q.tv - q.fv) < 0.03) q.t = 1;
      }
    }
    return G.list;
  }

  // ------------------------------------------------------------ frame
  frame(dt, p, sp) {
    const m = this.m, T = m.tgt, st = p.state;
    // The shell can turn or tilt relative to the seated driver. Cull only
    // the boot pivots, leaving each wardrobe item's own visibility intact.
    const kart = st === 'mounted' && rideType(p.mounted);
    // Older karts flip away from the driver during a tumble.
    const exposed = kart && (p.mounted.heroTrick?.up > 0 || Math.cos(p.mounted.kb?.tumble || 0) < 0.9);
    const seated = (kart === 'ladmobile' || kart === 'lassmobile') && !exposed;
    if (seated || this.inFootwell) for (const boot of m.boots) boot.visible = !seated;
    this.inFootwell = seated;
    this.zoom = !!m.powerWear?.boots?.on; this.thick += ((this.zoom && ON_SOLES.has(st) ? LIFT : 0) - this.thick) * (1 - Math.exp(-dt / 0.05)); if (this.thick < 1e-4) this.thick = 0;
    this.frameN = (this.frameN || 0) + 1; this.dt = dt; this.p = p; this.sp = sp;
    if (st !== this.st) { this.prev = this.st; this.st = st; this.onState(st, this.prev, p); }
    const air = !p.grounded; if (!air && this.air) { this.landT = 0; this.landK = sat((-this.vy - 3) / 17); } this.air = air; if (air) this.vy = p.vel.y; this.landT += dt;
    // velocity in the hero's own directions, for sway and for shimmying
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw), k = 1 - Math.exp(-dt / 0.06);
    this.latV += (p.vel.x * c - p.vel.z * s - this.latV) * k; this.fwdV += (p.vel.x * s + p.vel.z * c - this.fwdV) * k;
    for (const key in T) T[key] = 0;
    T.elbL = T.elbR = T.kneeL = T.kneeR = NaN; T.capeX = 0.22;
    m.direct = null; m.mien = null; m._sleep = false; this.arc = null; this.dt = dt;
    for (const q of [...this.hands, ...this.feet]) q.on = false;
    this.pose(dt, p, sp, T, st);
    this.finishPose(dt, p, sp, T, st);
    this.apply(dt, p, sp);
    this.swoosh.update(dt, p, this);
    const C = st === 'windup' ? p._charge : null, kick = C?.kind === 'skykick', all = C?.kind === 'tornado'; this.lines.update(dt, C, C ? kick ? [m.boots[1]] : all ? m.mittens : [m.mittens[0]] : [], all ? 1.3 : 0.85, all ? 0.4 : 0.14);
  }
  dispose() { this.swoosh.dispose(); this.lines.dispose(); }
  onState(st, prev, p) {
    if (st === 'idle') this.idleT = this.aloneT = this.dozeK = 0;
    if (st === 'ledge') { this.shim = 0; this.last.copy(p.pos); }
    if (st === 'roll') this.rollA = 0;
  }
  // knees and elbows for poses that only speak the classic joint names (suits, gear)
  finishPose(dt, p, sp, T, st) {
    for (const n of N) {
      const x = T['leg' + n + 'X'], a = T['arm' + n + 'X'];
      if (Number.isNaN(T['knee' + n])) T['knee' + n] = x < 0 ? 0.12 + 0.7 * Math.min(1.7, -x) : 0.1 + 0.6 * x;
      if (Number.isNaN(T['elb' + n])) T['elb' + n] = 0.22 + 0.12 * Math.min(2, Math.abs(a));
    }
  }

  // ------------------------------------------------------------ poses
  pose(dt, p, sp, T, st) {
    const m = this.m, t = m.time, s = p.stateTime || 0, vy = p.vel.y;
    if (m.suitPose(st, T, p, dt, { air: () => this.airPose(p, T), tuck: () => this.ball(T) })) return this.layers(dt, p, sp, T, st);
    switch (st) {
      case 'idle': case 'land': this.idle(dt, p, sp, T); break;
      case 'getup': if (p._feetFirst) { const k = 1 - smooth(s / 0.22); T.bodyY = -0.25 * k; T.torsoX = lerp(0.12, -0.32, k * k); T.headX = 0.1 * k; T.torsoY = 0.3 * k; this.stand(0.19, 0.3 * k, 0.08 * k); this.arm(0, -0.3 * k, 0.4 + 0.5 * k, 0.5); this.arm(1, -0.8 * k, 0.4 + 0.6 * k, 0.6); break; } { // push up off the belly: hands on the floor, feet gather underneath
        const f = sat(s / 0.22), k = 1 - smooth(f);
        T.torsoX = 0.95 * k + 0.1; T.headX = -0.5 * k; T.bodyY = -0.2 * k; T.bodyZ = -0.1 * k; this.stand(0.19, -0.1 * k, 0.05 * k);
        for (const j of [0, 1]) this.hand(j, 0.3, 0.12, 0.42, { k, space: 'foot', tag: 'floor', dir: _a.set(0, -0.25, 1), palm: _b.set(0, -1, 0) });
        break;
      }
      case 'run': this.run(sp, dt); this.brace(p, T, t); break;
      case 'skid': this.skid(p, T, s); break;
      case 'brake': this.brakes(p, sp, T, s); break;
      case 'crouch': this.crouch(dt, p, sp, T); break;
      case 'crouchslide': { // baseball slide: lead boot out in front, other knee folded, a hand trailing on the floor
        const wob = Math.sin(t * 22) * 0.02;
        T.bodyY = -0.26 + wob * 0.4; T.bodyZ = 0.055; T.torsoX = -0.72; T.torsoY = 0.18; T.headX = 0.53; T.headY = -0.16; T.capeX = 0.6; T.mouth = 0.5;
        this.foot(1, 0.14, 0.43, { pitch: -0.45, yaw: 0.05, tag: 'slide' }); this.foot(0, 0.155, 0.15, { pitch: 0.08, yaw: 0.13, knee: 0.18, tag: 'slide' });
        this.hand(0, 0.42, 0.13, -0.3, { space: 'foot', tag: 'floor', dir: _a.set(-0.5, -0.5, -0.7), palm: _b.set(0, -1, 0) }); this.arm(1, -1.0, 1.05, 0.7);
        break;
      }
      case 'jump': case 'walljump': case 'bounce': case 'airjump': this.airPose(p, T, st); break;
      case 'jump2': // both arms thrown up, legs scissored
        if (vy > 0) { this.arms(-2.55, 0.75, 0.3); this.stretch(0.3); this.leg(0, -1.15, 1.35, 0, 0.35); this.leg(1, 0.55, 0.75, 0, 0.6); T.mouth = 0.8; T.capeX = 0.4; T.headX = -0.12; T.torsoX = -0.06; } else this.airPose(p, T, st);
        break;
      case 'jump3': case 'rollout': case 'poundjump': {
        const dur = st === 'jump3' ? 0.7 : st === 'rollout' ? 0.45 : 0.6, f = s / dur;
        if (f < 1) {
          if (st === 'poundjump') { T.torsoX = -0.05; this.arms(-2.6, 0.6, 0.5, 0.3); this.legs(0.1, 0.35, 0.02, 0.7); T.mouth = 0.8; m.direct = { spinY: TAU * 2 * easeOut(f * 0.95) }; }
          else { this.ball(T, bump(Math.min(1, f * 1.15)) ** 0.35); m.direct = { flipX: TAU * this.flipEase(f) }; }
        } else { this.airPose(p, T, st); if (vy > -14) { this.arms(-0.3, 1.45, 0.25); this.leg(0, -0.4, 0.5, 0.18); this.leg(1, -0.1, 0.5, 0.18); } } // star on the way down
        break;
      }
      case 'backflip': {
        // Push off the tucked toes, throw both hands up, then fold for the rotation.
        const f = s / 0.8, push = 1 - smooth(s / 0.15);
        if (f < 1) {
          this.ball(T, Math.sqrt(bump(Math.min(1, f * 1.1))) * (1 - push));
          T.bodyZ -= 0.17 * push; T.bodyY -= 0.15 * push;
          T.torsoX += 0.72 * push; T.headX -= 0.96 * push;
          if (s < 0.19) {
            const swing = bump(s / 0.19);
            this.arms(-0.55 - 2.15 * swing, 0.5, 0.46);
            this.legs(0.48 * push - 1.62 * (1 - push), 0.38 + 1.25 * (1 - push), 0.035, 0.52 * push);
          }
          m.direct = { flipX: -TAU * this.flipEase(f) };
        } else this.airPose(p, T, st);
        break;
      }
      case 'sideflip': { // a cartwheel in the air: open, not tucked
        const f = s / 0.65;
        if (f < 1) { const d = (this.sideDir ??= Math.sign(m.yawRate || 1) * -1); this.arms(-0.3, 1.75, 0.15); this.leg(0, -0.35, 0.45, 0.55, 0.4); this.leg(1, -0.35, 0.45, 0.55, 0.4); T.headX = 0.1; T.mouth = 0.6; m.direct = { flipZ: TAU * this.flipEase(f) * d }; } else { this.sideDir = null; this.airPose(p, T, st); }
        break;
      }
      case 'longjump': { // stretched out flat, then the boots swing through for the landing
        const k = smooth((-vy + 1) / 8);
        const push = 1 - smooth(s / 0.14);
        T.flipX = lerp(0.85, -0.12, k) * (1 - push); T.torsoX = lerp(0.1, 0.35, k) + 0.84 * push; T.headX = lerp(-0.75, -0.25, k); T.mouth = 0.6; T.capeX = 1.2;
        T.bodyY = -0.18 * push; T.bodyZ = -0.14 * push;
        this.arms(lerp(1.15, -1.3, k), lerp(0.5, 0.55, k), 0.25); this.leg(0, lerp(0.75, -1.05, k), lerp(0.35, 0.45, k), 0.06, lerp(0.9, -0.2, k)); this.leg(1, lerp(0.2, -0.85, k), lerp(0.75, 0.5, k), 0.06, lerp(0.7, -0.2, k));
        break;
      }
      case 'dive': { const nose = clamp(vy * 0.035, -0.45, 0.3); T.flipX = 1.4 - nose; T.headX = -0.95; T.mouth = 0.5; T.capeX = 1.3; this.arms(-2.75, 0.42, 0.12); this.stretch(0.3); const f = Math.sin(t * 20) * 0.1; this.leg(0, 0.18 + f, 0.18, 0.06, 0.95); this.leg(1, 0.18 - f, 0.18, 0.06, 0.95); break; }
      case 'slide': if (p._feetFirst) { this.pose(dt, p, sp, T, 'crouchslide'); return; } { // on his belly, arms out in front, boots kicking behind
        const b = Math.abs(Math.sin(t * 17)) * 0.025 * sat(sp / 6);
        T.flipX = 1.5; T.pivD = -0.45 + b; T.headX = -1.12; T.capeX = 1.4; T.mouth = 0.6; this.arms(-2.6, 0.62, 0.2); this.stretch(0.3);
        const f = Math.sin(t * 15) * 0.22 * sat(sp / 5); this.leg(0, 0.12, 0.45 + f, 0.1, 0.9); this.leg(1, 0.12, 0.45 - f, 0.1, 0.9); break;
      }
      case 'pound': {
        if (p.poundPhase === 0) { this.ball(T, 1); m.direct = { flipX: TAU * smooth(s / 0.18) }; }
        else { const q = Math.sin(t * 44) * 0.03; T.bodyY = 0.06; T.torsoX = 0.18; T.headX = 0.16; this.legs(-1.75, 0.55 + q, 0.16, -0.35); this.arms(-0.9, 1.15 + q, 1.5, 0, 0); T.mouth = 0.2; T.capeX = -0.3; T.hatS = 0.12; } // seat first, knees up
        break;
      }
      case 'poundLand': { // lands on his seat, legs out, then rocks back up onto his feet
        const up = smooth((s - 0.12) / 0.14), k = 1 - up;
        T.bodyY = -0.255 * k; T.torsoX = lerp(0.1, 0.28, up); T.headX = 0.15 * k; T.mouth = 0.3; T.capeX = 0.5;
        this.foot(0, 0.24, 0.4 * k, { pitch: -0.55 * k, yaw: 0.35, tag: 'pl' }); this.foot(1, 0.24, 0.4 * k, { pitch: -0.55 * k, yaw: 0.35, tag: 'pl' });
        this.arms(-0.25, 1.25 * k + 0.25, 0.5); break;
      }
      case 'wallslide': { // facing the wall: both mittens and one boot braking on it
        const j0 = Math.sin(t * 30) * 0.012; T.spinY = Math.PI; T.bodyZ = 0.02; T.torsoX = -0.12; T.headX = -0.2; T.headY = 0.75; T.capeX = -0.3; T.mouth = 0.45;
        const d = (p.radius || 0.4) / (p.scale || 1);
        this.hand(0, 0.36, 1.1 + j0, d - 0.09, { tag: 'wall', dir: _a.set(-0.25, 1, 0.1), palm: _b.set(0, 0, 1) }); this.hand(1, 0.36, 0.9 - j0, d - 0.09, { tag: 'wall', dir: _a.set(0.5, 1, 0.1), palm: _b.set(0, 0, 1) });
        this.leg(0, -1.25, 1.25, 0.18, -0.5, 0.35); this.leg(1, -0.55, 1.1, 0.12, 0.1, 0.3); break;
      }
      case 'ledge': this.ledge(dt, p, T); break;
      case 'climb': case 'climbUp': this.mantle(p, T, st); break;
      case 'slopeslide': { // sitting back on his heels, surfing the slope
        const f = Math.sin(t * 9), g = Math.sin(t * 21) * 0.02;
        T.bodyY = -0.24 + g; T.torsoX = -0.2; T.headX = 0.05; T.torsoZ = f * 0.08; T.mouth = 0.7; T.capeX = 0.8; this.stand(0.17, 0.33, 0.24, { pitch: -0.22, tag: 'slope' });
        this.arm(0, -0.75, 1.15 + f * 0.25, 0.5); this.arm(1, -0.75, 1.15 - f * 0.25, 0.5); break;
      }
      case 'glide': { const b = clamp(m.yawRate * -0.18, -0.4, 0.4), f = Math.sin(t * 5) * 0.05; T.flipX = 1.0; T.torsoZ = b; T.headX = -0.88; T.capeX = 0.45 + Math.sin(t * 14) * 0.05; T.wingFlap = 0.6; this.arms(-0.35, 1.4 + f, 0.12); this.leg(0, 0.25 + f, 0.4, 0.07, 0.9); this.leg(1, 0.42 - f, 0.6, 0.07, 0.9);
        if (m.powerWear?.cape?.on) { T.flipX = 0.86; T.headX = -0.5; this.arms(-0.05, 1.7 + f, 0.05); this.leg(0, 0.1 + f, 0.25, 0.07, 0.7); this.leg(1, 0.24 - f, 0.35, 0.07, 0.7); } break; } // the Gilded Cape is his wing: it runs along both arms into his fists, over his feet
      case 'hurt': { const f = Math.sin(t * 26) * 0.25; T.torsoX = -0.4; T.headX = -0.3; T.flipX = -0.3; this.arm(0, -1.6 + f, 1.0, 0.7); this.arm(1, -1.6 - f, 1.0, 0.7); this.leg(0, -1.1 - f * 0.6, 0.5, 0.25, -0.4); this.leg(1, -0.7 + f * 0.6, 0.6, 0.25, -0.3); T.mouth = 1; T.capeX = 0.9; break; }
      case 'bonk': { const k = bump(s / 0.45); T.torsoX = -0.35; T.headX = -0.45 * k; T.headZ = Math.sin(t * 22) * 0.12; this.arms(-1.3, 1.1, 0.6); this.leg(0, -0.9, 0.5, 0.2, -0.3); this.leg(1, -0.6, 0.6, 0.2, -0.3); T.mouth = 1; T.capeX = 0.9; m.direct = { flipX: -0.75 * k }; break; }
      case 'launched': {
        if (m.held && m.weaponLive?.grapple) { this.towed = s; const f = Math.sin(t * 11) * 0.12; T.torsoX = 0.2; T.capeX = 1.1; T.mouth = 0.6; this.arm(0, 0.5, 0.75 + f, 0.3); this.leg(0, 0.28 + f, 0.25, 0.1, 0.8); this.leg(1, 0.12 - f, 0.38, 0.1, 0.8); break; } // on the grappling hook's rope: arm out ahead, legs streaming behind
        if (s < (this.towed || 0)) this.towed = 0; this.ball(T, 1); m.direct = { flipX: ((s - (this.towed || 0)) * 13) % TAU }; break;
      }
      case 'swim': this.swim(dt, p, sp, T, t); break;
      case 'held': { const f = Math.sin(t * 9); this.arm(0, -1.9 + f * 0.25, 1.0, 0.7); this.arm(1, -1.9 - f * 0.25, 1.0, 0.7); this.leg(0, -0.35 + f * 0.55, 0.6, 0.12, 0.3); this.leg(1, -0.35 - f * 0.55, 0.6, 0.12, 0.3); T.headX = -0.2; T.headZ = f * 0.06; T.mouth = 0.8; T.capeX = 0.9; break; }
      case 'mounted': if (this.m.riderPose === 'run') this.onFoot(dt, p, sp, T); else this.mounted(p, T, t, sp); break;
      case 'dead': this.dead(p, T, t); break;
      case 'spin': case 'airspin': this.spin(p, T, st, s); break;
      case 'sweep': case 'slidekick': case 'runpunch': case 'whirl': case 'airwhirl': case 'standkick': case 'burstkick': case 'downpunch': case 'flipkick': case 'flykick': case 'backkick': case 'bigpunch': case 'tornado': case 'skykick': this.strike(p, T, st, s); break;
      case 'windup': this.windup(dt, p, sp, T, s); break;
      case 'twirl': {
        T.mouth = 0.5; T.capeX = 1.3; T.headX = 0.08; const up = vy > 0;
        if (up) { this.arms(-2.6, 0.62, 0.35, 0.25); this.legs(0.08, 0.2, 0.0, 0.95); } else { this.arms(-0.25, 1.5 + Math.sin(t * 20) * 0.07, 0.1); this.leg(0, -0.75, 1.4, 0.05, 0.6, 0.5); this.leg(1, 0.1, 0.2, 0.02, 0.9); }
        this.twA = (s < 0.02 ? 0 : this.twA || 0) + dt * (up ? 22 : p._lastInput?.jump?.held ? 13 : 6); m.direct = { spinY: this.twA % TAU }; break;
      }
      case 'roll': this.roll(dt, p, sp, T); break;
      case 'tiptoe': this.tiptoe(dt, p, sp, T, t); break;
      case 'ladder': case 'net': this.climbPlane(dt, p, T, st); break;
      case 'pole': this.climbPole(dt, p, T); break;
      case 'polePerch': { const w = Math.sin(t * 2.3), w2 = Math.sin(t * 3.7) * 0.4; T.bodyY = -0.2; T.torsoX = 0.28; T.torsoZ = w * 0.07; T.headX = -0.18; T.headZ = -w * 0.06; T.mouth = 0.3; T.capeX = 0.5; this.foot(0, 0.085, 0.02, { yaw: 0.35, knee: 1.3, tag: 'perch' }); this.foot(1, 0.085, 0.02, { yaw: 0.35, knee: 1.3, tag: 'perch' }); this.arm(0, -0.25 + w2 * 0.3, 1.3 + w * 0.2, 0.3); this.arm(1, -0.25 - w2 * 0.3, 1.3 - w * 0.2, 0.3); break; }
      case 'bars': this.bars(dt, p, T, t); break;
      case 'rope': this.rope(dt, p, T, t); break;
      default: this.airPose(p, T, st);
    }
    if (p._squat) this.squat(T, st);
    this.layers(dt, p, sp, T, st);
  }
  // an attack begun in a crouch: the same movement with his knees folded and his head down, inside the low capsule
  squat(T, st) {
    if (st === 'windup' && this.p._charge?.kind === 'skykick') return;
    const turn = T.torsoY;
    this.tuck(T);
    T.torsoY = turn * 0.45; T.headY = -T.torsoY * 0.75;
    this.stand(0.15, -0.28, -0.36, { pitch: 0.16, yaw: 0.12, knee: 0.12, tag: 'crouch' });
    if (st === 'spin') T.mouth *= 0.6;
    for (const h of this.hands) if (h.on) h.pos.y -= 0.32;
    if (this.m.direct && 'bodyY' in this.m.direct) this.m.direct.bodyY = T.bodyY; if (this.m.direct && 'torsoX' in this.m.direct) this.m.direct.torsoX = T.torsoX;
  }
  flipEase(f) { f = sat(f); return f < 0.5 ? 0.5 * (2 * f) ** 1.6 : 1 - 0.5 * (2 * (1 - f)) ** 1.6; }
  // tucked ball for flips: chin down, knees up, mittens on the shins
  ball(T, k = 1) {
    this.legs(-2.0 * k, 1.9 * k, 0.05, 0.25 * k); T.torsoX = 0.45 * k; T.headX = 0.55 * k; T.bodyZ = -0.16 * k; T.hatS = -0.1 * k; T.capeX = 0.3;
    for (const j of [0, 1]) { this.arm(j, -1.1 * k, 0.35, 1.1); this.hand(j, 0.3, 0.52, 0.36, { tag: 'shin', k: smooth((k - 0.4) / 0.4), dir: _a.set(-SG[j] * 0.75, -0.35, 0.3), palm: _b.set(-SG[j] * 0.3, 0, -1) }); }
  }
  airPose(p, T, st) {
    const vy = p.vel.y, t = this.m.time, run = sat((this.sp - 9.5) / 2) * (p.sprinting ? 1 : 0);
    if (st === 'airjump') { T.wingFlap = 1; }
    if (vy > 0) {
      T.capeX = 0.3; T.mouth = 0.6;
      if (st === 'bounce') { this.arms(-2.5, 0.75, 0.3); this.legs(0.12, 0.25, 0.08, 0.8); T.headX = -0.15; return; }
      // the classic leap: one fist up, one knee up. It hangs a little as the rise runs out
      const k = sat(vy / 9); T.torsoX = lerp(0.05, -0.08, k) + run * 0.2; T.torsoY = 0.25 * k; T.headX = -0.1 * k; T.headY = -0.2 * k;
      this.arm(0, lerp(-1.6, -2.65, k), lerp(0.85, 0.6, k), 0.3); this.stretch(0.3 * k, 0); this.arm(1, lerp(-0.2, 0.55, k), lerp(0.8, 0.5, k), 0.75);
      this.leg(0, lerp(-0.7, -1.2, k), lerp(0.9, 1.35, k), 0.03, 0.35); this.leg(1, lerp(0.05, 0.5, k), lerp(0.6, 0.85, k), 0.03, 0.7);
      if (run) { this.leg(0, -1.35, 0.8, 0.03, 0); this.leg(1, 0.95, 0.9, 0.03, 0.8); }
      if (st === 'airjump') { this.arms(-1.9, 1.0, 0.4); }
    } else { // falling: arms float up and out, legs hang and paddle, reaching down for the ground
      const f = sat(-vy / 15), w = Math.sin(t * 17) * f; T.capeX = 0.9; T.mouth = 0.3 + 0.4 * f; T.torsoX = 0.06; T.headX = 0.12 * (1 - f);
      this.arm(0, -0.55, 1.15 + 0.5 * f + 0.22 * w, 0.45); this.arm(1, -0.55, 1.15 + 0.5 * f - 0.22 * w, 0.45);
      this.leg(0, -0.55 + 0.12 * w, 0.75, 0.1, 0.25); this.leg(1, 0.0 - 0.12 * w, 0.6, 0.1, 0.45);
    }
  }
  idle(dt, p, sp, T) {
    const hurry = sat((sp - 0.3) / 0.8);
    if (hurry > 0.3) { this.idleT = 0; this.run(sp, dt); return; }
    this.idleT += dt;
    idles(this, p, T, dt);
    // landing: the knees take the weight, then spring back
    const u = this.landT / 0.26; if (u < 1) { const k = Math.sin(Math.PI * Math.sqrt(u)) * (0.35 + 0.65 * this.landK); T.bodyY -= 0.17 * k; T.torsoX += 0.3 * k; T.headX -= 0.18 * k; this.arms(0.35 * k, 0.2 + 0.75 * k, 0.45); this.stand(0.165 + 0.05 * k, 0, 0); }
  }
  // walking, the normal run and the fast run are one gait: planted feet move back at exactly the ground speed, so they never skate
  run(sp, dt) {
    const m = this.m, T = m.tgt, p = this.p, burst = p.sprinting && p.sprintT < 0.3 ? 1 - p.sprintT / 0.3 : 0;
    const fast = this.sprintK += ((p.sprinting ? sat((sp - 6.5) / 3.5) : 0) - this.sprintK) * (1 - Math.exp(-dt / 0.09)), k = sat(sp / 8.5), walk = 1 - smooth((sp - 1.8) / 3.2);
    const cycle = Math.min(3.9, 0.45 + 0.2 * sp + 0.0125 * sp * sp), prev = m.phase;
    m.phase += (Math.max(sp, 0.35) / cycle) * TAU * (1 + burst * 0.8) * dt;
    const u0 = m.phase / TAU, A = lerp(lerp(0.13, 0.2, sat(sp / 2)), 0.29 + 0.05 * fast, smooth((sp - 1.5) / 5)), duty = clamp((2 * A) / cycle, 0.16, 0.62);
    const H = lerp(0.07, 0.2 + 0.07 * fast, smooth((sp - 1.5) / 6)), heel = 1;
    for (const j of [0, 1]) {
      const u = (u0 + (j ? 0.5 : 0)) % 1; let z, y = 0, a;
      if (u < duty) { const v = u / duty; z = A - 2 * A * v; a = v < 0.25 ? -0.3 * (1 - v * 4) * (0.4 + 0.6 * k) : v > 0.55 ? 0.75 * ((v - 0.55) / 0.45) ** 1.5 * (0.5 + 0.5 * k) : 0; }
      else { const v = (u - duty) / (1 - duty), e = smooth(v); z = lerp(-A, A, e) - 0.2 * k * heel * bump(v * 1.5) * (1 - v) + 0.1 * k * bump((v - 0.35) / 0.65); y = H * bump(v ** 0.8); a = lerp(0.75 * (0.5 + 0.5 * k), -0.3 * (0.4 + 0.6 * k), smooth(v * 1.1)) + (0.55 + 0.25 * fast) * k * bump(v * 1.7) * heel; }
      if (this.zoom && this.step[j] < duty && u >= duty && u < duty + 0.3 && sp > ZOOM && p.grounded) m.powerWear.push(j, -A - 0.1); this.step[j] = u; // the kick of the zoom run
      this.foot(j, lerp(0.14, 0.11, k), z, { y, pitch: a, yaw: 0.08, tag: 'gait', fast: true, knee: 0.15 });
      const c = Math.cos(TAU * (u - duty * 0.5 + 0.25) - Math.PI / 2 + 0.35), fwd = -c; // arms swing against the leg on the same side
      const amp = lerp(0.45, 0.95 + 0.25 * fast, k);
      this.arm(j, -0.1 * k - fwd * amp * -1, lerp(0.2, 0.34, k), lerp(0.4, 1.15 + 0.25 * fast, k) + 0.25 * k * sat(-c), 0.22 * k);
    }
    const ph = TAU * 2 * (u0 - duty * 0.5), c = Math.cos(m.phase), bob = Math.cos(ph);
    T.bodyY = lerp(-0.055 - bob * 0.05 - 0.02 * fast, -0.015 + bob * 0.018, walk); T.bodyX = -c * 0.03 * walk;
    T.torsoX = 0.05 + 0.19 * k + 0.24 * fast + 0.25 * burst; T.torsoY = Math.sin(m.phase + 0.6) * lerp(0.08, 0.2, k); T.torsoZ = c * 0.05;
    T.headX = -0.08 * k - 0.24 * fast - 0.18 * burst; T.headY = -T.torsoY * 0.8; T.headZ = -c * 0.03; T.bodyZ = -0.05 * fast;
    T.capeX = 0.3 + 0.6 * k; T.mouth = 0.15 * k + 0.55 * fast;
    if (sp > 3.5 && Math.floor(prev / Math.PI) !== Math.floor(m.phase / Math.PI)) m._footstep(sp);
    // turning on the spot or landing into a run still dips the knees a little
    const u = this.landT / 0.2; if (u < 1) T.bodyY -= 0.07 * bump(u) * (0.3 + 0.7 * this.landK);
  }
  // In a skirt, dress, kilt, coat or robe a running stride or a jump lifts the knee and the heel only as high as the garment's hinge (drape.js), so the cloth
  // can always swing out over them instead of the leg going through it. Each garment's own fit (the leg and boot sizes it keeps clear of) sets
  // the limit; nothing changes while the stride stays under it.
  underRoof(R, j, bend, st) {
    const m = this.m, hip = m.legs[j], L = m.limbs.leg[j], S = R.S, q0 = _r0.copy(hip.quaternion), b0 = _r1.copy(m.boots[j].quaternion), inv = _r2.copy(m.torso.quaternion).invert(), top = HINGE - 0.01, heel = 0;
    const G = m.bodyG.position, sole = (f) => { _r3.copy(q0).slerp(m.torso.quaternion, f); L.pointsOf(bend * (1 - f), st, _k0, _k1); return _k1.applyQuaternion(_r3).y + hip.position.y + G.y + PIV + this.thick; }, ground = this.zoom ? ankle(0) : ANKLE, s0 = sole(0), floor = Math.min(s0, ground);
    const over = (f) => {
      _r3.copy(q0).slerp(m.torso.quaternion, f); L.pointsOf(bend * (1 - f), st, _k0, _k1); _r4.copy(_r3).invert().multiply(q0).multiply(b0); // the boot keeps its own lie (its toe does not dig into the floor)
      const y = (p, r) => p.applyQuaternion(_r3).add(hip.position).sub(m.torso.position).applyQuaternion(inv).y / S + r - top;
      return Math.max(y(_k0, R.B.leg[2]), y(_k2.set(0, -0.01 * S, -0.06 * S).applyQuaternion(_r4).add(_k1), R.B.boot + heel), y(_k2.set(0, -0.03 * S, 0.09 * S).applyQuaternion(_r4).add(_k1), R.B.boot + heel));
    };
    // a leg unbent reaches further down: never through the floor; and a foot on the floor, or nearly, is left where it is
    if (s0 < ground + 0.04 || over(0) <= 0) return;
    let lo = 0, hi = MOST_FOLD; if (over(hi) <= 0) for (let n = 0; n < 7; n++) { const f = (lo + hi) / 2; if (over(f) > 0) lo = f; else hi = f; } // (it never goes quite straight: a stiff leg in the swing would look worse than a touch of cloth)
    if (sole(hi) < floor) { let a = 0, b = hi; for (let n = 0; n < 7; n++) { const f = (a + b) / 2; if (sole(f) < floor) b = f; else a = f; } hi = a; }
    hip.quaternion.copy(q0).slerp(m.torso.quaternion, hi); L.set(bend * (1 - hi), st); m.boots[j].quaternion.copy(_r4.copy(hip.quaternion).invert().multiply(q0).multiply(b0));
  }
  brace(p, T, t) { // leaning on something that will not move: palms flat on it, feet still working
    if (!(p._brace && p.wallT < 0.025) || this.m.carryMode || this.m.held) return;
    const k = p._brace, w = Math.sin(t * 7), d = ((p.radius || 0.4) + 0.02) / (p.scale || 1);
    T.torsoX = lerp(T.torsoX, 0.12 + 0.025 * w, k); T.headX = lerp(T.headX, -0.08, k); T.bodyY = lerp(T.bodyY, -0.08 + 0.012 * w, k); T.bodyZ = lerp(0, -0.13, k); T.torsoY *= 1 - k; T.headY *= 1 - k;
    for (const j of [0, 1]) this.hand(j, 0.27, 0.9 + 0.02 * w * SG[j], d - 0.09, { k, space: 'foot', tag: 'push', dir: _a.set(0, 0.9, 0.35), palm: _b.set(0, 0, 1) });
  }
  brakes(p, sp, T, s) { // the end of a run: heels down, weight back, coming upright again as the speed goes
    const k = easeOut(s / 0.08) * smooth(0.25 + sp / 7), w = Math.sin(this.m.time * 20) * 0.12 * k;
    T.bodyY = -0.1 * k; T.bodyZ = -0.1 * k; T.torsoX = -0.27 * k; T.headX = 0.1 * k; T.torsoY = 0.16 * k; T.mouth = 0.35 * k; T.capeX = 0.7 * k;
    this.foot(0, 0.17, 0.3 * k, { pitch: -0.42 * k, yaw: 0.12, tag: 'skid' }); this.foot(1, 0.18, 0.02 * k, { pitch: -0.12 * k, yaw: 0.35, tag: 'skid' });
    this.arm(0, -0.75 * k + w, 0.25 + 0.65 * k, 0.5); this.arm(1, -0.45 * k - w, 0.25 + 0.8 * k, 0.5);
  }
  skid(p, T, s) { // heels dug in, leaning back, arms windmilling for balance
    const h = p.skidHard ? 1.25 : 1, k = easeOut(s / 0.07), t = this.m.time, w = Math.sin(t * 24) * 0.25;
    T.bodyY = -0.13 * h * k; T.bodyZ = -0.12 * k; T.torsoX = -0.38 * h * k; T.headX = 0.12; T.mouth = 0.8; T.capeX = 0.8; T.torsoY = 0.25;
    this.foot(0, 0.17, 0.34 * k, { pitch: -0.5 * k, yaw: 0.15, tag: 'skid' }); this.foot(1, 0.19, 0.14 * k, { pitch: -0.28 * k, yaw: 0.35, tag: 'skid' });
    this.arm(0, -1.35 + w, 1.05, 0.45); this.arm(1, -0.7 - w, 1.25, 0.45);
  }
  // Fold forward over the hands, shins trailing under the seat. Keep each
  // knee in the plane of its own boot instead of opening the thighs sideways.
  tuck(T, moving = 0) {
    T.bodyY = -0.2 + 0.023 * moving;
    T.bodyZ = -0.21;
    T.torsoX = 1.06 + 0.035 * moving;
    T.headX = 0.3 - T.torsoX;
    T.hatS = -0.22;
  }
  crouch(dt, p, sp, T) {
    const m = this.m, mv = smooth((sp - 0.12) / 0.88);
    if (mv < 0.02) m.phase = 0;
    // Opposite hand and boot advance together. Use short steps so the
    // advancing ankle never crosses in front of the hip.
    const stride = 0.71, duty = 0.61;
    m.phase += sp * dt * TAU / stride;
    const u = m.phase / TAU, shift = Math.sin(m.phase) * mv;
    this.tuck(T, mv);
    T.bodyY += 0.005 * Math.sin(m.time * 2.8) + 0.012 * mv * Math.cos(2 * m.phase);
    T.bodyX = 0.025 * shift; T.torsoZ = 0.045 * shift; T.torsoY = -0.06 * shift;
    T.headY = -T.torsoY; T.headZ = -T.torsoZ; T.capeX = 0.29;
    for (const j of [0, 1]) {
      const f = (u + j * 0.5) % 1, h = (f + 0.5) % 1;
      const swing = sat((f - duty) / (1 - duty)), reach = sat((h - duty) / (1 - duty));
      const step = (phase, k) => phase < duty ? 1 - 2 * phase / duty : 2 * smooth(k) - 1;
      this.foot(j, 0.15, -0.35 - 0.02 * mv + 0.095 * mv * step(f, swing), {
        y: 0.055 * mv * bump(swing), pitch: 0.23 * mv * bump(swing),
        yaw: 0.08, knee: 0.09, tag: 'crouch', fast: mv > 0.6 });
      this.hand(j, 0.29, 0.125 + 0.079 * mv * bump(reach), 0.27 + 0.18 * mv * step(h, reach),
        { space: 'foot', tag: 'floor', fast: mv > 0.6, dir: _a.set(-0.14 * SG[j], -0.36, 1), palm: _b.set(0, -1, 0) });
    }
  }
  roll(dt, p, sp, T) { // a real ball: everything tucked round one centre that rolls along the floor without slipping
    const R = 0.6, s = p.stateTime || 0; T.pivD = R - PIV; T.bodyY = PIV - 0.62; T.bodyZ = -0.3; T.torsoX = 0.42; T.headX = 1.22; T.hatS = -0.42; T.capeX = 0.15; T.mouth = 0.1;
    this.legs(-2.1, 2.0, 0.05, 0.3);
    for (const j of [0, 1]) { this.foot(j, 0.16, 0.06, { y: 0.24, pitch: -0.5, knee: 0.5, tag: 'ball' }); this.arm(j, -1.3, 0.4, 1.2); this.hand(j, 0.33, 0.5, 0.2, { tag: 'shin', dir: _a.set(-SG[j] * 0.6, -0.5, 0.4), palm: _b.set(-SG[j] * 0.7, 0, -0.7) }); }
    this.rollA = (this.rollA || 0) + ((sp * dt) / (R * (p.scale || 1))) * smooth(0.35 + s / 0.08);
    this.m.direct = { flipX: this.rollA % TAU };
  }
  spin(p, T, st, s) { // one leg tucked, arms flung out, turning all the way through the hit window; the swoosh is the real hitbox
    const t = p._t || {}, dur = st === 'spin' ? t.spinTime || 0.333 : t.airSpinFloat || 0.267, f = sat(s / dur);
    const open = smooth(f * 7) * (1 - smooth((f - 0.82) / 0.18));
    for (const j of [0, 1]) this.arm(j, lerp(-0.2, -0.12, open), lerp(0.3, 1.5, open), 0.08); this.stretch(0.35 * open);
    T.mouth = 0.7 * open; T.capeX = 1.2; T.torsoX = 0.04; T.headX = -0.04; T.bodyY = -0.05 * bump(f * 1.1);
    if (st === 'spin') { if (this.sp < 3) this.foot(1, 0.03, 0.0, { pitch: 0.55 * open, yaw: 0.1, tag: 'spin' }); else this.leg(1, -0.05, 0.2, 0, 0.5); this.leg(0, -1.0 * open, 1.7 * open, 0.1, 0.7, 0.6 * open); }
    else { this.leg(0, -0.95 * open, 1.7 * open, 0.12, 0.7, 0.5 * open); this.leg(1, 0.15, 0.3, 0.05, 0.9); }
    this.m.direct = { spinY: TAU * 2 * (f * (2 - f) * 0.5 + f * 0.5) };
  }
  tiptoe(dt, p, sp, T, t) {
    const m = this.m;
    if (p._teeterT > 0) { // toes over the edge: arms circle, body tips and catches itself
      p._teeterT -= dt; const a = t * 15; this.stand(0.13, -0.02, -0.02, { pitch: 0.35, tag: 'teeter' }); T.torsoX = 0.28 + Math.sin(a) * 0.14; T.torsoZ = Math.sin(a * 0.5) * 0.12; T.headX = -0.1; T.bodyZ = -0.06; T.mouth = 0.9;
      this.arm(0, -1.4 + Math.sin(a) * 0.9, 1.1 + Math.cos(a) * 0.35, 0.2); this.arm(1, -1.4 + Math.sin(a + 2.4) * 0.9, 1.1 + Math.cos(a + 2.4) * 0.35, 0.2); return;
    }
    const mv = smooth(sp / 0.8), cycle = 0.62 + sp * 0.2, duty = 0.55, A = Math.min(0.27, cycle * duty * 0.5) * mv; m.phase += (sp / cycle) * TAU * dt; const u0 = m.phase / TAU;
    for (const j of [0, 1]) { // each step is picked right up and set down on the toes
      const u = (u0 + (j ? 0.5 : 0)) % 1, on = u < duty, v = on ? u / duty : (u - duty) / (1 - duty);
      this.foot(j, 0.12, on ? A - 2 * A * v : lerp(-A, A, smooth(v)), { y: on ? 0 : 0.2 * bump(v) * mv, pitch: on ? 0.55 : 0.55 + 0.25 * bump(v), yaw: 0.05, tag: 'tip', fast: true });
      const c = Math.sin(m.phase + (j ? Math.PI : 0)); this.arm(j, -0.85 + c * 0.18 * mv, 0.42, 1.55, 0.35, 0.65); // wrists dropped in front of the chest
    }
    T.torsoX = 0.14; T.headX = 0.02; T.bodyY = 0.05 + Math.cos(m.phase * 2) * 0.02 * mv; T.torsoZ = Math.sin(m.phase) * 0.06 * mv; T.headY = Math.sin(t * 1.3) * 0.25; T.mouth = 0.05;
  }
  swim(dt, p, sp, T, t) {
    const m = this.m; T.capeX = 1.0;
    if (p._dash) { const d = p._dash; T.flipX = Math.PI / 2 - Math.asin(clamp(d.y, -1, 1)); this.arms(-2.8, 0.38, 0.1); const f = Math.sin(t * 28) * 0.28; this.leg(0, 0.05 + f, 0.2 - f * 0.4, 0.03, 0.95); this.leg(1, 0.05 - f, 0.2 + f * 0.4, 0.03, 0.95); T.headX = -0.85; T.capeX = 1.4; T.mouth = 0.4; m.direct = { spinY: (p.stateTime * 9) % TAU }; return; }
    const blob = p.swimSub === 'blob', spd = blob ? p.vel.length() : sp, moving = spd > 1, deep = p.swimSub === 'under' || blob || (p.waterSurface != null && p.waterSurface - p.pos.y > 1.35 * (p.scale || 1));
    const L = m.held && m.weaponLive, fight = !blob && (m.swingA || m.aimOn || m.drawOn || m.recoilT > 0 || m.reloadT > 0 || (L && (L.shot < 0.6 || L.grapple))); // with a weapon he comes upright: lying flat, it would point at the bottom
    if ((moving || deep) && !fight) { // breaststroke: arms reach, sweep out and round, then the legs whip together
      const mv = sat(spd / 3.5); this.swimP = (this.swimP || 0) + dt * (m.strokeT > 0 ? 9 : 2.2 + 1.1 * (deep ? Math.hypot(sp, p.vel.y) : spd)); const u = (this.swimP / TAU) % 1;
      const pull = bump(u / 0.55), rec = u > 0.55 ? smooth((u - 0.55) / 0.45) : 0, reachK = u < 0.55 ? 1 - smooth(u / 0.5) : rec;
      T.flipX = blob ? lerp(0.3, Math.PI / 2 - (p.swimPitch || 0), mv) : moving ? 1.15 + 0.1 * pull : 0.5 + clamp(-p.vel.y * 0.12, -0.3, 0.6); T.headX = -0.35 - 0.45 * mv; T.bodyY = moving && !blob ? -0.1 : 0;
      for (const j of [0, 1]) this.arm(j, lerp(-1.05, -2.6, reachK), lerp(0.55, 0.4, reachK) + 1.0 * pull, 0.15 + 0.9 * (1 - reachK) * (1 - pull), 0.4 * (1 - reachK));
      const kick = u > 0.45 && u < 0.72 ? bump((u - 0.45) / 0.27) : 0, whip = smooth((u - 0.6) / 0.15) * (1 - smooth((u - 0.85) / 0.15)), f = Math.sin(t * 9) * 0.12;
      this.leg(0, -0.75 * kick + 0.12 + f * (1 - kick), 1.3 * kick + 0.25, 0.1 + 0.45 * kick - 0.05 * whip, 0.8 - 1.2 * kick, 0.6 * kick); this.leg(1, -0.75 * kick + 0.12 - f * (1 - kick), 1.3 * kick + 0.25, 0.1 + 0.45 * kick - 0.05 * whip, 0.8 - 1.2 * kick, 0.6 * kick);
      T.mouth = deep ? 0.1 : 0.4 * pull;
    } else { // treading water: mittens scull in and out, boots pedal
      const a = t * 4.2; T.torsoX = 0.12 + 0.12 * sat(spd / 3.5); T.headX = -0.14; T.bodyY = 0.03 * Math.sin(a * 0.5); T.torsoZ = 0.05 * Math.sin(a * 0.5);
      for (const j of [0, 1]) { this.arm(j, -0.6 + 0.18 * Math.cos(a), 0.95 + 0.42 * Math.sin(a), 0.55 - 0.2 * Math.sin(a), 0.25, 0.2 * Math.cos(a)); const b = a * 1.3 + (j ? Math.PI : 0); this.leg(j, -0.5 + 0.55 * Math.sin(b), 0.9 + 0.5 * Math.cos(b), 0.2, 0.4 + 0.3 * Math.cos(b)); }
    }
  }
  // on his feet inside something that he moves by running, such as the Rollabout: his ordinary standing and running, and a wide stance while it is in the air
  onFoot(dt, p, sp, T) {
    const up = p.mounted?.riderAir; this.offK = (this.offK || 0) + ((up ? 1 : 0) - (this.offK || 0)) * (1 - Math.exp(-dt / 0.05));
    if (!up && this.offK < 0.5) return this.idle(dt, p, sp, T);
    const w = Math.sin(this.m.time * 9) * 0.12; T.bodyY = -0.1; T.torsoX = 0.14; T.headX = -0.1; T.mouth = 0.55; T.capeX = 0.7;
    this.stand(0.23, 0.04, -0.04); this.arm(0, -0.35, 1.3 + w, 0.35); this.arm(1, -0.35, 1.3 - w, 0.35);
  }
  // The kart supplies the hop. Blend from the actual driving pose so the hands
  // return to the wheel even on a short trick or a sped-up landing.
  kartTrick(T, { q, up }) {
    const seat = { ...T }, rise = sat(up);
    if (this.m.who === 'lass') {
      // Hold the mitten at her mouth, then send it out with the heart at 45%.
      const blow = smooth((q - 0.39) / 0.17);
      T.spinY = 3.02 - 0.2 * blow; T.torsoY = 0.06 - 0.17 * blow; T.headY = -0.08 + 0.26 * blow;
      T.torsoX = 0.08 - 0.16 * blow; T.headX = 0.12 - 0.31 * blow; T.headZ = 0.12;
      T.mouth = 0.1 + 0.3 * blow;
      if (q > 0.43 && q < 0.76) this.m.mien = 'wink';
      this.hand(0, 0.07 + 0.3 * blow, 1.04 - 0.15 * blow, 0.59 - 0.06 * blow,
        { tag: 'kiss', k: rise, fast: true, dir: _a.set(0.35 - 0.82 * blow, 0.42 - 0.36 * blow, 0.84).normalize(), palm: _b.set(0, 1, -0.6) });
      this.arm(1, 0.35, 0.85, 1.4, -0.5);
      this.leg(0, 0.05, 0.1, 0.03, 0.3); this.leg(1, 0.1, 1.55, 0.1, 0.7);
    } else {
      // Turn to the chase camera, then open both arms into a V.
      const cheer = Math.sin(Math.PI * sat((q - 0.16) / 0.65));
      T.spinY = Math.PI; T.torsoX = -0.08; T.headX = -0.1; T.mouth = 1;
      if (rise > 0.5) this.m.mien = 'smile';
      this.arms(-3.08, 1.08 - 0.23 * cheer, 0.22 - 0.16 * cheer);
      this.stretch(0.28 * cheer);
      this.legs(-0.14, 0.44 + 0.24 * cheer, 0.46, 0.4);
    }
    T.bodyY = 0.04; T.torsoZ = 0; T.capeX = 0.8;
    const direct = this.m.direct = {};
    for (const key in T) if (T[key] !== seat[key]) direct[key] = T[key] = lerp(seat[key], T[key], rise);
  }
  mounted(p, T, t, sp) {
    const rp = this.m.riderPose, br = Math.sin(t * 2.6), bob = Math.sin(t * 9) * 0.035 * sat(sp / 6), wind = 0.4 + sat(sp * 0.08);
    switch (hangsFrom(p.mounted) ? 'hang' : rp) {
      case 'ride': T.bodyY = -0.14 + bob; T.legLZ = 0; this.legs(-1.0, 1.15, 0.62, 0.0, 0.35); this.arms(-1.0, 0.18, 0.55, 0.45); T.torsoX = 0.24 + bob; T.headX = -0.18; T.capeX = wind; break;
      case 'stand': T.bodyY = -0.07 + bob * 0.5; T.spinY = 0.6; T.headY = -0.55; T.torsoX = 0.12; T.capeX = wind; this.foot(0, 0.15, -0.2, { yaw: 0.4, tag: 'board' }); this.foot(1, 0.15, 0.2, { yaw: 0.4, tag: 'board' }); this.arm(0, -0.35, 0.95 + bob * 3, 0.4); this.arm(1, -0.35, 0.95 - bob * 3, 0.4); break;
      case 'pilot': T.bodyY = -0.22; this.legs(-1.45, 0.55, 0.1, -0.1); this.arms(-1.15, 0.12, 0.6, 0.2); T.torsoX = 0.04; T.headX = -0.06; break;
      case 'prone': T.flipX = 1.4; T.pivD = -0.42; this.arms(-2.4, 0.5, 0.35); this.legs(0.15, 0.25, 0.08, 0.9); T.headX = -0.95; T.capeX = 1.2; break;
      case 'hang': this.hang(p, T, t, sp); break;
      case 'play': { // at an arcade cabinet, hands on the stick and the buttons. With his arms full he stands sideways, so what he carries is beside the machine and not in it
        this.foot(0, 0.16, 0.02, { yaw: 0.3 }); this.foot(1, 0.16, -0.02, { yaw: 0.3 }); T.bodyY = -0.02 + 0.006 * br; T.mouth = 0.2; T.capeX = 0;
        if (this.m.carryMode) { T.spinY = 1.5; T.headY = -0.85; T.bodyX = 0.14; break; }
        T.torsoX = 0.1; T.headX = -0.12; const jig = Math.sin(t * 9) * 0.012;
        this.hand(0, 0.14, 0.97 + jig, 0.36, { tag: 'play', dir: _a.set(0.1, -0.35, 1), palm: _b.set(0, -1, 0) }); this.hand(1, 0.24, 1.12, 0.36 + jig, { tag: 'play', dir: _a.set(-0.1, -0.3, 1), palm: _b.set(0, -1, 0) }); break;
      }
      case 'seat': { // sitting on furniture: hands in his lap, boots swinging, an eye on the room
        const f = Math.sin(t * 2.1) * (Math.sin(t * 0.31) > -0.2 ? 1 : 0.15); T.bodyY = -0.02 + 0.006 * br; T.torsoX = 0.04 + 0.012 * br; T.headY = Math.sin(t * 0.55) * 0.4 * (Math.sin(t * 0.19) > 0 ? 1 : 0.25); T.headX = 0.03 * br; T.headZ = Math.sin(t * 0.8) * 0.05;
        this.leg(0, -1.45, 1.3 + 0.28 * f, 0.08, 0.05); this.leg(1, -1.45, 1.3 - 0.28 * f, 0.08, 0.05); for (const j of [0, 1]) this.hand(j, 0.14, 0.62, 0.34, { tag: 'lap', dir: _a.set(-SG[j] * 0.5, -0.25, 0.8), palm: _b.set(0, -1, 0) }); break;
      }
      case 'sleep': { // on his back, eyes shut, one mitten on his tummy, slow breaths
        const b = Math.sin(t * 1.5); this.m._sleep = !p.mounted?.awake; T.flipX = -Math.PI / 2; T.pivD = -0.45; T.headX = 0.12 + 0.015 * b; T.headZ = 0.1; T.bodyZ = 0.01 * b; this.leg(0, 0.02, 0.1, 0.12, 0.25, 0.3); this.leg(1, -0.12, 0.35, 0.12, 0.25, 0.4); this.arm(1, 0.0, 0.42, 0.25);
        this.hand(0, 0.06, 0.66, 0.31 + 0.02 * b, { tag: 'tummy', dir: _a.set(1, 0, 0.1), palm: _b.set(0, 0, -1) }); T.mouth = b > 0.4 ? 0.35 : 0.1; T.capeX = 0; break;
      }
      default: {
        T.bodyY = -0.2;
        // Keep the boots down in the footwell, including while leaning into turns.
        const kart = rideType(p.mounted);
        if (kart === 'ladmobile' || kart === 'lassmobile') this.legs(-1.18, 1.18, 0.06, 0);
        else this.legs(-1.4, 0.8, 0.14, -0.05);
        this.arms(-0.95, 0.2, 0.6, 0.3); T.torsoX = 0.12 + bob; T.headX = -0.06; T.torsoZ = clamp(this.m.yawRate * -0.06, -0.2, 0.2); T.capeX = wind;
      }
    }
    if (p.mounted?.heroTrick) this.kartTrick(T, p.mounted.heroTrick);
  }
  // Hanging from something that carries him along. A bar is in front of his face with his hands on it, a pole in front of his chest. With his
  // arms full he holds on with his right hand and hugs the thing with his left: under the bar, or beside the pole.
  hang(p, T, t, sp) {
    const f = Math.sin(t * 5) * 0.12 + sat(sp / 9) * 0.45, ride = p.mounted, G = RIDE_GRIPS[rideType(ride)], full = !!this.m.carryMode, S = p.scale || 1, big = rideSize(ride), far = Math.max(1, big);
    this.arms(-2.75, 0.62, 0.12); this.leg(0, 0.05 + f, 0.45, 0.08, 0.6); this.leg(1, -0.15 + f * 0.8, 0.6, 0.08, 0.6); T.torsoX = 0.08; T.headX = -0.2; T.mouth = 0.7; T.capeX = 1.1;
    if (!G) return this.stretch(0.3);
    const y = typeof G.y === 'function' ? G.y(p) : G.y, sn = Math.sin(p.yaw), cs = Math.cos(p.yaw), at = gripFrom(p, ride, 0, y, G.z, _v).divideScalar(S), ahead = at.x * sn + at.z * cs, over = at.y;
    if (G.bar) { T.bodyY = clamp(over - (full ? this.load.clear(p) : 1.14), ride.body?.grounded ? 0 : -0.6, 0.6 + 1.4 * (far - 1)); T.bodyZ = clamp(ahead - 0.42, -0.7, 0.3 * far); T.headX = -0.3; T.torsoX = 0.02; T.flipX = clamp(-(ride.th || 0) * 0.6, -0.7, 0.7); } // on a rope he leans the way it hangs
    else if (G.pole) { if (full) { T.bodyX = 0.5; T.torsoZ = -0.12; } else T.bodyZ = ahead - 0.42; }
    if (!G.bar) T.bodyY = y * (far - 1) / S; // the same spot on a big one is higher up, so he hangs higher
    for (const j of full ? [0] : [0, 1]) {
      const up = G.pole ? (j ? 0.08 : -0.08) : 0; gripFrom(p, ride, SG[j] * G.x / far, y + up, G.z, _w).add(p.pos);
      if (G.bar) _w.y -= 0.03 * S; else if (G.pole) _w.addScaledVector(_s.set(cs, 0, -sn), full ? 0.04 * S : 0);
      _a.set(0, 1, 0); if (G.pole) _a.set(sn, 0.35, cs); else if (!G.bar) _a.set(-sn, 0.2, -cs);
      if (G.pole) _b.set(-SG[j] * cs, 0, SG[j] * sn); else if (G.bar) _b.set(sn, 0, cs); else _b.set(-SG[j] * cs, 0, SG[j] * sn);
      this.hand(j, _w.x, _w.y, _w.z, { space: 'world', tag: 'ride', fast: p.mountT > 0.1, dir: _a, palm: _b, pole: _pole.set(SG[j] * cs, -0.3, -SG[j] * sn) });
    }
  }
  dead(p, T, t) {
    const d = p.deadT || 0; T.mouth = 1;
    if (p.deathReason === 'fall') { const f = Math.sin(t * 20); this.arm(0, -1.8 + f * 0.6, 1.1, 0.4); this.arm(1, -1.8 - f * 0.6, 1.1, 0.4); this.leg(0, -0.6 + f * 0.5, 0.8, 0.2, 0.2); this.leg(1, -0.6 - f * 0.5, 0.8, 0.2, 0.2); T.headX = -0.3; this.m.direct = { flipX: (-d * 4) % TAU }; return; }
    const hit = d < 0.45, u = d - 0.45, hop = hit ? 0 : Math.max(-3, 9 * u - 16 * u * u);
    if (hit) { const q = Math.sin(t * 50) * 0.04; T.torsoX = -0.25; T.torsoZ = q; T.headX = -0.35; this.arms(-1.9, 1.05, 0.5); this.foot(0, 0.2, 0.1, { pitch: -0.3 }); this.foot(1, 0.2, 0, { pitch: 0.3 }); }
    else { this.arms(-0.4, 1.55, 0.15); this.legs(-0.35, 0.4, 0.5, 0.2); T.headX = -0.2; }
    T.bodyY = hop; this.m.direct = { spinY: hit ? 0 : (u * 9) % TAU, bodyY: hop };
  }

  // ------------------------------------------------------------ holding on to things
  // World point on the lip in front of the hero, `du` metres along it (follows corners, tilted and moving lips).
  rim(p, high, c, du, out, up = 0.108, over = 0) {
    const s = p.scale || 1, fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), side = du * s, back = p.radius + 0.12 + 0.05 * s;
    const x = high.x - fx * back + fz * side, z = high.z - fz * back - fx * side;
    out.set(x, high.y + up * s, z);
    c.toLocal(x, z, _l); c.closestLocal(_l[0], _l[1], _l2); const top = c.topLocal(_l2[0], _l2[1]);
    if (Math.abs(top - high.y) < 0.35 * s) { c.dirToWorld(_l2[0], _l2[1], _l); out.set(c.cx + _l[0] + fx * over * s, top + up * s, c.cz + _l[1] + fz * over * s); }
    return out;
  }
  ledge(dt, p, T) {
    const L = p.ledge, c = L?.col, t = this.m.time, s = p.stateTime || 0, S = p.scale || 1; if (!c || !L.to) return this.airPose(p, T);
    // how far he has shimmied: only movement he asked for counts, so a moving ledge carries his hands with it
    const w = p._w, fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), want = w ? (w.x * fz - w.z * fx) * (w.mag > 0.25 ? 1 : 0) : 0;
    const du = ((p.pos.x - this.last.x) * fz - (p.pos.z - this.last.z) * fx) / S; this.last.copy(p.pos);
    let v = 0; if (Math.abs(want) > 0.4 && Math.abs(du) > 1e-5 && Math.sign(du) === Math.sign(want) && Math.abs(du) < 0.4) { this.shim += du; v = du / dt; }
    this.lat += (v - this.lat) * (1 - Math.exp(-dt / 0.05));
    const catchK = Math.exp(-s * 5), sway = Math.sin(t * 2.6) * 0.05 + Math.sin(s * 11) * 0.5 * catchK, lag = clamp(this.lat * 0.13, -0.38, 0.38), go = sat(Math.abs(this.lat) / 0.8);
    const drop = (L.y - p.pos.y) / S - 1.45; // still settling into the hang, or hanging a bit higher over a step
    T.bodyY = 0.46 + clamp(drop, -0.3, 0.3) - 0.14 * catchK; T.bodyZ = -0.13; T.torsoX = 0.03; T.headX = -0.16; T.mouth = 0.25; T.capeX = 0.15;
    const H = this.hold('rim', [[this.shim - 0.37, 0], [this.shim + 0.37, 0]], v, 0, dt, { thr: 0.13, ahead: 0.12 });
    const lean = (H[0].u + H[1].u) / 2 - this.shim; T.bodyX = lean * 0.5; T.torsoZ = lag * 0.45; T.headZ = -lag * 0.4; T.headY = -clamp(this.lat * 0.25, -0.6, 0.6) * -1; T.bodyY += 0.05 * go * Math.max(H[0].lift, H[1].lift);
    for (const j of [0, 1]) { this.rim(p, L.to, c, H[j].u - this.shim, _w); _w.y += H[j].lift * 0.13 * S; this.hand(j, _w.x, _w.y, _w.z, { space: 'world', tag: 'rim', fast: s > 0.1, k: smooth(s / 0.05 + 0.4), dir: _a.set(fx, -0.15, fz), palm: _b.set(0, -1, 0), pole: _pole.set(fz * SG[j] * 0.9, -1, -fx * SG[j] * 0.9) }); }
    // legs hang from the hips and trail behind the movement; at rest one boot rubs the wall
    const kick = Math.sin(this.shim * 11) * 0.3 * go; this.leg(0, 0.12 + sway + kick, 0.5 + kick * 0.5, 0.06, 0.55); this.leg(1, -0.12 - sway * 0.6 - kick, 0.65 - kick * 0.5, 0.06, 0.45); T.legLZ -= lag; T.legRZ -= lag;
  }
  mantle(p, T, st) { // over the top: pull, press down on the mittens, one knee up, then stand
    const edge = st === 'climb', top = edge ? p.ledge?.path : p.climb?.top, f = top?.f ?? 0, pole = !!top?.pole, S = p.scale || 1, fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    const pull = smooth(f / 0.45), knee = smooth((f - 0.25) / 0.3), rise = smooth((f - 0.66) / 0.34), hold = 1 - smooth((f - 0.58) / 0.16);
    T.bodyY = edge ? 0.46 * (1 - pull) : 0.05 * (1 - pull); T.bodyY -= 0.16 * bump((f - 0.35) / 0.65) + (pole ? 0.2 * rise : 0); T.bodyZ = -0.1 * bump(f) - (edge ? 0.13 * (1 - pull) : 0);
    T.torsoX = 0.12 + 0.6 * bump((f - 0.12) / 0.8); T.headX = -0.2 - 0.12 * bump(f); T.capeX = 0.22 + 0.3 * bump(f); T.mouth = 0.2 + 0.4 * bump(f);
    this.arms(-0.3, pole ? 1.25 : 0.4, 0.4);
    const high = edge ? top?.high?.pos : null;
    if (hold > 0.01) for (const j of [0, 1]) {
      const o = { space: 'world', tag: 'rim', fast: true, k: hold, dir: _a.set(fx, -0.15, fz), palm: _b.set(0, -1, 0), pole: _pole.set(fz * SG[j], -0.2 + pull * 0.8, -fx * SG[j]) };
      if (edge && high && p.ledge.col) { this.rim(p, high, p.ledge.col, SG[j] * 0.37, _w); this.hand(j, _w.x, _w.y, _w.z, o); }
      else if (!edge && p.climb?.collider) { const c = p.climb.collider, n = p.climb.normal, u = pole ? 0.1 : 0.32; _w.set(pole ? c.cx : p.pos.x, c.maxY + 0.08 * S, pole ? c.cz : p.pos.z); if (!pole) { c.toLocal(p.pos.x, p.pos.z, _l); c.dirToWorld(_l[0], 0, _l2); _w.x = c.cx + _l2[0]; _w.z = c.cz + _l2[1]; } this.hand(j, _w.x - n.z * SG[j] * u * S, _w.y, _w.z + n.x * SG[j] * u * S, { ...o, tag: 'top' }); }
    }
    if (pole) { this.leg(0, lerp(-0.9, -1.6, knee), 1.6, 0.2, 0, 0.6); this.leg(1, lerp(-0.6, -1.3, knee), 1.4, 0.2, 0, 0.6); if (rise > 0) for (const j of [0, 1]) this.foot(j, 0.085, 0.02, { yaw: 0.35, knee: 1.3, tag: 'perch' }), (this.feet[j].k = rise); }
    else {
      this.leg(0, lerp(0.1, -1.75, knee) * (1 - rise), lerp(0.5, 1.75, knee) * (1 - rise) + 0.15, 0.18, 0.1, 0.4); this.leg(1, lerp(-0.1, 0.5, pull) * (1 - rise), lerp(0.6, 0.8, pull) * (1 - rise) + 0.15, 0.05, 0.7 * (1 - rise));
      if (rise > 0.02) { this.stand(0.165, 0.06 * (1 - rise), -0.1 * (1 - rise), { pitch: 0.3 * (1 - rise) }); this.feet[0].k = this.feet[1].k = rise; }
    }
  }
  // Going down, a hold is left behind above him, so he has to reach for each new one well below: without this his boots
  // trail up by his chest and his mittens over his face. Returns how far to lower the holds he reaches for.
  descend(vv, S, dt, from) { if (from) this.sink = 0; this.sink += (clamp(-vv / (4 * S), 0, 1.2) * 0.38 - this.sink) * (1 - Math.exp(-dt / 0.025)); return this.sink * S; }
  climbPlane(dt, p, T, st) { // ladder rungs, nets, vines, wall holds: four limbs, each stays on its hold until it is time to move
    const C = p.climb, c = C?.collider, S = p.scale || 1, vy = p.vel.y; if (!c) return this.airPose(p, T);
    const net = st === 'net', slide = vy < -5, turn = C.turn, n = C.normal, sd = C.side || 1;
    c.toLocal(p.pos.x, p.pos.z, _l); const u = _l[0], y = p.pos.y - c.minY, dist = Math.abs(_l[1]);
    this.gu ??= u; const ck = c, fresh = this.gc !== ck; if (fresh) { this.gc = ck; this.gu = u; this.gy = y; } const vu = (u - this.gu) / dt, vv = (y - this.gy) / dt; this.gu = u; this.gy = y; const dn = this.descend(slide ? 0 : vv, S, dt, fresh);
    T.bodyY = 0.05; T.bodyZ = 0.03; T.torsoX = -0.2; T.headX = -0.02 - (vy > 0.5 ? 0.14 : 0) + (vy < -0.5 ? 0.3 : 0); T.capeX = 0.1; T.mouth = 0.2;
    const len = c.maxY - c.minY, rungs = Math.max(1, Math.floor((len - 0.15) / 0.3)), gap = net ? 0.4 : (len - 0.35) / Math.max(1, rungs - 1 || 1), y0 = net ? 0.05 : 0.25;
    const snap = (q) => { q.v = clamp(Math.round((q.v - y0) / gap) * gap + y0, y0, len - 0.02); };
    const wide = net ? 0.3 : 0.24, hx = net ? 0.36 : Math.min(0.3, Math.max(0.2, c.hx - 0.14)), o = { thr: 0.16 * S, ahead: 0.14 * S, snap, rush: dn > 0.1 * S ? 0.75 * S : 0 };
    const right = -sd; // local +x is the hero's +X side when he hangs on the -z face
    const H = this.hold('ph', [[u + right * -hx * S, y + 1.12 * S - dn], [u + right * hx * S, y + 0.9 * S - dn]], vu, vv, dt, o), F = this.hold('pf', [[u + right * -wide * 0.62 * S, y + 0.16 * S - dn * 1.4], [u + right * wide * 0.62 * S, y + 0.34 * S - dn * 1.4]], vu, vv, dt, { ...o, ahead: 0.24 * S });
    const f = turn ? bump(turn.f) : 0, k = turn ? 1 - smooth(f * 2.5) : 1, out = 0.07 * S;
    T.bodyX = clamp(((H[0].u + H[1].u) / 2 - u) * right * 0.35, -0.1, 0.1); T.torsoZ = clamp((H[1].v - H[0].v) * 0.22, -0.13, 0.13); T.torsoY = clamp((H[1].v - H[0].v) * 0.25, -0.16, 0.16); T.headZ = -T.torsoZ;
    for (const j of [0, 1]) {
      this.arm(j, -1.2, 1.3, 0.4); this.leg(j, -0.9, 1.2, 0.2);
      if (!slide) { c.dirToWorld(H[j].u, 0, _l2); const lift = (out + H[j].lift * 0.1) * 1; _w.set(c.cx + _l2[0] + n.x * lift, c.minY + H[j].v, c.cz + _l2[1] + n.z * lift); this.hand(j, _w.x, _w.y, _w.z, { space: 'world', tag: 'hold', fast: C.t > 0.12, k, slip: true, dir: _a.set(-n.x * 0.6, 0.9, -n.z * 0.6), palm: _b.set(-n.x, 0, -n.z), pole: _pole.set(-n.z * SG[j], -0.8, n.x * SG[j]) }); }
      else { c.dirToWorld(u + right * SG[j] * Math.max(0.25, c.hx - 0.05), 0, _l2); this.hand(j, c.cx + _l2[0] + n.x * 0.05, p.pos.y + 1.2 * S, c.cz + _l2[1] + n.z * 0.05, { space: 'world', tag: 'rail', slip: true, dir: _a.set(-n.x, 0.6, -n.z), palm: _b.set(-n.x, 0, -n.z) }); }
      const fy = slide ? 0.2 : (F[j].v * 1 - y) / S, fu = slide ? SG[j] * 0.3 : ((F[j].u - u) * right) / S;
      this.foot(j, SG[j] * fu, dist / S - 0.13 - F[j].lift * 0.12, { y: fy + 0.03, pitch: slide ? 0 : 0.1, yaw: 0.25, knee: 0.9, tag: 'rung', fast: C.t > 0.12, slip: true }); this.feet[j].k = k;
    }
    if (slide) { T.mouth = 0.8; T.bodyZ = -0.16; T.headX = 0.1; }
    if (turn) { T.torsoZ = 0.25 * f; T.capeX = 0.55 * f; this.arm(0, -0.6, 1.3, 0.4); this.arm(1, -0.6, 1.3, 0.4); this.leg(0, -0.9, 1, 0.5); this.leg(1, 0.2, 0.6, 0.4); }
  }
  climbPole(dt, p, T) { // hugging it: hands one above the other, knees clamped round
    const C = p.climb, c = C?.collider, S = p.scale || 1, vy = p.vel.y; if (!c) return this.airPose(p, T);
    const y = p.pos.y - c.minY, fresh = this.gC !== C || this.gc !== c, vv = fresh ? 0 : (y - this.gy) / dt; this.gC = C; this.gc = c; this.gy = y; const n = C.normal, slide = C.slideV > 1, dn = this.descend(slide ? 0 : vv, S, dt, fresh); // sliding is its own move: climbing down is as fast as a slow slide
    const D = Math.hypot(p.pos.x - c.cx, p.pos.z - c.cz) / S, R = barkOf(c, p.pos.y), d = D - (R ? R / S - 0.12 : 0); // a trunk: measured from its bark, as if that were a pole
    // Going round it: holds stay where they are on the pole while he swings past, then shuffle on, leading limb first. `gu` is how far
    // round he has come, along the bark, positive toward his own +X. A thin pole counts as a thicker one, so the steps stay small there.
    if (fresh) { this.gu = 0; this.gth = C.theta; this.orb = 0; this.side = 1; }
    const Rg = Math.max(R, 0.3 * S), turned = wrapAngle(C.theta - this.gth) - (c.angVel || 0) * dt; this.gth = C.theta; this.gu -= turned * Rg;
    const vu = (-turned * Rg) / dt, go = clamp((-turned * D) / dt / 1.7, -1, 1); this.orb += (go - this.orb) * (1 - Math.exp(-dt / 0.08)); const orb = this.orb, ao = Math.abs(orb); if (Math.abs(go) > 0.2) this.side = Math.sign(go);
    const u = this.gu, lead = Math.abs(vu) > 0.15 ? (vu > 0 ? 1 : 0) : -1, opt = { rush: dn > 0.1 * S ? 0.75 * S : 0, lead, reset: fresh }, WH = R ? 0.3 * S : 0;
    T.bodyZ = clamp(d - 0.47, -0.2, 0.2) + 0.12; T.bodyY = 0.02; T.torsoX = -0.24; T.headY = 0.55 * this.side; T.headX = vy < -0.5 ? 0.25 : 0.02; T.capeX = 0.15; T.mouth = slide ? 0.8 : 0.2;
    const H = this.hold('poleh', [[u, y + (R ? 1.08 : 1.02) * S - dn], [u, y + (R ? 0.88 : 0.82) * S - dn]], vu, vv, dt, { thr: 0.13 * S, ahead: 0.13 * S, quick: lerp(1, 0.75, ao), over: 0.6, ...opt }), F = this.hold('polef', [[u, y + 0.14 * S - dn], [u, y + 0.28 * S - dn]], vu, vv, dt, { thr: 0.07 * S, ahead: 0.18 * S, quick: 0.7, over: 0.3, ...opt });
    for (const j of [0, 1]) {
      const h = slide ? p.pos.y + (j ? 0.84 : 1.06) * S : c.minY + H[j].v, r = barkOf(c, h), lift = slide ? 0 : H[j].lift, round = slide ? 0 : (H[j].u - u) / Math.max(r, 0.3 * S);
      if (R) { // arms round the trunk, palms on the bark
        const a = SG[j] * (Math.asin(Math.min(0.92, WH / r)) + (lift * 0.04 * S) / r) + round, q = r + (0.03 + lift * 0.09) * S, ca = Math.cos(a), sa = Math.sin(a), ox = n.x * ca - n.z * sa, oz = n.z * ca + n.x * sa;
        this.hand(j, c.cx + ox * q, h, c.cz + oz * q, { space: 'world', tag: 'pole', slip: true, fast: C.t > 0.12, dir: _a.set(-n.x * 0.5, 0.75, -n.z * 0.5), palm: _b.set(-ox, 0, -oz), pole: _pole.set(-n.z * SG[j], -0.7, n.x * SG[j]) });
      } else { // the mitten keeps its side of the pole and turns with it
        const ca = Math.cos(round), sa = Math.sin(round), nx = n.x * ca - n.z * sa, nz = n.z * ca + n.x * sa, sx = SG[j] * (0.13 + lift * 0.12) * S;
        this.hand(j, c.cx - nz * sx, h, c.cz + nx * sx, { space: 'world', tag: 'pole', slip: true, fast: C.t > 0.12, dir: _a.set(-nx + nz * SG[j] * 0.7, 0.15, -nz - nx * SG[j] * 0.7), palm: _b.set(nz * SG[j], 0, -nx * SG[j]), pole: _pole.set(-n.z * SG[j], -0.7, n.x * SG[j]) });
      }
      // boots go round the same middle as he does: clamped either side of a thin pole, soles against the bark of a thick one
      const fy = slide ? 0.12 : (F[j].v - y) / S, fl = slide ? 0 : F[j].lift, fr = slide ? 0 : (F[j].u - u) / Rg, br = R ? barkOf(c, p.pos.y + fy * S) / S : 0;
      const x = SG[j] * ((R ? 0.17 : 0.13) + fl * 0.08), z = R ? -Math.sqrt(Math.max(0, (br + 0.1) ** 2 - x * x)) : -0.03, cf = Math.cos(fr), sf = Math.sin(fr);
      this.foot(j, SG[j] * (x * cf - z * sf), D + z * cf + x * sf - fl * ao * 0.06, { y: fy, pitch: R ? -0.55 : 0.25, yaw: R ? 0.35 : -0.35, knee: R ? 1.1 : 1.6, tag: 'pole', slip: true, fast: C.t > 0.12 });
    }
    T.torsoZ = slide ? 0 : clamp((H[1].v - H[0].v + 0.3) * 0.2, -0.12, 0.12); T.bodyY += slide ? 0 : 0.03 * Math.max(F[0].lift, F[1].lift);
    // he leans into it a little, hips swinging after the hands
    T.torsoZ -= orb * 0.13; T.headZ = orb * 0.05; T.torsoY += orb * 0.12; T.bodyX = orb * 0.03;
  }
  // Hanging under them, hand over hand, tipped forward and looking down. His arms are shorter than his head is tall, so this one pose
  // cheats a little (w): the mittens come up close, partly into the sides of his head, the arms stretch by up to half and thin evenly,
  // and the hands stop a little short of the bar. His hat squashes and its bobble flops back, so that all of him stays below the bars.
  bars(dt, p, T, t) {
    const C = p.climb, c = C?.collider, S = p.scale || 1; if (!c) return this.airPose(p, T);
    const gy = c.maxY - (c.desc?.grip ?? 0.3), fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), u = p.pos.x - c.cx, v = p.pos.z - c.cz, same = this.gc === c, vu = same ? (u - this.gu) / dt : 0, vv = same ? (v - this.gy) / dt : 0; this.gc = c; this.gu = u; this.gy = v;
    const sp = Math.hypot(vu, vv), W = BARS.apart * S, H = this.hold('bars', [[u - fz * W, v + fx * W], [u + fz * W, v - fx * W]], vu, vv, dt, { thr: 0.15 * S, ahead: 0.15 * S });
    const fwd = H.map((q) => clamp(((q.u - u) * fx + (q.v - v) * fz) / S, -0.4, 0.4)), side = H.map((q, j) => clamp((SG[j] * ((q.u - u) * fz - (q.v - v) * fx)) / S, 0.44, 0.6)); // when he turns, his hands come round with him instead of through his face
    this.barGo = (same ? this.barGo : 0) + (sat(sp / 2) - (same ? this.barGo : 0)) * (1 - Math.exp(-dt / 0.15)); const go = this.barGo;
    const tw = clamp((fwd[0] - fwd[1]) * 0.9, -0.5, 0.5), sw = Math.sin(t * 2.4) * (1 - go), swing = clamp((fwd[0] + fwd[1]) * 0.5, -0.4, 0.4), roll = (H[1].lift - H[0].lift) * 0.14;
    T.pivD = 0.7; T.flipX = lerp(0.52, 0.57, go) + swing * 0.7 + sw * 0.07; T.flipZ = roll * 0.5; T.bodyY = -1 + 0.05 * Math.max(H[0].lift, H[1].lift); // as low as his arms allow: drawIn brings him up to his hands
    T.torsoY = tw; T.torsoZ = roll; T.torsoX = 0.33; T.headX = lerp(-0.37, -0.41, go) - sw * 0.04; T.headY = -tw * 0.8; T.headZ = -roll * 1.5; T.hatS = -0.42; T.capeX = 0.2 + go * 0.3; T.mouth = 0.3;
    for (const j of [0, 1]) {
      const a = fwd[j] - 0.13, b = SG[j] * side[j];
      this.hand(j, p.pos.x + (fx * a + fz * b) * S, gy - (BARS.gap + H[j].lift * 0.1) * S, p.pos.z + (fz * a - fx * b) * S, { space: 'world', tag: 'bar', fast: C.t > 0.1, max: BARS.reach, shrug: BARS.shrug, dir: _a.set(0, 1, 0), palm: _b.set(fx, 0, fz), pole: _pole.set(-fz * SG[j], -0.3, fx * SG[j]) });
    }
    this.leg(0, -1 - sw * 0.16 - swing * 1.3 - tw * 0.8 * go, 1.2, 0.06, 0.6); this.leg(1, -0.8 + sw * 0.16 - swing * 1.3 + tw * 0.8 * go, 1.35, 0.06, 0.6);
  }
  rope(dt, p, T, t) { // rope runs in front of the chest and between the boots (Lass holds it lower down, under her skirt)
    const R = p.climb?.rope, th = R?.th || 0, om = R?.om || 0, S = p.scale || 1, sn = Math.sin(th), cs = Math.cos(th);
    const y = -(R?.len || 0) / S, vv = this.gR === R ? (y - this.gy) / dt : 0; this.gR = R; this.gy = y;
    const H = this.hold('ropeh', [[0, y + 0.02], [0, y - 0.2]], 0, vv, dt, { thr: 0.17, ahead: 0.2 }), pt = (a, x, off) => _w.set(x, 1.7 + a * cs, -a * sn + off).applyMatrix4(this.m.root.matrixWorld);
    // `a` = metres above the 1.7 m grip point along the rope; the hero hangs just behind the rope
    const oz = 0.9 * sn, oy = 0.9 * (cs - 1); T.bodyZ = -0.36 + oz; T.bodyY = 0.08 + oy; // he turns with the rope about the grip, not about his middle
    this.m.direct = { flipX: -th, bodyZ: T.bodyZ, bodyY: T.bodyY };
    T.torsoX = 0.06; T.headX = -0.22; T.headY = Math.sin(t * 0.8) * 0.15; T.capeX = 0.6 + clamp(Math.abs(om) * 0.2, 0, 0.8); T.mouth = Math.abs(om) > 2 ? 0.8 : 0.3;
    for (const j of [0, 1]) { const a = H[j].v - y - 0.62; pt(a, SG[j] * 0.03, -H[j].lift * 0.1); this.hand(j, _w.x, _w.y, _w.z, { space: 'world', tag: 'rope', slip: true, fast: p.climb?.t > 0.1, dir: _a.set(Math.sin(p.yaw), 0.35, Math.cos(p.yaw)), palm: _b.set(-SG[j] * Math.cos(p.yaw), 0, SG[j] * Math.sin(p.yaw)) }); }
    const f = Math.max(H[0].lift, H[1].lift); for (const j of [0, 1]) this.foot(j, 0.1, 0.02 + oz, { y: 0.16 + oy + (j ? 0.09 : 0) + f * 0.1, fast: true, pitch: 0.35, yaw: -0.2, knee: 1.2, tag: 'rope' });
  }

  // ------------------------------------------------------------ layers on top of the state: gear, punches, carrying
  layers(dt, p, sp, T, st) {
    const m = this.m;
    if (m._spinOnceT > 0) { m._spinOnceT -= dt; this.arms(-0.15, 1.5, 0.1); m.direct = { ...(m.direct || {}), spinY: TAU * easeOut(1 - m._spinOnceT / 0.35) }; }
    if (m.throwT > 0 && m.throwTwo) { // both arms shove it away, chest and one boot going after it
      const f = 1 - m.throwT / 0.38, k = easeOut(f / 0.3), out = k * (1 - smooth((f - 0.5) / 0.5)); T.torsoX = lerp(-0.25, 0.42, k) * (1 - smooth((f - 0.45) / 0.55)); T.headX = -0.15 * out; T.torsoY *= 0.2; T.bodyZ += 0.07 * out; T.mouth = 0.7;
      for (const j of [0, 1]) this.hand(j, lerp(0.42, 0.24, k), lerp(0.85, 1.02, k), lerp(0.45, 0.74, k), { tag: 'carry', fast: true, k: 1 - smooth((f - 0.45) / 0.55), dir: _a.set(-SG[j] * 0.15, 0.7, 0.7), palm: _b.set(0, -0.3, 1) });
      if (p.grounded && this.sp < 1) { this.foot(0, 0.17, 0.2 * out); this.foot(1, 0.17, -0.12 * out, { pitch: 0.35 * out }); }
    } else if (m.throwT > 0) { const f = 1 - m.throwT / 0.25, k = bump(f * 0.6 + 0.4); this.hands[1].on = false; this.arm(1, m.throwDown ? -0.3 - 0.5 * k : lerp(-2.6, -0.9, smooth(f * 1.6)), 0.35, 0.2); T.torsoY += lerp(0.5, -0.45, smooth(f * 1.6)); T.headY -= T.torsoY * 0.5; }
    if (st === 'glide' && m.backRec?.tool === 'glider') { this.arm(1, -2.7, 0.5, 0.15); this.arm(0, -2.3, 0.6, 0.4); T.flipX = 0.45; T.headX = -0.35; }
    if (p.suit) { const keep = {}; for (const n of ['L', 'R']) for (const q of ['arm', 'leg']) keep[q + n] = T[q + n + 'X'] + T[q + n + 'Z'] * 7; m.suitMode(T, p); for (const [j, n] of N.entries()) { if (keep['arm' + n] !== T['arm' + n + 'X'] + T['arm' + n + 'Z'] * 7) this.hands[j].on = false; if (keep['leg' + n] !== T['leg' + n + 'X'] + T['leg' + n + 'Z'] * 7) this.feet[j].on = false; } }
    const busy = p.climb?.turn || st === 'climbUp' || st === 'climb' || st === 'ledge';
    if (busy) { m.stowed = !!m.held && !m.swingA; this.stance.restore(m); this.stance.w = 0; } else this.gear(dt, p, T, st);
    this.followThrough(p, T, st);
    if (this.punch) this.punchLayer(dt, p, sp, T, st, busy);
    if (m.leftWeapon) {
      // Leave both hands free for climbing, reloading and carrying things.
      m.leftGrip.visible = !busy && !m.stowed && !m.carryMode && !(m.reloadT > 0) &&
        !(m.castT > 0) && !(st === 'glide' && m.backRec?.tool === 'glider');
      if (m.leftGrip.visible) {
        const swing = clamp(T.armLX, -1, 1) * 0.08;
        this.hand(0, 0.55, 0.62 + Math.abs(swing), m.swingA ? -0.08 : 0.15 - swing,
          { tag: 'spare', dir: _a.set(-0.88, -0.28, 0.38), palm: _b.set(0.3, -0.95, 0) });
      }
    }
  }
  discThrow(p, T, st) {
    discPose(this, p, T, st, _a, _b, _pole);
  }
  gear(dt, p, T, st) {
    const m = this.m, held = m.held && m.heldRec; this.stance.restore(m); if (!held || m.carryMode) this.stance.w = 0;
    let gripX = m.gripRest ?? Math.PI * 0.75; const free = (j) => { this.hands[j].on = false; };
    if (m.carryMode) { for (const j of hangsFrom(p.mounted) ? [1] : [0, 1]) { this.hand(j, 0.4, 0.75, 0.5, { tag: 'carry', fast: true, dir: _a.set(0, 0, 1) }); this.hands[j].pole.set(SG[j], -0.55, -0.35); } this.load.pose(dt, p, T, this.feet, st); }
    if (m.kickT > 0) { const f = 1 - m.kickT / 0.25, k = bump(f); this.feet[1].on = false; this.leg(1, lerp(0.7, -1.35, smooth(f * 2)) * (f < 0.5 ? 1 : k), 0.9 * (1 - smooth(f * 2.2)) + 0.1, 0.02, -0.2); this.foot(0, 0.12, 0); T.torsoX -= 0.22 * k; T.torsoY -= 0.3 * k; this.arm(0, -0.8 * k, 0.8, 0.5); this.arm(1, 0.5 * k, 0.8, 0.5); }
    if (m.castT > 0) { const f = 1 - m.castT / 0.4, k = smooth(f * 5) * (1 - smooth((f - 0.6) / 0.4)); for (const j of [0, 1]) this.hand(j, 0.16, 0.98, 0.62, { tag: 'cast', k, dir: _a.set(0, 0.75, 0.6), palm: _b.set(0, 0, 1) }); T.torsoX += 0.14 * k; T.headX -= 0.1 * k; T.mouth = Math.max(T.mouth, 0.5 * k); }
    m.stowed = !!held && CLIMBS.has(st) && !m.swingA && !m.aimOn && !m.drawOn && !(m.recoilT > 0); if (m.stowed) this.stance.w = 0; // climbing takes both hands: it is put away
    if (!held || m.carryMode || m.stowed) { if (held) m.grip.rotation.x = gripX; return; }
    const rec = m.heldRec, sw = m.swingA, aimish = m.aimOn || m.drawOn || m.recoilT > 0, ranged = rec.kind === 'ranged' || rec.tool === 'grapple' || rec.tool === 'lasso', spinning = st === 'spin' || st === 'airspin' || st === 'twirl';
    if (rec.grip === 'disc' && !sw && !p.mounted) {
      this.stance.w = 0;
      return this.discThrow(p, T, st);
    }
    if (sw) {
      const u = sw.t / sw.dur, a0 = (sw.active?.[0] ?? 0.08) / sw.dur, a1 = (sw.active?.[1] ?? 0.2) / sw.dur, w = smooth(u / Math.max(0.01, a0)), k = smooth((u - a0) / Math.max(0.01, a1 - a0)), b = 1 - smooth((u - a1) / Math.max(0.01, 1 - a1)), hv = sw.heavy ? 1.25 : 1;
      free(0); free(1); const D = {}; let e = 0.15, x = 0, o = 0; m.grip.position.z = 0;
      // wind up behind the body, whip through the hit window with the hips leading, settle back
      switch (sw.anim) {
        case 'slashL': T.torsoY = lerp(-0.95 * w, 1.05, k) * b * hv; x = -1.25 * b; o = lerp(-0.7 * w, 1.45, k) * b + 0.15; e = lerp(0.9 * w, 0.1, k); gripX = Math.PI * 0.62; T.headY = -T.torsoY * 0.6; break;
        case 'chop': x = lerp(-0.4 - 2.3 * w, -0.4, k) * b - 0.4 * (1 - b); o = lerp(0.35, 0.1, k); T.torsoX = lerp(-0.28 * w, 0.5, k) * b * hv; T.bodyY += -0.12 * k * b; e = lerp(1.0 * w, 0.08, k); gripX = Math.PI * 0.6; T.headX = -T.torsoX * 0.5; this.arm(0, lerp(-1.6 * w, -0.2, k) * b, 0.4, 0.6); break;
        case 'thrust': x = lerp(0.35 * w, -1.5, k) * b - 0.3 * (1 - b); o = 0.08; T.torsoY = lerp(0.6 * w, -0.5, k) * b; T.torsoX = 0.28 * k * b; e = lerp(1.7 * w, 0.02, k); gripX = Math.PI * 0.5 + 1.5; m.grip.position.z = lerp(-0.12 * w, 0.14, k) * b; T.headY = -T.torsoY * 0.8; break;
        case 'spin': o = 1.45; x = -0.2; this.arm(0, -0.2, 1.3, 0.2); D.spinY = TAU * smooth(u / Math.max(0.05, a1 + 0.1)); break;
        case 'bash': x = lerp(-0.6 * w, -1.5, k) * b - 0.3; o = 0.1; T.torsoX = 0.32 * k * b; T.torsoY = -0.35 * k * b; e = lerp(1.2 * w, 0.2, k); gripX = Math.PI / 2; break;
        default: T.torsoY = lerp(0.95 * w, -1.1, k) * b * hv; x = -0.4 * b; o = lerp(1.0 + 0.5 * w, 0.2, k) * b + 0.2 * (1 - b); e = lerp(0.7 * w, 0.08, k); gripX = Math.PI * 0.72; T.headY = -T.torsoY * 0.6;
      }
      this.arm(1, x, o, e); if (sw.anim !== 'spin' && sw.anim !== 'chop') this.arm(0, -0.55, 0.65, 0.8); if (sw.heavy) T.mouth = 0.9;
      if (this.sp < 2.5 && p.grounded && st !== 'crouch' && sw.anim !== 'spin' && !p.mounted) { const l = k * b; this.foot(0, 0.17, 0.03 - 0.16 * l, { pitch: 0.35 * l, yaw: 0.3, tag: 'swing' }); this.foot(1, 0.17, 0.02 + 0.14 * l, { tag: 'swing' }); }
      D.torsoY = T.torsoY; D.armRX = T.armRX; D.armRZ = T.armRZ; D.elbR = T.elbR; D.torsoX = T.torsoX; m.direct = Object.assign(m.direct || {}, D);
    } else {
      m.grip.position.z = 0;
      if (ranged) {
        if (aimish) {
          const pitch = clamp(-(m.ctx.camera?.pitch ?? 0.38) + 0.3, -0.9, 0.9) * (m.aimOn ? 1 : 0.2), r = m.recoilT > 0 ? m.recoilT / 0.16 : 0; free(0); free(1);
          this.arm(1, -Math.PI / 2 - pitch - 0.35 * r, 0.05, 0.1 + 0.4 * r); T.headX = -pitch * 0.6; T.headY = 0;
          if (m.drawOn || rec.charge > 0) { T.torsoY = 0.3; T.headY = -0.3; this.hand(0, 0.04, 0.98 + pitch * 0.2, 0.36, { tag: 'draw', dir: _a.set(0.4, 0, 1), palm: _b.set(1, 0, 0), pole: _pole.set(-1, 0.1, -0.4) }); }
        } else if (!spinning) { free(1); this.arm(1, Math.min((T.armRX || 0) * 0.35 - 0.55, -0.3), 0.18, 0.35); }
        if (m.reloadT > 0) { const f = bump(1 - m.reloadT / m.reloadDur); free(0); free(1); this.arm(1, -0.9 - 0.3 * f, 0.1, 0.4); this.hand(0, 0.06, 0.86, 0.42, { tag: 'load', k: f, dir: _a.set(0.8, -0.1, 0.5), palm: _b.set(0, 1, 0) }); T.headX = 0.3 * f; gripX = Math.PI / 2 + 0.8 * f; }
      } else if (rec.tool === 'shield') { free(1); if (m.blockOn) { this.arm(1, -1.35, -0.2, 0.4, 0.3); T.torsoX = 0.16; T.bodyY = Math.min(T.bodyY, -0.09); T.torsoY = -0.2; T.headY = 0.2; } else this.arm(1, Math.min((T.armRX || 0) * 0.4 - 0.6, -0.4), 0.22, 0.5); }
      else if (!spinning) { free(1); this.arm(1, (T.armRX || 0) * 0.5 - 0.3, Math.max(0.24, T.armRZ || 0), 0.3); if (m.blockOn) { this.arm(1, -1.4, -0.1, 0.5, 0.3); T.torsoX += 0.1; } }
    }
    this.stance.pose(this, dt, p, st); // the remade weapons are held as in their approved pictures
    // the grip angles above are measured from a straight arm: take the elbow back out of the wrist
    m.grip.rotation.x += (gripX + (m.cur.elbR || 0) - m.grip.rotation.x) * (sw ? 1 : Math.min(1, dt * 14));
  }
  // Unarmed combo. n: 1 = left straight, 2 = right straight, 3 = left upper hook (rises from his knee to his hat). The fist is out from active[0] to active[1].
  startPunch({ n = 1, hand = n === 2 ? 2 : 1, kick = false, slap = false, range = 1, dur = n === 3 ? 0.36 : 0.26, active = n === 3 ? [0.1, 0.2] : [0.035, 0.16], heavy = n === 3 } = {}) { this.punch = { n, hand, kick, slap, range, dur, a0: active[0], a1: active[1], heavy, t: 0 }; }
  punchLayer(dt, p, sp, T, st, busy) {
    const P = this.punch; P.t += dt; if (P.t >= P.dur + 0.1 || busy || p.strike || st === 'spin' || st === 'airspin' || this.m.swingA) { this.punch = null; return; } // a new move takes over at once: nothing of the punch or kick shows through it
    if (P.kick) return this.kickLayer(P, p, T);
    if (P.slap) return this.slapLayer(P, p, T);
    const j = P.hand === 2 ? 0 : 1, g = SG[j], q = 1 - j, hook = P.n === 3, out = easeOut(P.t / P.a0), back = smooth((P.t - P.a1) / Math.max(0.05, P.dur - P.a1)), end = 1 - smooth((P.t - P.dur) / 0.1), k = out * (1 - back);
    // Seen from behind (the game camera) his body hides whatever happens on the middle line, so each fist flies out on its own
    // side of the body and the other hand stays tucked under his chin, out of sight: left, right, left always reads.
    const lean = p.grounded ? 1 : 0.6; T.torsoX = lerp(T.torsoX, 0.14, end * 0.8) + 0.1 * (hook ? 0 : k); T.mouth = Math.max(T.mouth, 0.7 * k);
    const pole = _pole.set(g, hook ? -0.6 : -0.3, -0.4);
    if (!hook) { // straight: hip, shoulder and the whole body go with the fist
      T.torsoY = lerp(0.6 * g, -0.75 * g, k) * end; T.bodyX -= 0.05 * g * k; T.torsoZ += 0.1 * g * k;
      this.hand(j, lerp(0.46, 0.5, k), lerp(0.8, 0.72, k), lerp(0.0, 1.14, k), { tag: 'jab', fast: true, max: 1.95, k: end, dir: _a.set(0, 0.02, 1), palm: _b.set(-g * 0.4, -1, 0), pole });
    } else { // upper hook: he drops and coils, then the fist swings up from beside his knee to above his hat brim, lifting him onto his toes
      const u = sat(P.t / P.a1), coil = bump(u / 0.62), w = smooth((u - 0.28) / 0.62), up = w * (1 - back), a = lerp(2.0, 0.5, w), R = lerp(0.56, 0.76, bump(w * 0.8)); this.hookA = a * g;
      T.torsoY = lerp(1.0 * coil, -0.8, w) * g * (1 - back) * end; T.torsoX += 0.3 * coil * (1 - w) - 0.34 * up; T.torsoZ += 0.22 * g * coil * (1 - w) + 0.16 * g * up; T.bodyX += 0.05 * g * up;
      T.bodyY += (-0.17 * coil * (1 - w) + 0.12 * up) * lean;
      const y = lerp(0.42, 1.5, w); this.hand(j, lerp(Math.sin(a) * R, 0.34, back), lerp(y, 0.85, back), lerp(Math.cos(a) * R, 0.3, back), { tag: 'hook', fast: true, k: end, dir: _a.set(-g * 0.25 * w, lerp(-0.4, 1, w), lerp(0.7, 0.35, w)), palm: _b.set(-g, 0, -0.5), pole });
    }
    this.hand(q, 0.1, 0.9, 0.36, { tag: 'guard', k: end * 0.9, dir: _a.set(0.2 * g, 0.9, 0.4), palm: _b.set(g, 0, 0) }); T.headY = -T.torsoY * 0.85; T.headX = -T.torsoX * 0.5 - (hook ? 0.12 * k : 0);
    T['fist' + N[j]] = (hook ? 0.65 : 0.8) * k; m_direct(this.m, 'torsoY', T.torsoY, k > 0.05); if (hook) m_direct(this.m, 'bodyY', T.bodyY, k > 0.05); // the snap must not be eased away
    if (p.grounded && sp < 2.5 && st !== 'crouch' && st !== 'tiptoe') { const f = end * (0.4 + 0.6 * out); this.foot(j, 0.17, (hook ? 0.17 : 0.2) * f, { yaw: hook ? -0.35 * k : 0.05, pitch: hook ? 0.6 * k : 0, tag: 'fight' }); this.foot(q, 0.19, -0.16 * f, { yaw: 0.45, pitch: (hook ? 0.35 + 0.25 * k : 0.35) * f, tag: 'fight' }); T.bodyZ += (hook ? 0.09 : 0.14) * k; if (!hook) T.bodyY -= 0.05 * f; }
  }

  // the quiet slap: still up on his toes, an open mitten comes round from the side; the other is at his mouth
  slapLayer(P, p, T) {
    const u = sat(P.t / P.a1), wind = bump(u / 0.7), w = smooth((u - 0.3) / 0.7), back = smooth((P.t - P.a1) / Math.max(0.05, P.dur - P.a1)), end = 1 - smooth((P.t - P.dur) / 0.1), a = lerp(2.1, 0.12, w), R = lerp(0.55, 1.0, w) * (1 - 0.3 * back);
    T.torsoY = (0.55 * wind - 0.6 * w * (1 - back)) * end; T.headY = -T.torsoY * 0.8; T.torsoX = lerp(T.torsoX, 0.2, w * (1 - back)); T.mouth = 0.1; T.fistR = 0.3 * w * (1 - back);
    this.hand(1, Math.sin(a) * R, lerp(0.85, 0.98, w) - 0.2 * back, Math.cos(a) * R + 0.1, { tag: 'slap', fast: true, k: end * (1 - back * 0.7), dir: _a.set(Math.sin(a), 0.25, Math.cos(a)), palm: _b.set(-Math.cos(a), 0, Math.sin(a)), pole: _pole.set(1, -0.3, -0.4) });
    this.hand(0, 0.06, 0.98, 0.34, { tag: 'hush', k: end * 0.9, dir: _a.set(0.3, 0.9, 0.2), palm: _b.set(0, 0, -1) }); m_direct(this.m, 'torsoY', T.torsoY, true);
  }

  // jump kick: one boot shoots out, the other knee stays tucked, arms thrown back for balance. Right, left, then a turning one.
  kickLayer(P, p, T) {
    const j = P.n === 2 ? 1 : 0, q = 1 - j, g = SG[j], last = P.n === 3, out = easeOut((P.t - 0.025) / Math.max(0.02, P.a0 - 0.025)), back = smooth((P.t - P.a1) / Math.max(0.05, P.dur - P.a1)), end = 1 - smooth((P.t - P.dur) / 0.1), k = out * (1 - back); if (P.t < 0.05 && P.n === 1) return; // the other button may be on its way: then this is the air spin attack, and no kick is to be seen
    this.feet[q].on = false; T.flipX = lerp(T.flipX, -0.2, k); T.torsoX = lerp(T.torsoX, 0.1, k); T.torsoZ = -0.16 * g * k; T.torsoY = -0.7 * g * k * end; if (!last) m_direct(this.m, 'spinY', -0.45 * g * k * end, true); T.headY = -T.torsoY * 0.8; T.headX = 0.12 * k; T.bodyZ += 0.12 * k; T.mouth = Math.max(T.mouth, 0.8 * k); T.capeX = 0.9;
    this.leg(q, lerp(T['leg' + N[q] + 'X'], -1.05, end), lerp(T['knee' + N[q]] || 0.6, 1.75, end), 0.12, 0.35);
    this.leg(j, lerp(-1.2, -1.5, k), lerp(1.4, 0.1, k), 0.04, -0.35);
    this.foot(j, lerp(0.12, 0.34, k), lerp(0.22, 0.64, k), { y: lerp(0.2, 0.2, k), pitch: -0.95 * k, yaw: 0, tag: 'kick', fast: true }); this.feet[j].k = end * (0.3 + 0.7 * k);
    this.arm(j, 0.75 * k, 0.75, 0.4); this.arm(q, -0.9 * k, 0.95, 0.7); T['boot' + N[j]] = (last ? 0.8 : 0.5) * k; // the boot grows like the fist of a punch
    if (last) m_direct(this.m, 'spinY', TAU * easeOut(P.t / (P.a1 + 0.03)), P.t < P.a1 + 0.03);
    m_direct(this.m, 'flipX', T.flipX, k > 0.05 && !this.m.direct?.flipX);
  }

  // ------------------------------------------------------------ a button held: what he does until it is let go (fight.js _chargeTick)
  windup(dt, p, sp, T, s) {
    const C = p._charge, k = C ? C.k : 0, on = easeOut(s / 0.1), full = C?.k >= 1 ? 1 : 0, shake = full * Math.sin(this.m.time * 55) * 0.012, g = SG[0], hop = C ? Math.max(0, 1 - Math.abs(C.t - 0.66) / 0.08) : 0; // ready: a small start goes through him
    T.hatS = 0.12 * hop;
    if (C?.kind === 'tornado') { // coiled up low, wound the wrong way round, straining to be let go
      const w = on * (0.75 + 0.25 * k); T.bodyY = -0.17 * w; T.torsoY = -1.05 * w + shake * 2; T.torsoX = 0.3 * w; T.headY = 0.75 * w; T.headX = -0.22 * w; T.bodyX = shake; T.mouth = 0.15; T.capeX = 0.5; T.hatS = -0.08 * w + 0.16 * hop; T.bodyY += 0.05 * hop;
      this.stand(0.23, 0.05, -0.05, { yaw: 0.3, tag: 'fight' });
      this.hand(0, 0.2, 0.74, 0.3, { tag: 'coil', max: 1.25, k: on, dir: _a.set(0.7, 0, 0.5), palm: _b.set(0, 0, -1) }); this.hand(1, 0.52, 0.74, -0.2, { tag: 'coil', max: 1.25, k: on, dir: _a.set(0.5, -0.1, -0.8), palm: _b.set(0, -1, 0) }); return;
    }
    if (C?.kind === 'skykick') { // on one leg, the other boot drawn far back and up, arms out to keep his balance
      const sw = Math.sin(this.m.time * (5 + 9 * k)) * 0.025;
      this.tuck(T); T.bodyX = -0.075 * on; T.bodyY += 0.065 * on + 0.03 * hop;
      T.bodyZ += 0.095 * on; T.torsoX -= 0.24 * on; T.headX += 0.12 * on;
      T.torsoZ = sw + shake; T.mouth = 0.2; T.capeX = 0.4;
      this.foot(0, 0.15, -0.3 + 0.18 * on, { yaw: 0.12, knee: 0.13, tag: 'fight' });
      this.foot(1, 0.16, -0.33 - 0.12 * on + sw, { y: (0.14 + 0.13 * k) * on, pitch: 0.15 + 0.83 * on, tag: 'draw', fast: true });
      this.arm(0, -0.75 * on, 0.35 + 0.7 * on + sw * 3, 0.35); this.arm(1, 0.35 * on, 0.4 + 0.8 * on, 0.35); return;
    }
    // the fist held out beside him goes round and round like a crank, faster and bigger
    if (sp > 0.4) this.run(sp, dt); else { this.stand(0.2, 0.15, -0.14, { yaw: 0.25, tag: 'fight' }); T.bodyY = -0.06 * on; }
    this.crank = (s < 0.03 ? 0 : this.crank || 0) + dt * (11 + 13 * k); const a = this.crank, r = 0.27 * smooth((s - 0.06) / 0.2);
    T.torsoY = (0.3 + 0.08 * Math.sin(a)) * g * on; T.torsoZ = (-0.1 + 0.05 * Math.cos(a)) * g * on; T.headY = -T.torsoY * 0.9; T.bodyY += 0.025 * Math.sin(a) * on; T.mouth = 0.15 + 0.25 * k;
    this.hand(0, lerp(0.42, 0.72, smooth((s - 0.06) / 0.2)) + shake, 0.84 + Math.sin(a) * r, lerp(-0.02, 0.12, smooth((s - 0.06) / 0.2)) + Math.cos(a) * r, { tag: 'crank', fast: true, k: on, dir: _a.set(g * 0.75, Math.sin(a) * 0.35, 0.45 + Math.cos(a) * 0.3), palm: _b.set(0, -1, 0), pole: _pole.set(-0.2, -0.9, -0.5) });
    this.hand(1, 0.16, 0.86, 0.36, { tag: 'guard', k: on * 0.9, dir: _a.set(-0.2, 0.9, 0.4), palm: _b.set(-1, 0, 0) });
  }

  // ------------------------------------------------------------ the moves a combo ends with (fight.js STRIKES)
  strike(p, T, st, s) {
    const S = p.strike, d = S?.def; if (!d) { if (st === 'airwhirl' || st === 'flykick' || st === 'backkick' || st === 'skykick') this.airPose(p, T); return; }
    const t = S.t, [a0, a1] = S.active, dur = S.dur, back = smooth((t - a1) / Math.max(0.05, dur - a1)), out = easeOut(t / a0), k = out * (1 - back);
    if (st === 'sweep') { // down on his mittens, one leg out straight, all the way round
      const u = sat((t - 0.02) / (a1 + 0.03 - 0.02)), low = easeOut(t / 0.06) * (1 - smooth((t - a1 - 0.06) / Math.max(0.05, dur - a1 - 0.06)));
      this.tuck(T); T.bodyZ += 0.13 * low; T.torsoX -= 0.16 * low; T.torsoZ = -0.12 * low; T.headX += 0.09 * low; T.mouth = 0.6 * k; T.capeX = 1;
      this.foot(0, 0.145, -0.33 + 0.14 * low, { pitch: 0.17, yaw: 0.13, knee: 0.12, tag: 'sweep', fast: true });
      const w = low * (1 - back * 0.6); T.bootR = 0.45 * w; this.foot(1, lerp(0.145, 0.56, w), lerp(-0.33, 0.055, w), { y: 0.03 * w, pitch: 0.15 - 0.65 * w, yaw: 0.08 + w, knee: 0.12, tag: 'sweep', fast: true });
      for (const j of [0, 1]) this.hand(j, 0.29, 0.121, 0.25 + 0.1 * low, { space: 'foot', tag: 'floor', fast: true, dir: _a.set(-SG[j] * 0.3, -0.35, 1), palm: _b.set(0, -1, 0) });
      this.m.direct = { spinY: TAU * (u < 1 ? u * (2 - u) * 0.35 + u * 0.65 : 1), bodyY: T.bodyY }; if (u >= 1) this.m.direct.spinY = 0;
    } else if (st === 'slidekick') { // feet first, laid right back, one mitten dragging
      const lie = easeOut(t / 0.07) * (1 - smooth((t - a1 - 0.02) / Math.max(0.05, dur - a1 - 0.02))), wob = Math.sin(this.m.time * 26) * 0.015;
      const seat = Math.max(lie, 1 - smooth(t / 0.11));
      T.bodyY = (-0.26 + wob * 0.4) * seat; T.bodyZ = 0.055 * seat; T.torsoX = -0.78 * seat; T.torsoY = 0.23 * seat; T.headX = 0.55 * seat; T.headY = -0.19 * seat; T.capeX = 0.7; T.mouth = 0.8 * lie; T.hatS = 0.06 * lie; T.bootR = 0.5 * lie;
      this.foot(1, 0.14, 0.43 * seat + 0.07 * lie, { y: 0.05 * lie, pitch: -0.45 * seat - 0.55 * lie, yaw: 0.02, tag: 'slide', fast: true }); this.foot(0, 0.155, 0.15 * seat, { pitch: 0.08, yaw: 0.13, knee: 0.18, tag: 'slide' });
      this.hand(0, 0.4, 0.13, -0.42, { k: lie, space: 'foot', tag: 'floor', dir: _a.set(-0.4, -0.45, -0.8), palm: _b.set(0, -1, 0) }); this.arm(1, -1.25 * lie, 0.95, 0.5);
    } else if (st === 'runpunch' || st === 'bigpunch') { // everything behind one fist, back leg stretched out
      const huge = st === 'bigpunch', g = SG[0], lean = p.grounded ? 1 : 0.6;
      T.flipX = 0.2 * k * lean; T.torsoX = 0.14 * k; T.torsoY = lerp(0.7 * g, -0.85 * g, k) * (1 - back); T.headX = -0.28 * k; T.headY = -T.torsoY * 0.85; T.bodyY = -0.1 * k; T.bodyZ = 0.1 * k; T.mouth = 0.85 * k; T.capeX = 1.3 * k; T.fistL = (huge ? 1.7 * (S.power || 1) : 0.8) * k;
      this.hand(0, lerp(0.42, 0.24, k), lerp(0.72, 0.98, k), lerp(-0.2, huge ? 1.25 : 1.0, k), { tag: 'jab', fast: true, ...(huge && { max: 1.95 }), dir: _a.set(0, 0.0, 1), palm: _b.set(0.4, -1, 0), pole: _pole.set(-1, -0.3, -0.4) });
      this.arm(1, 1.05 * k, 0.55, 0.7); this.foot(1, 0.15, lerp(0, 0.36, k), { pitch: -0.2 * k, tag: 'lunge', fast: true }); this.foot(0, 0.16, lerp(0, -0.5, k), { pitch: 0.95 * k, yaw: 0.3, tag: 'lunge', fast: true });
      m_direct(this.m, 'torsoY', T.torsoY, k > 0.05); m_direct(this.m, 'flipX', T.flipX, k > 0.05);
    } else if (st === 'standkick') { // knee up, then the boot shoots out at chest height; the other foot stays where it is
      const up = easeOut(t / (a0 * 0.75)), out2 = easeOut((t - a0 * 0.35) / (a0 * 0.75)), k2 = out2 * (1 - back), hold = up * (1 - back), g = SG[1];
      T.bodyY = -0.03 * hold; T.bodyZ = -0.07 * k2; T.torsoX = lerp(0.12, -0.34, k2) * hold; T.torsoY = 0.45 * k2; T.headX = 0.25 * k2; T.headY = -0.4 * k2; T.mouth = 0.6 * k2; T.capeX = 0.6; T.bootR = 0.85 * k2;
      this.foot(0, 0.12, -0.04, { yaw: 0.45, pitch: 0.12 * k2, tag: 'fight' });
      this.foot(1, lerp(0.17, 0.4, hold), lerp(lerp(-0.04, 0.24, up), 0.62, out2) * (1 - back), { y: lerp(lerp(0, 0.34, up), 0.52, out2) * (1 - back), pitch: -1.05 * k2, yaw: 0.02, tag: 'kick', fast: true });
      this.arm(0, -1.15 * hold, 0.45, 1.0); this.arm(1, 0.65 * k2, 0.75, 0.5); m_direct(this.m, 'torsoX', T.torsoX, k2 > 0.05);
    } else if (st === 'burstkick') { // off the ground and flat behind one big boot
      const fly = easeOut(t / 0.06) * (1 - smooth((t - a1 + 0.02) / Math.max(0.05, dur - a1))), wob = Math.sin(this.m.time * 30) * 0.02;
      T.flipX = -0.62 * fly; T.bodyY = (0.05 + wob) * fly; T.bodyZ = 0.12 * fly; T.torsoX = 0.16 * fly; T.torsoY = 0.5 * fly; T.headX = 0.42 * fly; T.headY = -0.45 * fly; T.mouth = 0.95 * fly; T.capeX = 1.4 * fly; T.bootR = 1.0 * fly;
      if (fly > 0.12) { this.leg(1, -0.98, 0.04, 0.2, -0.5); this.leg(0, -1.0, 1.95, 0.16, 0.45, 0.3); } else this.stand(0.17, -0.04, 0.05);
      this.arm(1, 0.85 * fly, 0.7, 0.35); this.arm(0, -0.75 * fly, 0.85, 1.0);
      m_direct(this.m, 'flipX', T.flipX, fly > 0.05); m_direct(this.m, 'legRX', T.legRX, fly > 0.12); m_direct(this.m, 'kneeR', T.kneeR, fly > 0.12);
    } else if (st === 'downpunch') { // up on his toes with the fist far over his hat, then straight down into the ground
      const wind = easeOut(t / (a0 * 0.6)) * (1 - smooth((t - a0 * 0.62) / (a0 * 0.4))), slam = smooth((t - a0 * 0.62) / (a0 * 0.42)), hold = slam * (1 - back), g = SG[1];
      T.bodyY = 0.15 * wind - 0.25 * hold; T.bodyZ = -0.08 * wind + 0.12 * hold; T.torsoX = -0.38 * wind + 0.82 * hold; T.torsoY = (0.3 * wind - 0.5 * hold) * g; T.headX = 0.2 * wind - 0.55 * hold; T.mouth = 0.3 + 0.7 * hold; T.capeX = 1.2 * hold; T.hatS = 0.1 * wind - 0.1 * hold; T.fistR = 0.45 * wind + 1.05 * hold;
      const a = lerp(2.05, -0.42, slam), R = lerp(0.62, 0.8, bump(slam)); // over the top in one arc
      this.hand(1, lerp(0.3, 0.2, slam), lerp(0.95 + Math.sin(a) * R, 0.8, back), lerp(0.12 + Math.cos(a) * R, 0.2, back), { space: 'foot', tag: 'hook', fast: true, dir: _a.set(0, Math.sin(a - 1.0 * slam), Math.cos(a - 1.0 * slam) + 0.05), palm: _b.set(0, -Math.cos(a), Math.sin(a)), pole: _pole.set(1, 0.1, -0.4) });
      this.arm(0, lerp(-0.9 * wind, 0.9, hold), 0.7, 0.8);
      const e2 = easeOut(t / 0.08) * (1 - back); this.foot(0, 0.2, 0.24 * e2, { yaw: 0.1, pitch: 0.5 * wind, tag: 'fight', fast: true }); this.foot(1, 0.2, -0.18 * e2, { yaw: 0.45, pitch: 0.5 * wind + 0.5 * hold, tag: 'fight', fast: true });
      m_direct(this.m, 'torsoX', T.torsoX, true); m_direct(this.m, 'bodyY', T.bodyY, true); m_direct(this.m, 'torsoY', T.torsoY, true);
    } else if (st === 'flipkick' || st === 'backkick') { // one long leg goes round like the hand of a clock: front, over his head, behind
      const air = st === 'backkick', u = sat((t - 0.015) / (a1 + 0.03)), e2 = u * 0.72 + 0.28 * smooth(u), open = bump(Math.min(1, u * 1.02)) ** 0.4;
      if (air && this.bkS !== S) { this.bkS = S; const c = wrapAngle(this.m.cur.flipX); this.bk0 = c > 0 ? c - TAU : c; this.bkY = this.m.cur.bodyY; } // on from wherever the backflip has got to
      const from = air ? this.bk0 : 0, turn = from + (-TAU * (air && from < -2.2 ? 2 : 1) - from) * e2;
      this.m.direct = { flipX: u >= 1 ? 0 : turn, bodyY: air ? this.bkY * (1 - smooth(t / 0.1)) : 0.3 * bump(u) };
      T.torsoX = -0.2 * open; T.headX = -0.25 * open; T.mouth = 0.3 + 0.6 * open; T.capeX = 1; T.bootR = 0.95 * open; T.bootL = 0.3 * open;
      if (u > 0.02 && u < 0.97) { this.leg(1, -1.25 * open, 0.05, 0.05, -0.2); this.leg(0, -0.35 * open, 0.9 * open, 0.12, 0.5); m_direct(this.m, 'legRX', T.legRX, true); }
      else if (!air) this.stand(0.18, 0.04, -0.05);
      this.arms(lerp(0, -0.5, open), lerp(0.3, 1.35, open), 0.25); if (u >= 1) { if (air) this.airPose(p, T, st); else T.bodyY = -0.1 * bump((t - a1) / Math.max(0.05, dur - a1)); }
    } else if (st === 'flykick') { // laid out on his back in the air, both boots first, one a little ahead
      const k2 = easeOut(t / 0.07), nose = clamp(this.vy * 0.03, -0.35, 0.3), f = Math.sin(this.m.time * 22) * 0.05;
      T.flipX = (-1.08 - nose) * k2; T.torsoX = 0.22 * k2; T.headX = 0.72 * k2; T.headY = 0; T.mouth = 0.9; T.capeX = 1.4; T.bootR = 0.75 * k2; T.bootL = 0.5 * k2; T.bodyY = -0.12 * k2;
      this.leg(1, -0.42, 0.04, 0.08, -0.55); this.leg(0, -0.12 + f, 0.32, 0.08, -0.4); this.arm(0, -0.35 + f, 0.95, 0.35); this.arm(1, -0.35 - f, 0.95, 0.35); m_direct(this.m, 'flipX', T.flipX, true);
    } else if (st === 'tornado') { // the coil lets go: hips first, then the shoulders catch up and the arms swing out; twice round, then he runs down into the plain follow-through
      const u = sat(t / dur), open_ = smooth(t / 0.16), k2 = open_ * (1 - 0.55 * smooth((t - a1) / Math.max(0.08, dur - a1))), n = Math.max(1, Math.round(dur * 3.2));
      T.bodyY = lerp(-0.17, -0.02, open_); T.torsoY = -1.05 * (1 - smooth(t / 0.2)); T.torsoX = lerp(0.3, 0.1, open_); T.headY = 0.75 * (1 - open_); T.headX = lerp(-0.22, -0.08, open_); T.mouth = 0.6 * k2; T.capeX = lerp(0.5, 1.2, k2); T.fistL = T.fistR = 0.3 * k2;
      this.stand(lerp(0.23, 0.13, open_), 0.05, -0.05, { pitch: 0.3 * k2, yaw: 0.3 * (1 - open_), tag: 'whirl' });
      this.hand(0, lerp(0.2, 0.86, open_), lerp(0.74, 0.84, open_), lerp(0.3, 0.08, open_), { tag: 'hook', fast: true, max: 1.25, dir: _a.set(SG[0], 0.05, 0.6 * (1 - open_)), palm: _b.set(0, -1, 0) });
      this.hand(1, lerp(0.52, 0.86, open_), lerp(0.74, 0.84, open_), lerp(-0.2, 0.0, open_), { tag: 'hook', fast: true, max: 1.25, dir: _a.set(SG[1], 0.05, -0.6 * (1 - open_)), palm: _b.set(0, -1, 0) });
      const e = 0.16, q = u < e ? u * u / (2 * e) : u - e / 2, turn = 1 - (1 - q / (1 - e / 2)) ** 1.6; this.m.direct = { spinY: u >= 1 ? 0 : TAU * n * turn }; // gathers speed first, so that nothing jumps
    } else if (st === 'skykick') { // the boot goes from far behind him to straight over his head and takes him up with it
      const u = sat(t / a1), go = smooth(u * 1.1), k2 = go * (1 - back);
      T.flipX = -0.42 * k2; T.torsoX = lerp(0.96, -0.25, go) * (1 - back); T.headX = lerp(-0.83, -0.25, go) * (1 - back); T.mouth = 0.9 * k2; T.capeX = -0.3; T.hatS = 0.12 * k2; T.bootR = lerp(0.9, 1.5, go) * (1 - back); T.bodyY = 0.08 * k2; T.bodyZ = -0.1 * (1 - go);
      this.leg(1, lerp(lerp(0.95, -2.2, go), -0.6, back), 0.05 + 0.6 * back, 0.05, -0.15); this.leg(0, lerp(0, 0.3, go) * (1 - back), 0.25 + 0.5 * back, 0.08, 0.7);
      this.arm(0, lerp(-1.0, 0.7, go), 0.8, 0.4); this.arm(1, lerp(0.6, 0.9, go), 0.9, 0.4); m_direct(this.m, 'legRX', T.legRX, true); m_direct(this.m, 'torsoX', T.torsoX, true);
    } else if (st === 'airwhirl') { // air spin attack: laid over a little, twice round behind one big fist held right out, legs swinging out after it
      const u = sat((t + 0.02) / 0.4), e2 = 1 - (1 - u) ** 1.8, big = easeOut(t / 0.07), left = 1 - this.swingOut(t, S), g = SG[0], f = big * left;
      if (this.awS !== S) { this.awS = S; this.aw0 = wrapAngle(this.m.cur.spinY); } // on from wherever the air spin has got to
      T.torsoX = 0.12 * f; T.torsoZ = -0.2 * g * f; T.torsoY = -0.35 * g * f; T.headX = -0.12 * f; T.headY = 0.3 * g * f; T.mouth = 0.3 + 0.6 * f; T.capeX = 1.4; T.hatS = -0.05 * f; T.fistL = 1.15 * f; T.bodyY = 0.05 * f;
      this.fistOut(p, left); this.arm(1, 0.25, lerp(0.6, 1.3, f), 0.35);
      this.leg(0, lerp(-0.2, -0.75, f), lerp(0.5, 1.35, f), 0.14, 0.4); this.leg(1, 0.2 * f, lerp(0.4, 0.55, f), lerp(0.1, 0.5, f), 0.6);
      this.m.direct = { spinY: u >= 1 ? 0 : this.aw0 + (TAU * 2 - this.aw0) * e2 };
    } else { // spin punch: wound up like a spring, then a whole turn into one fist
      const u = sat(t / a1), coil = bump(u / 0.62), go = smooth((u - 0.3) / 0.7), back = this.swingOut(t, S), big = go * (1 - back), g = SG[0];
      T.bodyY = -0.16 * coil + 0.03 * big; T.torsoX = 0.16 * coil + 0.1 * big; T.torsoY = (lerp(1.0 * coil, -1.0, go) * g) * (1 - back); T.torsoZ = -0.14 * big * g; T.headY = -T.torsoY * 0.7; T.headX = -0.1; T.bodyZ = 0.08 * big; T.mouth = 0.4 + 0.6 * big; T.capeX = 1.3; T.fistL = 1.1 * Math.max(coil * 0.4, big);
      const a = lerp(-2.0, 0.42, go) + 0.35 * back, R = lerp(0.5, 0.98, go) * (1 - 0.35 * back); this.whirlA = a;
      this.hand(0, Math.sin(a) * R * g, lerp(0.7, 0.84, go), Math.cos(a) * R, { tag: 'hook', fast: true, k: 1 - smooth(back / 0.8), dir: _a.set(Math.sin(a), 0.05, Math.cos(a)), palm: _b.set(0, -1, 0), pole: _pole.set(-1, -0.2, -0.3) });
      this.arm(1, 0.35 + 0.6 * big, 1.15, 0.5);
      this.foot(1, 0.17, 0.26 * big, { pitch: -0.1, yaw: -0.2, tag: 'whirl', fast: true }); this.foot(0, 0.19, -0.26 * big, { pitch: 0.75 * go * (1 - back), yaw: 0.5, tag: 'whirl', fast: true });
      const turn = TAU * smooth(sat((t - 0.02) / (a0 + 0.05))); this.m.direct = { spinY: turn >= TAU - 1e-3 ? 0 : turn }; m_direct(this.m, 'torsoY', T.torsoY, true); m_direct(this.m, 'bodyY', T.bodyY, true);
    }
  }

  // After its blow a spin punch swings out in one movement, 0 to 1, that goes on under his next steps (_recover in fight.js).
  swingOut(t, d) { return smooth((t - d.active[1]) / (d.dur + 0.75 * (d.rest ?? d.def.rest) - d.active[1])); }
  fistOut(p, left) { this.hand(0, 0.98, 0.74 + 0.08 * left, 0.1, { tag: 'hook', fast: true, k: smooth(left / 0.8), dir: _a.set(SG[0], 0.05, 0), palm: _b.set(0, -1, 0), pole: _pole.set(-0.3, -0.4, -1) }); }
  followThrough(p, T, st) {
    if (!(p._recover > 0) || !p._restPose || p.strike || !SETTLES.has(st)) return;
    if (st === 'crouch' && (p._restPose === 'twister' || p._restPose === 'whirl')) {
      // Return to the floor contacts without taking a standing follow-through.
      T.torsoY += 0.18 * smooth(p._recover / 0.16);
      return;
    }
    if (p._restPose === 'twister') { // both arms sink to his sides while he gets his balance back
      const u = 1 - p._recover / STRIKES.tornado.rest, left = 1 - smooth(u / 0.85); T.torsoX += 0.1 * bump(u); T.bodyY -= 0.05 * bump(u); T.headX += 0.06 * bump(u); T.fistL = T.fistR = 0.14 * left;
      for (const j of [0, 1]) this.hand(j, lerp(0.5, 0.86, left), lerp(0.55, 0.84, left), 0.04, { tag: 'hook', fast: true, max: 1.25, k: smooth(left / 0.7), dir: _a.set(SG[j], -0.7 * (1 - left), 0), palm: _b.set(0, -1, 0) }); return;
    }
    if (p._restPose !== 'whirl') return;
    const d = STRIKES.whirl, back = this.swingOut(d.dur + d.rest - p._recover, d), left = 1 - back, air = p._airRest, g = SG[0], a = 0.42 + 0.35 * back, R = 0.98 * (1 - 0.35 * back);
    T.torsoY -= (air ? 0.35 : 1) * g * left; T.headY += (air ? 0.3 : 0.7) * g * left; T.torsoX += 0.1 * left; T.torsoZ -= 0.14 * left * g; T.fistL = 1.1 * left;
    if (air) this.fistOut(p, left); else this.hand(0, Math.sin(a) * R * g, 0.84, Math.cos(a) * R, { tag: 'hook', fast: true, k: 1 - smooth(back / 0.8), dir: _a.set(Math.sin(a), 0.05, Math.cos(a)), palm: _b.set(0, -1, 0), pole: _pole.set(-1, -0.2, -0.3) });
  }

  // ------------------------------------------------------------ put the pose on the model
  blend(c, dt, unit) { // contacts are exact; when the contact itself changes, the jump is faded out instead of the motion being lagged
    const rate = 1 - Math.exp(-dt / (c.on && c.fast ? 0.028 : 0.045)); c.w += ((c.on ? c.k : 0) - c.w) * rate; if (c.w < 0.004 && !c.on) { c.w = 0; c.tag = ''; return false; }
    if (!c.on) return true;
    if (c.set !== c.tag) { if (c.w > 0.12 && c.tag && c.space === c.sp0) { c.off.copy(c.last).sub(c.pos); if (c.off.lengthSq() > 1.2 * unit * unit) c.off.set(0, 0, 0); c.op = c.lp - c.pitch; c.oy = c.ly - c.yaw; } else { c.off.set(0, 0, 0); c.op = c.oy = 0; } c.tag = c.set; c.sp0 = c.space; c.at = null; }
    // slow contacts are eased as well, so a stance can drift without popping
    if (!c.fast) { if (c.at) { const q = 1 - Math.exp(-dt / 0.05); c.at.lerp(c.pos, c.space === 'world' ? 1 : q); c.ap += (c.pitch - c.ap) * q; c.ay += (c.yaw - c.ay) * q; } else { c.at = (c.buf ??= new V3()).copy(c.pos); c.ap = c.pitch; c.ay = c.yaw; } } else { c.at = (c.buf ??= new V3()).copy(c.pos); c.ap = c.pitch; c.ay = c.yaw; }
    const f = Math.exp(-dt / 0.05); c.off.multiplyScalar(f); c.op *= f; c.oy *= f;
    c.last.copy(c.at).add(c.off); c.lp = c.ap + c.op; c.ly = c.ay + c.oy; return true;
  }
  // A hold further away than his arms are long: his whole body goes to it, instead of the arm growing.
  drawIn(dt, p) {
    const m = this.m, G = m.bodyG, S = p.scale || 1, want = _s.set(0, 0, 0); let n = 0;
    for (const j of [0, 1]) if (this.hands[j].on && this.hands[j].space === 'world' && this.hands[j].k > 0.3) n++;
    if (n) {
      m.torso.updateWorldMatrix(true, false);
      for (let i = 0; i < 6; i++) for (const j of [0, 1]) {
        const h = this.hands[j]; if (!h.on || h.space !== 'world' || h.k <= 0.3) continue; const max = (m.limbs.arm[j].length * h.max * TAUT + h.shrug) * S * 0.97;
        _v.copy(h.pos).addScaledVector(h.dir, h.aim ? -HAND * h.big * S : 0).sub(_w.copy(this.shoulder[j]).applyMatrix4(m.torso.matrixWorld)).sub(want);
        if (h.slip) _v.y -= clamp(_v.y, -max * 0.6, max * 0.6);
        const far = _v.length() - max * h.near; if (far > 0) want.addScaledVector(_v.normalize(), far * 0.7);
      }
      want.applyQuaternion(G.parent.getWorldQuaternion(_qa).invert()).divideScalar(S); if (want.length() > 0.55) want.setLength(0.55);
    }
    this.tug.lerp(want, 1 - Math.exp(-dt / 0.045)); if (this.tug.lengthSq() < 1e-8) return;
    G.position.add(this.tug); G.updateMatrix();
  }
  apply(dt, p, sp) {
    const m = this.m, T = m.tgt, C = m.cur, D = m.direct, kf = 1 - Math.exp(-dt / 0.05), flipR = 1 - Math.exp(-dt / 0.07), fwd = FLIPS.has(this.st) || FLIPS.has(this.prev);
    for (const key in T) {
      if (D && key in D) { C[key] = D[key]; continue; }
      const ang = key === 'flipX' || key === 'spinY' || key === 'flipZ';
      if (ang) { let a = wrapAngle(C[key]); if (key === 'flipX' && fwd && a > 0.9 * Math.PI * 0.5 && T.flipX < 0.5) a -= TAU; if (key === 'spinY' && a > 0.6 && T.spinY < 0.1 && (this.prev === 'spin' || this.prev === 'airspin' || this.prev === 'twirl' || this.prev === 'sweep' || this.prev === 'whirl' || this.prev === 'airwhirl')) a -= TAU; C[key] = a; } // finish a roll or spin forwards, never unwind it
      C[key] += (T[key] - C[key]) * (ang ? flipR : kf);
    }
    m.flipG.position.y = PIV + C.pivD + this.thick; m.flipG.rotation.set(C.flipX, 0, C.flipZ); m.spinG.rotation.y = C.spinY;
    m.bodyG.position.set(C.bodyX, C.bodyY - PIV, C.bodyZ);
    m.torso.rotation.set(C.torsoX, C.torsoY, C.torsoZ); m.head.rotation.set(C.headX, C.headY, C.headZ); this.stance.body(m);
    const br = p.state === 'idle' && !m._sleep ? 1 + 0.02 * Math.sin(m.time * 2.6) : m._sleep ? 1 + 0.035 * Math.sin(m.time * 1.5) : 1; m.torso.scale.set(1 / Math.sqrt(br), br, 1 / Math.sqrt(br));
    m.hat.scale.set(1 - C.hatS * 0.12, 1 + C.hatS, 1 - C.hatS * 0.12);
    if (m.pom) { const u = this.duck = (this.duck || 0) + ((p.state === 'bars' ? 1 : 0) - (this.duck || 0)) * kf, o = (m.pom.userData.rest ??= m.pom.position.clone()); m.pom.position.set(o.x, lerp(o.y, 0.05, u), lerp(o.z, -0.41, u)); m.pom.scale.set(1, lerp(1, 1 / (1 + C.hatS), u), 1); } // under the bars the bobble flops down the back of his hat
    m.mouth.scale.y = 0.35 + clamp(C.mouth, 0, 1) * 0.9;
    const legs = m.limbs.leg, arms = m.limbs.arm; m.bodyG.updateMatrix(); m.torso.updateMatrix(); if (m.carryMode) this.load.solve(this.hands); this.drawIn(dt, p);
    const side = smooth((Math.abs(m.torso.matrix.elements[8]) - 0.4) / 0.4); // chest turned side-on, as with a bow: the hips are less wide that way, so the tops of the legs draw in and stay under the clothes
    for (const j of [0, 1]) {
      // ---- leg
      const n = N[j], hip = m.legs[j], L = legs[j], f = this.feet[j]; hip.position.copy(this.hip[j]); hip.position.x *= 1 - 0.45 * side; _q.setFromEuler(_e.set(C['leg' + n + 'X'], C['leg' + n + 'Y'], C['leg' + n + 'Z'], 'XZY')); let bend = C['knee' + n], st = 1, wf = 0;
      if (this.blend(f, dt, 1)) { wf = f.w; _v.copy(f.last).sub(hip.position); _v.sub(m.bodyG.position); _v.y -= PIV + this.thick; within(_v, L.length * LIMB_MAX * TAUT, _w.set(0, 1, 0), !f.slip); reach(L, _v, f.pole, RES); _q.slerp(RES.q, wf); bend = lerp(bend, RES.bend, wf); st = Math.min(LIMB_MAX, lerp(1, RES.stretch, wf)); }
      hip.quaternion.copy(_q); L.set(bend, st); _q2.setFromEuler(_e.set(L.tilt + C['foot' + n + 'X'], C['foot' + n + 'Y'], 0, 'XYZ'));
      if (wf) _q2.slerp(_qc.copy(_q).invert().multiply(_qa.setFromEuler(_e.set(f.lp, f.ly, 0, 'YXZ'))), wf); m.boots[j].quaternion.copy(_q2); m.boots[j].scale.setScalar(1 + Math.max(0, C['boot' + n]));
      // The charged boot deliberately sweeps above the waist. Keep its full arc.
      const highKick = p.state === 'skykick' && j === 1;
      const R = !highKick && (f.on ? f.set === 'gait' : !p.grounded) && (m.cloth?.roof() || m.hem?.roof()); if (R) this.underRoof(R, j, bend, st);
    }
    let world = false;
    for (const j of [0, 1]) {
      // ---- arm
      const n = N[j], sh = m.arms[j], L = arms[j], h = this.hands[j]; _q.setFromEuler(_e.set(C['arm' + n + 'X'], C['arm' + n + 'Y'], C['arm' + n + 'Z'], 'XZY')); let bend = C['elb' + n], w = 0; const lim = this.long[j] = h.on && h.max > LIMB_MAX ? h.max : LIMB_MAX + (this.long[j] - LIMB_MAX) * Math.exp(-dt / 0.05), st0 = Math.min(LIMB_MAX, 1 + C['str' + n]), jab = h.on && (h.set === 'jab' || h.set === 'hook'), loose = this.loose[j] = jab ? 1 : this.loose[j] * Math.exp(-dt / 0.05); let st = st0; sh.position.copy(this.shoulder[j]);
      const sc = h.on && h.space === 'world' ? p.scale || 1 : 1;
      if (this.blend(h, dt, sc)) {
        w = h.w; const W = h.space === 'world'; if (W && !world) { m.torso.updateWorldMatrix(true, false); world = true; }
        if (W) _inv.copy(m.torso.matrixWorld).invert(); else { _inv.copy(m.torso.matrix).invert(); if (h.space === 'foot') _inv.multiply(_ma.makeTranslation(-m.bodyG.position.x, -m.bodyG.position.y - PIV - this.thick, -m.bodyG.position.z)); }
        _v.copy(h.last).applyMatrix4(_inv);
        const dir = _a.copy(h.dir), palm = _b.copy(h.palm); if (h.aim) { dir.transformDirection(_inv); palm.transformDirection(_inv); palm.addScaledVector(dir, -palm.dot(dir)).normalize(); _v.addScaledVector(dir, -HAND * h.big); }
        const pole = _pole.copy(h.pole).transformDirection(_inv), most = L.length * lerp(lim, 4, loose);
        // a far reach also lifts the shoulder toward it
        _w.copy(_v).sub(this.shoulder[j]); const far = _w.length() - L.length * 1.15; if (far > 0) sh.position.addScaledVector(_w.normalize(), Math.min(lerp(h.shrug, 0.17, loose), far * 0.5) * w);
        _v.sub(sh.position); if (!h.aim) { reach(L, _v, pole, RES); _v.setLength(Math.max(0.05, _v.length() - HAND * 0.9)); }
        within(_v, most * TAUT, _w.set(0, 1, 0).transformDirection(_inv), false, h.slip);
        reach(L, _v, pole, RES); _q.slerp(RES.q, w); bend = lerp(bend, RES.bend, w); st = Math.min(lerp(lim, 4, loose), lerp(st0, RES.stretch, w));
        if (h.aim) { _ma.makeBasis(_w.copy(palm).multiplyScalar(-SG[j]), _s.copy(dir).negate(), _v.crossVectors(_w, _s)); _qa.setFromRotationMatrix(_ma); }
      }
      sh.quaternion.copy(_q); L.set(bend, st, sat((lim - LIMB_MAX) / 0.1)); _q2.setFromEuler(_e.set(L.tilt + C['hand' + n + 'X'], 0, C['hand' + n + 'Z'], 'XYZ')); if (w && h.aim) _q2.slerp(_qc.copy(_q).invert().multiply(_qa), w); m.mittens[j].quaternion.copy(_q2);
      m.mittens[j].scale.setScalar(1 + C['fist' + n]);
    }
    this.stance.weapon(m);
    if (m.leftWeapon && m.leftGrip.visible) {
      // The mitten follows the arm, but the spare keeps its outward tilt.
      const g = m.leftGrip;
      this.leftQ ??= new THREE.Quaternion();
      g.parent.getWorldQuaternion(g.quaternion).invert().multiply(m.bodyG.getWorldQuaternion(this.leftQ))
        .multiply(this.leftQ.setFromEuler(m.leftTurn));
    }
  }
}
const _qa = new Q(), _qc = new Q(), _ma = new THREE.Matrix4();
const MOST_FOLD = 0.8, _r0 = new Q(), _r1 = new Q(), _r2 = new Q(), _r3 = new Q(), _r4 = new Q(), _k0 = new V3(), _k1 = new V3(), _k2 = new V3();
// Shorten v (joint to wrist or ankle) to `max`. A floor contact (`flat`) keeps its height and comes nearer; a slipping hold keeps its
// distance to the pole or wall and moves along `up`.
function within(v, max, up, flat, slip = !flat) {
  const d = v.length(); if (d <= max) return v; if (!flat && !slip) return v.setLength(max);
  const a = v.dot(up); v.addScaledVector(up, -a); const h = Math.max(1e-6, v.length()), A = Math.abs(a); let a1, h1; // both ways end in the same place where they meet, so nothing jumps
  if (flat) { a1 = Math.min(A, max * 0.98); h1 = Math.min(h, Math.sqrt(max * max - a1 * a1)); } else { h1 = Math.min(h, max * 0.98); a1 = Math.min(A, Math.sqrt(max * max - h1 * h1)); }
  return v.multiplyScalar(h1 / h).addScaledVector(up, Math.sign(a) * a1);
}
function m_direct(m, key, v, on) { if (on) (m.direct ||= {})[key] = v; }
