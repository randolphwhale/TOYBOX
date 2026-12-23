// fern signature mechanic: PECKING ORDER.
// Every Thunderfern creature has a size rank 1..5 (FernBeast.rank). A Roar (Roar Horn tool, any fern mount's ability,
// Primal Growth) scares creatures of LOWER rank than the roarer (they flee) and enrages equal/higher ones (faster, angry).
// Predators (hunts:true) chase and bite smaller fern creatures. Feeding a creature its food (fern_meat / fern_melon /
// fern_fern_bundle props, matched by diet) tames it one step; tamed beasts follow the player and attack enemies.
// The player is rank 1 on foot, rank 4 while Primal Growth lasts, and their mount's rank while riding.
import * as THREE from 'three';
import { EnemyBase, fwd, yawOf, rand } from '../../parts/enemies_base.js';
import { rewindTable } from '../../play/rewindOrder.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const live = rewindTable(new WeakMap()); // ctx -> {idols, giantUntil, ...}
export function fernState(ctx) { let s = live.get(ctx); if (!s) { s = { idols: 0, giantUntil: -1, tamed: 0, eggs: 0 }; live.set(ctx, s); } return s; }
export const now = (ctx) => (typeof ctx?.time === 'number' ? ctx.time : performance.now() / 1000);

export const FOOD = { fern_honeycomb: 'honey', fern_meat: 'meat', fern_melon: 'plant', fern_fern_bundle: 'plant', fern_dino_egg: 'egg' };
export const foodKind = (e) => (e?.isProp ? FOOD[e.rec?.id] ?? null : null);

export function playerRank(ctx) {
  const p = ctx?.player; if (!p) return 1;
  const m = p.mounted; if (m) return m.fernRank ?? m.rec?.rank ?? 2;
  if (fernState(ctx).giantUntil > now(ctx)) return 4;
  try { if (ctx.kits?.quest?.has?.('thunder_voice')) return 5; } catch (e) { /* no quest kit */ } // Thunder Voice (quest ability)
  if (p.suit?.id === 'fern_raptor_hide') return 2; // Raptor Hide suit
  return 1;
}

// Big roar: rings, shake, sound, then flee / enrage everything in radius. Returns number scared.
export function roar(ctx, origin, rank, radius = 10, o = {}) {
  if (!ctx || !origin) return 0;
  const p = origin.isVector3 ? origin : new THREE.Vector3(origin.x, origin.y, origin.z);
  try {
    ctx.audio?.play('roar', { pos: p, pitch: o.pitch ?? (1.25 - rank * 0.1) });
    for (let i = 0; i < 3; i++) ctx.particles?.burst('ring', _w.set(p.x, p.y + 0.8 + i * 0.35, p.z).clone(), { size: radius * (0.35 + i * 0.25), color: o.color ?? 0xffb02e });
    ctx.particles?.burst('leaf', _w.set(p.x, p.y + 1, p.z).clone(), { count: 14, speed: 7 });
    ctx.camera?.shake?.(0.15 + rank * 0.05, 250);
  } catch (e) {}
  let n = 0;
  const list = ctx.world?.entitiesInRadius?.(p, radius, (e) => e.isActor && !e.dead && !e.dying && e.fernRank != null && e !== o.owner) || [];
  for (const e of list) {
    if (e.tamed) continue;
    if (e.fernRank < rank) { e.scare?.(p, 3 + (rank - e.fernRank)); n++; }
    else e.enrage?.(4);
  }
  // non-fern enemies of other franchises: a big roar (rank>=4) knocks small ones over
  if (rank >= 4) for (const e of ctx.world?.entitiesInRadius?.(p, radius * 0.5, (e) => e.isEnemy && e.fernRank == null && !e.dead && !e.isBoss) || []) {
    _v.set(e.pos.x - p.x, 0, e.pos.z - p.z).normalize();
    try { e.onHit?.({ kind: 'blunt', damage: 0, knock: 8, from: o.owner ?? ctx.player, dir: _v.clone() }, ctx); } catch (err) {}
  }
  try { ctx.events?.emit('fernRoar', { pos: p, rank, scared: n }); } catch (e) {}
  return n;
}

