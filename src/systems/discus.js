// The Discus: he throws it, it stops ahead of him and spins there, and comes back by itself. A weapon record with `control` runs its own
// buttons (systems/loadout.js step), so this file is all there is to it: Discus is the thrower's half, DiscusShot the disc in the air.
//   tap attack            out in the direction of the stick, a short hover, home again
//   hold attack           it stays out, up to HOLD seconds. Touching it then bounces him, once in the air
//   attack while it hovers  once for each throw it goes for the nearest foe or treasure; with none about it comes home
//   attack and spin together, or out of a spin   it sweeps once round him
//   crouch and attack together in the air   straight down, and off along the ground like a wheel. He does not pound; crouch alone still does
//   crouch, attack and spin together   down to the ground, and round him on it like a wheel, in the air or standing
//   attack in the fall of a pound   he pounds, and it rolls off where he lands
//   crouching             moving, or landing from a pound: it rolls along the ground. Standing still, or in a backflip: straight up, on its edge
//                         Pressed together with attack on the move it is only that throw: he does not slow down
//   aiming                at the crosshair
// He bounces off it twice in one time in the air at most: once off a disc he threw while he stood on the ground, be it ahead of him or
// overhead, and once off one he threw in the air. A pound onto it sends him higher.
// In the air a throw holds him up for a moment, once until he lands, bounces or grabs something.
// Every position is told in the frame the caller works in (play/actorFrame.js), so all of this holds on planets and walls too.
import * as THREE from 'three';
import { MASK } from '../core/constants.js';
import { ProjectileEntity } from './projectileKit.js';
import { bodyPoint, fromBody } from '../play/actorFrame.js';
import { consumePress } from '../play/Input.js';
import { hitview, seeHit } from './hitview.js';
import { DiscusTrail } from '../gfx/discusTrail.js';

export const DISCUS = {
  reach: 7.2, air: 5.8, out: 0.34, up: 4.8, roll: 11, rollSpeed: 17, drop: 14, dropSpeed: 34, aimReach: 13, // metres, seconds
  hover: 0.2, hold: 2,           // how long it waits after a tap, and at most
  rehit: 0.4, grab: 0.55,        // seconds between two blows on one foe; how near it takes a coin
  spinTime: 0.52, spinReach: 2.9, spinTurns: 1.25,
  ringTime: 1.05, ring: 3, ringTurns: 1.75,
  seek: 9, seekSpeed: 30, home: 24, homeMax: 46, far: 30,
  lift: 3.6, stall: 0.3,         // what a throw in the air does for him
  bounce: 15.2, bouncePound: 17.6, bounceRun: 14.4, bounceDive: 9.6, // up; the most forward speed it keeps, and after a dive
  touchAir: 1.15, touchRun: 0.95, lean: 4, leanUp: 3.4, leanSpeed: 13, // how near he has to come; from how far, in the air, it comes to meet him
  chord: 0.135, chordDown: 0.2,                  // two buttons this close together are one press, in either order
  buffer: 0.28, streak: 0.55,
};
// its lines on the pause menu's Attacks page (systems/weaponMoves.js)
const R = ['attack'], LOW = ['crouch', 'attack'];
export const DISCUS_ATTACKS = {
  combos: [['discThrow', [R], 'Throw it ahead'], ['discHold', [R], 'Hold: it stays out, jump on it to bounce'], ['discSeek', [R, R], 'Again while it hovers: after a foe or treasure'], ['discBig', [R, R, R], 'Catch and throw: every third one is big'], ['discPound', [['jump'], ['crouch'], R], 'Ground pound, and it rolls off']],
  singles: [['discRoll', [LOW], 'Roll, moving'], ['discUp', [LOW], 'Up, standing'], ['discDown', [['jump'], LOW], 'Down, then roll'], ['discAim', [['aim'], R], 'Aimed throw'],
    ['discAround', [['spin', 'attack']], 'Sweep all round'], ['discRing', [['crouch', 'spin', 'attack']], 'Circle on the ground'], ['spin', [['spin']], 'Spin']],
};
const D = DISCUS, FLAT = 0.6, HEAD_ON = Math.cos(Math.PI / 6);
const V = () => new THREE.Vector3(), _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), UP = new THREE.Vector3(0, 1, 0);
const play = (ctx, name, o) => { try { ctx.audio?.play(name, o); } catch (e) { /* no sound */ } };
const fx = (ctx, kind, at, o) => { try { ctx.particles?.burst(kind, at, o); } catch (e) { /* no particles */ } };
const now = (ctx) => ctx.heroTime ?? ctx.time ?? 0;
const mine = (e) => !e._borrowed && !e.ctrl?._borrowed && !e.friendly && !e.isPal && !e.mountable;

// ------------------------------------------------------------------ in his hands
export class Discus {
  constructor(lo) { this.lo = lo; this.shot = null; this.want = 0; this.lifted = false; this.bounced = false; this.stallT = 0; this.streak = 0; this.caughtAt = -9; this.spunAt = -9; this.landedAt = -9; this.wasPound = false; this.pressedAt = this.lowAt = this.crouchAt = this.spinAt = this.thrownAt = this.armedAt = -9; this.live = { out: false, mode: null, kind: null, big: false, held: false, thrown: 9, caught: 9, at: V() }; this.vx = this.vy = this.vz = 0; }
  get out() { const s = this.shot; return !!s && s.alive !== false && !s._done; }

