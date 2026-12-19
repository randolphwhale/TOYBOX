// stomp enemy base: HP + resist/weak, knockback, rampage points on death, loot, team (allegiance), shrink-ray status.
import * as THREE from 'three';
import { EnemyBase, fwd, yawOf, num, styleFor } from '../../parts/enemies_base.js';
import { spawnPart } from '../../parts/mech_util.js';
import { gainRampage, activeMonster } from './rampage.js';

export { fwd, yawOf, num };
const LETHAL = new Set(['star', 'crush', 'shell']);
const _v = new THREE.Vector3();

export class Unit extends EnemyBase {
  constructor(part, ctx, o = {}) {
    super(part, ctx, o);
    this.hp = this.maxHp = num(this.props.hp, o.hp ?? 1); this.resist = o.resist || {}; this.weak = o.weak || {};
    this.stompable = o.stompable ?? true; this.contactDamage = o.contactDamage ?? 1; this.heavy = !!o.heavy; this.loot = o.loot ?? null;
    this.points = o.points ?? 10; this.speed = num(this.props.speed, o.speed ?? 2); this.shrunkT = 0; this._shr = 1;
    const tm = this.props.team; if (tm && tm !== 'default') this.team = tm; else if (o.team) this.team = o.team;
    if (o.gravity === 0) this.gravity = 0;
  }
  get monster() { return activeMonster(this.ctx); }
  update(dt, ctx = this.ctx) {
    if (this.shrunkT > 0 && !this.dying) {
      this.shrunkT -= dt; this._shr += (0.4 - this._shr) * Math.min(1, dt * 8); this.rig.inner.scale.setScalar(this._shr);
      this.contactDamage = 0; this.stopH(dt, 20); this.t += dt;
      if (!this.noPhysics) this.physicsStep(dt, ctx); this.updateVisualFx(dt);
      if (this.shrunkT <= 0) { this.rig.inner.scale.setScalar(1); this._shr = 1; this.contactDamage = this._cd0 ?? 1; }
      return;
    }
    if (this._cd0 === undefined) this._cd0 = this.contactDamage;
    super.update(dt, ctx);
  }
  immune(hit) { return false; }
  onHit(hit, ctx = this.ctx) {
    if (this.dying || this.dead) return false;
    const k = hit?.kind;
    if (this.shrunkT > 0) { this.die('squash', hit); return true; }
    if (this.immune(hit)) { this.sfx('clang', { pitch: 1.3 }); this.fx('sparkle', this.center(), { count: 5, color: 0xffffff }); this.poke(-0.3); return false; }
    if (LETHAL.has(k) && !this.isBoss && !this.tough) { this.die(styleFor(k), hit); return true; }
    if (this.invuln > 0) return false;
    let d = (hit?.damage ?? 1) * (this.weak[k] ?? 1) * (this.resist[k] ?? 1);
    if (k === 'stomp' || k === 'dive') d = Math.max(d, 1); if (k === 'pound') d = Math.max(d, 2); if (k === 'explosion') d = Math.max(d, 2);
    if (LETHAL.has(k) && (this.isBoss || this.tough)) d = Math.max(d, 3);
    if (d <= 0) { this.sfx('clang'); this.poke(-0.2); return false; }
    this.hp -= d; this.hurtFlash(); this.poke(-0.6); this.invuln = this.isBoss ? 0.4 : 0.18;
    if (!this.heavy && hit?.dir && this.body && !this.noPhysics && this.hp > 0) { const kb = hit.knock ?? 3; this.body.vel.x += hit.dir.x * kb; this.body.vel.z += hit.dir.z * kb; if (this.gravity > 0) { this.body.vel.y = Math.max(this.body.vel.y, 4); this.body.grounded = false; } }
    if (this.hp <= 0) this.die(styleFor(k), hit); else this.onHurt?.(hit);
    return true;
  }
  onDeath(style, hit) {
    try { gainRampage(this.ctx, this.points, this.center()); } catch (e) {}
    const l = this.props.loot ?? this.loot; if (l && l !== 'none') spawnPart(this.ctx, l, _v.set(this.pos.x, this.pos.y + 0.3, this.pos.z), 0, { pop: true, popHeight: 1.2 });
    this.onDefeat?.(style, hit);
  }
  chase(dt, speed, sign = 1, rate = 6) {
    const d = this.toPlayer(_v); if (d === Infinity) { this.stopH(dt); return d; }
    this.turnToward(yawOf(_v.x * sign, _v.z * sign), rate, dt);
    if (this.body.grounded && this.ledgeAhead(0.5)) this.stopH(dt, 40); else this.walk(speed);
    return d;
  }
  patrol(dt, speed = this.speed) {
    if (this._turn > 0) { this._turn -= dt; this.stopH(dt, 40); this.turnToward(this._tgt, 8, dt); return; }
    this.walk(speed);
    const dist = Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z), R = num(this.props.patrol, 4);
    const out = (this.pos.x - this.home.x) * Math.sin(this.yaw) + (this.pos.z - this.home.z) * Math.cos(this.yaw) > 0;
    if ((this.body.grounded && this.ledgeAhead(0.4)) || (dist > R && out) || this._wall) { this._wall = false; this._turn = 0.35; this._tgt = this.yaw + Math.PI; this.poke(-0.4); }
  }
  afterPhysics(dt) { if (!this.noPhysics && this.wallHit(dt)) this._wall = true; }
  strike(r = 2, arcCos = 0.2, n = 1, kb = 1.2) {
    const p = this.plr(); if (!p) return false; const d = this.toPlayer(_v);
    if (d > r || Math.abs(p.pos.y - this.pos.y) > 1.8 + this.body.height * 0.5) return false;
    const f = fwd(this.yaw); if (d > 0.4 && (f.x * _v.x + f.z * _v.z) < arcCos) return false;
    return this.hurtPlayer(n, kb);
  }
  // fly toward t (no physics)
  flyTo(t, dt, sp, rate = 5) { _v.copy(t).sub(this.pos); const d = _v.length(); if (d > 0.01) { const s = Math.min(d, sp * dt); this.pos.addScaledVector(_v, s / d); if (Math.abs(_v.x) + Math.abs(_v.z) > 0.01) this.turnToward(yawOf(_v.x, _v.z), rate, dt); } return d; }
  // aim vector from a point to the target's chest (out normalized)
  aimFrom(from, out = new THREE.Vector3(), lead = 0.9) { const p = this.plr(); if (!p) return null; out.set(p.pos.x - from.x, p.pos.y + lead - from.y, p.pos.z - from.z); return out.normalize(); }
  shoot(proj, from, dir) { try { return this.ctx.combat?.fire(proj, { from, dir, owner: this }); } catch (e) { return null; } }
}

export const enemy = (id, label, description, size, extra, buildMesh, Cls) => ({
  id, category: 'enemies', label, description, size, scaleMode: 'uniform', tier: extra.tier ?? 0, tags: extra.tags || [], hidden: !!extra.hidden, boss: !!extra.boss,
  props: { team: TEAM, ...(extra.props || {}) }, buildMesh, create: (part, ctx) => new Cls(part, ctx), max: extra.max,
});
export const TEAM = { type: 'select', label: 'Team (allegiance)', options: ['default', 'corps', 'moth', 'crab', 'slime', 'robot', 'player', 'wild'], default: 'default' };
export const SPEED = (d) => ({ type: 'number', label: 'Speed', default: d, min: 0.5, max: 14, step: 0.5 });
export const PATROL = { type: 'number', label: 'Patrol (m)', default: 4, min: 0, max: 20, step: 1 };
export const LOOT = (d = 'none') => ({ type: 'select', label: 'Drops', options: ['none', 'coin', 'heart', 'stomp_bolt_coin', 'stomp_grow_candy', 'stomp_corps_keycard', 'stomp_token', 'stomp_battery_heart', 'goal_star'], default: d });
