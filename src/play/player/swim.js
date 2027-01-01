// V1-03 Feel stream owns. Swimming (feel.md section 7, PLAN3 3.4) against the Water stream's contract (CONTRACTS3 section 5).
// Installed on PlayerController.prototype. State stays 'swim' for every water mode; player.swimSub tells which:
//   'surface' : pool surface swim (bob, hop out with the ledge boost, crouch dives under, attack = surface spin)
//   'under'   : pool underwater (hold jump = rise, hold crouch = descend, the same speed and glide both ways; let go = bob in place;
//               after falling in he floats back up by himself, until he dives or dashes)
//   'blob'    : floating water body, free 3D (move keys follow the camera incl. pitch, jump up / crouch down, no gravity,
//               carried by the body's velocity; leaving it outward faster than 3 m/s or jump within 1.2 m of the boundary =
//               exit leap along the boundary normal at 16 m/s, 19 m/s from a dash)
// Plus: swim dash (unarmed attack: 12 m/s along the 3D heading for 21 f, kind 'dash' hits), breach jump (crossing the pool
// surface upward >= 6 m/s leaves with vy 15), dolphin chain (re-entering head-first within 1 s keeps 80 % speed), deep plunge
// (ground pound into a pool enters at 12 m/s), currents (water current added as external velocity) and an optional air meter
// (level.ext.player.air = 30 | 60 seconds; events 'playerAir' {seconds, max}).
// Public: player.water = { mode:'pool'|'blob', depth, surfaceY?, exitNormal?, inside, air (s left or null) } | null.
// Water data comes from ctx.water.sample() when the Water stream provides exitNormal / current / vel; otherwise it is derived
// from the water collider here (box, cylinder, sphere shape3), so blobs work with any implementation that flags waterMode 'blob'.
import * as THREE from 'three';
import { clamp, approach, angleApproach } from '../../core/math.js';
import { MASK } from '../../core/constants.js';

const BOB_RATE = 3; // rad/s, at the surface and below it

