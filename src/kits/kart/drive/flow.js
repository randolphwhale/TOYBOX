// What the new kart does off the road (w, 26 December 2026): it grinds along rails, runs along a wall for a moment and leaps off it,
// and flies on wings that only a glide panel opens. DriveBody (body.js) extends this and calls it from its step.
//   Rail:  driven onto at an end that meets the ground, or landed on anywhere. Sparks build while it grinds and pay when it leaves.
//          Shaking the mouse is a trick on the spot; the left button jumps off to the side the mouse leans to (w, 27 December 2026).
//   Wall:  only from the air and only at a slant: out of a jump, a trick or a charged jump. It drives on the wall for up to three seconds and
//          slowly sinks; steering into the wall climbs, away from it goes down. Sparks build fast. The drift key or a shake leaps away with
//          a trick, onto the next wall or back to the road, and pays them; without that it drops off.
//          The same wall does not take it again before it has touched ground, a rail or another wall.
//   Charged jump: drift held while driving straight on; let go, it leaps the way he steers, higher for longer, and landing pays a little. Charging slows him.
//   Wings: a guided jump off a glide panel. It leans to the sides, floats or dives (ctl.tilt), S folds the wings (ctl.drop), and the road draws it in a little.
// All three keep the kart "airborne" for the rest of the driving, so none of the road's rules run meanwhile.
import * as THREE from 'three';
import { clamp, approach } from '../../../core/math.js';
import { MASK } from '../../../core/constants.js';
import { FEEL } from '../../../play/kartFeel.js';

const Y = new THREE.Vector3(0, 1, 0), G = 34, HANG = 0.16; // how far the kart sits down over a rail
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _o = new THREE.Vector3(), _x = new THREE.Vector3();
const play = (k, name, o) => { try { k.ctx?.audio?.play?.(name, { pos: k.pos, ...o }); } catch (e) { /* */ } };

// ---- rails, as lines in the world. A rail that moves is measured again.
function railLine(e) {
  const s = e.scale || { x: 1, y: 1, z: 1 }, key = [e.pos.x, e.pos.y, e.pos.z, e.yaw, s.x, s.z].join();
  if (e._railKey === key) return e._rail;
  const c = Math.cos(e.yaw || 0), n = Math.sin(e.yaw || 0), at = e.def.kartRail(e.part).map(([x, y, z]) => new THREE.Vector3(e.pos.x + x * s.x * c + z * s.z * n, e.pos.y + y * s.y, e.pos.z - x * s.x * n + z * s.z * c)), S = [0];
  for (let i = 1; i < at.length; i++) S.push(S[i - 1] + at[i].distanceTo(at[i - 1]));
  const box = new THREE.Box3().setFromPoints(at).expandByScalar(4); e._railKey = key; return (e._rail = { e, at, S, len: S[S.length - 1], box });
}
function onRail(R, s, p, t) { // the point and the way ahead at s metres, the bends rounded off
  const { at, S } = R; s = clamp(s, 0, R.len); let i = 0; while (i < S.length - 2 && S[i + 1] < s) i++;
  const q = (s - S[i]) / Math.max(1e-6, S[i + 1] - S[i]); p.copy(at[i]).lerp(at[i + 1], q);
  const way = (j, out) => out.copy(at[Math.min(at.length - 1, j + 1)]).sub(at[Math.max(0, j - 1)]).normalize(); way(i, t).lerp(way(i + 1, _x), q).normalize();
}

