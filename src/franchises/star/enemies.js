import {startPulse,drawPulse,pulseMesh} from '../../play/pulseMesh.js';
// Starhopper Squadron enemies. Every foe shares StarFoe (hp, resist/weak, shield-projector bubble, shooting helpers).
import * as THREE from 'three';
import { EnemyBase, fwd, yawOf, num, styleFor } from '../../parts/enemies_base.js';
import { Patroller } from '../../parts/enemies_ai.js';
import { shaftContact } from '../../parts/clockworkContacts.js';
import { homeLevel, surfaceHeight, surfaceSite, surfaceLine, hitsLine, strikeGuide, sweepTube, drawSweep } from '../../parts/bossPath.js';
import { capsuleHitsPlayer } from '../../parts/mech_util.js';
import { MASK } from '../../core/constants.js';
import { SF, ringFlat, saucer, visor, antenna, thruster, glowMat, glassMat, at, rockLump, CYAN, ORANGE, NAVY, RED, LIME, VIOLET } from './models.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
const rnd = (a, b) => a + Math.random() * (b - a);
const N = (label, d, min, max, step = 1) => ({ type: 'number', label, default: d, min, max, step });
const B = (label, d) => ({ type: 'bool', label, default: d });

// ============================================================ base
export class StarFoe extends EnemyBase {
  constructor(part, ctx, o = {}) {
    super(part, ctx, o);
    this.isStarFoe = true;
    this.maxHp = this.hp = Math.max(1, num(this.props.hp, o.hp ?? 1));
    this.resist = o.resist || null; this.weak = o.weak || null;
    this.shieldT = 0; this.fireCd = rnd(0.8, 1.8); this.hoverY = 0;
  }
  dmgOf(hit) {
    const k = hit?.kind; let d = Number.isFinite(hit?.damage) ? hit.damage : 1;
    if (k === 'star' || k === 'crush') return 99;
    if (this.resist && this.resist[k] != null) d *= this.resist[k];
    if (this.weak && this.weak[k] != null) d *= this.weak[k];
    return d;
  }
  // return true to deflect a hit (front shields, phase states...)
  blocks(hit) { return false; }
  deflect(hit) {
    this.sfx('clang', { pitch: 1.3 }); this.fx('sparkle', this.center(), { count: 6, color: CYAN }); this.poke(0.3);
    const pr = hit?.projectile; if (pr && pr.alive && !pr._done) { try { pr.body.vel.multiplyScalar(-0.8); pr.owner = this; pr.fromPlayerShot = false; pr.hitSet?.clear?.(); } catch (e) {} }
  }
  onHit(hit, ctx = this.ctx) {
    if (this.dead || this.dying) return false;
    if (this.shieldT > 0 && hit?.kind !== 'star') { this.deflect(hit); return false; }
    if (this.blocks(hit)) { this.deflect(hit); return false; }
    if (this.invuln > 0) return false;
    const d = this.dmgOf(hit);
    if (d <= 0) { this.deflect(hit); return false; }
    this.hp -= d; this.hurtFlash(0.4); this.poke(-0.6);
    if (this.hp <= 0) { if (this.beforeDeath?.(hit)) return true; this.die(this.deathStyle?.(hit) ?? styleFor(hit?.kind), hit); return true; }
    this.invuln = 0.3; this.onHurt?.(hit);
    const dir = hit?.dir; if (dir?.isVector3 && !this.heavy) { this.body.vel.x += dir.x * 4; this.body.vel.z += dir.z * 4; }
    this.sfx('kick', { pitch: 1.2 });
    return true;
  }
  aim(out = _a, from = this.center(_b), lead = 0) {
    const p = this.plr(); if (!p) return out.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    out.set(p.pos.x + (p.vel?.x ?? 0) * lead - from.x, p.pos.y + 0.9 - from.y, p.pos.z + (p.vel?.z ?? 0) * lead - from.z);
    return out.normalize();
  }
  shoot(proj = 'star_enemy_bolt', dir = null, from = null, speedMul = 1) {
    const f = from ? from.clone() : this.center(new THREE.Vector3()).addScaledVector(fwd(this.yaw, _c), this.body.radius + 0.3);
    const d = (dir || this.aim(_d, f)).clone();
    try { this.ctx.combat?.fire?.(proj, { from: f, dir: d, owner: this, speedMul }); } catch (e) {}
    this.sfx('laser', { pitch: 1.2 + Math.random() * 0.2, volume: 0.6 }); this.fx('muzzle', f, { count: 3, size: 0.4, color: RED });
  }
  hover(dt, targetY, k = 6) {
    // All Star hover targets use home.y + altitude.
    targetY += homeLevel(this) - this.home.y;
    const v = this.body.vel;
    v.y += ((targetY - this.pos.y) * k - v.y) * Math.min(1, dt * 5);
  }
  // the shield-projector bubble (lazily created, shared look)
  updateShield(dt) {
    if (this.shieldT > 0) this.shieldT -= dt;
    const on = this.shieldT > 0;
    if (on && !this._bubble) {
      const kit = this.ctx.kit; if (!kit) return;
      const h = this.body.height / this.sc; const r = Math.max(h, this.body.radius * 2 / this.sc) * 0.75;
      const b = kit.sphere(r, kit.mat(CYAN, { transparent: true, opacity: 0.25, emissive: CYAN, emissiveIntensity: 0.6, depthWrite: false })); b.position.y = h / 2 - r; b.castShadow = false;
      this.object3D.add(b); this._bubble = b;
    }
    if (this._bubble) { this._bubble.visible = on; if (on) this._bubble.scale.setScalar(1 + Math.sin(this.t * 8) * 0.04); }
  }
  update(dt, ctx) { super.update(dt, ctx); if (!this._removed) this.updateShield(dt); }
}

