// Starhopper mechanisms: gravity lift, low-grav bubble, planetoids, energy bridge, laser grid, tractor beam, launch rail,
// ring station, airlock/hangar doors, warp gates, oxygen (signature mechanic), turret emplacement, reactor, comm dish...
import { readInfo } from '../../gfx/signText.js';
import * as THREE from 'three';
import { Mech, num, bool, str, chan, hurtPlayer, liveSet, spawnPart, despawn, chanColor, capsuleHitsPlayer } from '../../parts/mech_util.js';
import { Actor } from '../../play/Actor.js';
import {moonSettings} from '../../parts/orbitSettings.js';
import { sphere, box, cyl, sensor, sensorCyl, surface, oneWay } from '../../collision/shapes.js';
import { SF, hullBlock, glowMat, glassMat, at, rockLump, ringFlat, thruster, CYAN, ORANGE, NAVY, RED, LIME, VIOLET } from './models.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const N = (label, d, min, max, step = 1) => ({ type: 'number', label, default: d, min, max, step });
const B = (label, d) => ({ type: 'bool', label, default: d });
const CH = (label = 'Channel') => ({ type: 'channel', label, default: 'A' });
const SEL = (label, options, d) => ({ type: 'select', label, options, default: d });
const M = (id, label, description, size, buildMesh, colliders, Cls, o = {}) => ({
  id: 'star_' + id, category: o.category || 'contraptions', label, description, size, scaleMode: o.scaleMode || 'none', tier: o.tier ?? 0,
  tags: ['star', 'space', ...(o.tags || [])], props: o.props || {}, buildMesh, colliders, create: Cls ? (part, ctx) => new Cls(part, ctx) : undefined, ...(o.def || {}),
});
const P = (ctx) => { const p = ctx?.player; return p && !p.dead && p.pos ? p : null; };
const G_UP = 38, G_DOWN = 62;
// cancel part of the player's gravity this step (k = remaining gravity fraction)
function lowGrav(p, dt, k) { if (!p || p.grounded || p.mounted) return; p.vel.y += (p.vel.y > 0 ? G_UP : G_DOWN) * (1 - k) * dt; }
const props = (ctx, pos, r) => { try { return ctx.world?.entitiesInRadius?.(pos, r, (e) => e.isProp && !e.carriedBy) || []; } catch (e) { return []; } };
const sig = (ctx, ch) => { try { return !!ctx.signals?.get?.(ch); } catch (e) { return false; } };
const setSig = (ctx, ch, on) => { try { ctx.signals?.set?.(ch, on); } catch (e) {} };

// ============================================================ Oxygen (signature): vacuum field + refill zones + HUD ring
const O2 = new WeakMap();
export function o2State(ctx) { let s = O2.get(ctx); if (!s) { s = { on: false, o2: 1, max: 60, refillT: 0, hurtT: 0, el: null, shown: -1 }; O2.set(ctx, s); const m = s; ctx.rewind?.add({ name: 'oxygen', roots: [m], after: () => { m.shown = -1; } }); } return s; }
export function refillO2(ctx, amt = 1) { const s = o2State(ctx); s.o2 = Math.min(1, s.o2 + amt); s.refillT = 0.25; }
function o2Hud(s, on) {
  if (typeof document === 'undefined') return;
  if (on && !s.el) {
    const el = document.createElement('div'); el.className = 'star-o2';
    el.style.cssText = 'position:fixed;left:18px;bottom:110px;width:64px;height:64px;border-radius:50%;display:flex;align-items:center;justify-content:center;font:700 13px system-ui,sans-serif;color:#fff;text-shadow:0 1px 2px #000;pointer-events:none;z-index:20;box-shadow:0 2px 8px rgba(0,0,0,.35)';
    document.body.appendChild(el); s.el = el; s.shown = -1;
  }
  if (!on && s.el) { s.el.remove(); s.el = null; }
}
class VacuumField extends Mech {
  constructor(part, ctx) { super(part, ctx); this.s = o2State(ctx); this.s.on = true; this.s.max = Math.max(10, num(part, 'seconds', 60)); this.s.o2 = 1; this.object3D.visible = !!ctx.editing; }
  step(dt, ctx) {
    const s = this.s, p = P(ctx); if (!p) return;
    o2Hud(s, true);
    if (s.refillT > 0) { s.refillT -= dt; s.o2 = Math.min(1, s.o2 + dt * 0.6); }
    else if (!p.mounted) s.o2 = Math.max(0, s.o2 - dt / s.max);
    if (s.o2 <= 0) { if ((s.hurtT -= dt) <= 0) { s.hurtT = 2.5; try { p.hurt?.(1, { knockback: false, reason: 'oxygen' }); ctx.game?.toast?.('Out of oxygen! Find a vent or bubble plant'); } catch (e) {} } }
    else s.hurtT = 0.6;
    const pct = Math.round(s.o2 * 100);
    if (s.el && pct !== s.shown) {
      s.shown = pct; const col = pct > 40 ? '#39e6ff' : pct > 15 ? '#ff8a1f' : '#ff4d5e';
      s.el.style.background = `radial-gradient(circle,#1f2a5c 55%,transparent 57%),conic-gradient(${col} ${pct * 3.6}deg,rgba(31,42,92,.5) 0)`;
      s.el.textContent = 'O₂ ' + pct;
    }
  }
  dispose() { o2Hud(this.s, false); this.s.on = false; }
}
class O2Refill extends Mech {
  constructor(part, ctx) { super(part, ctx); this.r = num(part, 'radius', 2); this.h = num(part, 'height', 3); this.burstT = 0; }
  inside(p) { const l = this.playerLocal(); return l && Math.hypot(l.x, l.z) < this.r && l.y > -0.5 && l.y < this.h; }
  step(dt, ctx) {
    const p = P(ctx); const sp = this.refs.spin; if (sp) sp.rotation.y += dt;
    if ((this.burstT -= dt) <= 0) { this.burstT = 0.35; this.burst('bubble', this.world(0, 0.6 + Math.random(), 0), { count: 2, color: 0xbff6ff }); }
    if (p && this.inside(p)) { refillO2(ctx, dt * 0.8); this.onInside?.(p, dt); }
  }
}
class OxygenVent extends O2Refill {
  onInside(p, dt) { p.addExternalVelocity?.({ x: 0, y: num(this.part, 'lift', 7), z: 0 }); }
}