  step(dt, input) {
    const lo = this.lo, p = lo.player, ctx = lo.ctx, k = input.attack || {}, st = p.state;
    const firm = p.grounded || st === 'swim' || p.onHandhold; // he has something to stand on or hold
    if (firm) { this.lifted = this.bounced = false; this.stallT = 0; }
    if (st === 'pound') this.wasPound = true; else if (this.wasPound) { this.wasPound = false; if (p.grounded || st === 'poundLand') this.landedAt = now(ctx); }
    if (this.shot && !this.out) this.shot = null;
    this.want = Math.max(0, this.want - dt);
    const spin = st === 'spin' || st === 'airspin';
    let press = !!k.pressed;
    if (spin && p._attackWait) { press = true; this.endSpin(p); } // PlayerController keeps a press back until a spin has struck; this throw IS the end of the spin
    // two buttons at once, whichever came first
    const T = now(ctx), near = (at) => T - at <= D.chord, air = !firm && !p.mounted;
    if (press) this.pressedAt = T; if (input.crouch?.pressed) { this.crouchAt = air ? T : -9; this.lowAt = air ? -9 : T; this.ran = { x: p.vel.x, z: p.vel.z, sp: p.hSpeed, sprint: p.sprinting, t: p.sprintT }; } if (input.spin?.pressed && !input.oldScheme) this.spinAt = T;
    const low = (at) => T - at <= D.chordDown, both = near(this.pressedAt), hang = st === 'pound' && !p.poundPhase;
    if (press) { this.spinThrow = spin || T - this.spunAt < 0.05; this.downThrow = this.ringThrow = false; }
    const all = low(this.pressedAt) && (spin || low(this.spinAt)) && (air ? hang || low(this.crouchAt) : p.grounded && input.crouch?.held) && (press || input.spin?.pressed || input.crouch?.pressed);
    if (all && (hang || this.free(p))) { this.ringThrow = true; this.spinThrow = this.downThrow = false; consumePress(input, 'spin'); if (air) consumePress(input, 'crouch'); if (hang) this.endPound(p); }
    else if (both && near(this.spinAt) && st !== 'dive' && !p.onHandhold && (press || input.spin?.pressed)) { this.spinThrow = true; this.downThrow = false; consumePress(input, 'spin'); }
    else if (low(this.pressedAt) && air && (hang && press || low(this.crouchAt) && (press || input.crouch?.pressed)) && (hang || this.free(p) && st !== 'swim')) {
      this.downThrow = true; this.spinThrow = false; consumePress(input, 'crouch');
      if (hang) this.endPound(p);
    }
    if (st !== 'pound') { this.vx = p.vel.x; this.vy = p.vel.y; this.vz = p.vel.z; }
    if (spin) this.spunAt = T;
    if (this.stallT > 0) { this.stallT -= dt; if (!firm && st !== 'dive' && st !== 'pound') p.vel.y = Math.max(p.vel.y, D.lift * Math.max(0, this.stallT / D.stall) ** 1.5); }

    if (this.out) {
      const s = this.shot; s.held = !!k.held; s.heldAt = now(ctx);
      const late = p.grounded && input.crouch?.pressed && s.kind === 'out' && s.mode === 'out' && !this.ringThrow && !this.spinThrow && (this.onTheMove(p, input) ? 'roll' : 'up'); // attack a moment before crouch
      const turn = T - this.thrownAt <= D.chordDown && (late || (this.ringThrow ? s.mode !== 'back' && !s.ring && 'ring' : s.mode === 'out' && (this.spinThrow ? 'spin' : this.downThrow ? 'down' : null)));
      if (turn) { s.turnInto(turn, this.heading(p, input)); this.spinThrow = this.downThrow = this.ringThrow = false; this.arm(p, turn); if (turn === 'roll' || turn === 'ring') this.runOn(p, input); }
      else if (press) { if ((this.spinThrow || this.downThrow || this.ringThrow) && s.mode !== 'spin') { this.want = 0.6; s.go('back'); } else if (st !== 'dive' && !s.press()) this.want = 0.5; }
      this.touch(p, input);
    } else {
      if (press || this.want > 0 && st === 'pound') this.want = D.buffer; // pressed in the fall of a pound, it waits for the ground
      if (this.want > 0 && this.free(p)) { this.want = 0; this.throw(p, input); }
    }
    lo.holding = false; lo.charge = 0;
    this.tell(p);
  }
  free(p) { return !p.onHandhold && !['dive', 'pound', 'poundjump', 'hurt', 'held', 'launched', 'dead'].includes(p.state) && !p.isPounding && !(p.controlLock > 0.1 && p.state !== 'walljump'); }
  endPound(p) { p.setState('fall'); p.poundPhase = 0; p._pounded = false; p.vel.set(this.vx, Math.min(this.vy, D.lift), this.vz); } // it had only just begun: he flies on as he was
  endSpin(p) { p._attackWait = false; if (p.state === 'spin') { p._spinCd = p._t.spinCooldown; p._spinQueued = false; p.setState(p.hSpeed > 0.3 ? 'run' : 'idle'); } else p.setState('fall'); }

