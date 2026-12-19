// crumb enemy base: HP + resist/weak, knockback, Heat & Chill reactions (meltsInHeat / setsInCold), loot drops, helpers.
import * as THREE from 'three';
import { EnemyBase, fwd, yawOf, num, styleFor } from '../../parts/enemies_base.js';
import { spawnPart } from '../../parts/mech_util.js';
import { heatAtLocal, addHeat } from './heat.js';

export { fwd, yawOf, num };
const LETHAL = new Set(['star', 'crush', 'shell']);
const _v = new THREE.Vector3();

export class Foe extends EnemyBase {
  constructor(part, ctx, o = {}) {
    super(part, ctx, o);
    this.hp = this.maxHp = num(this.props.hp, o.hp ?? 1); this.resist = o.resist || {}; this.weak = o.weak || {};
    this.stompable = o.stompable ?? true; this.contactDamage = o.contactDamage ?? 1; this.heavy = !!o.heavy; this.loot = o.loot ?? null;
    this.speed = num(this.props.speed, o.speed ?? 2); this.heat = 0; this._heatT = Math.random() * 0.5;
    this.meltsInHeat = !!o.meltsInHeat; this.heatPowerV = o.heatPower ?? 0; this.heatR = o.heatR ?? 3;
    if (this.heatPowerV) addHeat(ctx, this);
  }
  // heat source contract (heat.js)
  heatPower() { return this.dead || this.dying ? 0 : this.heatPowerV; }
  heatPos() { return this.pos; }
  update(dt, ctx = this.ctx) {
    if (!this.dead && (this._heatT -= dt) <= 0) {
      this._heatT = 0.5; this.heat = heatAtLocal(ctx, this.pos) - (this.heatPowerV || 0) * 0.9;
      if (this.meltsInHeat && this.heat > 0.5) { this.fx('smoke', this.center(), { count: 4, color: 0xffffff }); this.onHeat?.(this.heat); }
    }
    super.update(dt, ctx);
  }
  immune(hit) { return false; }
  onHit(hit, ctx = this.ctx) {
    if (this.dying || this.dead) return false;
    const k = hit?.kind;
    if (this.immune(hit)) { this.sfx('clang', { pitch: 1.3 }); this.fx('sparkle', this.center(), { count: 5, color: 0xffffff }); this.poke(-0.3); return false; }
    if (LETHAL.has(k) && !this.isBoss) { this.die(styleFor(k), hit); return true; }
    if (this.invuln > 0) return false;
    const el = hit?.element || k;
    let d = (hit?.damage ?? 1) * (this.weak[k] ?? this.weak[el] ?? 1) * (this.resist[k] ?? this.resist[el] ?? 1);
    if (k === 'stomp' || k === 'dive') d = Math.max(d, 1); if (k === 'pound') d = Math.max(d, 2); if (k === 'explosion') d = Math.max(d, 2);
    if (d <= 0) { this.sfx('clang'); this.poke(-0.2); return false; }
    if ((k === 'ice' || hit?.element === 'ice') && !this.isBoss && this.freezable !== false && this.hp - d > 0) { this.hp -= d; this.freeze(hit.freeze ?? 3.5); return true; }
    this.hp -= d; this.hurtFlash(); this.poke(-0.6); this.invuln = this.isBoss ? 0.45 : 0.2;
    if (!this.heavy && hit?.dir && this.body && !this.noPhysics && this.hp > 0) { const kb = hit.knock ?? 3; this.body.vel.x += hit.dir.x * kb; this.body.vel.z += hit.dir.z * kb; if (this.gravity > 0) { this.body.vel.y = Math.max(this.body.vel.y, 4); this.body.grounded = false; } }
    if (this.hp <= 0) this.die(styleFor(k), hit); else this.onHurt?.(hit);
    return true;
  }
  onDeath(style, hit) {
    const l = this.props.loot ?? this.loot; if (!l || l === 'none') return;
    const n = l === 'crumb_sugar_coin' ? 2 : 1;
    for (let i = 0; i < n; i++) spawnPart(this.ctx, l, _v.set(this.pos.x + (i - 0.5) * 0.6, this.pos.y + 0.2, this.pos.z), 0, { pop: true, popHeight: 1.2 });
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
  afterPhysics(dt) { if (this.wallHit(dt)) this._wall = true; }
  strike(r = 2, arcCos = 0.2, n = 1, kb = 1.2) {
    const p = this.plr(); if (!p) return false; const d = this.toPlayer(_v);
    if (d > r || Math.abs(p.pos.y - this.pos.y) > 1.8) return false;
    const f = fwd(this.yaw); if (d > 0.4 && (f.x * _v.x + f.z * _v.z) < arcCos) return false;
    return this.hurtPlayer(n, kb);
  }
  dirToPlayer(out = new THREE.Vector3()) { const p = this.plr(); if (!p) return fwd(this.yaw, out); const c = this.center(); return out.set(p.pos.x - c.x, p.pos.y + 0.8 - c.y, p.pos.z - c.z).normalize(); }
  // hit came from the front half
  fromFront(hit, lim = -0.2) { const d = hit?.dir; if (!d) return false; const f = fwd(this.yaw); return f.x * d.x + f.z * d.z < lim; }
}

export function lobDir(from, to, v, g, out = new THREE.Vector3()) {
  const dx = to.x - from.x, dz = to.z - from.z, dy = to.y - from.y; const d = Math.hypot(dx, dz) || 1; const v2 = v * v;
  const disc = v2 * v2 - g * (g * d * d + 2 * dy * v2); const th = disc < 0 ? Math.PI / 4 : Math.atan((v2 - Math.sqrt(disc)) / (g * d));
  return out.set((dx / d) * Math.cos(th), Math.sin(th), (dz / d) * Math.cos(th));
}
export const enemy = (id, label, description, size, extra, buildMesh, Cls) => ({
  id, category: 'enemies', label, description, size, scaleMode: 'uniform', tier: extra.tier ?? 0, tags: ['kitchen', ...(extra.tags || [])], hidden: !!extra.hidden,
  props: { ...(extra.props || {}) }, buildMesh, create: (part, ctx) => new Cls(part, ctx), boss: extra.boss, lore: extra.lore,
});
export const SPEED = (d) => ({ type: 'number', label: 'Speed', default: d, min: 0.5, max: 12, step: 0.5 });
export const PATROL = { type: 'number', label: 'Patrol (m)', default: 4, min: 0, max: 20, step: 1 };
export const LOOT = (d = 'none') => ({ type: 'select', label: 'Drops', options: ['none', 'crumb_sugar_coin', 'crumb_sprinkle_gem', 'crumb_golden_spoon', 'crumb_token', 'crumb_cupcake_heart', 'crumb_recipe_page', 'goal_star'], default: d });
// player stun (sneeze, frost): short control lock + a wobble
export function stunPlayer(ctx, secs = 0.8) { const p = ctx.player; if (!p || p.dead || p.invincible) return; try { p.controlLock = Math.max(p.controlLock || 0, secs); p.vel.x *= 0.2; p.vel.z *= 0.2; ctx.particles?.burst?.('star', new THREE.Vector3(p.pos.x, p.pos.y + 1.8, p.pos.z), { count: 5 }); } catch (e) {} }