// ============================================================ Gravity lift
class GravityLift extends Mech {
  constructor(part, ctx) { super(part, ctx); this.h = num(part, 'height', 8); this.power = num(part, 'power', 12); this.on = true; this.mode = str(part, 'mode', 'always', ['always', 'signal']); this.ch = chan(part); if (this.mode === 'signal') this.on = sig(ctx, this.ch); }
  onSignal(ch, on) { if (this.mode === 'signal' && ch === this.ch) this.on = !!on; }
  step(dt, ctx) {
    const rings = this.refs.rings; if (rings) for (let i = 0; i < rings.length; i++) { const r = rings[i]; r.position.y = ((this.t * 2 + i * (this.h / rings.length)) % this.h); r.visible = this.on; }
    if (this.refs.col) this.refs.col.visible = this.on;
    if (!this.on) return;
    const p = P(ctx); const l = this.playerLocal();
    if (p && l && Math.hypot(l.x, l.z) < 1.1 && l.y > -0.3 && l.y < this.h) {
      p.addExternalVelocity?.({ x: -l.x * 2, y: this.power, z: -l.z * 2 });
      if (Math.random() < dt * 6) this.burst('sparkle', p.pos.clone(), { count: 1, color: CYAN });
    }
    for (const e of props(ctx, this.world(0, this.h / 2, 0), this.h / 2 + 1)) { _a.copy(e.pos).sub(this.pos); if (Math.hypot(_a.x, _a.z) < 1.2 && _a.y < this.h) { e.body.vel.y += (this.power * 1.2 - e.body.vel.y) * Math.min(1, dt * 4); e.body.grounded = false; e.sleepT = 0; } }
  }
}
// ============================================================ Low-gravity bubble + Planetoid (lite)
class LowGravZone extends Mech {
  constructor(part, ctx) { super(part, ctx); this.R = num(part, 'radius', 6); this.k = num(part, 'gravity', 0.35); this.pull = num(part, 'pull', 0); this.cy = num(part, 'centerY', this.R * 0.5); }
  step(dt, ctx) {
    if (this.refs.ring) this.refs.ring.rotation.z += dt * 0.3;
    if(this.part.props?.radial)return;
    const c = this.world(0, this.cy, 0), p = P(ctx);
    if (p) { const d = _a.set(p.pos.x - c.x, p.pos.y + 0.8 - c.y, p.pos.z - c.z).length(); if (d < this.R) { lowGrav(p, dt, this.k); if (this.pull > 0 && !p.grounded && d > 0.5) p.addExternalVelocity?.({ x: (-_a.x / d) * this.pull, y: 0, z: (-_a.z / d) * this.pull }); } }
    for (const e of props(ctx, c, this.R)) {
      const b = e.body; b.vel.y += 30 * (1 - this.k) * dt * (e.gravityScale ?? 1);
      if (this.pull > 0) { _b.copy(c).sub(e.pos); const l = _b.length(); if (l > 0.3) b.vel.addScaledVector(_b, (this.pull * 2.2 * dt) / l); b.grounded = false; }
    }
  }
}
// ============================================================ Energy bridge (channel)
class EnergyBridge extends Mech {
  constructor(part, ctx) { super(part, ctx); this.ch = chan(part); this.inv = bool(part, 'invert', false); this.k = this.want() ? 1 : 0; this.apply(); }
  want() { return sig(this.ctx, this.ch) !== this.inv; }
  onSignal(ch) { if (ch === this.ch) this.sfx(this.want() ? 'zap' : 'switch', { pitch: 1.4 }); }
  apply() { const on = this.k > 0.5; this.setColEnabled(0, on); const d = this.refs.deck; if (d) { d.visible = this.k > 0.02; d.scale.set(1, 1, Math.max(0.01, this.k)); } }
  step(dt) { const t = this.want() ? 1 : 0; if (this.k !== t) { this.k += Math.sign(t - this.k) * Math.min(Math.abs(t - this.k), dt * 3); this.apply(); } }
}
// ============================================================ Laser grid
class LaserGrid extends Mech {
  constructor(part, ctx) { super(part, ctx); this.w = num(part, 'width', 4); this.mode = str(part, 'mode', 'timed', ['timed', 'signal', 'always']); this.on = true; this.ch = chan(part); this.period = num(part, 'period', 3); }
  onSignal(ch, on) { if (ch === this.ch) this.sfx('zap'); }
  step(dt, ctx) {
    if (this.mode === 'signal') this.on = !sig(ctx, this.ch); else if (this.mode === 'timed') { const ph = (this.t % this.period) / this.period; this.on = ph < 0.55; this.warn = ph > 0.42 && ph < 0.55; } else this.on = true;
    const bs = this.refs.beams; if (bs) for (const b of bs) { b.visible = this.on; b.scale.x = this.warn ? 0.5 + Math.sin(this.t * 40) * 0.3 : 1; }
    if (!this.on) return;
    const l = this.playerLocal(); if (l && Math.abs(l.x) < this.w / 2 && Math.abs(l.z) < 0.35 && l.y > -1.5 && l.y < 2.4) hurtPlayer(ctx, this.pos, { knockback: 9 });
  }
}
// ============================================================ Tractor beam
class TractorBeam extends Mech {
  constructor(part, ctx) { super(part, ctx); this.L = num(part, 'length', 10); this.pow = num(part, 'strength', 6); this.on = true; this.ch = chan(part); this.mode = str(part, 'mode', 'always', ['always', 'signal']); this.dir = num(part, 'push', 0) ? -1 : 1; }
  step(dt, ctx) {
    if (this.mode === 'signal') this.on = sig(ctx, this.ch);
    if (this.refs.cone) { this.refs.cone.visible = this.on; this.refs.cone.rotation.z = this.t * 0.7; }
    if (!this.on) return;
    const p = P(ctx); const l = this.playerLocal();
    if (p && l && l.z > 0 && l.z < this.L && Math.hypot(l.x, l.y - 1.2) < 1.2 + l.z * 0.08) {
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      p.addExternalVelocity?.({ x: -fx * this.pow * this.dir - (l.x * Math.cos(this.yaw)) * 2, y: (1.2 - l.y) > 0 ? 3 : 0, z: -fz * this.pow * this.dir + (l.x * Math.sin(this.yaw)) * 2 });
      lowGrav(p, dt, 0.15);
    }
    for (const e of props(ctx, this.world(0, 1.2, this.L / 2), this.L / 2 + 1)) { _a.copy(e.pos).sub(this.pos); const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw); const along = _a.x * fx + _a.z * fz; if (along > 0.8 && along < this.L) { e.body.vel.x += -fx * this.pow * this.dir * dt * 3; e.body.vel.z += -fz * this.pow * this.dir * dt * 3; e.body.vel.y += (2 - e.body.vel.y) * dt * 3; e.body.grounded = false; e.sleepT = 0; } }
  }
}
// ============================================================ Launch rail (catapult)
class LaunchRail extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cd = 0; this.sp = num(part, 'speed', 22); this.up = num(part, 'lift', 12); this.sled = this.refs.sled; }
  step(dt, ctx) {
    if (this.cd > 0) this.cd -= dt;
    if (this.sled) this.sled.position.z = this.cd > 0.6 ? 2.6 : -2.2 + (this.cd > 0 ? 0 : 0);
    const p = P(ctx); const l = this.playerLocal();
    if (this.cd <= 0 && p && l && Math.abs(l.x) < 0.8 && l.z > -3 && l.z < -1.4 && l.y > -0.2 && l.y < 1.2) {
      this.cd = 1.2; const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      try { p.launch?.({ x: fx * this.sp, y: this.up, z: fz * this.sp }, { lockMs: 500 }); } catch (e) {}
      this.sfx('cannon'); this.burst('smoke', this.world(0, 0.4, -2), { count: 10 }); this.burst('ember', this.world(0, 0.4, -2), { count: 8 });
    }
  }
}
// ============================================================ Ring station (rotating ring platform)
class RingStation extends Mech {
  constructor(part, ctx) { super(part, ctx); this.w = num(part, 'speed', 12) * Math.PI / 180; }
  step(dt) { this.setPose(null, this.yaw + this.w * dt); }
}
// ============================================================ Airlock / hangar doors
class SlideDoor extends Mech {
  constructor(part, ctx, H = 3.4) { super(part, ctx); this.mode = str(part, 'mode', 'auto', ['auto', 'signal']); this.ch = chan(part); this.k = 0; this.H = H; this.dir = 0; }
  want(ctx) { if (this.mode === 'signal') return sig(ctx, this.ch) !== bool(this.part, 'invert', false); const l = this.playerLocal(); return !!l && Math.hypot(l.x, l.z) < 3.5 && Math.abs(l.y) < 3; }
  step(dt, ctx) {
    const t = this.want(ctx) ? 1 : 0; if (t !== this.dir) { this.dir = t; this.sfx('door', { pitch: t ? 1.2 : 0.9 }); }
    this.k += Math.sign(t - this.k) * Math.min(Math.abs(t - this.k), dt * 2.5);
    const d = this.refs.door; if (d) d.position.y = this.k * this.H;
    if (this.refs.light) this.refs.light.material = glowMat(ctx.kit, this.k > 0.5 ? LIME : RED);
    this.setColEnabled(this.colliders.length - 1, this.k < 0.6);
  }
}
class HangarDoor extends SlideDoor { constructor(part, ctx) { super(part, ctx, 5.4); } }
// ============================================================ Warp gates (pairs by channel)
class WarpGate extends Mech {
  constructor(part, ctx) { super(part, ctx); this.ch = chan(part); this.set = liveSet(ctx, 'star_warp:' + this.ch); this.set.add(this); this.cd = 0.5; this.life = part.props?.life ?? 0; }
  partner() { for (const g of this.set) if (g !== this && g.alive !== false) return g; return null; }
  step(dt, ctx) {
    if (this.cd > 0) this.cd -= dt;
    if (this.refs.swirl) this.refs.swirl.rotation.z += dt * 3;
    if (this.life > 0 && (this.life -= dt) <= 0) { this.burst('magic', this.world(0, 1.4, 0), { count: 12, color: VIOLET }); despawn(ctx, this); return; }
    const o = this.partner(); if (!o || this.cd > 0) return;
    const l = this.playerLocal(); const p = P(ctx);
    if (p && !p.mounted && l && Math.abs(l.x) < 1.0 && Math.abs(l.z) < 0.7 && l.y > -0.4 && l.y < 2.6) {
      const fx = Math.sin(o.yaw), fz = Math.cos(o.yaw);
      const hs = Math.max(4, Math.hypot(p.vel.x, p.vel.z));
      this.burst('magic', p.pos.clone().setY(p.pos.y + 1), { count: 14, color: VIOLET });
      try { p.teleport(_a.set(o.pos.x + fx * 1.4, o.pos.y + 0.1, o.pos.z + fz * 1.4), o.yaw); p.vel.set(fx * hs, 3, fz * hs); } catch (e) {}
      o.cd = 0.8; this.cd = 0.8; this.sfx('whoosh', { pitch: 1.5 }); o.sfx('zap', { pitch: 1.6 }); o.burst('magic', o.world(0, 1.4, 0), { count: 14, color: VIOLET });
      return;
    }
    // props and projectiles go through too
    let list = []; try { list = ctx.world?.entitiesInRadius?.(this.world(0, 1.2, 0), 1.2, (e) => (e.isProp || e.isProjectile) && !e._warpCd) || []; } catch (e) {}
    for (const e of list) {
      _b.set(e.pos.x - this.pos.x, 0, e.pos.z - this.pos.z); if (_b.length() > 1.1) continue;
      const fx = Math.sin(o.yaw), fz = Math.cos(o.yaw); const sp = e.body.vel.length();
      e.pos.set(o.pos.x + fx * 1.3, o.pos.y + 0.6 + (e.isProjectile ? 0.6 : 0), o.pos.z + fz * 1.3); e.body.vel.set(fx * sp, e.body.vel.y, fz * sp); e.setPose?.(e.pos);
      e._warpCd = true; setTimeout(() => { e._warpCd = false; }, 400);
    }
  }
  dispose() { this.set.delete(this); }
}
// ============================================================ Landing pad (checkpoint + refuel)
class LandingPad extends Mech {
  constructor(part, ctx) { super(part, ctx); this.got = false; }
  step(dt, ctx) {
    const ls = this.refs.lights; if (ls) ls.forEach((l, i) => { l.visible = this.got || Math.floor(this.t * 4 + i) % 4 === 0; });
    const p = P(ctx); const l = this.playerLocal();
    const on = p && l && Math.abs(l.x) < 2.6 && Math.abs(l.z) < 2.6 && l.y > -0.2 && l.y < 3.5;
    if (on) {
      refillO2(ctx, dt);
      const m = p.mounted; if (m?.isCraft && m.hp < m.maxHull && Math.random() < dt * 2) { m.hp = Math.min(m.maxHull, m.hp + 1); this.burst('sparkle', m.pos.clone(), { count: 6, color: LIME }); }
      if (!this.got) { this.got = true; try { ctx.game?.setCheckpoint?.(this.world(0, 0.5, 0), this.yaw); ctx.game?.toast?.('Landing pad: checkpoint!'); } catch (e) {} this.sfx('checkpoint'); this.burst('confetti', this.world(0, 1, 0), { count: 20 }); }
    }
  }
}
// ============================================================ Fuel tank (explodes when hit)
class FuelTank extends Actor {
  constructor(part, ctx) { super(part, ctx, { radius: 0.7, height: 1.8, gravity: 40, hp: 1, stompable: false, contactDamage: 0 }); this.isHazardProp = true; this.boomT = -1; }
  think(dt, ctx) { this.body.vel.x *= 0.8; this.body.vel.z *= 0.8; if (this.boomT > 0 && (this.boomT -= dt) <= 0) this.blow(); if (this.boomT > 0) this.object3D.scale.setScalar(1 + Math.sin(this.boomT * 40) * 0.05); }
  onHit(hit) { if (this.dead) return false; if (hit?.kind === 'explosion') this.boomT = 0.15; else if (this.boomT < 0) { this.boomT = 0.7; try { this.ctx.audio?.play('zap', { pos: this.pos }); } catch (e) {} } return true; }
  blow() { if (this.dead) return; this.dead = true; this.setCollidersEnabled(false); this.object3D.visible = false; try { this.ctx.combat?.explode?.(this.pos.clone().setY(this.pos.y + 0.9), 3.2, { kind: 'explosion', damage: 3 }); } catch (e) {} this.destroy(); }
  onPlayerContact() {}
}
// ============================================================ Turret emplacement (mountable)
class Turret extends Mech {
  constructor(part, ctx) { super(part, ctx); this.mountable = true; this.seatOffset = [0, 0.6, -0.9]; this.seatYaw = 0; this.riderPose = 'sit'; this.usesJump = true; this.usesAttack = true; this.cd = 0; this.aimYaw = 0; }
  drive(input, dt, ctx = this.ctx) {
    const m = input?.move || { x: 0, z: 0 };
    this.aimYaw -= (m.x || 0) * 1.8 * dt; this.aimYaw = Math.max(-1.3, Math.min(1.3, this.aimYaw));
    if (this.refs.head) this.refs.head.rotation.y = this.aimYaw;
    if ((this.cd -= dt) <= 0 && (input?.attack?.held || input?.jump?.held)) {
      this.cd = 0.16; const y = this.yaw + this.aimYaw; const d = _a.set(Math.sin(y), 0.03, Math.cos(y));
      for (const s of [-0.35, 0.35]) { const from = this.world(0, 0, 0); from.set(this.pos.x + Math.sin(y) * 1.2 + Math.cos(y) * s, this.pos.y + 1.35, this.pos.z + Math.cos(y) * 1.2 - Math.sin(y) * s); ctx.combat?.fire?.('star_pulse_bolt', { from, dir: d.clone(), owner: ctx.player }); }
      this.sfx('laser', { pitch: 0.8 }); this.burst('muzzle', this.world(0, 1.35, 1.2), { count: 2 });
    }
  }
  onMount() { this.sfx('engine'); }
  onDismount() { this.aimYaw = 0; if (this.refs.head) this.refs.head.rotation.y = 0; }
}
// ============================================================ Comm dish (hit it to rotate; signal when aligned)
class CommDish extends Mech {
  constructor(part, ctx) { super(part, ctx); this.isActor = true; this.noSeparate = true; this.heavy = true; this.body = { height: 3, radius: 1 }; this.step8 = 0; this.target = Math.round(num(part, 'target', 3)) % 8; this.ch = chan(part); this.cur = 0; }
  onHit() { this.step8 = (this.step8 + 1) % 8; this.sfx('switch'); const ok = this.step8 === this.target; setSig(this.ctx, this.ch, ok); if (ok) { this.sfx('unlock'); this.burst('confetti', this.world(0, 3, 0), { count: 16 }); } return true; }
  onPlayerContact(p, c) { if (c?.kind === 'side' && p.isDiving) this.onHit(); }
  step(dt) { const tgt = (this.step8 * Math.PI) / 4; this.cur += (tgt - this.cur) * Math.min(1, dt * 6); if (this.refs.head) this.refs.head.rotation.y = this.cur; if (this.refs.lamp) this.refs.lamp.visible = this.step8 === this.target ? true : Math.floor(this.t * 3) % 2 === 0; }
}
// ============================================================ Reactor core (hit 3x: overload -> signal + blast)
class ReactorCore extends Mech {
  constructor(part, ctx) { super(part, ctx); this.isActor = true; this.noSeparate = true; this.heavy = true; this.body = { height: 3, radius: 1 }; this.hits = 0; this.need = num(part, 'hits', 3); this.ch = chan(part); this.timer = -1; this.spent = false; }
  onHit() { if (this.spent || this.timer >= 0) return false; this.hits++; this.sfx('clang'); this.burst('shock', this.world(0, 1.6, 0), { count: 8, color: CYAN }); if (this.hits >= this.need) { this.timer = num(this.part, 'fuse', 3); this.sfx('zap'); try { this.ctx.game?.toast?.('Reactor overload! Get clear!'); } catch (e) {} } return true; }
  onPlayerContact(p, c) { if (c?.kind === 'side' && p.isDiving) this.onHit(); }
  step(dt, ctx) {
    const core = this.refs.core; if (core) { const k = this.timer >= 0 ? 1.15 + Math.sin(this.t * 30) * 0.1 : 1 + Math.sin(this.t * 3) * 0.04; core.scale.set(k, 1, k); core.visible = !this.spent; }
    if (this.timer >= 0 && (this.timer -= dt) <= 0) { this.timer = -1; this.spent = true; setSig(ctx, this.ch, true); try { ctx.combat?.explode?.(this.world(0, 1.5, 0), 4, { kind: 'explosion', damage: 3 }); } catch (e) {} }
  }
}
// ============================================================ Escape pod launcher
class EscapePod extends Mech {
  constructor(part, ctx) { super(part, ctx); this.k = 0; this.cd = 0; this.pow = num(part, 'power', 26); }
  step(dt, ctx) {
    if (this.cd > 0) { this.cd -= dt; return; }
    const p = P(ctx); const l = this.playerLocal();
    const inside = p && l && Math.hypot(l.x, l.z) < 0.9 && l.y > -0.2 && l.y < 1.5;
    this.k = inside ? this.k + dt : 0;
    if (this.refs.lamp) this.refs.lamp.visible = this.k > 0 ? Math.floor(this.k * 10) % 2 === 0 : true;
    if (this.k > 0.8) { this.k = 0; this.cd = 2; try { p.launch?.({ x: Math.sin(this.yaw) * 3, y: this.pow, z: Math.cos(this.yaw) * 3 }, { lockMs: 400 }); } catch (e) {} this.sfx('cannon'); this.burst('smoke', this.world(0, 0.3, 0), { count: 16 }); this.burst('fire', this.world(0, 0.3, 0), { count: 10 }); }
  }
}
// ============================================================ Asteroid belt conveyor (spawns moving rocks)
class AsteroidBelt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.rocks = []; this.made = false; }
  step(dt, ctx) {
    if (this.made) return; this.made = true;
    const n = Math.round(num(this.part, 'count', 5)), L = num(this.part, 'length', 16), sp = num(this.part, 'speed', 2.5);
    for (let i = 0; i < n; i++) { const e = spawnPart(ctx, 'star_belt_rock', this.pos, this.yaw, { length: L, speed: sp, phase: i / n, seed: i + 1 }); if (e) this.rocks.push(e); }
  }
  dispose() { for (const r of this.rocks) despawn(this.ctx, r); this.rocks.length = 0; }
}
class BeltRock extends Mech {
  constructor(part, ctx) { super(part, ctx); this.L = num(part, 'length', 16); this.sp = num(part, 'speed', 2.5); this.ph = num(part, 'phase', 0); this.o = this.pos.clone(); this.u = this.ph * this.L; }
  step(dt) { this.u = (this.u + this.sp * dt) % this.L; const x = -this.L / 2 + this.u; const fx = Math.cos(this.yaw0), fz = -Math.sin(this.yaw0); _a.set(this.o.x + fx * x, this.o.y + Math.sin(this.t * 1.3 + this.ph * 6) * 0.25, this.o.z + fz * x); const near = Math.min(this.u, this.L - this.u); this.object3D.scale.setScalar(Math.min(1, near / 1.2 + 0.05)); this.setPose(_a); }
}
// ============================================================ Solar sail lift (rises while stood on)
class SailLift extends Mech {
  constructor(part, ctx) { super(part, ctx); this.H = num(part, 'height', 8); this.k = 0; this.base = this.pos.clone(); }
  step(dt) {
    const on = this.standing({ hx: 1.6, hz: 1.6, top: 0.3 + this.k * this.H - this.k * this.H });
    this.k = Math.max(0, Math.min(1, this.k + (on ? dt / 4 : -dt / 6)));
    _a.copy(this.base); _a.y += this.k * this.H; this.setPose(_a);
    if (this.refs.sail) this.refs.sail.rotation.y = Math.sin(this.t * 0.5) * 0.2;
  }
}
// ============================================================ Debris field spawner (meteor shower area)
class DebrisField extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cd = 1; this.R = num(part, 'radius', 6); this.every = num(part, 'every', 1.6); this.isActorLike = false; this.object3D.visible = true; }
  step(dt, ctx) {
    if (this.refs.ring) this.refs.ring.rotation.y += dt * 0.5;
    const p = P(ctx); if (!p || p.pos.distanceTo(this.pos) > 40) return;
    if ((this.cd -= dt) > 0) return; this.cd = this.every * (0.6 + Math.random() * 0.8);
    const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * this.R;
    const from = this.world(Math.sin(a) * r, 14, Math.cos(a) * r);
    try { ctx.combat?.fire?.('star_meteor', { from, dir: _a.set(0.15, -1, 0.1).normalize().clone(), owner: this }); } catch (e) {}
  }
}
// ============================================================ Hologram projector (plays a recorded message)
class HoloProjector extends Mech {
  constructor(part, ctx) { super(part, ctx); this.near = false; }
  step(dt, ctx) {
    if (this.refs.fig) { this.refs.fig.rotation.y += dt; this.refs.fig.position.y = 1.0 + Math.sin(this.t * 2) * 0.05; }
    const l = this.playerLocal(); const n = !!l && Math.hypot(l.x, l.z) < num(this.part, 'radius', 3) && Math.abs(l.y) < 3;
    if (n && !this.near) { try { ctx.game?.toast?.(str(this.part, 'text', 'Commander Vega: "Cadet! Reach the beacon before the Admiral does!"')); } catch (e) {} this.sfx('ui', { pitch: 1.5 }); }
    this.near = n;
  }
}
// ============================================================ Temporary foam platform (freeze foam gun), wormhole (spell), shield fx (spell)
class FoamPlatform extends Mech { constructor(part, ctx) { super(part, ctx); this.life = 7; } step(dt, ctx) { this.life -= dt; const k = this.life < 1 ? Math.max(0.05, this.life) : Math.min(1, this.t * 5); this.object3D.scale.setScalar(k); if (this.life <= 0) despawn(ctx, this); } }
class ShieldFx extends Mech {
  constructor(part, ctx) { super(part, ctx); this.life = num(part, 'life', 6); }
  step(dt, ctx) { const p = P(ctx); this.life -= dt; if (!p || this.life <= 0) { despawn(ctx, this); return; } p.iframes = Math.max(p.iframes || 0, 0.15); this.setPose(p.pos); this.object3D.scale.setScalar((this.life < 1 ? 0.6 + this.life * 0.4 : 1) * (1 + Math.sin(this.t * 6) * 0.03)); for (const e of ctx.world?.entitiesInRadius?.(p.pos, 1.4, (e) => e.isProjectile && !e.fromPlayer) || []) { try { e.impact?.(null, e.pos.clone(), null); } catch (er) {} } }
}
// ============================================================ models
const padBase = (F, w = 1.6) => F.panel(w, 0.3, w, 'navy', 0.1);
function bLift(part, kit) {
  const F = SF(kit); const g = kit.group(); const h = num(part, 'height', 8);
  g.add(F.panel(2.6, 0.35, 2.6, 'navy', 0.12)); g.add(at(F.trim(2.64, 0.08, 2.64, 'accent'), 0, 0.3, 0)); const pad = kit.cyl(1.0, 1.0, 0.06, glowMat(kit, CYAN, 0.9), 24); at(pad, 0, 0.35, 0); g.add(pad);
  const col = kit.cyl(1.05, 1.05, h, kit.mat(CYAN, { transparent: true, opacity: 0.13, emissive: CYAN, depthWrite: false }), 20, undefined); col.castShadow = false; at(col, 0, 0.4, 0); g.add(col);
  const rings = []; for (let i = 0; i < 4; i++) { const r = ringFlat(kit, 0.95, 0.04, glowMat(kit, CYAN)); const rg = kit.group(r); g.add(rg); rings.push(rg); }
  g.userData.refs = { rings, col }; return g;
}
function bZone(R, kind) {
  return (part, kit) => {
    const F = SF(kit); const g = kit.group(); const r = num(part, 'radius', R);
    const shell = kit.sphere(r, kit.mat(kind === 'planet' ? 0x9feaff : 0xc7b6ff, { transparent: true, opacity: 0.1, emissive: kind === 'planet' ? CYAN : VIOLET, emissiveIntensity: 0.4, depthWrite: false, side: kit.THREE.DoubleSide })); shell.castShadow = false; at(shell, 0, num(part, 'centerY', r * 0.5) - r, 0); g.add(shell);
    const ring = ringFlat(kit, r * 1.02, 0.05, glowMat(kit, kind === 'planet' ? CYAN : VIOLET, 0.8)); const rg = kit.group(ring); rg.rotation.x = 0.3; at(rg, 0, num(part, 'centerY', r * 0.5), 0); rg.rotation.x = 0.3; g.add(rg);
    if (kind !== 'planet') g.add(padBase(F, 1.2));
    g.userData.refs = { ring: rg }; return g;
  };
}
const PLANET_STYLES = { rock: [0x9a96a8, 0xcfc9d8], ice: [0xbfefff, 0xffffff], gas: [0xff9e6b, 0xffe1a8], candy: [0xff86c0, 0xfff1e0], moss: [0x6fbf73, 0xcfe8a8] };
function bPlanet(part, kit) {
  const F = SF(kit); const g = kit.group(); const r = num(part, 'size', 3); const st = PLANET_STYLES[str(part, 'style', 'rock')] || PLANET_STYLES.rock;
  const ball = kit.sphere(r, kit.mat(st[0])); g.add(ball);
  for (let i = 0; i < 5; i++) { const a = i * 2.4, b = 0.5 + (i % 3) * 0.35; const c = kit.sphere(r * 0.22, kit.mat(st[1])); c.scale.y = 0.25; const x = Math.sin(a) * Math.sin(b), y = Math.cos(b), z = Math.cos(a) * Math.sin(b); c.position.set(x * r * 0.96, r + y * r * 0.96 - r * 0.05, z * r * 0.96); c.lookAt(x * 10, r + y * 10, z * 10); c.rotateX(Math.PI / 2); g.add(c); }
  if (str(part, 'style', 'rock') === 'gas') for (const y of [-0.3, 0.1, 0.45]) { const band = ringFlat(kit, r * Math.sqrt(1 - y * y) * 1.005, r * 0.06, kit.mat(0xd9603a)); at(band, 0, r + y * r, 0); g.add(band); }
  const atmo = kit.sphere(r * 2, kit.mat(CYAN, { transparent: true, opacity: 0.07, emissive: CYAN, emissiveIntensity: 0.3, depthWrite: false, side: kit.THREE.BackSide })); atmo.castShadow = false; at(atmo, 0, -r, 0); g.add(atmo);
  const ring = kit.group(ringFlat(kit, r * 2, 0.06, glowMat(kit, CYAN, 0.7))); at(ring, 0, r, 0); ring.rotation.set(0.25, 0, 0.15); g.add(ring);
  g.userData.refs = { ring }; return g;
}
function cPlanet(part) {
  if(part.props?.radial)return [sphere(num(part,'size',3))];
  const r = num(part, 'size', 3); const sq = (u, v) => Math.sqrt(Math.max(0, 1 - u * u - v * v));
  return [surface(2 * r, 2 * r, 2 * r, (u, v) => 0.5 + 0.5 * sq(u, v), [0, 0, 0], {}, (u, v) => 0.5 - 0.5 * sq(u, v))];
}
function bBridge(part, kit) {
  const F = SF(kit); const g = kit.group(); const L = num(part, 'length', 8);
  for (const z of [-L / 2, L / 2]) { const e = F.panel(2.6, 0.6, 0.6, 'navy', 0.1); at(e, 0, -0.3, z); g.add(e); g.add(at(kit.sphere(0.12, glowMat(kit, chanColor(chan(part)))), 0, 0.3, z)); }
  const deck = kit.group(); const d = kit.box(2.2, 0.12, L, kit.mat(CYAN, { transparent: true, opacity: 0.55, emissive: CYAN, emissiveIntensity: 0.9, depthWrite: false })); d.castShadow = false; d.geometry.translate(0, 0, L / 2); deck.add(d); for (const s of [-1, 1]) { const st = F.glowStrip(L, 'glow', 0.08); st.rotation.y = Math.PI / 2; at(st, s * 1.1, 0.1, L / 2); deck.add(st); } deck.position.z = -L / 2; g.add(deck);
  g.userData.refs = { deck }; return g;
}
function bGrid(part, kit) {
  const F = SF(kit); const g = kit.group(); const w = num(part, 'width', 4);
  for (const s of [-1, 1]) { g.add(at(F.panel(0.4, 2.6, 0.5, 'navy', 0.08), s * (w / 2 + 0.2), 0, 0)); g.add(at(F.trim(0.42, 0.12, 0.52, 'accent'), s * (w / 2 + 0.2), 2.4, 0)); }
  const beams = []; for (let i = 0; i < 5; i++) { const b = kit.box(w, 0.06, 0.06, kit.mat(RED, { emissive: RED, emissiveIntensity: 1.4 })); b.castShadow = false; at(b, 0, 0.3 + i * 0.5, 0); g.add(b); beams.push(b); }
  g.userData.refs = { beams }; return g;
}
function bTractor(part, kit) {
  const F = SF(kit); const g = kit.group(); const L = num(part, 'length', 10);
  g.add(F.panel(1.8, 0.4, 1.4, 'navy', 0.1)); g.add(at(F.panel(1.4, 1.4, 0.8, 'hull', 0.2), 0, 0.4, -0.2));
  const em = ringFlat(kit, 0.55, 0.1, F.m('accent')); em.rotation.x = Math.PI / 2; at(em, 0, 1.2, 0.25); em.rotation.x = Math.PI / 2; g.add(em); const lens = kit.sphere(0.4, glowMat(kit, LIME)); at(lens, 0, 0.8, 0.15); g.add(lens);
  const cone = kit.cone(1.6, L, kit.mat(LIME, { transparent: true, opacity: 0.14, emissive: LIME, emissiveIntensity: 0.5, depthWrite: false }), 16); cone.geometry.translate(0, -L, 0); cone.geometry.rotateX(-Math.PI / 2); cone.castShadow = false; const cg = kit.group(cone); at(cg, 0, 1.2, 0.3); g.add(cg);
  g.userData.refs = { cone: cg }; return g;
}
function bRail(part, kit) {
  const F = SF(kit); const g = kit.group(); g.add(F.panel(2, 0.3, 6, 'navy', 0.08));
  for (const s of [-1, 1]) g.add(at(F.trim(0.12, 0.12, 5.8, 'accent'), s * 0.6, 0.3, 0));
  for (let z = -2; z <= 2.5; z += 1.5) g.add(at(F.glowStrip(0.9, 'glow', 0.05), 0, 0.31, z));
  const sled = kit.group(F.panel(1.4, 0.3, 1.0, 'hull', 0.1), at(F.trim(1.42, 0.08, 0.2, 'accent'), 0, 0.25, 0.45)); at(sled, 0, 0.3, -2.2); g.add(sled);
  const ar = kit.cone(0.4, 0.6, glowMat(kit, ORANGE), 3); at(ar, 0, 0.35, 2.6, Math.PI / 2); g.add(ar);
  g.userData.refs = { sled }; return g;
}
function bRing(part, kit) {
  const F = SF(kit); const g = kit.group(); const R = 6;
  const hub = kit.cyl(1.4, 1.6, 1.0, F.m('navy'), 20); g.add(hub); g.add(at(kit.cyl(0.7, 0.7, 0.2, glowMat(kit, CYAN), 16), 0, 1.0, 0));
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const s = F.panel(2.2, 0.4, 4.0, i % 2 ? 'hull' : 'accent', 0.1); const sg = kit.group(at(s, 0, 0.6, 0)); sg.rotation.y = a + Math.PI / 2; sg.position.set(Math.sin(a) * R, 0, Math.cos(a) * R); g.add(sg); const st = F.glowStrip(3.6, 'glow', 0.05); st.rotation.y = a + Math.PI / 2; st.position.set(Math.sin(a) * (R + 1.12), 0.8, Math.cos(a) * (R + 1.12)); g.add(st); }
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 8; const sp = F.trim(R - 1.5, 0.15, 0.15, 'metal'); sp.rotation.y = a + Math.PI / 2; sp.geometry.translate((R - 1.5) / 2 + 1.4, 0, 0); at(sp, 0, 0.62, 0); sp.rotation.y = -a + Math.PI / 2; g.add(sp); }
  return g;
}
function cRing() { const R = 6, out = [cyl(1.6, 1.0)]; for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)); const w = 2.2 * c + 4 * s, d = 2.2 * s + 4 * c; out.push(box(Math.max(2.2, w * 0.9), 1.0, Math.max(2.2, d * 0.9), [Math.sin(a) * R, 0, Math.cos(a) * R])); } return out; }
function bDoor(W, H) {
  return (part, kit) => {
    const F = SF(kit); const g = kit.group();
    for (const s of [-1, 1]) g.add(at(F.panel(0.7, H + 0.1, 1.0, 'hull', 0.08), s * (W / 2 + 0.35), 0, 0)); g.add(at(F.panel(W + 1.4, 0.7, 1.0, 'navy', 0.08), 0, H + 0.1, 0));
    const door = kit.group(); door.add(F.panel(W, H, 0.4, 'navy', 0.06)); for (let i = 0; i < 5; i++) door.add(at(F.trim(W * 0.98, 0.16, 0.42, i % 2 ? 'accent' : 'hull'), 0, 0.3 + i * (H - 0.6) / 4, 0)); door.add(at(F.glowStrip(W * 0.6, 'glow', 0.06), 0, H / 2, 0.22)); g.add(door);
    const light = kit.sphere(0.14, glowMat(kit, RED)); at(light, 0, H + 0.55, 0.52); light.castShadow = false; g.add(light);
    g.userData.refs = { door, light }; return g;
  };
}
function bGate(part, kit) {
  const F = SF(kit); const g = kit.group(); const c = chanColor(chan(part));
  g.add(F.panel(2.8, 0.3, 1.2, 'navy', 0.1));
  const ring = kit.torus(1.2, 0.2, F.m('hull')); at(ring, 0, 0.3, 0); g.add(ring); const ring2 = kit.torus(1.22, 0.07, glowMat(kit, c)); at(ring2, 0, 0.28, 0.12); g.add(ring2);
  const sw = kit.cyl(1.05, 1.05, 0.04, kit.mat(VIOLET, { transparent: true, opacity: 0.6, emissive: VIOLET, emissiveIntensity: 0.9, depthWrite: false }), 24); sw.geometry.translate(0, -0.02, 0); sw.geometry.rotateX(Math.PI / 2); sw.castShadow = false; const swirl = kit.group(sw); swirl.position.y = 1.7; g.add(swirl);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; const d = kit.box(0.5, 0.06, 0.06, glowMat(kit, 0xffffff)); d.position.set(Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0.03); d.rotation.z = a + 0.6; swirl.add(d); }
  g.userData.refs = { swirl }; return g;
}
function bPad(part, kit) {
  const F = SF(kit); const g = kit.group(); g.add(kit.cyl(2.8, 3.0, 0.4, F.m('navy'), 8)); g.add(at(kit.cyl(2.4, 2.4, 0.05, F.m('hull'), 8), 0, 0.4, 0));
  const H = kit.group(at(F.trim(0.3, 0.04, 2.0, 'accent'), -0.6, 0, 0), at(F.trim(0.3, 0.04, 2.0, 'accent'), 0.6, 0, 0), at(F.trim(1.0, 0.04, 0.3, 'accent'), 0, 0, 0)); at(H, 0, 0.45, 0); g.add(H);
  const lights = []; for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const l = kit.sphere(0.12, glowMat(kit, i % 2 ? CYAN : ORANGE)); l.position.set(Math.sin(a) * 2.7, 0.4, Math.cos(a) * 2.7); l.castShadow = false; g.add(l); lights.push(l); }
  g.userData.refs = { lights }; return g;
}
function bFuel(part, kit) {
  const F = SF(kit); const g = kit.group(); g.add(kit.capsule(0.6, 0.6, kit.mat(RED)));
  for (const y of [0.45, 1.25]) { const r = ringFlat(kit, 0.62, 0.06, F.m('light')); at(r, 0, y, 0); g.add(r); }
  const cap = kit.cyl(0.18, 0.2, 0.2, F.m('metal'), 10); at(cap, 0, 1.75, 0); g.add(cap);
  const sym = kit.box(0.5, 0.18, 0.04, glowMat(kit, 0xffd23f)); at(sym, 0, 0.85, 0.6); sym.castShadow = false; g.add(sym);
  return g;
}
function bTurret(part, kit) {
  const F = SF(kit); const g = kit.group(); g.add(kit.cyl(1.1, 1.3, 0.5, F.m('navy'), 12)); g.add(at(F.trim(2.3, 0.08, 0.08, 'accent'), 0, 0.45, 0));
  const head = kit.group(); head.add(at(kit.cyl(0.3, 0.4, 0.6, F.m('metal'), 10), 0, 0.5, 0)); head.add(at(F.panel(1.4, 0.6, 1.0, 'hull', 0.15), 0, 1.05, 0.1));
  for (const s of [-0.35, 0.35]) { const b = kit.cyl(0.08, 0.1, 1.2, F.m('navy'), 8); b.geometry.rotateX(Math.PI / 2); at(b, s, 1.3, 0.5); head.add(b); head.add(at(kit.sphere(0.07, glowMat(kit, CYAN)), s, 1.3, 1.72)); }
  head.add(at(F.panel(0.8, 0.5, 0.06, kit.mat(0x9feaff, { transparent: true, opacity: 0.5 }), 0.03), 0, 1.4, -0.4));
  head.add(at(F.panel(0.6, 0.12, 0.5, 'accent', 0.04), 0, 0.5, -0.9));
  g.add(head); g.userData.refs = { head }; return g;
}
function bDish(part, kit) {
  const F = SF(kit); const g = kit.group(); g.add(F.panel(1.8, 0.5, 1.8, 'navy', 0.12)); g.add(at(kit.cyl(0.25, 0.3, 1.2, F.m('metal'), 10), 0, 0.5, 0));
  const head = kit.group(); const d = kit.cone(1.4, 0.55, F.m('hull'), 20); d.geometry.rotateX(-Math.PI / 2 - 0.5); at(d, 0, 2.0, 0); head.add(d); const st = kit.cyl(0.03, 0.03, 1.0, F.m('metal'), 6); st.rotation.x = 1.1; at(st, 0, 2.0, 0.1); head.add(st);
  const lamp = kit.sphere(0.13, glowMat(kit, LIME)); at(lamp, 0, 2.4, 0.95); head.add(lamp); g.add(head);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const m = kit.box(0.08, 0.04, 0.2, i === num(part, 'target', 3) ? glowMat(kit, LIME) : F.m('accent')); m.position.set(Math.sin(a) * 0.82, 0.5, Math.cos(a) * 0.82); m.rotation.y = a; g.add(m); }
  g.userData.refs = { head, lamp }; return g;
}
function bReactor(part, kit) {
  const F = SF(kit); const g = kit.group(); g.add(F.panel(2.4, 0.6, 2.4, 'navy', 0.12)); g.add(at(F.panel(2.0, 0.4, 2.0, 'navy', 0.1), 0, 2.6, 0));
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; g.add(at(F.panel(0.3, 2.2, 0.3, 'hull', 0.06), Math.sin(a) * 0.95, 0.5, Math.cos(a) * 0.95)); }
  const core = kit.cyl(0.6, 0.6, 2.0, kit.mat(0xff9a2e, { emissive: ORANGE, emissiveIntensity: 0.9, transparent: true, opacity: 0.9 }), 16); at(core, 0, 0.6, 0); g.add(core);
  g.add(at(F.trim(2.44, 0.1, 2.44, 'accent'), 0, 0.42, 0));
  g.userData.refs = { core }; return g;
}
function bPod(part, kit) {
  const F = SF(kit); const g = kit.group(); g.add(kit.cyl(1.2, 1.3, 0.4, F.m('navy'), 12));
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; const f = F.panel(0.2, 2.2, 0.6, 'hull', 0.05); f.rotation.y = a; f.position.set(Math.sin(a) * 1.1, 0.4, Math.cos(a) * 1.1); g.add(f); }
  const ring = ringFlat(kit, 1.0, 0.08, F.m('accent')); at(ring, 0, 0.45, 0); g.add(ring);
  const lamp = kit.sphere(0.15, glowMat(kit, ORANGE)); at(lamp, 0, 2.6, 0); lamp.castShadow = false; g.add(lamp);
  g.add(at(thruster(kit, 0.4, 0.3), 0, 0.05, 0));
  g.userData.refs = { lamp }; return g;
}
function bBeltRock(part, kit) { const F = SF(kit); const g = kit.group(); const r = rockLump(kit, 0.9, 'rock', num(part, 'seed', 1)); r.scale.y = 0.6; at(r, 0, -0.4, 0); g.add(r); g.add(at(F.panel(1.5, 0.15, 1.5, 'dust', 0.07), 0, 0.5, 0)); return g; }
function bBelt(part, kit) {
  const F = SF(kit); const g = kit.group(); const L = num(part, 'length', 16);
  for (const s of [-1, 1]) { const b = F.panel(1.2, 1.2, 1.2, 'navy', 0.15); at(b, s * (L / 2 + 0.8), -0.2, 0); g.add(b); g.add(at(kit.sphere(0.25, glowMat(kit, CYAN)), s * (L / 2 + 0.8), 1.0, 0)); }
  const line = kit.box(L, 0.04, 0.04, kit.mat(CYAN, { transparent: true, opacity: 0.4, emissive: CYAN, depthWrite: false })); line.userData.passable = 'guide light'; line.castShadow = false; at(line, 0, 0.2, 0); g.add(line);
  return g;
}
function bSail(part, kit) {
  const F = SF(kit); const g = kit.group(); g.add(F.panel(3.4, 0.3, 3.4, 'hull', 0.1)); g.add(at(F.trim(3.44, 0.08, 3.44, 'accent'), 0, 0.25, 0));
  g.add(at(kit.cyl(0.08, 0.08, 3, F.m('metal'), 6), 1.5, 0.3, 1.5));
  const sail = kit.group(); const s = kit.box(2.4, 2.0, 0.03, kit.mat(0xffe08a, { emissive: 0xffb02e, emissiveIntensity: 0.4, transparent: true, opacity: 0.85, side: kit.THREE.DoubleSide })); s.castShadow = false; at(s, -1.2, 0, 0); sail.add(s); at(sail, 1.5, 2.2, 1.5); g.add(sail);
  g.userData.refs = { sail }; return g;
}
function bDebris(part, kit) {
  const F = SF(kit); const g = kit.group(); const R = num(part, 'radius', 6);
  const ring = kit.group(ringFlat(kit, R, 0.06, kit.mat(ORANGE, { transparent: true, opacity: 0.5, emissive: ORANGE, depthWrite: false }))); at(ring, 0, 0.05, 0); g.add(ring);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const w = kit.box(0.6, 0.04, 0.2, kit.mat(0xffd23f, { emissive: 0xffd23f, emissiveIntensity: 0.6 })); w.position.set(Math.sin(a) * R, 0.06, Math.cos(a) * R); w.rotation.y = a; ring.add(w); }
  g.add(rockLump(kit, 0.4, 'rock', 4));
  g.userData.refs = { ring }; return g;
}
function bHolo(part, kit) {
  const F = SF(kit); const g = kit.group(); g.add(kit.cyl(0.6, 0.7, 0.4, F.m('navy'), 12)); g.add(at(kit.cyl(0.45, 0.45, 0.05, glowMat(kit, CYAN), 16), 0, 0.4, 0));
  const fig = kit.group(); const hm = kit.mat(CYAN, { transparent: true, opacity: 0.55, emissive: CYAN, emissiveIntensity: 0.8, depthWrite: false });
  fig.add(at(kit.capsule(0.2, 0.35, hm), 0, 0, 0)); fig.add(at(kit.sphere(0.2, hm), 0, 0.75, 0)); fig.add(at(kit.box(0.45, 0.06, 0.2, hm), 0, 1.02, 0.05)); at(fig, 0, 1.0, 0); g.add(fig);
  const beam = kit.cone(0.6, 1.4, kit.mat(CYAN, { transparent: true, opacity: 0.1, emissive: CYAN, depthWrite: false }), 12); beam.castShadow = false; at(beam, 0, 0.45, 0); beam.scale.y = -1; beam.position.y = 1.85; g.add(beam);
  g.userData.refs = { fig };
  g.userData.signRead = readInfo(part, { text: part?.props?.text ?? 'Commander Vega: "Cadet! Reach the beacon before the Admiral does!"', info: { hidden: true }, read: 'always', bubbleY: 2.3, color: CYAN, label: 'Hologram', voice: { pitch: 1.3, rate: 2.4 } }); // fx_signs: replay the message in the dialogue box
  return g;
}
function bVacuum(part, kit) { const F = SF(kit); const g = kit.group(); g.add(F.panel(1.2, 0.3, 1.2, 'navy', 0.08)); const b = kit.sphere(0.4, glassMat(kit, 0xbff6ff, 0.5)); at(b, 0, 0.3, 0); g.add(b); g.add(at(kit.box(0.5, 0.1, 0.06, glowMat(kit, RED)), 0, 0.7, 0.35)); return g; }
function bVent(part, kit) {
  const F = SF(kit); const g = kit.group(); g.add(kit.cyl(0.9, 1.0, 0.4, F.m('navy'), 16)); const grill = kit.cyl(0.7, 0.7, 0.04, F.m('metal'), 16); at(grill, 0, 0.4, 0); g.add(grill);
  for (let i = -2; i <= 2; i++) g.add(at(F.trim(1.3 - Math.abs(i) * 0.2, 0.05, 0.06, 'navy'), 0, 0.43, i * 0.22));
  const spin = kit.group(); for (let i = 0; i < 3; i++) { const b = kit.box(1.1, 0.03, 0.14, glowMat(kit, CYAN, 0.6)); b.rotation.y = (i / 3) * Math.PI; spin.add(b); } at(spin, 0, 0.3, 0); g.add(spin);
  const col = kit.cyl(0.8, 0.9, 3, kit.mat(0xdff8ff, { transparent: true, opacity: 0.1, emissive: 0xbff6ff, depthWrite: false }), 16); col.castShadow = false; at(col, 0, 0.45, 0); g.add(col);
  g.userData.refs = { spin }; return g;
}
function bPlant(part, kit) {
  const F = SF(kit); const g = kit.group(); g.add(kit.cyl(0.55, 0.45, 0.6, F.m('hull'), 12)); g.add(at(F.trim(1.12, 0.08, 1.12, 'accent'), 0, 0.5, 0));
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; const l = kit.blob(0.25, kit.mat(0x52d06a), undefined, 0.6, 1.4, 0.3); l.rotation.set(0.4, a, 0); l.position.set(Math.sin(a) * 0.25, 0.55, Math.cos(a) * 0.25); g.add(l); }
  const spin = kit.group(); for (let i = 0; i < 3; i++) { const b = kit.sphere(0.22 - i * 0.04, glassMat(kit, 0xbff6ff, 0.5)); b.position.set(Math.sin(i * 2.1) * 0.25, 1.2 + i * 0.35, Math.cos(i * 2.1) * 0.25); spin.add(b); } g.add(spin);
  const flower = kit.sphere(0.18, glowMat(kit, CYAN, 0.6)); at(flower, 0, 1.0, 0); g.add(flower);
  g.userData.refs = { spin }; return g;
}
function bZoneBox(part, kit) {
  const g = kit.group(); const w = num(part, 'radius', 4); const h = num(part, 'height', 4);
  const s = kit.cyl(w, w, h, kit.mat(0xbff6ff, { transparent: true, opacity: 0.08, emissive: CYAN, emissiveIntensity: 0.3, depthWrite: false, side: kit.THREE.DoubleSide }), 24); s.castShadow = false; g.add(s);
  const r = ringFlat(kit, w, 0.05, glowMat(kit, CYAN, 0.6)); at(r, 0, 0.05, 0); g.add(r); const r2 = ringFlat(kit, w, 0.05, glowMat(kit, CYAN, 0.6)); at(r2, 0, h, 0); g.add(r2);
  return g;
}
function bFoam(part, kit) { const g = kit.group(); const m = kit.mat(0xeefaff, { emissive: 0x9feaff, emissiveIntensity: 0.25 }); g.add(kit.blob(1.0, m, undefined, 1.1, 0.35, 1.1)); for (const [x, z] of [[0.6, 0.3], [-0.5, 0.4], [0.1, -0.6]]) g.add(at(kit.blob(0.45, m, undefined, 1, 0.6, 1), x, 0.25, z)); return g; }
function bShield(part, kit) { const g = kit.group(); const s = kit.sphere(1.15, kit.mat(CYAN, { transparent: true, opacity: 0.2, emissive: CYAN, emissiveIntensity: 0.7, depthWrite: false })); s.castShadow = false; at(s, 0, -0.25, 0); g.add(s); const r = ringFlat(kit, 1.18, 0.03, glowMat(kit, CYAN)); at(r, 0, 0.9, 0); g.add(r); return g; }