  onTheMove(p, input) { return Math.max(p.hSpeed || 0, (p._wish?.(input).mag || 0) * 4) > 1.5; }
  // crouch was only half of this throw: he runs on as fast as he was, until he presses it anew
  runOn(p, input) {
    if (!p.grounded || now(this.lo.ctx) - this.lowAt > D.chordDown || !this.ran || !this.onTheMove(p, input) || !/^(run|idle|land|crouch|crouchslide|skid|brake)$/.test(p.state)) return;
    const { x, z, sp, sprint, t } = this.ran; p.crouchSpent = true; if (p.hSpeed < sp) { p.vel.x = x; p.vel.z = z; }
    if (/^crouch/.test(p.state)) p.setState('run'); p.sprinting = sprint; p.sprintT = t;
  }
  heading(p, input) { const w = p._wish?.(input); return w?.mag > 0.15 ? Math.atan2(w.x, w.z) : p.yaw; }
  // What his body needs to know to hold, throw, wait for and catch a disc: m.discLive, fresh every frame while he has one. Every weapon with
  // `grip: 'disc'` tells the same, so one set of animations does for all of them. Times are in seconds since it happened
  tell(p) {
    const m = p.model, s = this.out ? this.shot : null, L = this.live, T = now(this.lo.ctx); if (!m) return;
    L.out = !!s; L.mode = s ? s.mode : null; L.kind = s ? s.kind : L.kind; L.big = !!s?.big; L.held = !!s?.held; L.thrown = T - this.armedAt; L.caught = T - this.caughtAt; if (s) s.center(L.at); m.discLive = L;
  }
  arm(p, mode) { const m = p.model; this.armedAt = now(this.lo.ctx); if (m?.lad?.discThrow) return; // he has throws of his own for discs, and reads them from m.discLive
    if (mode === 'spin' || mode === 'ring') m?.swingAnim?.({ anim: 'spin', dur: 0.36, active: [0, 0], color: 0xffffff, step: 0, kind: 'ranged' }); else m?.throwAnim?.(mode === 'roll' || mode === 'down'); }

  throw(p, input) {
    const lo = this.lo, ctx = lo.ctx, w = p._wish?.(input) || { x: 0, z: 0, mag: 0 }, S = p.scale || 1, crouch = !!input.crouch?.held && p.grounded;
    const pounded = now(ctx) - this.landedAt < 0.25; this.landedAt = -9;
    let mode = 'out';
    if (lo.aiming) mode = 'aim';
    else if (this.ringThrow) mode = 'ring';
    else if (this.spinThrow) mode = 'spin';
    else if (this.downThrow && !p.grounded) mode = 'down';
    else if (pounded || crouch && Math.max(p.hSpeed || 0, w.mag * 4) > 1.5 || p.state === 'slide' || p.state === 'roll') mode = 'roll';
    else if (crouch || p.state === 'backflip') mode = 'up';
    this.spinThrow = this.downThrow = this.ringThrow = false; this.thrownAt = now(ctx);
    // he turns to the stick in the same instant; a foe close to that line is met in full
    let yaw = w.mag > 0.15 ? Math.atan2(w.x, w.z) : p.yaw, pitch = 0, reach = D.reach;
    const from = _a.set(p.pos.x, p.pos.y + 0.85 * S, p.pos.z);
    if (mode === 'aim') {
      const ray = ctx.combat?.aimRay?.(), dir = ray?.point ? _b.copy(ray.point).sub(from) : _b.copy(ray?.dir || _c.set(Math.sin(p.yaw), 0, Math.cos(p.yaw)));
      reach = Math.min(D.aimReach, ray?.point ? Math.max(1.2, dir.length()) : D.aimReach); dir.normalize(); yaw = Math.atan2(dir.x, dir.z); pitch = Math.asin(Math.max(-1, Math.min(1, dir.y)));
    } else if (mode === 'out') {
      const foe = ctx.combat?.autoAim?.(from, yaw, { deg: 24, range: D.reach + 1.5 });
      if (foe) { const at = bodyPoint(ctx, foe, (foe.body?.height ?? 1) * 0.5, _b).sub(from), flat = Math.hypot(at.x, at.z); if (flat > 0.3) { yaw = Math.atan2(at.x, at.z); pitch = Math.max(-0.5, Math.min(0.6, Math.atan2(at.y, flat))); } }
    }
    if (mode !== 'aim') p.yaw = yaw;
    this.streak = now(ctx) - this.caughtAt < D.streak ? this.streak + 1 : 1;
    if (mode === 'out' && !p.grounded && p.state !== 'swim') reach = Math.min(reach, D.air + 0.17 * (p.hSpeed || 0)); // from a standing jump a dive still gets to it
    const big = this.streak % 3 === 0 && mode === 'out'; // the third throw in a row is the big one
    const dir = _d.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)); if (mode === 'up') dir.set(0, 1, 0); if (mode === 'down' || mode === 'ring') dir.set(0, -1, 0);
    // it starts just ahead of him, but never on the far side of a wall
    const lead = mode === 'spin' || mode === 'down' || mode === 'ring' ? 0 : 0.5 * S; let wall = null; if (lead) wall = ctx.world?.raycast?.(from, dir, lead + 0.3, MASK.SOLID);
    from.addScaledVector(dir, wall ? Math.max(0, wall.dist - 0.35) : lead);
    const look = lo.eq?.looks?.get?.('discus'), s = ctx.spawn?.('discus_shot', { pos: [from.x, from.y - 0.45, from.z], yawRad: yaw, props: look ? { $look: look } : {} });
    if (!s) return;
    this.shot = s; s.launch(p, this, { ground: p.grounded || p.state === 'swim', mode, dir, reach: big ? reach * 1.25 : reach, big, yaw, held: !!input.attack?.held });
    if (!p.grounded && p.state !== 'swim' && !this.lifted) { this.lifted = true; this.stallT = D.stall; if (p.vel.y < D.lift) p.vel.y = D.lift; }
    lo._shotAt = now(ctx); this.arm(p, mode); if (mode === 'roll' || mode === 'ring') this.runOn(p, input);
    play(ctx, big || mode === 'spin' || mode === 'ring' ? 'disc_throw_big' : 'disc_throw', { pos: p.pos, pitch: 1 + 0.08 * ((this.streak - 1) % 3) });
    ctx.combat?.emit?.('weaponShot', { weapon: 'discus', charge: 0 });
  }

  // while the button keeps it out he can bounce off it: from any side in the air, by running into it on the ground
  touch(p, input) {
    const s = this.shot, spent = this.bounced && !s.ground; if (!s.bouncy || spent || p.onHandhold || p.state === 'swim' || p.mounted) return;
    const S = p.scale || 1, ctx = this.lo.ctx, at = bodyPoint(ctx, s, s.rec.radius, _a), h = Math.max(0.4 * S, Math.min((p.height ?? 1.6) - 0.3 * S, at.y - p.pos.y));
    const near = Math.hypot(at.x - p.pos.x, at.y - (p.pos.y + h), at.z - p.pos.z), w = p._wish?.(input) || { x: 0, z: 0, mag: 0 };
    if (p.grounded ? near > D.touchRun * S || w.mag < 0.3 || w.x * (at.x - p.pos.x) + w.z * (at.z - p.pos.z) < 0 : near > D.touchAir * S) return;
    const dive = p.state === 'dive', pound = p.isPounding, sp = Math.min(p.hSpeed, dive ? D.bounceDive : D.bounceRun), go = _b.set(p.vel.x, 0, p.vel.z);
    if (w.mag > 0.2) { go.set(w.x, 0, w.z).normalize().multiplyScalar(Math.max(sp, 6 * w.mag)); } else if (go.lengthSq() > 0.01) go.setLength(sp);
    if (!p.grounded && !s.ground) this.bounced = true; // the one off a disc thrown from the ground is how he takes off, and is not counted
    p.bounce(13, { vel: { x: go.x, z: go.z } }); p.vel.y = Math.max(p.vel.y, pound ? D.bouncePound : D.bounce); p._bounceUp = false; // the same height whatever else he holds down
    this.lifted = false; this.stallT = 0; this.want = 0; s.bounceOff();
    play(ctx, 'disc_bounce', { pos: p.pos, pitch: pound ? 0.85 : 1 }); fx(ctx, 'ring', at.clone(), { color: 0xffffff, size: 1.1 }); fx(ctx, 'star', at.clone(), { count: 5, speed: 4 });
    try { ctx.camera?.shake?.(0.06, 80); } catch (e) { /* no camera */ }
  }
  caught(s) {
    const { player: p, ctx } = this.lo; if (this.shot === s) this.shot = null;
    this.caughtAt = now(ctx); if (this.want > 0) this.want = Math.max(this.want, 0.05);
    play(ctx, 'disc_catch', { pos: p.pos }); if (p.grounded) p.model?.squash?.(0.94);
    fx(ctx, 'sparkle', bodyPoint(ctx, p, 0.8 * (p.scale || 1), V()), { count: 3, size: 0.5 });
  }
}
export const controlDiscus = (lo, dt, input) => (lo._discus ||= new Discus(lo)).step(dt, input);
export const discusOut = (lo) => !!lo._discus?.out;

