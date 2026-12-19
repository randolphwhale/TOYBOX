// S1 Combat owns. Player carry state (PLAN2 3a): player.loadout.carry =
//   { item, pickUp(prop) -> bool, throw(charge 0..1, aim?) , drop(), release(), kickCheck(), findNearby() -> prop|null, step(dt) }
// Props are PhysProp entities (systems/props.js): while carried prop.carriedBy = player (no physics / contacts) and we
// position it every substep at the overhead socket (rec.carry 'overhead') or in front of the hands ('hand').
// Throw: aim ray direction while aiming, else facing + 25 deg lob (soft auto-aim toward an enemy in a 30 deg cone).
// F3: aimed throws use the aim service's ballistic solver (systems/aim.js solveBallistic) onto the crosshair point.
import * as THREE from 'three';
import { carryBob, carryOffset } from '../play/player/sockets.js';
import { solveBallistic } from './aim.js';

const _v = new THREE.Vector3(), _d = new THREE.Vector3();
// W3-feel arc assist: launch direction (into out) + speed that lands a projectile from s on point t under gravity g.
// Low arc at speed sp when reachable, else the minimum-speed (45 deg-ish) arc with speed raised up to sp * maxBoost.
function solveArc(s, t, sp, g, out, maxBoost = 1.6) {
  const dx = t.x - s.x, dz = t.z - s.z, dy = t.y - s.y, D = Math.hypot(dx, dz);
  if (D < 0.3 || !(g > 0)) return 0;
  let v = sp, v2 = v * v, disc = v2 * v2 - g * (g * D * D + 2 * dy * v2);
  if (disc < 0) { // out of range at this speed: use the cheapest arc
    const vmin2 = g * (dy + Math.hypot(dy, D));
    v = Math.min(Math.sqrt(vmin2) * 1.03, sp * maxBoost); v2 = v * v; disc = v2 * v2 - g * (g * D * D + 2 * dy * v2);
  }
  const th = disc >= 0 ? Math.atan((v2 - Math.sqrt(disc)) / (g * D)) : Math.PI / 4;
  out.set((dx / D) * Math.cos(th), Math.sin(th), (dz / D) * Math.cos(th));
  return v;
}