export const MECHS = [
  M('gravity_lift', 'Gravity Lift', 'Anti-grav column that floats you (and props) upward', [2.6, 8, 2.6], bLift, () => [box(2.6, 0.35, 2.6)], GravityLift,
    { props: { height: N('Height', 8, 2, 30, 0.5), power: N('Lift speed', 12, 4, 30, 0.5), mode: SEL('Mode', ['always', 'signal'], 'always'), channel: CH() }, tags: ['lift', 'elevator', 'antigrav', 'updraft'] }),
  M('lowgrav_bubble', 'Low-Grav Bubble', 'Bubble zone where gravity is weak: floaty jumps, drifting props', [12, 12, 12], bZone(6, 'zone'), () => [], LowGravZone,
    { props: { radius: N('Radius', 6, 2, 20, 0.5), gravity: N('Gravity left', 0.35, 0, 0.9, 0.05), centerY: N('Centre height', 3, 0, 20, 0.5) }, tags: ['gravity', 'zone', 'moon'] }),
  M('planetoid', 'Planetoid', 'Tiny walkable moon with an atmosphere: low gravity and an inward pull near it', [6, 6, 6], bPlanet, cPlanet, class extends LowGravZone { constructor(part, ctx) { super(part, ctx); const s = num(part, 'size', 3); this.R = s * 2; this.cy = s; this.k = 0.3; this.pull = num(part, 'pull', 4); } },
    { category: 'land', props: { ...moonSettings,size: N('Radius', 3, 1, 10, 0.5), style: SEL('Style', ['rock', 'ice', 'gas', 'candy', 'moss'], 'rock'), pull: N('Classic pull', 4, 0, 12, 0.5) }, tags: ['planet', 'moon', 'sphere', 'gravity', 'signature'], tier: 0 }),
  M('energy_bridge', 'Energy Bridge', 'Hard-light bridge that appears while its channel is on', [2.6, 0.6, 8], bBridge, (part) => [box(2.2, 0.12, num(part, 'length', 8), [0, 0, 0]), box(2.6, 0.6, 0.6, [0, -0.3, -num(part, 'length', 8) / 2]), box(2.6, 0.6, 0.6, [0, -0.3, num(part, 'length', 8) / 2])].map((c, i) => (i === 0 ? { ...c, offset: [0, -0.06, 0] } : c)), EnergyBridge,
    { props: { channel: CH(), invert: B('Invert (on when channel off)', false), length: N('Length', 8, 2, 20, 1) }, tags: ['bridge', 'signal', 'light'] }),
  M('laser_grid', 'Laser Grid', 'Wall of laser beams: timed, signal-off or always on', [5, 2.6, 0.6], bGrid, (part) => { const w = num(part, 'width', 4); return [box(0.4, 2.6, 0.5, [-(w / 2 + 0.2), 0, 0]), box(0.4, 2.6, 0.5, [w / 2 + 0.2, 0, 0])]; }, LaserGrid,
    { props: { width: N('Width', 4, 1, 12, 0.5), mode: SEL('Mode', ['timed', 'signal', 'always'], 'timed'), period: N('Cycle (s)', 3, 1, 10, 0.5), channel: CH('Channel (off while on)') }, tags: ['laser', 'hazard', 'gate'] }),
  M('tractor_beam', 'Tractor Beam', 'Green beam that hauls you and props toward its emitter', [1.8, 2, 10], bTractor, () => [box(1.8, 1.8, 1.4, [0, 0, -0.2])], TractorBeam,
    { props: { length: N('Length', 10, 3, 30, 0.5), strength: N('Strength', 6, 1, 16, 0.5), push: B('Push instead', false), mode: SEL('Mode', ['always', 'signal'], 'always'), channel: CH() }, tags: ['beam', 'pull', 'magnet'], tier: 1 }),
  M('launch_rail', 'Launch Rail', 'Catapult rail: step on the sled to be flung forward', [2, 0.6, 6], bRail, () => [box(2, 0.3, 6)], LaunchRail,
    { props: { speed: N('Forward speed', 22, 8, 40, 1), lift: N('Upward speed', 12, 2, 30, 1) }, tags: ['catapult', 'launcher', 'cannon'] }),
  M('ring_station', 'Ring Station', 'Slowly rotating station ring you can walk on', [15, 1.6, 15], bRing, cRing, RingStation,
    { props: { speed: N('Spin (deg/s)', 12, -60, 60, 1) }, tags: ['rotating', 'platform', 'station'], tier: 1 }),
  M('airlock_door', 'Airlock Door', 'Sliding door: opens when you approach, or by signal', [4.4, 4.2, 1], bDoor(3, 3.4), () => [box(0.7, 4.2, 1, [-1.85, 0, 0]), box(0.7, 4.2, 1, [1.85, 0, 0]), box(4.4, 0.7, 1, [0, 3.5, 0]), box(3, 3.4, 0.4)], SlideDoor,
    { props: { mode: SEL('Opens', ['auto', 'signal'], 'auto'), channel: CH(), invert: B('Invert', false) }, tags: ['door', 'gate', 'airlock'] }),
  M('hangar_door', 'Hangar Door', 'Huge striped hangar door that opens on a signal', [7.4, 6.2, 1], bDoor(6, 5.4), () => [box(0.7, 6.2, 1, [-3.35, 0, 0]), box(0.7, 6.2, 1, [3.35, 0, 0]), box(7.4, 0.7, 1, [0, 5.5, 0]), box(6, 5.4, 0.4)], HangarDoor,
    { props: { mode: SEL('Opens', ['signal', 'auto'], 'signal'), channel: CH(), invert: B('Invert', false) }, tags: ['door', 'gate', 'hangar'], tier: 1 }),
  M('warp_gate', 'Warp Gate', 'Step through to exit at the other gate on the same channel. Props and shots warp too', [2.8, 3.2, 1.2], bGate, () => [box(0.4, 3, 0.6, [-1.3, 0, 0]), box(0.4, 3, 0.6, [1.3, 0, 0]), box(2.8, 0.3, 1.2)], WarpGate,
    { props: { channel: CH('Pair channel') }, tags: ['portal', 'teleport', 'warp'], tier: 1 }),
  M('landing_pad', 'Starport Landing Pad', 'Pad that sets your checkpoint, refills oxygen and repairs ships', [6, 0.5, 6], bPad, () => [cyl(2.9, 0.45)], LandingPad, { props: {}, tags: ['checkpoint', 'pad', 'refuel'] }),
  { id: 'star_fuel_tank', category: 'contraptions', label: 'Fuel Tank', description: 'Red fuel canister: hit it and stand clear!', size: [1.3, 2, 1.3], scaleMode: 'none', tier: 0, tags: ['star', 'barrel', 'explosive', 'bomb'], props: {}, buildMesh: bFuel, colliders: () => [cyl(0.62, 1.9)], create: (part, ctx) => new FuelTank(part, ctx) },
  M('turret', 'Turret Emplacement', 'Mountable twin pulse cannon. Steer left/right, attack or jump to fire', [2.6, 2, 2.6], bTurret, () => [cyl(1.2, 0.5)], Turret, { props: {}, tags: ['cannon', 'gun', 'mountable', 'turret'], tier: 1 }),
  M('comm_dish', 'Aimable Comm Dish', 'Hit or dive into it to turn it; sends a signal when it points at the green mark', [2, 3, 2], bDish, () => [cyl(0.9, 2.2)], CommDish,
    { props: { target: N('Target notch (0-7)', 3, 0, 7, 1), channel: CH() }, tags: ['puzzle', 'signal', 'switch', 'satellite'], tier: 1 }),
  M('reactor_core', 'Reactor Core', 'Hit it 3 times: it overloads, explodes and sends a signal', [2.4, 3, 2.4], bReactor, () => [box(2.4, 3, 2.4)], ReactorCore,
    { props: { hits: N('Hits to overload', 3, 1, 9, 1), fuse: N('Fuse (s)', 3, 1, 10, 0.5), channel: CH() }, tags: ['reactor', 'signal', 'explosive'], tier: 2 }),
  M('escape_pod', 'Escape Pod Launcher', 'Stand inside: after a countdown it blasts you skyward', [2.6, 2.8, 2.6], bPod, () => [box(2.4, 0.4, 2.4)], EscapePod, { props: { power: N('Launch speed', 26, 10, 50, 1) }, tags: ['launcher', 'pod', 'catapult'] }),
  M('asteroid_belt', 'Asteroid Belt Conveyor', 'Line of drifting rock platforms that carry you along', [18, 2, 2], bBelt, (part) => [-1, 1].map(s => box(1.2, 1.2, 1.2, [s * (num(part, 'length', 16) / 2 + 0.8), -0.2, 0])), AsteroidBelt,
    { props: { length: N('Length', 16, 6, 40, 1), count: N('Rocks', 5, 2, 12, 1), speed: N('Speed', 2.5, 0.5, 8, 0.5) }, tags: ['conveyor', 'moving', 'platform', 'rock'], tier: 1 }),
  M('belt_rock', 'Belt Rock', 'Drifting rock (spawned by an Asteroid Belt)', [1.6, 1, 1.6], bBeltRock, () => [box(1.5, 0.95, 1.5, [0, -0.4, 0])], BeltRock, { def: { hidden: true } }),
  M('sail_lift', 'Solar Sail Lift', 'Platform that sails upward while you stand on it, and sinks when you leave', [3.4, 4, 3.4], bSail, () => [box(3.4, 0.3, 3.4)], SailLift, { props: { height: N('Rise', 8, 2, 30, 0.5) }, tags: ['elevator', 'lift', 'platform'] }),
  M('debris_field', 'Debris Field', 'Meteor shower area: rocks rain down inside the ring', [12, 1, 12], bDebris, () => [], DebrisField,
    { props: { radius: N('Radius', 6, 2, 20, 0.5), every: N('Every (s)', 1.6, 0.4, 6, 0.1) }, tags: ['meteor', 'hazard', 'spawner'], tier: 1 }),
  M('holo_projector', 'Hologram Projector', 'Plays a recorded message when you walk up', [1.4, 2.4, 1.4], bHolo, () => [cyl(0.65, 0.4)], HoloProjector,
    { props: { text: { type: 'text', label: 'Message', default: 'Commander Vega: "Cadet! Reach the beacon before the Admiral does!"' }, radius: N('Range', 3, 1, 10, 0.5) }, tags: ['message', 'hint', 'sign', 'npc'] }),
  M('vacuum_field', 'Vacuum Field (O2 rules)', 'Turns on the oxygen meter for this level: O2 drains outside vents, bubble plants, pressure zones and landing pads', [1.2, 1, 1.2], bVacuum, () => [], VacuumField,
    { category: 'items', props: { seconds: N('Seconds of air', 60, 10, 300, 5) }, tags: ['oxygen', 'o2', 'rules', 'signature'], tier: 1 }),
  M('oxygen_vent', 'Oxygen Vent', 'Vent puffing fresh air: refills O2 and gives a little lift', [2, 3, 2], bVent, () => [cyl(1.0, 0.4)], OxygenVent,
    { props: { radius: N('Radius', 1.2, 0.5, 4, 0.1), height: N('Height', 3, 1, 10, 0.5), lift: N('Lift', 7, 0, 20, 0.5) }, tags: ['oxygen', 'o2', 'updraft'] }),
  M('bubble_plant', 'Hydroponic Bubble Plant', 'Leafy plant that breathes out oxygen bubbles. Stand close to refill O2', [1.2, 2, 1.2], bPlant, () => [cyl(0.5, 0.6)], O2Refill,
    { category: 'land', props: { radius: N('Refill radius', 1.6, 0.5, 4, 0.1) }, tags: ['plant', 'oxygen', 'o2', 'decor'] }),
  M('pressure_zone', 'Pressurised Zone', 'Cylinder of breathable air: O2 refills inside', [8, 4, 8], bZoneBox, () => [], O2Refill,
    { props: { radius: N('Radius', 4, 1, 20, 0.5), height: N('Height', 4, 1, 20, 0.5) }, tags: ['oxygen', 'o2', 'zone'] }),
  M('foam_platform', 'Freeze Foam', 'Temporary foam platform (made by the Freeze Foam Sprayer)', [2.2, 0.8, 2.2], bFoam, () => [box(2, 0.7, 2)], FoamPlatform, { category: 'land', def: { hidden: true } }),
  M('wormhole', 'Wormhole', 'Temporary portal (made by the Wormhole spell)', [2.8, 3.2, 1.2], bGate, () => [], WarpGate, { def: { hidden: true } }),
  M('shield_fx', 'Shield Bubble', 'Shield bubble effect', [2, 2, 2], bShield, () => [], ShieldFx, { def: { hidden: true } }),
];

// Rigid assemblies leave the spaces between struts and inside rings open.
for (const def of MECHS) {
  if (['star_ring_station', 'star_warp_gate', 'star_escape_pod'].includes(def.id)) def.fitSolids = 'replace';
}