// ------------------------------------------------------------------ in the air
export class DiscusShot extends ProjectileEntity {
  constructor(part, ctx, rec) {
    super(part, ctx, rec); this.body.vel.set(0, 0, 0); this.mode = 'back'; this.t = 0; this.held = false; this.heldAt = 0; this.seeks = 1; this.hitAt = new Map(); this.squash = 0; this.humT = 0;
    this.spinNode = this.object3D.getObjectByName('discSpin'); this.tilt = this.object3D.getObjectByName('discTilt'); this.whirl = this.object3D.getObjectByName('discWhirl');
    this.trail = new DiscusTrail(this);
  }
  launch(p, hand, o) {
    this.owner = p; this.hand = hand; this.fromPlayerShot = true; this.mode = o.mode === 'aim' ? 'out' : o.mode; this.kind = o.mode; this.t = 0; this.big = o.big; this.ground = o.ground; this.held = o.held; this.heldAt = now(this.ctx); this.reach = o.mode === 'up' ? D.up : o.reach;
    this.dur = D.out * Math.max(0.35, Math.min(1.35, this.reach / D.reach)); this.climb = o.dir.y; this.a0 = o.yaw - 0.9; this.r0 = 0.6; this.way = o.yaw; this.travel = 0;
    const v = this.body.vel; if (this.mode === 'up') this.mode = 'out';
    if (this.mode === 'ring') { this.mode = 'down'; this.ring = true; }
    if (this.mode === 'down') v.set(0, -D.dropSpeed, 0); else if (this.mode === 'roll') v.set(o.dir.x, 0, o.dir.z).setLength(D.rollSpeed); else if (this.mode === 'out') v.copy(o.dir).setLength(1.5 * this.reach / this.dur);
    this.damageMul = o.big ? 2 : 1; this.rows = (this.ctx.entities || []).filter((e) => typeof e.gather === 'function' && e.alive !== false); // rows and rings of coins
  }
  get bouncy() { return this.mode === 'hover' && this.held; }
  // attack while it is out. False: nothing to do now, keep the press for the catch
  press() {
    if (this.mode === 'back' || this.mode === 'spin' || this.mode === 'sprung') return false;
    if (this.seeks > 0) this.asked = true;
    return this.seeks > 0;
  }
  // the second button came a moment after the throw: this very throw becomes the other one, from where it is
  turnInto(mode, yaw) {
    const c = this.center(_c), him = bodyPoint(this.ctx, this.owner, 0.85 * (this.owner.scale || 1), _a), x = c.x - him.x, z = c.z - him.z; this.kind = mode; this.big = false; this.damageMul = 1; this.asked = false; this.travel = 0; this.way = yaw;
    if (mode === 'spin') { this.r0 = Math.hypot(x, z); this.a0 = this.r0 > 0.1 ? Math.atan2(x, z) : yaw - 0.9; } else if (mode === 'roll') this.body.vel.set(Math.sin(yaw) * D.rollSpeed, -14, Math.cos(yaw) * D.rollSpeed);
    else if (mode === 'up') { this.over = true; this.reach = D.up; this.dur = D.out * D.up / D.reach; this.climb = 1; this.body.vel.set(0, 1, 0); this.go('out'); return; }
    else this.body.vel.set(0, -D.dropSpeed, 0);
    this.ring = mode === 'ring'; this.go(this.ring ? 'down' : mode);
  }
  bounceOff() { this.squash = 1; this.go('sprung'); }
  go(mode) { this.mode = mode; this.t = 0; }
  gone() { if (this._done) return; this._done = true; if (this.hand?.shot === this) this.hand.shot = null; this.destroy(); }

