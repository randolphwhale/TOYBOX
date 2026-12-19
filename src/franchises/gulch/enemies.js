// gulch enemies: clockwork outlaws of Brasswater Gulch. GulchEnemy adds HP, resist/weak maps, a front guard, pinning (rivets,
// bolas), tonic buffs (Snake-Oil Seller) and nugget drops on top of EnemyBase.
import * as THREE from 'three';
import {inheritBorrow} from '../../play/borrowForms.js';
import { EnemyBase, fwd, yawOf, num, styleFor, rand } from '../../parts/enemies_base.js';
import { Patroller } from '../../parts/enemies_ai.js';
import { sensorCyl } from '../../collision/shapes.js';
import { C, G, at, cog, hat, topHat, badge, barrel, stack, puff, ballC, cylX, cylZ, bandana, stache, wagonWheel, bulb, gauge } from './models.js';
import { RailRunner } from './rails.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;

// ------------------------------------------------------------------ base
export class GulchEnemy extends EnemyBase {
  constructor(part, ctx, o = {}) {
    super(part, ctx, o);
    this.hp = this.maxHp = o.hp ?? 1; this.stompable = o.stompable ?? true; this.contactDamage = o.contactDamage ?? 1;
    this.resist = o.resist || {}; this.weak = o.weak || {}; this.drops = o.drops ?? 1; this.pinT = 0; this.tonicT = 0; this.cd = 1 + rand(); this.lethal = o.lethal ?? new Set(['star']);
    this.heavy = !!o.heavyBody;
  }
  get spd() { return this.tonicT > 0 ? 1.6 : 1; }
  pin(t) { if (this.dead || this.isBossy) { this.pinT = Math.max(this.pinT, Math.min(t, 0.6)); return; } this.pinT = Math.max(this.pinT, t); this.poke(-0.5); this.sfx('clang', { pitch: 1.6, volume: 0.4 }); }
  think(dt, ctx) {
    if (this.tonicT > 0) { this.tonicT -= dt; this.glowColor.setHex(0x55ff55); this.glow = 0.35 + Math.sin(this.t * 10) * 0.15; if (this.tonicT <= 0) this.glow = 0; if (rand() < dt * 6) this.fx('magic', this.center(), { count: 1, color: 0x8cff6a }); }
    if (this.pinT > 0) { this.pinT -= dt; this.stopH(dt, 80); this.rig.spin.rotation.z = Math.sin(this.t * 40) * 0.06; if (rand() < dt * 4) this.fx('star', this.center(), { count: 1 }); if (this.pinT <= 0) this.rig.spin.rotation.z = 0; return; }
    this.brain(dt, ctx);
  }
  brain(dt, ctx) {}
  // true = this hit is shrugged off (armour); default: none
  guard(hit) { return false; }
  hitDir(hit) { if (hit?.dir?.isVector3) return hit.dir; const f = hit?.from?.pos; return f ? _v.set(this.pos.x - f.x, 0, this.pos.z - f.z).normalize() : null; }
  fromFront(hit, cos = 0.3) { const d = this.hitDir(hit); if (!d) return false; const f = fwd(this.yaw, _w); return -(d.x * f.x + d.z * f.z) > cos; }
  onHit(hit, ctx = this.ctx) {
    if (this.dying || this.dead || !hit) return false;
    const k = hit.kind;
    if (this.lethal.has(k)) { this.die(styleFor(k), hit); return true; }
    if (this.invuln > 0 && k !== 'explosion') return false;
    if (this.guard(hit)) { this.sfx('clang'); this.fx('sparkle', this.center(), { count: 6, color: 0xffd23f }); this.poke(-0.2); return true; }
    let dmg = hit.damage ?? (k === 'explosion' || k === 'crush' ? 3 : 1);
    if (k === 'stomp' || k === 'pound') dmg = Math.max(1, k === 'pound' ? 2 : 1);
    if (this.resist[k] !== undefined) dmg *= this.resist[k]; if (this.weak[k] !== undefined) dmg *= this.weak[k]; if (hit.element && this.weak[hit.element]) dmg *= this.weak[hit.element];
    dmg *= this.dmgMul?.(hit) ?? 1;
    if (dmg <= 0) { this.sfx('clang', { pitch: 1.3 }); this.poke(-0.2); return true; }
    this.hp -= dmg; this.hurtFlash(0.35); this.invuln = 0.2; this.poke(-0.45);
    const d = this.hitDir(hit); const kn = (hit.knock ?? 3) * (this.heavy ? 0.2 : 1); if (d && this.body && kn > 0) { this.body.vel.x += d.x * kn; this.body.vel.z += d.z * kn; }
    this.onDamaged?.(hit, dmg);
    if (this.hp <= 0) this.die(styleFor(k), hit); else this.sfx('hurt', { pitch: 1.4, volume: 0.6 });
    return true;
  }
  onDeath() {
    for (let i = 0; i < this.drops; i++) { try { this.ctx.spawn?.('gulch_nugget', { pos: [this.pos.x, this.pos.y + 0.8, this.pos.z], vel: [(rand() - 0.5) * 5, 7 + rand() * 3, (rand() - 0.5) * 5] }); } catch (e) {} }
  }
  // fire a projectile at the player (lob = ballistic using the projectile's gravity)
  shoot(id, fromY = 1, o = {}) {
    const p = this.plr(); if (!p) return null;
    const from = V(this.pos.x + Math.sin(this.yaw) * (o.fwd ?? 0.6), this.pos.y + fromY * this.sc, this.pos.z + Math.cos(this.yaw) * (o.fwd ?? 0.6));
    const tgt = V(p.pos.x + (o.lead ? (p.vel?.x ?? 0) * o.lead : 0) + (o.jx ?? 0), p.pos.y + (o.ty ?? 0.9), p.pos.z + (o.lead ? (p.vel?.z ?? 0) * o.lead : 0) + (o.jz ?? 0));
    let dir = tgt.clone().sub(from), mul = 1;
    if (o.lob) { const g = o.lob * (this.ctx.gravityScale ?? 1); const h = Math.hypot(dir.x, dir.z); const t = Math.max(0.6, Math.min(1.8, h / 11)); const v = V(dir.x / t, (dir.y + 0.5 * g * t * t) / t, dir.z / t); mul = v.length() / (o.speed || 18); dir = v; }
    if (o.spread) { const a = (rand() - 0.5) * o.spread; const c = Math.cos(a), s = Math.sin(a); dir.set(dir.x * c + dir.z * s, dir.y, -dir.x * s + dir.z * c); }
    const e = this.ctx.combat?.fire?.(id, { from, dir: dir.normalize(), owner: this, speedMul: mul });
    return e;
  }
  lobProp(type, props = {}, flight = 1.1) {
    const p = this.plr(); if (!p) return null;
    const from = V(this.pos.x, this.pos.y + 1.6 * this.sc, this.pos.z); const g = 30 * (this.ctx.gravityScale ?? 1); const t = flight;
    const v = [(p.pos.x - from.x) / t, (p.pos.y + 0.3 - from.y + 0.5 * g * t * t) / t, (p.pos.z - from.z) / t];
    let e = null; try { e = this.ctx.spawn?.(type, { pos: [from.x, from.y, from.z], vel: v, props }); } catch (err) {}
    if (e) { e.lastTouch = this; if (e.body) e.body.vel.set(...v); } return e;
  }
}
const enemy = (o) => ({ category: 'enemies', scaleMode: 'uniform', tier: 0, props: {}, ...o, tags: ['western', 'outlaw', ...(o.tags || [])] });
const face = (F, r, y, z, style = 'angry') => { const e = F.eyes(style); e.position.set(0, y, z); r.inner.add(e); r.eyes = e; return e; };

// ------------------------------------------------------------------ 1 Tumble Rustler
class TumbleRustler extends GulchEnemy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.55, height: 1.1, hp: 1 }); this.aimT = 0; }
  brain(dt) {
    this.aimT -= dt; const d = this.toPlayer(_v);
    if (this.aimT <= 0) { this.aimT = 1.6 + rand(); if (d < 16) this.turnTarget = yawOf(_v.x, _v.z) + (rand() - 0.5) * 0.6; else this.turnTarget = this.yaw + (rand() - 0.5) * 2; }
    if (this.turnTarget !== undefined) this.turnToward(this.turnTarget, 3, dt);
    this.walk(4.6 * this.spd); if (this.wallHit(dt) || this.ledgeAhead(0.5)) { this.turnTarget = this.yaw + Math.PI; this.yaw = this.turnTarget; }
    if (this.body.grounded && rand() < dt * 0.8) { this.body.vel.y = 6; this.poke(0.3); }
  }
  animate(dt) { this.rig.ball.rotation.x += dt * 9 * this.spd; this.eyeAnim(this.rig.eyes); }
}
export const tumbleRustler = enemy({
  id: 'gulch_tumble_rustler', label: 'Tumble Rustler', description: 'Bandana-wearing tumbleweed that bounces after you across the prairie', size: [1.1, 1.1, 1.1], tags: ['roller'],
  buildMesh(part, kit) {
    const F = G(kit); const r = F.rigBase(1.1); const ball = kit.group(); ball.position.y = 0.55; r.inner.add(ball);
    for (let i = 0; i < 8; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.035, 4, 12), kit.mat(i % 2 ? 0xb08a50 : 0x8f6a3a)); t.rotation.set(i * 0.8, i * 1.9, i * 0.3); t.castShadow = true; ball.add(t); }
    ball.add(ballC(kit, 0.3, 0x7a5a30)); face(F, r, 0.68, 0.38); r.inner.add(at(bandana(kit, 0.6, C.red), 0, 0.42, 0.42));
    r.ball = ball; return r.root;
  },
  create: (part, ctx) => new TumbleRustler(part, ctx),
});