// ============================================================ 1. Blip: saucer drone, strafes + zaps
class Blip extends StarFoe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.55, height: 0.7, gravity: 0, hp: 1 }); this.alt = num(this.props.altitude, 2.5); this.side = 1; this.sideT = rnd(1, 2.5); }
  think(dt) {
    const d = this.toPlayer(_a);
    const ty = this.home.y + this.alt + Math.sin(this.t * 2) * 0.25;
    this.hover(dt, ty);
    if (d < 16) {
      this.turnToPlayer(5, dt);
      if ((this.sideT -= dt) <= 0) { this.side = -this.side; this.sideT = rnd(1, 2.2); }
      const want = d > 8 ? 1 : d < 5 ? -1 : 0;
      const sx = -_a.z * this.side * 3.5 + _a.x * want * 3, sz = _a.x * this.side * 3.5 + _a.z * want * 3;
      this.body.vel.x += (sx - this.body.vel.x) * Math.min(1, dt * 3); this.body.vel.z += (sz - this.body.vel.z) * Math.min(1, dt * 3);
      if (this.pos.distanceTo(this.home) > 12) { this.body.vel.x += (this.home.x - this.pos.x) * dt; this.body.vel.z += (this.home.z - this.pos.z) * dt; }
      if ((this.fireCd -= dt) <= 0) { this.fireCd = rnd(1.6, 2.4); this.glow = 0; this.shoot(); }
      else this.glow = this.fireCd < 0.4 ? 0.8 : 0;
    } else { this.stopH(dt, 6); this.yaw += dt * 0.8; }
  }
  animate() { this.rig.spin.rotation.z = -this.body.vel.x * 0.04; if (this.rig.ring) this.rig.ring.rotation.y = this.t * 3; }
}
// ============================================================ 2. Trundle-bot: front shield, hit from behind
class Trundle extends Patroller {
  constructor(part, ctx) { super(part, ctx, { radius: 0.6, height: 1.0, speed: 1.6 }); Object.assign(this, { isStarFoe: true, shieldT: 0, maxHp: 2, hp: num(this.props.hp, 2) }); }
  think(dt) {
    const d = this.toPlayer(_a);
    if (d < 7 && Math.abs(this.playerDY()) < 2) { this.turnToPlayer(2.2, dt); if (!this.ledgeAhead(0.4)) this.walk(this.speed * 1.4); else this.stopH(dt); }
    else this.patrolStep(dt);
  }
  frontal(hit) {
    if (!hit || hit.kind === 'star' || hit.kind === 'explosion' || hit.kind === 'pound' || hit.kind === 'stomp' || hit.kind === 'crush') return false;
    const f = fwd(this.yaw, _c); let dx, dz;
    if (hit.dir?.isVector3 && (hit.dir.x || hit.dir.z)) { dx = -hit.dir.x; dz = -hit.dir.z; }
    else { const fp = hit.from?.pos ?? this.plr()?.pos; if (!fp) return false; dx = fp.x - this.pos.x; dz = fp.z - this.pos.z; }
    const l = Math.hypot(dx, dz) || 1; return (f.x * dx + f.z * dz) / l > 0.25;
  }
  onHit(hit, ctx) { return StarFoe.prototype.onHit.call(this, hit, ctx); }
  blocks(hit) { return this.frontal(hit); }
  deflect(hit) { StarFoe.prototype.deflect.call(this, hit); if (hit?.from === this.plr() && hit.kind === 'dive') this.hurtPlayer(1, 1); }
  dmgOf(hit) { return StarFoe.prototype.dmgOf.call(this, hit); }
  update(dt, ctx) { super.update(dt, ctx); if (!this._removed) StarFoe.prototype.updateShield.call(this, dt); }
  animate(dt) { this.waddle(null, 8, 0.05); if (this.rig.tread) for (const t of this.rig.tread) t.rotation.x -= Math.hypot(this.body.vel.x, this.body.vel.z) * dt * 3; }
}
// ============================================================ 3. Zap Trooper: keeps distance, 3-shot bursts
class ZapTrooper extends StarFoe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.4, hp: 2 }); this.burst = 0; this.burstT = 0; this.strafe = 1; }
  think(dt) {
    const d = this.toPlayer(_a);
    if (d > 18) { this.stopH(dt); return; }
    this.turnToPlayer(6, dt);
    if (this.state === 'duck') { this.stopH(dt, 40); if (this.stateT > 0.8) this.setState('idle'); return; }
    const want = d > 9 ? 1 : d < 6 ? -1 : 0;
    if (this.stateT > 1.5) { this.strafe = -this.strafe; this.stateT = 0; }
    const sp = 2.4;
    const vx = (_a.x * want - _a.z * this.strafe * 0.7) * sp, vz = (_a.z * want + _a.x * this.strafe * 0.7) * sp;
    if (this.ledgeAhead(0.5)) this.stopH(dt); else { this.body.vel.x = vx; this.body.vel.z = vz; }
    if (this.burst > 0) { if ((this.burstT -= dt) <= 0) { this.burst--; this.burstT = 0.18; this.shoot('star_enemy_bolt', null, null, 1.15); } }
    else if ((this.fireCd -= dt) <= 0 && d < 15) { this.fireCd = rnd(2.2, 3); this.burst = 3; this.burstT = 0.45; this.showAlert(0.4); }
    this.glow = this.burst > 0 && this.burstT > 0.3 ? 0.7 : 0;
  }
  onHurt() { this.setState('duck'); this.burst = 0; this.poke(-0.8); }
  animate() { const s = Math.hypot(this.body.vel.x, this.body.vel.z); this.rig.spin.rotation.z = Math.sin(this.t * 12) * 0.06 * Math.min(1, s); if (this.rig.gun) this.rig.gun.rotation.x = this.burst > 0 ? -0.2 : 0; }
}
// ============================================================ 4. Orbiter: circles home, drops mines
class Orbiter extends StarFoe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.6, height: 0.8, gravity: 0, hp: 2 }); this.R = num(this.props.radius, 5); this.ang = rnd(0, 6.28); this.mineCd = 3; }
  think(dt) {
    this.ang += dt * (5 / Math.max(2, this.R)) * 0.8;
    const tx = this.home.x + Math.sin(this.ang) * this.R, tz = this.home.z + Math.cos(this.ang) * this.R;
    this.body.vel.x = (tx - this.pos.x) * 4; this.body.vel.z = (tz - this.pos.z) * 4;
    this.hover(dt, this.home.y + num(this.props.altitude, 3.5) + Math.sin(this.t * 1.5) * 0.3);
    this.yaw = this.ang + Math.PI / 2;
    if ((this.mineCd -= dt) <= 0 && this.toPlayer() < 18) {
      this.mineCd = num(this.props.mineEvery, 4);
      if (this.mines?.filter((m) => m.alive && !m.dead).length >= 3) return;
      const m = this.ctx.spawn?.('star_mag_mine', { pos: [this.pos.x, this.pos.y - 0.6, this.pos.z], props: { dropped: true } });
      if (m) { (this.mines ||= []).push(m); this.sfx('jump2', { pitch: 0.7 }); }
    }
  }
  animate(dt) { if (this.rig.ring) this.rig.ring.rotation.z += dt * 4; }
}
// ============================================================ 5. Gravi-Jelly: pulls you in, pops on stomp
class GraviJelly extends StarFoe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.7, height: 1.1, gravity: 0, hp: 1 }); this.pull = num(this.props.pull, 5); this.weak = { stomp: 3, pound: 3 }; }
  think(dt) {
    this.hover(dt, this.home.y + 1.2 + Math.sin(this.t * 1.7) * 0.35);
    this.stopH(dt, 4);
    const p = this.plr(); if (!p) return;
    const d = this.toPlayer(_a);
    if (d < 7 && d > 0.5 && Math.abs(this.playerDY()) < 4) {
      const k = this.pull * (1 - d / 7);
      p.addExternalVelocity?.({ x: -_a.x * k, y: 0, z: -_a.z * k });
      if (Math.random() < dt * 8) this.fx('magic', p.pos.clone().setY(p.pos.y + 0.6), { count: 1, color: VIOLET });
    }
  }
  animate() { const s = 1 + Math.sin(this.t * 4) * 0.08; this.rig.inner.scale.set(s, 2 - s, s); if (this.rig.tent) this.rig.tent.forEach((t, i) => { t.rotation.x = Math.sin(this.t * 3 + i) * 0.4; }); }
}
// ============================================================ 6. Mag-Mine: homes, explodes
class MagMine extends StarFoe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 0.9, gravity: this0(part) ? 18 : 0, hp: 1, stompable: false, contactDamage: 0 }); this.armed = false; this.boomT = 0; this.home.y += 0; }
  think(dt) {
    const d = this.toPlayer(_a); const p = this.plr();
    if (this.gravity === 0) this.hover(dt, this.home.y + 0.8 + Math.sin(this.t * 2) * 0.15);
    if (!this.armed && d < num(this.props.range, 7)) { this.armed = true; this.showAlert(); this.sfx('switch'); }
    if (this.armed) {
      this.boomT += dt; this.glow = Math.sin(this.boomT * (6 + this.boomT * 6)) > 0 ? 0.9 : 0.1; this.glowColor.setHex(RED);
      const sp = 3.6; if (p) { _b.set(p.pos.x - this.pos.x, p.pos.y + 0.6 - this.pos.y, p.pos.z - this.pos.z); const l = _b.length(); if (l > 0.01) _b.multiplyScalar(sp / l); this.body.vel.x = _b.x; this.body.vel.z = _b.z; if (this.gravity === 0) this.body.vel.y = _b.y; }
      if (d < 0.9 && Math.abs(this.playerDY()) < 1.6 || this.boomT > 4.5) this.blow();
    }
  }
  blow() { if (this.dead) return; this.explode(2.4, 1); this.die('poof'); }
  onHit(hit) { if (this.dead) return false; this.blow(); return true; }
  onTouch() { this.blow(); }
  onStomp() { this.blow(); }
  animate() { this.rig.spin.rotation.y = this.t * (this.armed ? 6 : 1.2); }
}
function this0(part) { return !!part?.props?.dropped; }
// ============================================================ 7. Laser Sentry: sweeping beam
class LaserSentry extends StarFoe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.55, height: 1.3, hp: 3, stompable: true }); this.range = num(this.props.range, 9); this.sweep = num(this.props.sweep, 90) * Math.PI / 180; this.rate = num(this.props.speed, 0.9); this.len = this.range; this.heavy = true; this.gravity = 40; }
  think(dt) {
    this.stopH(dt, 40);
    const a = this.homeYaw + Math.sin(this.t * this.rate) * this.sweep * 0.5; this.yaw = a;
    // beam: world-clipped length
    const o = _b.set(this.pos.x, this.pos.y + 0.95 * this.sc, this.pos.z), dir = fwd(a, _c);
    let len = this.range; try { const h = this.ctx.world?.raycast?.(o.clone().addScaledVector(dir, 0.6), dir, this.range, MASK.SOLID); if (h) len = h.dist + 0.6; } catch (e) {}
    this.len = len;
    const e = _d.copy(o).addScaledVector(dir, len);
    if (capsuleHitsPlayer(this.ctx, o, e, 0.12)) this.hurtPlayer(1, 1, o);
  }
  animate() { const b = this.rig.beam; if (b) { b.scale.z = this.len / this.sc; b.visible = true; b.material.opacity = 0.7 + Math.sin(this.t * 30) * 0.2; } }
}
// ============================================================ 8. Hull Crawler: clings to ceilings, drops on you
class HullCrawler extends Patroller {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.5, height: 0.6, speed: 2.2 });
    Object.assign(this, { isStarFoe: true, shieldT: 0, maxHp: 1 });
    this.ceiling = !!this.props.ceiling; if (this.ceiling) { this.gravity = 0; this.rig.spin.rotation.z = Math.PI; }
  }
  think(dt) {
    if (this.ceiling) {
      this.body.vel.y = 0; this.patrolStepCeil(dt);
      const p = this.plr(); if (p && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 1.3 && p.pos.y < this.pos.y) { this.ceiling = false; this.gravity = 40; this.showAlert(); this.sfx('whoosh'); this.rig.spin.rotation.z = 0; this.poke(0.8); }
      return;
    }
    const d = this.toPlayer(_a);
    if (d < 6 && Math.abs(this.playerDY()) < 2) { this.turnToPlayer(6, dt); if (!this.ledgeAhead(0.3)) this.walk(this.speed * 1.8); else this.stopH(dt); }
    else this.patrolStep(dt);
  }
  patrolStepCeil(dt) { const along = _a.copy(this.pos).sub(this.home).dot(this.axis); if (Math.abs(along) > this.patrol && Math.sign(along) === Math.sign(fwd(this.yaw, _b).dot(this.axis))) this.yaw += Math.PI; this.walk(this.speed); }
  onHit(hit, ctx) { return StarFoe.prototype.onHit.call(this, hit, ctx); }
  blocks() { return false; } deflect(h) { StarFoe.prototype.deflect.call(this, h); } dmgOf(h) { return StarFoe.prototype.dmgOf.call(this, h); }
  update(dt, ctx) { super.update(dt, ctx); if (!this._removed) StarFoe.prototype.updateShield.call(this, dt); }
  animate() { if (this.rig.legs) this.rig.legs.forEach((l, i) => { l.rotation.x = Math.sin(this.t * 14 + i * 1.6) * 0.5; }); }
}
// ============================================================ 9. Phase Wisp: blinks around, vulnerable after attacking
class PhaseWisp extends StarFoe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 0.9, gravity: 0, hp: 2 }); this.setState('drift'); this.diveable = false; }
  blocks(hit) { return this.state !== 'tired' && hit?.kind !== 'star' && hit?.kind !== 'explosion'; }
  think(dt) {
    const p = this.plr(); const d = this.toPlayer(_a);
    if (this.state === 'drift') {
      this.setOpacity(0.45); this.hover(dt, this.home.y + 1.5 + Math.sin(this.t * 2) * 0.4); this.stopH(dt, 5);
      if (p && d < 12 && this.stateT > 2.2) { // blink next to the player
        const a = rnd(0, 6.28); this.fx('magic', this.center(), { count: 10, color: VIOLET });
        this.pos.set(p.pos.x + Math.sin(a) * 3.5, p.pos.y + 1.2, p.pos.z + Math.cos(a) * 3.5); this.setPose(this.pos);
        this.home.y = p.pos.y - 0.3; this.sfx('zap', { pitch: 1.6 }); this.setState('wind'); this.fx('magic', this.center(), { count: 10, color: VIOLET });
      }
    } else if (this.state === 'wind') {
      this.setOpacity(0.8); this.turnToPlayer(8, dt); this.stopH(dt, 20); this.glow = 0.9; this.glowColor.setHex(VIOLET); this.hover(dt, this.home.y + 1.2);
      if (this.stateT > 0.6) { this.setState('dash'); this.aim(this.dashDir = new THREE.Vector3()); }
    } else if (this.state === 'dash') {
      this.glow = 0.4; this.body.vel.copy(this.dashDir).multiplyScalar(11);
      if (d < 0.8 && Math.abs(this.playerDY()) < 1.5) this.hurtPlayer(1);
      if (this.stateT > 0.5) { this.setState('tired'); this.body.vel.multiplyScalar(0.2); this.sfx('jump2'); }
    } else if (this.state === 'tired') {
      this.setOpacity(1); this.glow = 0; this.stopH(dt, 10); this.body.vel.y = -1; if (this.stateT > 1.6) this.setState('drift');
    }
  }
  onTouch() { if (this.state === 'dash') this.hurtPlayer(1); }
  onStomp(player) { if (this.state === 'tired') { this.bouncePlayer(12); this.onHit({ kind: 'stomp', from: player }); } }
  animate() { this.rig.spin.rotation.y = this.t * 2; if (this.rig.tail) this.rig.tail.rotation.x = Math.sin(this.t * 6) * 0.3; }
}
// ============================================================ 10. Rock Mite: splits in two
class RockMite extends Patroller {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 0.7, speed: 2.4 }); this.gen = num(this.props.gen, 0); }
  think(dt) { const d = this.toPlayer(_a); if (d < 5 && Math.abs(this.playerDY()) < 1.5) { this.turnToPlayer(5, dt); if (this.ledgeAhead(0.3)) this.stopH(dt); else this.walk(this.speed * 1.5); } else this.patrolStep(dt); }
  onDeath() {
    if (this.gen >= 1) return;
    for (const s of [-1, 1]) {
      const y = this.yaw + s * 1.2;
      const e = this.ctx.spawn?.('star_rock_mite', { pos: [this.pos.x + Math.sin(y) * 0.6, this.pos.y + 0.2, this.pos.z + Math.cos(y) * 0.6], yawRad: y, scale: [0.65, 0.65, 0.65], props: { gen: 1, patrol: 2 } });
      if (e?.body) { e.body.vel.set(Math.sin(y) * 4, 7, Math.cos(y) * 4); }
    }
    this.fx('debris', this.center(), { count: 8, color: 0x9a96a8 });
  }
  animate() { this.waddle(this.rig.feet, 18, 0.12); }
}
// ============================================================ 11. Comet Pup: ricochets off walls
class CometPup extends StarFoe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 0.7, hp: 1 }); this.speed = num(this.props.speed, 7); this.trailT = 0; }
  think(dt) {
    if (this.state === 'idle' && this.toPlayer() < 10) { this.setState('run'); this.showAlert(0.5); this.turnToPlayer(99, 1); this.sfx('whistle', { pitch: 1.6, volume: 0.4 }); }
    if (this.state !== 'run') { this.stopH(dt); this.yaw += dt * 1.5; return; }
    this.walk(this.speed);
    if (this.ledgeAhead(0.5)) { this.yaw += Math.PI * (0.75 + Math.random() * 0.5); this.poke(-0.5); }
    if ((this.trailT -= dt) <= 0) { this.trailT = 0.06; this.fx('ember', this.center(), { count: 1, color: ORANGE }); }
  }
  afterPhysics(dt) {
    const n = this.state === 'run' && this.wallHit(dt);
    if (n) { const f = fwd(this.yaw, _c); const dn = f.dot(n); f.addScaledVector(n, -2 * dn); this.yaw = yawOf(f.x, f.z); this.poke(-0.5); this.sfx('bounce', { pitch: 1.4, volume: 0.5 }); this.fx('star', this.center(), { count: 3 }); }
  }
  animate() { if (this.rig.tail) this.rig.tail.rotation.y = Math.sin(this.t * 20) * 0.5; this.rig.spin.rotation.x = this.state === 'run' ? 0.25 : 0; }
}
// ============================================================ 12. Static Nebulon: only hurt while it discharges
class Nebulon extends StarFoe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.9, height: 1.2, gravity: 0, hp: 2, stompable: false, contactDamage: 1 }); this.setState('drift'); this.R = num(this.props.zapRadius, 3.2); }
  blocks(hit) { return this.state !== 'zap' && this.state !== 'spent' && hit?.kind !== 'star'; }
  deflect() { this.fx('shock', this.center(), { count: 4, color: CYAN }); this.sfx('zap', { volume: 0.4, pitch: 1.5 }); }
  think(dt) {
    this.hover(dt, this.home.y + 1.6 + Math.sin(this.t) * 0.3);
    const d = this.toPlayer(_a); if (d < 12 && d > 2) { this.body.vel.x += (_a.x * 1.4 - this.body.vel.x) * dt * 2; this.body.vel.z += (_a.z * 1.4 - this.body.vel.z) * dt * 2; } else this.stopH(dt, 3);
    if (this.state === 'drift' && this.stateT > 2.5 && d < 9) { this.setState('charge'); this.sfx('zap'); }
    else if (this.state === 'charge') { this.glow = 0.5 + Math.sin(this.stateT * 30) * 0.4; this.glowColor.setHex(0xfff36a); if (this.stateT > 1.1) { this.setState('zap'); this.zapFx(); } }
    else if (this.state === 'zap') { this.glow = 1; if (this.stateT < 0.25 && d < this.R && Math.abs(this.playerDY() + 1) < 2.5) this.hurtPlayer(1, 1); if (this.stateT > 0.35) this.setState('spent'); }
    else if (this.state === 'spent') { this.glow = 0; if (this.stateT > 1.6) this.setState('drift'); }
  }
  zapFx() { const c = this.center(); this.fx('shock', c, { count: 18, speed: 7, color: 0xfff36a }); this.fx('ring', c, { size: this.R, color: 0xfff36a }); this.sfx('zap'); this.shake(0.15, 150); }
  animate() { this.rig.spin.rotation.y += 0.01; const s = this.state === 'charge' ? 1.1 + Math.sin(this.t * 40) * 0.05 : 1; this.rig.inner.scale.setScalar(s); if (this.rig.bolts) this.rig.bolts.visible = this.state === 'zap' || this.state === 'charge'; }
}
// ============================================================ 13. Mirror Drone: reflects shots from the front
class MirrorDrone extends StarFoe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.6, height: 1.0, gravity: 0, hp: 2 }); this.orbitA = rnd(0, 6); }
  blocks(hit) {
    if (!hit || hit.kind === 'star' || hit.kind === 'explosion' || hit.kind === 'stomp' || hit.kind === 'pound') return false;
    const f = fwd(this.yaw, _c); const dir = hit.dir?.isVector3 ? hit.dir : null; if (!dir) return false;
    return -(f.x * dir.x + f.z * dir.z) > 0.55; // straight at the mirror face
  }
  deflect(hit) {
    this.sfx('clang', { pitch: 1.6 }); this.fx('sparkle', this.center(), { count: 8, color: 0xffffff }); this.poke(0.4);
    if (hit?.projectile) this.shoot('star_enemy_bolt', null, null, 1.6); // bounce a bolt back
  }
  think(dt) {
    this.hover(dt, this.home.y + 1.8);
    this.turnToPlayer(3.5, dt);
    const d = this.toPlayer(_a); if (d < 14) { this.orbitA += dt * 0.5; const tx = -_a.z * 2, tz = _a.x * 2; this.body.vel.x += (tx + _a.x * (d - 6) * 0.5 - this.body.vel.x) * dt * 2; this.body.vel.z += (tz + _a.z * (d - 6) * 0.5 - this.body.vel.z) * dt * 2; }
    else this.stopH(dt, 4);
    if ((this.fireCd -= dt) <= 0 && d < 12) { this.fireCd = rnd(2.8, 3.6); this.shoot(); }
  }
  animate() { if (this.rig.ring) this.rig.ring.rotation.z = this.t * 2; }
}
// ============================================================ 14. Swarmling (+ hive spawner)
class Swarmling extends StarFoe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.25, height: 0.4, gravity: 0, hp: 1, contactDamage: 1 }); this.ph = rnd(0, 6.28); this.sp = rnd(4, 5.5); }
  think(dt) {
    const p = this.plr(); const tgt = _b;
    if (p && this.toPlayer() < 16) tgt.set(p.pos.x + Math.sin(this.t * 2 + this.ph) * 1.6, p.pos.y + 1.2 + Math.sin(this.t * 3 + this.ph) * 0.6, p.pos.z + Math.cos(this.t * 2 + this.ph) * 1.6);
    else tgt.set(this.home.x + Math.sin(this.t + this.ph) * 2, this.home.y + 1.5, this.home.z + Math.cos(this.t + this.ph) * 2);
    _a.copy(tgt).sub(this.pos); const l = _a.length(); if (l > 0.01) _a.multiplyScalar(this.sp / l);
    this.body.vel.lerp(_a, Math.min(1, dt * 2.5)); this.yaw = yawOf(this.body.vel.x, this.body.vel.z);
  }
  animate() { if (this.rig.wings) this.rig.wings.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * Math.sin(this.t * 40) * 0.6; }); }
}
class SwarmHive extends StarFoe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.8, height: 1.6, hp: 4, stompable: true, contactDamage: 0 }); this.kids = []; this.spawnCd = 1; this.heavy = true; }
  think(dt) {
    this.stopH(dt, 40);
    this.kids = this.kids.filter((k) => k.alive && !k.dead);
    if (this.toPlayer() < 18 && this.kids.length < num(this.props.count, 10) && (this.spawnCd -= dt) <= 0) {
      this.spawnCd = 0.5; const a = rnd(0, 6.28);
      const k = this.ctx.spawn?.('star_swarmling', { pos: [this.pos.x + Math.sin(a) * 0.5, this.pos.y + 1.5 * this.sc, this.pos.z + Math.cos(a) * 0.5] });
      if (k) { this.kids.push(k); this.poke(-0.25); this.sfx('jump2', { pitch: 1.8, volume: 0.4 }); }
    }
  }
  animate() { this.rig.inner.rotation.y = this.t * 0.6; }
}
// ============================================================ 15. Shield Projector: allies invulnerable until destroyed
class ShieldProjector extends StarFoe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.55, height: 1.5, hp: 3, stompable: true }); this.R = num(this.props.radius, 9); this.linked = []; this.heavy = true; }
  think(dt) {
    this.stopH(dt, 40);
    this.linked = this.nearbyActors(this.R).filter((e) => e.isStarFoe && !(e instanceof ShieldProjector));
    for (const e of this.linked) e.shieldT = Math.max(e.shieldT || 0, 0.25);
  }
  animate(dt) {
    if (this.rig.dish) this.rig.dish.rotation.y += dt * 2;
    const beams = this.rig.beams; if (!beams) return;
    for (let i = 0; i < beams.length; i++) {
      const b = beams[i], e = this.linked[i]; b.visible = !!e;
      if (!e) continue;
      _a.set(e.pos.x - this.pos.x, e.pos.y + e.body.height * 0.5 - this.pos.y - 1.45 * this.sc, e.pos.z - this.pos.z);
      const l = _a.length(); _a.applyAxisAngle(_b.set(0, 1, 0), -this.yaw);
      b.position.set(0, 1.45, 0); b.scale.set(1, 1, l / this.sc); b.rotation.order = 'YXZ'; b.rotation.set(-Math.atan2(_a.y, Math.hypot(_a.x, _a.z)), Math.atan2(_a.x, _a.z), 0);
    }
  }
}
// ============================================================ 16. Plasma Slug: leaves a hazard trail on the hull
class PlasmaSlug extends Patroller {
  constructor(part, ctx) { super(part, ctx, { radius: 0.55, height: 0.6, speed: 1.1 }); this.blobs = []; this.dropT = 0; this.hp = 2; this.idx = 0; }
  think(dt) {
    this.patrolStep(dt);
    if ((this.dropT -= dt) <= 0 && this.body.grounded) { this.dropT = 0.45; this.drop(); }
    for (const b of this.blobs) {
      if (b.life <= 0) continue; b.life -= dt; const k = Math.max(0, Math.min(1, b.life / 1.5)); b.m.scale.set(k, 1, k); b.m.visible = b.life > 0;
      const p = this.plr(); if (p && b.life > 0.3 && Math.hypot(p.pos.x - b.m.position.x, p.pos.z - b.m.position.z) < 0.45 * k + 0.2 && Math.abs(p.pos.y - b.m.position.y) < 0.4) this.hurtPlayer(1, 0.8, b.m.position);
    }
  }
  drop() {
    let b = this.blobs.length < 8 ? null : this.blobs[this.idx++ % 8];
    if (!b) { const kit = this.ctx.kit; if (!kit) return; const m = kit.cyl(0.45, 0.5, 0.05, glowMat(kit, LIME, 0.9), 14); m.castShadow = false; b = { m, life: 0 }; this.addFx(m); this.blobs.push(b); }
    b.life = 4; b.m.visible = true; b.m.position.set(this.pos.x, this.pos.y + 0.02, this.pos.z);
  }
  onHit(hit, ctx) { if (this.dead) return false; this.hp -= hit?.kind === 'star' ? 9 : (hit?.damage ?? 1); this.hurtFlash(); this.poke(-0.6); if (this.hp <= 0) this.die(styleFor(hit?.kind), hit); return true; }
  animate() { this.rig.inner.scale.set(1 + Math.sin(this.t * 5) * 0.06, 1 - Math.sin(this.t * 5) * 0.06, 1 + Math.sin(this.t * 5 + 1) * 0.08); }
}
// ============================================================ 17. Chrono Cadet: rewinds its own death once
class ChronoCadet extends StarFoe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.3, hp: 1 }); this.hist = []; this.histT = 0; this.rewound = false; }
  think(dt) {
    if ((this.histT -= dt) <= 0) { this.histT = 0.25; this.hist.push(this.pos.clone()); if (this.hist.length > 10) this.hist.shift(); }
    if (this.state === 'rewind') { this.stopH(dt, 50); if (this.stateT > 0.5) this.setState('idle'); return; }
    const d = this.toPlayer(_a); this.turnToPlayer(6, dt);
    if (d < 14) { if (d > 6 && !this.ledgeAhead(0.4)) this.walk(2.6); else this.stopH(dt); if ((this.fireCd -= dt) <= 0) { this.fireCd = rnd(1.4, 2); this.shoot(); } } else this.stopH(dt);
  }
  beforeDeath(hit) {
    if (this.rewound || hit?.kind === 'star') return false;
    this.rewound = true; this.hp = 1; this.invuln = 1;
    const back = this.hist[0] || this.home; this.fx('magic', this.center(), { count: 14, color: CYAN });
    this.pos.copy(back); this.body.vel.set(0, 0, 0); this.setPose(this.pos);
    this.fx('ring', this.center(), { size: 1.5, color: CYAN }); this.sfx('unlock', { pitch: 0.6 }); this.setState('rewind');
    try { this.ctx.game?.toast?.('Chrono Cadet rewound time!'); } catch (e) {}
    if (this.rig.clock) this.rig.clock.visible = false;
    return true;
  }
  animate() { if (this.rig.clock) this.rig.clock.rotation.z = -this.t * 3; }
}
// ============================================================ 18. Meteor Mole: burrows through moon dust
class MeteorMole extends StarFoe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.55, height: 0.9, hp: 2 }); this.setState('under'); this.dustT = 0; }
  blocks(hit) { return this.state === 'under' && hit?.kind !== 'pound' && hit?.kind !== 'explosion' && hit?.kind !== 'star'; }
  think(dt) {
    const d = this.toPlayer(_a);
    if (this.state === 'under') {
      this.rig.inner.position.y += (-this.rig.h * 0.85 - this.rig.inner.position.y) * Math.min(1, dt * 8); this.contactDamage = 0; this.stompable = false;
      if (d < 12) { this.turnToPlayer(4, dt); if (!this.ledgeAhead(0.3)) this.walk(3.8); else this.stopH(dt); } else this.stopH(dt);
      if ((this.dustT -= dt) <= 0) { this.dustT = 0.12; this.fx('dust', this.pos, { count: 2, speed: 1.5, color: 0xcfc9d8 }); }
      if (d < 1.4 && this.stateT > 1) { this.setState('pop'); this.sfx('jump2', { pitch: 0.6 }); this.fx('dust', this.pos, { count: 14, speed: 4, color: 0xcfc9d8 }); this.showAlert(0.4); }
    } else if (this.state === 'pop') {
      this.stopH(dt, 50); this.rig.inner.position.y += (-this.rig.h * 0.5 + 0.15 - this.rig.inner.position.y) * Math.min(1, dt * 14); this.stompable = true; this.contactDamage = 1;
      if (this.stateT < 0.25 && d < 1.1) this.hurtPlayer(1, 1.2);
      if (this.stateT > 1.8) this.setState('under');
    }
  }
}
// ============================================================ 19. Void Angler: lures with a fake star-chip
class VoidAngler extends StarFoe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.8, height: 1.2, hp: 2 }); this.heavy = true; }
  think(dt) {
    this.stopH(dt, 40);
    const p = this.plr(); if (!p) return;
    const lure = _b.set(0, 0, 1.4 * this.sc).applyAxisAngle(_c.set(0, 1, 0), this.yaw).add(this.pos);
    const dl = Math.hypot(p.pos.x - lure.x, p.pos.z - lure.z);
    if (this.state === 'idle') { this.turnToPlayer(0.8, dt); if (dl < 1.6 && Math.abs(this.playerDY()) < 2) { this.setState('chomp'); this.sfx('kick'); } }
    else if (this.state === 'chomp') { if (this.stateT > 0.18 && this.stateT < 0.4) { this.walk(10); if (this.toPlayer() < 1.6 && Math.abs(this.playerDY()) < 1.5) this.hurtPlayer(1, 1.3); } if (this.stateT > 1.2) this.setState('idle'); }
  }
  animate() { const j = this.rig.jaw; if (j) j.rotation.x = this.state === 'chomp' ? (this.stateT < 0.18 ? 0.7 : Math.max(0, 0.7 - (this.stateT - 0.18) * 4)) : 0.15 + Math.sin(this.t * 2) * 0.05; if (this.rig.lure) this.rig.lure.rotation.y = this.t * 3; }
}
// ============================================================ 20. Dock Loader: lobs cargo crates
class DockLoader extends StarFoe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.8, height: 1.6, hp: 3 }); this.heavy = true; }
  think(dt) {
    this.stopH(dt, 30); const d = this.toPlayer(_a);
    if (d < 16) {
      this.turnToPlayer(3, dt);
      if (this.state === 'idle' && (this.fireCd -= dt) <= 0) { this.setState('lift'); this.sfx('engine'); }
      if (this.state === 'lift' && this.stateT > 0.7) {
        const g = 20 * (this.ctx.gravityScale ?? 1), R = Math.max(2, d); const v = Math.sqrt(R * g); const from = this.center(new THREE.Vector3()).setY(this.pos.y + 2.2 * this.sc);
        const dir = new THREE.Vector3(_a.x, 1, _a.z).normalize();
        try { this.ctx.combat?.fire?.('star_crate_lob', { from, dir, owner: this, speedMul: Math.min(2.2, v / 12) }); } catch (e) {}
        this.sfx('whoosh'); this.setState('idle'); this.fireCd = rnd(1.8, 2.6);
      }
    }
  }
  animate() { if (this.rig.arms) this.rig.arms.rotation.x = this.state === 'lift' ? -Math.min(1.4, this.stateT * 3) : 0; if (this.rig.crate) this.rig.crate.visible = this.state === 'lift'; }
}

