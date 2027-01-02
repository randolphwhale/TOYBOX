// Wave 1 Camera stream. The focus point (camera.md section 5): horizontal spring + projected look-ahead, and the vertical
// "ground line" with a screen-space safe band, fall lead and landing preview.
//
// classify(p) -> 'dead'|'vehicle'|'swim'|'ledge'|'climb'|'wall'|'ground'|'air'   (new moves need no camera edits: unknown
//   states fall into ground/air by p.grounded)
// new Follow(); follow.reset(p, M); follow.update(dt, p, rig, M) -> 'snap' when the hero teleported (> 12 m in one frame)
//   follow.focus (Vector3, final pivot before mode offsets), follow.lineY (feet height the camera rests on),
//   follow.ahead {x, z}, follow.fallPitch (rad, pitch assist), follow.cls, follow.wallChain (bool), follow.sinceWall (s)
import * as THREE from 'three';
import { MASK, CLIMB_KINDS } from '../../core/constants.js';
import { clamp, smoothDamp, settle, DEG } from './springs.js';

const TARGET_H = 1.2;
// height lock (fx_camstep): a new ground height differs by > STEP_EPS; steps under BUMP re-baseline after BUMP_T of level
// ground, others after STABLE_T; feet outside +-WIN of the line chase at once; LINE_ST = second-stage smooth time
const STEP_EPS = 0.08, BUMP = 0.3, BUMP_T = 0.9, STABLE_T = 0.45, WIN = 1.7, LINE_ST = 0.07;
const STEEP_NY = 0.64; // steeper than about 50 degrees is a wall, not a floor
const FALL_VY = -6;
const _o = new THREE.Vector3(), _r = new THREE.Vector3(), _dn = new THREE.Vector3(0, -1, 0);

export function climbKindOf(p) {
  const c = p?.climb;
  if (typeof p?.climbKind === 'string' && p.climbKind) return p.climbKind;
  if (c && typeof c === 'object' && (c.active || c.on || p.isClimbing === true) && typeof c.kind === 'string') return c.kind;
  if (CLIMB_KINDS.includes(p?.state)) return p.state;
  return null;
}
const SMALL_WATER = 3.6; // m, half its longest side
export function swimKindOf(p) {
  const wm = p?.water?.mode || p?.swimMode || p?.body?.water?.mode;
  if (wm === 'blob') return p.water?.size <= SMALL_WATER ? 'surface' : 'under'; // a small ball of water: the view stays outside it, as steady as on land
  const sc = p?.scale || 1;
  if (p?.underwater || p?.isDiving) return 'under';
  if (Number.isFinite(p?.waterSurface) && p.pos.y + 1.3 * sc < p.waterSurface - 0.35) return 'under';
  return 'surface';
}
const STATE_CLASSES = { ground: 'ground', air: 'air', wall: 'wall', ledge: 'ledge', climb: 'climb', swim: 'swim', vehicle: 'vehicle', held: 'vehicle', dead: 'dead' };
export function classify(p) {
  if (!p) return 'ground';
  if (p.dead) return 'dead';
  // a ride that hops everywhere (the Bounder Toad): its hops are steps, so the camera holds its height as it does for Lad's own jumps
  const m = p.mounted; if (m?.hop && !(m.body.water && !m._wading)) return m.body.grounded ? 'ground' : 'air';
  // the player's own state class (V1-03: ground air wall ledge climb swim vehicle held dead) wins when present
  let sc = null; try { sc = typeof p.stateClass === 'string' ? STATE_CLASSES[p.stateClass] : null; } catch (e) { sc = null; }
  if (sc) return sc === 'climb' && !climbKindOf(p) ? 'ledge' : sc;
  if (p.mounted) return 'vehicle';
  const s = p.state;
  if (s === 'swim' || p.isSwimming === true) return 'swim';
  if (climbKindOf(p)) return 'climb';
  if (s === 'ledge' || s === 'climb' || s === 'ledgeclimb' || s === 'shimmy') return 'ledge';
  if (s === 'wallslide' || s === 'walljump' || s === 'wallrun') return 'wall';
  if (p.grounded) return 'ground';
  return 'air';
}