// ------------------------------------------------------------------ 2 Clank Deputy (wind-up key weak spot)
class ClankDeputy extends Patroller {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 1.6, speed: 1.8 }); Object.assign(this, { hp: 3, maxHp: 3, resist: {}, weak: {}, drops: 2, pinT: 0, tonicT: 0, lethal: new Set(['star']), cd: 1.5 }); this.stompable = true; this.contactDamage = 1; }
  get spd() { return GulchEnemy.prototype.__lookupGetter__('spd').call(this); }
  think(dt, ctx) { GulchEnemy.prototype.think.call(this, dt, ctx); }
  brain(dt, ctx) {
    const d = this.toPlayer(_v);
    if (this.state === 'patrol') { this.patrolStep(dt, this.speed * this.spd); if (d < 11 && (this.playerSeen() || d < 4)) { this.setState('chase'); this.showAlert(); this.sfx('whistle', { pitch: 1.8, volume: 0.4 }); } }
    else { this.turnToPlayer(5, dt); if (d > 4) { this.walk(3 * this.spd); if (this.ledgeAhead(0.5)) this.stopH(dt); } else this.stopH(dt);
      if ((this.cd -= dt) <= 0 && d < 13) { this.cd = 1.6 / this.spd; this.shoot('gulch_outlaw_bullet', 1.05, { spread: 0.1 }); this.sfx('shoot', { pitch: 1.2 }); this.poke(0.25); }
      if (d > 18) this.setState('patrol'); }
  }
  playerSeen() { const f = fwd(this.yaw); return f.x * _v.x + f.z * _v.z > 0.2; }
  guard(hit) { return ['shot', 'slash', 'pierce', 'blunt', 'ball'].includes(hit.kind) && GulchEnemy.prototype.fromFront.call(this, hit, 0.25); }
  dmgMul(hit) { return GulchEnemy.prototype.fromFront.call(this, hit, -0.3) ? 1 : 2; }
  animate(dt) { this.rig.key.rotation.z += dt * (this.state === 'chase' ? 9 : 4) * this.spd; this.waddle(this.rig.feet, 10, 0.08); this.eyeAnim(this.rig.eyes); }
}
for (const k of ['pin', 'hitDir', 'fromFront', 'onHit', 'onDeath', 'shoot', 'lobProp']) ClankDeputy.prototype[k] = GulchEnemy.prototype[k];
export const clankDeputy = enemy({
  id: 'gulch_clank_deputy', label: 'Clank Deputy', description: 'Wind-up tin lawman: armour shrugs off frontal hits. Strike the wind-up key on his back (double damage) or stomp him', size: [1, 1.6, 1], tags: ['shooter', 'armored'],
  props: { patrol: { type: 'number', label: 'Patrol distance', default: 4, min: 0, max: 20, step: 1 } },
  buildMesh(part, kit) {
    const F = G(kit); const r = F.rigBase(1.6);
    r.inner.add(at(F.panel(0.8, 0.8, 0.6, C.steel, 0.15), 0, 0.3)); r.inner.add(at(F.panel(0.6, 0.5, 0.55, C.steel, 0.18), 0, 1.05));
    r.inner.add(at(badge(kit, 0.12), -0.18, 0.88, 0.31)); r.inner.add(at(stache(kit, 0.3), 0, 1.2, 0.28)); r.inner.add(at(hat(kit, 0.85, C.woodDark, C.brass), 0, 1.52, 0));
    face(F, r, 1.36, 0.27, 'button');
    const key = kit.group(); key.position.set(0, 0.85, -0.32); r.inner.add(key); key.add(at(cylZ(kit, 0.04, 0.2, C.brass, 6), 0, 0, -0.08)); for (const sx of [-1, 1]) { const w = kit.roundedBox(0.22, 0.3, 0.05, 0.08, C.brass); w.position.set(sx * 0.14, -0.15, -0.18); key.add(w); }
    const feet = []; for (const sx of [-1, 1]) { const f = kit.roundedBox(0.26, 0.2, 0.36, 0.08, C.iron); f.position.set(sx * 0.2, 0.07, 0.04); r.inner.add(f); feet.push(f); }
    for (const sx of [-1, 1]) r.inner.add(at(kit.capsule(0.09, 0.4, C.steel), sx * 0.5, 0.45, 0.05));
    r.key = key; r.feet = feet; return r.root;
  },
  create: (part, ctx) => new ClankDeputy(part, ctx),
});

// ------------------------------------------------------------------ 3 Dynamite Dan
class DynamiteDan extends GulchEnemy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 1.5, hp: 2, drops: 2 }); this.cd = 2; }
  brain(dt) {
    const d = this.toPlayer(_v); if (d > 22) { this.stopH(dt); return; }
    this.turnToPlayer(5, dt);
    if (d < 6) { this.walk(-2.8 * this.spd); if (this.ledgeAhead(0.3) || this.wallHit(dt)) this.stopH(dt); } else if (d > 12) this.walk(2.2 * this.spd); else this.stopH(dt);
    if ((this.cd -= dt) <= 0 && d < 15) { this.cd = 3.2 / this.spd; this.setState('throw'); this.lobProp('gulch_dynamite', { lit: true, fuse: 2.4 }, Math.max(0.8, Math.min(1.4, d / 9))); this.sfx('whoosh'); this.poke(0.4); }
    if (this.state === 'throw' && this.stateT > 0.4) this.setState('idle');
  }
  animate(dt) { const a = this.rig.arm; if (a) a.rotation.x = this.state === 'throw' ? -2.4 + this.stateT * 5 : Math.sin(this.t * 3) * 0.2; this.eyeAnim(this.rig.eyes); if (rand() < dt * 4) this.fx('sparkle', this.rig.wick.getWorldPosition(_w).clone(), { count: 1, color: 0xffb020 }); }
}
export const dynamiteDan = enemy({
  id: 'gulch_dynamite_dan', label: 'Dynamite Dan', description: 'Keeps his distance and lobs lit dynamite. Grab the sticks and throw them back!', size: [1, 1.5, 1], tags: ['thrower', 'explosive'],
  buildMesh(part, kit) {
    const F = G(kit); const r = F.rigBase(1.5);
    r.inner.add(at(kit.capsule(0.38, 0.5, C.rust), 0, 0)); r.inner.add(at(kit.sphere(0.32, 0xffd6a8), 0, 0.95)); r.inner.add(at(hat(kit, 0.8), 0, 1.5));
    face(F, r, 1.25, 0.28); r.inner.add(at(stache(kit, 0.32, C.rustDark), 0, 1.08, 0.3)); r.inner.add(at(bandana(kit, 0.5, C.red), 0, 0.82, 0.3));
    for (let i = 0; i < 4; i++) { const s = kit.cyl(0.05, 0.05, 0.3, C.red, 6); s.position.set(-0.3 + i * 0.2, 0.35, 0.36); s.rotation.z = 0.2; r.inner.add(s); }
    r.inner.add(at(kit.box(0.82, 0.08, 0.1, C.leather), 0, 0.42, 0.34));
    const arm = kit.group(); arm.position.set(0.42, 0.85, 0); r.inner.add(arm); const a = kit.capsule(0.09, 0.4, C.rust); a.rotation.x = Math.PI; arm.add(a); const st = kit.cyl(0.06, 0.06, 0.3, C.red, 6); st.position.set(0, -0.65, 0); arm.add(st);
    const wick = kit.group(); wick.position.set(0, -0.32, 0); arm.add(wick);
    r.arm = arm; r.wick = wick; return r.root;
  },
  create: (part, ctx) => new DynamiteDan(part, ctx),
});

// ------------------------------------------------------------------ 4 Vulture Vane (weathervane bird)
class VultureVane extends GulchEnemy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 0.8, hp: 1, gravity: 0 }); this.gravity = 0; this.ang = rand() * TAU; this.alt = num(this.props.altitude, 5); this.setState('circle'); }
  brain(dt) {
    const p = this.plr(); const b = this.body; const h = this.home;
    if (this.state === 'circle') {
      this.ang += dt * 0.9 * this.spd; const tx = h.x + Math.cos(this.ang) * 4.5, tz = h.z + Math.sin(this.ang) * 4.5, ty = h.y + this.alt;
      b.vel.set((tx - this.pos.x) * 2, (ty - this.pos.y) * 2, (tz - this.pos.z) * 2); this.yaw = Math.atan2(b.vel.x, b.vel.z);
      if (p && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 7 && p.pos.y < this.pos.y - 1 && this.stateT > 1.5) { this.setState('dive'); this.tgt = p.pos.clone(); this.showAlert(); this.sfx('whoosh', { pitch: 1.4 }); }
    } else if (this.state === 'dive') {
      _v.copy(this.tgt).sub(this.pos); _v.y += 0.6; const L = _v.length(); b.vel.copy(_v.normalize().multiplyScalar(12 * this.spd)); this.yaw = Math.atan2(b.vel.x, b.vel.z);
      if (L < 0.8 || this.stateT > 1.6 || b.grounded) this.setState('climb');
    } else { b.vel.set(b.vel.x * 0.95, 6, b.vel.z * 0.95); if (this.pos.y > this.home.y + this.alt - 0.5 || this.stateT > 2) this.setState('circle'); }
  }
  animate(dt) { const w = this.rig.wings; if (w) for (const [i, m] of w.entries()) m.rotation.z = (i ? -1 : 1) * (0.3 + Math.sin(this.t * (this.state === 'dive' ? 4 : 9)) * 0.5); this.rig.arrow.rotation.y = Math.sin(this.t * 2) * 0.4; this.eyeAnim(this.rig.eyes); }
}
export const vultureVane = enemy({
  id: 'gulch_vulture_vane', label: 'Vulture Vane', description: 'Tin weathervane vulture: circles overhead, then dive-bombs. Bop it as it swoops', size: [1.6, 0.8, 1.2], tags: ['flying', 'diver'],
  props: { altitude: { type: 'number', label: 'Circle height', default: 5, min: 2, max: 12, step: 0.5 } },
  buildMesh(part, kit) {
    const F = G(kit); const r = F.rigBase(0.8);
    r.inner.add(at(kit.capsule(0.25, 0.4, C.iron), 0, 0.15)); r.inner.children[r.inner.children.length - 1].rotation.x = Math.PI / 2;
    r.inner.add(at(kit.sphere(0.2, 0xd88f7a), 0, 0.45, 0.42)); r.inner.add(at(kit.cone(0.07, 0.25, C.brass, 6), 0, 0.53, 0.65)); r.inner.children[r.inner.children.length - 1].rotation.x = Math.PI / 2;
    face(F, r, 0.62, 0.55, 'angry').scale.setScalar(0.6);
    r.inner.add(at(kit.cyl(0.16, 0.16, 0.06, C.cream, 10), 0, 0.42, 0.3));
    const wings = []; for (const sx of [-1, 1]) { const w = kit.group(); w.position.set(sx * 0.2, 0.45, 0); const m = kit.box(0.9, 0.05, 0.45, C.rust); m.geometry.translate(sx * 0.45, 0, 0); w.add(m); for (let i = 0; i < 3; i++) { const fth = kit.box(0.08, 0.04, 0.3, C.rustDark); fth.position.set(sx * (0.6 + i * 0.12), 0, -0.25); w.add(fth); } r.inner.add(w); wings.push(w); }
    const arrow = kit.group(); arrow.position.y = 0.6; r.inner.add(arrow); arrow.add(at(kit.cyl(0.02, 0.02, 0.35, C.brass, 4), 0, 0)); const ar = kit.box(0.04, 0.04, 0.6, C.brass); ar.position.y = 0.35; arrow.add(ar); const tip = kit.cone(0.07, 0.15, C.brass, 4); tip.rotation.x = Math.PI / 2; tip.position.set(0, 0.37, 0.3); arrow.add(tip);
    r.wings = wings; r.arrow = arrow; return r.root;
  },
  create: (part, ctx) => new VultureVane(part, ctx),
});

