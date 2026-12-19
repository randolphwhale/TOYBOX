// V1-03 Feel stream owns. Climbing states (feel.md section 6, PLAN3 3.6): ladder, net (climb wall / vines), pole (+ perch),
// bars (monkey bars / ceiling grip) and rope (pendulum). Installed on PlayerController.prototype.
//
// Climbables are NON-SOLID colliders whose desc (or flags) carry `climb: 'ladder'|'net'|'pole'|'bars'|'rope'` (CLIMB_KINDS);
// src/parts/climb.js builds them. Geometry convention (collider local frame, footprint centre = origin):
//   ladder / net : box; the climbing plane is local z = 0, spanning local x in [-hx, hx] and y in [minY, maxY]; the hero hangs
//                  on whichever side he came from, `desc.standoff` (default 0.42) off the plane. Top = maxY (vault if ground beyond).
//   pole         : cyl; axis through (cx, cz) from minY to maxY; `desc.standoff` (0.5) = hero distance from the axis.
//   bars         : box; grip line y = maxY - (desc.grip ?? 0.3); the hero hangs barsHang below it and moves inside the footprint.
//   rope         : cyl; anchor at (cx, maxY, cz); rope reaches down to minY. The rope's entity may read `collider.owner.rider`
//                  ({th, om, dx, dz, len} while held, else null) to draw the swing.
// The climbable may move ($motion / movers): the hero's position is re-derived from the live collider every substep.
// Input on climbables: move forward/back (raw move.z) = up/down; left/right (camera-relative) = sideways / orbit / pump;
// jump = leap (back leap, side leap with a side key, pole leap, bars swing-off, rope release); crouch = slide (ladder, pole,
// rope) or let go (net, bars). Public: player.climb = {kind, collider, normal} | null; events 'playerClimb' {kind, on}.
import * as THREE from 'three';
import { clamp, approach, angleApproach } from '../../core/math.js';
import { MASK } from '../../core/constants.js';
import { CATCH_FROM, CLIMB_STATES } from './states.js';

const _l = [0, 0], _d2 = [0, 0], _v = new THREE.Vector3(), _ov = { out: [] };
// a climb-flagged SOLID wall / column (CONTRACTS3 2: `climb` on a solid desc): the hero hangs off its face, not its centre plane
const solidClimb = (c) => !!c && (c.mask & MASK.SOLID) !== 0 && c.flags?.solid !== false;
export const climbKindOf = (c) => (c && (c.desc?.climb || c.flags?.climb)) || null;
const HANDS = 1.55; // hands above the feet while hanging on a ladder / net / pole (x scale)

// F-INT2 (dev/qa/f4_walls tier B): a climb pose never puts the hero's body axis inside a solid. Perch Tower perches, the
// back of a Waffle Wall, a referee chair seat, monkey-bar frames, rope rows next to a beam: the climb steps place the hero
// directly (no collision move), so a pose that would sit inside a solid is refused (attach) or held at the last free pose (step).
const _ev = new THREE.Vector3(), _eo = { out: [] };
function axisEmbedded(pl, x, y, z, own) {
  const w = pl.ctx.world; if (!w?.overlapCylinder) return false;
  const s = pl.scale || 1, lo = y + 0.42 * s, hi = y + (pl.body?.height || 1.6 * s) - 0.02; // the whole body above step height: a head in a perch gets pushed out sideways (through the pole) on letting go
  let l = null; try { l = w.overlapCylinder(_ev.set(x, lo, z), 0.04, Math.max(0.1, hi - lo), MASK.SOLID, _eo); } catch (e) { return false; }
  for (const c of l || []) { if (!c.enabled || c.removed || c === own || c.flags?.oneWay || c.flags?.solid === false) continue; if (pl.mounted && c.owner === pl.mounted) continue; return true; }
  return false;
}
const staticCol = (c) => !(c?.vel && c.vel.lengthSq?.() > 1e-8) && !c?.angVel;