// ============================================================ MB: Vanguard Walker (stomp shockwaves, weak cockpit)
class VanguardWalker extends StarFoe {
  constructor(part, ctx) { super(part, ctx, { radius: 1.3, height: 3.2, hp: num(part.props?.hp, 4), stompable: true, contactDamage: 1, stepHeight: 0.6 }); this.heavy = true; this.isBoss = true; this.waves = []; this.cd = 3; this.aggro = num(this.props.aggro, 16); this.stompWindow = 0.6; }
  dmgOf(hit) { const k = hit?.kind; if (k === 'stomp' || k === 'pound') return 1; if (k === 'explosion') return 1; if (k === 'star' || k === 'crush') return 1; return 0; } // only the cockpit (top) or blasts
  think(dt) {
    const d = this.toPlayer(_a);
    if (this.state === 'idle') { this.stopH(dt); if (d < this.aggro) { this.setState('walk'); this.showAlert(); this.sfx('roar', { pitch: 0.6 }); } return; }
    // The walker is stunned, not the shock front already in flight.
    if (this.state === 'stun') { this.stopH(dt, 30); this.glow = 0; if (this.stateT > 2) this.setState('walk'); }
    else if (this.state === 'walk') {
      this.turnToPlayer(1.4, dt); if (d > 3 && !this.ledgeAhead(0.6)) this.walk(1.8); else this.stopH(dt);
      if ((this.cd -= dt) <= 0 && d < 14) { this.setState('crouch'); this.cd = rnd(3.5, 4.5); }
      if ((this.fireCd -= dt) <= 0 && d > 5) { this.fireCd = rnd(2, 3); for (const s of [-0.12, 0, 0.12]) { const dir = this.aim(new THREE.Vector3()); dir.applyAxisAngle(_c.set(0, 1, 0), s); this.shoot('star_enemy_bolt', dir, this.center(new THREE.Vector3()).setY(this.pos.y + 2.6 * this.sc)); } }
    } else if (this.state === 'crouch') { this.stopH(dt); this.poke(-0.03); this.glow = 0.6; this.glowColor.setHex(ORANGE); if (this.stateT > 0.6) { this.body.vel.y = 13; this.setState('leap'); this.sfx('jump', { pitch: 0.5 }); } }
    else if (this.state === 'leap') { this.glow = 0; if (this.body.grounded && this.stateT > 0.2) { this.wave(); this.setState('walk'); } }
    // shockwaves
    for (const w of this.waves) {
      if (!w.on) continue; w.r += dt * 9; w.m.material.opacity = Math.max(0, 0.8-w.r/14);
      if(drawPulse(this,w.front,w.m,this.plr(),w.r))this.hurtPlayer(1,1.2);
      if (w.r > 11) { w.on = false; w.m.visible = false; }
    }
  }
  wave() {
    this.shake(0.6, 400); this.sfx('pound'); this.fx('dust', this.pos, { count: 20, speed: 6 });
    let w = this.waves.find((x) => !x.on);
    if (!w) {
      const mat = new THREE.MeshBasicMaterial({ color: ORANGE, transparent: true, depthWrite: false });
      w = { m: this.addFx(pulseMesh(mat, true)) }; this.waves.push(w);
    }
    Object.assign(w, { front:startPulse(this,.5), on: true, r: 0.5 });
  }
  onHurt() { this.setState('stun'); this.sfx('clang', { pitch: 0.6 }); this.fx('star', this.center(), { count: 8 }); }
  onActiveChange(on) { if (!on) for (const w of this.waves) w.m.visible = false; }
  onDeath() { this.onActiveChange(false); this.fx('fire', this.center(), { count: 30, speed: 7 }); this.shake(0.6, 500); const drop = this.props.drop ?? 'big_coin'; if (drop !== 'none') try { this.ctx.spawn?.(drop, { pos: [this.pos.x, this.pos.y + 0.5, this.pos.z], props: { pop: true } }); } catch (e) {} }
  animate() {
    const legs = this.rig.legs; if (legs) legs.forEach((l, i) => { l.rotation.x = this.state === 'walk' ? Math.sin(this.t * 4 + i * Math.PI) * 0.35 : 0; });
    if (this.rig.hatch) this.rig.hatch.rotation.x = this.state === 'stun' ? -0.9 : 0;
  }
}
// ============================================================ MB: Twin Tugs Pollux & Pax (tether beam between them)
class TugPax extends StarFoe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.8, height: 1.1, gravity: 0, hp: num(part.props?.hp, 3), stompable: true }); this.partner = null; this.isBoss = true; this.angOff = Math.PI; this.heavy = true; }
  think(dt) {
    const L = this.partner && this.partner.alive && !this.partner.dead ? this.partner : null;
    const c = L ? L.center0 : this.home;
    if (L) { const a = L.ang + this.angOff; const R = L.R; this.body.vel.x = (c.x + Math.sin(a) * R - this.pos.x) * 4; this.body.vel.z = (c.z + Math.cos(a) * R - this.pos.z) * 4; }
    else { // enraged: chase + shoot
      const d = this.toPlayer(_a); if (d > 4) { this.body.vel.x = _a.x * 4.5; this.body.vel.z = _a.z * 4.5; } else this.stopH(dt, 8);
      if ((this.fireCd -= dt) <= 0) { this.fireCd = 1; this.shoot(); }
      this.glow = 0.4; this.glowColor.setHex(RED);
    }
    this.hover(dt, this.home.y + 1.0 + Math.sin(this.t * 2) * 0.2); this.turnToPlayer(4, dt);
  }
  cutBeam() {
    const beam = this.beam || this.partner?.beam;
    if (beam) beam.visible = false;
  }
  onActiveChange(on) { if (!on) this.cutBeam(); }
  onDeath() { this.cutBeam(); this.fx('fire', this.center(), { count: 20 }); }
  animate(dt) { if (this.rig.prop) this.rig.prop.rotation.y += dt * 14; }
}
class TwinTugs extends TugPax {
  constructor(part, ctx) { super(part, ctx); this.R = num(this.props.gap, 8) / 2; this.ang = 0; this.center0 = this.home.clone(); this.spun = false; this.angOff = 0; }
  think(dt) {
    if (!this.spun) {
      this.spun = true;
      const p = this.ctx.spawn?.('star_tug_pax', { pos: [this.pos.x, this.pos.y, this.pos.z], props: { hp: this.maxHp } });
      if (p) { p.partner = this; this.partner = p; this.center0.copy(this.home); }
    }
    const P = this.partner && this.partner.alive && !this.partner.dead ? this.partner : null;
    if (P) {
      if (P.inactive) { this.cutBeam(); this.stopH(dt, 12); return; }
      this.ang += dt * (0.45 + (this.maxHp * 2 - this.hp - P.hp) * 0.08);
      const a = this.ang; this.body.vel.x = (this.center0.x + Math.sin(a) * this.R - this.pos.x) * 4; this.body.vel.z = (this.center0.z + Math.cos(a) * this.R - this.pos.z) * 4;
      this.hover(dt, this.home.y + 1.0 + Math.sin(this.t * 2) * 0.2); this.turnToPlayer(4, dt);
      if ((this.fireCd -= dt) <= 0 && this.toPlayer() < 16) { this.fireCd = rnd(2.5, 3.5); this.shoot('star_plasma_orb'); }
    } else { this.beamTo(null); super.think(dt); }
  }
  update(dt, ctx = this.ctx) {
    super.update(dt, ctx);
    const p = this.partner;
    if (this.dead || this.dying || !p?.alive || p.dead || p.dying || p.inactive || this.frozenT > 0) {
      this.cutBeam();
      return;
    }
    // Hitstop can pause a tug's steering while its partner keeps moving.
    // Resolve the live endpoints even on those frames.
    const start = this.center(_b);
    const end = ctx.worldRef?.gravity?.aimPoint(p, p.body.height * 0.5, _c) || p.center(_c);
    if (shaftContact(ctx, ctx.player, start, end, 0.18)) this.hurtPlayer(1, 1.2, _d.copy(start).add(end).multiplyScalar(0.5));
    this.beamTo(start, end);
  }
  onActiveChange(on) {
    super.onActiveChange(on);
    const p = this.partner;
    if (!p?.alive || p.dead) return;
    if (!on && !p.inactive) this.parked = p.setActive(false, { fx: false });
    if (on && this.parked) { this.parked = false; p.setActive(true, { fx: false }); }
  }
  beamTo(A, Bp) {
    if (!A) { if (this.beam) this.beam.visible = false; return; }
    if (!this.beam) { const kit = this.ctx.kit; if (!kit) return; const m = kit.cyl(0.12, 0.12, 1, glowMat(kit, CYAN, 1.3), 8); m.geometry.translate(0, -0.5, 0).rotateX(Math.PI / 2); m.castShadow = false; this.beam = this.addFx(m); }
    if(this.gravityFrame){A=A.clone().applyQuaternion(this.gravityFrame.q);Bp=Bp.clone().applyQuaternion(this.gravityFrame.q)}
    const l = A.distanceTo(Bp); this.beam.visible = true; this.beam.position.copy(A).add(Bp).multiplyScalar(0.5); this.beam.scale.set(1 + Math.sin(this.t * 30) * 0.3, 1 + Math.sin(this.t * 30) * 0.3, l); this.beam.lookAt(Bp);
  }
}
// ============================================================ B: Admiral Quasar (drone swarm, beam sweep, flees to ship)
class AdmiralQuasar extends StarFoe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.8, height: 2.0, gravity: 0, hp: num(part.props?.hp, 6), stompable: true }); this.isBoss = true; this.heavy = true; this.setState('wait'); this.drones = []; this.aggro = num(this.props.aggro, 18); this.arena = num(this.props.arena, 10); this.beamLen = 9; }
  think(dt) {
    const d = this.toPlayer(_a); const s = this.state;
    if (s === 'wait') { this.hover(dt, this.home.y + 0.1); this.stopH(dt); if (d < this.aggro) { this.setState('hover'); this.showAlert(); this.sfx('roar', { pitch: 1.3 }); try { this.ctx.game?.toast?.('Admiral Quasar: "Surrender, cadet!"'); } catch (e) {} } return; }
    const ship = this.rig.ship;
    if (s === 'hover') {
      const a = this.t * 0.5; const tx = this.home.x + Math.sin(a) * this.arena * 0.6, tz = this.home.z + Math.cos(a) * this.arena * 0.6;
      this.body.vel.x = (tx - this.pos.x) * 1.5; this.body.vel.z = (tz - this.pos.z) * 1.5; this.hover(dt, this.home.y + 3.2); this.turnToPlayer(4, dt);
      if ((this.fireCd -= dt) <= 0) { this.fireCd = 1.6; for (const k of [-0.25, 0, 0.25]) { const dir = this.aim(new THREE.Vector3()); dir.applyAxisAngle(_c.set(0, 1, 0), k); this.shoot('star_enemy_bolt', dir); } }
      this.drones = this.drones.filter((e) => e.alive && !e.dead);
      if (this.stateT > 2 && !this.sentWing) {
        // A single dispatch per flyby, even at high frame rates. Refill
        // surviving escorts up to three without launching duplicate pairs.
        this.sentWing = true;
        const slots = Math.min(2, 3 - this.drones.length);
        for (let i = 0; i < slots; i++) {
          const place = this.pos.clone().setY(this.home.y);
          place.x += i ? 1.5 : -1.5;
          const f = this.gravityFrame;
          const h = f?.orbit?.field._surface ? surfaceHeight(this, this.home) :
            f?.orbit ? this.home.y - f.orbit.center.clone().applyQuaternion(f.inv).y - f.orbit.r : 0;
          const pos = surfaceSite(this, place, h).toArray();
          const e = this.ctx.spawn?.('star_blip', { pos, props: { altitude: 2 } });
          if (e) this.drones.push(e);
        }
      }
      if (this.stateT > 6) { this.sentWing = false; this.setState('land'); }
    } else if (s === 'land') {
      this.stopH(dt, 6); this.hover(dt, this.home.y, 3); this.glow = 0.7; this.glowColor.setHex(RED);
      if (this.stateT > 1.2) { this.setState('sweep'); this.sweepA = this.yaw; this.sfx('zap'); }
    } else if (s === 'sweep') {
      this.stopH(dt, 30); this.hover(dt, this.home.y, 6); this.glow = 0.9;
      const arm = this.stateT > 0.6; this.yaw = this.sweepA + Math.max(0, this.stateT - 0.6) * 1.6;
      const altitude = surfaceHeight(this);
      const path = surfaceLine(this, this.yaw, this.beamLen, altitude + 0.55 * this.sc);
      if (!arm) {
        this.guide ??= strikeGuide(this);
        this.guide.draw(surfaceLine(this, this.yaw, this.beamLen, altitude + 0.07), this.yaw, 0.3 * this.sc, 0.42 + this.stateT / 2);
      } else {
        this.guide?.hide();
        if (hitsLine(this, path, 0.2 * this.sc, this.plr())) this.hurtPlayer(1, 1, path[0]);
      }
      if (this.rig.beam) drawSweep(this, this.rig.beam, path, (arm ? 0.2 : 0.045) * this.sc);
      if (this.stateT > 0.6 + (Math.PI * 2) / 1.6) { this.setState('tired'); this.glow = 0; }
    } else if (s === 'tired') { this.stopH(dt, 30); this.hover(dt, this.home.y, 6); if (this.stateT > 2.6) this.setState(this.hp <= 2 ? 'flee' : 'hover'); }
    else if (s === 'flee') {
      if (ship) ship.visible = true;
      const a = this.t * 0.9; const tx = this.home.x + Math.sin(a) * this.arena, tz = this.home.z + Math.cos(a) * this.arena;
      this.body.vel.x = (tx - this.pos.x) * 2.5; this.body.vel.z = (tz - this.pos.z) * 2.5; this.hover(dt, this.home.y + 5);
      this.yaw = yawOf(this.body.vel.x, this.body.vel.z);
      if ((this.fireCd -= dt) <= 0) { this.fireCd = 0.9; this.shoot('star_plasma_orb', null, null, 1.1); }
      if (this.stateT > 7) { this.setState('tired'); if (ship) ship.visible = false; }
    }
  }
  dmgOf(hit) { const d = StarFoe.prototype.dmgOf.call(this, hit); return d >= 99 ? 2 : Math.min(2, d); }
  // QA: his deflector is up while he hovers / sweeps, so the fight has a rhythm (dodge -> punish when he lands, tires or flees)
  blocks(hit) {
    if (hit?.kind === 'stomp' || hit?.kind === 'pound' || hit?.kind === 'star') return false;
    const up = this.state === 'wait' || this.state === 'hover' || this.state === 'sweep';
    if (up && !this._shieldTip && this.ctx.player) { this._shieldTip = true; try { this.ctx.game?.toast?.('His deflector is up! Hit him when he lands, tires or flees'); } catch (e) {} }
    return up;
  }
  deflect(hit) { this.sfx('clang', { pitch: 1.3 }); this.fx('sparkle', this.center(), { count: 8, color: CYAN }); const pr = hit?.projectile; if (pr && pr.alive && !pr._done) try { pr.impact?.(null, pr.pos.clone(), null); } catch (e) {} }
  onStomp(player, ctx) { if (this.state === 'tired' || this.state === 'land') { this.bouncePlayer(14); this.onHit({ kind: 'stomp', from: player }); } else this.hurtPlayer(1); }
  onHurt() { this.sfx('roar', { pitch: 1.6 }); if (this.state === 'tired') this.setState('hover'); }
  onActiveChange(on) { if (!on) this.guide?.hide(); }
  onDeath() {
    this.guide?.hide();
    if (this.rig.beam) this.rig.beam.visible = false;
    this.fx('fire', this.center(), { count: 30, speed: 8 }); this.shake(0.8, 600); try { this.ctx.spawn?.(this.props.drop ?? 'goal_star', { pos: [this.home.x, this.home.y + 0.5, this.home.z], props: { pop: true } }); this.ctx.game?.toast?.('Admiral Quasar defeated!'); } catch (e) {} }
  animate(dt) {
    if (this.state !== 'sweep') {
      if (this.rig.beam) this.rig.beam.visible = false;
      this.guide?.hide();
    }
    if (this.rig.deflector) {
      const halo = this.rig.deflector;
      halo.visible = this.state === 'wait' || this.state === 'hover' || this.state === 'sweep';
      if (halo.visible) { halo.rotation.y += dt * 1.8; halo.scale.setScalar(1 + 0.03 * Math.sin(this.t * 7)); }
    }
    if (this.rig.cape) this.rig.cape.rotation.x = 0.15 + Math.sin(this.t * 3) * 0.1 + Math.min(0.6, Math.hypot(this.body.vel.x, this.body.vel.z) * 0.08);
  }
}