// ------------------------------------------------------------------ 5 Rattle Coil (spring snake)
class RattleCoil extends GulchEnemy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 0.7, hp: 1 }); }
  brain(dt, ctx) {
    const d = this.toPlayer(_v);
    if (this.state === 'idle') { this.stopH(dt); if (d < 7.5 && this.stateT > 0.8) { this.setState('wind'); this.sfx('whistle', { pitch: 2.4, volume: 0.25 }); } }
    else if (this.state === 'wind') { this.turnToPlayer(8, dt); this.stopH(dt); this.rig.spring.scale.y = 1 - Math.min(0.5, this.stateT); if (this.stateT > 0.55 / this.spd) { this.setState('leap'); this.body.vel.y = 9; this.walk(Math.min(10, d * 1.4) * this.spd); this.body.grounded = false; this.sfx('spring'); } }
    else if (this.state === 'leap') { this.rig.spring.scale.y += (1.6 - this.rig.spring.scale.y) * 0.2; if (this.body.grounded && this.stateT > 0.2) { this.setState('idle'); this.poke(-0.5); this.fx('dust', this.pos, { count: 5 }); } }
  }
  animate(dt) { if (this.state === 'idle') this.rig.spring.scale.y += (1 - this.rig.spring.scale.y) * 0.2; this.rig.rattle.rotation.z = Math.sin(this.t * (this.state === 'wind' ? 60 : 8)) * 0.4; this.eyeAnim(this.rig.eyes); }
}
export const rattleCoil = enemy({
  id: 'gulch_rattle_coil', label: 'Rattle Coil', description: 'Clockwork rattlesnake on a spring: rattles, then pounces', size: [0.9, 0.7, 0.9], tags: ['jumper', 'snake'],
  buildMesh(part, kit) {
    const F = G(kit); const r = F.rigBase(0.7); const spring = kit.group(); r.inner.add(spring);
    for (let i = 0; i < 4; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.32 - i * 0.04, 0.09, 6, 16), kit.mat(i % 2 ? C.sand : C.rust)); t.rotation.x = Math.PI / 2; t.position.y = 0.09 + i * 0.13; t.castShadow = true; spring.add(t); }
    const head = kit.group(); head.position.y = 0.62; spring.add(head); head.add(at(kit.roundedBox(0.34, 0.2, 0.4, 0.08, C.rust), 0, 0, 0.12)); const e = F.eyes('slit'); e.scale.setScalar(0.6); e.position.set(0, 0.18, 0.18); head.add(e); r.eyes = e;
    const tongue = kit.box(0.04, 0.02, 0.2, C.red); tongue.position.set(0, 0.05, 0.4); head.add(tongue);
    const rattle = kit.group(); rattle.position.set(0.25, 0.1, -0.3); r.inner.add(rattle); for (let i = 0; i < 3; i++) rattle.add(at(ballC(kit, 0.07 - i * 0.012, C.brass), 0, i * 0.1, 0));
    r.spring = spring; r.rattle = rattle; return r.root;
  },
  create: (part, ctx) => new RattleCoil(part, ctx),
});

// ------------------------------------------------------------------ 6 Cactus Jack
class CactusJack extends GulchEnemy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.55, height: 1.8, hp: 2, stompable: false, weak: { fire: 3, slash: 2 }, drops: 2 }); this.cd = 2; }
  brain(dt) {
    this.stopH(dt); const d = this.toPlayer(_v); this.turnToPlayer(2, dt);
    if (this.state === 'puff') { this.rig.base.scale.setScalar(1 + this.stateT * 0.3); if (this.stateT > 0.5) { this.setState('idle'); this.poke(0.8); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + this.yaw; this.ctx.combat?.fire?.('gulch_cactus_needle', { from: V(this.pos.x + Math.sin(a) * 0.6, this.pos.y + 1.0 * this.sc, this.pos.z + Math.cos(a) * 0.6), dir: V(Math.sin(a), 0, Math.cos(a)), owner: this }); } this.sfx('shoot', { pitch: 1.8 }); } }
    else if ((this.cd -= dt) <= 0 && d < 12) { this.cd = 2.6 / this.spd; this.setState('puff'); }
  }
  onTouch() { this.hurtPlayer(1, 1.2); }
  animate(dt) { this.rig.spin.rotation.z = Math.sin(this.t * 2) * 0.05; this.eyeAnim(this.rig.eyes); }
}
export const cactusJack = enemy({
  id: 'gulch_cactus_jack', label: 'Cactus Jack', description: 'Grumpy saguaro in a sombrero-sized hat: sprays needles in 8 directions. Too spiky to stomp; burn or slash it', size: [1.4, 1.8, 1.1], tags: ['turret', 'spiky', 'plant'],
  buildMesh(part, kit) {
    const F = G(kit); const r = F.rigBase(1.8);
    r.inner.add(kit.capsule(0.45, 0.9, C.cactus)); for (const sx of [-1, 1]) { const a = kit.capsule(0.17, 0.35, C.cactus); a.position.set(sx * 0.55, 0.7, 0); r.inner.add(a); const c = kit.capsule(0.15, 0.15, C.cactus); c.rotation.z = sx * 1.4; c.position.set(sx * 0.4, 0.75, 0); r.inner.add(c); }
    for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; const s = kit.cone(0.03, 0.14, C.cream, 4); s.rotation.set(Math.PI / 2, 0, -a); s.rotation.order = 'YXZ'; s.position.set(Math.sin(a) * 0.45, 0.3 + (i % 3) * 0.35, Math.cos(a) * 0.45); r.inner.add(s); }
    face(F, r, 1.15, 0.42); r.inner.add(at(stache(kit, 0.34, C.cactusDark), 0, 0.95, 0.44)); r.inner.add(at(hat(kit, 1.1, C.sandLight, C.red), 0, 1.68)); r.inner.add(at(ballC(kit, 0.1, 0xff7ab8), 0.2, 1.62, 0.3));
    return r.root;
  },
  create: (part, ctx) => new CactusJack(part, ctx),
});

// ------------------------------------------------------------------ 7 Steam Hog (charger)
class SteamHog extends GulchEnemy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.7, height: 1.2, hp: 3, drops: 3 }); this.setState('roam'); this.turnT = 0; }
  brain(dt, ctx) {
    const d = this.toPlayer(_v); const f = fwd(this.yaw, _w);
    if (this.state === 'roam') { this.walk(1.5 * this.spd); if (this.ledgeAhead(0.5) || this.wallHit(dt)) this.yaw += Math.PI * 0.7; if (d < 13 && f.x * _v.x + f.z * _v.z > 0.5) { this.setState('snort'); this.showAlert(); } else if (d < 9) this.turnToPlayer(2, dt); }
    else if (this.state === 'snort') { this.stopH(dt); this.turnToPlayer(6, dt); if (rand() < dt * 12) this.fx('smoke', this.center(), { count: 1, size: 0.7, color: 0xffffff }); if (this.stateT > 0.7 / this.spd) { this.setState('charge'); this.sfx('roar', { pitch: 1.5, volume: 0.5 }); } }
    else if (this.state === 'charge') { this.walk(11 * this.spd); if (rand() < dt * 15) this.fx('dust', this.pos, { count: 1 }); if (this.stateT > 0.2 && this.wallHit(dt)) { this.setState('stun'); this.body.vel.set(-f.x * 4, 5, -f.z * 4); this.sfx('clang'); this.shake(0.3, 200); this.fx('star', this.center(), { count: 6 }); if (this.rig.dizzy) this.rig.dizzy.visible = true; } else if (this.stateT > 2.2 || this.ledgeAhead(0.6)) { this.setState('roam'); this.stopH(dt, 60); } }
    else if (this.state === 'stun') { this.stopH(dt); if (this.stateT > 2.2) { this.setState('roam'); if (this.rig.dizzy) this.rig.dizzy.visible = false; } }
  }
  guard(hit) { return this.state !== 'stun' && ['shot', 'slash', 'pierce', 'blunt'].includes(hit.kind) && this.fromFront(hit, 0.4); }
  dmgMul() { return this.state === 'stun' ? 2 : 1; }
  onTouch() { this.hurtPlayer(1, this.state === 'charge' ? 2 : 1); }
  animate(dt) { const run = this.state === 'charge' ? 3 : 1; for (const [i, l] of this.rig.legs.entries()) l.rotation.x = Math.sin(this.t * 10 * run + i * Math.PI) * 0.5 * Math.min(1, Math.hypot(this.body.vel.x, this.body.vel.z) / 2); if (rand() < dt * 3 * run) this.fx('smoke', this.rig.stk.getWorldPosition(_w).clone(), { count: 1, size: 0.6, color: 0xf5f5f0 }); this.eyeAnim(this.rig.eyes); }
}
export const steamHog = enemy({
  id: 'gulch_steam_hog', label: 'Steam Hog', description: 'Boiler-backed boar: snorts, then charges. Armoured snout; make it ram a wall and wallop it while it sees stars', size: [1.4, 1.2, 2], tags: ['charger', 'armored'],
  buildMesh(part, kit) {
    const F = G(kit); const r = F.rigBase(1.2);
    r.inner.add(at(F.panel(1.1, 0.8, 1.6, 0xd88f7a, 0.35), 0, 0.3)); r.inner.add(at(barrel(kit, 0.36, 0.7, C.rust, C.brass), 0, 0.9, -0.2)); r.inner.children[r.inner.children.length - 1].rotation.x = Math.PI / 2;
    const stk = kit.group(); stk.position.set(0, 1.35, -0.4); r.inner.add(stk); stk.add(stack(kit, 0.1, 0.35, C.iron));
    r.inner.add(at(F.panel(0.8, 0.6, 0.4, C.steel, 0.12), 0, 0.4, 0.82)); r.inner.add(at(kit.cyl(0.18, 0.2, 0.15, 0xffa59a, 12), 0, 0.6, 1.02)); r.inner.children[r.inner.children.length - 1].rotation.x = Math.PI / 2;
    for (const sx of [-1, 1]) { const t = kit.cone(0.06, 0.3, C.cream, 6); t.position.set(sx * 0.3, 0.45, 1.05); t.rotation.set(0.3, 0, sx * -0.4); r.inner.add(t); const ear = kit.cone(0.14, 0.25, 0xd88f7a, 4); ear.position.set(sx * 0.4, 1.05, 0.55); ear.rotation.z = sx * -0.4; r.inner.add(ear); }
    face(F, r, 0.95, 0.85);
    const legs = []; for (const [x, z] of [[-0.35, 0.5], [0.35, 0.5], [-0.35, -0.5], [0.35, -0.5]]) { const l = kit.group(); l.position.set(x, 0.4, z); const m = kit.box(0.2, 0.4, 0.2, C.iron); m.position.y = -0.4; l.add(m); r.inner.add(l); legs.push(l); }
    const dizzy = kit.group(); dizzy.visible = false; dizzy.position.y = 1.4; r.inner.add(dizzy); for (let i = 0; i < 3; i++) { const s = kit.star(0.1, 0.04, C.gold); const a = (i / 3) * TAU; s.position.set(Math.sin(a) * 0.4, 0, Math.cos(a) * 0.4); dizzy.add(s); }
    r.legs = legs; r.stk = stk; r.dizzy = dizzy; return r.root;
  },
  create: (part, ctx) => new SteamHog(part, ctx),
});