const _b = new THREE.Vector3(), _c = new THREE.Vector3(), _q = [0, 0], _l = [0, 0];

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
  // decide entering / leaving water this substep (called before the state step)
  _waterUpdate(input, w, t) {
    const W = this._waterQuery();
    this.waterSurface = W && W.mode === 'pool' ? W.surfaceY : null;
    const s = this.scale;
    if (this.climb) { this._setWaterPublic(W); return W; }
    // A manual leap starts just inside the shell. Let it clear that
    // body, but admit another blob immediately, even on the same tick.
    const source=W?.collider?.original || W?.collider;
    if(!W || W.mode!=='blob' || source!==this._leavingBlob || this.time>=this._clearBy ||
       (this.vel.x-W.vel.x)*W.exitNormal.x+(this.vel.y-W.vel.y)*W.exitNormal.y+(this.vel.z-W.vel.z)*W.exitNormal.z<=0)this._leavingBlob=null;
    if (W && W.mode === 'blob') {
      if (this.state !== 'swim' && !this._leavingBlob && W.dist > 0.12 * s && !this.held) this._enterSwim(W, t);
      else if(this.state==='swim' && this.swimSub!=='blob'){
        this.swimSub='blob';this._plunge=false;
      }else if(this.state==='swim' && W.dist<-.05)this._exitBlob(W,t,false);
    } else if (W && this.suit?.def.noSwim) { // W3-10 Anchor: heavy, walks the floor of pools instead of swimming
      if (this.state === 'swim') this._exitSwim(input);
    } else {
      if (this.state==='swim' && this.swimSub==='blob'){
        if(W && W.depth>.55*s)this.swimSub=W.depth>1.6*s?'under':'surface';
        else this._exitBlob(this._lastBlob,t,false);
      }
      else {
        const depth = W ? W.depth : -1;
        if (this.state !== 'swim' && W && depth > 0.95 * s && (this.vel.y <= 2 || depth > 1.7 * s)) this._enterSwim(W, t);
        else if (this.state === 'swim' && W && this.swimSub === 'under' && this.vel.y >= t.breachSpeed && depth < 1.2 * s) this._breach(W, t);
        else if (this.state === 'swim' && (!W || depth < 0.55 * s)) this._exitSwim(input);
      }
    }
    if(W?.mode==='blob'){
      const last=this._lastBlob ||= {exitNormal:new THREE.Vector3(),vel:new THREE.Vector3()};
      last.exitNormal.copy(W.exitNormal);last.vel.copy(W.vel);last.collider=source;
    }
    this._setWaterPublic(W);
    return W;
  },
  _setWaterPublic(W) {
    if (!W) { this.water = null; return; }
    const o = this.water || (this.water = {});
    o.mode = W.mode; o.depth = W.depth; o.surfaceY = W.mode === 'pool' ? W.surfaceY : undefined; o.exitNormal = W.exitNormal; o.inside = W.inside;
    o.air = this.airMax ? this.airLeft : null;
  },
  _enterSwim(W, t) {
    const impact = Math.max(0, -this.vel.y), s = this.scale;
    const dolphin = this.time - (this._breachAt ?? -9) < t.dolphinWindow && this.vel.y < 0;
    const plunge = this.state === 'pound' || this.state === 'poundLand';
    if (W.mode === 'blob') {
      const k = t.blobEntryKeep; // relative to the body's own velocity
      this.vel.sub(W.vel).multiplyScalar(k).add(W.vel);
      this.swimSub = 'blob';
    } else if (plunge) {
      this.vel.set(0, -t.plungeVel, 0); this.swimSub = 'under'; this._plunge = true;
    } else if (dolphin) {
      this.vel.multiplyScalar(t.dolphinKeep); this.swimSub = 'under';
    } else {
      this.vel.y *= 0.25; this.vel.x *= 0.6; this.vel.z *= 0.6;
      this.swimSub = W.depth > 1.6 * s ? 'under' : 'surface';
    }
    this.setState('swim'); this.controlLock = 0; this.poundPhase = 0;
    this.airJumpsLeft = this._t.airJumps; this.diveUsed = false; this.airSpinUsed = false; this._airSpun = this._airRolled = false; this.airBase.set(0, 0, 0);
    this._floatUp = W.mode === 'pool' && impact > 1; // fell in: he comes back up by himself
    this._swimIdleT = 0; this._strokeT = 0;
    // Water.update owns boundary particles. Keep move-specific audio here.
    if (impact < 3.5 && !plunge && !dolphin) this._audio('water_slip', { volume: 0.75 }); else this._audio('water_in', { volume: clamp(0.5 + impact / 24, 0.5, 1.1), pitch: dolphin ? 1.15 : plunge ? 0.85 : 1.06 - Math.min(0.14, impact / 120) }); // walked in, or fell in: the harder, the deeper it sounds
    if (plunge) this._move_('plunge'); else if (dolphin) this._move_('dolphin');
  },
  _exitSwim(input) {
    this._dash = null; this.swimSub = null;
    this.setState(this.grounded ? 'run' : 'fall');
  },
  _breach(W, t) {
    const hs = Math.hypot(this.vel.x, this.vel.z), keep = Math.min(hs, 9);
    if (hs > 1e-3) { this.vel.x *= keep / hs; this.vel.z *= keep / hs; }
    this.vel.y = t.breachVy; this.jumpCutDone = true; this.coyoteT = 1; this.grounded = false;
    this._dash = null; this.swimSub = null; this._breachAt = this.time;
    this.airSpinUsed = false; this.diveUsed = false;
    this.setState('jump3');
    this._audio('water_out', { pitch: 0.92, volume: 1 }); this._audio('jump2', { pitch: 1.15 });
    this.model?.squash?.(1.3);
    this._move_('breach');
  },
  _exitBlob(W, t, forced) {
    const n = W?.exitNormal || _b.set(0, 1, 0), bv = W?.vel || _c.set(0, 0, 0);
    const rel = (this.vel.x - bv.x) * n.x + (this.vel.y - bv.y) * n.y + (this.vel.z - bv.z) * n.z;
    const dashing = !!this._dash;
    this._dash = null; this.swimSub = null;
    if (forced || rel > t.blobExitMin) {
      const sp = dashing ? t.blobExitDash : t.blobExitSpeed;
      this.vel.set(n.x * sp + bv.x, n.y * sp + bv.y, n.z * sp + bv.z);
      // Lift a sideways exit without kicking a downward swimmer back in.
      if(n.y > -.35 && n.y < .35){
        const lift=1-Math.abs(n.y)/.35;
        this.vel.y+=sp*.35*lift;
      }
      if(forced){this._leavingBlob=W.collider?.original||W.collider;this._clearBy=this.time+Math.min(.5,.1+W.dist/sp*2)}
      this.jumpCutDone = true; this.coyoteT = 1; this.grounded = false; this.airSpinUsed = false; this.diveUsed = false;
      const hs = Math.hypot(this.vel.x, this.vel.z); if (hs > 1) this.yaw = Math.atan2(this.vel.x, this.vel.z);
      this.setState('jump3');
      this._audio('water_out', { volume: 0.9 }); this._audio('jump2', { pitch: 1.2 });
      this.model?.squash?.(1.3);
      this._move_('blobLeap', forced ? 'waterJump' : 'blobLeap');
    } else {
      this.setState('fall');
    }
  },

  // ---------- pool ----------
  _swimStep(dt, input, w, t) {
    if (this.swimSub === 'blob') return this._blobStep(dt, input, w, t);
    const W = this._wq, s = this.scale, surfY = W?.surfaceY ?? this.pos.y + 1;
    const depth = surfY - this.pos.y;
    this._strokeT -= dt; if (this._dashCd > 0) this._dashCd -= dt;
    // His head is as good as out: he floats at the surface, and the next jump hops out.
    if (this.swimSub === 'under' && depth <= 1.35 * s && this.vel.y > -0.5 && this.vel.y < t.breachSpeed && !input.crouch?.held && !this._dash) this.swimSub = 'surface';
    if (this.swimSub === 'surface' && (depth > 1.6 * s)) this.swimSub = 'under';
    const surface = this.swimSub === 'surface';
    if ((surface && this.vel.y >= 0) || this._dash || (input.crouch?.held && !this._plunge)) this._floatUp = false; // back up, or he has chosen his own depth
    if (this._dash) { this._dashStep(dt, input, w, t); this._current(W, dt); return; }
    // horizontal
    this._accelH(dt, w, t.swimSpeed, t.swimAccel, 6, t.swimAccel);
    if (w.mag > 0) this._faceToward(w.x, w.z, t.swimTurn * dt);
    const jp = input.jump?.pressed || this.bufferT > 0;
    if (surface) {
      if (jp && this.moveEnabled('waterJump')) { this._hopOut(t, w, surfY); return; }
      if (input.crouch?.held) { this.swimSub = 'under'; this.vel.y = -t.swimDescend; this._audio('water_duck', { volume: 0.8 }); this._burst('splash', _b.set(this.pos.x, surfY, this.pos.z), { count: 5, speed: 1.5 }); }
      else if (this.vel.y <= 1.5) {
        const target = surfY - 1.05 * s + Math.sin(this.time * BOB_RATE) * t.swimBob * s;
        this.vel.y = approach(this.vel.y, clamp((target - this.pos.y) * 6, -3, 3), 25 * dt);
      } else { this.vel.y -= t.swimGravity * dt; }
    } else {
      const idle = w.mag === 0 && !input.jump?.held && !input.crouch?.held;
      if (jp) {
        this.bufferT = 0; // a press down here never turns into a hop once he surfaces
        if (this._strokeT <= 0) { // the look and sound of a stroke; the lift comes from holding jump
          this._strokeT = t.swimStrokeCd;
          this.model?.stroke?.();
          this._audio('water_stroke', { volume: 0.85 });
          this._burst('bubble', _b.set(this.pos.x, this.pos.y + 0.8 * s, this.pos.z), { count: 4, speed: 1, size: 0.15 });
        }
      }
      if (this._plunge && this.vel.y < -1) {
        this.vel.y = approach(this.vel.y, 0, 24 * dt); // deep plunge: 12 m/s, decays over ~3 m
      } else if (input.crouch?.held) this.vel.y = approach(this.vel.y, -t.swimDescend, 20 * dt);
      else if (input.jump?.held) this.vel.y = approach(this.vel.y, t.swimRise, 20 * dt);
      else if (this._floatUp) this.vel.y = approach(this.vel.y, t.swimBuoyancy, 6 * dt);
      else this.vel.y = approach(this.vel.y, this._bobVel(dt, idle, this.vel.y, t), 5 * dt);
      if (this.vel.y >= -1) this._plunge = false;
      if (this.vel.y < -t.swimSink && !this._plunge && !input.crouch?.held) this.vel.y = approach(this.vel.y, -t.swimSink, 20 * dt);
      if (this.vel.y > t.swimSink && !input.jump?.held) this.vel.y = approach(this.vel.y, t.swimSink, 20 * dt);
      if (this.vel.y > 0 && this.vel.y < t.breachSpeed) this.vel.y = Math.min(this.vel.y, Math.max(1.5, (depth - 1.15 * s) * 6)); // ease up to the surface, don't pop out
      this._bubbleT -= dt;
      if (this._bubbleT <= 0) { this._bubbleT = 0.5; this._burst('bubble', _b.set(this.pos.x, this.pos.y + 1.4 * s, this.pos.z), { count: 1, speed: 0.6, size: 0.1 }); }
    }
    this._current(W, dt);
    this._airMeter(dt, !surface, t);
  },
  // Vertical speed of a swimmer who is keeping still: a slow bob around the depth where he came to rest. `vy` is his speed in the water.
  _bobVel(dt, idle, vy, t) {
    if (!idle) { this._swimIdleT = 0; return 0; }
    if (!this._swimIdleT && Math.abs(vy) > 0.05) return 0; // still gliding to a stop
    this._swimIdleT = (this._swimIdleT || 0) + dt;
    return Math.sin(this._swimIdleT * BOB_RATE) * t.swimBob * BOB_RATE * this.scale * (Math.floor(this._swimIdleT * BOB_RATE / Math.PI) ? 1 : 0.5); // the first half swing is half as big, so the bob is centred on that depth
  },
  // currents (and a moving pool's own velocity) push the swimmer; the Water stream leaves this to us (handlesWaterFlow)
  _current(W, dt) {
    if (!W) return;
    if (W.current.x || W.current.y || W.current.z) this.ext.add(W.current);
    if (W.mode === 'pool' && (W.vel.x || W.vel.z)) { this.ext.x += W.vel.x; this.ext.z += W.vel.z; }
  },
  _hopOut(t, w, surfY) {
    this.bufferT = 0; this.vel.y = t.swimExitVy; this._armCut(); this.coyoteT = 1;
    const boost = this._waterLedgeBoost(t, w, surfY);
    if (boost > 0) { this.vel.y = boost; this.jumpCutDone = true; }
    this.swimSub = null; this.setState('jump'); this._basicMove('waterJump');
    this._audio('water_out', { pitch: 1.08, volume: 0.8 }); this._audio('jump');
    this.model?.squash?.(1.25);
  },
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

  // ---------- dash (pool and blob) ----------
  _swimDash(t) {
    if (this._dashCd > 0 || this._dash || !this.moveEnabled('swimDash')) return false;
    const inp = this._lastInput || {}, w = this._w, s = this.scale;
    if (this.swimSub === 'surface' && !inp.crouch?.held) { // surface spin: splash ring, hits
      this._spinHits.clear(); this._spinRing(this._t); this._dashCd = 0.35;
      this._burst('splash', _b.set(this.pos.x, this.waterSurface ?? this.pos.y + 1, this.pos.z), { count: 14, speed: 3.5 });
      this._audio('water_slap', { pitch: 0.9, volume: 0.7 }); this.model?.spinOnce?.();
      return true;
    }
    let hx, hz;
    if (w.mag > 0.2) { hx = w.x; hz = w.z; } else { hx = Math.sin(this.yaw); hz = Math.cos(this.yaw); }
    let vy = 0;
    if (this.swimSub === 'blob') { const d = this._blobDir(inp, w); hx = d.x; vy = d.y; hz = d.z; if (Math.hypot(hx, vy, hz) < 0.2) { hx = Math.sin(this.yaw); hz = Math.cos(this.yaw); vy = 0; } }
    else { if (inp.jump?.held) vy = 0.75; else if (inp.crouch?.held) vy = -0.75; else { const sp = this.vel.length(); vy = sp > 1 ? clamp(this.vel.y / sp, -0.8, 0.8) : 0; } }
    const hl = Math.hypot(hx, hz), k = Math.sqrt(Math.max(0, 1 - vy * vy)) / (hl || 1);
    this._dash = { t: 0, x: hx * k, y: vy, z: hz * k };
    const L = Math.hypot(this._dash.x, this._dash.y, this._dash.z) || 1; this._dash.x /= L; this._dash.y /= L; this._dash.z /= L;
    this._dashCd = t.swimDashCd; this._diveHits.clear(); this._swimIdleT = 0;
    if (hl > 0.1) this.yaw = Math.atan2(hx, hz);
    this._audio('whoosh', { pitch: 0.8, volume: 0.7 });
    this._burst('bubble', _b.set(this.pos.x, this.pos.y + 0.8 * s, this.pos.z), { count: 10, speed: 2.5, size: 0.18 });
    this.model?.squash?.(1.2);
    this._move_('swimDash');
    return true;
  },
  _dashStep(dt, input, w, t) {
    const D = this._dash; D.t += dt;
    if (w.mag > 0.2) { // steer 1.5 rad/s horizontally
      const a = angleApproach(Math.atan2(D.x, D.z), Math.atan2(w.x, w.z), t.swimDashTurn * dt), hl = Math.hypot(D.x, D.z);
      D.x = Math.sin(a) * hl; D.z = Math.cos(a) * hl;
    }
    const base = this.swimSub === 'blob' ? this._wq?.vel : null;
    let sp = t.swimDash;
    if (D.t > t.swimDashTime) sp = t.swimDash + (t.swimSpeed - t.swimDash) * Math.min(1, (D.t - t.swimDashTime) / t.swimDashEase);
    this.vel.set(D.x * sp + (base?.x || 0), D.y * sp + (base?.y || 0), D.z * sp + (base?.z || 0));
    if (Math.hypot(D.x, D.z) > 0.1) this.yaw = Math.atan2(D.x, D.z);
    this._diveHitCheck('dash');
    if ((this._bubbleT -= dt) <= 0) { this._bubbleT = 0.05; this._burst('bubble', _b.set(this.pos.x, this.pos.y + 0.8 * this.scale, this.pos.z), { count: 2, speed: 0.5, size: 0.12 }); }
    if (D.t > t.swimDashTime + t.swimDashEase) this._dash = null;
  },

  // ---------- blob (free 3D) ----------
  _blobDir(input, w) {
    const cam = this.ctx.camera, cy = cam?.yaw ?? this.yaw, cp = cam?.pitch ?? 0.38;
    const tilt = clamp(-(cp - 0.38) * 1.1, -1.2, 1.2), m = input.move || { x: 0, z: 0 };
    const fx = Math.sin(cy) * Math.cos(tilt), fy = Math.sin(tilt), fz = Math.cos(cy) * Math.cos(tilt);
    const rx = -Math.cos(cy), rz = Math.sin(cy);
    let x = fx * (m.z || 0) + rx * (m.x || 0), y = fy * (m.z || 0), z = fz * (m.z || 0) + rz * (m.x || 0);
    if (input.jump?.held) y += 1; if (input.crouch?.held) y -= 1;
    const l = Math.hypot(x, y, z);
    const o = this._bd || (this._bd = { x: 0, y: 0, z: 0, mag: 0 });
    if (l < 0.08) { o.x = o.y = o.z = 0; o.mag = 0; return o; }
    const mag = Math.min(1, l); o.x = x / l; o.y = y / l; o.z = z / l; o.mag = mag; return o;
  },
  _blobStep(dt, input, w, t) {
    const W = this._wq; if (this._dashCd > 0) this._dashCd -= dt;
    if (!W) return;
    if (input.jump?.pressed && this.moveEnabled('waterJump') && W.dist < t.blobExitReach * this.scale) { this.bufferT = 0; this._exitBlob(W, t, true); return; }
    if (this._dash) { this._dashStep(dt, input, w, t); this._current(W, dt); return; }
    const d = this._blobDir(input, w), bv = W.vel;
    const tx = bv.x + d.x * t.blobSpeed * d.mag, bob = this._bobVel(dt, d.mag === 0, this.vel.y - bv.y, t), ty = bv.y + d.y * t.blobSpeed * d.mag + bob, tz = bv.z + d.z * t.blobSpeed * d.mag;
    const ex = tx - this.vel.x, ey = ty - this.vel.y, ez = tz - this.vel.z, el = Math.hypot(ex, ey, ez), step = t.blobAccel * dt;
    if (el <= step) this.vel.set(tx, ty, tz); else { this.vel.x += (ex / el) * step; this.vel.y += (ey / el) * step; this.vel.z += (ez / el) * step; }
    const hx = this.vel.x - bv.x, hz = this.vel.z - bv.z;
    if (Math.hypot(hx, hz) > 0.5) this._faceToward(hx, hz, t.swimTurn * dt);
    this.swimPitch = Math.atan2(this.vel.y - bv.y - bob, Math.hypot(hx, hz) || 1e-3);
    this._bubbleT -= dt;
    if (this._bubbleT <= 0) { this._bubbleT = 0.45; this._burst('bubble', _b.set(this.pos.x, this.pos.y + 1.2 * this.scale, this.pos.z), { count: 1, speed: 0.6, size: 0.1 }); }
    this._current(W, dt);
    this._airMeter(dt, W.dist > 1.0, t);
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