  update(dt, ctx = this.ctx) {
    if (!this.alive || this._done) return;
    const p = this.owner, v = this.body.vel; this.age += dt; this.t += dt; this.squash = Math.max(0, this.squash - dt * 5);
    if (!p?.pos || p.dead) { fx(ctx, 'poof', this.center(V()), { count: 4, size: 0.6 }); this.gone(); return; }
    if (now(ctx) - this.heldAt > 0.1) this.held = false; // he is riding, held or busy: nobody holds the button
    const kept = ctx.equipment?.active === 'discus', him = bodyPoint(ctx, p, 0.85 * (p.scale || 1), _a), c = this.center(_c), gap = him.distanceTo(c);
    if (!kept && !ctx.equipment?.has?.('discus')) { fx(ctx, 'poof', c.clone(), { count: 4, size: 0.6 }); this.gone(); return; } // he put the weapon down
    if (gap > D.far * 2) { this.catch(); return; } // he went through a door
    if ((!kept || gap > D.far) && this.mode !== 'back') this.go('back');
    if (this.asked && this.mode === 'hover') { this.asked = false; this.seek(c, ctx); } // asked on the way out, it goes when it gets there

    if (this.mode === 'out') this.flyOut(dt, ctx);
    else if (this.mode === 'down') this.fallOn(dt, ctx);
    else if (this.mode === 'ring') this.circle(dt, him, ctx);
    else if (this.mode === 'roll') this.rollOn(dt, ctx);
    else if (this.mode === 'hover') { v.set(0, 0, 0);
      if (this.held && gap < (p.state === 'dive' ? D.lean : this.kind === 'up' ? D.leanUp : D.lean / 2) && !p.grounded && (this.ground || !this.hand?.bounced) && p.state !== 'swim' && p.vel.y < 4) { const to = bodyPoint(ctx, p, 0.2, _b).sub(c), d = to.length(); if (d > 0.3) this.pos.addScaledVector(to, Math.min(1, D.leanSpeed * dt / d)); } if (this.held ? this.t > D.hold : this.idle || this.t > D.hover) this.go('back'); }
    else if (this.mode === 'seek') this.chase(dt, c);
    else if (this.mode === 'sprung') { // it goes under his feet as he pushes off, sinks, and comes home
      if (this.t < 0.06) { const to = bodyPoint(ctx, p, -0.05, _b).sub(c), d = to.length(); this.pos.addScaledVector(to, d > 0.01 ? Math.min(1, 18 * dt / d) : 0); v.set(0, -5, 0); }
      else { this.pos.addScaledVector(v, dt); v.multiplyScalar(Math.max(0, 1 - dt * 14)); }
      if (this.t > 0.14) this.go('back');
    }
    else if (this.mode === 'spin') { this.sweep(him, ctx); }
    if (this.mode === 'back') { // straight through walls, faster and faster, and he never outruns it
      const run = Math.min(D.homeMax, D.home + this.t * 60) * dt, to = _b.copy(him).sub(c), d = to.length();
      if (d < 0.55 + run) { this.catch(); return; }
      v.copy(to).multiplyScalar(run / dt / d); this.pos.addScaledVector(v, dt);
    }
    if (this.mode !== 'back' || this.t > 0.02) this.strike(ctx);
    if (this.mode === 'hover' && this.held && (this.humT -= dt) <= 0) { this.humT = 0.16; play(ctx, 'disc_hum', { pos: this.pos, pitch: 1 + 0.12 * Math.min(1, this.t / D.hold) }); }
    this.look(dt);
  }
  catch() { this.caught = true; this.hand?.caught(this); this.gone(); }