// ------------------------------------------------------------------ 8 Sharpshooter (laser sight)
class Sharpshooter extends GulchEnemy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.6, hp: 1, drops: 2 }); this.setState('idle'); this.cd = 1; this.aimV = V(0, 0, 1); }
  brain(dt) {
    this.stopH(dt); const p = this.plr(); const d = this.toPlayer(_v); const L = this.rig.laser;
    if (this.state === 'idle') { L.visible = false; if ((this.cd -= dt) <= 0 && d < 24) { this.setState('aim'); this.sfx('switch', { pitch: 2 }); } }
    else if (this.state === 'aim' || this.state === 'lock') {
      if (this.state === 'aim') { this.turnToPlayer(4, dt); if (p) this.aimV.set(p.pos.x - this.pos.x, p.pos.y + 0.9 - (this.pos.y + 1.25 * this.sc), p.pos.z - this.pos.z); if (this.stateT > 1.3 / this.spd) { this.setState('lock'); this.sfx('switch', { pitch: 2.6 }); } }
      L.visible = this.state === 'aim' || Math.floor(this.stateT * 20) % 2 === 0;
      const h = Math.hypot(this.aimV.x, this.aimV.z); L.rotation.x = -Math.atan2(this.aimV.y, h); L.rotation.y = Math.atan2(this.aimV.x, this.aimV.z) - this.yaw; L.scale.z = Math.min(30, this.aimV.length());
      if (this.state === 'lock' && this.stateT > 0.3) { L.visible = false; const from = V(this.pos.x, this.pos.y + 1.25 * this.sc, this.pos.z); this.ctx.combat?.fire?.('gulch_sniper_round', { from, dir: this.aimV.clone().normalize(), owner: this }); this.sfx('shoot', { pitch: 0.7 }); this.fx('muzzle', from, { count: 4 }); this.poke(0.3); this.setState('idle'); this.cd = 1.8 / this.spd; }
      if (d > 28) { this.setState('idle'); }
    }
  }
  animate() { this.eyeAnim(this.rig.eyes); }
}
export const sharpshooter = enemy({
  id: 'gulch_sharpshooter', label: 'Sharpshooter', description: 'Long-coat marksman: a red laser sight tracks you, blinks, then BANG. Break line of sight when it blinks', size: [0.9, 1.6, 0.9], tags: ['sniper', 'shooter'],
  buildMesh(part, kit) {
    const F = G(kit); const r = F.rigBase(1.6);
    r.inner.add(at(kit.cone(0.45, 1.1, C.leather, 10), 0, 0)); r.inner.add(at(kit.sphere(0.27, 0xffd6a8), 0, 1.0)); r.inner.add(at(hat(kit, 0.75, C.black, C.brass), 0, 1.48));
    const e = face(F, r, 1.25, 0.24, 'slit'); e.scale.setScalar(0.8); r.inner.add(at(kit.box(0.16, 0.16, 0.03, C.red, { emissive: C.red }), 0.1, 1.27, 0.26));
    const gun = kit.group(); gun.position.set(0.25, 1.15, 0.2); r.inner.add(gun); gun.add(at(cylZ(kit, 0.03, 0.9, C.iron, 6), 0, 0, 0.3)); gun.add(at(cylZ(kit, 0.05, 0.3, C.brass, 8), 0, 0.07, 0.15));
    const L = kit.group(); L.visible = false; L.position.set(0, 1.25, 0); r.root.add(L); const beam = kit.box(0.03, 0.03, 1, 0xff2020, { emissive: 0xff2020, emissiveIntensity: 1, transparent: true, opacity: 0.75 }); beam.geometry.translate(0, -0.015, 0.5); beam.castShadow = false; L.add(beam);
    r.laser = L; return r.root;
  },
  create: (part, ctx) => new Sharpshooter(part, ctx),
});

// ------------------------------------------------------------------ 9 Lasso Lad
class LassoLad extends GulchEnemy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.4, hp: 2, drops: 2 }); this.cd = 2; }
  brain(dt) {
    const d = this.toPlayer(_v); this.turnToPlayer(6, dt);
    if (this.state === 'spin') { this.stopH(dt); if (this.stateT > 0.9 / this.spd) { this.shoot('gulch_lasso_loop', 1.3, { ty: 0.8 }); this.sfx('whoosh', { pitch: 1.2 }); this.setState('idle'); this.cd = 3 / this.spd; } return; }
    if (d < 16 && d > 5) this.walk(3 * this.spd); else if (d <= 3) this.walk(-2); else this.stopH(dt);
    if (this.ledgeAhead(0.4)) this.stopH(dt, 80);
    if ((this.cd -= dt) <= 0 && d < 8) this.setState('spin');
  }
  animate(dt) { const l = this.rig.loop; l.rotation.y += dt * (this.state === 'spin' ? 16 : 3); l.position.y = this.state === 'spin' ? 1.75 : 1.4; this.eyeAnim(this.rig.eyes); }
}
export const lassoLad = enemy({
  id: 'gulch_lasso_lad', label: 'Lasso Lad', description: 'Twirls his rope overhead and lassoes you, yanking you toward him', size: [0.9, 1.4, 0.9], tags: ['grabber'],
  buildMesh(part, kit) {
    const F = G(kit); const r = F.rigBase(1.4);
    r.inner.add(at(kit.capsule(0.32, 0.4, C.teal), 0, 0)); r.inner.add(at(kit.sphere(0.3, 0xffd6a8), 0, 0.82)); r.inner.add(at(hat(kit, 0.85, C.sandDark, C.leather), 0, 1.35)); face(F, r, 1.1, 0.27, 'round'); r.inner.add(at(bandana(kit, 0.5, C.brass), 0, 0.72, 0.28));
    for (const sx of [-1, 1]) r.inner.add(at(kit.box(0.14, 0.3, 0.2, C.leather), sx * 0.15, 0, 0.05));
    const loop = kit.group(); loop.position.set(0, 1.4, 0); r.inner.add(loop); const t = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.03, 5, 18), kit.mat(0xc9a26b)); t.rotation.x = Math.PI / 2; t.position.x = 0.3; t.castShadow = true; loop.add(t);
    r.loop = loop; return r.root;
  },
  create: (part, ctx) => new LassoLad(part, ctx),
});

// ------------------------------------------------------------------ 10 Minecart Bandit
class MinecartBandit extends GulchEnemy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.7, height: 1.6, hp: 2, drops: 3 }); this.run = new RailRunner(ctx); this.ready = false; this.v = num(this.props.speed, 6); this.cd = 1.5; }
  brain(dt, ctx) {
    if (!this.ready) { this.ready = true; if (this.run.attach(this.pos, 2.5)) { this.noPhysics = true; const f = fwd(this.yaw); this.run.dir = f.x * this.run.tan.x + f.z * this.run.tan.z >= 0 ? 1 : -1; } }
    if (this.noPhysics) {
      const r = this.run.advance(this.v * this.spd * dt); if (r === 'end') { this.run.dir *= -1; this.sfx('clang', { pitch: 0.8, volume: 0.4 }); }
      this.pos.copy(this.run.pos); this.yaw = this.run.yaw; this.setPose(this.pos, this.yaw); this.body.vel.copy(this.run.tan).multiplyScalar(this.v * this.run.dir); this.body.grounded = true;
      if (rand() < dt * 6) this.fx('sparkle', V(this.pos.x, this.pos.y + 0.1, this.pos.z), { count: 1, color: 0xffb020 });
    } else this.stopH(dt);
    const d = this.toPlayer(_v);
    if ((this.cd -= dt) <= 0 && d < 15) { this.cd = 1.7 / this.spd; const sy = this.yaw; this.yaw = yawOf(_v.x, _v.z); this.shoot('gulch_outlaw_bullet', 1.35, { fwd: 0.2 }); this.gunYaw = this.yaw - sy; this.yaw = sy; this.sfx('shoot'); }
  }
  onTouch(p) { if (this.noPhysics && this.v > 3) this.hurtPlayer(1, 1.6); else super.onTouch(p); }
  animate(dt) { const b = this.rig.bandit; if (this.gunYaw !== undefined) b.rotation.y += (this.gunYaw - b.rotation.y) * 0.2; for (const w of this.rig.wheels) w.rotation.x += dt * this.v * 3; this.eyeAnim(this.rig.eyes); }
}
export const minecartBandit = enemy({
  id: 'gulch_minecart_bandit', label: 'Minecart Bandit', description: 'Outlaw riding a minecart along the nearest rails (back and forth), firing as he rolls. Stomp him off his cart', size: [1.6, 1.8, 1.8], scaleMode: 'none', tags: ['rail', 'shooter'],
  props: { speed: { type: 'number', label: 'Cart speed', default: 6, min: 1, max: 16, step: 1 } },
  buildMesh(part, kit) {
    const F = G(kit); const r = F.rigBase(1.6);
    const wheels = []; for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const w = wagonWheel(kit, 0.22, 0.08, C.iron, C.brass); w.position.set(sx * 0.62, 0.22, sz * 0.55); r.inner.add(w); wheels.push(w); }
    r.inner.add(at(F.panel(1.4, 0.7, 1.5, C.rustDark, 0.1), 0, 0.3)); r.inner.add(at(F.trim(1.46, 0.1, 1.56, 'brass'), 0, 0.95));
    const b = kit.group(); b.position.y = 0.8; r.inner.add(b); b.add(at(kit.capsule(0.3, 0.3, C.woodDark), 0, 0)); b.add(at(kit.sphere(0.28, 0xffd6a8), 0, 0.62)); b.add(at(hat(kit, 0.8, C.black, C.red), 0, 1.1)); b.add(at(bandana(kit, 0.5, C.black), 0, 0.68, 0.24));
    const e = F.eyes('angry'); e.position.set(0, 0.88, 0.25); b.add(e); r.eyes = e; b.add(at(cylZ(kit, 0.04, 0.4, C.steel, 6), 0.25, 0.4, 0.35));
    r.bandit = b; r.wheels = wheels; return r.root;
  },
  create: (part, ctx) => new MinecartBandit(part, ctx),
});

