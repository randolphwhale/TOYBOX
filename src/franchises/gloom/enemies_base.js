// gloom enemy base: HP + resist/weak, fear (Fear Shout), stun (lantern flash / bell), garlic aura and shadow-cloak awareness.
import * as THREE from 'three';
import { EnemyBase, styleFor, fwd, yawOf } from '../../parts/enemies_base.js';
import { veilOn, litAt } from './veil.js';

export const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
const LETHAL = new Set(['star', 'crush', 'shell']);

// live gloom enemies per ctx (bells / lantern flashes / fear shout find them fast)
const LIVE = new WeakMap();
export function gloomLive(ctx) { let s = LIVE.get(ctx); if (!s) { s = new Set(); LIVE.set(ctx, s); } return s; }

// generic status helpers usable on ANY enemy (gloom ones honour them fully, others get a knock / hop)
export function stunEnemy(e, t = 2) { if (!e || e.dead) return; if (e.isGloom) e.stun(t); else { e.body?.vel?.set?.(0, 5, 0); e.hurtFlash?.(0.4, 0xb79cff); } }
export function fearEnemy(e, t = 3, from) {
  if (!e || e.dead) return;
  if (e.isGloom) { e.fear(t); return; }
  if (e.body?.vel && from) { const dx = e.pos.x - from.x, dz = e.pos.z - from.z, d = Math.hypot(dx, dz) || 1; e.body.vel.x = (dx / d) * 9; e.body.vel.z = (dz / d) * 9; e.body.vel.y = 6; }
  e.showAlert?.(0.8);
}