// ============================================================ models
function mBlip(part, kit) { const F = SF(kit); const r = F.rigBase(0.7); const s = saucer(kit, 0.55); r.inner.add(s); const e = F.eyes('round'); e.scale.setScalar(0.75); at(e, 0, 0.36, 0.33); r.inner.add(e); const ring = kit.group(); for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.28; const f = kit.cone(0.06, 0.25, glowMat(kit, CYAN), 6); f.rotation.x = Math.PI; f.position.set(Math.sin(a) * 0.3, 0, Math.cos(a) * 0.3); ring.add(f); } r.inner.add(ring); r.ring = ring; r.inner.add(at(antenna(kit, 0.3), 0, 0.6, -0.05)); return r.root; }
function mTrundle(part, kit) {
  const F = SF(kit); const r = F.rigBase(1.0); const i = r.inner;
  i.add(at(F.panel(1.0, 0.65, 1.0, 'hull', 0.15), 0, 0.22, 0)); i.add(at(F.trim(1.04, 0.1, 1.04, 'accent'), 0, 0.72, 0));
  const shield = F.panel(1.25, 0.95, 0.16, 'navy', 0.07); at(shield, 0, 0.1, 0.62); i.add(shield); i.add(at(F.glowStrip(1.0, 'glow', 0.08), 0, 0.68, 0.71)); i.add(at(F.trim(1.27, 0.08, 0.18, 'accent'), 0, 0.98, 0.62));
  r.tread = []; for (const s of [-1, 1]) { const t = kit.cyl(0.22, 0.22, 0.24, F.m('metal'), 10); t.geometry.rotateZ(Math.PI / 2); t.geometry.translate(0.12, 0, 0); at(t, s * 0.52, 0.22, 0.0); i.add(t); r.tread.push(t); }
  const head = kit.group(); head.add(F.panel(0.5, 0.32, 0.4, 'hull', 0.1)); const v = visor(kit, 0.34, 0.1); at(v, 0, 0.18, 0.2); head.add(v); at(head, 0, 0.8, -0.1); i.add(head); i.add(at(antenna(kit, 0.35), 0.15, 1.1, -0.2));
  return r.root;
}
function mTrooper(part, kit) {
  const F = SF(kit); const r = F.rigBase(1.4); const i = r.inner;
  for (const s of [-1, 1]) i.add(at(F.panel(0.2, 0.45, 0.26, 'navy', 0.06), s * 0.15, 0, 0));
  i.add(at(F.panel(0.62, 0.5, 0.42, 'hull', 0.12), 0, 0.42, 0)); i.add(at(F.trim(0.64, 0.08, 0.44, 'accent'), 0, 0.6, 0));
  const head = kit.sphere(0.27, F.m('hull')); at(head, 0, 0.88, 0); i.add(head); const v = visor(kit, 0.36, 0.12, ORANGE); at(v, 0, 1.08, 0.2); i.add(v);
  const fin = F.panel(0.06, 0.18, 0.32, 'accent', 0.02); at(fin, 0, 1.36, -0.02); i.add(fin);
  const gun = kit.group(); gun.add(F.panel(0.12, 0.14, 0.55, 'navy', 0.04)); gun.add(at(F.glowStrip(0.35, 'glow', 0.04), 0, 0.14, 0, 0, Math.PI / 2)); at(gun, 0.38, 0.55, 0.18); i.add(gun); r.gun = gun;
  i.add(at(F.panel(0.42, 0.36, 0.16, 'metal', 0.05), 0, 0.46, -0.26));
  return r.root;
}
function mOrbiter(part, kit) { const F = SF(kit); const r = F.rigBase(0.8); const s = saucer(kit, 0.6, { dome: ORANGE, body: 'navy', ring: 'glow' }); r.inner.add(s); const ring = ringFlat(kit, 0.78, 0.05, F.m('accent')); ring.position.y = 0.2; r.inner.add(ring); r.ring = ring; const e = F.eyes('visor'); at(e, 0, 0.45, 0.42); r.inner.add(e); r.inner.add(at(kit.sphere(0.16, F.m('metal')), 0, -0.25, 0)); return r.root; }
function mJelly(part, kit) {
  const F = SF(kit); const r = F.rigBase(1.1); const i = r.inner;
  const bell = kit.sphere(0.6, kit.mat(VIOLET, { transparent: true, opacity: 0.75, emissive: VIOLET, emissiveIntensity: 0.35 })); bell.scale.y = 0.75; at(bell, 0, 0.35, 0); i.add(bell);
  const core = kit.sphere(0.22, glowMat(kit, 0xff9cf2)); at(core, 0, 0.6, 0); core.castShadow = false; i.add(core);
  r.tent = []; for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.28; const t = kit.capsule(0.05, 0.4, kit.mat(VIOLET)); t.rotation.x = Math.PI; const g = kit.group(t); at(g, Math.sin(a) * 0.38, 0.45, Math.cos(a) * 0.38); i.add(g); r.tent.push(g); }
  const e = F.eyes('round'); e.scale.setScalar(0.8); at(e, 0, 0.75, 0.48); i.add(e);
  const ring = ringFlat(kit, 0.75, 0.03, glowMat(kit, CYAN)); at(ring, 0, 0.55, 0); i.add(ring);
  return r.root;
}
function mMine(part, kit) {
  const F = SF(kit); const r = F.rigBase(0.9); const i = r.inner;
  i.add(at(kit.sphere(0.35, F.m('navy')), 0, 0.1, 0));
  for (let k = 0; k < 8; k++) { const a = (k / 8) * 6.28, b = k % 2 ? 0.5 : -0.5; const s = kit.cone(0.08, 0.22, F.m('accent'), 6); const g = kit.group(at(s, 0, 0.32, 0)); g.position.y = 0.45; g.rotation.set(b * 1.2 + (k % 2 ? 0 : 0), 0, 0); g.rotation.order = 'YXZ'; g.rotation.y = a; g.rotation.x = 1.1 + b * 0.6; i.add(g); }
  const l = kit.sphere(0.13, glowMat(kit, RED)); at(l, 0, 0.62, 0); l.castShadow = false; i.add(l);
  const band = ringFlat(kit, 0.36, 0.04, glowMat(kit, CYAN)); at(band, 0, 0.38, 0); i.add(band);
  return r.root;
}
function mSentry(part, kit) {
  const F = SF(kit); const r = F.rigBase(1.3); const i = r.inner;
  i.add(F.panel(1.0, 0.35, 1.0, 'navy', 0.1)); i.add(at(F.trim(1.02, 0.08, 1.02, 'accent'), 0, 0.3, 0));
  i.add(at(kit.cyl(0.18, 0.25, 0.5, F.m('metal'), 12), 0, 0.35, 0));
  const head = kit.group(); head.add(F.panel(0.7, 0.45, 0.6, 'hull', 0.14)); const lens = kit.cyl(0.12, 0.14, 0.2, glowMat(kit, RED), 12); lens.geometry.rotateX(Math.PI / 2); at(lens, 0, 0.22, 0.35); head.add(lens); at(head, 0, 0.75, 0); i.add(head);
  const beam = kit.box(0.1, 0.1, 1, kit.mat(RED, { transparent: true, opacity: 0.8, emissive: RED, emissiveIntensity: 1.2, depthWrite: false })); beam.geometry.translate(0, -0.05, 0.5); beam.castShadow = false; at(beam, 0, 0.95, 0); r.root.add(beam); r.beam = beam;
  return r.root;
}
function mCrawler(part, kit) {
  const F = SF(kit); const r = F.rigBase(0.6); const i = r.inner;
  const sh = kit.sphere(0.45, F.m('accent')); sh.scale.set(1, 0.5, 1.2); at(sh, 0, 0.12, 0); i.add(sh);
  i.add(at(F.glowStrip(0.6, 'glow', 0.05), 0, 0.5, 0, 0, Math.PI / 2));
  const e = F.eyes('angry'); e.scale.setScalar(0.6); at(e, 0, 0.32, 0.45); i.add(e);
  r.legs = []; for (const s of [-1, 1]) for (const z of [-0.25, 0.05, 0.35]) { const l = kit.cyl(0.04, 0.04, 0.35, F.m('navy'), 6); l.geometry.rotateZ(s * 1.0); const g = kit.group(l); at(g, s * 0.35, 0.1, z); i.add(g); r.legs.push(g); }
  return r.root;
}
function mWisp(part, kit) {
  const F = SF(kit); const r = F.rigBase(0.9); const i = r.inner;
  const body = kit.sphere(0.36, kit.mat(VIOLET, { transparent: true, opacity: 0.9, emissive: VIOLET, emissiveIntensity: 0.6 })); at(body, 0, 0.25, 0); i.add(body);
  const tail = kit.cone(0.28, 0.6, kit.mat(VIOLET, { transparent: true, opacity: 0.6, emissive: VIOLET })); tail.rotation.x = Math.PI; const tg = kit.group(at(tail, 0, 0.3, 0)); at(tg, 0, 0, -0.05); i.add(tg); r.tail = tg;
  const e = F.eyes('glow'); e.scale.setScalar(0.8); at(e, 0, 0.6, 0.3); i.add(e);
  const ring = ringFlat(kit, 0.5, 0.025, glowMat(kit, CYAN)); at(ring, 0, 0.3, 0, 1.2); i.add(ring);
  return r.root;
}
function mMite(part, kit) {
  const F = SF(kit); const r = F.rigBase(0.7); const i = r.inner;
  i.add(at(rockLump(kit, 0.42, 'rock', 3), 0, 0.08, 0));
  for (let k = 0; k < 3; k++) { const c = kit.cone(0.1, 0.3, kit.mat(0x8ff0ff, { emissive: 0x39e6ff, emissiveIntensity: 0.5 }), 5); at(c, (k - 1) * 0.2, 0.62, -0.1, -0.3, 0, (k - 1) * 0.4); i.add(c); }
  const e = F.eyes('angry'); e.scale.setScalar(0.6); at(e, 0, 0.42, 0.36); i.add(e);
  r.feet = []; for (const s of [-1, 1]) { const f = F.panel(0.18, 0.1, 0.24, 'navy', 0.04); at(f, s * 0.22, 0.07, 0.05); r.root.add(f); r.feet.push(f); }
  return r.root;
}
function mPup(part, kit) {
  const F = SF(kit); const r = F.rigBase(0.7); const i = r.inner;
  const b = kit.sphere(0.34, F.m(0xfff1c8)); b.scale.set(1, 0.85, 1.25); at(b, 0, 0.1, 0); i.add(b);
  const h = kit.sphere(0.26, F.m(0xfff1c8)); at(h, 0, 0.38, 0.32); i.add(h);
  for (const s of [-1, 1]) { const ear = kit.cone(0.09, 0.2, F.m('accent'), 6); at(ear, s * 0.15, 0.82, 0.3, 0, 0, -s * 0.3); i.add(ear); }
  const e = F.eyes('round'); e.scale.setScalar(0.6); at(e, 0, 0.62, 0.55); i.add(e);
  const tail = kit.group(); const tc = kit.cone(0.2, 0.7, glowMat(kit, ORANGE), 8); tc.rotation.x = -Math.PI / 2; tc.position.set(0, 0, 0); tc.castShadow = false; tail.add(tc); at(tail, 0, 0.35, -0.38); i.add(tail); r.tail = tail;
  return r.root;
}
function mNebulon(part, kit) {
  const F = SF(kit); const r = F.rigBase(1.2); const i = r.inner;
  const m = kit.mat(0xb7a8ff, { transparent: true, opacity: 0.85, emissive: 0x5d4bd1, emissiveIntensity: 0.4 });
  for (const [x, y, z, s] of [[0, 0.35, 0, 0.55], [-0.45, 0.3, 0.1, 0.38], [0.45, 0.28, -0.05, 0.4], [0.1, 0.6, -0.2, 0.42], [-0.2, 0.15, 0.3, 0.3]]) i.add(at(kit.sphere(s, m), x, y, z));
  const e = F.eyes('glow'); at(e, 0, 0.75, 0.48); i.add(e);
  const bolts = kit.group(); for (let k = 0; k < 4; k++) { const z = kit.box(0.06, 0.7, 0.06, glowMat(kit, 0xfff36a, 1.4)); const a = (k / 4) * 6.28; at(z, Math.sin(a) * 0.5, -0.4, Math.cos(a) * 0.5, 0, 0, 0.3); z.castShadow = false; bolts.add(z); } bolts.visible = false; i.add(bolts); r.bolts = bolts;
  return r.root;
}
function mMirror(part, kit) {
  const F = SF(kit); const r = F.rigBase(1.0); const i = r.inner;
  const body = kit.sphere(0.3, F.m('navy')); at(body, 0, 0.2, -0.1); i.add(body);
  const mir = kit.cyl(0.55, 0.55, 0.08, kit.mat(0xe8f6ff, { emissive: 0x9feaff, emissiveIntensity: 0.4 }), 24); mir.geometry.rotateX(Math.PI / 2); at(mir, 0, 0.5, 0.25); i.add(mir);
  const ring = kit.torus(0.56, 0.05, F.m('accent')); at(ring, 0, -0.11, 0.29); const rg = kit.group(ring); at(rg, 0, 0.0, 0); i.add(rg); r.ring = rg;
  const v = visor(kit, 0.2, 0.08, RED); at(v, 0, 0.36, -0.36); v.rotation.y = Math.PI; i.add(v);
  return r.root;
}
function mSwarmling(part, kit) {
  const F = SF(kit); const r = F.rigBase(0.4); const i = r.inner;
  const b = kit.sphere(0.17, glowMat(kit, LIME, 0.5)); at(b, 0, 0.05, 0); i.add(b);
  const e = F.eyes('button'); e.scale.setScalar(0.45); at(e, 0, 0.26, 0.14); i.add(e);
  r.wings = []; for (const s of [-1, 1]) { const w = kit.box(0.28, 0.02, 0.14, kit.mat(0xdff8ff, { transparent: true, opacity: 0.6 })); w.geometry.translate(s * 0.14, 0, 0); const g = kit.group(w); at(g, s * 0.1, 0.32, 0); i.add(g); r.wings.push(g); }
  return r.root;
}
function mHive(part, kit) {
  const F = SF(kit); const r = F.rigBase(1.6); const i = r.inner;
  i.add(F.panel(1.3, 0.3, 1.3, 'navy', 0.1));
  const pod = kit.sphere(0.6, F.m('hull')); pod.scale.y = 1.3; at(pod, 0, 0.2, 0); i.add(pod);
  for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.28; const h = kit.cyl(0.12, 0.12, 0.1, glowMat(kit, LIME), 10); h.geometry.rotateX(Math.PI / 2); h.lookAt(Math.sin(a), 0, Math.cos(a)); at(h, Math.sin(a) * 0.58, 0.9 + (k % 2) * 0.3, Math.cos(a) * 0.58); h.rotation.y = a; i.add(h); }
  i.add(at(F.trim(1.32, 0.08, 1.32, 'accent'), 0, 0.28, 0));
  return r.root;
}
function mProjector(part, kit) {
  const F = SF(kit); const r = F.rigBase(1.5); const i = r.inner;
  i.add(F.panel(0.9, 0.3, 0.9, 'navy', 0.1)); i.add(at(kit.cyl(0.12, 0.2, 0.9, F.m('metal'), 10), 0, 0.3, 0));
  const dish = kit.group(); const d = kit.cone(0.45, 0.25, F.m('hull'), 16); d.rotation.x = Math.PI; d.position.y = 0.25; dish.add(d); const core = kit.sphere(0.15, glowMat(kit, CYAN, 1.2)); core.castShadow = false; dish.add(at(core, 0, 0.1, 0)); at(dish, 0, 1.15, 0); i.add(dish); r.dish = dish;
  i.add(at(F.trim(0.92, 0.08, 0.92, 'accent'), 0, 0.26, 0));
  r.beams = []; for (let k = 0; k < 6; k++) { const b = kit.cyl(0.04, 0.04, 1, glowMat(kit, CYAN, 1), 6); b.geometry.rotateX(Math.PI / 2); b.castShadow = false; b.visible = false; r.root.add(b); r.beams.push(b); }
  return r.root;
}
function mSlug(part, kit) {
  const F = SF(kit); const r = F.rigBase(0.6); const i = r.inner;
  const b = kit.capsule(0.3, 0.6, kit.mat(LIME, { emissive: LIME, emissiveIntensity: 0.3 })); at(b, 0, 0.3, -0.45, Math.PI / 2); i.add(b);
  for (const s of [-1, 1]) { const st = kit.cyl(0.03, 0.03, 0.3, kit.mat(LIME), 6); at(st, s * 0.12, 0.5, 0.35, 0.2, 0, s * 0.2); i.add(st); const eb = kit.sphere(0.07, F.m('light')); at(eb, s * 0.15, 0.78, 0.4); i.add(eb); }
  const shell = kit.sphere(0.3, F.m('hull')); shell.scale.set(1, 0.8, 1.1); at(shell, 0, 0.35, -0.15); i.add(shell); i.add(at(F.glowStrip(0.4, 'accent', 0.05), 0, 0.82, -0.15, 0, Math.PI / 2));
  return r.root;
}
function mCadet(part, kit) {
  const F = SF(kit); const r = F.rigBase(1.3); const i = r.inner;
  for (const s of [-1, 1]) i.add(at(F.panel(0.18, 0.4, 0.22, 'hull', 0.05), s * 0.13, 0, 0));
  i.add(at(F.panel(0.56, 0.46, 0.38, 'navy', 0.1), 0, 0.38, 0));
  const head = kit.sphere(0.26, kit.mat(0xffd6a8)); at(head, 0, 0.82, 0); i.add(head);
  const helm = kit.sphere(0.32, glassMat(kit, 0x9feaff, 0.35)); at(helm, 0, 0.76, 0); i.add(helm);
  const e = F.eyes('round'); e.scale.setScalar(0.6); at(e, 0, 1.06, 0.22); i.add(e);
  const clock = kit.group(); const face = kit.cyl(0.18, 0.18, 0.05, glowMat(kit, CYAN, 0.8), 16); face.geometry.rotateX(Math.PI / 2); clock.add(face); const hand = kit.box(0.03, 0.14, 0.02, F.m('navy')); at(hand, 0, 0, 0.04); clock.add(hand); at(clock, 0, 0.6, 0.2); i.add(clock); r.clock = clock;
  return r.root;
}
function mMole(part, kit) {
  const F = SF(kit); const r = F.rigBase(0.9); const i = r.inner;
  const b = kit.sphere(0.45, F.m(0x9a7fd1)); b.scale.y = 1.1; at(b, 0, 0, 0); i.add(b);
  const helm = kit.sphere(0.36, F.m('accent')); helm.scale.y = 0.6; at(helm, 0, 0.62, 0); i.add(helm); const lamp = kit.sphere(0.09, glowMat(kit, 0xfff6a0)); at(lamp, 0, 0.75, 0.3); lamp.castShadow = false; i.add(lamp);
  const e = F.eyes('button'); e.scale.setScalar(0.7); at(e, 0, 0.6, 0.38); i.add(e);
  const nose = kit.sphere(0.1, kit.mat(0xff9cc0)); at(nose, 0, 0.42, 0.44); i.add(nose);
  for (const s of [-1, 1]) { const c = kit.cone(0.1, 0.25, F.m('metal'), 6); at(c, s * 0.42, 0.25, 0.2, 1.2, 0, s * 0.5); i.add(c); }
  return r.root;
}
function mAngler(part, kit) {
  const F = SF(kit); const r = F.rigBase(1.2); const i = r.inner;
  const body = kit.sphere(0.65, F.m(0x2b2f6e)); body.scale.set(1, 0.85, 1.1); at(body, 0, 0.05, -0.1); i.add(body);
  const jaw = kit.group(); const jm = kit.sphere(0.6, F.m(0x3a3f88)); jm.scale.set(1, 0.4, 1.05); at(jm, 0, -0.24, 0.1); jaw.add(jm); for (let k = -2; k <= 2; k++) { const t = kit.cone(0.06, 0.14, F.m('light'), 5); at(t, k * 0.14, 0.02, 0.62); jaw.add(t); } at(jaw, 0, 0.35, 0); i.add(jaw); r.jaw = jaw;
  const e = F.eyes('slit'); at(e, 0, 0.95, 0.35); i.add(e);
  const stalk = kit.cyl(0.03, 0.04, 1.1, F.m(0x2b2f6e), 6); stalk.geometry.rotateX(1.0); at(stalk, 0, 1.0, 0.05); i.add(stalk);
  const lure = kit.group(); const st = kit.star(0.18, 0.08, glowMat(kit, CYAN, 1.3)); lure.add(at(st, 0, -0.18, 0)); lure.add(at(kit.sphere(0.3, kit.mat(CYAN, { transparent: true, opacity: 0.25, emissive: CYAN, depthWrite: false })), 0, -0.3, 0)); at(lure, 0, 1.45, 0.95); r.root.add(lure); r.lure = lure;
  return r.root;
}
function mLoader(part, kit) {
  const F = SF(kit); const r = F.rigBase(1.6); const i = r.inner;
  for (const s of [-1, 1]) { i.add(at(F.panel(0.35, 0.6, 0.6, 'navy', 0.08), s * 0.4, 0, 0)); i.add(at(F.trim(0.37, 0.08, 0.62, 'accent'), s * 0.4, 0.5, 0)); }
  i.add(at(F.panel(1.2, 0.7, 0.9, 'accent', 0.15), 0, 0.6, 0)); i.add(at(F.trim(1.22, 0.1, 0.92, 'navy'), 0, 0.75, 0));
  const cab = F.panel(0.6, 0.35, 0.5, 'hull', 0.1); at(cab, 0, 1.3, 0); i.add(cab); const v = visor(kit, 0.45, 0.12); at(v, 0, 1.5, 0.26); i.add(v);
  const arms = kit.group(); for (const s of [-1, 1]) { const a = F.panel(0.14, 0.14, 0.9, 'metal', 0.05); at(a, s * 0.55, 0, 0.3); arms.add(a); }
  const crate = F.panel(0.6, 0.6, 0.6, 'accent', 0.08); at(crate, 0, 0.1, 0.65); crate.visible = false; arms.add(crate); r.crate = crate; at(arms, 0, 1.0, 0.2); i.add(arms); r.arms = arms;
  return r.root;
}
function mWalker(part, kit) {
  const F = SF(kit); const r = F.rigBase(3.2); const i = r.inner;
  r.legs = []; for (const s of [-1, 1]) { const leg = kit.group(); leg.add(at(F.panel(0.45, 1.5, 0.45, 'navy', 0.1), 0, -1.5, 0)); leg.add(at(F.panel(0.8, 0.25, 1.1, 'hull', 0.08), 0, -1.55, 0.15)); leg.add(at(F.trim(0.47, 0.1, 0.47, 'accent'), 0, -0.5, 0)); at(leg, s * 0.75, 1.6, 0); i.add(leg); r.legs.push(leg); }
  i.add(at(F.panel(2.2, 1.1, 1.8, 'hull', 0.25), 0, 1.5, 0)); i.add(at(F.trim(2.24, 0.12, 1.84, 'accent'), 0, 2.2, 0)); i.add(at(F.glowStrip(1.6, 'glow', 0.1), 0, 1.85, 0.92));
  const e = F.eyes('angry'); at(e, 0, 1.95, 0.92); i.add(e);
  for (const s of [-1, 1]) { const g = kit.cyl(0.15, 0.15, 0.8, F.m('navy'), 10); g.geometry.rotateX(Math.PI / 2); at(g, s * 1.2, 1.7, 0.4); i.add(g); }
  const hatch = kit.group(); const dome = kit.sphere(0.55, glassMat(kit, 0xffd08a, 0.6)); dome.scale.y = 0.6; hatch.add(at(dome, 0, -0.1, 0)); hatch.add(at(F.trim(1.2, 0.1, 0.1, 'accent'), 0, -0.05, -0.55)); at(hatch, 0, 2.6, 0); i.add(hatch); r.hatch = hatch;
  const tgt = ringFlat(kit, 0.5, 0.05, glowMat(kit, ORANGE)); at(tgt, 0, 2.58, 0); i.add(tgt);
  return r.root;
}
function mTug(color) {
  return (part, kit) => {
    const F = SF(kit); const r = F.rigBase(1.1); const i = r.inner;
    i.add(at(F.panel(1.3, 0.7, 1.4, color, 0.25), 0, 0.15, 0)); i.add(at(F.trim(1.34, 0.1, 1.44, 'navy'), 0, 0.6, 0));
    const cab = kit.sphere(0.35, glassMat(kit)); at(cab, 0, 0.75, 0.25); i.add(cab); const e = F.eyes('angry'); e.scale.setScalar(0.8); at(e, 0, 0.6, 0.72); i.add(e);
    const emitter = kit.sphere(0.2, glowMat(kit, CYAN, 1.2)); at(emitter, 0, 0.35, -0.75); emitter.castShadow = false; i.add(emitter);
    const prop = kit.group(); for (let k = 0; k < 3; k++) { const b = kit.box(0.9, 0.04, 0.14, F.m('metal')); b.rotation.y = (k / 3) * Math.PI; prop.add(b); } at(prop, 0, -0.05, 0); i.add(prop); r.prop = prop;
    for (const s of [-1, 1]) i.add(at(thruster(kit, 0.14, 0.2), s * 0.55, 0.05, -0.5));
    return r.root;
  };
}
function mQuasar(part, kit) {
  const F = SF(kit); const r = F.rigBase(2.0); const i = r.inner;
  const disc = saucer(kit, 0.9, { dome: RED, body: 'navy', ring: 'accent' }); at(disc, 0, 0, 0); i.add(disc);
  i.add(at(F.panel(0.7, 0.75, 0.5, 'navy', 0.15), 0, 0.5, 0)); i.add(at(F.trim(0.72, 0.1, 0.52, 'accent'), 0, 1.0, 0));
  for (const s of [-1, 1]) { const ep = kit.sphere(0.16, F.m('accent')); ep.scale.y = 0.6; at(ep, s * 0.42, 1.08, 0); i.add(ep); }
  const head = kit.sphere(0.3, kit.mat(0xb6f0c8)); at(head, 0, 1.2, 0); i.add(head);
  const cap = kit.cyl(0.32, 0.36, 0.22, F.m('navy'), 16); at(cap, 0, 1.68, 0); i.add(cap); const bill = kit.box(0.42, 0.04, 0.22, F.m('accent')); at(bill, 0, 1.68, 0.28); i.add(bill);
  const badge = kit.star(0.08, 0.04, glowMat(kit, 0xffd23f)); at(badge, 0, 1.73, 0.33); i.add(badge);
  const e = F.eyes('angry'); e.scale.setScalar(0.75); at(e, 0, 1.43, 0.25); i.add(e);
  const cape = kit.group(); const cm = F.panel(0.8, 1.0, 0.06, 0xd23a4a, 0.02); at(cm, 0, -1.0, 0); cape.add(cm); at(cape, 0, 1.45, -0.28); i.add(cape); r.cape = cape;
  const beam = sweepTube(kit.mat(RED, { transparent: true, opacity: 0.88, emissive: RED, emissiveIntensity: 1.3, depthWrite: false }));
  r.root.add(beam); r.beam = beam;
  const halo = kit.group(); halo.visible = false; halo.position.y = 0.95;
  for (const sign of [-1, 1]) {
    const loop = ringFlat(kit, 1.1, 0.021, glowMat(kit, CYAN, 1.1));
    loop.rotation.z = sign * 0.48; halo.add(loop);
    halo.add(at(kit.sphere(0.065, glowMat(kit, CYAN)), sign * 0.98, 0.45, 0));
  }
  r.root.add(halo); r.deflector = halo;
  const ship = kit.group(); ship.add(at(F.panel(2.4, 0.3, 1.4, 'navy', 0.12), 0, -0.3, -0.1)); for (const s of [-1, 1]) { ship.add(at(F.panel(0.9, 0.12, 0.8, 'accent', 0.05), s * 1.5, -0.2, -0.3)); ship.add(at(thruster(kit, 0.18, 0.3), s * 0.6, -0.25, -0.9, -Math.PI / 2)); } ship.visible = false; i.add(ship); r.ship = ship;
  return r.root;
}

