// S1 Combat owns. Player carry state (PLAN2 3a): player.loadout.carry =
//   { item, byHand, letGo, pickUp(prop) -> bool, throw(charge 0..1, aim?) , drop(), release(), kickCheck(), findNearby() -> prop|null, step(dt) }
// Props are PhysProp entities (systems/props.js): while carried prop.carriedBy = player (no physics / contacts) and we
// position it every substep: hugged against his chest ('front', which old data calls 'overhead') or in the hands ('hand').
// It is always in front of him. Over a step, up a slope and above the head of a mount he lifts it higher (`up` 0..1, more on something steep); at a wall the thing meets the wall
// first and he stops behind it (_bumper), so it is never inside one.
// The model draws it in his mittens (player/ladcarry.js); present() runs after the hero is posed.
// Interact holds it (systems/loadout.js): held down it stays in his arms, let go it is thrown, attack puts it down. byHand: he holds it with
// that button; a thing a script, a ride or a journey put in his arms stays there until the button is pressed and let go. letGo: throw it now.
// Throw: aim ray direction while aiming, else facing + 25 deg lob (soft auto-aim toward an enemy in a 30 deg cone).
// F3: aimed throws use the aim service's ballistic solver (systems/aim.js solveBallistic) onto the crosshair point.
import * as THREE from 'three';
import { CARRY_MAX, carryBob, carryOffset, carrySize, handCarried } from '../play/player/sockets.js';
import { hangsFrom, worksAt } from '../play/player/ridegrips.js';
import { solveBallistic } from './aim.js';
import { grabbable } from './brawl.js';

