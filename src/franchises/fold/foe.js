// fold enemy base: paper foes. HP + resist/weak maps, paper material (fire ignites them via the elements table, water soaks
// them: SOGGY foes move at half speed, can't jump and drip), knockback, loot drops, chase/patrol/strike helpers.
import * as THREE from 'three';
import { EnemyBase, fwd, yawOf, num, styleFor } from '../../parts/enemies_base.js';
import { spawnPart } from '../../parts/mech_util.js';

export { fwd, yawOf, num };
const LETHAL = new Set(['star', 'crush', 'shell']);
const _v = new THREE.Vector3();

export class Foe extends EnemyBase {
  constructor(part, ctx, o = {}) {
    super(part, ctx, o);
    this.hp = this.maxHp = num(this.props.hp, o.hp ?? 1); this.resist = o.resist || {}; this.weak = { fire: 1.5, ...(o.weak || {}) };
    this.stompable = o.stompable ?? true; this.contactDamage = o.contactDamage ?? 1; this.heavy = !!o.heavy; this.loot = o.loot ?? null;
    this.speed = num(this.props.speed, o.speed ?? 2); this.material = o.material ?? 'wood'; this.paper = o.paper ?? true;
    this._dripT = 0;
  }
  // SOGGY: soaked paper (elements status wet) is heavy and slow
  get soggy() { return this.paper && (this._es?.wet ?? 0) > 0; }
  get spd() { return this.speed * (this.soggy ? 0.5 : 1); }
  update(dt, ctx = this.ctx) {
    if (this.soggy && !this.dying && (this._dripT -= dt) <= 0) { this._dripT = 0.3; this.fx('splash', this.center(), { count: 1, color: 0x9fd0ff, size: 0.5 }); }
    super.update(dt, ctx);
  }
  immune(hit) { return false; }
  onHit(hit, ctx = this.ctx) {
    if (this.dying || this.dead) return false;
    const k = hit?.kind;
    if (this.immune(hit)) { this.sfx('clang', { pitch: 1.4 }); this.fx('sparkle', this.center(), { count: 5, color: 0xffffff }); this.poke(-0.3); return false; }
    if (LETHAL.has(k) && !this.isBoss) { this.die(styleFor(k), hit); return true; }
    if (this.invuln > 0) return false;
    let d = (hit?.damage ?? 1) * (this.weak[k] ?? this.weak[hit?.element] ?? 1) * (this.resist[k] ?? 1);
    if (k === 'stomp' || k === 'dive') d = Math.max(d, 1); if (k === 'pound') d = Math.max(d, 2); if (k === 'explosion') d = Math.max(d, 2);
    if (d <= 0) { this.sfx('clang'); this.poke(-0.2); return false; }
    this.hp -= d; this.hurtFlash(); this.poke(-0.6); this.invuln = this.isBoss ? 0.45 : 0.2;
    this.fx('debris', this.center(), { count: 4, color: 0xf7f3ea }); this.sfx('break', { pitch: 1.2 });
    if (!this.heavy && !this.soggy && hit?.dir && this.body && !this.noPhysics && this.hp > 0) { const kb = hit.knock ?? 3; this.body.vel.x += hit.dir.x * kb; this.body.vel.z += hit.dir.z * kb; if (this.gravity > 0) { this.body.vel.y = Math.max(this.body.vel.y, 4); this.body.grounded = false; } }
    if (this.hp <= 0) this.die(styleFor(k), hit); else this.onHurt?.(hit);
    return true;
  }
  onDeath(style, hit) {
    this.fx('confetti', this.center(), { count: 10 });
    const l = this.props.loot ?? this.loot; if (!l || l === 'none') return;
    spawnPart(this.ctx, l, _v.set(this.pos.x, this.pos.y + 0.2, this.pos.z), 0, { pop: true, popHeight: 1.2 });
  }
  chase(dt, speed, sign = 1, rate = 6) {
    const d = this.toPlayer(_v); if (d === Infinity) { this.stopH(dt); return d; }
    this.turnToward(yawOf(_v.x * sign, _v.z * sign), rate, dt);
    if (this.body.grounded && this.ledgeAhead(0.5)) this.stopH(dt, 40); else this.walk(speed);
    return d;
  }
  patrol(dt, speed = this.spd) {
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
  hop(vy) { if (this.body.grounded && !this.soggy) { this.body.vel.y = vy; this.body.grounded = false; return true; } return false; }
  moveTo(t, dt, sp) { _v.copy(t).sub(this.pos); const d = _v.length(); if (d > 0.01) { const s = Math.min(d, sp * dt); this.pos.addScaledVector(_v, s / d); this.turnToward(yawOf(_v.x, _v.z), 6, dt); } return d; }
}
export const enemy = (id, label, description, size, extra, buildMesh, Cls) => ({
  id, category: 'enemies', label, description, size, scaleMode: 'uniform', tier: extra.tier ?? 0, tags: ['paper', ...(extra.tags || [])], hidden: !!extra.hidden,
  props: { ...(extra.props || {}) }, buildMesh, create: (part, ctx) => new Cls(part, ctx), max: extra.max,
});
export const SPEED = (d) => ({ type: 'number', label: 'Speed', default: d, min: 0.5, max: 12, step: 0.5 });
export const PATROL = { type: 'number', label: 'Patrol (m)', default: 4, min: 0, max: 20, step: 1 };
export const LOOT = (d = 'none') => ({ type: 'select', label: 'Drops', options: ['none', 'fold_paper_coin', 'fold_paper_crane_gem', 'fold_seal_stamp', 'fold_token', 'fold_heart_envelope', 'fold_tape_roll_ammo', 'goal_star'], default: d });
