// frost enemy base: HP via EnemyBase.applyDamage (resist / weak maps), loot drops, chase / patrol / strike helpers, lob aim,
// and "chill" (frosty foes nibble your warmth meter when the level is cold).
import * as THREE from 'three';
import { EnemyBase, fwd, yawOf, num } from '../../parts/enemies_base.js';
import { spawnPart } from '../../parts/mech_util.js';

export { fwd, yawOf, num };
const _v = new THREE.Vector3();

// lower the player's warmth (only matters when ctx.weather.cold)
export function chill(ctx, amt = 0.1) { const w = ctx?.weather; if (w && w.cold && typeof w.warmth === 'number') w.warmth = Math.max(0, w.warmth - amt); }
export function warm(ctx, amt = 1) { const w = ctx?.weather; if (w && typeof w.warmth === 'number') w.warmth = Math.min(1, w.warmth + amt); }

export class Foe extends EnemyBase {
  constructor(part, ctx, o = {}) {
    super(part, ctx, o);
    this.hp = this.maxHp = num(this.props.hp, o.hp ?? 1);
    if (o.resist) this.resist = o.resist; if (o.weak) this.weak = o.weak;
    this.stompable = o.stompable ?? true; this.contactDamage = o.contactDamage ?? 1; this.heavy = !!o.heavy; this.loot = o.loot ?? null;
    this.speed = num(this.props.speed, o.speed ?? 2); this.chillAmt = o.chill ?? 0.08;
    if (o.freezable === false) this.freezable = false;
  }
  hurtPlayer(n = 1, kb = 1, from = this.pos) { const ok = super.hurtPlayer(n, kb, from); if (ok) chill(this.ctx, this.chillAmt); return ok; }
  onDeath(style, hit) {
    const l = this.props.loot ?? this.loot; if (!l || l === 'none') return;
    const n = l === 'frost_snowflake' ? 3 : 1;
    for (let i = 0; i < n; i++) spawnPart(this.ctx, l, _v.set(this.pos.x + (i - (n - 1) / 2) * 0.6, this.pos.y + 0.2, this.pos.z), 0, { pop: true, popHeight: 1.2 });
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
  // fly toward a point (gravity-free foes)
  moveTo(t, dt, sp) { _v.copy(t).sub(this.pos); const d = _v.length(); if (d > 0.01) { const s = Math.min(d, sp * dt); this.pos.addScaledVector(_v, s / d); if (Math.abs(_v.x) + Math.abs(_v.z) > 0.01) this.turnToward(yawOf(_v.x, _v.z), 6, dt); } return d; }
}

export function lobDir(from, to, v, g, out = new THREE.Vector3()) {
  const dx = to.x - from.x, dz = to.z - from.z, dy = to.y - from.y; const d = Math.hypot(dx, dz) || 1; const v2 = v * v;
  const disc = v2 * v2 - g * (g * d * d + 2 * dy * v2); const th = disc < 0 ? Math.PI / 4 : Math.atan((v2 - Math.sqrt(disc)) / (g * d));
  return out.set((dx / d) * Math.cos(th), Math.sin(th), (dz / d) * Math.cos(th));
}
export const enemy = (id, label, description, size, extra, buildMesh, Cls) => ({
  id, category: 'enemies', label, description, size, scaleMode: 'uniform', tier: extra.tier ?? 0, tags: ['frost', ...(extra.tags || [])], hidden: !!extra.hidden,
  props: { ...(extra.props || {}) }, buildMesh, create: (part, ctx) => new Cls(part, ctx), max: extra.max, isBoss: !!extra.boss,
});
export const SPEED = (d) => ({ type: 'number', label: 'Speed', default: d, min: 0.5, max: 12, step: 0.5 });
export const PATROL = { type: 'number', label: 'Patrol (m)', default: 4, min: 0, max: 20, step: 1 };
export const LOOT = (d = 'none') => ({ type: 'select', label: 'Drops', options: ['none', 'frost_snowflake', 'frost_cocoa_mug', 'frost_ice_key', 'frost_token', 'frost_aurora_shard', 'frost_festival_ticket', 'heart', 'goal_star'], default: d });