// ------------------------------------------------------------------ 11 Telegraph Spider (calls reinforcements over intact wires)
class TelegraphSpider extends GulchEnemy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 0.6, hp: 1 }); this.callT = 3; this.kids = []; this.pole = null; this.scanT = 0; }
  brain(dt, ctx) {
    this.scanT -= dt; if (this.scanT <= 0) { this.scanT = 1; this.pole = (ctx.world?.entitiesInRadius?.(this.pos, 14, (e) => e.isTelegraph && !e.cut) || [])[0] || null; }
    const d = this.toPlayer(_v); this.kids = this.kids.filter((k) => k.alive !== false && !k.dead);
    if (this.pole && !this.pole.cut && d < 16) {
      this.turnToPlayer(4, dt); this.stopH(dt);
      if ((this.callT -= dt) <= 0 && this.kids.length < 3) { this.callT = 6; this.setState('call'); this.sfx('zap'); this.fx('shock', this.center(), { count: 10, color: 0x9fe6ff }); const a = rand() * TAU; const pp = this.pole.pos; const k = ctx.spawn?.('gulch_tumble_rustler', { pos: [pp.x + Math.sin(a) * 2, pp.y + 0.5, pp.z + Math.cos(a) * 2] }); if (k) { this.kids.push(k); this.fx('poof', k.pos.clone(), { count: 10 }); } try { ctx.game?.toast?.('The Telegraph Spider wired for backup! Cut the wire!'); } catch (e) {} }
    } else if (d < 10) { this.turnToPlayer(5, dt); this.walk(3.2 * this.spd); if (this.ledgeAhead(0.4)) this.stopH(dt, 60); } else this.stopH(dt);
  }
  animate(dt) { for (const [i, l] of this.rig.legs.entries()) l.rotation.x = Math.sin(this.t * 14 + i) * 0.3; this.rig.ant.rotation.z = this.state === 'call' && this.stateT < 1 ? Math.sin(this.t * 60) * 0.3 : 0; this.eyeAnim(this.rig.eyes); }
}
export const telegraphSpider = enemy({
  id: 'gulch_telegraph_spider', label: 'Telegraph Spider', description: 'Brass spider that taps the telegraph to summon Tumble Rustlers while an intact Telegraph Pole wire is nearby. Cut the wire!', size: [1.2, 0.6, 1.2], tags: ['summoner', 'spider'],
  buildMesh(part, kit) {
    const F = G(kit); const r = F.rigBase(0.6);
    r.inner.add(at(kit.blob(0.35, C.brass, undefined, 1.1, 0.7, 1.2), 0, 0.2)); r.inner.add(at(kit.sphere(0.2, C.brassDark), 0, 0.25, 0.35)); face(F, r, 0.4, 0.5, 'glow').scale.setScalar(0.6);
    const legs = []; for (let i = 0; i < 8; i++) { const sx = i < 4 ? -1 : 1, z = -0.3 + (i % 4) * 0.2; const l = kit.group(); l.position.set(sx * 0.3, 0.3, z); const m = kit.box(0.5, 0.05, 0.05, C.iron); m.geometry.translate(sx * 0.25, 0, 0); m.rotation.z = sx * -0.6; l.add(m); r.inner.add(l); legs.push(l); }
    const ant = kit.group(); ant.position.set(0, 0.45, 0.1); r.inner.add(ant); ant.add(kit.cyl(0.015, 0.015, 0.4, C.iron, 4)); ant.add(at(bulb(kit, 0.06, 0x9fe6ff), 0, 0.4));
    r.legs = legs; r.ant = ant; return r.root;
  },
  create: (part, ctx) => new TelegraphSpider(part, ctx),
});

// ------------------------------------------------------------------ 12 Gold Golem (chip nuggets off it)
class GoldGolem extends GulchEnemy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.9, height: 2.2, hp: 6, drops: 4, heavyBody: true }); this.cd = 2; this.chip = 1; }
  brain(dt, ctx) {
    const d = this.toPlayer(_v);
    if (this.state === 'slam') { this.stopH(dt); const a = this.rig.arms; if (this.stateT < 0.8) a.rotation.x = -this.stateT * 3; else { a.rotation.x = 0.6; if (!this.slammed) { this.slammed = true; this.sfx('pound'); this.shake(0.5, 300); this.fx('ring', this.pos.clone(), { size: 4.5, color: C.gold }); this.fx('dust', this.pos.clone(), { count: 20, speed: 6 }); const p = this.plr(); if (p && p.pos.distanceTo(this.pos) < 4.5 && Math.abs(p.pos.y - this.pos.y) < 0.4 && p.grounded !== false) this.hurtPlayer(1, 1.5); } if (this.stateT > 1.4) { this.setState('walk'); this.slammed = false; this.cd = 2.5 / this.spd; } } return; }
    if (d < 20) { this.turnToPlayer(2.5, dt); if (d > 2.6) this.walk(1.6 * this.spd); else this.stopH(dt); } else this.stopH(dt);
    if (this.ledgeAhead(0.5)) this.stopH(dt, 60);
    if ((this.cd -= dt) <= 0 && d < 3.8) this.setState('slam');
  }
  onDamaged() { this.chip = Math.max(0.6, this.chip - 0.06); this.rig.inner.scale.setScalar(this.chip); try { this.ctx.spawn?.('gulch_nugget', { pos: [this.pos.x, this.pos.y + 1.5, this.pos.z], vel: [(rand() - 0.5) * 6, 8, (rand() - 0.5) * 6] }); } catch (e) {} this.fx('sparkle', this.center(), { count: 10, color: C.gold }); this.sfx('coin', { pitch: 0.6 }); }
  animate(dt) { if (this.state !== 'slam') this.rig.arms.rotation.x = Math.sin(this.t * 3) * 0.2; this.waddle(null, 4, 0.06); this.eyeAnim(this.rig.eyes); }
  waddle(f, r, a) { const m = Math.min(1, Math.hypot(this.body.vel.x, this.body.vel.z) / 1.5); this.rig.spin.rotation.z = Math.sin(this.t * r) * a * m; }
}
export const goldGolem = enemy({
  id: 'gulch_gold_golem', label: 'Gold Golem', description: 'Lumbering nugget giant: every hit chips off a brass nugget. Jump its ground-slam shockwave', size: [1.8, 2.2, 1.6], tags: ['heavy', 'coins'],
  buildMesh(part, kit) {
    const F = G(kit); const r = F.rigBase(2.2); const gm = { emissive: C.gold, emissiveIntensity: 0.15 };
    r.inner.add(at(kit.blob(0.85, C.gold, gm, 1, 0.9, 0.85), 0, 0.35)); r.inner.add(at(kit.blob(0.5, C.brass, gm, 1, 0.9, 1), 0, 1.5));
    for (const sx of [-1, 1]) r.inner.add(at(kit.blob(0.26, C.brass, gm, 1, 1.1, 1.1), sx * 0.42, 0, 0.05)); // stubby feet: the body no longer hovers
    for (const [x, y, z] of [[0.5, 1.0, 0.55], [-0.45, 0.7, 0.6], [0.2, 0.4, 0.7], [-0.3, 1.4, 0.5]]) r.inner.add(at(kit.blob(0.16, C.sandDark), x, y, z));
    face(F, r, 1.85, 0.42, 'glow');
    const arms = kit.group(); arms.position.y = 1.4; r.inner.add(arms); for (const sx of [-1, 1]) { const a = kit.blob(0.32, C.brass, gm, 0.9, 1.6, 0.9); a.position.set(sx * 1.0, -0.9, 0.2); arms.add(a); }
    r.arms = arms; return r.root;
  },
  create: (part, ctx) => new GoldGolem(part, ctx),
});

// ------------------------------------------------------------------ 13 Snake-Oil Seller
class SnakeOilSeller extends GulchEnemy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.6, hp: 2, drops: 3 }); this.cd = 2.5; }
  brain(dt, ctx) {
    const d = this.toPlayer(_v);
    if (d < 4) { this.turnToward(yawOf(-_v.x, -_v.z), 6, dt); this.walk(3); if (this.ledgeAhead(0.4) || this.wallHit(dt)) this.stopH(dt); } else { this.turnToPlayer(4, dt); this.stopH(dt); }
    if ((this.cd -= dt) <= 0 && d < 16) {
      this.cd = 3.5; let tgt = null; for (const e of this.nearbyActors(10)) if (e.isEnemy && e !== this && !(e.tonicT > 0)) { tgt = e; break; }
      const p = this.plr(); const aimAt = tgt || p; if (!aimAt) return;
      const from = V(this.pos.x, this.pos.y + 1.5, this.pos.z); const g = 30 * (ctx.gravityScale ?? 1); const t = 0.9;
      const v = [(aimAt.pos.x - from.x) / t, (aimAt.pos.y + 0.4 - from.y + 0.5 * g * t * t) / t, (aimAt.pos.z - from.z) / t];
      const e = ctx.spawn?.('gulch_tonic', { pos: [from.x, from.y, from.z], vel: v }); if (e) { e.lastTouch = this; if (e.body) e.body.vel.set(...v); }
      this.sfx('whoosh'); this.poke(0.4); this.setState('throw');
    }
  }
  animate() { this.rig.arm.rotation.x = this.state === 'throw' && this.stateT < 0.4 ? -2 + this.stateT * 5 : Math.sin(this.t * 4) * 0.3; this.eyeAnim(this.rig.eyes); }
}
export const snakeOilSeller = enemy({
  id: 'gulch_snake_oil_seller', label: 'Snake-Oil Seller', description: 'Fast-talking huckster: throws tonics that pep up nearby outlaws (green glow = faster). Catch a bottle and throw it back', size: [0.9, 1.6, 0.9], tags: ['support', 'thrower'],
  buildMesh(part, kit) {
    const F = G(kit); const r = F.rigBase(1.6);
    r.inner.add(at(kit.cone(0.42, 1.0, 0x7a3a7a, 12), 0, 0)); r.inner.add(at(kit.box(0.5, 0.5, 0.05, C.cream), 0, 0.4, 0.2)); r.inner.add(at(kit.box(0.12, 0.25, 0.06, C.red), 0, 0.8, 0.22));
    r.inner.add(at(kit.sphere(0.27, 0xffd6a8), 0, 0.95)); r.inner.add(at(topHat(kit, 0.85), 0, 1.42)); face(F, r, 1.2, 0.25, 'slit'); r.inner.add(at(stache(kit, 0.36, C.black), 0, 1.05, 0.27));
    const arm = kit.group(); arm.position.set(0.4, 0.9, 0); r.inner.add(arm); const a = kit.capsule(0.08, 0.35, 0x7a3a7a); a.rotation.x = Math.PI; arm.add(a); const b = kit.sphere(0.1, 0x6fdc5a, { emissive: 0x3fa02a, emissiveIntensity: 0.5 }); b.position.y = -0.62; arm.add(b);
    r.arm = arm; return r.root;
  },
  create: (part, ctx) => new SnakeOilSeller(part, ctx),
});