export class Carry {
  constructor(player, ctx) { this.player = player; this.ctx = ctx; this.item = null; this.t = 0; }
  get mass() { return this.item?.mass ?? 0; }
  get mode() { return this.item ? (this.item.rec?.carry === 'hand' ? 'hand' : 'overhead') : null; }
  findNearby() {
    const p = this.player; const ctx = this.ctx;
    let list = [];
    try { list = ctx.world?.entitiesInRadius?.(p.pos, 2.4 * (p.scale || 1), (e) => e.isProp && e.carryable && !e.carriedBy && e.alive !== false && !(e._goneT > 0)) || []; } catch (e) { list = []; }
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    let best = null, bs = Infinity;
    for (const e of list) {
      const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, dy = e.pos.y - p.pos.y;
      const d = Math.hypot(dx, dz) - (e.rec?.radius ?? 0.4);
      if (d > 1.6 * (p.scale || 1) || dy > 1.4 || dy < -1.2) continue;
      const dl = Math.hypot(dx, dz) || 1;
      const ang = Math.acos(Math.max(-1, Math.min(1, (dx * fx + dz * fz) / dl)));
      if (ang > Math.PI / 3 && d > 0.35) continue; // 120 deg cone in front (anything touching counts)
      const s = d + ang * 0.5;
      if (s < bs) { bs = s; best = e; }
    }
    return best;
  }
  pickUp(prop) {
    if (!prop || this.item || prop.carriedBy || !prop.carryable) return false;
    this.item = prop; this.t = 0;
    prop.carriedBy = this.player; prop.lastTouch = 'player';
    try { prop.setCollidersEnabled?.(false); } catch (e) {}
    try { prop.onPickedUp?.(this.player); } catch (e) { console.error(e); }
    prop.body.vel.set(0, 0, 0);
    try { this.ctx.audio?.play('pickup', { pos: prop.pos, pitch: 0.9 }); } catch (e) {}
    this.player.model?.squash?.(0.85);
    this.player.model?.setCarry?.(this.mode);
    this.step(0);
    return true;
  }
  // let go without any motion (bomb exploded in hands, despawned prop...)
  release() {
    const it = this.item; if (!it) return null;
    this.item = null;
    it.carriedBy = null;
    // Its last free frame may be on another surface. The release socket is
    // already expressed in the carrier's frame, so keep the feet there.
    if (it.rec?.localGravity) {
      it._propFrameReady = false;
      it.body.grounded = false;
      it.body.groundCollider = null;
      it.wake?.();
    }
    try { it.setCollidersEnabled?.(true); } catch (e) {}
    this.player.model?.setCarry?.(null);
    return it;
  }
  drop() {
    const it = this.release(); if (!it) return;
    const p = this.player, fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    const r = it.rec?.radius ?? 0.4;
    const d = (p.radius ?? 0.4) + r + 0.15;
    let x = p.pos.x + fx * d, z = p.pos.z + fz * d;
    // don't drop into a wall
    try { const h = this.ctx.world?.raycast?.(_v.set(p.pos.x, p.pos.y + 0.5, p.pos.z), _d.set(fx, 0, fz), d + r); if (h) { x = p.pos.x; z = p.pos.z; } } catch (e) {}
    it.pos.set(x, p.pos.y + 0.3, z);
    it.body.vel.set(p.vel.x * 0.5, 1, p.vel.z * 0.5); it.body.grounded = false;
    it.wake?.();
  }
  throw(charge = 0, aim = null) {
    const it = this.item; if (!it) return;
    const p = this.player, ctx = this.ctx;
    const start = it.pos.clone();
    this.release();
    const mass = Math.max(0.2, it.mass ?? 1);
    let sp = (it.rec?.throwSpeed ?? 14) * (0.8 + 0.55 * Math.max(0, Math.min(1, charge))) / Math.sqrt(Math.max(1, mass * 0.7));
    const dir = _d;
    const g = (it.gravity ?? 30) * (it.gravityScale ?? 1);
    let inherit = 0.35;
    if (aim?.dir) {
      // F3 arc assist (systems/aim.js): the prop's CENTRE flies an exact ballistic arc onto the crosshair point (Euler-matched,
      // speed may rise up to x1.6 to reach); out of reach = the max-range lob toward it (never a straight line that drops)
      if (aim.point) {
        const hc = (it.body?.height ?? 0.8) * 0.5, c0 = _v.copy(start).setY(start.y + hc);
        const sol = solveBallistic(c0, aim.point, sp, g, dir, { maxBoost: 1.6 });
        sp = sol.speed; inherit = 0;
      } else dir.copy(aim.dir);
      p.yaw = Math.atan2(dir.x, dir.z);
    } else {
      let yaw = p.yaw, up = 25 * Math.PI / 180;
      const tgt = ctx.combat?.autoAim?.(_v.set(p.pos.x, p.pos.y + 1, p.pos.z), p.yaw, { deg: 30, range: 18 });
      if (tgt) {
        const dx = tgt.pos.x - start.x, dz = tgt.pos.z - start.z, dist = Math.hypot(dx, dz);
        yaw = Math.atan2(dx, dz); p.yaw = yaw;
        // aim the lob: angle for range dist at speed sp (low solution), fall back to 25 deg
        const g = 30 * (it.gravityScale ?? 1), dy = (tgt.pos.y + 0.4) - start.y;
        const v2 = sp * sp, disc = v2 * v2 - g * (g * dist * dist + 2 * dy * v2);
        if (disc >= 0) up = Math.atan((v2 - Math.sqrt(disc)) / (g * dist)); else sp *= 1.15;
      }
      dir.set(Math.sin(yaw) * Math.cos(up), Math.sin(up), Math.cos(yaw) * Math.cos(up));
      // no enemy in the cone: if the camera looks at a raised spot roughly where we face, lob onto it
      if (!tgt) {
        let ray = null; try { ray = ctx.camera?.aimRay?.(40) || null; } catch (e) { ray = null; }
        const pt = ray && !ray.entity ? ray.point : ray?.entity?.pos;
        if (pt) {
          const dx = pt.x - start.x, dz = pt.z - start.z, D = Math.hypot(dx, dz);
          const da = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - yaw), Math.cos(Math.atan2(dx, dz) - yaw)));
          if (D > 2 && D < 18 && da < 0.55 && pt.y - start.y > 0.6) {
            const v = solveArc(start, _v.set(pt.x, pt.y + 0.3, pt.z), sp, g, _d, 1.45);
            if (v > 0) { dir.copy(_d); sp = v; inherit = 0.15; p.yaw = Math.atan2(dx, dz); }
          }
        }
      }
    }
    it.pos.copy(start);
    it.body.vel.set(dir.x * sp + p.vel.x * inherit, dir.y * sp + Math.max(0, p.vel.y) * 0.3 * (inherit > 0 ? 1 : 0), dir.z * sp + p.vel.z * inherit);
    it.body.grounded = false;
    try { it.onThrown?.(p); } catch (e) { console.error(e); }
    try { ctx.audio?.play('whoosh', { pos: start, pitch: 1.1 - Math.min(0.3, mass * 0.04) }); } catch (e) {}
    p.model?.throwAnim?.();
    p.model?.squash?.(1.12);
  }
  // proactive kick: running into a kickable prop (PhysProp also kicks itself on side contact; this catches grazes)
  kickCheck() {
    const p = this.player; if (this.item || !p.grounded) return;
    const hs = Math.hypot(p.vel.x, p.vel.z); if (hs < 3 && !p.isDiving) return;
    let list = [];
    try { list = this.ctx.world?.entitiesInRadius?.(p.pos, 1.6, (e) => e.isProp && e.kickable && !e.carriedBy && !(e._kickCd > 0) && !(e._goneT > 0)) || []; } catch (e) { list = []; }
    for (const e of list) {
      const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz);
      if (d > (p.radius ?? 0.4) + (e.rec?.radius ?? 0.4) + 0.12 || Math.abs(e.pos.y - p.pos.y) > 1) continue;
      if ((dx * p.vel.x + dz * p.vel.z) / (d || 1) < 1.5) continue; // must be moving into it
      // kick along the run direction, nudged by the contact normal
      const vx = p.vel.x / hs + (dx / (d || 1)) * 0.5, vz = p.vel.z / hs + (dz / (d || 1)) * 0.5;
      e.kick?.({ x: vx, z: vz }, p.isDiving ? 1.7 : Math.min(1.2, hs / 7), 'player');
      p.model?.kickAnim?.();
    }
  }
  step(dt) {
    const it = this.item; if (!it) return;
    if (it.alive === false || it._goneT > 0 || it.carriedBy !== this.player) { this.release(); return; }
    this.t += dt;
    this.place();
  }
  // The loadout ticks before movement. Reattach after the last substep so
  // rendering, throwing and clearance never use yesterday's socket.
  place(frame = null) {
    const it = this.item, p = this.player;
    if (!it || it.carriedBy !== p) return;
    const bob = p.grounded ? Math.abs(Math.sin(p.model?.phase ?? 0)) * carryBob : 0;
    carryOffset(p, it, p.yaw, bob, it.pos);
    if (frame) it.pos.applyQuaternion(frame.q);
    it.pos.add(p.pos);
    it.yaw = p.yaw;
    it.body.vel.set(0, 0, 0);
  }
}