  // fast away, braking smoothly to a stop at the end of its reach
  flyOut(dt, ctx) {
    const v = this.body.vel, k = Math.min(1, this.t / this.dur), sp = 1.5 * this.reach / this.dur * (1 - k * k);
    if (k >= 1) { v.set(0, 0, 0); this.arrive(); return; }
    if (this.over) { const him = bodyPoint(ctx, this.owner, 0, _a), e = Math.min(1, 16 * dt); this.pos.x += (him.x - this.pos.x) * e; this.pos.z += (him.z - this.pos.z) * e; } // it had begun to fly ahead: it swings in over his head
    this.aimLevel(v); v.setLength(Math.max(0.01, sp)); this.move(dt, ctx, true);
  }
  // on a planet the ground bends away under it: it keeps the climb it was thrown with
  aimLevel(v) { const flat = Math.sqrt(Math.max(0, 1 - this.climb * this.climb)), h = Math.hypot(v.x, v.z); if (h > 1e-4 && flat > 1e-3) v.set(v.x / h * flat, this.climb, v.z / h * flat); else v.set(0, this.climb || 1, 0); }
  arrive() { this.go('hover'); this.squash = 0.35; this.humT = 0; }
  // one step through the level. Head-on into a wall it stops there; at a slant it slides along
  move(dt, ctx, slide) {
    const v = this.body.vel, sp = v.length(); if (sp < 1e-3) return;
    let left = sp * dt;
    for (let i = 0; i < 3 && left > 1e-4; i++) {
      const c = this.center(_c), d = _d.copy(v).normalize(), hit = this.wall(ctx, c, d, left + 0.32);
      if (!hit) { this.pos.addScaledVector(d, left); return; }
      const go = Math.max(0, Math.min(left, hit.dist - 0.3)); this.pos.addScaledVector(d, go); left -= go;
      const n = hit.normal, into = n ? -d.dot(n) : 1;
      if (!slide || !n || into > HEAD_ON && n.y < FLAT) { this.clink(hit, ctx); v.set(0, 0, 0); this.arrive(); return; }
      if (n.y < FLAT && !this.slid) { this.slid = true; this.clink(hit, ctx); }
      v.addScaledVector(n, into * sp + 0.02 * sp).setLength(sp); this.climb = v.y / sp;
    }
  }
  wall(ctx, c, d, len) {
    let hit = null; try { hit = ctx.world.raycast(c, d, len, MASK.SOLID); } catch (e) { return null; }
    if (!hit || hit.collider?.flags?.solid === false || hit.collider?.flags?.oneWay) return null;
    const ow = hit.collider.owner; if (ow?.isActor && !ow.isProp) return null; // he flies on through what lives; strike() has it
    return ow && this.hitThing(ow, ctx, hit) === 'pass' ? null : hit;
  }
  clink(hit, ctx) { const at = (hit.point || this.pos).clone(); play(ctx, 'disc_clink', { pos: at }); fx(ctx, 'sparkle', at, { count: 5, size: 0.5, speed: 3 }); }

  // straight down under him until it lands, and away along the ground. Over a drop with no floor in reach it stops and hovers there
  fallOn(dt, ctx) {
    const v = this.body.vel, step = D.dropSpeed * dt, c = this.center(_c), hit = this.wall(ctx, c, _d.set(0, -1, 0), step + 0.34); v.set(0, -D.dropSpeed, 0);
    if (!hit) { this.pos.y -= step; this.travel += step; if (this.travel >= D.drop) { v.set(0, 0, 0); this.arrive(); } return; }
    this.pos.y -= Math.max(0, hit.dist - 0.32); this.travel = 0; this.squash = 1; v.set(Math.sin(this.way), 0, Math.cos(this.way)).multiplyScalar(D.rollSpeed); this.kind = 'roll'; this.go(this.ring ? 'ring' : 'roll'); if (this.ring) { const him = bodyPoint(ctx, this.owner, 0, _a); this.r0 = Math.hypot(this.pos.x - him.x, this.pos.z - him.z); this.a0 = this.r0 > 0.1 ? Math.atan2(this.pos.x - him.x, this.pos.z - him.z) : this.way; }
    const at = (hit.point || this.pos).clone(); play(ctx, 'disc_clink', { pos: at, pitch: 0.8 }); fx(ctx, 'dust', at, { count: 6, speed: 3 });
  }
  rollOn(dt, ctx) {
    const v = this.body.vel, c = this.center(_c), floor = ctx.world.raycast(c, _d.set(0, -1, 0), 0.62, MASK.SOLID), h = Math.hypot(v.x, v.z), sp = Math.min(D.rollSpeed, h);
    if (floor && floor.normal?.y > FLAT) { this.pos.y += Math.max(-8 * dt, Math.min(8 * dt, 0.32 - floor.dist)); const n = floor.normal, u = h > 0.1 ? -(n.x * v.x + n.z * v.z) / n.y : 0; v.y = Math.max(u, 0) + Math.min(u, 0); this.wasDown = true; }
    else v.y = Math.max(-26, v.y - 60 * dt);
    this.travel += h * dt; const left = 1 - this.travel / D.roll;
    if (left <= 0 || this.t > 1.6 || sp < 0.5) { v.set(0, 0, 0); this.arrive(); return; }
    const want = D.rollSpeed * Math.min(1, 0.25 + left * 2.2); if (h > 0.01) { v.x *= want / h; v.z *= want / h; }
    if (floor) { const y = v.y; v.y = 0; if (this.wall(ctx, c, _d.set(v.x, 0, v.z).normalize(), 0.34 + want * dt)) { this.clink({ point: c }, ctx); v.set(0, 0, 0); this.arrive(); return; } v.y = y; this.pos.addScaledVector(v, dt); }
    else this.move(dt, ctx, true);
  }