// ------------------------------------------------------------------ 14 Mine Bat
class MineBat extends GulchEnemy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 0.6, hp: 1, gravity: 0 }); this.gravity = 0; this.setState('sleep'); }
  brain(dt) {
    const p = this.plr(); const b = this.body; const d = p ? p.pos.distanceTo(this.pos) : 99;
    if (this.state === 'sleep') { b.vel.set(0, 0, 0); if (d < 7) { this.setState('swoop'); this.showAlert(); this.sfx('whoosh', { pitch: 2 }); } }
    else if (this.state === 'swoop') { _v.set(p ? p.pos.x - this.pos.x : 0, p ? p.pos.y + 1 - this.pos.y : 0, p ? p.pos.z - this.pos.z : 0); const L = _v.length() || 1; b.vel.set((_v.x / L) * 6 * this.spd + Math.sin(this.t * 6) * 2, (_v.y / L) * 4 + Math.cos(this.t * 8) * 2, (_v.z / L) * 6 * this.spd); this.yaw = Math.atan2(b.vel.x, b.vel.z); if (this.stateT > 4 || d > 14) this.setState('home'); }
    else { _v.copy(this.home).sub(this.pos); const L = _v.length(); b.vel.copy(_v.normalize().multiplyScalar(5)); if (L < 0.3) { this.pos.copy(this.home); this.setState('sleep'); } }
  }
  animate(dt) { const s = this.state === 'sleep'; this.rig.spin.rotation.x = s ? Math.PI : 0; for (const [i, w] of this.rig.wings.entries()) w.rotation.z = s ? (i ? -1 : 1) * 1.2 : (i ? -1 : 1) * Math.sin(this.t * 22) * 0.8; this.eyeAnim(this.rig.eyes); }
}
export const mineBat = enemy({
  id: 'gulch_mine_bat', label: 'Mine Bat', description: 'Hangs asleep in mine shafts, then swoops in loopy circles when you pass', size: [1.2, 0.6, 0.6], tags: ['flying', 'mine'],
  buildMesh(part, kit) {
    const F = G(kit); const r = F.rigBase(0.6); r.inner.add(at(kit.sphere(0.25, 0x5a4a5a), 0, 0.1)); for (const sx of [-1, 1]) { const ear = kit.cone(0.08, 0.2, 0x5a4a5a, 4); ear.position.set(sx * 0.12, 0.5, 0); r.inner.add(ear); }
    face(F, r, 0.38, 0.2, 'glow').scale.setScalar(0.55); r.inner.add(at(kit.box(0.2, 0.06, 0.04, C.brass), 0, 0.22, 0.24));
    const wings = []; for (const sx of [-1, 1]) { const w = kit.group(); w.position.set(sx * 0.2, 0.3, 0); const m = kit.box(0.5, 0.04, 0.35, 0x3a2a3a); m.geometry.translate(sx * 0.25, 0, 0); w.add(m); r.inner.add(w); wings.push(w); }
    r.wings = wings; return r.root;
  },
  create: (part, ctx) => new MineBat(part, ctx),
});

// ------------------------------------------------------------------ 15 Prospector Pete
class ProspectorPete extends GulchEnemy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.4, hp: 2, drops: 3 }); this.cd = 2; }
  brain(dt, ctx) {
    const d = this.toPlayer(_v);
    if (this.state === 'dig') { this.stopH(dt); this.invuln = 1; const k = Math.min(1, this.stateT / 0.4); this.rig.base.position.y = -1.4 * k; if (this.stateT > 0.5 && !this.moved) { this.moved = true; const a = rand() * TAU; _w.set(this.home.x + Math.sin(a) * 4, this.home.y + 0.3, this.home.z + Math.cos(a) * 4); const g = ctx.world?.groundAt?.(_w.x, _w.z, _w.y + 2, 6); if (g) _w.y = g.y; this.setPose(_w); } if (this.stateT > 1.4) { this.rig.base.position.y = 0; this.setState('idle'); this.moved = false; this.fx('dust', this.pos.clone(), { count: 12, speed: 4 }); this.sfx('pound', { pitch: 1.5 }); this.invuln = 0; this.cd = 0.8; } else if (this.stateT > 1.0) this.rig.base.position.y = -1.4 * (1 - (this.stateT - 1) / 0.4); if (rand() < dt * 20) this.fx('dust', this.pos.clone(), { count: 1, speed: 3 }); return; }
    this.turnToPlayer(4, dt); this.stopH(dt);
    if (d < 3.5 && this.stateT > 1) { this.setState('dig'); this.sfx('stomp', { pitch: 0.7 }); return; }
    if ((this.cd -= dt) <= 0 && d < 14) { this.cd = 2.4 / this.spd; this.shoot('gulch_gold_pan', 1.2, { lob: 6, speed: 15 }); this.sfx('whoosh', { pitch: 1.3 }); this.poke(0.3); }
  }
  animate() { this.eyeAnim(this.rig.eyes); this.rig.pick.rotation.x = Math.sin(this.t * 2) * 0.2; }
}
export const prospectorPete = enemy({
  id: 'gulch_prospector_pete', label: 'Prospector Pete', description: 'Grizzled miner: flings gold pans, then burrows away and pops up somewhere else when you get close', size: [0.9, 1.4, 0.9], tags: ['thrower', 'burrower'],
  buildMesh(part, kit) {
    const F = G(kit); const r = F.rigBase(1.4);
    r.inner.add(at(kit.capsule(0.34, 0.35, 0x4a6aa0), 0, 0)); r.inner.add(at(kit.sphere(0.28, 0xffd6a8), 0, 0.8)); r.inner.add(at(kit.blob(0.24, C.cream, undefined, 1, 0.9, 0.8), 0, 0.66, 0.16)); face(F, r, 1.05, 0.25, 'round'); r.inner.add(at(hat(kit, 0.8, 0x6a5a3a, C.woodDark), 0, 1.3));
    const pick = kit.group(); pick.position.set(-0.2, 0.4, -0.3); r.inner.add(pick); pick.add(kit.cyl(0.03, 0.03, 0.9, C.wood, 6)); const h = kit.box(0.5, 0.06, 0.06, C.steel); h.position.y = 0.85; pick.add(h); pick.rotation.z = 0.4;
    r.pick = pick; return r.root;
  },
  create: (part, ctx) => new ProspectorPete(part, ctx),
});

// ------------------------------------------------------------------ 16 Coyote Clockwork
class CoyoteClockwork extends GulchEnemy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 0.9, hp: 1 }); this.orb = rand() * TAU; this.setState('prowl'); }
  brain(dt) {
    const p = this.plr(); const d = this.toPlayer(_v);
    if (this.state === 'prowl') { this.walk(1.5); if (this.ledgeAhead(0.4) || this.wallHit(dt)) this.yaw += 2; if (d < 12) { this.setState('howl'); this.sfx('roar', { pitch: 2.2, volume: 0.4 }); for (const e of this.nearbyActors(14)) if (e instanceof CoyoteClockwork && e.state === 'prowl') e.setState('circle'); } }
    else if (this.state === 'howl') { this.stopH(dt); this.rig.head.rotation.x = -0.8; if (this.stateT > 0.8) { this.rig.head.rotation.x = 0; this.setState('circle'); } }
    else if (this.state === 'circle' && p) { this.orb += dt * 1.6 * this.spd; const tx = p.pos.x + Math.cos(this.orb) * 4.5, tz = p.pos.z + Math.sin(this.orb) * 4.5; this.turnToward(Math.atan2(tx - this.pos.x, tz - this.pos.z), 8, dt); this.walk(6 * this.spd); if (this.ledgeAhead(0.4)) this.stopH(dt, 60); if (this.stateT > 2.5 + rand()) { this.setState('lunge'); this.turnToPlayer(20, 1); this.body.vel.y = 5; } if (d > 18) this.setState('prowl'); }
    else if (this.state === 'lunge') { this.walk(10); if (this.stateT > 0.5 && this.body.grounded) this.setState('circle'); }
  }
  animate(dt) { this.rig.tail.rotation.y = Math.sin(this.t * 12) * 0.5; this.rig.key.rotation.z += dt * 8; this.waddleLegs(); this.eyeAnim(this.rig.eyes); }
  waddleLegs() { const m = Math.min(1, Math.hypot(this.body.vel.x, this.body.vel.z) / 3); for (const [i, l] of this.rig.legs.entries()) l.rotation.x = Math.sin(this.t * 16 + i * Math.PI) * 0.6 * m; }
}
export const coyoteClockwork = enemy({
  id: 'gulch_coyote_clockwork', label: 'Coyote Clockwork', description: 'Wind-up coyote: howls to rally the pack, circles you, then lunges', size: [0.8, 0.9, 1.3], tags: ['pack', 'fast'],
  buildMesh(part, kit) {
    const F = G(kit); const r = F.rigBase(0.9);
    r.inner.add(at(F.panel(0.5, 0.4, 0.9, C.sandDark, 0.15), 0, 0.35));
    const head = kit.group(); head.position.set(0, 0.7, 0.45); r.inner.add(head); head.add(at(F.panel(0.36, 0.32, 0.36, C.sandDark, 0.1), 0, -0.1)); head.add(at(kit.roundedBox(0.2, 0.14, 0.3, 0.05, C.cream), 0, -0.12, 0.25)); for (const sx of [-1, 1]) { const ear = kit.cone(0.08, 0.25, C.sandDark, 4); ear.position.set(sx * 0.12, 0.2, 0); head.add(ear); }
    const e = F.eyes('angry'); e.scale.setScalar(0.6); e.position.set(0, 0.08, 0.18); head.add(e); r.eyes = e;
    const legs = []; for (const [x, z] of [[-0.18, 0.3], [0.18, 0.3], [-0.18, -0.3], [0.18, -0.3]]) { const l = kit.group(); l.position.set(x, 0.38, z); const m = kit.box(0.1, 0.38, 0.1, C.iron); m.position.y = -0.38; l.add(m); r.inner.add(l); legs.push(l); }
    const tail = kit.group(); tail.position.set(0, 0.6, -0.45); r.inner.add(tail); const t = kit.cone(0.12, 0.5, C.sandDark, 6); t.rotation.x = -2.2; tail.add(t);
    const key = kit.group(); key.position.set(0, 0.8, -0.1); r.inner.add(key); key.add(at(kit.box(0.25, 0.15, 0.04, C.brass), 0, 0.1));
    r.legs = legs; r.tail = tail; r.head = head; r.key = key; return r.root;
  },
  create: (part, ctx) => new CoyoteClockwork(part, ctx),
});

