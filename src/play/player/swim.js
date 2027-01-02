// Swimming. One set of rules for all water: a pond, a sea, a block, a ball, a tube, or several of them touching.
// Installed on PlayerController.prototype. State stays 'swim' in every water.
//   Move keys  swim level, the way they point; the camera's tilt never changes his height
//   Jump       held: rise, and stop with his head out. A new press hops out at the top, or at a side the way he steers
//   Crouch     held: sink, as fast as he rises, and stop at an underside. A new press there lets him drop out
//   Spin       dash the way he is heading, up and down too; through an edge he bursts out, still going that way
//   Nothing    bob in place; only after falling into a pool does he float back up by himself
// The rule behind it: steady swimming never takes him out into the air. A new press or a dash does. Where there is ground beyond the
// edge he walks out, and a current that runs out through a side or an open end of the water carries him out with it.
// Where the water ends comes from its shape (src/water/edge.js). "Up" is always his own up: the controller runs in his gravity's frame.
// His speed includes that of the water he is in, so a moving ball carries him and a hop from it lands where it looks like it will.
// player.swimSub, for the camera, the body and the sounds: 'surface' | 'under' in a pool, 'blob' in floating water.
// player.swimEdge: which edge he is at, 'top' | 'side' | 'under' | null; player.swimHop: whether a press of jump would take him out now.
// player.water = { mode:'pool'|'blob', depth, surfaceY?, exitNormal?, inside, size (half its longest side), air (s left or null) } | null.
// Plus: deep plunge (a ground pound into a pool), dolphin chain (coming back in within 1 s of bursting out keeps 80 % of his speed),
// currents, and an optional air meter (level.ext.player.air = 30 | 60 seconds; events 'playerAir' {seconds, max}).
import * as THREE from 'three';
import { clamp, approach, angleApproach } from '../../core/math.js';
import { MASK } from '../../core/constants.js';
import { createEdges } from '../../water/edge.js';

const BOB_RATE = 3;     // rad/s, at the surface and below it
// All of these are metres for his chest, at his ordinary size
const CHEST = 0.9;      // its height above his feet
const ENTER = 0.05;     // this far in, he swims
const HOLD = 0.1;       // steady swimming keeps it this far in: his head, or half of him, is out
const FLOAT = 0.15;     // where he floats at a top
const LEFT = 0.35;      // this far out, he has left: he waded ashore, or the water went away
const AT_TOP = 0.45, AT_SIDE = 0.25, AT_UNDER = 0.25; // this close counts as at that edge
const EASE = 0.1;       // s: he slows over this time before an edge
const UP = new THREE.Vector3(0, 1, 0);

const _b = new THREE.Vector3(), _c = new THREE.Vector3(), _q = [0, 0], _l = [0, 0];
const _u = new THREE.Vector3(), _at = new THREE.Vector3(), _edge = { d: 0, n: new THREE.Vector3(), body: null };

// signed distance to the boundary of a water collider (positive inside) + outward normal; shape3 'sphere' = ellipsoid in its box
function waterGeom(c, x, y, z, out) {
  const f = c.flags || {}, y0 = c.minY, y1 = c.maxY;
  if (f.shape3 === 'sphere') {
    const cy = (y0 + y1) / 2, ry = Math.max(0.05, (y1 - y0) / 2), r = Math.max(0.05, c.r);
    const dx = (x - c.cx) / r, dy = (y - cy) / ry, dz = (z - c.cz) / r, q = Math.hypot(dx, dy, dz) || 1e-6;
    out.d = (1 - q) * Math.min(r, ry);
    const gx = dx / r, gy = dy / ry, gz = dz / r, gl = Math.hypot(gx, gy, gz) || 1;
    out.nx = gx / gl; out.ny = gy / gl; out.nz = gz / gl; return out;
  }
  let dSide, sx = 0, sz = 0;
  if (c.shape === 'cyl') {
    const dx = x - c.cx, dz = z - c.cz, d = Math.hypot(dx, dz) || 1e-6;
    dSide = c.r - d; sx = dx / d; sz = dz / d;
  } else {
    const L = c.toLocal(x, z, _l), ex = c.hx - Math.abs(L[0]), ez = c.hz - Math.abs(L[1]);
    if (ex < ez) { dSide = ex; c.dirToWorld(Math.sign(L[0]) || 1, 0, _q); } else { dSide = ez; c.dirToWorld(0, Math.sign(L[1]) || 1, _q); }
    sx = _q[0]; sz = _q[1];
  }
  const dTop = y1 - y, dBot = y - y0;
  if (dTop <= dSide && dTop <= dBot) { out.d = dTop; out.nx = 0; out.ny = 1; out.nz = 0; }
  else if (dBot <= dSide) { out.d = dBot; out.nx = 0; out.ny = -1; out.nz = 0; }
  else { out.d = dSide; out.nx = sx; out.ny = 0; out.nz = sz; }
  return out;
}