export const flow = (Base) => class Flow extends Base {
  constructor(owner, ctx, o) {
    super(owner, ctx, o);
    this.railId = null; this.railS = 0; this.railDir = 1; this.railHop = 0; this.grindT = 0; this.gapT = 0; this.gapV = new THREE.Vector3(); this.railOffT = 0; this.railOff = null;
    this.wallN = new THREE.Vector3(1, 0, 0); this.wallAt = new THREE.Vector3(); this.wallUsed = false; this.wallRunT = 0; this.wallHops = 0;
    this.glideT = 0; this.nose = 0; this.bank = 0; this.flown = 0; this.glideAlong = 0; this.glidePull = 0; this.aimX = 0; this.aimZ = 0; this.aimOn = 0; this.aimT = 0; this.board = 0; this.boardTilt = 0; this.clearT = 0; this.drawn = 0; this.leapSide = 0; this.glideUp = 0; this.jumpT = 0; this.jumpTier = 0;
  }
  get grinding() { return this.mode === 'rail'; } get onWallRun() { return this.mode === 'wall'; }
  respawnAt(pos, yaw) { this._flowOff(); super.respawnAt(pos, yaw); }
  craneLift(why) { this._flowOff(); return super.craneLift(why); }
  turnFrame(by) { this.wallN.applyAxisAngle(Y, by); this.gapV.applyAxisAngle(Y, by); super.turnFrame(by); }
  _flowOff() { if (this.mode === 'rail' || this.mode === 'wall') this.mode = 'free'; this.railId = null; this.railHop = this.grindT = this.gapT = this.nose = this.bank = this.flown = this.board = 0; this.wallUsed = false; this.wallHops = 0; this.gliding = false; this.clearT = this.drawn = this.glideUp = this.jumpT = this.jumpTier = 0; }
  _land(n) { super._land(n); this._payJump(); this.wallUsed = false; this.wallHops = 0; this.nose = this.flown = 0; }
  _recoverStep(dt, ctl, thr) { // a long flight is no fall
    if (this.mode === 'rail' || this.mode === 'wall') return; const t = this.airT; if (this.gliding) this.airT = Math.min(t, 0.5); super._recoverStep(dt, ctl, thr); if (this.gliding) this.airT = t;
  }
  // it runs its own step while one of the three has it: true when it did
  _flow(dt, ctl, steer, out) {
    if (this.railOffT > 0) this.railOffT -= dt;
    if (this.mode === 'rail') { this._grind(dt, ctl, steer, out); return true; }
    if (this.mode === 'wall') { this._wallRun(dt, ctl, steer, out); return true; }
    if (this.frozen || out || this.speed < 0) return false;
    if (this._catchRail(dt)) { this._grind(dt, ctl, steer, out); return true; }
    if (this.airborne && !this.gliding && (this._drawIn(dt, steer), this._catchWall(dt))) { this._wallRun(dt, ctl, steer, out); return true; }
    return false;
  }
  _pressed(ctl) { const now = !!ctl.drift, p = now && !this.wasDrift; this.wasDrift = now; return p; }
  // sparks as in a drift, only quicker; leaving pays them
  _build(dt, times) { this.grindT += dt; const n = this.grindT >= times[2] ? 3 : this.grindT >= times[1] ? 2 : this.grindT >= times[0] ? 1 : 0; if (n > this.tier) { this.tier = n; this.onTier?.(n); } }
  _pay() { const n = this.tier; this.tier = 0; this.grindT = 0; if (n) { this.boost(FEEL['boost' + n] * this.n.kick, FEEL['time' + n] * this.n.turbo, 'mt'); this.onMiniTurbo?.(n); } }
  // the charged jump: held = the drift key, straight = it is not a drift. Called every step on the road
  _chargeUp(dt, steer, held, ok) {
    if (held && ok && !(this.jumpT > 0)) this.jumpT = 1e-4; // also when he lands with it held
    if (!(this.jumpT > 0)) return; const stop = !ok || this.driftDir || this.up.y < 0.6;
    if (stop || !held) { const n = this.tier, go = !stop && n > 0; this.jumpT = 0; if (!this.driftDir) this.tier = 0; if (go) this._chargeJump(n, steer); return; }
    if (this.pend > 0) return; this.jumpT += dt; const n = this.jumpT >= FEEL.jump3 ? 3 : this.jumpT >= FEEL.jump2 ? 2 : this.jumpT >= FEEL.jump1 ? 1 : 0; if (n > this.tier) { this.tier = n; this.onTier?.(n); }
  }
  _chargeJump(n, steer) {
    const v = _c.copy(this._velocity(_c)).addScaledVector(this._right(_a), clamp(steer, -1, 1) * FEEL.jumpSide); v.y = Math.max(0, v.y) + FEEL.jumpUp + 2.4 * (n - 1);
    this.pos.y += 0.15; this._letGo(v); this.trickArm = 0.3; this.jumpTier = n; this.squash = 0.18; play(this, 'jump2', { pitch: 1 + n * 0.1, volume: 0.6 });
  }
  _payJump() { const n = this.jumpTier; this.jumpTier = 0; if (n > 1) this.boost(FEEL.jumpBoost, FEEL.jumpTime * (n - 1), 'jump'); }
  // back into plain flight, moving as given
  _letGo(v) {
    this.mode = 'free'; this.airborne = true; this.airT = 0; this.body.grounded = false; this.v3.copy(v); this.body.vel.copy(v); this.vy = v.y; this._lastSegs = null; this.railHop = 0;
    this.up.copy(Y); this._projFwd(this.up); this._take(v); this.speed = Math.hypot(v.x, v.z); this.lat = 0; this.fwd.set(v.x, 0, v.z).normalize(); this.fly = this.speed; this.flyH = this.speed; this.launchSpeed = this.speed;
  }
  // ================================================================ rails
  _rails() {
    const now = this.t; if (!this._railList || now - this._railAt > 1 || now < this._railAt) { this._railAt = now; this._railList = (this.ctx.worldRef?.entities || this.ctx.entities || []).filter((e) => e?.def?.kartRail && e.alive !== false); }
    return this._railList;
  }
  _railOf(id) { const e = this._rails().find((r) => r.part?.id === id); return e && e.alive !== false && !e.inactive ? railLine(e) : null; }
  _catchRail(dt) {
    const rails = this._rails(); if (!rails.length || this.speed < 6 || (this.airborne && this.airT < 0.05)) return false;
    const air = this.airborne, here = this.safe.toWorld(this.pos, _o), v = air ? _d.copy(this.v3) : this._velocity(_d), h = Math.hypot(v.x, v.z); if (h < 5) return false;
    let best = null, near = 9;
    for (const e of rails) {
      if (e.inactive || e.alive === false || (this.railOffT > 0 && this.railOff === e.part.id)) continue; const R = railLine(e); if (!R.box.containsPoint(here)) continue;
      for (let i = 0; i + 1 < R.at.length; i++) { // nearest on the flat, then how high above
        const a = R.at[i], b = R.at[i + 1], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz; if (l2 < 1e-6) continue;
        const raw = ((here.x - a.x) * dx + (here.z - a.z) * dz) / l2, q = clamp(raw, 0, 1), px = a.x + dx * q, pz = a.z + dz * q, off = Math.hypot(here.x - px, here.z - pz); if (off > FEEL.railReach || off > near) continue;
        const y = a.y + (b.y - a.y) * q, over = here.y - y, s = R.S[i] + (R.S[i + 1] - R.S[i]) * q, along = (v.x * dx + v.z * dz) / (h * Math.sqrt(l2)); if (Math.abs(along) < 0.6) continue;
        const end = along > 0 ? s : R.len - s, out = (i === 0 && raw < 0) || (i === R.at.length - 2 && raw > 1);
        // from the ground only at an end that comes down to it; from the air anywhere, on the way down or level
        if (air ? out && end > 0.5 || over > 1.1 || over < -0.5 + Math.min(0, v.y * dt) || v.y > 3 : end > 2.5 || off > 1.15 || over < -0.75 || R.len - end < 2) continue;
        near = off; best = { R, s, dir: Math.sign(along) };
      }
    }
    if (!best) return false;
    const was = this.tricked; this._dropDrift(); this.mode = 'rail'; this.railId = best.R.e.part.id; this.railS = best.s; this.railDir = best.dir; this.grindT = 0; this.railHop = 0; this.airborne = true; this.gliding = false; this.flown = 0; this.wallUsed = false; this.wallHops = 0;
    this.speed = Math.max(12, Math.max(h, air ? this.fly : 0)); this.lat = 0; onRail(best.R, best.s, _a, _b); this.safe.toHere(_a, _a); this.gapV.copy(this.pos).sub(_a); this.gapV.y += HANG; this.gapT = 1;
    if (was) { this.boost(0.2, 0.5, 'trick'); this.tricked = false; this.trickT = this.flipVis = 0; }
    this._payJump(); play(this, 'land', { pitch: 1.6, volume: 0.6 }); this.squash = 0.16; this.onRail?.(true); return true;
  }
  _grind(dt, ctl, steer, out) {
    const R = this._railOf(this.railId), press = this._pressed(ctl); if (!R || out) { this.tier = 0; return this._offRail(_c.copy(this.v3).setY(4), 0); }
    this.airT = 0; const top = this.topBase() * (1 + (this.boostT > 0 ? this.boostK : 0)) * FEEL.railSpeed;
    onRail(R, this.railS, _a, _b); this.speed = clamp(this.speed - G * 0.3 * _b.y * this.railDir * dt, 9, this.topBase() * 1.7);
    this.speed = this.speed < top ? Math.min(top, this.speed + (this.boostT > 0 ? FEEL.boostPush : 9) * dt) : Math.max(top, this.speed - 5 * dt);
    this.railS += this.speed * this.railDir * dt; const over = this.railS >= R.len || this.railS <= 0; onRail(R, this.railS, _a, _b); _b.multiplyScalar(this.railDir);
    if (this.safe.frame) { const w = _c.copy(_a).add(_b); this.safe.toHere(_a, _a); this.safe.toHere(w, w); _b.copy(w).sub(_a).normalize(); }
    this.up.copy(Y).addScaledVector(_b, -_b.y).normalize(); this.fwd.copy(_b); this.lat = 0;
    this.gapT = Math.max(0, this.gapT - dt / 0.14); const g = this.gapT * this.gapT * (3 - 2 * this.gapT);
    if (this.railHop > 0) { this.railHop -= dt; if (this.railHop <= 0) { this.boost(0.2, 0.55, 'trick'); this.trickT = this.flipVis = 0; this.grindT += 0.35; this.squash = 0.16; play(this, 'land', { pitch: 1.6, volume: 0.5 }); } }
    else this._build(dt, [FEEL.grind1, FEEL.grind2, FEEL.grind3]);
    this.pos.copy(_a).addScaledVector(this.up, -HANG).addScaledVector(this.gapV, g); this.v3.copy(_b).multiplyScalar(this.speed); this.body.vel.copy(this.v3); this.body.grounded = false; this.vy = this.v3.y;
    if (over) return this._offRail(_c.copy(this.v3).setY(Math.max(this.v3.y, 0.5)), 0);
    if (!press && !this.trickNow) return;
    const side = !press ? 0 : ctl.side || (Math.abs(steer) > 0.35 ? Math.sign(steer) : 0);
    if (side) { this._right(_a); const v = _c.copy(this.v3).addScaledVector(_a, side * FEEL.railLeap).setY(Math.max(0, this.v3.y * 0.4) + FEEL.railJump); this._offRail(v, side); }
    else if (this.railHop <= 0) { this.railHop = 0.5; this.trickAir = 0.5; this.trickKind = 'flip'; this.trickDur = this.trickT = 0.46; this.flipVis = 0; this.onTrick?.('flip'); play(this, 'whoosh', { pitch: 1.4, volume: 0.4 }); }
  }
  _offRail(v, side) {
    this.railOff = this.railId; this.railOffT = 0.6; this.railId = null; this.pos.y += 0.4; this.trickT = this.flipVis = 0; this.tricked = false; this._letGo(v); this._pay(); this.trickArm = 0.3; this.onRail?.(false);
    if (side) { this._startTrick(side); play(this, 'jump2', { pitch: 1.1, volume: 0.5 }); }
  }
  // ================================================================ walls
  _ray(from, way, far) { try { return this.ctx.world?.raycast?.(from, way, far, MASK.SOLID, { ignore: this.owner, skipOneWay: true, filter: (c) => !c.owner?.isKart && !c.owner?.isRival && !c.owner?.def?.kartRail && !c.flags?.hazard }) || null; } catch (e) { return null; } }
  // steering towards a wall a few metres off carries him over to it, so a jump need not be lined up to the metre
  // (having leapt off one wall he is on his way to the other, steering or not)
  _drawIn(dt, steer) {
    const v = this.v3, h = Math.hypot(v.x, v.z); let want = 0; if (this.wallHops > 0 && Math.abs(steer) < 0.25) steer = this.leapSide;
    if (Math.abs(steer) > 0.25 && this.airT > 0.05 && h > 9 && v.y > -16) {
      const side = Math.sign(steer); _a.set(v.x / h, 0, v.z / h); _b.set(-_a.z * side, 0, _a.x * side).addScaledVector(_a, 0.5).normalize(); const from = _o.copy(this.pos); from.y += 0.7;
      const r = this._ray(from, _b, FEEL.wallDraw * 1.12), n = r?.normal, l = n ? Math.hypot(n.x, n.z) : 0;
      if (r && Math.abs(n.y) < 0.25 && -(v.x * n.x + v.z * n.z) / (h * l) < 0.7 && !(this.wallUsed && (n.x * this.wallN.x + n.z * this.wallN.z) / l > 0.8)) { from.y += 1.2; if (this._ray(from, _b, FEEL.wallDraw * 1.3)) want = side * Math.min(1, Math.abs(steer) * 1.4) * FEEL.wallPull; }
    }
    this.drawn += (want - this.drawn) * (1 - Math.exp(-dt * 9)); if (Math.abs(this.drawn) < 0.05 || h < 1) { this.drawn = want ? this.drawn : 0; return; }
    if (want) this.pos.addScaledVector(_a.set(-v.z / h, 0, v.x / h), this.drawn * dt);
  }
  _catchWall(dt) {
    const v = this.v3, h = Math.hypot(v.x, v.z); if (this.airT < 0.08 || h < 9 || v.y < -16) return false;
    _a.set(v.x / h, 0, v.z / h); const from = _o.copy(this.pos); from.y += 0.7; let hit = null;
    for (const side of [1, -1]) for (const lean of [0, 0.75]) { // straight to the side, and half ahead
      _b.set(-_a.z * side, 0, _a.x * side); if (lean) _b.multiplyScalar(0.66).addScaledVector(_a, lean).normalize();
      const r = this._ray(from, _b, lean ? 1.5 + h * dt : FEEL.wallReach); if (r && r.dist > 0.01 && Math.abs(r.normal.y) < 0.25 && (!hit || r.dist < hit.dist)) hit = r;
    }
    if (!hit) return false; const n = _c.set(hit.normal.x, 0, hit.normal.z).normalize(), into = -(v.x * n.x + v.z * n.z) / h;
    if (into > 0.8 || into < 0.03 && !this.drawn) return false; // head on it is only a wall; and he must be on his way to it
    if (this.wallUsed && n.dot(this.wallN) > 0.8 && Math.abs(_d.copy(hit.point).sub(this.wallAt).dot(n)) < 1.5) return false;
    // tall enough and long enough to run on
    _d.copy(n).negate(); from.copy(this.pos); from.y += 1.9; if (!this._ray(from, _d, 3)) return false; from.copy(this.pos).addScaledVector(_a, 2.2 - into * 1.5); from.y += 0.7; if (!this._ray(from, _d, 3.5)) return false;
    const paid = this.tricked; this.wallN.copy(n); this.wallAt.copy(hit.point); this.wallUsed = true; this.mode = 'wall'; this.flown = 0; this.drawn = 0; this.wallRunT = 0; this.grindT = 0; this.tier = 0; this.trickT = this.flipVis = 0; this.tricked = false;
    if (paid) this.boost(0.2, 0.5, 'trick'); this._payJump();
    // on its side the kart's middle stays where it was, and it is drawn in to the wall over a moment
    const keep = Math.max(h, this.fly * 0.98), t = _a.addScaledVector(n, -_a.dot(n)).normalize(); this.speed = keep; this.v3.copy(t).multiplyScalar(keep).setY(clamp(v.y * 0.35 + 2.6, 1.5, 5));
    _b.copy(hit.point).addScaledVector(n, 0.03).setY(this.pos.y + 0.7); this.gapV.copy(this.pos).sub(_b); this.gapT = 1; this.squash = 0.16; play(this, 'land', { pitch: 1.3, volume: 0.6 }); return true;
  }
  _wallRun(dt, ctl, steer, out) {
    // (a shake that made the trick on the way here does not throw him off again)
    const press = this._pressed(ctl) || (this.trickNow && this.wallRunT > 0.45), n = this.wallN, v = this.v3; this.airT = 0; this.wallRunT += dt;
    if (out) return this._offWall(1, 0, false);
    if (press) return this._offWall(FEEL.wallLeap, Math.max(5, FEEL.wallJump - 1.3 * this.wallHops++), true);
    const into = -steer * Math.sign(n.z * v.x - n.x * v.z || 1); v.y += (into * FEEL.wallClimb - FEEL.wallFall * (0.6 + 0.6 * this.wallRunT) - v.y) * (1 - Math.exp(-dt * 2.6)); const vy = v.y; _a.set(v.x, 0, v.z).normalize();
    const top = this.topBase() * 1.05 * (1 + (this.boostT > 0 ? this.boostK : 0)); this.speed = approach(this.speed, top, (this.speed < top ? 6 : 3) * dt);
    // the wall under its wheels: it may bend, and it may end
    const gone = this.gapT * this.gapT * (3 - 2 * this.gapT), from = _o.copy(this.pos).addScaledVector(this.gapV, -gone).addScaledVector(n, 1).addScaledVector(_a, this.speed * dt); from.y += vy * dt; const r = this._ray(from, _b.copy(n).negate(), 2.6);
    const under = this.ctx.world?.groundAt?.(this.pos.x + n.x * 0.8, this.pos.z + n.z * 0.8, this.pos.y + 0.3, 1.1);
    if (!r || Math.abs(r.normal.y) > 0.3 || n.dot(r.normal) < 0.5) return this._offWall(2.5, Math.max(v.y, 2), false);
    if (this.wallRunT > FEEL.wallTime || (under && vy < 0)) return this._offWall(3.5, Math.max(v.y, -3), false);
    n.lerp(_c.set(r.normal.x, 0, r.normal.z).normalize(), 1 - Math.exp(-dt * 20)).normalize(); this.wallAt.copy(r.point);
    _a.addScaledVector(n, -_a.dot(n)).normalize(); v.copy(_a).multiplyScalar(this.speed).setY(vy); this.lat = 0;
    this.up.copy(n); this.fwd.copy(v).normalize(); this._projFwd(n); this._build(dt, [FEEL.wall1, FEEL.wall2, FEEL.wall3]);
    this.gapT = Math.max(0, this.gapT - dt / 0.12); const g = this.gapT * this.gapT * (3 - 2 * this.gapT); this.pos.copy(r.point).addScaledVector(n, 0.03).addScaledVector(this.gapV, g); this.body.vel.copy(v); this.body.grounded = false; this.vy = v.y;
  }
  _offWall(away, up, leap) {
    const n = this.wallN, v = _c.copy(this.v3).setY(0).setLength(Math.max(10, this.speed)).addScaledVector(n, away).setY(up); this.clearT = Math.min(0.18, 0.85 / away); // its own wall can't hold it back while it turns upright
    const fly = this.speed; this._letGo(v); this.fly = Math.max(fly, this.fly);
    if (!leap) { this.tier = 0; this.grindT = 0; return; }
    this.leapSide = Math.sign(n.z * v.x - n.x * v.z) || 1; this._pay(); this._startTrick(0); play(this, 'jump2', { pitch: 1.2, volume: 0.6 });
  }
  // ================================================================ wings: a guided jump (w, 28 December 2026), not free flight
  // The panel carries the kart up its board and always throws it the same way: where the panel points, at one speed, on one arc. From there he
  // leans it a little to the sides, floats or dives, and it flies straight and level again by itself. Left alone it comes down on the road.
  _panels(dt) {
    this.board = this.boardTilt = 0; const T = this.track; if (!T?.zones?.length || this.mode === 'rail' || this.mode === 'wall' || this.gliding || this.speed < 3) return false;
    for (const z of this._zones) {
      if (z.kind !== 'glide') continue; const l = T.inZone(z, [this.pos.x, this.pos.y, this.pos.z], 0.1); if (!l || this.airborne && l.y > z.rise + 0.4) continue;
      const w = T.zoneWorld(z), ahead = this.fwd.x * w.s + this.fwd.z * w.c; if (ahead < 0.45) continue;
      const D = z.size[2], q = clamp((l.z + D / 2) / D, 0, 1), y = z.rise * q ** 1.8, slope = (z.rise * 1.8 * q ** 0.8) / D;
      if (l.z + this.speed * ahead * dt < D / 2) { this.board = Math.max(0, y - Math.max(0, l.y)); this.boardTilt = this.board > 0.02 ? slope : 0; continue; }
      this._dropDrift(); this.pos.y += Math.max(0, z.rise - Math.max(0, l.y)) + 0.1; this.board = 0; this.st = 0;
      // off the way he came, and round to the panel's own way over the first moment, so that nothing jerks
      this._velocity(_a).setY(0).normalize(); const along = Math.atan2(_a.x * w.c - _a.z * w.s, _a.x * w.s + _a.z * w.c);
      this._letGo(_c.copy(_a).multiplyScalar(this.topBase() * FEEL.glideStart).setY(z.lift)); this.boost(0.25, 0.9, 'glide'); this._openKite(along, z.pull ?? 1);
      if (this.trickNow || (this.trickPress > 0 && this.t - this.trickPress < 0.3)) this._glideTrick(); return true;
    }
    return false;
  }
  // along: how far off the panel's way he left it (radians, + to the left); pull: how strongly the road draws him, 0 to 1
  _openKite(along = 0, pull = 0) {
    if (this.gliding) return; this.gliding = true; this.flown = 1; this.glideT = 0; this.nose = 0; this.bank = 0; this.glideAlong = along; this.glidePull = pull; this.aimOn = this.aimT = 0; this.tricked = false;
    this.glideUp = Math.max(0, this.v3.y + FEEL.glideSink); this.fly = this.speed; play(this, 'whoosh', { pitch: 0.7, volume: 0.8 }); play(this, 'glide', { volume: 0.7 }); this.onWings?.(true);
  }
  // the one trick of a flight, as it leaves the panel: it pays at once
  _glideTrick() { this.flown = 2; this._startTrick(0); this._trickFits(1); this.tricked = false; this.boost(FEEL.glideTrick, 1.2, 'trick'); }
  // S: the wings fold and he drops
  _foldWings() { const v = _c.copy(this.v3); this.gliding = false; this._letGo(v); this.nose = this.bank = 0; this.onWings?.(false); play(this, 'whoosh', { pitch: 1.2, volume: 0.4 }); }
  // the road he would come down on, looked for along his way ten times a second. None within reach, or only one that crosses his way: none
  _landing(h, sink) {
    this.aimOn = 0; const T = this.track; if (!T?.segs?.length) return; const f = _a.set(this.fwd.x, 0, this.fwd.z).normalize();
    for (const t of [0.4, 0.8, 1.2, 1.7, 2.3, 3, 3.8, 4.8, 6]) {
      const y = this.pos.y + (this.glideUp / 2.5) * (1 - Math.exp(-2.5 * t)) - sink * t, l = T.locate([this.pos.x + f.x * h * t, y, this.pos.z + f.z * h * t], { maxH: 0.6, minH: -sink * 1.1 - 0.6, slack: FEEL.glideReach, r: FEEL.glideReach + 10 }); if (!l) continue;
      const q = T.frame(T.segs[l.seg], l.s, {}), dir = q.T[0] * f.x + q.T[2] * f.z; if (Math.abs(dir) < 0.5) continue;
      const e = T.edgeRange(T.segs[l.seg], l.i), P = T.surfacePoint(l.seg, l.s, clamp(l.u, -e.right * 0.45, e.left * 0.45), 0, {}).pos, on = 9 * Math.sign(dir); // a little further on, so that he arrives facing along it
      this.aimX = P[0] + q.T[0] * on; this.aimZ = P[2] + q.T[2] * on; this.aimOn = 1; return;
    }
  }
  _glide(dt, ctl) {
    if (ctl.drop && this.glideT > 0.2) { this._foldWings(); this._ground(dt, 0); return; }
    const b = this.body, w = this.ctx.world, K = this.kite || {}, tr = this.traits, v = this.v3, top = this.topBase() * (K.speed || 1), sink0 = FEEL.glideSink * (K.sink || 1) * (tr.kiteSink || 1); this.glideT += dt;
    if (this.trickNow && this.flown === 1 && this.glideT < 0.35) this._glideTrick();
    let h = Math.hypot(v.x, v.z); const cruise = top * (1 + (this.boostT > 0 ? this.boostK : 0));
    this.nose += (clamp(ctl.tilt || 0, -1, 1) - this.nose) * (1 - Math.exp(-dt * 6));
    const up = Math.max(0, this.nose), down = Math.max(0, -this.nose), slow = clamp((h - top * 0.78) / (top * 0.12), 0, 1); // floating costs a little speed, and too slow it no longer holds him up
    h += (this.boostT > 0 && h < cruise ? FEEL.boostPush * 0.5 : clamp(cruise - h, -3, 4) * (1 - up)) * dt - up * FEEL.glideDrag * dt + down * 4 * dt; h = clamp(h, top * 0.76, top * 1.35);
    const sink = -sink0 + up * FEEL.glideLift * slow - down * FEEL.glideDive * (K.dive || 1);
    // the throw of the panel dies away by itself; what the nose asks for comes on top of it
    const thrown = this.glideUp; this.glideUp *= Math.exp(-dt * 2.5); const own = v.y - thrown; v.y = own + (sink - own) * (1 - Math.exp(-dt * 6)) + this.glideUp;
    { const by = this.glideAlong * (1 - Math.exp(-dt * 7)); this.glideAlong -= by; this.fwd.applyAxisAngle(Y, -by); } // round to the panel's way
    if (this.glidePull > 0 && this.glideT > 0.3) { // and gently towards the road, for as long as he does not steer
      if ((this.aimT -= dt) <= 0) { this.aimT = 0.1; this._landing(h, sink0 + down * FEEL.glideDive); }
      if (this.aimOn) { _a.set(this.fwd.x, 0, this.fwd.z).normalize(); const x = this.aimX - this.pos.x, z = this.aimZ - this.pos.z, off = Math.atan2(x * _a.z - z * _a.x, x * _a.x + z * _a.z), free = Math.max(0, 1 - Math.abs(this.st) * 3); this.fwd.applyAxisAngle(Y, clamp(off * 1.6, -1, 1) * FEEL.glideGuide * this.glidePull * free * dt); }
    }
    _a.set(this.fwd.x, 0, this.fwd.z).normalize(); v.set(_a.x * h, v.y, _a.z * h); b.vel.copy(v); this.speed = h; this.lat = 0; this.bank += (this.st - this.bank) * (1 - Math.exp(-dt * 7));
    const vel = _b.copy(v).clone(); if (w?.moveBody) w.moveBody(b, dt); else this.pos.addScaledVector(v, dt);
    if (!Number.isFinite(this.pos.x + this.pos.y + this.pos.z)) { this.safe.toHere(this.home, this.pos); v.set(0, 0, 0); b.vel.set(0, 0, 0); }
    const pitch = clamp(Math.atan2(v.y, h) * 0.55 + this.nose * 0.22, -0.7, 0.6); this.fwd.copy(_a).multiplyScalar(Math.cos(pitch)).setY(Math.sin(pitch)); this.up.copy(Y).addScaledVector(this.fwd, -this.fwd.y).normalize();
    this.fly = h; this.flyH = h;
    if (this._join(vel, true)) return;
    if (b.grounded) { const n = _c.copy(b.groundNormal?.y > 0.1 ? b.groundNormal : Y).normalize().clone(); this.v3.copy(vel); this._touch(n); this.airborne = false; this.vy = 0; this.surface = this._groundKind(b.groundCollider); return; }
    if (b.wallNormal && !b.wallCollider?.owner?.isKart) { // it glances off a wall and flies on along it
      const n = _c.set(b.wallNormal.x, 0, b.wallNormal.z); if (n.lengthSq() > 0.01) { n.normalize(); const into = vel.dot(n); if (into < 0) { vel.addScaledVector(n, -into * 1.25); const k = Math.max(Math.hypot(vel.x, vel.z), top * 0.66); this.fwd.set(vel.x, 0, vel.z).normalize(); v.set(this.fwd.x * k, vel.y, this.fwd.z * k); if (this.wallT <= 0) this.onWall?.(false); this.wallT = 0.2; } }
    }
    this._water(dt); if (this.afloat) this.gliding = false; this.onMag = false;
  }
};