// ------------------------------------------------------------------ MB: The Boiler Twins
class BoilerTwin extends GulchEnemy {
  constructor(part, ctx) {
    super(part, ctx, { radius: 1.0, height: 2.2, hp: 5, drops: 5, heavyBody: true }); this.isBossy = true; this.alwaysActive = true; this.noSeparate = false;
    this.twin = null; this.side = part.props?.side || 'a'; this.setState('walk'); this.stateT = this.side === 'b' ? -2.5 : 0; this.enraged = false; this.vents = 0; this.lethal = new Set();
  }
  // The second brother is part of the encounter. A capture before the
  // first AI turn must not bypass him or award the shared token early.
  ensurePair(ctx) {
    if (this.side !== 'a' || this.twin || this._spawned) return;
    this._spawned = true;
    const r = fwd(this.yaw + Math.PI / 2);
    const t = ctx.spawn?.('gulch_boiler_twin_b', {
      pos: [this.pos.x - r.x * 4, this.pos.y + 0.2, this.pos.z - r.z * 4],
      yawRad: this.yaw, props: inheritBorrow(this.part,{ side: 'b' })
    });
    if (t) { this.twin = t; t.twin = this; }
    ctx.game?.toast?.('The Boiler Twins roll in! Jump the steam rings, smack them while their lids are open');
  }
  onBorrow(ctx) { this.woke = true; this.ensurePair(ctx); }
  get hot() { return this.state !== 'cool'; }
  brain(dt, ctx) {
    // QA: sleep until the player comes close (they used to wake, toast and roll toward town at level start)
    if (!this.woke) { if (this.side === 'b' || this.toPlayer(_v) < 16) { this.woke = true; this.stateT = this.side === 'b' ? -2.5 : 0; } else { this.stopH(dt); return; } }
    this.ensurePair(ctx);
    if (this.twin && (this.twin.dead || this.twin.alive === false) && !this.enraged) { this.enraged = true; this.glowColor.setHex(0xff3a1a); this.sfx('roar'); try { ctx.game?.toast?.('The surviving twin boils over!'); } catch (e) {} }
    if (this.enraged) this.glow = 0.3 + Math.sin(this.t * 8) * 0.15;
    const sp = (this.enraged ? 1.5 : 1) * this.spd; const d = this.toPlayer(_v);
    if (this.state === 'walk') { if (this.stateT < 0) { this.stopH(dt); return; } this.turnToPlayer(2, dt); if (d > 3) this.walk(2.2 * sp); else this.stopH(dt); if (this.ledgeAhead(0.6)) this.stopH(dt, 60); if (this.stateT > 3.2 / sp && d < 25) this.setState('vent'); }
    else if (this.state === 'vent') { this.stopH(dt); this.rig.spin.rotation.z = Math.sin(this.t * 50) * 0.04; if (rand() < dt * 20) this.fx('smoke', V(this.pos.x, this.pos.y + 2.3, this.pos.z), { count: 1, size: 1, speed: 4, color: 0xffffff });
      if (this.stateT > 0.9) { this.rig.spin.rotation.z = 0; this.vents++; const n = this.enraged ? 12 : 8; for (let i = 0; i < n; i++) { const a = (i / n) * TAU + this.vents * 0.2; ctx.combat?.fire?.('gulch_steam_ring', { from: V(this.pos.x + Math.sin(a) * 1.1, this.pos.y + 0.2, this.pos.z + Math.cos(a) * 1.1), dir: V(Math.sin(a), 0, Math.cos(a)), owner: this }); } this.sfx('whistle'); this.sfx('blast', { pitch: 0.7 }); this.shake(0.3, 250); this.setState('cool'); this.lidOpen = true; this.stompable = true; } }
    else if (this.state === 'cool') { this.stopH(dt); if (this.stateT > (this.enraged ? 1.8 : 2.6)) { this.setState('walk'); this.lidOpen = false; } }
    const lid = this.rig.lid; lid.rotation.x += ((this.lidOpen ? -1.2 : 0) - lid.rotation.x) * Math.min(1, dt * 10); this.stompable = this.state === 'cool';
  }
  guard(hit) { return this.hot && !['explosion', 'stomp', 'pound'].includes(hit.kind); }
  dmgMul(hit) { return this.state === 'cool' ? 2 : 1; }
  onStomp(player, ctx) { if (this.state === 'cool') { this.bouncePlayer(15); this.onHit({ kind: player.isPounding ? 'pound' : 'stomp', from: player, dir: V(0, -1, 0) }, ctx); } else { this.bouncePlayer(10); this.hurtPlayer(1, 1); this.sfx('fire'); } }
  onTouch() { this.hurtPlayer(1, 1.4); }
  onDeath(style, hit) {
    super.onDeath(style, hit); this.explode(3, 0);
    if (this._tokenGiven || this.twin && !this.twin.dead) return;
    this._tokenGiven = true;
    if (this.twin) this.twin._tokenGiven = true;
    this.ctx.spawn?.('gulch_token', { pos: [this.pos.x, this.pos.y + 0.5, this.pos.z] });
    this.ctx.game?.toast?.('Boiler Twins busted!');
  }
  animate(dt) { this.rig.needle.rotation.z = 2 - Math.min(1, this.state === 'vent' ? 1 : this.state === 'cool' ? 0.1 : this.stateT / 3.2) * 3.6; for (const w of this.rig.wheels) w.rotation.x += dt * Math.hypot(this.body.vel.x, this.body.vel.z) * 2; this.eyeAnim(this.rig.eyes); }
}
function twinMesh(kit, tint) {
  const F = G(kit); const r = F.rigBase(2.2);
  r.inner.add(at(barrel(kit, 0.95, 1.7, tint, C.brass), 0, 0.3)); r.inner.add(at(kit.cyl(1.0, 1.0, 0.3, C.iron, 18), 0, 0));
  const wheels = []; for (const sx of [-1, 1]) { const w = wagonWheel(kit, 0.42, 0.12, C.iron, C.brass); w.position.set(sx * 1.0, 0.42, 0); r.inner.add(w); wheels.push(w); }
  const lid = kit.group(); lid.position.set(0, 2.0, -0.9); r.inner.add(lid); const ld = kit.cyl(0.95, 0.95, 0.15, C.brassDark, 18); ld.position.set(0, 0.03, 0.9); lid.add(ld); lid.add(at(ballC(kit, 0.12, C.brass), 0, 0.2, 0.9));
  r.inner.add(at(kit.cyl(0.75, 0.75, 0.05, 0xff6a1f, 18, { emissive: 0xff4a10, emissiveIntensity: 0.9 }), 0, 1.97));
  const { g: ga, needle } = gauge(kit, 0.32); r.inner.add(at(ga, 0, 1.35, 0.94)); face(F, r, 1.0, 0.92, 'angry'); r.inner.add(at(stache(kit, 0.6, C.black), 0, 0.75, 0.95));
  r.inner.add(at(stack(kit, 0.12, 0.6, C.iron), 0.5, 2.0, -0.3));
  r.lid = lid; r.needle = needle; r.wheels = wheels; return r.root;
}
export const boilerTwins = enemy({
  id: 'gulch_boiler_twins', label: 'The Boiler Twins (mini-boss)', description: 'Two boiler brothers: they vent rings of steam (jump them!), then pop their lids to cool. Hit or stomp them while the lid is open', size: [2, 2.2, 2], scaleMode: 'none', tier: 2, boss: true, tags: ['boss', 'miniboss', 'steam'],
  buildMesh: (part, kit) => twinMesh(kit, C.rust),
  create: (part, ctx) => new BoilerTwin(part, ctx),
});
export const boilerTwinB = enemy({ id: 'gulch_boiler_twin_b', label: 'Boiler Twin (younger)', hidden: true, size: [2, 2.2, 2], scaleMode: 'none', boss: true, buildMesh: (part, kit) => twinMesh(kit, 0x3a6a8a), create: (part, ctx) => new BoilerTwin(part, ctx) });