export const ClimbMixin = {
  // ---------- attach ----------
  _climbProbe(input, w, t) {
    if (this.climb || this._climbCd > 0 || !this.moveEnabled('climb')) return false;
    if (this.loadout?.carry?.item || this.mounted || this.held || this.dead) return false;
    const st = this.state, air = !this.grounded || this._isAir(st);
    if (air && !CATCH_FROM.has(st)) return false;
    if (air && this.vel.length() > t.climbCatchMax) return false;
    if (!air && !(st === 'idle' || st === 'run' || st === 'land' || st === 'crouch' || st === 'skid' || st === 'spin')) return false;
    // standing at a ladder top (the ladder sensor sits in front of the wall, beside the feet): crouch climbs down onto it
    if (!air && input.crouch?.pressed && this.hSpeed < 3) {
      let near = null; try { near = this.ctx.world?.overlapCylinder?.(_v.set(this.pos.x, this.pos.y - 0.6, this.pos.z), this.radius + 0.9 * this.scale, 1.2, MASK.SENSOR, _ov); } catch (e) { near = null; }
      if (near) for (let i = 0; i < near.length; i++) { const c = near[i]; if (climbKindOf(c) === 'ladder' && c.enabled && !c.removed && Math.abs(this.pos.y - c.maxY) < 0.6 && this._tryAttach(c, 'ladder', false, input, w, t)) return true; }
    }
    const bc = this.body.climb; // climb-flagged solid wall touched this move (CollisionWorld body.climb)
    if (bc && bc.collider && solidClimb(bc.collider) && bc.collider.enabled !== false && !bc.collider.removed) {
      const kind = climbKindOf(bc.collider); if (kind && kind !== 'rope' && kind !== 'bars' && this._tryAttach(bc.collider, kind, air, input, w, t)) return true;
    }
    const ovs = this.body.overlaps; if (!ovs || !ovs.length) return false;
    for (let i = 0; i < ovs.length; i++) {
      const c = ovs[i], kind = climbKindOf(c);
      if (!kind || !c.enabled || c.removed) continue;
      if (this._tryAttach(c, kind, air, input, w, t)) return true;
    }
    return false;
  },
  _tryAttach(c, kind, air, input, w, t) {
    const s = this.scale, p = this.pos;
    if (kind === 'ladder' || kind === 'net') {
      const L = c.toLocal(p.x, p.z, _l), lx = L[0], lz = L[1];
      if (Math.abs(lx) > c.hx + 0.1) return false;
      const side = lz >= 0 ? 1 : -1;
      c.dirToWorld(0, side, _d2); const nx = _d2[0], nz = _d2[1]; // outward normal (toward the hero)
      const hands = p.y + HANDS * s;
      if (hands < c.minY + 0.3 || p.y > c.maxY - 0.5 * s) {
        // standing on top of a ladder: crouch climbs down onto it
        if (!air && kind === 'ladder' && input.crouch?.pressed && Math.abs(p.y - c.maxY) < 0.6) return this._attach(c, kind, { side: -side, y: c.maxY - HANDS * s - 0.1, u: 0 }, t);
        return false;
      }
      if (!air) { if (w.mag < 0.3 || -(w.x * nx + w.z * nz) < 0.5) return false; } // hold toward it within 60 deg
      return this._attach(c, kind, { side, y: p.y, u: lx }, t);
    }
    if (kind === 'pole' || kind === 'rope') {
      const dx = p.x - c.cx, dz = p.z - c.cz, d = Math.hypot(dx, dz);
      const grip = p.y + (kind === 'rope' ? 1.7 : HANDS) * s;
      if (grip < c.minY + 0.2 || grip > c.maxY + 0.1) return false;
      if (kind === 'pole' && p.y > c.maxY - 0.6 * s) return false;
      if (!air) { if (w.mag < 0.3 || d < 1e-3 || -(w.x * dx + w.z * dz) / d < 0.5) return false; }
      return this._attach(c, kind, { theta: d > 1e-3 ? Math.atan2(dx, dz) : this.yaw + Math.PI }, t);
    }
    if (kind === 'bars') {
      if (!air) return false;
      const gy = c.maxY - (c.desc?.grip ?? 0.3), hands = p.y + t.barsHang * s;
      if (hands < gy - 0.25 || hands > gy + 0.6) return false;
      const rising = this.vel.y > 0;
      if (rising ? !input.jump?.held : !(input.jump?.held || w.mag > 0.3 || hands <= gy + 0.05)) return false;
      return this._attach(c, kind, {}, t);
    }
    return false;
  },
  _attach(c, kind, o, t) {
    const s = this.scale;
    const C = this.climb = { kind, collider: c, normal: new THREE.Vector3(), side: o.side ?? 1, u: o.u ?? 0, y: o.y ?? this.pos.y, theta: o.theta ?? 0, slideV: 0, rope: null, top: null, t: 0 };
    this.climbPhase = 0;
    if (kind === 'rope') {
      const len = clamp(c.maxY - (this.pos.y + 1.7 * s), 0.6, Math.max(0.7, c.maxY - c.minY - 0.2));
      let dx = this.vel.x, dz = this.vel.z, hs = Math.hypot(dx, dz);
      if (hs < 1) { dx = Math.sin(this.yaw); dz = Math.cos(this.yaw); hs = 1; }
      dx /= hs; dz /= hs;
      const off = (this.pos.x - c.cx) * dx + (this.pos.z - c.cz) * dz;
      const vAlong = this.vel.x * dx + this.vel.z * dz;
      C.rope = { th: Math.asin(clamp(off / len, -0.8, 0.8)), om: clamp((vAlong / len) * 0.85, -3.5, 3.5), dx, dz, len };
    }
    // the grab pose must be free (a net grabbed from behind its own wall, a pole side blocked by a perch, a rope swung into
    // its beam post): no grab
    if (staticCol(c)) {
      const px = this.pos.x, py = this.pos.y, pz = this.pos.z, yw = this.yaw; this._climbPose(t, 0);
      const bad = axisEmbedded(this, this.pos.x, this.pos.y, this.pos.z, c);
      this.pos.set(px, py, pz); this.yaw = yw;
      if (bad) { this.climb = null; this._climbCd = Math.max(this._climbCd || 0, 0.15); return false; }
    }
    if (kind === 'rope' && c.owner) c.owner.rider = C.rope;
    this.vel.set(0, 0, 0); this.airBase.set(0, 0, 0); this.ledge.col = null;
    this.grounded = false; this.body.grounded = false; this.body.groundCollider = null;
    this.airJumpsLeft = t.airJumps; this.diveUsed = false; this.airSpinUsed = false; this._airSpun = this._airRolled = false; this.bufferT = 0; this.chain = 0;
    this.setState(kind);
    this._apiMoved = true;
    this._climbPose(t, 0);
    this._audio('kick', { pitch: kind === 'rope' ? 0.9 : 1.4, volume: 0.35 });
    this.model?.squash?.(0.9);
    this._emit('playerClimb', { kind, on: true });
    this._move_('climb');
    return true;
  },
  _leaveClimb(cd = true) {
    const C = this.climb; if (!C) return;
    if (C.rope && C.collider?.owner && C.collider.owner.rider === C.rope) C.collider.owner.rider = null;
    this.climb = null; if (cd) this._climbCd = this._t.climbCooldown;
    this._emit('playerClimb', { kind: C.kind, on: false });
  },

  // ---------- per substep while climbing (returns true: _move is skipped) ----------
  _climbStep(dt, input, w, t) {
    const C = this.climb;
    if (!C) { this.setState('fall'); return false; }
    const c = C.collider;
    if (!c || !c.enabled || c.removed) { this._leaveClimb(); this.setState('fall'); return false; }
    C.t += dt; this.coyoteT = 1; this._apiMoved = true;
    const s = this.scale, mz = clamp(input.move?.z || 0, -1, 1), crouch = !!input.crouch?.held;
    const prev = _v.copy(this.pos);
    const kind = this.state === 'climbUp' ? 'climbUp' : this.state === 'polePerch' ? 'polePerch' : C.kind;
    const keep = { y: C.y, u: C.u, theta: C.theta, th: C.rope?.th, yaw: this.yaw, x: prev.x, py: prev.y, z: prev.z }, wasFree = staticCol(c) && kind !== 'climbUp' && kind !== 'polePerch' && !axisEmbedded(this, prev.x, prev.y, prev.z, c);
    if (kind === 'climbUp') return this._climbUpStep(dt, t);
    if (kind === 'ladder' || kind === 'net') {
      if (this._planeStep(dt, input, w, t, mz, crouch)) return true;
    } else if (kind === 'pole') {
      if (this._poleStep(dt, input, w, t, mz, crouch)) return true;
    } else if (kind === 'polePerch') {
      if (this._perchStep(dt, input, w, t, mz)) return true;
    } else if (kind === 'bars') {
      if (this._barsStep(dt, input, w, t)) return true;
    } else if (kind === 'rope') {
      if (this._ropeStep(dt, input, w, t, mz, crouch)) return true;
    }
    if (!this.climb) return false; // left during the step (state already set)
    // never into a solid: hold the last free pose (climbing up into a perch stops under it; a rope swing stops at the beam post)
    if (wasFree && this.climb === C && this.state === C.kind && axisEmbedded(this, this.pos.x, this.pos.y, this.pos.z, c)) {
      C.y = keep.y; C.u = keep.u; C.theta = keep.theta; C.slideV = 0; if (C.rope && keep.th != null) { C.rope.th = keep.th; C.rope.om = 0; }
      this.pos.set(keep.x, keep.py, keep.z); prev.set(keep.x, keep.py, keep.z); this.yaw = keep.yaw;
    }
    // velocity readback (camera, model, carry-over on letting go)
    this.vel.set((this.pos.x - prev.x) / dt, (this.pos.y - prev.y) / dt, (this.pos.z - prev.z) / dt);
    this.climbPhase += Math.hypot(this.pos.x - prev.x, this.pos.y - prev.y, this.pos.z - prev.z) - (c.vel ? c.vel.length() * dt : 0);
    return true;
  },
  // place the hero from C (collider-relative coordinates); speed-limited snap toward the line for the first climbSnap
  _climbPose(t, dt) {
    const C = this.climb, c = C.collider, s = this.scale, k = C.kind;
    if (k === 'ladder' || k === 'net') {
      const so = (c.desc?.standoff ?? 0.42) * s + (solidClimb(c) ? c.hz || 0 : 0);
      c.dirToWorld(C.u, C.side * so, _d2);
      c.dirToWorld(0, C.side, _l); C.normal.set(_l[0], 0, _l[1]);
      this.pos.set(c.cx + _d2[0], C.y, c.cz + _d2[1]);
      this.yaw = Math.atan2(-C.normal.x, -C.normal.z);
    } else if (k === 'pole') {
      const so = solidClimb(c) ? (c.r || c.hx || 0.1) + 0.42 * s : (c.desc?.standoff ?? 0.5) * s;
      C.normal.set(Math.sin(C.theta), 0, Math.cos(C.theta));
      this.pos.set(c.cx + C.normal.x * so, C.y, c.cz + C.normal.z * so);
      this.yaw = C.theta + Math.PI;
    } else if (k === 'bars') {
      const gy = c.maxY - (c.desc?.grip ?? 0.3);
      this.pos.y = gy - t.barsHang * s; C.normal.set(0, -1, 0);
    } else if (k === 'rope') {
      const R = C.rope, sn = Math.sin(R.th), cs = Math.cos(R.th);
      this.pos.set(c.cx + R.dx * sn * R.len, c.maxY - cs * R.len - 1.7 * s, c.cz + R.dz * sn * R.len);
      this.yaw = Math.atan2(R.dx, R.dz); C.normal.set(-R.dx, 0, -R.dz);
    }
  },
  _sideInput(w, tx, tz) { return w.mag > 0.2 ? (w.x * tx + w.z * tz) * w.mag : 0; },
  _ground(x, z, y, down) { try { return this.ctx.world?.groundAt?.(x, z, y, down) || null; } catch (e) { return null; } },
  _standRoom(x, y, z) {
    let busy = null; try { busy = this.ctx.world?.overlapCylinder?.(_v.set(x, y + 0.05, z), this.radius * 0.9, this.height - 0.1, MASK.SOLID, _ov); } catch (e) { busy = null; }
    return !busy || busy.every((o) => o.flags?.oneWay || o.maxY <= y + 0.06);
  },
  // leap off: dir (unit, horizontal), horizontal speed, vy; 'walljump' rules = short control lock
  _climbLeap(dx, dz, hs, vy, state = 'walljump', lock = 11 / 60) {
    this._leaveClimb();
    this.vel.set(dx * hs, vy, dz * hs);
    const c = this._t; this.controlLock = lock; this.jumpCutDone = true; this.coyoteT = 1; this.bufferT = 0;
    if (hs > 0.5) this.yaw = Math.atan2(dx, dz);
    this.setState(state);
    this._audio('jump2', { pitch: 1.05 }); this.model?.squash?.(1.2);
    this._move_('climbLeap');
    return true;
  },
  _letGo(push = 0.8) {
    const C = this.climb; const n = C?.normal || _v.set(0, 0, 0);
    this._leaveClimb();
    this.vel.set(n.x * push, 0, n.z * push);
    this.setState('fall'); return true;
  },
  _stepOff() {
    this._leaveClimb();
    this.vel.set(0, 0, 0); this.setState('idle'); this.grounded = true; this.body.grounded = true; this.coyoteT = 0; this.sinceLand = 1;
    this._audio('land', { pitch: 1.4, volume: 0.15 });
    return true;
  },

  // ladder / net: the climbing plane
  _planeStep(dt, input, w, t, mz, crouch) {
    const C = this.climb, c = C.collider, s = this.scale, net = C.kind === 'net';
    c.dirToWorld(1, 0, _l); const tx = _l[0], tz = _l[1]; // plane tangent (local +x)
    let side = this._sideInput(w, tx, tz);
    // the camera may look from behind the plane: _wish is camera-relative, so `side` already maps screen-right correctly
    if (this.bufferT > 0 && this.moveEnabled('climbLeap')) {
      this.bufferT = 0;
      const sx = input.move?.x || 0;
      if (Math.abs(sx) > 0.5) { const sg = Math.sign(side || sx); return this._climbLeap(tx * sg, tz * sg, t.ladderSide, t.ladderSideVy, 'jump'); }
      return this._climbLeap(C.normal.x, C.normal.z, t.ladderLeapAway, t.ladderLeapVy);
    }
    if (net && input.crouch?.pressed) return this._letGo();
    let vy = 0, vu = 0;
    if (net) {
      let ix = side, iy = mz; const m = Math.hypot(ix, iy); if (m > 1) { ix /= m; iy /= m; }
      vu = ix * t.netSpeed; vy = iy * t.netSpeed;
      if (crouch) vy = -t.netSpeed;
    } else {
      if (crouch) { C.slideV = approach(C.slideV, t.ladderSlide, 60 * dt); vy = -C.slideV; if ((this._sparkT = (this._sparkT || 0) - dt) <= 0) { this._sparkT = 0.06; this._burst('spark', _v.set(this.pos.x, this.pos.y + HANDS * s, this.pos.z), { count: 1, speed: 1.5, size: 0.2 }); } }
      else { C.slideV = approach(C.slideV, 0, 90 * dt); vy = C.slideV > 0.1 ? -C.slideV : mz > 0.15 ? mz * t.ladderUp : mz < -0.15 ? mz * t.ladderDown : 0; }
      C.u = approach(C.u, 0, Math.max(Math.abs(C.u) / t.climbSnap, 2) * dt); // snap to the centre line in ~4 f
    }
    // moving climbable: the collider carries us (pose is collider-relative); vertical motion of the collider shifts y
    if (c.vel?.y) C.y += c.vel.y * dt;
    C.y += vy * dt; C.u = clamp(C.u + vu * dt, -(c.hx - 0.3), c.hx - 0.3);
    const top = c.maxY, hands = C.y + HANDS * s;
    // top: up (or jump) vaults onto ground beyond the plane; else stop with the hands at the top
    if (hands >= top - 0.05 && (mz > 0.3 || vy > 0)) {
      const bx = this.pos.x - C.normal.x * (0.45 + this.radius) * 1, bz = this.pos.z - C.normal.z * (0.45 + this.radius);
      const g = this._ground(bx - C.normal.x * 0.4, bz - C.normal.z * 0.4, top + 0.7, 1.4);
      if (g && Math.abs(g.y - top) < 0.6 && (g.normal?.y ?? 1) > 0.7 && this._standRoom(bx - C.normal.x * 0.4, g.y, bz - C.normal.z * 0.4)) {
        C.top = { from: this.pos.clone(), to: new THREE.Vector3(bx - C.normal.x * 0.4, g.y, bz - C.normal.z * 0.4), col: g.collider };
        this.setState('climbUp'); this._audio('jump', { pitch: 1.3, volume: 0.45 }); this.model?.squash?.(1.12);
        return true;
      }
      C.y = Math.min(C.y, top - HANDS * s + 0.05);
    }
    // bottom: down onto the ground steps off; below the climbable's end lets go
    if (vy < 0) {
      const g = this._ground(this.pos.x, this.pos.z, C.y + 0.4, 0.45);
      if (g && C.y <= g.y + 0.02) { this.pos.y = g.y; return this._stepOff(); }
      if (hands < c.minY + 0.15) return this._letGo(0.3);
    }
    this._climbPose(t, dt);
    if (vy !== 0 && (this._rungT = (this._rungT || 0) - Math.abs(vy) * dt) <= 0) { this._rungT = 0.5; this._audio('kick', { pitch: (net ? 1.1 : 1.7) + (vy > 0 ? 0.1 : 0), volume: 0.12 }); }
    return false;
  },
  _climbUpStep(dt, t) {
    const C = this.climb, T = C?.top; if (!T) { this._leaveClimb(); this.setState('fall'); return false; }
    const k = Math.min(1, this.stateTime / t.vaultTime), e = (u) => u * u * (3 - 2 * u);
    const ky = Math.min(1, k / 0.6), kx = Math.max(0, (k - 0.3) / 0.7);
    const yTop = Math.max(T.to.y, T.from.y) + 0.15 * Math.sin(k * Math.PI);
    this.pos.set(T.from.x + (T.to.x - T.from.x) * e(kx), T.from.y + (yTop - T.from.y) * e(ky), T.from.z + (T.to.z - T.from.z) * e(kx));
    if (k >= 1) {
      this.pos.copy(T.to); this._leaveClimb();
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      this.vel.set(fx * t.vaultExit, 0, fz * t.vaultExit);
      this.grounded = true; this.body.grounded = true; this.body.groundCollider = T.col || null; this.groundCollider = T.col || null;
      this.coyoteT = 0; this.sinceLand = 0; this.setState('run'); this._dust(3, 1);
    }
    this.vel.set(0, 0, 0);
    return true;
  },
  // pole: up/down, left/right orbit, top perch
  _poleStep(dt, input, w, t, mz, crouch) {
    const C = this.climb, c = C.collider, s = this.scale;
    if (this.bufferT > 0 && this.moveEnabled('climbLeap')) {
      this.bufferT = 0;
      let dx = C.normal.x, dz = C.normal.z;
      if (w.mag > 0.5 && w.x * dx + w.z * dz > -0.2) { dx = w.x; dz = w.z; }
      return this._climbLeap(dx, dz, t.poleLeapFwd, t.poleLeapVy, 'jump');
    }
    let vy;
    if (crouch) { C.slideV = approach(C.slideV, t.poleSlide, 60 * dt); vy = -C.slideV; }
    else { C.slideV = approach(C.slideV, 0, 90 * dt); vy = C.slideV > 0.1 ? -C.slideV : mz > 0.15 ? mz * t.poleUp : mz < -0.15 ? mz * t.ladderDown : 0; }
    // Pole controls are cylindrical. Projecting camera-relative movement
    // onto the tangent stalls at a quarter turn and makes climbing spiral.
    const side = clamp(input.move?.x || 0, -1, 1);
    if (Math.abs(side) > 0.15) C.theta += Math.sign(side) * Math.min(1, Math.abs(side) * 1.3) * t.poleOrbit * dt;
    if (c.vel?.y) C.y += c.vel.y * dt;
    if (c.angVel) C.theta += c.angVel * dt;
    C.y += vy * dt;
    const top = c.maxY;
    if (C.y + HANDS * s >= top + 0.05) {
      if (mz > 0.3) { this.setState('polePerch'); this.pos.set(c.cx, top, c.cz); this._audio('kick', { pitch: 1.8, volume: 0.3 }); this.model?.squash?.(0.85); return true; }
      C.y = top - HANDS * s + 0.05;
    }
    if (vy < 0) {
      const g = this._ground(this.pos.x, this.pos.z, C.y + 0.4, 0.45);
      if (g && C.y <= g.y + 0.02) { this.pos.y = g.y; return this._stepOff(); }
      if (C.y + HANDS * s < c.minY + 0.1) return this._letGo(0.3);
    }
    this._climbPose(t, dt);
    if (crouch && C.slideV > 2 && (this._sparkT = (this._sparkT || 0) - dt) <= 0) { this._sparkT = 0.07; this._burst('spark', _v.set(this.pos.x, this.pos.y + HANDS * s, this.pos.z), { count: 1, speed: 1.2, size: 0.2 }); }
    return false;
  },
  _perchStep(dt, input, w, t, mz) {
    const C = this.climb, c = C.collider, s = this.scale;
    this.pos.set(c.cx, c.maxY, c.cz);
    if (w.mag > 0.3) this._faceToward(w.x, w.z, 10 * dt);
    if (this.bufferT > 0 && this.moveEnabled('climbLeap')) { // pole-top jump
      this.bufferT = 0; this._leaveClimb();
      const hs = w.mag > 0.3 ? 3 * w.mag : 0;
      this.vel.set(w.x * hs, t.poleTopVy, w.z * hs); this._armCut(); this.jumpCutDone = true; this.coyoteT = 1;
      this.setState('jump3'); this._audio('jump2', { pitch: 1.25 }); this._burst('ring', this.pos, { count: 1, size: 0.8 }); this.model?.squash?.(1.3);
      this._move_('poleTopJump', 'climbLeap');
      return true;
    }
    if (mz < -0.3 || input.crouch?.pressed) { C.y = c.maxY - HANDS * s - 0.1; C.theta = this.yaw + Math.PI; this.setState('pole'); this._climbPose(t, dt); return true; }
    this.vel.set(0, 0, 0);
    return true;
  },
  // bars: hand over hand under the grip plane, 2D inside the footprint
  _barsStep(dt, input, w, t) {
    const C = this.climb, c = C.collider, s = this.scale;
    if (this.bufferT > 0 && this.moveEnabled('climbLeap')) {
      this.bufferT = 0;
      let dx = Math.sin(this.yaw), dz = Math.cos(this.yaw); if (w.mag > 0.3) { dx = w.x; dz = w.z; }
      return this._climbLeap(dx, dz, t.barsSwingFwd, t.barsSwingVy, 'jump', 0.08);
    }
    if (input.crouch?.pressed) return this._letGo(0);
    if (w.mag > 0.15) {
      const sp = t.barsSpeed * w.mag;
      const nx = this.pos.x + w.x * sp * dt, nz = this.pos.z + w.z * sp * dt;
      const L = c.toLocal(nx, nz, _l), m = 0.25;
      const lx = clamp(L[0], -c.hx + m, c.hx - m), lz = clamp(L[1], -c.hz + m, c.hz - m);
      c.dirToWorld(lx, lz, _d2); this.pos.x = c.cx + _d2[0]; this.pos.z = c.cz + _d2[1];
      this._faceToward(w.x, w.z, 12 * dt);
    } else {
      const L = c.toLocal(this.pos.x, this.pos.z, _l); c.dirToWorld(clamp(L[0], -c.hx + 0.25, c.hx - 0.25), clamp(L[1], -c.hz + 0.25, c.hz - 0.25), _d2);
      this.pos.x = c.cx + _d2[0]; this.pos.z = c.cz + _d2[1];
    }
    if (c.vel) { this.pos.x += c.vel.x * dt; this.pos.z += c.vel.z * dt; }
    this._climbPose(t, dt);
    return false;
  },
  // rope: pendulum of the grip length; up/down climbs, left/right pumps in phase, crouch slides, jump releases
  _ropeStep(dt, input, w, t, mz, crouch) {
    const C = this.climb, c = C.collider, R = C.rope, s = this.scale;
    if (this.bufferT > 0 && this.moveEnabled('climbLeap')) {
      this.bufferT = 0;
      const tv = R.len * R.om, cs = Math.cos(R.th), sn = Math.sin(R.th);
      const vh = tv * cs * t.ropeLeapK, vy = Math.max(0, tv * sn) * t.ropeLeapK + t.ropeLeapVy;
      const cvx = c.vel?.x || 0, cvz = c.vel?.z || 0;
      this._leaveClimb();
      this.vel.set(R.dx * vh + cvx, vy, R.dz * vh + cvz); this.jumpCutDone = true; this.coyoteT = 1;
      if (Math.abs(vh) > 0.5) this.yaw = Math.atan2(R.dx * Math.sign(vh), R.dz * Math.sign(vh));
      this.setState('jump'); this._audio('jump2', { pitch: 1.1 }); this.model?.squash?.(1.2);
      this._move_('ropeLeap', 'climbLeap');
      return true;
    }
    const g = t.gravityDown * 0.6; // a little floatier than a free fall: readable swings
    let acc = -(g / R.len) * Math.sin(R.th) - 0.12 * R.om;
    const sx = input.move?.x || 0, maxT = (t.ropeMaxDeg * Math.PI) / 180;
    const pump = Math.max(Math.abs(sx), w.mag > 0.2 ? Math.abs(w.x * R.dx + w.z * R.dz) * (Math.abs(mz) > 0.5 ? 0 : 1) : 0);
    if (pump > 0.3 && Math.abs(R.th) < maxT) acc += t.ropePump * Math.sign(R.om || 1) * pump * (6 / Math.max(2, R.len));
    R.om += acc * dt; R.th += R.om * dt;
    if (Math.abs(R.th) > maxT * 1.15) { R.th = Math.sign(R.th) * maxT * 1.15; R.om *= -0.2; }
    // climb / slide changes the grip length (a longer rope swings wider)
    const maxLen = Math.max(0.7, c.maxY - c.minY - 0.15);
    if (crouch) R.len += t.ropeSlide * dt;
    else if (Math.abs(mz) > 0.2) R.len -= mz * t.ropeClimb * dt;
    if (R.len > maxLen) return this._letGo(0);
    R.len = Math.max(0.6, R.len);
    this._climbPose(t, dt);
    if ((this._creakT = (this._creakT || 0) - dt) <= 0 && Math.abs(R.om) > 1 && Math.abs(R.th) < 0.12) { this._creakT = 0.4; this._audio('whoosh', { pitch: 0.6 + Math.abs(R.om) * 0.1, volume: 0.25 }); }
    return false;
  },
};
export { CLIMB_STATES };