// shared stun / fear / tame / hunt behaviour for Thunderfern creatures
export class FernBeast extends EnemyBase {
  constructor(part, ctx, opts = {}) {
    super(part, ctx, opts);
    this.fernRank = 'rank' in opts ? opts.rank : 2; this.diet = opts.diet ?? null; this.hunts = !!opts.hunts;
    this.runSpeed = opts.runSpeed ?? 4; this.fearT = 0; this.fearFrom = new THREE.Vector3(); this.rageT = 0; this.stunT = 0;
    this.tameNeed = Math.max(1, Math.ceil(this.fernRank / 2)); this.tameN = 0; this.tamed = false; this.food = null; this._scanT = rand() * 0.5;
    this.prey = null; this.biteCd = 0; this.hp = opts.hp ?? 1;
    this.refs = this.object3D.userData.fern || this.rig?.root?.userData?.fern || null;
    if (this.props.tamed) this.makeTame(true);
  }
  get speedMul() { return this.rageT > 0 ? 1.5 : 1; }
  scare(from, t = 3) { if (this.tamed || this.dying) return; this.fearT = t; this.fearFrom.copy(from); this.showAlert(0.5); this.poke(0.5); if (this.body.grounded) this.body.vel.y = 6; this.sfx('jump', { pitch: 2, volume: 0.4 }); }
  enrage(t = 4) { if (this.tamed || this.dying) return; this.rageT = t; this.glowColor.setHex(0xff3a1a); this.glow = 0.5; this.showAlert(0.6); }
  stun(t = 2.5) { this.stunT = Math.max(this.stunT, t); if (this.rig.dizzy) this.rig.dizzy.visible = true; }
  makeTame(silent = false) {
    this.tamed = true; this.isEnemy = false; this.contactDamage = 0; this.stompable = false; this.fearT = 0; this.rageT = 0;
    this.glowColor.setHex(0x6aff8a); this.glow = 0.25;
    try { fernState(this.ctx).tamed++; } catch (e) {}
    if (!silent) { this.fx('sparkle', null, { count: 18, color: 0x6aff8a }); this.fx('ring', null, { color: 0x6aff8a, size: 1.5 }); this.sfx('oneup'); try { this.ctx.game?.toast?.(`${this.def?.label ?? 'Creature'} is now your pal!`); this.ctx.objectives?.report?.('collect', { tag: 'tame' }); } catch (e) {} }
  }
  // returns true when pecking-order behaviour handled this step
  pecking(dt, ctx) {
    if (this.rageT > 0) { this.rageT -= dt; if (this.rageT <= 0) this.glow = this.tamed ? 0.25 : 0; }
    if (this.biteCd > 0) this.biteCd -= dt;
    if (this.stunT > 0) { this.stunT -= dt; this.stopH(dt); this.rig.spin.rotation.z = Math.sin(this.t * 20) * 0.08; if (this.stunT <= 0 && this.rig.dizzy) this.rig.dizzy.visible = false; return true; }
    if (this.fearT > 0) {
      this.fearT -= dt; _v.set(this.pos.x - this.fearFrom.x, 0, this.pos.z - this.fearFrom.z);
      if (_v.lengthSq() > 1e-4) this.turnToward(yawOf(_v.x, _v.z), 8, dt);
      if (this.ledgeAhead(0.5)) this.stopH(dt, 40); else this.walk(this.runSpeed * 1.3);
      return true;
    }
    if ((this._scanT -= dt) <= 0) { this._scanT = 0.5; this.scanFood(ctx); if (this.hunts && !this.tamed) this.scanPrey(ctx); }
    if (this.food) {
      const f = this.food;
      if (!f.alive || f.carriedBy) { this.food = null; return false; }
      _v.set(f.pos.x - this.pos.x, 0, f.pos.z - this.pos.z); const d = _v.length();
      this.turnToward(yawOf(_v.x, _v.z), 8, dt);
      if (d > this.body.radius + 0.7) { if (this.ledgeAhead(0.4)) this.stopH(dt); else this.walk(this.runSpeed); return true; }
      this.eat(f); return true;
    }
    if (this.tamed) { this.palThink(dt, ctx); return true; }
    if (this.prey) {
      const pr = this.prey;
      if (!pr.alive || pr.dead || pr.dying) { this.prey = null; return false; }
      _v.set(pr.pos.x - this.pos.x, 0, pr.pos.z - this.pos.z); const d = _v.length();
      if (d > 12) { this.prey = null; return false; }
      this.turnToward(yawOf(_v.x, _v.z), 7, dt);
      if (d > this.body.radius + pr.body.radius + 0.4) { if (!this.ledgeAhead(0.4)) this.walk(this.runSpeed * this.speedMul); else this.stopH(dt); }
      else if (this.biteCd <= 0) { this.biteCd = 0.8; this.chomp(); try { pr.onHit?.({ kind: 'slash', damage: 1, from: this, dir: _v.normalize().clone() }, ctx); } catch (e) {} }
      return true;
    }
    return false;
  }
  chomp() { this.poke(-0.4); this.sfx('stomp', { pitch: 1.6, volume: 0.5 }); this.jawT = 0.25; }
  scanFood(ctx) {
    if (!this.diet || this.food) return;
    // food the player has handled (thrown / dropped / kicked) or that was spawned lures from 9 m; food merely placed in the level
    // only when right under the creature's nose, so showcase meat/melons are not eaten (and the beasts tamed) before you arrive.
    const me = this.pos;
    const list = ctx.world?.entitiesInRadius?.(me, 9, (e) => e.isProp && e.alive && !e.carriedBy && (foodKind(e) === this.diet || foodKind(e) === 'honey') && (e.lastTouch != null || e.part?.spawned || e.pos.distanceToSquared(me) < 6.25)) || [];
    let best = null, bd = Infinity; for (const e of list) { const d = e.pos.distanceToSquared(this.pos); if (d < bd) { bd = d; best = e; } }
    if (best) { this.food = best; this.showAlert(0.4); }
  }
  scanPrey(ctx) {
    if (this.prey) return;
    const list = ctx.world?.entitiesInRadius?.(this.pos, 8, (e) => e !== this && e.isActor && !e.dead && !e.dying && e.fernRank != null && e.fernRank < this.fernRank && !e.isBoss) || [];
    if (list.length) this.prey = list[0];
  }
  eat(f) {
    this.food = null; this.chomp();
    this.fx('leaf', f.pos.clone(), { count: 10 }); this.fx('sparkle', this.center(), { count: 8, color: 0xff7ab8 });
    try { this.ctx.despawn(f); } catch (e) {}
    this.fearT = 0; this.rageT = 0; this.glow = 0;
    if (!this.tamed && ++this.tameN >= this.tameNeed) this.makeTame();
    else if (!this.tamed) { this.stun(1.2); try { this.ctx.game?.toast?.(`Fed! ${this.tameNeed - this.tameN} more to tame`); } catch (e) {} }
  }
  // tamed pal: follow the player, attack nearby enemies
  palThink(dt, ctx) {
    const p = this.plr(); if (!p) { this.stopH(dt); return; }
    if ((this._palScan = (this._palScan ?? 0) - dt) <= 0) {
      this._palScan = 0.6; this.target = null;
      const list = ctx.world?.entitiesInRadius?.(this.pos, 7, (e) => e.isEnemy && !e.dead && !e.dying && !e.tamed && e !== this && !e.isProjectile) || [];
      if (list.length) this.target = list[0];
    }
    const tg = this.target && !this.target.dead && this.target.alive !== false ? this.target : null;
    const goal = tg ? tg.pos : p.pos;
    _v.set(goal.x - this.pos.x, 0, goal.z - this.pos.z); const d = _v.length();
    if (d > 30 && !tg) { this.pos.set(p.pos.x - Math.sin(p.yaw) * 1.5, p.pos.y + 0.5, p.pos.z - Math.cos(p.yaw) * 1.5); this.body.vel.set(0, 0, 0); return; }
    if (d > 0.01) this.turnToward(yawOf(_v.x, _v.z), 8, dt);
    const stop = tg ? this.body.radius + 0.9 : 2.2;
    if (d > stop) { if (this.body.grounded && this.wallHit(dt) && rand() < 0.05) this.body.vel.y = 9; this.walk(Math.min(this.runSpeed * 1.4, 2 + d)); }
    else { this.stopH(dt); if (tg && this.biteCd <= 0) { this.biteCd = 0.7; this.chomp(); try { tg.onHit?.({ kind: 'slash', damage: 1, from: this, dir: _v.normalize().clone() }, ctx); } catch (e) {} } }
  }
  // standard hp handler (fern beasts take hit.damage, lethal kinds kill)
  onHit(hit, ctx = this.ctx) {
    if (this.dying || this.dead || this.invuln > 0) return;
    if (this.tamed && hit?.from === this.ctx.player) return; // pals forgive you
    if (hit?.from && hit.from === this.ctx.player && this.tamed) return;
    const lethal = ['star', 'crush', 'explosion', 'shell'].includes(hit?.kind);
    let dmg = hit?.damage ?? 1; const k = hit?.kind, el = hit?.element;
    if (this.resist && (this.resist[k] !== undefined || this.resist[el] !== undefined)) dmg *= this.resist[k] ?? this.resist[el];
    if (this.weak && (this.weak[k] !== undefined || this.weak[el] !== undefined)) dmg *= this.weak[k] ?? this.weak[el];
    if (!lethal && dmg <= 0) { this.poke(-0.3); this.sfx('clang', { volume: 0.5 }); return; }
    this.hp -= lethal ? 999 : dmg;
    if (this.hp <= 0) { this.die(styleOf(hit), hit); return; }
    this.invuln = 0.35; this.hurtFlash(); this.poke(-0.5); this.sfx('hurt', { pitch: 1.5, volume: 0.5 });
    const dir = hit?.dir?.isVector3 ? hit.dir : null; if (dir) { this.body.vel.x += dir.x * (hit.knock ?? 5); this.body.vel.z += dir.z * (hit.knock ?? 5); this.body.vel.y = 4; this.body.grounded = false; }
    if (this.fernRank < 3 && rand() < 0.4) this.scare(hit?.from?.pos ?? this.ctx.player?.pos ?? this.pos, 1.2);
    else this.enrage(3);
  }
  onTouch(player, ctx) { if (this.tamed || this.fearT > 0 || this.stunT > 0) return; if (this.contactDamage > 0) this.hurtPlayer(this.contactDamage); }
  onStomp(player, ctx) { if (this.tamed) { this.bouncePlayer(10); this.poke(-0.5); return; } return super.onStomp(player, ctx); }
  // standard gait animation (refs from models.dino)
  gait(dt, o) {
    if (!this.refs) return;
    const v = this.body.vel; const mv = Math.min(1, Math.hypot(v.x, v.z) / Math.max(1, this.runSpeed));
    this.jawT = Math.max(0, (this.jawT ?? 0) - dt);
    const legs = this.refs.legs, rate = (o?.rate ?? 12), amp = (o?.amp ?? 0.7) * mv;
    for (const l of legs) l.rotation.x = Math.sin(this.t * rate + l.userData.phase) * amp;
    for (const [i, a] of this.refs.arms.entries()) a.rotation.x = Math.sin(this.t * rate + i * Math.PI) * 0.3 * mv - 0.2;
    if (this.refs.tail) this.refs.tail.rotation.y = Math.sin(this.t * 4) * 0.25 + Math.sin(this.t * rate) * 0.1 * mv;
    if (this.refs.jaw) this.refs.jaw.rotation.x = this.jawT > 0 ? 0.6 : (this.rageT > 0 ? 0.3 + Math.sin(this.t * 20) * 0.1 : Math.max(0, Math.sin(this.t * 2.1)) * 0.12);
    if (this.refs.head) this.refs.head.rotation.x = Math.sin(this.t * rate * 2) * 0.05 * mv + (this.fearT > 0 ? -0.3 : 0);
    if (this.refs.eyes) this.eyeAnim(this.refs.eyes);
  }
}
export function styleOf(hit) {
  switch (hit?.kind) { case 'stomp': case 'pound': case 'crush': return 'squash'; case 'fire': return 'burn'; case 'star': case 'shell': case 'dive': case 'explosion': case 'blunt': return 'launch'; default: return 'poof'; }
}
export { fwd, yawOf };