// ------------------------------------------------------------------ B: Iron Baron & the Loco-Fort
class IronBaron extends GulchEnemy {
  constructor(part, ctx) {
    super(part, ctx, { radius: 1.6, height: 3.4, hp: 12, drops: 10, heavyBody: true, stepHeight: 0.6 }); this.isBoss = true; this.isBossy = true; this.lethal = new Set();
    this.phase = 1; this.setState('intro'); this.vol = 0; this.minions = [];
  }
  get phaseHp() { return this.hp > 8 ? 1 : this.hp > 4 ? 2 : 3; }
  brain(dt, ctx) {
    const d = this.toPlayer(_v); const ph = this.phaseHp;
    if (ph !== this.phase) { this.phase = ph; this.setState('roar'); try { ctx.game?.toast?.(ph === 2 ? 'The Iron Baron opens the throttle! Make him crash into a wall!' : 'FULL STEAM! The Baron\'s boiler is exposed: hit him from behind!'); } catch (e) {} this.sfx('whistle', { pitch: 0.6 }); this.sfx('roar', { pitch: 0.6 }); }
    if (this.state === 'intro') { this.stopH(dt); if (d < 22) { this.setState('roar'); try { ctx.game?.toast?.('The Iron Baron and his Loco-Fort! Dodge cannonballs, stomp his hat'); } catch (e) {} this.sfx('whistle', { pitch: 0.5 }); } return; }
    if (this.state === 'roar') { this.stopH(dt); this.turnToPlayer(2, dt); this.rig.spin.rotation.z = Math.sin(this.t * 30) * 0.03; if (rand() < dt * 25) this.fx('smoke', this.rig.stk.getWorldPosition(_w).clone(), { count: 1, size: 1.5, speed: 5, color: 0x666666 });
      if (this.stateT > 1.4) { this.rig.spin.rotation.z = 0; this.minions = this.minions.filter((m) => m.alive !== false && !m.dead); if (this.minions.length < 2 && this.phase !== 2) for (const s of [-1, 1]) { const r = fwd(this.yaw + Math.PI / 2); const m = ctx.spawn?.('gulch_clank_deputy', { pos: [this.pos.x + r.x * 3.5 * s, this.pos.y + 0.5, this.pos.z + r.z * 3.5 * s], yawRad: this.yaw }); if (m) this.minions.push(m); } this.next(); } return; }
    if (this.state === 'cannon') { this.stopH(dt); this.turnToPlayer(3, dt); if (this.stateT > 0.6 + this.vol * 0.45 && this.vol < (this.phase === 3 ? 5 : 3)) { this.vol++; this.shoot('gulch_cannonball', 2.8, { lob: 16, speed: 18, fwd: 1.4, jx: (rand() - 0.5) * 3, jz: (rand() - 0.5) * 3, lead: 0.3 }); this.sfx('cannon'); this.fx('smoke', V(this.pos.x + Math.sin(this.yaw) * 1.6, this.pos.y + 2.8, this.pos.z + Math.cos(this.yaw) * 1.6), { count: 6, size: 1.4 }); this.poke(0.3); this.rig.barrel.position.z = 0.9; }
      this.rig.barrel.position.z += (1.3 - this.rig.barrel.position.z) * 0.1; if (this.stateT > 3.2) this.next(); return; }
    if (this.state === 'aimCharge') { this.stopH(dt); this.turnToPlayer(4, dt); if (rand() < dt * 20) this.fx('smoke', this.pos.clone(), { count: 1, size: 1, color: 0xffffff }); if (this.stateT > 1.0) { this.setState('charge'); this.sfx('whistle', { pitch: 0.8 }); } return; }
    if (this.state === 'charge') { this.walk(this.phase === 3 ? 15 : 13); if (rand() < dt * 20) this.fx('dust', this.pos.clone(), { count: 2, speed: 3 }); this.shake(0.08, 60);
      if (this.stateT > 0.25 && this.wallHit(dt)) { this.setState('stun'); const f = fwd(this.yaw); this.body.vel.set(-f.x * 5, 6, -f.z * 5); this.sfx('explode', { pitch: 0.7 }); this.shake(0.6, 400); this.fx('star', this.center(), { count: 10 }); this.rig.dizzy.visible = true; }
      else if (this.stateT > 2.6 || this.ledgeAhead(1.2)) { this.stopH(dt, 80); this.next(); } return; }
    if (this.state === 'stun') { this.stopH(dt); if (this.stateT > 3) { this.rig.dizzy.visible = false; this.next(); } return; }
    if (this.state === 'rings') { this.stopH(dt); if (this.stateT > 0.8 && !this.ringed) { this.ringed = true; for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; ctx.combat?.fire?.('gulch_steam_ring', { from: V(this.pos.x + Math.sin(a) * 1.8, this.pos.y + 0.2, this.pos.z + Math.cos(a) * 1.8), dir: V(Math.sin(a), 0, Math.cos(a)), owner: this }); } this.sfx('blast'); this.shake(0.4, 300); } if (this.stateT > 2) { this.ringed = false; this.next(); } return; }
    this.next();
  }
  next() { this.vol = 0; const P = this.phase; const pick = P === 1 ? ['cannon', 'cannon', 'rings'] : P === 2 ? ['aimCharge', 'cannon', 'aimCharge'] : ['rings', 'aimCharge', 'cannon']; this.seq = ((this.seq ?? -1) + 1) % pick.length; this.setState(pick[this.seq]); }
  guard(hit) { if (['explosion', 'stomp', 'pound'].includes(hit.kind) || this.state === 'stun') return false; if (this.phase === 3 && !this.fromFront(hit, -0.2)) return false; return this.fromFront(hit, -0.5) || true; }
  // QA: dynamite chips him (it used to fell him in 3 sticks); crash him into a wall (stun) for the big hits
  dmgMul(hit) { return this.state === 'stun' ? 2 : hit?.kind === 'explosion' ? 0.5 : 1; }
  onStomp(player, ctx) { this.bouncePlayer(16); if (this.stompCd > this.t) return; this.stompCd = this.t + 1; this.rig.hat.position.y += 0.3; this.onHit({ kind: 'stomp', damage: 1, from: player, dir: V(0, -1, 0) }, ctx); }
  onTouch() { this.hurtPlayer(1, this.state === 'charge' ? 2.5 : 1.2); }
  onDeath(style, hit) { super.onDeath(style, hit); this.explode(5, 0); try { this.ctx.spawn?.('gulch_token_capsule', { pos: [this.pos.x, this.pos.y + 0.5, this.pos.z] }); for (let i = 0; i < 4; i++) this.ctx.spawn?.('gulch_gold_bar', { pos: [this.pos.x, this.pos.y + 1, this.pos.z], vel: [Math.sin(i * 1.6) * 5, 9, Math.cos(i * 1.6) * 5] }); this.ctx.game?.toast?.('The Iron Baron is derailed! Brasswater Gulch is free!'); if (!(this.ctx.entities || []).some((e) => e.part?.type === 'goal_star')) this.ctx.spawn?.('goal_star', { pos: [this.home?.x ?? this.pos.x, (this.home?.y ?? this.pos.y) + 0.5, this.home?.z ?? this.pos.z], props: { pop: true } }); /* QA: finish line when the level has none */ this.ctx.particles?.burst?.('confetti', this.center(), { count: 60 }); } catch (e) {} }
  animate(dt) {
    const sp = Math.hypot(this.body.vel.x, this.body.vel.z); for (const w of this.rig.wheels) w.rotation.x += dt * sp * 1.5; this.rig.rods.position.z = Math.sin(this.t * sp * 1.5) * 0.15;
    if (rand() < dt * (2 + sp)) this.fx('smoke', this.rig.stk.getWorldPosition(_w).clone(), { count: 1, size: 1.2, speed: 2, color: 0x777777 });
    this.rig.hat.position.y += (this.rig.hatY - this.rig.hat.position.y) * 0.1; this.rig.core.visible = this.phase === 3; this.eyeAnim(this.rig.eyes);
  }
}
export const ironBaron = enemy({
  id: 'gulch_iron_baron', label: 'Iron Baron & Loco-Fort (boss)', description: 'Top-hatted tycoon in a walking locomotive fortress. Phase 1 cannon volleys + deputies, phase 2 train charges (crash him into walls), phase 3 everything (hit his exposed boiler from behind). Stomp his hat any time', size: [3.2, 4.4, 3.6], scaleMode: 'none', tier: 3, boss: true, tags: ['boss', 'train'],
  buildMesh(part, kit) {
    const F = G(kit); const r = F.rigBase(3.4);
    const wheels = []; for (const sx of [-1, 1]) for (const z of [-1, 0.1, 1.1]) { const w = wagonWheel(kit, 0.55, 0.14, C.red, C.brass); w.position.set(sx * 1.45, 0.55, z); r.inner.add(w); wheels.push(w); }
    const rods = kit.group(); r.inner.add(rods); for (const sx of [-1, 1]) rods.add(at(kit.box(0.08, 0.1, 2.4, C.steel), sx * 1.58, 0.5, 0.05));
    r.inner.add(at(F.panel(2.6, 0.5, 3.2, C.iron, 0.1), 0, 0.5)); r.inner.add(at(barrel(kit, 1.0, 2.0, C.black, C.brass), 0, 1.6, 0.4)); r.inner.children[r.inner.children.length - 1].rotation.x = Math.PI / 2;
    r.inner.add(at(F.panel(2.4, 2.0, 1.3, C.rustDark, 0.12), 0, 1.0, -1.0));
    for (let i = 0; i < 5; i++) { const b = kit.box(0.14, 0.6, 0.5, C.red); b.rotation.x = -0.5; b.position.set(-0.9 + i * 0.45, 0.3, 1.9); r.inner.add(b); }
    const stk = kit.group(); stk.position.set(0, 2.5, 1.6); r.inner.add(stk); stk.add(stack(kit, 0.32, 1.1, C.black, C.brass)); const stkTop = kit.group(); stkTop.position.y = 1.3; stk.add(stkTop); r.stk = stkTop;
    r.inner.add(at(bulb(kit, 0.25, C.glow), 0, 1.6, 2.45));
    const cab = kit.group(); cab.position.set(0, 3.0, -1.0); r.inner.add(cab); cab.add(at(kit.sphere(0.45, 0xffd6a8), 0, -0.1)); const e = F.eyes('angry'); e.position.set(0, 0.3, 0.38); cab.add(e); r.eyes = e;
    cab.add(at(stache(kit, 0.6, C.black), 0, 0.12, 0.42)); cab.add(at(kit.cyl(0.13, 0.13, 0.02, C.brass, 12), 0.16, 0.34, 0.4)); cab.children[cab.children.length - 1].rotation.x = Math.PI / 2;
    const hatG = topHat(kit, 1.6); hatG.position.y = 0.6; cab.add(hatG); r.hat = hatG; r.hatY = 0.6;
    const barrelG = kit.group(); barrelG.position.set(1.0, 2.6, 1.3); r.inner.add(barrelG); barrelG.add(cylZ(kit, 0.25, 1.2, C.brass, 12)); r.barrel = barrelG;
    const core = kit.group(); core.visible = false; r.inner.add(core); const cm = kit.cyl(0.7, 0.7, 0.2, 0xff5a1f, 16, { emissive: 0xff5a1f, emissiveIntensity: 1 }); cm.rotation.x = Math.PI / 2; cm.position.set(0, 1.4, -1.7); core.add(cm);
    const dizzy = kit.group(); dizzy.visible = false; dizzy.position.y = 4.2; r.inner.add(dizzy); for (let i = 0; i < 4; i++) { const s = kit.star(0.18, 0.06, C.gold); const a = (i / 4) * TAU; s.position.set(Math.sin(a) * 0.8, 0, Math.cos(a) * 0.8); dizzy.add(s); }
    r.wheels = wheels; r.rods = rods; r.core = core; r.dizzy = dizzy; return r.root;
  },
  create: (part, ctx) => new IronBaron(part, ctx),
});

export const enemyDefs = [tumbleRustler, clankDeputy, dynamiteDan, vultureVane, rattleCoil, cactusJack, steamHog, sharpshooter, lassoLad, minecartBandit, telegraphSpider, goldGolem, snakeOilSeller, mineBat, prospectorPete, coyoteClockwork, boilerTwins, boilerTwinB, ironBaron];