// screen safe band (camera.md 5.2) in metres above / below the focus for the current lens (positive up, negative down)
export function bandHeights(D, pitch, fovDeg, ndcUp = 0.62, ndcDown = -0.55) {
  const t = Math.tan((fovDeg * DEG) / 2), c = Math.cos(pitch), s = Math.sin(pitch);
  const up = (ndcUp * t * D) / Math.max(0.2, c + ndcUp * t * s);
  const dn = (ndcDown * t * D) / Math.max(0.2, c + ndcDown * t * s);
  return { up, dn };
}

export class Follow {
  constructor() {
    this.focus = new THREE.Vector3(); this.lineY = 0; this.ahead = { x: 0, z: 0 };
    this._fx = { v: 0 }; this._fz = { v: 0 }; this._fy = { v: 0 }; this._ln = { v: 0 }; this._ax = { v: 0 }; this._az = { v: 0 }; this._dr = { v: 0 }; this._fp = { v: 0 };
    this.dropY = 0; this.fallPitch = 0; this.fallT = 0; this.cls = 'ground'; this.prevCls = 'ground';
    this.wallJumps = []; this.wallChain = false; this.sinceWall = 9; this.lastPos = null; this.falling = false; this.landPt = null;
    this.landingDip = 0; this._dip = { v: 0 }; this._prevVy = 0; this.time = 0;
    this.rawY = 0; this._l2 = { v: 0 }; this._fl = { v: 0 }; this.chase = false; this._ground = false; this.gY = 0; this.gT = 0; this.stepRun = 0; this.stepDir = 0; this.stepAt = -9;
  }
  reset(p, M) {
    const sc = p.scale || 1;
    this._noRise = null; this.lineY = this.rawY = p.pos.y; this.dropY = 0; this.chase = false; this._ground = false; this.gY = p.pos.y; this.gT = 0; this.stepRun = 0; this.fallPitch = 0; this.fallT = 0; this.ahead.x = this.ahead.z = 0;
    for (const k of ['_fx', '_fz', '_fy', '_ln', '_l2', '_ax', '_az', '_dr', '_fp', '_dip']) this[k].v = 0;
    this.focus.set(p.pos.x, p.pos.y + TARGET_H * sc + (M?.up || 0), p.pos.z);
    this.lastPos = p.pos.clone(); this.wallJumps.length = 0; this.wallChain = false; this.sinceWall = 9; this.landingDip = 0;
    this.basis = p.ctx?.worldRef?.gravity?.inFrame?.q;
  }
  update(dt, p, rig, M) {
    const sc = p.scale || 1, feet = p.pos.y, world = rig.ctx.world;
    this.time += dt;
    // Previous absolute positions are expressed in the previous gravity
    // frame. Rebase them at the last feet while preserving local offsets.
    // Otherwise a turn far from the origin looks like a teleport and can
    // send the camera's obstacle probes through the supporting deck.
    const frame = rig.ctx.worldRef?.gravity?.inFrame;
    if (this.lastPos && this.basis !== frame?.q) {
      const shift = _o.copy(this.lastPos);
      if (this.basis) shift.applyQuaternion(this.basis);
      if (frame) shift.applyQuaternion(frame.inv);
      shift.sub(this.lastPos);
      this.lastPos.add(shift); this.focus.add(shift);
      this.lineY += shift.y; this.rawY += shift.y; this.gY += shift.y;
      if (this.landPt != null) this.landPt += shift.y;
    }
    this.basis = frame?.q;
    if (this.lastPos && this.lastPos.distanceToSquared(p.pos) > 144) { this.lastPos.copy(p.pos); return 'snap'; }
    (this.lastPos ||= p.pos.clone()).copy(p.pos);
    const cls = classify(p); this.prevCls = this.cls; this.cls = cls;
    // wall-jump chains (>= 2 kicks within 1.2 s): vertical follow, no yaw align (autoAlign reads wallChain / sinceWall)
    if (p.state === 'walljump' && this._lastState !== 'walljump') { this.wallJumps.push(this.time); }
    this._lastState = p.state;
    while (this.wallJumps.length && this.time - this.wallJumps[0] > 1.2) this.wallJumps.shift();
    this.wallChain = this.wallJumps.length >= 2;
    this.sinceWall = cls === 'wall' ? 0 : this.sinceWall + dt;

    // ride moving / rotating platforms rigidly (no swimming against the camera)
    const pv = p.grounded && !p.mounted ? p.body?.platformVel : null;
    if (pv && dt > 0 && (pv.x || pv.y || pv.z)) { this.focus.x += pv.x * dt; this.focus.y += pv.y * dt; this.focus.z += pv.z * dt; this.lineY += pv.y * dt; this.rawY += pv.y * dt; this.gY += pv.y * dt; }

    // ---------- horizontal: projected focus (look-ahead) ----------
    // Ground carry has moved the focus above. PlayerController keeps the
    // velocity relative to that support until launch or walk-off.
    const vx = p.vel.x, vz = p.vel.z, own = Math.hypot(vx, vz);
    let la = 0.24 * clamp((own - 2) / 6.5, 0, 1) * (M.aheadK ?? 1);
    if (rig.manualT < 0.6) la *= 0.5;
    la *= clamp((rig.clipDist - 1.6) / 2.4, 0, 1); // pulled in close: frame the hero, not the road ahead
    let tx = vx * la, tz = vz * la; const tl = Math.hypot(tx, tz); if (tl > 2.8) { tx *= 2.8 / tl; tz *= 2.8 / tl; }
    this.ahead.x = smoothDamp(this.ahead.x, tx, this._ax, 0.5, dt); this.ahead.z = smoothDamp(this.ahead.z, tz, this._az, 0.5, dt);
    const al = Math.hypot(this.ahead.x, this.ahead.z);
    if (al > 0.05 && world?.raycast) { // never look ahead into a wall
      _r.set(this.ahead.x / al, 0, this.ahead.z / al); let h = null;
      // (p1_camera) at the height the focus really is (the ground line lags the feet up a slope / pyramid: a ray at chest
      // height passed over the slope the lower focus then ran into, and the in-solid rescue below cut it back in one frame)
      const fy = clamp(this.focus.y, feet + 0.3 * sc, feet + TARGET_H * sc);
      try { h = world.raycast(_o.set(p.pos.x, fy, p.pos.z), _r, al + 0.35, MASK.SOLID, { skipOneWay: true }); } catch (e) { h = null; }
      if (h) { const k = Math.max(0, h.dist - 0.35) / al; this.ahead.x *= k; this.ahead.z *= k; }
    }
    const hs = M.hSmooth ?? 0.08;
    this.focus.x = smoothDamp(this.focus.x, p.pos.x + this.ahead.x, this._fx, hs, dt);
    this.focus.z = smoothDamp(this.focus.z, p.pos.z + this.ahead.z, this._fz, hs, dt);

    // ---------- vertical: ground line (platformer height lock, fx_camstep) ----------
    // The camera does NOT ride every step: walking / hopping over small steps, block edges, stairs and bumps keeps the line
    // where it is. It re-baselines (eased) only when the hero has stood on a new ground height for a while (0.45 s; bumps
    // under 0.3 m: 0.9 s), chases at once when the feet leave a 1.7 m window or keep stepping the same way (stairs), and
    // follows slopes / ramps continuously. Two stages: rawY (the decision, a critically damped spring) feeds lineY through
    // a short second spring, so a new decision never starts the lens with a velocity step (no "snap" on landing / re-base).
    const vy = p.vel.y;
    const airborne = cls === 'air';
    if (airborne && vy < FALL_VY) this.fallT += dt; else if (!airborne) this.fallT = 0;
    let target = this.rawY, st = settle(0.35), firm = false;
    const free = M.vFollow === true; // swim (underwater), flight: follow all axes
    const off = feet - this.rawY; // + hero above the line
    const outside = off > WIN || off < -WIN;
    const hold = () => { // keep the line unless the hero left the +-WIN window (then chase him)
      if (outside) { target = feet; st = settle(0.35); this.chase = true; } else { target = this.rawY; firm = true; }
    };
    if (cls !== 'ground') this._ground = false;
    if (cls === 'dead') { if (p.deathReason === 'fall' || p.pos.y < (world?.killY ?? -1e9) + 4) { target = this.rawY; st = 0; } else target = feet; }
    else if (free) { target = feet; st = cls === 'swim' && Math.abs(vy) < 0.4 ? 0.3 : 0.1; } // the lens does not bob with a swimmer
    else if (cls === 'ground') { const g = this._groundLock(dt, p, feet, off, outside); target = g.target; st = g.st; }
    else if (cls === 'vehicle') { target = feet; st = 0.07; }
    else if (cls === 'swim') {
      if (swimKindOf(p) === 'under') { target = feet; st = Math.abs(vy) < 0.4 ? 0.3 : 0.1; } // the lens does not bob with him
      else { target = Number.isFinite(p.waterSurface) ? p.waterSurface - 1.0 * sc - 0.2 : feet; st = settle(0.3); }
    } else if (cls === 'climb') { target = feet; st = 0.1; } // ladders, poles, nets, ropes: real vertical travel
    else if (this.wallChain) { target = feet; st = 0.12; } // wall-jump shafts
    else if (cls === 'ledge' || cls === 'wall') hold(); // a ledge grab / climb-up / brush against a block is a step, not a climb
    else { // airborne
      const launched = p.state === 'launched' || vy > 20 || p.state === 'cannon';
      // fallen: below the ground he left (not below a line the safe band lifted during a high jump: a triple jump's way
      // down is no fall, and the fall lead used to yank the view at every hop)
      const fallen = Math.min(this.rawY, this.gY) - feet;
      if (launched) { target = feet; st = 0.08; }
      else if (vy < FALL_VY && (fallen > 1.6 || this.fallT > 0.45)) { target = feet; st = 0.06; this.falling = true; }
      else { target = this.rawY; firm = true; } // a jump does not move the camera
    }
    if (firm && !outside) { this.chase = false; this._ln.v *= Math.exp(-dt / 0.08); }
    const wasFalling = this.falling;
    if (!airborne || vy > 0) this.falling = false; // landed, or bounced / jumped again without a grounded frame
    this.rawY = st > 0 ? smoothDamp(this.rawY, target, this._ln, st, dt) : target;
    if (st === 0) this._ln.v = 0;

    // safe band: keep the hero's head / feet inside NDC y [-0.55, +0.62] (computed for the current lens); eased (fast), never
    // a one-frame clamp, so the band itself cannot make the picture jump
    const focusRel = TARGET_H * sc + (M.up || 0);
    if (cls !== 'dead') {
      const band = bandHeights(Math.max(1.5, rig.clipDist), rig.pitchEff, rig.fovEff);
      const head = feet + 1.5 * sc, foot = feet;
      const hiLine = head - band.up - focusRel; // line must be >= this
      const loLine = foot - band.dn - focusRel; // line must be <= this
      if (this.rawY < hiLine) { this.rawY = smoothDamp(this.rawY, hiLine, this._fy, firm ? 0.04 : 0.05, dt); if (this.rawY < hiLine - 1.2) this.rawY = hiLine - 1.2; }
      else if (this.rawY > loLine) { this.rawY = smoothDamp(this.rawY, loLine, this._fy, 0.04, dt); if (this.rawY > loLine + 1.2) this.rawY = loLine + 1.2; }
      else this._fy.v = 0;
    }
    // the focus never sinks into the ground under it (it trails the hero onto a raised block / up a stair while the line
    // holds): the line rises just enough to keep the focus 0.35 m above that ground, also where the focus is about to be
    // (not where that rise has just carried it into a solid: the line fell back to the hero there, and rising again would only
    // repeat it, many times a second. It rises again once he has moved on)
    let need = -Infinity, rise = -Infinity;
    if (this._noRise && this._noRise.distanceTo(p.pos) > 0.3) this._noRise = null;
    if (cls !== 'dead' && !free && !this._noRise && world?.groundAt) {
      const fl = this._floorUnder(p, feet, focusRel, sc, world, 0, 0.1);
      const fp = Math.max(this._floorUnder(p, feet, focusRel, sc, world, 0, 0.3), this._floorUnder(p, feet, focusRel, sc, world, 0.15, 0.3), this._floorUnder(p, feet, focusRel, sc, world, 0.35, 0.3));
      if (fl > -Infinity) need = fl + 0.35 - focusRel; // where the focus is (binds the picture, below)
      const want = Math.max(need, fp + 0.35 - focusRel); // and where it is about to be (eased in early)
      rise = want;
      if (this.rawY < want) { this.rawY = Math.max(smoothDamp(this.rawY, want, this._fl, 0.1, dt), need - 0.25); if (this._ln.v < 0) this._ln.v = 0; } else this._fl.v = 0;
    }
    // second stage: C1-continuous line (the decision above may change its mind in one frame; the picture never does)
    if (st === 0 || dt <= 0) { this.lineY = this.rawY; this._l2.v = 0; }
    else {
      this.lineY = smoothDamp(this.lineY, this.rawY, this._l2, LINE_ST, dt);
      // never more than 1.2 m behind the decision (teleport-like changes stay prompt)
      if (this.lineY < this.rawY - 1.2) this.lineY = this.rawY - 1.2; else if (this.lineY > this.rawY + 1.2) this.lineY = this.rawY + 1.2;
      if (this.lineY < need - 0.25) { this.lineY = need - 0.25; if (this._l2.v < 0) this._l2.v = 0; } // (the floor binds the picture too)
    }

    // fall lead (focus dips toward the landing spot) + landing preview + pitch assist
    let drop = 0, fp = 0;
    if (this.falling && rig.settings.fallLook !== false && p.state !== 'glide' && !p.held) {
      const k = Math.max(0, -vy - 6); drop = -Math.min(2.5, 0.09 * k); fp = Math.min(12 * DEG, 1.2 * DEG * k);
      // landing preview: the ground below must project above NDC y = -0.8
      if (world?.raycast && (this._lpT = (this._lpT || 0) - dt) <= 0) {
        this._lpT = 0.05; let h = null;
        try { h = world.raycast(_o.set(p.pos.x, feet + 0.2, p.pos.z), _dn, 40, MASK.SOLID | (MASK.WATER || 0), {}); } catch (e) { h = null; }
        this.landPt = h ? h.point.y : null;
      }
      if (this.landPt != null) {
        const band = bandHeights(Math.max(1.5, rig.clipDist), rig.pitchEff + fp, rig.fovEff, 0.62, -0.75);
        const rel = this.landPt - (this.lineY + TARGET_H * sc + drop);
        if (rel < band.dn) drop = Math.max(-6, drop + (rel - band.dn));
      }
      // never lead past the ground the hero is about to land on: the dip shrinks to 0 by touchdown (no landing overshoot)
      if (this.landPt != null) { const floor = Math.min(0, this.landPt - this.lineY); if (drop < floor) { drop = floor; this._dropFloor = true; } else this._dropFloor = false; }
    } else { this.landPt = null; this._dropFloor = false; }
    this.dropY = smoothDamp(this.dropY, drop, this._dr, drop < this.dropY ? 0.12 : this._dropFloor ? 0.04 : settle(0.5), dt);
    // after touchdown the line eases down while the lead eases out: together they never dip below the new line
    // (grounded only: a new jump's rising feet must not drag the lead out in a few frames; fx_camstep)
    if (!this.falling && cls === 'ground') { const lo = Math.min(0, feet - this.lineY); if (this.dropY < lo) { this.dropY = lo; if (this._dr.v < 0) this._dr.v = 0; } }
    this.fallPitch = smoothDamp(this.fallPitch, fp, this._fp, fp > this.fallPitch ? 0.15 : settle(0.5), dt);

    // landing dip (hard landings only)
    if (cls === 'ground' && this.prevCls === 'air' && this._prevVy < -14 && wasFalling) this.landingDip = -0.12; // real drops only, not jumps
    this._prevVy = vy;
    this.landingDip = smoothDamp(this.landingDip, 0, this._dip, settle(0.25), dt);

    this.focus.y = this.lineY + TARGET_H * sc + (M.up || 0) + this.dropY + this.landingDip + (rig.bossLift || 0);
    // focus inside a solid (it trailed into the corner of a block the hero brushes past, popped up a ledge, elevator, low
    // tunnel after a drop): first slide it back toward the hero horizontally (only as far as the solid needs); still inside
    // -> the LINE moves (persistent), so the next frame does not compute the old focus again and flip back (the old
    // one-frame override flickered the picture by up to 2 m per frame)
    if (rig.collision.solidPoint(this.focus)) {
      const dx = this.focus.x - p.pos.x, dz = this.focus.z - p.pos.z, L = Math.hypot(dx, dz);
      let h = null;
      if (L > 0.02 && world?.raycast) { try { h = world.raycast(_o.set(p.pos.x, this.focus.y, p.pos.z), _r.set(dx / L, 0, dz / L), L, MASK.SOLID, { skipOneWay: true }); } catch (e) { h = null; } }
      const k = h ? Math.max(0, h.dist - 0.2) / L : 0;
      this.focus.x = p.pos.x + dx * k; this.focus.z = p.pos.z + dz * k; this._fx.v *= k; this._fz.v *= k;
      // (p1_camera) the look-ahead that led it in there is cut back the same way: otherwise the next frames chase the
      // same spot inside the solid again and the picture saws (in, pushed out, in: a 0.7 m/frame^2 lens jerk while the
      // hero presses into a wall the look-ahead ray missed)
      const ak = Math.min(1, k); this.ahead.x *= ak; this.ahead.z *= ak; this._ax.v = 0; this._az.v = 0;
      if (rig.collision.solidPoint(this.focus)) {
        const extra = this.focus.y - this.lineY - focusRel;
        if (rise > feet) this._noRise = p.pos.clone();
        this.rawY = this.lineY = feet; this._ln.v = this._l2.v = 0;
        this.focus.y = feet + focusRel + Math.max(0, extra);
        if (rig.collision.solidPoint(this.focus)) this.focus.y = feet + TARGET_H * sc;
        if (rig.collision.solidPoint(this.focus)) this.focus.y = feet + 0.9 * sc;
      }
    }
    return null;
  }
  // ground height lock while grounded -> { target, st } for the first stage
  _groundLock(dt, p, feet, off, outside) {
    const n = p.body?.groundNormal, slope = !!(n && n.y < 0.985 && n.y > 0.3);
    const landed = !this._ground; this._ground = true;
    if (Math.abs(feet - this.gY) > STEP_EPS) { // stepped / hopped up or down onto another height
      const dir = Math.sign(feet - this.gY);
      this.stepRun = dir === this.stepDir && this.time - this.stepAt < 0.8 ? this.stepRun + 1 : 1;
      this.stepDir = dir; this.stepAt = this.time; this.gY = feet; this.gT = 0;
      if (this.chase && Math.sign(off) !== dir && !outside) this.chase = false; // turned back: stop chasing the old height
    } else if (landed) this.gT = 0; // a landing restarts the clock
    else this.gT += dt;
    const a = Math.abs(off);
    if (slope && this.gT > 0.05) return { target: feet, st: settle(0.35) }; // ramps / hills: smooth continuous follow
    if (outside) this.chase = true;
    else if (this.stepRun >= 2 && a > 0.5 && this.time - this.stepAt < 0.8) this.chase = true; // stairs: keep up
    else if (a > STEP_EPS && this.gT > (a < BUMP ? BUMP_T : STABLE_T)) this.chase = true; // stood here: re-baseline
    if (this.chase) {
      if (a < 0.01 && this.gT > 0) this.chase = false;
      return { target: feet, st: settle(a < BUMP ? 0.6 : 0.45) };
    }
    this._ln.v *= Math.exp(-dt / 0.08); // hold: bleed off what speed the spring still has in ~0.1 s (no drift past the step)
    return { target: this.rawY, st: settle(0.35) };
  }
  // highest ground under the focus (centre + corners of a square of half-size m: the focus probe is a 0.08 m ball), lead
  // seconds ahead along the hero's velocity (-Infinity: none within reach). One-way, water, see-through (camIgnore) and
  // creatures do not count, and neither does the steep side of something beside him: that is a wall
  _floorUnder(p, feet, focusRel, sc, world, lead, m) {
    // (tops up to 0.35 m over the focus or 0.6 m over the feet: a tall wall beside the focus is no floor to climb onto)
    const top = Math.max(feet + 0.6, this.rawY + focusRel + 0.35), drop = focusRel + 2.5;
    const x0 = this.focus.x + p.vel.x * lead, z0 = this.focus.z + p.vel.z * lead, o = this._gOpts || (this._gOpts = { ignore: p });
    let best = -Infinity;
    for (let i = 0; i < 5; i++) {
      const x = x0 + (i === 0 ? 0 : i & 1 ? m : -m), z = z0 + (i === 0 ? 0 : i & 2 ? m : -m);
      let g = null; try { g = world.groundAt(x, z, top, drop, o); } catch (e) { g = null; }
      const c = g?.collider, fl = c?.flags;
      if (g && g.y > best && !(g.y > feet + 0.6 && g.normal.y < STEEP_NY) && !fl?.oneWay && !fl?.water && !fl?.camIgnore && !c?.owner?.isEnemy) best = g.y;
    }
    return best;
  }
}