export const SwimMixin = {
  // ---------- query (every substep) ----------
  _waterQuery() {
    const world = this.ctx.world, s = this.scale, water = this.ctx.water;
    const W = this._wq || (this._wq = { mode: 'pool', surfaceY: 0, depth: 0, inside: false, exitNormal: new THREE.Vector3(0, 1, 0), vel: new THREE.Vector3(), current: new THREE.Vector3(), collider: null, dist: 0, air: false, drag: 0 });
    // 1. Water stream sample (real implementation reports dist / exitNormal / vel / current incl. zones)
    if (water?.sample) {
      const o = this._ws || (this._ws = {}), ab = this._wsOpt || (this._wsOpt = { above: 1, below: 0 }), ab0 = this._wsOpt0 || (this._wsOpt0 = { above: 0, below: 0 });
      let smp = null;
      try {
        smp = water.sample(_c.set(this.pos.x, this.pos.y + 0.9 * s, this.pos.z), o, ab0); // chest inside a blob (or deep in a pool)
        // Free-swim boundaries use one chest point on both sides. The feet
        // probe extends above pools, so its distance is invalid for blobs.
        if (!smp || smp.mode !== 'blob') {
          smp = water.sample(this.pos,o,ab);
          if(!smp || smp.mode==='blob')smp=water.sample(_c.set(this.pos.x,this.pos.y+.5*s,this.pos.z),o,ab);
          if(smp?.mode==='blob')smp=null;
        }
      } catch (e) { smp = null; }
      if (smp && smp.dist !== undefined) {
        W.mode = smp.mode === 'blob' ? 'blob' : 'pool'; W.collider = smp.collider || null;
        W.surfaceY = smp.surfaceY; W.depth = smp.surfaceY - this.pos.y;
        W.vel.set(smp.vel?.x || 0, smp.vel?.y || 0, smp.vel?.z || 0); W.current.set(smp.current?.x || 0, smp.current?.y || 0, smp.current?.z || 0);
        W.air = !!smp.air; W.drag = +smp.drag || 0;
        if (W.mode === 'blob') { W.dist = smp.dist; W.exitNormal.set(smp.exitNormal?.x ?? 0, smp.exitNormal?.y ?? 1, smp.exitNormal?.z ?? 0); W.inside = smp.dist > 0; }
        else { W.dist = W.depth; W.exitNormal.set(0, 1, 0); W.inside = W.depth > 1.5 * s; }
        if (W.air && this.airMax && this.airLeft < this.airMax) this.refillAir();
        this._wsReal = true;
        return W;
      }
      if (smp === null && (this._wsReal || water.bodies)) return null;
    }
    // 2. fallback: collision waterAt + geometry derived here (box / cylinder / ellipsoid)
    let hit = null;
    try { hit = world?.waterAt?.(this.pos) || world?.waterAt?.(_b.set(this.pos.x, this.pos.y + 0.5 * s, this.pos.z)); } catch (e) { hit = null; }
    if (!hit && this.body.water && typeof this.body.water === 'object' && this.body.water.surfaceY != null) hit = this.body.water;
    if (!hit || typeof hit.surfaceY !== 'number') {
      try { hit = world?.waterAt?.(_b.set(this.pos.x, this.pos.y + 0.9 * s, this.pos.z), 0) || null; } catch (e) { hit = null; }
      if (!hit || (hit.collider?.flags?.waterMode !== 'blob')) return null;
    }
    const c = hit.collider, f = c?.flags || {};
    W.mode = f.waterMode === 'blob' || hit.mode === 'blob' ? 'blob' : 'pool';
    W.surfaceY = hit.surfaceY; W.depth = hit.surfaceY - this.pos.y; W.collider = c || null; W.air = false; W.drag = 0;
    W.vel.set(c?.vel?.x || 0, c?.vel?.y || 0, c?.vel?.z || 0);
    W.current.set(0, 0, 0);
    const cur = f.current;
    if (Array.isArray(cur) && c) { c.dirToWorld(+cur[0] || 0, +cur[2] || 0, _q); W.current.set(_q[0], +cur[1] || 0, _q[1]); }
    if (W.mode === 'blob' && c) {
      const g = waterGeom(c, this.pos.x, this.pos.y + 0.9 * s, this.pos.z, this._wg || (this._wg = {}));
      W.dist = g.d; W.exitNormal.set(g.nx, g.ny, g.nz); W.inside = g.d > 0;
    } else { W.dist = W.depth; W.exitNormal.set(0, 1, 0); W.inside = W.depth > 1.5 * s; }
    return W;
  },
  // ---------- where the water ends ----------
  _edges() { // the level's water, or the collision world's where there is no water system
    const e = this.ctx.water?.edges; if (e) return e;
    const col = this.ctx.world?.collision || this.ctx.collision;
    if (!this._ownEdges || this._ownEdges.col !== col) { this._ownEdges = createEdges(col); this._ownEdges.col = col; }
    return this._ownEdges;
  },
  _chest(out) { return out.set(this.pos.x, this.pos.y + CHEST * this.scale, this.pos.z); },
  // which edge his chest is at, and whether a press of jump would take him out
  _readEdge(w) {
    const s = this.scale, E = this._edges(), e = E.at(this._chest(_at), this._edge || (this._edge = { d: 0, n: new THREE.Vector3(), body: null }));
    this.swimEdge = null; this.swimHop = false; this._upD = Infinity;
    if (!e.body) return e;
    this._upD = e.d < AT_TOP * s ? E.along(_at, UP, AT_TOP * s) : Infinity;
    if (this._upD <= AT_TOP * s) { this.swimEdge = 'top'; this.swimHop = true; }
    else if (e.n.y < -0.5) { if (e.d < AT_UNDER * s) this.swimEdge = 'under'; }
    else if (e.d < AT_SIDE * s) {
      this.swimEdge = 'side';
      const out = w && w.mag > 0.2 ? (w.x * e.n.x + w.z * e.n.z) / (Math.hypot(e.n.x, e.n.z) || 1) : null;
      this.swimHop = out === null ? e.n.y > -0.1 : out > 0.15; // steering back into the water, or under a bulge of it, he only rises
    }
    return e;
  },

  // ---------- entering and leaving (called before the state step, every substep) ----------
  _waterUpdate(input, w, t) {
    if (this._flowY) { if (this.state === 'swim' && !this.grounded) this.vel.y -= this._flowY; this._flowY = 0; }
    const W = this._waterQuery(), s = this.scale;
    this.waterSurface = W && W.mode === 'pool' ? W.surfaceY : null;
    this._setWaterPublic(W);
    if (this.state !== 'swim') { this.swimEdge = null; this.swimHop = false; }
    if (this.climb || this.held) return W;
    if (this.state !== 'swim' && !W) { this._leaving = null; return W; }
    if (W?.mode === 'pool' && this.suit?.def.noSwim) { if (this.state === 'swim') this._exitSwim(input); return W; } // W3-10 Anchor: heavy, walks the floor of pools instead of swimming
    const E = this._edges(); E.gather(this._chest(_at), 1.6 * s);
    const e = E.at(_at, _edge), wet = E.near.length ? e.d : W ? this._plainDepth(W) : -9;
    if (this.state === 'swim') {
      this._swamAt = this.time;
      if (wet < 0 && this._dash) this._burst_(this._wq, t);
      else if (wet < -0.05 * s && this._poured) this._pourOut(t);
      else if (wet < -LEFT * s) this._exitSwim(input);
      else if (W) this._swimKind(W);
      return W;
    }
    // he hopped or dropped out: the same water does not take him back before he is clear of it, other water does at once
    const L = this._leaving;
    if (L && (wet <= 0 || this.time > L.until || (L.up && this.vel.y - (W?.vel.y || 0) <= 0) || (e.body && e.body !== L.body && E.near.length > 1))) this._leaving = null;
    if (!W || this._leaving || wet <= ENTER * s) return W;
    if (W.mode === 'pool' && this.vel.y > 2 && W.depth <= 1.7 * s && W.exitNormal.y > 0.5) return W; // jumping up through the surface
    if (this.time - (this._swamAt ?? -9) < 0.1 && this.state === 'fall' && !this._dropped) this._resumeSwim(W); // his gravity turned while he swam
    else this._enterSwim(W, t);
    return W;
  },
  _plainDepth(W) { return W.mode === 'blob' ? W.dist : W.depth - CHEST * this.scale; },
  _swimKind(W) {
    if (W.mode === 'blob') { if (this.swimSub !== 'blob') { this.swimSub = 'blob'; this._plunge = this._floatUp = false; } }
    else if (this.swimSub === 'blob') this.swimSub = W.depth > 1.6 * this.scale ? 'under' : 'surface';
  },
  _setWaterPublic(W) {
    if (!W) { this.water = null; return; }
    const o = this.water || (this.water = {});
    o.mode = W.mode; o.depth = W.depth; o.surfaceY = W.mode === 'pool' ? W.surfaceY : undefined; o.exitNormal = W.exitNormal; o.inside = W.inside;
    const c = W.collider, b = c?.owner?.cfg?.chain ? null : c; o.size = b && b.maxY !== undefined ? Math.max(b.maxX - b.minX, b.maxY - b.minY, b.maxZ - b.minZ) / 2 : Infinity; // half its longest side
    o.air = this.airMax ? this.airLeft : null;
  },
  _refreshAir() { // what a swim gives back: his jumps, dive and spins in the air
    this.airJumpsLeft = this._t.airJumps; this.diveUsed = false; this.airSpinUsed = false; this._airSpun = this._airRolled = false; this.airBase.set(0, 0, 0);
  },
  _resumeSwim(W) {
    this.swimSub = W.mode === 'blob' ? 'blob' : W.depth > 1.6 * this.scale ? 'under' : 'surface';
    this._carry(W, true); this.setState('swim'); this._refreshAir();
  },
  _enterSwim(W, t) {
    const s = this.scale, v = this.vel.sub(W.vel), impact = Math.max(0, -v.y);
    const dolphin = this.time - (this._breachAt ?? -9) < t.dolphinWindow && (v.y < 0 || W.mode === 'blob');
    const plunge = W.mode === 'pool' && (this.state === 'pound' || this.state === 'poundLand');
    if (plunge) v.set(0, -t.plungeVel, 0);
    else if (dolphin) v.multiplyScalar(t.dolphinKeep);
    else { v.x *= 0.6; v.z *= 0.6; v.y *= W.mode === 'blob' ? 0.6 : 0.25; }
    v.add(W.vel); this._carry(W, true); this._plunge = plunge;
    this.swimSub = W.mode === 'blob' ? 'blob' : plunge || dolphin || W.depth > 1.6 * s ? 'under' : 'surface';
    this.setState('swim'); this.controlLock = 0; this.poundPhase = 0; this._refreshAir();
    this._floatUp = W.mode === 'pool' && impact > 1; // fell in: he comes back up by himself
    this._swimIdleT = 0; this._strokeT = 0; this._glideT = 0; this._dropped = false; this._poured = false; if (dolphin) this._dashCd = 0; // from ball to ball without a wait
    // Water.update owns boundary particles. Keep move-specific audio here.
    this._audio('splash', { volume: clamp(0.4 + impact / 20, 0.3, 1), pitch: dolphin ? 1.2 : 1 });
    if (plunge) this._move_('plunge'); else if (dolphin) this._move_('dolphin');
  },
  _endSwim() { this._dash = null; this.swimSub = null; this.swimEdge = null; this.swimHop = false; this._poured = false; this._plunge = false; },
  _exitSwim() {
    this._endSwim();
    this.setState(this.grounded ? 'run' : 'fall');
  },
  _leave(W, up) { // into the air on purpose
    this._endSwim(); this.bufferT = 0; this.coyoteT = 1; this.grounded = false; this.airSpinUsed = false; this.diveUsed = false; this._swamAt = -9;
    this.airBase.set(W?.vel.x || 0, 0, W?.vel.z || 0); // his steering in the air counts from the water he left
    this._leaving = { body: this._edge?.body || null, until: this.time + 0.6, up };
  },
  // a hop: an ordinary jump, the way he steers
  _hopOut(t, w, W, e) {
    const side = this.swimEdge === 'side', v = this.vel, top = this.pos.y + CHEST * this.scale + Math.min(this._upD, AT_TOP * this.scale);
    v.sub(W.vel);
    if (w.mag > 0.2) { const k = Math.max(t.swimSpeed * Math.min(1, w.mag), v.x * w.x + v.z * w.z); v.x = w.x * k; v.z = w.z * k; this.yaw = Math.atan2(w.x, w.z); }
    else if (side) { const k = -0.4 / (Math.hypot(e.n.x, e.n.z) || 1); v.x = e.n.x * k; v.z = e.n.z * k; } // straight up, and back down into it
    v.y = t.swimExitVy; this._armCut();
    const boost = this._waterLedgeBoost(t, w, side ? this.pos.y + CHEST * this.scale : top);
    if (boost > 0) { v.y = boost; this.jumpCutDone = true; }
    v.x += W.vel.x; v.z += W.vel.z; v.y += Math.max(0, W.vel.y);
    this._leave(W, true); this.setState('jump'); this._basicMove('waterJump');
    this._audio('splash', { pitch: 1.2, volume: 0.6 }); this._audio('jump');
    this.model?.squash?.(1.25);
  },
  // let go of an underside
  _dropOut(W) {
    this.vel.set(W.vel.x, W.vel.y - 2, W.vel.z); this._leave(W, false); this._dropped = true; this.setState('fall');
    this._audio('splash', { pitch: 1.4, volume: 0.3 });
  },
  // the water runs out through a side or an open end, and takes him along
  _pourOut() {
    const W = this._wq; this.vel.add(W.current); this._leave(W, false); this._dropped = true; this.setState('fall');
    this._audio('splash', { pitch: 1.2, volume: 0.5 });
  },
  // a dash through an edge: on the way he was going, at the same speed. Level, he still rises a little, so that he can reach the next water
  _burst_(W, t) {
    const D = this._dash, sp = Math.max(t.swimSpeed, D.sp || t.swimDash), y = D.y;
    const vy = y > 0.35 ? Math.min(t.breachVy, y * sp * t.breachVy / 9) : y > 0 ? sp * 0.7 : y > -0.35 ? sp * (0.7 + 3 * y) : y * sp;
    this.vel.set(D.x * sp + W.vel.x, vy + W.vel.y, D.z * sp + W.vel.z);
    const pool = W.mode === 'pool', up = y > 0.35;
    this._leave(W, vy > 0); this.jumpCutDone = true;
    const more = Math.max(0, sp - t.runSpeed); this.airBase.x += D.x * more; this.airBase.z += D.z * more; // he keeps the speed of the dash in the air this._breachAt = this.time;
    if (Math.hypot(D.x, D.z) > 0.1) this.yaw = Math.atan2(D.x, D.z);
    this.setState('jump3');
    this._audio('splash', { pitch: up ? 0.9 : 1.1, volume: up ? 0.9 : 0.8 }); this._audio('jump2', { pitch: up ? 1.15 : 1.2 });
    this.model?.squash?.(1.3);
    if (pool) this._move_('breach'); else this._move_('blobLeap');
  },

  // ---------- swimming ----------
  _swimStep(dt, input, w, t) {
    const W = this._wq, s = this.scale, pool = W.mode === 'pool', jump = !!input.jump?.held, sink = !!input.crouch?.held;
    this._strokeT -= dt; if (this._dashCd > 0) this._dashCd -= dt; if (this._glideT > 0) this._glideT -= dt;
    this._carry(W);
    const e = this._readEdge(w), v = this.vel, bv = W.vel, top = this.swimEdge === 'top';
    if (pool) {
      if (this.swimSub === 'under' && top && v.y - bv.y > -0.5 && !sink && !this._dash) this.swimSub = 'surface'; // his head is as good as out
      else if (this.swimSub === 'surface' && (sink || W.depth > 1.6 * s)) {
        if (sink && W.depth < 1.6 * s) { this._audio('splash', { pitch: 1.4, volume: 0.3 }); this._burst('splash', _b.set(this.pos.x, W.surfaceY, this.pos.z), { count: 5, speed: 1.5 }); }
        this.swimSub = 'under';
      }
    }
    if ((top && this.vel.y >= W.vel.y) || this._dash || jump || (sink && !this._plunge)) this._floatUp = false; // back up, or he has chosen his own depth
    if (this._dash) { this._dashStep(dt, input, w, t); this._current(W); return; }
    // a new press
    if (input.jump?.pressed || this.bufferT > 0) {
      if (this.swimHop && this.moveEnabled('waterJump')) { this._hopOut(t, w, W, e); return; }
      this.bufferT = 0; // a press down here never turns into a hop once he surfaces
      if (this._strokeT <= 0) { // the look and sound of a stroke; the lift comes from holding jump
        this._strokeT = t.swimStrokeCd; this.model?.stroke?.(); this._audio('splash', { pitch: 1.6, volume: 0.25 });
        this._burst('bubble', _b.set(this.pos.x, this.pos.y + 0.8 * s, this.pos.z), { count: 4, speed: 1, size: 0.15 });
      }
    }
    if (input.crouch?.pressed && this.swimEdge === 'under' && !this.grounded) { this._dropOut(W); return; }
    // along
    const cruise = t.swimSpeed * (this._glideT > 0 && w.mag > 0 ? t.swimGlide : 1);
    const ex = bv.x + w.x * cruise * w.mag - v.x, ez = bv.z + w.z * cruise * w.mag - v.z, el = Math.hypot(ex, ez), step = (w.mag > 0 ? t.swimAccel : t.swimStop) * dt;
    if (el <= step) { v.x += ex; v.z += ez; } else { v.x += ex / el * step; v.z += ez / el * step; }
    if (w.mag > 0) this._faceToward(w.x, w.z, t.swimTurn * dt);
    // up and down, in the water
    const idle = w.mag === 0 && !jump && !sink; let vy = v.y - bv.y, bob = 0;
    if (this._plunge && vy < -1 && !jump) vy = approach(vy, 0, 24 * dt); // deep plunge: 12 m/s, decays over ~3 m
    else if (jump !== sink) vy = approach(vy, jump ? t.swimRise : -t.swimDescend, 20 * dt);
    else if (this._floatUp) vy = approach(vy, t.swimBuoyancy, (vy < -t.swimSink ? 26 : 6) * dt);
    else if (top && e.n.y > 0.8 && !sink) { // he floats at the top, and goes up and down with it
      bob = Math.sin(this.time * BOB_RATE) * t.swimBob * s;
      vy = approach(vy, clamp((this._upD - FLOAT * s + bob) * 6, -3, 3), 25 * dt);
    } else { bob = this._bobVel(dt, idle, vy, t); vy = approach(vy, bob, (bob ? 5 : 20) * dt); }
    if (vy >= -1) this._plunge = false;
    v.y = vy + bv.y;
    this._keepIn(dt, W, e, jump !== sink || this._floatUp, w, sink && !jump);
    if (pool) this.swimPitch = 0; else this.swimPitch = Math.atan2(jump !== sink ? v.y - bv.y : 0, Math.hypot(v.x - bv.x, v.z - bv.z) || 1e-3);
    const under = this.swimSub !== 'surface';
    if (under && (this._bubbleT -= dt) <= 0) { this._bubbleT = 0.5; this._burst('bubble', _b.set(this.pos.x, this.pos.y + 1.4 * s, this.pos.z), { count: 1, speed: 0.6, size: 0.1 }); }
    this._current(W, this._flow);
    this._airMeter(dt, pool ? under : e.d > 1.0 * s, t);
  },
  // The water's own movement is part of his speed: when it changes, his changes with it.
  _carry(W, fresh) {
    const c = this._carried || (this._carried = new THREE.Vector3()), body = W.collider?.owner || W.collider;
    if (!fresh && body === this._carrier) { this.vel.x += W.vel.x - c.x; this.vel.y += W.vel.y - c.y; this.vel.z += W.vel.z - c.z; }
    c.copy(W.vel); this._carrier = body;
  },
  // Steady swimming stays in the water. He is stopped where he would be a moment from now, which slows him gently, follows a round
  // edge and holds in a corner. Swimming level he keeps his height along a side; going up or down he slides along the shape.
  // With the move 'swimHold' off he goes out through a side or an underside when he is steered there, and falls. The top still holds him.
  _keepIn(dt, W, e, climbing, w, sink) {
    const s = this.scale, hold = HOLD * s, E = this._edges(), v = this.vel, cur = W.current;
    this._poured = false; (this._flow || (this._flow = new THREE.Vector3())).copy(cur);
    if (!e.body) return;
    const u = _u.copy(v).sub(W.vel).add(cur), ease = Math.max(EASE, dt);
    if (e.d - u.length() * ease > hold) return;
    if (e.n.y < 0.5 && cur.x * e.n.x + cur.y * e.n.y + cur.z * e.n.z > 1) { this._poured = true; return; }
    if (e.n.y < 0.85 && !this.moveEnabled('swimHold') && (w.x * e.n.x + w.z * e.n.z > 0.2 * Math.hypot(e.n.x, e.n.z) || (sink && e.n.y < -0.3))) { this._poured = !this._footing(this._chest(_at), e); return; }
    let asked = false;
    for (let i = 0; i < 6; i++) {
      E.at(this._chest(_at).addScaledVector(u, ease), _edge);
      const short = Math.min(0.4 * s, hold - _edge.d), n = _edge.n; if (!(short > 1e-3)) break;
      const flat = Math.hypot(n.x, n.z);
      if (!asked && Math.abs(n.y) < 0.5 && u.x * n.x + u.z * n.z > 0) { asked = true; if (this._footing(_at, _edge)) return; }
      if (!climbing && flat > 0.3 && Math.abs(e.n.y) < 0.6) {
        const into = (u.x * n.x + u.z * n.z) / flat, off = Math.min(into, short / (flat * ease));
        if (off > 1e-3) { u.x -= n.x / flat * off; u.z -= n.z / flat * off; continue; }
      }
      u.addScaledVector(n, -short / ease);
    }
    if (this._flow.lengthSq()) this._flow.copy(u).sub(v).add(W.vel); // in a current the edge bends the current, and his own speed stays his own
    else v.copy(u).add(W.vel);
  },
  // ground to walk on beyond a side of the water: he may swim out to it
  _footing(at, e) {
    const world = this.ctx.world; if (!world?.groundAt) return false;
    const s = this.scale, k = (Math.max(0, e.d) + this.radius) / (Math.hypot(e.n.x, e.n.z) || 1);
    try { const g = world.groundAt(at.x + e.n.x * k, at.z + e.n.z * k, this.pos.y + 0.3 * s, 0.9 * s); return !!g && Math.abs(g.y - this.pos.y) < 0.6 * s; } catch (err) { return false; }
  },
  // Vertical speed of a swimmer who is keeping still: a slow bob around the depth where he came to rest. `vy` is his speed in the water.
  _bobVel(dt, idle, vy, t) {
    if (!idle) { this._swimIdleT = 0; return 0; }
    if (!this._swimIdleT && Math.abs(vy) > 0.05) return 0; // still gliding to a stop
    this._swimIdleT = (this._swimIdleT || 0) + dt;
    return Math.sin(this._swimIdleT * BOB_RATE) * t.swimBob * BOB_RATE * this.scale * (Math.floor(this._swimIdleT * BOB_RATE / Math.PI) ? 1 : 0.5); // the first half swing is half as big, so the bob is centred on that depth
  },
  // currents push the swimmer (the Water stream leaves this to us: handlesWaterFlow); the water's own speed is in his already
  // Up and down it is lent to his speed for this step: as an outside push it would count as a wind and keep building up.
  _current(W, flow = W.current) { this.ext.x += flow.x; this.ext.z += flow.z; this.vel.y += this._flowY = flow.y; },
  // At the surface next to a wall whose top is a reachable ledge: jump high enough to clear it, nudged toward it.
  _waterLedgeBoost(t, w, surfY) {
    const world = this.ctx.world; if (!world?.raycast || surfY == null) return 0;
    let dx, dz;
    if (w.mag > 0.2) { dx = w.x; dz = w.z; } else { dx = Math.sin(this.yaw); dz = Math.cos(this.yaw); }
    const reach = this.radius + t.waterWallReach * this.scale;
    let hit = null;
    for (const oy of [-0.25, 0.3]) {
      try { hit = world.raycast(_c.set(this.pos.x, surfY + oy, this.pos.z), _b.set(dx, 0, dz), reach, MASK.SOLID); } catch (e) { hit = null; }
      if (hit) break;
    }
    if (!hit || (hit.normal && hit.normal.y > 0.6)) return 0;
    let g = null;
    try { g = world.groundAt(hit.point.x + dx * 0.45, hit.point.z + dz * 0.45, surfY + t.waterLedgeMax + 0.05, t.waterLedgeMax + 1); } catch (e) { g = null; }
    if (!g || g.y < surfY - 0.2 || g.y > surfY + t.waterLedgeMax) return 0;
    const rise = g.y - this.pos.y + 0.45 * this.scale;
    if (rise <= 0) return 0;
    const vy = Math.min(19, Math.sqrt(2 * t.gravityUp * rise));
    if (vy <= t.swimExitVy) return 0;
    this.yaw = Math.atan2(dx, dz);
    this.vel.x = dx * 3.2; this.vel.z = dz * 3.2;
    this.controlLock = Math.max(this.controlLock, 0.12);
    return vy;
  },

  // ---------- dash ----------
  _swimDash(t) {
    if (this._dashCd > 0 || this._dash || !this.moveEnabled('swimDash')) return false;
    const inp = this._lastInput || {}, w = inp.move ? this._wish(inp) : this._w, s = this.scale, W = this._wq, rx = this.vel.x - W.vel.x, ry = this.vel.y - W.vel.y, rz = this.vel.z - W.vel.z, sp = Math.hypot(rx, ry, rz);
    const way = (inp.jump?.held ? 1 : 0) - (inp.crouch?.held ? 1 : 0), D = this._dash = { t: 0, x: 0, y: 0, z: 0, sp: t.swimDash };
    if (w.mag > 0.2) { D.y = way * 0.75; const k = Math.sqrt(1 - D.y * D.y); D.x = w.x * k; D.z = w.z * k; }
    else if (way) D.y = way;
    else if (sp > 1.5) { D.x = rx / sp; D.y = ry / sp; D.z = rz / sp; }
    else { D.x = Math.sin(this.yaw); D.z = Math.cos(this.yaw); }
    this._dashCd = t.swimDashCd; this._diveHits.clear(); this._swimIdleT = 0;
    if (Math.hypot(D.x, D.z) > 0.1) this.yaw = Math.atan2(D.x, D.z);
    this._audio('whoosh', { pitch: 0.8, volume: 0.7 });
    if (this.swimEdge === 'top') { this._burst('splash', _b.set(this.pos.x, this.pos.y + CHEST * s + Math.min(this._upD, 1), this.pos.z), { count: 8, speed: 2.5 }); this._audio('splash', { pitch: 1.5, volume: 0.35 }); }
    this._burst('bubble', _b.set(this.pos.x, this.pos.y + 0.8 * s, this.pos.z), { count: 10, speed: 2.5, size: 0.18 });
    this.model?.squash?.(1.2);
    this._move_('swimDash');
    return true;
  },
  _dashStep(dt, input, w, t) {
    const D = this._dash, W = this._wq; D.t += dt;
    const way = (input.jump?.held ? 1 : 0) - (input.crouch?.held ? 1 : 0), turn = t.swimDashTurn * dt;
    let hl = Math.hypot(D.x, D.z), a = hl > 0.05 ? Math.atan2(D.x, D.z) : this.yaw;
    if (w.mag > 0.2) a = hl > 0.05 ? angleApproach(a, Math.atan2(w.x, w.z), turn) : Math.atan2(w.x, w.z);
    if (way || w.mag > 0.2) D.y = Math.sin(approach(Math.asin(clamp(D.y, -1, 1)), way ? way * (w.mag > 0.2 ? 0.85 : 1.5) : 0, turn)); // steered: up, down, or back to level
    hl = Math.sqrt(Math.max(0, 1 - D.y * D.y)); D.x = Math.sin(a) * hl; D.z = Math.cos(a) * hl;
    const end = t.swimSpeed * t.swimGlide;
    const sp = D.sp = D.t > t.swimDashTime ? t.swimDash + (end - t.swimDash) * Math.min(1, (D.t - t.swimDashTime) / t.swimDashEase) : t.swimDash;
    this.vel.set(D.x * sp + W.vel.x, D.y * sp + W.vel.y, D.z * sp + W.vel.z);
    // along the top of the water he skims, he does not leave it
    if (this.swimEdge === 'top' && Math.abs(D.y) < 0.2 && this._edge.n.y > 0.8) this.vel.y = clamp((this._upD - FLOAT * this.scale) * 8, -3, 3) + W.vel.y;
    if (hl > 0.1) this.yaw = a;
    this.swimPitch = Math.asin(clamp(D.y, -1, 1));
    this._diveHitCheck('dash');
    if ((this._bubbleT -= dt) <= 0) { this._bubbleT = 0.05; this._burst('bubble', _b.set(this.pos.x, this.pos.y + 0.8 * this.scale, this.pos.z), { count: 2, speed: 0.5, size: 0.12 }); }
    if (D.t > t.swimDashTime + t.swimDashEase) { this._dash = null; this._glideT = t.swimGlideTime; }
  },

  // ---------- optional air meter ----------
  _airMeter(dt, under, t) {
    if (!this.airMax) return;
    if (!under) { if (this.airLeft < this.airMax) { this.airLeft = this.airMax; this._emit('playerAir', { seconds: this.airLeft, max: this.airMax }); } this._airHurtT = 0; return; }
    const prev = Math.ceil(this.airLeft);
    this.airLeft = Math.max(0, this.airLeft - dt);
    const now = Math.ceil(this.airLeft);
    if (now !== prev) { this._emit('playerAir', { seconds: now, max: this.airMax }); if (now <= 8 && now > 0) this._audio('ui', { pitch: 1.6, volume: 0.35 }); }
    if (this.airLeft <= 0) { this._airHurtT = (this._airHurtT || 0) - dt; if (this._airHurtT <= 0) { this._airHurtT = 3; this.hurt(1, { knockback: false, reason: 'drown' }); } }
  },
  refillAir(seconds) { if (this.airMax) { this.airLeft = Math.min(this.airMax, this.airLeft + (seconds ?? this.airMax)); this._emit('playerAir', { seconds: Math.ceil(this.airLeft), max: this.airMax }); } },
};
export { waterGeom };