const ROUND = Math.SQRT1_2; // where a round thing's underside is as far down as it is out
const _at = new THREE.Vector3(), _v = new THREE.Vector3(), _d = new THREE.Vector3(), _w = new THREE.Vector3();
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
  constructor(player, ctx) { this.player = player; this.ctx = ctx; this.item = null; this.byHand = this.letGo = false; this.t = 0; this.up = 0; this.upT = 0; this.hoist = 0; this.loose = null; this.shove = new THREE.Vector3(); }
  get mass() { return this.item?.mass ?? 0; }
  get mode() { return this.item ? (handCarried(this.item) ? 'hand' : 'front') : null; }
  findNearby() {
    const p = this.player; const ctx = this.ctx;
    let list = [];
    try { list = ctx.world?.entitiesInRadius?.(p.pos, (ctx.kits?.view?.sideReach?.(0, 0) != null ? 3.6 : 2.4) * (p.scale || 1), (e) => (e.isProp && e.carryable || grabbable(e, p)) && !e.carriedBy && e.alive !== false && !(e._goneT > 0)) || []; } catch (e) { list = []; }
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    let best = null, bs = Infinity;
    for (const e of list) {
      const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, dy = e.pos.y - p.pos.y;
      const side = ctx.kits?.view?.sideReach?.(dx, dz); // a side view: he cannot turn to what is behind or in front of his line
      const d = (side ?? Math.hypot(dx, dz)) - (e.rec?.radius ?? 0.4);
      if (d > 1.6 * (p.scale || 1) || dy > 1.4 || dy < -1.2) continue;
      const dl = Math.hypot(dx, dz) || 1;
      const ang = Math.acos(Math.max(-1, Math.min(1, (dx * fx + dz * fz) / dl)));
      if (side == null && ang > Math.PI / 3 && d > 0.35) continue; // 120 deg cone in front (anything touching counts)
      const s = d + ang * 0.5;
      if (s < bs) { bs = s; best = e; }
    }
    return best;
  }
  pickUp(prop) {
    if (!prop || this.item || prop.carriedBy || !prop.carryable) return false;
    this.item = prop; this.byHand = this.letGo = false; this.t = 0; this.upT = 0; this.loose = null;
    this.shove.set(0, 0, 0); this.up = this.hoist = this._height();
    prop.carriedBy = this.player; prop.lastTouch = 'player';
    try { prop.setCollidersEnabled?.(false); } catch (e) {}
    try { prop.onPickedUp?.(this.player); } catch (e) { console.error(e); }
    prop.body.vel.set(0, 0, 0);
    try { this.ctx.audio?.play('pickup', { pos: prop.pos, pitch: 0.9 }); } catch (e) {}
    this.player.model?.squash?.(0.85);
    this.player.model?.setCarry?.(this.mode, prop);
    this.step(0);
    return true;
  }
  // Interact pressed: he holds it for as long as the button is down (a tap shorter than one step has already let go)
  grip(button) { if (!this.item) return; this.byHand = true; this.letGo = !button?.held; }
  // let go without any motion (bomb exploded in hands, despawned prop...)
  release() {
    const it = this.item; if (!it) return null;
    this.item = null;
    it.carriedBy = null;
    if (this.away && it.object3D) it.object3D.visible = true; this.away = false;
    if (it.alive !== false && it.object3D) this.loose = { it, t: 0, pos: it.object3D.position.clone(), q: it.object3D.quaternion.clone() };
    // Its last free frame may be on another surface. The release socket is
    // already expressed in the carrier's frame, so keep the feet there.
    if (it.rec?.localGravity || it._onPlanet) {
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
    const it = this.item; if (!it) return;
    const p = this.player, r = it.rec?.radius ?? 0.4, d = (p.radius ?? 0.4) + r + 0.15;
    // in front of him, or beside or behind him when that is a wall; between his feet if he is boxed in
    const spot = [0, Math.PI / 2, -Math.PI / 2, Math.PI].find((a) => {
      _d.set(Math.sin(p.yaw + a), 0, Math.cos(p.yaw + a)); if (this._blocked(_v.copy(p.pos).addScaledVector(_d, d).setY(p.pos.y + 0.3))) return false;
      try { return !this.ctx.world?.raycast?.(_v.set(p.pos.x, p.pos.y + 0.5, p.pos.z), _d, d + r); } catch (e) { return true; }
    });
    this.release();
    const a = p.yaw + (spot ?? 0), k = spot === undefined ? 0 : d;
    it.pos.set(p.pos.x + Math.sin(a) * k, p.pos.y + 0.3, p.pos.z + Math.cos(a) * k);
    it.body.vel.set(p.vel.x * 0.5, 1, p.vel.z * 0.5); it.body.grounded = false;
    it._kickCd = Math.max(it._kickCd || 0, 0.3); // his own knees don't kick it away as he lets go
    it.wake?.();
  }
  throw(charge = 0, aim = null) {
    const it = this.item; if (!it) return;
    const p = this.player, ctx = this.ctx;
    this.place();
    const start = it.pos.clone(), two = !handCarried(it);
    // It leaves at the end of the shove: chest high and clear of his own body, but never from beyond a wall.
    if (two) {
      const r = it.rec?.radius ?? 0.4, d = Math.hypot(start.x - p.pos.x, start.z - p.pos.z), more = Math.max(0, (p.radius ?? 0.4) + r + 0.05 - d);
      _v.copy(start); _v.x += Math.sin(p.yaw) * more; _v.y += 0.3 * (p.scale || 1); _v.z += Math.cos(p.yaw) * more; if (!this._blocked(_v)) start.copy(_v);
    }
    if (this._blocked(start)) start.copy(p.pos).setY(p.pos.y + 0.1); // no room at all: from where he stands
    this.release();
    it._kickCd = Math.max(it._kickCd || 0, 0.3);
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
      const tgt = ctx.combat?.autoAim?.(_v.set(p.pos.x, p.pos.y + 1, p.pos.z), p.yaw, { deg: 30, range: 18, except: it });
      if (tgt) {
        const dx = tgt.pos.x - start.x, dz = tgt.pos.z - start.z, dist = Math.hypot(dx, dz);
        yaw = Math.atan2(dx, dz); p.yaw = yaw;
        // aim the lob: angle for range dist at speed sp (low solution), fall back to 25 deg
        const g = 30 * (it.gravityScale ?? 1), dy = (tgt.pos.y + 0.4) - start.y;
        const v2 = sp * sp, disc = v2 * v2 - g * (g * dist * dist + 2 * dy * v2);
        if (disc >= 0) up = Math.atan((v2 - Math.sqrt(disc)) / (g * dist)); else sp *= 1.15;
      }
      dir.set(Math.sin(yaw) * Math.cos(up), Math.sin(up), Math.cos(yaw) * Math.cos(up));
      if (two && !tgt) { // from his chest the same lob would fall short of what levels were built for: throw it as far as from over his head
        const s0 = p.scale || 1, vy = dir.y * sp, far = Math.cos(up) * sp * (vy + Math.sqrt(vy * vy + 2 * g * 1.72 * s0)) / g;
        const v = solveArc(start, _v.set(p.pos.x + Math.sin(yaw) * far, p.pos.y, p.pos.z + Math.cos(yaw) * far), sp, g, _w, 1.45); if (v > 0) { dir.copy(_w); sp = v; }
      }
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
    p.model?.throwAnim?.(false, two);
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
      if (e.kickedBy && !e.kickedBy(p) || d > (p.radius ?? 0.4) + (e.rec?.radius ?? 0.4) + 0.12 || Math.abs(e.pos.y - p.pos.y) > 1) continue;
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
    // a step or a slope in front: lift it over, and back down once there has been room for a moment
    if (dt > 0 && !handCarried(it)) {
      const want = this._height();
      if (want >= this.hoist) { this.hoist = want; if (want) this.upT = 0.35; } else if ((this.upT -= dt) <= 0) this.hoist = want; else if (this.upT < 0.23) this.hoist = Math.min(this.hoist, Math.max(1, want)); // the very high part comes down first
      this.up += Math.max(-dt / 0.16, Math.min(dt / 0.16, this.hoist - this.up));
      this._bumper(dt);
    }
    this.place();
  }
  // is something solid where the carried thing would be? (pos in the hero's own frame, feet of the thing)
  _blocked(pos) {
    const it = this.item, w = this.ctx.world, r = (it.body?.radius ?? it.rec?.radius ?? 0.4) * 0.92, h = (it.body?.height ?? r * 2) * 0.95;
    try { return w?.canStand ? !w.canStand(pos, r, h, { ignore: new Set([this.player, it]) }) : false; } catch (e) { return false; }
  }
  // The same for the thing in his arms, with its own shape: a round one has no lower corners to catch on the steps he climbs.
  _hits(pos) {
    const it = this.item, w = this.ctx.world, s = this.player.scale || 1, z = carrySize(it, s); if (z.box || !w?.canStand) return this._blocked(pos);
    const r = z.r * s * 0.92, tall = z.tall * s, low = pos.y + (z.h * s - tall) / 2, opts = { ignore: new Set([this.player, it]) }, y0 = pos.y;
    try { pos.y = low; let free = w.canStand(pos, r * ROUND, tall * 0.95, opts); if (free) { pos.y = low + r * (1 - ROUND); free = w.canStand(pos, r, tall * 0.95 - r * (1 - ROUND), opts); } return !free; } catch (e) { return false; } finally { pos.y = y0; }
  }
  // How far he should lift it now: 0 at his chest, 1 over a step, more where the ground he is climbing rises under it.
  // Riding, he holds it up over the head of what he rides. Hanging by one hand or standing at a machine, he keeps it against his chest.
  _height() { const r = this.player.mounted; return r ? (hangsFrom(r) || worksAt(r) ? 0 : 1) : this._lift(); }
  _lift() {
    const p = this.player, it = this.item;
    if (!it || handCarried(it)) return 0;
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), soon = Math.max(0, p.vel.x * fx + p.vel.z * fz) * 0.14; // lifted before he gets there
    const here = !this._hits(carryOffset(p, it, p.yaw, 0, _v, 0).add(p.pos)); _d.set(fx * soon, 0, fz * soon);
    if (here && !(soon > 0.1 && this._hits(carryOffset(p, it, p.yaw, 0, _v, 0).add(p.pos).add(_d)))) return 0;
    const fits = (up) => !this._hits(carryOffset(p, it, p.yaw, 0, _v, up).add(p.pos)) && !this._hits(carryOffset(p, it, p.yaw, 0, _v, up).add(p.pos).add(_d));
    if (fits(1)) return 1;
    const more = this._climb(fx, fz, soon); return more > 1 && !this._hits(carryOffset(p, it, p.yaw, 0, _v, more).add(p.pos)) ? more : 0; // a wall, or a low roof: it stays at his chest
  }
  // Follow the ground ahead as his feet would, no rise higher than he can step, to beyond the far edge of the thing: the lift that
  // clears it, where he is now and all the way to where he will be in a moment (his feet will be higher there too).
  _climb(fx, fz, soon) {
    const p = this.player, it = this.item, w = this.ctx.world, s = p.scale || 1, r = it.body?.radius ?? it.rec?.radius ?? 0.4, step = p.body?.stepHeight ?? 0.35;
    const z = carrySize(it, s); carryOffset(p, it, p.yaw, 0, _v, 2); const mid = Math.hypot(_v.x, _v.z), low = _v.y + ((z.h - z.tall) * s) / 2, per = _v.y - carryOffset(p, it, p.yaw, 0, _v, 1).y, opts = { ignore: new Set([p, it]) };
    const gap = 0.1 * s, n = Math.ceil((mid + r + soon) / gap) + 1, feet = Math.round((0.25 * s) / gap), H = [p.pos.y];
    for (let k = 1; k <= n; k++) {
      let g = null; const y = H[k - 1]; try { g = w.groundAt(p.pos.x + fx * gap * k, p.pos.z + fz * gap * k, y + step, 1, opts); } catch (e) { return 0; }
      H.push(Math.max(y, g ? g.y : y)); // a drop needs no lift
    }
    let rise = 0; // under its far edge, and for a round thing under its lowest part and its far edge apart
    for (const [out, up] of z.box ? [[r, 0]] : [[r * ROUND, 0], [r, r * (1 - ROUND)]]) { const far = Math.ceil((mid + out) / gap); for (let k = 0; k + far <= n; k++) rise = Math.max(rise, H[k + far] - (k ? H[k + feet] : H[0]) - up); }
    return Math.min(CARRY_MAX, 2 + (rise + 0.05 * s - low) / per);
  }
  // The thing in his arms is part of how far he reaches: where it would go into something solid this step, that much of his speed is
  // taken away, along whichever way out is shortest. So he stops at a wall, slides along it, and turning beside one eases him off it.
  _bumper(dt) {
    const p = this.player, v = p.vel, s = this.shove, had = s.length();
    if (had > 1e-4) { const back = Math.min(had, Math.max(0, v.x * s.x + v.z * s.z) / had) / had; v.x -= s.x * back; v.z -= s.z * back; s.set(0, 0, 0); } // last step's shove is used up
    if (p.mounted) return;
    const at = carryOffset(p, this.item, p.yaw, 0, _at, this.up).add(p.pos); at.x += v.x * dt; at.z += v.z * dt; if (!this._hits(at)) return;
    let best = 0.8, dir = null; const tryOut = (a) => {
      const x = -Math.sin(a), z = -Math.cos(a), free = (d) => !this._hits(_v.set(at.x + x * d, at.y, at.z + z * d));
      let lo = 0, hi = best; if (!free(hi)) return; for (let i = 0; i < 9; i++) { const mid = (lo + hi) / 2; if (free(mid)) hi = mid; else lo = mid; }
      if (hi < best - 1e-5) { best = hi; dir = a; }
    };
    for (const a of [0, 0.6, -0.6, 1.2, -1.2]) tryOut(p.yaw + a);
    if (dir === null) return; // boxed in all round
    for (const q of [0.3, 0.15, 0.07, 0.03]) { const a = dir; tryOut(a + q); tryOut(a - q); } // the shortest way out is straight away from the wall
    const x = -Math.sin(dir), z = -Math.cos(dir), into = Math.max(0, -(v.x * x + v.z * z)), k = Math.min(best / dt, into + 7), speed = Math.hypot(v.x, v.z); v.x += x * k; v.z += z * k;
    // running at it aslant he keeps his speed and slides along; straight at it he stops
    const along = Math.abs(v.x * z - v.z * x), q = Math.max(0, Math.min(1, (along / (speed || 1) - 0.25) / 0.35)), up = into > 0.01 && along > 0.01 ? ((speed - along) * q) / along : 0, side = v.x * z - v.z * x; if (up > 0) { v.x += z * side * up; v.z -= x * side * up; }
    if (k > into) s.set(x, 0, z).multiplyScalar(k - into);
  }
  // Per rendered frame, once the hero stands in his final pose: put the thing in his mittens, or ease a thrown one out of them.
  present(dt) {
    const it = this.item, o = it?.object3D, m = this.player.model;
    if (it) {
      if (o && m?.drawCarried?.(it)) it._oriented = true;
      if (o) { const p = this.player, away = !!(p.hiddenExt || p.mounted?.hidePlayer); if (away !== this.away) { this.away = away; o.visible = !away; } } // out of sight in a cannon or a hiding barrel: so is what he holds
      // through his own eyes it is held a little lower, so it doesn't fill the view
      if (o && !handCarried(it) && this.ctx.kits?.view?.key === 'first' && !this.player.mounted) o.position.addScaledVector(_w.set(0, 1, 0).applyQuaternion(m.root.quaternion), -0.32 * (this.player.scale || 1) * Math.max(0, 1 - this.up));
      return;
    }
    const L = this.loose; if (!L) return;
    L.t += dt; const k = 1 - Math.min(1, L.t / 0.1), l = L.it.object3D;
    if (k <= 0 || L.it.alive === false || L.it.carriedBy || !l) { this.loose = null; return; }
    l.quaternion.slerp(L.q, k); l.position.lerp(L.pos, k * 0.6); L.it._oriented = true;
  }
  // The loadout ticks before movement. Reattach after the last substep so
  // rendering, throwing and clearance never use yesterday's socket.
  place(frame = null) {
    const it = this.item, p = this.player;
    if (!it || it.carriedBy !== p) return;
    const bob = p.grounded && !handCarried(it) ? Math.abs(Math.sin(p.model?.phase ?? 0)) * carryBob : 0;
    carryOffset(p, it, p.yaw, bob, it.pos, this.up);
    if (frame) it.pos.applyQuaternion(frame.q);
    it.pos.add(p.pos);
    it.yaw = p.yaw;
    it.body.vel.set(0, 0, 0);
  }
}