  // on the ground, round and round him in a widening ring, carried along with him, held in by walls. Past an edge it keeps its height
  circle(dt, him, ctx) {
    const k = this.t / D.ringTime; if (k >= 1) { this.body.vel.set(0, 0, 0); this.ring = false; this.arrive(); return; }
    const c = this.center(_c), a = this.a0 + k * D.ringTurns * Math.PI * 2, R = this.r0 + (D.ring - this.r0) * Math.sin(Math.min(1, k * 2.2) * Math.PI / 2), dir = _d.set(Math.sin(a), 0, Math.cos(a)), from = _b.set(him.x, c.y, him.z);
    const hit = this.wall(ctx, from, dir, R + 0.3), r = hit ? Math.max(0.2, hit.dist - 0.3) : R; this.pos.x = him.x + dir.x * r; this.pos.z = him.z + dir.z * r; this.body.vel.set(Math.cos(a), 0, -Math.sin(a)).multiplyScalar(12);
    const floor = ctx.world.raycast(_b.set(this.pos.x, c.y + 0.6, this.pos.z), _d.set(0, -1, 0), 2.4, MASK.SOLID); if (floor?.normal?.y > FLAT) this.pos.y += Math.max(-14 * dt, Math.min(14 * dt, 0.92 - floor.dist));
    if ((this.dustT = (this.dustT || 0) - dt) <= 0) { this.dustT = 0.08; fx(ctx, 'dust', this.pos.clone(), { count: 1, speed: 1, size: 0.5 }); }
  }

  // once round him, carried along with him, held in by walls
  sweep(him, ctx) {
    const k = this.t / D.spinTime; if (k >= 1) { this.go('back'); return; }
    const open = Math.sin(Math.min(1, k * 1.9) * Math.PI / 2), a = this.a0 + k * D.spinTurns * Math.PI * 2, dir = fromBody(ctx, this.owner, _d.set(Math.sin(a), 0, Math.cos(a))), R = this.r0 + (D.spinReach - this.r0) * open;
    const hit = this.wall(ctx, him, dir, R + 0.3), to = _b.copy(him).addScaledVector(dir, hit ? Math.max(0.3, hit.dist - 0.3) : R); to.y -= this.rec.radius; this.body.vel.set(Math.cos(a), 0, -Math.sin(a)).multiplyScalar(8); this.pos.copy(to);
  }

  // the nearest foe, else the nearest thing to gather, that it can see from here
  seek(c, ctx) {
    this.seeks--; let best = null, bd = D.seek;
    for (const e of ctx.world.entitiesInRadius(c, D.seek + 1, (x) => x !== this && x.alive !== false && !x.inactive && (x.isEnemy && !x.dead && !x.dying && mine(x) && !x.isProjectile || this.takes(x))) || []) {
      const at = this.middle(e, _b), d = at.distanceTo(c) + (e.isEnemy ? 0 : 4); if (d >= bd) continue; // foes first
      const dir = _d.copy(at).sub(c), l = dir.length(); if (l > 0.6 && ctx.world.raycast(c, dir.divideScalar(l), l - 0.5, MASK.SOLID)) continue;
      bd = d; best = e;
    }
    if (!best) { if (this.hand) this.hand.want = 0.5; this.idle = true; return; } // nothing about: home, and the press counts for the next throw
    this.goal = best; this.hitAt.delete(best); this.go('seek'); play(ctx, 'disc_throw', { pos: this.pos, pitch: 1.35 }); this.squash = 0.5;
  }
  chase(dt, c) {
    const g = this.goal, v = this.body.vel; if (!g || g.alive === false || g.dead || g.dying || g.collected || this.t > 0.7) { this.goal = null; this.arrive(); return; }
    const to = this.middle(g, _b).sub(c), d = to.length(), step = D.seekSpeed * dt; v.copy(to).setLength(D.seekSpeed);
    this.pos.addScaledVector(to, d > step ? step / d : 1); if (d <= step + 0.2) { this.goal = null; this.arrive(); }
  }
  middle(e, out) { return bodyPoint(this.ctx, e, e.isCollectible ? (e.centerY ?? 0.5) * (e.scale?.y ?? 1) : (e.body?.height ?? 1) * 0.5, out); }
  // coins and other treasure lying about. Not what ends a level or goes into his hands
  takes(e) { return !!e.isCollectible && !e.collected && !(e.pop && e.pop.t < 0.3) && !e.rec && !e.isGoal && /^(coin|big_coin|heart|gem|key|mana_crystal|blue_coin|coin_trail|shard)$/.test(e.part?.type || '') && (e.canCollect ? e.canCollect(this.ctx) : true); }