// ============================================================ defs
const E = (id, label, description, size, build, Cls, props = {}, extra = {}) => ({
  id: 'star_' + id, category: 'enemies', label, description, size, scaleMode: 'uniform', tier: extra.tier ?? 0, tags: ['star', 'space', 'enemy', ...(extra.tags || [])], props,
  buildMesh: build, create: (part, ctx) => new Cls(part, ctx), ...(extra.def || {}),
});
export const ENEMIES = [
  E('blip', 'Blip', 'Saucer drone that strafes around you and zaps', [1.2, 1.4, 1.2], mBlip, Blip, { altitude: N('Hover height', 2.5, 0.5, 8, 0.5) }, { tags: ['drone', 'flying', 'saucer'] }),
  E('trundle_bot', 'Trundle-bot', 'Tread bot with a front shield. Hit it from behind or stomp it', [1.4, 1.3, 1.6], mTrundle, Trundle, { patrol: N('Patrol', 4, 0, 20), hp: N('Hit points', 2, 1, 9) }, { tags: ['shield', 'robot'] }),
  E('zap_trooper', 'Zap Trooper', 'Trooper that keeps its distance and fires 3-shot bursts', [1, 1.6, 1], mTrooper, ZapTrooper, { hp: N('Hit points', 2, 1, 9) }, { tier: 1, tags: ['soldier', 'shooter'] }),
  E('orbiter', 'Orbiter', 'Circles its post and drops Mag-Mines', [1.6, 1.2, 1.6], mOrbiter, Orbiter, { radius: N('Orbit radius', 5, 2, 15, 0.5), altitude: N('Height', 3.5, 1, 10, 0.5), mineEvery: N('Mine every (s)', 4, 1.5, 12, 0.5) }, { tier: 1, tags: ['flying'] }),
  E('gravi_jelly', 'Gravi-Jelly', 'Floating jelly that pulls you in. Pops with one stomp', [1.4, 1.6, 1.4], mJelly, GraviJelly, { pull: N('Pull strength', 5, 1, 12, 0.5) }, { tags: ['gravity', 'jellyfish'] }),
  E('mag_mine', 'Mag-Mine', 'Homing mine: arms when you come close, then explodes', [1, 1, 1], mMine, MagMine, { range: N('Arm range', 7, 2, 15, 0.5) }, { tags: ['bomb', 'explosive'] }),
  E('laser_sentry', 'Laser Sentry', 'Turret sweeping a red laser beam. Jump the beam, stomp the turret', [1.2, 1.4, 1.2], mSentry, LaserSentry, { range: N('Beam range', 9, 3, 20, 0.5), sweep: N('Sweep (deg)', 90, 0, 360, 15), speed: N('Sweep speed', 0.9, 0.2, 3, 0.1) }, { tier: 1, tags: ['turret', 'laser', 'hazard'] }),
  E('hull_crawler', 'Hull Crawler', 'Crab bot that clings to ceilings and drops on you', [1.1, 0.7, 1.1], mCrawler, HullCrawler, { ceiling: B('On ceiling', false), patrol: N('Patrol', 3, 0, 20) }, { tags: ['crab', 'ceiling'] }),
  E('phase_wisp', 'Phase Wisp', 'Blinks next to you and dashes. Only hittable while tired after an attack', [1, 1.2, 1], mWisp, PhaseWisp, {}, { tier: 2, tags: ['ghost', 'teleport'] }),
  E('rock_mite', 'Rock Mite', 'Crystal-backed rock bug that splits in two', [1, 1, 1], mMite, RockMite, { patrol: N('Patrol', 3, 0, 20) }, { tags: ['rock', 'split'] }),
  E('comet_pup', 'Comet Pup', 'Excitable space pup that zooms and ricochets off walls', [0.9, 1, 1.2], mPup, CometPup, { speed: N('Speed', 7, 3, 14, 0.5) }, { tags: ['dog', 'fast'] }),
  E('static_nebulon', 'Static Nebulon', 'Storm cloud: immune until it discharges, then hit it', [1.8, 1.6, 1.8], mNebulon, Nebulon, { zapRadius: N('Zap radius', 3.2, 1.5, 6, 0.1) }, { tier: 2, tags: ['cloud', 'electric', 'shock'] }),
  E('mirror_drone', 'Mirror Drone', 'Its mirror face reflects shots. Hit it from the side', [1.3, 1.6, 1.3], mMirror, MirrorDrone, {}, { tier: 2, tags: ['reflect', 'flying'] }),
  E('swarmling', 'Swarmling', 'Tiny buzzing bug that flocks around you', [0.5, 0.5, 0.5], mSwarmling, Swarmling, {}, { tags: ['bug', 'swarm', 'flying'] }),
  E('swarm_hive', 'Swarm Hive', 'Pod that keeps hatching Swarmlings until destroyed', [1.4, 2, 1.4], mHive, SwarmHive, { count: N('Max swarm', 10, 2, 20), hp: N('Hit points', 4, 1, 12) }, { tier: 1, tags: ['spawner', 'swarm'] }),
  E('shield_projector', 'Shield Projector', 'Makes nearby Starhopper foes invulnerable until destroyed', [1.1, 1.6, 1.1], mProjector, ShieldProjector, { radius: N('Shield radius', 9, 3, 20, 0.5), hp: N('Hit points', 3, 1, 9) }, { tier: 2, tags: ['support', 'shield'] }),
  E('plasma_slug', 'Plasma Slug', 'Slow slug leaving a glowing hazard trail on the hull', [1, 0.9, 1.4], mSlug, PlasmaSlug, { patrol: N('Patrol', 4, 0, 20) }, { tags: ['slug', 'hazard', 'trail'] }),
  E('chrono_cadet', 'Chrono Cadet', 'Rewinds time to undo its own defeat. Once', [1, 1.5, 1], mCadet, ChronoCadet, {}, { tier: 3, tags: ['time', 'shooter'] }),
  E('meteor_mole', 'Meteor Mole', 'Burrows through moon dust and pops up under you', [1.1, 1.1, 1.1], mMole, MeteorMole, { hp: N('Hit points', 2, 1, 6) }, { tier: 1, tags: ['burrow', 'mole'] }),
  E('void_angler', 'Void Angler', 'Lurks behind a fake star-chip lure and chomps', [1.6, 2, 2.2], mAngler, VoidAngler, { hp: N('Hit points', 2, 1, 6) }, { tier: 2, tags: ['fish', 'lure', 'trap'] }),
  E('dock_loader', 'Dock Loader', 'Loader bot that lobs cargo crates at you', [1.8, 2, 1.6], mLoader, DockLoader, { hp: N('Hit points', 3, 1, 9) }, { tier: 1, tags: ['robot', 'throw'] }),
  E('vanguard_walker', 'Vanguard Walker (mini-boss)', 'Mini-boss mech: leaps and sends shockwaves. Only its cockpit (stomp) or blasts hurt it', [3, 3.6, 2.4], mWalker, VanguardWalker,
    { hp: N('Hit points', 4, 1, 12), aggro: N('Wake range', 16, 6, 40), drop: { type: 'select', label: 'Drops', options: ['big_coin', 'heart', 'goal_star', 'star_data_core', 'star_token', 'none'], default: 'star_data_core' } }, { tier: 2, tags: ['boss', 'miniboss', 'mech'] }),
  E('twin_tugs', 'Twin Tugs Pollux & Pax (mini-boss)', 'Two tug ships circling with a tether beam between them. Jump the beam, stomp the tugs', [2, 1.8, 2], mTug('accent'), TwinTugs,
    { gap: N('Gap (m)', 8, 4, 16, 0.5), hp: N('Hit points each', 3, 1, 9) }, { tier: 2, tags: ['boss', 'miniboss', 'pair', 'beam'] }),
  E('tug_pax', 'Pax (tug)', 'Pollux\'s twin. Spawned by Twin Tugs', [2, 1.8, 2], mTug(0x4dc0ff), TugPax, {}, { tier: 2, def: { hidden: true } }),
  E('admiral_quasar', 'Admiral Quasar (boss)', 'Boss: drone swarms, a spinning beam sweep, and an escape ship. Stomp him when he lands, shoot him when he flees', [2.2, 2.4, 2.2], mQuasar, AdmiralQuasar,
    { hp: N('Hit points', 6, 2, 16), aggro: N('Wake range', 18, 6, 40), arena: N('Arena radius', 10, 5, 20, 0.5), drop: { type: 'select', label: 'Drops', options: ['goal_star', 'star_token', 'big_coin', 'none'], default: 'goal_star' } }, { tier: 3, tags: ['boss', 'admiral'] }),
];