export class Gloomy extends EnemyBase {
  constructor(part, ctx, opts = {}) {
    super(part, ctx, opts);
    this.isGloom = true; this.isGhost = !!opts.ghost;
    this.maxHp = this.hp = Math.max(1, Math.round((opts.hp ?? 1) * (this.props.tough ? 2 : 1)));
    this.stompable = opts.stompable ?? true; this.contactDamage = opts.contactDamage ?? 1;
    this.stunT = 0; this.fearT = 0; this.boss = !!opts.boss;
    if (this.boss) this.isBoss = true;
    if (opts.flying) { this.noPhysics = true; this.vel = new THREE.Vector3(); }
    if (opts.resist) this.resist = opts.resist; if (opts.weak) this.weak = opts.weak;
    gloomLive(ctx).add(this);
  }
  // ghosts haunt by night: with a day/night clock running they doze through the day (EnemyBase._dozing). Static-sky levels keep
  // them always awake (an inactive clock would otherwise mean "always day"). props.activeAt: auto | night | day | always.
  get activeAt() { const a = this.props?.activeAt; if (a === 'night' || a === 'day') return a; if (a === 'always') return undefined; return this.isGhost && this.ctx?.clock?.active ? 'night' : undefined; }
  onRemoved() { gloomLive(this.ctx).delete(this); }
  // Quiet despawn and level teardown bypass the death animation.
  dispose() { gloomLive(this.ctx).delete(this); super.dispose(); }
  stun(t = 2) { if (this.dead || this.boss && this.stunT > 0) return; this.stunT = Math.max(this.stunT, this.boss ? t * 0.5 : t); this.hurtFlash(0.3, 0xb79cff); this.poke(-0.5); if (this.rig.dizzy) this.rig.dizzy.visible = true; this.onStun?.(); }
  fear(t = 3) { if (this.dead || this.boss) return; this.fearT = Math.max(this.fearT, t); this.showAlert(0.8); this.poke(0.6); }
  // the player is "hidden" while wearing the shadow cloak and standing (almost) still
  playerHidden() { const p = this.plr(); if (!p) return true; return this.ctx.equipment?.back === 'gloom_shadow_cloak' && Math.hypot(p.vel?.x ?? 0, p.vel?.z ?? 0) < 1.2; }
  garlicNear(r = 3.2) { if (this.ctx.equipment?.back !== 'gloom_garlic_garland') return false; const p = this.plr(); return !!p && p.pos.distanceToSquared(this.pos) < r * r; }
  lit(extra = 0) { return litAt(this.ctx, this.center(_v3), extra); }
  veil() { return veilOn(this.ctx); }
  dist() { return this.playerHidden() ? Infinity : this.toPlayer(_v1); }
  think(dt, ctx) {
    if (this.stunT > 0) { this.stunT -= dt; this.stopH(dt, 40); if (this.vel) this.vel.multiplyScalar(Math.max(0, 1 - dt * 6)); this.rig.spin.rotation.z = Math.sin(this.t * 18) * 0.12 * Math.min(1, this.stunT); if (this.stunT <= 0) { this.rig.spin.rotation.z = 0; if (this.rig.dizzy) this.rig.dizzy.visible = false; } this.flyIntegrate(dt); return; }
    if (this.fearT > 0 || this.garlicNear()) {
      this.fearT -= dt; const d = this.toPlayer(_v1);
      if (d < 14) { this.turnToward(yawOf(-_v1.x, -_v1.z), 8, dt); if (this.vel) { this.vel.x = -_v1.x * 5; this.vel.z = -_v1.z * 5; } else if (!this.ledgeAhead(0.4)) this.walk(4.5); else this.stopH(dt); }
      this.rig.spin.rotation.z = Math.sin(this.t * 30) * 0.06; this.flyIntegrate(dt); return;
    }
    this.act(dt, ctx);
    this.flyIntegrate(dt);
  }
  act(dt, ctx) {}
  // flying integrate (no collision): pos += vel*dt, refresh pose
  flyIntegrate(dt) { if (!this.vel || this.dying) return; this.pos.addScaledVector(this.vel, dt); this.ctx.world?._refreshOwner?.(this); }
  // steer flying velocity toward a world point
  flyTo(x, y, z, speed, dt, accel = 6) {
    _v2.set(x - this.pos.x, y - this.pos.y, z - this.pos.z); const d = _v2.length();
    if (d > 0.01) _v2.multiplyScalar(Math.min(speed, d * 3) / d); else _v2.set(0, 0, 0);
    this.vel.lerp(_v2, Math.min(1, accel * dt));
    if (Math.abs(this.vel.x) + Math.abs(this.vel.z) > 0.2) this.turnToward(yawOf(this.vel.x, this.vel.z), 6, dt);
    return d;
  }
  canBeHit(hit) { return true; }
  onHit(hit, ctx = this.ctx) {
    if (this.dying || this.dead || !hit) return;
    if (!this.canBeHit(hit)) { this.poke(0.3); return; }
    if (this.invuln > 0 && !LETHAL.has(hit.kind)) return;
    let dmg = hit.damage ?? 1;
    if (LETHAL.has(hit.kind) && !this.boss) dmg = 999;
    if (hit.kind === 'explosion') dmg = this.boss ? 2 : 999;
    if (this.isGhost && (hit.kind === 'magic' || hit.element === 'light' || hit.element === 'silver')) dmg *= 2;
    if (this.resist) { const r = this.resist[hit.kind] ?? (hit.element ? this.resist[hit.element] : undefined); if (r != null) dmg *= r; }
    if (this.weak) { const w = this.weak[hit.kind] ?? (hit.element ? this.weak[hit.element] : undefined); if (w != null) dmg *= w; }
    if (dmg <= 0) { this.poke(0.4); this.sfx('clang', { pitch: 1.4, volume: 0.5 }); return; }
    this.hp -= dmg; this.onDamaged?.(hit, dmg);
    if (this.boss) try { ctx.events?.emit?.('bossHp', { id: this.id, name: this.part?.type, hp: Math.max(0, this.hp), max: this.maxHp }); } catch (e) {}
    if (this.hp <= 0) { this.die(styleFor(hit.kind), hit); return; }
    this.hurtFlash(); this.invuln = this.boss ? 0.8 : 0.35; this.poke(-0.6);
    const kb = hit.knock ?? (this.boss ? 0 : 5);
    if (kb && hit.dir) { if (this.vel) this.vel.addScaledVector(hit.dir, kb); else { this.body.vel.x += hit.dir.x * kb; this.body.vel.z += hit.dir.z * kb; this.body.vel.y = Math.max(this.body.vel.y, 4); } }
    this.sfx('hurt', { pitch: 1.5, volume: 0.6 });
  }
  onStomp(player, ctx) {
    if (!this.stompable) { if (this.stompBounceOnly) { this.bouncePlayer(10); this.poke(-0.5); return; } this.hurtPlayer(this.contactDamage || 1); return; }
    this.bouncePlayer(11);
    this.onHit({ kind: player.isPounding ? 'pound' : 'stomp', damage: (player.isPounding ? 2 : 1) * (this.boss ? 2 : 1), from: player, dir: new THREE.Vector3(0, -1, 0) }, ctx);
  }
  onTouch(player, ctx) { if (this.stunT > 0 || this.fearT > 0 || this._doze) return; if (this.contactDamage > 0) this.hurtPlayer(this.contactDamage); }
  // drop a part at our centre (loot)
  drop(type, props = {}) { try { const c = this.center(); return this.ctx.spawn?.(type, { pos: [c.x, this.pos.y + 0.2, c.z], props }); } catch (e) { return null; } }
}
export { fwd, yawOf };