  // everything inside the ball round it: foes and props, things that answer a blow, treasure
  strike(ctx) {
    const c = this.center(_c).clone(), r = this.rec.radius, t = now(ctx); if (hitview.on) seeHit(this, 'disc', { ball: r, x: c.x, y: c.y, z: c.z });
    for (const e of ctx.world.entitiesInRadius(c, r + 2, (x) => x !== this && x !== this.owner && x.alive !== false && !x.inactive) || []) {
      if (e.isActor) {
        if (e.dead || e.dying || e.isProjectile || e.carriedBy || !mine(e) || t - (this.hitAt.get(e) ?? -9) < D.rehit) continue;
        const R = e.body?.radius ?? 0.4, H = e.body?.height ?? 1, foot = bodyPoint(ctx, e, 0, _a), up = bodyPoint(ctx, e, 1, _b).sub(foot), y = Math.max(Math.min(R, H / 2), Math.min(Math.max(H - R, H / 2), _d.copy(c).sub(foot).dot(up)));
        if (foot.addScaledVector(up, y).distanceTo(c) > r + R) continue;
        this.hitAt.set(e, t); this.hitActor(e, c, ctx);
      } else if (this.takes(e)) { if (this.middle(e, _a).distanceTo(c) < (e.radius ?? 0.45) + D.grab) e.collect(ctx); }
    }
    for (const e of this.rows || []) if (!e.inactive) e.gather(c, 0.45 + D.grab, ctx);
    let near = null; try { near = ctx.world.overlapSphere(c, r); } catch (e) { near = null; }
    if (near) for (const col of near) { const ow = col.owner; if (ow && !ow.isActor && ow !== this && ow !== this.owner && !ow.isCollectible && !ow.mountable) this.hitThing(ow, ctx, null); }
  }
  hitActor(e, c, ctx) {
    const was = !!e.dead, v = this.body.vel, at = bodyPoint(ctx, e, (e.body?.height ?? 1) * 0.5, V()), dir = V().copy(at).sub(this.mode === 'hover' || this.mode === 'spin' ? bodyPoint(ctx, this.owner, 0.8, _e) : _e.copy(c).addScaledVector(v, -0.03)); dir.y = 0; if (dir.lengthSq() < 1e-4) dir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); dir.normalize();
    try { e.onHit?.({ ...this.makeHit(e), dir, pos: at.clone(), source: { type: 'weapon', id: 'discus' } }, ctx); } catch (err) { console.error(err); }
    if (e.isProp) { try { e.impulse?.(_e.copy(dir).multiplyScalar(5).setY(2.5), this.owner); } catch (err) { /* it stays put */ } }
    else if (!was && !e.dead && e.body?.vel && !e.heavy) { e.body.vel.x += dir.x * 5; e.body.vel.z += dir.z * 5; }
    this.thump(at, ctx);
  }
  // blocks, boxes, bells. A thing is asked once a throw, and again after a while of hovering in it
  hitThing(ow, ctx, hit) {
    if (ow.alive === false || ow.broken) return 'pass';
    if (typeof ow.onHit !== 'function' && typeof ow.onProjectileHit !== 'function') return false;
    const t = now(ctx); if (t - (this.hitAt.get(ow) ?? -9) < 0.6) return false; this.hitAt.set(ow, t);
    const h = { ...this.makeHit(ow), kind: ow.breakable ? 'shell' : 'blunt', source: { type: 'weapon', id: 'discus' } }; let res = false;
    try { if (typeof ow.onProjectileHit === 'function' && !ow.breakable) res = ow.onProjectileHit(this, { hit: h, point: hit?.point || this.center(V()), normal: hit?.normal || UP, collider: hit?.collider }, ctx); else ow.onHit(h, ctx); } catch (e) { console.error(e); }
    if (ow.broken || ow.alive === false) { this.thump(this.center(V()), ctx); return 'pass'; }
    return res === 'pass' ? 'pass' : false;
  }
  thump(at, ctx) { this.squash = 1; play(ctx, 'disc_hit', { pos: at, pitch: this.big ? 0.85 : 1 }); fx(ctx, 'star', at.clone(), { count: this.big ? 9 : 5, speed: 4 }); if (this.mode !== 'hover') { ctx.combat?.hitstop?.(this.big ? 0.05 : 0.03); try { ctx.camera?.shake?.(this.big ? 0.14 : 0.07, 90); } catch (e) { /* no camera */ } } }
  impact() { /* it never ends on something */ }

  look(dt) {
    const roll = this.mode === 'roll' || this.mode === 'down' || this.mode === 'ring' || this.kind === 'roll' && this.mode === 'hover', v = this.body.vel, S = this.spinNode; if (!S) return;
    if (roll) this.yaw = Math.hypot(v.x, v.z) > 0.5 ? Math.atan2(v.x, v.z) : this.mode === 'down' ? this.way : this.yaw;
    this.lie = (this.lie ?? (roll ? 1 : 0)) + ((roll ? 1 : 0) - (this.lie ?? 0)) * Math.min(1, dt * 14);
    const up = this.kind === 'up' && this.mode !== 'back' ? 1 : 0; this.edge = (this.edge ?? up) + (up - (this.edge ?? 0)) * Math.min(1, dt * 14); // overhead it stands on its edge, the lid towards whoever threw it
    this.tilt.rotation.set(-(0.26 + (Math.PI / 2 - 0.26) * this.edge) * (1 - this.lie), 0, -this.lie * Math.PI / 2); // else its lid leans back a little, the same way
    S.rotation.y = (S.rotation.y + (roll ? 24 : 32) * dt) % (Math.PI * 2);
    const q = Math.sin(this.squash * Math.PI) * this.squash, full = this.mode === 'hover' ? 1 : 0; this.grow = (this.grow ?? 0) + (full - (this.grow ?? 0)) * Math.min(1, dt * 22);
    const size = (this.big ? 1.3 : 1) * (0.92 + 0.22 * this.grow + 0.02 * Math.sin(this.age * 18) * this.grow); this.tilt.scale.set(size * (1 + 0.35 * q), size * (1 - 0.45 * q), size * (1 + 0.35 * q)); // it opens up a little when it is ready to be used
    this.whirl.visible = this.grow > 0.05; this.whirl.rotation.y = -this.age * 26; this.whirl.material.opacity = 0.75 * this.grow * (this.held ? 1 : 0.6);
  }
  dispose() { this.trail?.dispose(); this.trail = null; if (this.hand?.shot === this) this.hand.shot = null; super.dispose?.(); }
}
