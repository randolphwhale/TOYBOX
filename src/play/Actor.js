import * as THREE from 'three';
import { Entity } from './Entity.js';
import { angleApproach, wrapAngle } from '../core/math.js';
import { crushActor } from '../systems/hazards.js';
// Stream A owns. Frozen public API. Base class for enemies, shells, logs, etc.
// - this.body shares this.pos. physicsStep = gravity (reduced in water) + conveyor + ctx.world.moveBody + bouncy/lava reactions.
// - this.facing is an alias of this.yaw (World renders object3D with yaw). Forward = (sin yaw, 0, cos yaw).
// - Default onHit: ignores hits during brief invulnerability (this.invuln, 0.6 s after a non-lethal hit);
//   'star'|'crush'|'explosion'|'shell' are lethal, others do hit.damage ?? 1. Death style: stomp/pound/crush => 'squash',
//   star/shell/dive/explosion/fire => 'launch', otherwise 'poof'. Emits events 'enemyDied' {entity, type, pos, style}.
// - PLAN2: gravity is multiplied by ctx.gravityScale (level settings.gravity; opt out with this.ignoreGravityScale).
//   onHit honours resist/weak maps (damageMult) and hit.knock (m/s knockback, default KNOCK = 5, shared with EnemyBase.onDamaged: same shove, hop and
//   short knock stun (knockT: think() is skipped while it runs) for every actor).
// - Default onPlayerContact: stomp => onHit stomp (pound if player.isPounding) + player.bounce(11), higher for a pound (non-stompable: hurt player);
//   side => onHit dive if player.diveHurts (a roll, a swim dash), else player.hurt(contactDamage).
// - V1-11: hitFlash suspends the actor batcher's merge for this actor while it blinks (originals drawn, merge kept), so a
//   hit enemy keeps its batched draw calls instead of being restored / re-planned on every hit.
// - this.dead becomes true as soon as die() starts (World stops routing contacts); the entity is removed when the animation ends.
// - W4 hooks: onHit hook chain: every actor's onHit (prototype method, subclass override or a later instance assignment
//   `e.onHit = fn`) runs through installHitDispatch: ctx.hitHooks [{name, pre(e, hit, ctx) -> undefined | {hit?, cancel?, data?},
//   post(e, hit, data, result, ctx)}] wrap the call (pre hooks in order, then onHit, then post hooks in order). Skipped for
//   projectiles, the player, hits flagged noHooks (legacy: _el / _w3skip) and nested hits on the same actor.
//   getTarget(): who this actor hunts: ctx.targetProvider(this) for enemies (isEnemy, not isPal) when one is installed
//   (ctx.teams: pal treat lures, stealth, team hostility), else ctx.player. dirToPlayer / distToPlayer / facePlayer use it.
const _v = new THREE.Vector3();
const batcherOf = (e) => e.ctx?.worldRef?._actorBatch || null;
const UP = new THREE.Vector3(0, 1, 0);
export function deathStyleFor(kind) {
  switch (kind) {
    case 'stomp': case 'pound': case 'crush': return 'squash';
    case 'star': case 'shell': case 'dive': case 'explosion': case 'fire': return 'launch';
    default: return 'poof';
  }
}
// PLAN2 damage multiplier from entity.resist / entity.weak maps, keyed by hit.kind and hit.element (0 = immune).
export function damageMult(e, hit) {
  if (!hit) return 1;
  let m = 1; const r = e.resist, w = e.weak, k = hit.kind, el = hit.element;
  if (r) { if (k != null && r[k] != null) m *= +r[k]; if (el != null && el !== k && r[el] != null) m *= +r[el]; }
  if (w) { if (k != null && w[k] != null) m *= +w[k]; if (el != null && el !== k && w[el] != null) m *= +w[el]; }
  return Number.isFinite(m) ? Math.max(0, m) : 1;
}
// ---- onHit hook chain (ctx.hitHooks)
const HIT = Symbol('hitDispatch');
const hookErr = new Set();
function runHit(e, impl, hit, c) {
  const ctx = e.ctx, hooks = ctx?.hitHooks;
  if (!hooks || !hooks.length || !hit || hit.noHooks || hit._el || hit._w3skip || e.isProjectile || e._inHitHooks || e === ctx.player) return impl.call(e, hit, c);
  const n = hooks.length, data = new Array(n);
  let h = hit;
  for (let i = 0; i < n; i++) {
    const k = hooks[i]; if (typeof k?.pre !== 'function') continue;
    let r; try { r = k.pre(e, h, ctx); } catch (err) { r = undefined; logHook(k, 'pre', err); }
    if (r) { if (r.cancel) return false; if (r.hit) h = r.hit; data[i] = r.data; }
  }
  e._inHitHooks = true; let res;
  try { res = impl.call(e, h, c); } finally { e._inHitHooks = false; }
  for (let i = 0; i < n; i++) { const k = hooks[i]; if (typeof k?.post !== 'function') continue; try { k.post(e, h, data[i], res, ctx); } catch (err) { logHook(k, 'post', err); } }
  return res;
}
function logHook(k, where, err) { const key = (k?.name || '?') + '.' + where; if (hookErr.has(key)) return; hookErr.add(key); console.error('[hitHook ' + key + ']', err); }
// Make e.onHit (whatever implements it now or later) run through ctx.hitHooks. Idempotent; World calls it for every actor
// it registers (covers non-Actor entities flagged isActor and class-field overrides).
export function installHitDispatch(e) {
  if (!e) return;
  const d = Object.getOwnPropertyDescriptor(e, 'onHit');
  if (d && d.get && d.get[HIT]) return;
  let impl = d ? d.value : e.onHit;
  const make = (fn) => { const f = function (hit, c) { return runHit(e, fn, hit, c); }; return f; };
  let disp = typeof impl === 'function' ? make(impl) : null;
  const get = function () { return disp || impl; };
  get[HIT] = true;
  Object.defineProperty(e, 'onHit', { configurable: true, enumerable: false, get, set(fn) { impl = fn; disp = typeof fn === 'function' ? make(fn) : null; } });
}
// R4-B: one knockback feel for every actor (plain actors used 6 m/s + a 6 m/s hop, EnemyBase 4 m/s + 2 m/s hop): 5 m/s,
// a hop of half the shove (cap 8) and a knock stun that grows with it. EnemyBase.onDamaged uses the same helpers.
export const KNOCK = 5;
export const knockLift = (kn) => Math.min(8, kn * 0.5);
export const knockStun = (kn) => Math.min(0.5, 0.08 + kn * 0.025);
export class Actor extends Entity {
  constructor(part, ctx, opts = {}) {
    super(part, ctx, opts);
    this.body = { pos: this.pos, vel: new THREE.Vector3(), radius: opts.radius ?? 0.5, height: opts.height ?? 1, stepHeight: 0.3, grounded: false, owner: this };
    this.gravity = opts.gravity ?? 40; this.hp = opts.hp ?? 1; this.stompable = opts.stompable ?? true; this.contactDamage = opts.contactDamage ?? 1;
    this.facing = this.yaw; this.isActor = true; this.dead = false;
    this.invuln = 0; this.dying = null; this.terminal = 32;
    this._flashT = 0; this._flashMats = null;
    installHitDispatch(this);
  }
  get facing() { return this.yaw; }
  set facing(v) { if (Number.isFinite(v)) this.yaw = v; }
  get top() { return this.body.pos.y + this.body.height; }
  // subclasses override think(dt, ctx); default update = think + physicsStep
  think(dt, ctx) {}
  update(dt, ctx = this.ctx) {
    if (this.dying) { this._dieStep(dt, ctx); this._flashStep(dt); return; }
    if (this.invuln > 0) this.invuln -= dt;
    this._flashStep(dt);
    if (this.knockT > 0) { this.knockT -= dt; const v = this.body.vel, h = Math.hypot(v.x, v.z), k = h > 1e-3 ? Math.max(0, h - 14 * dt) / h : 0; v.x *= k; v.z *= k; }
    else this.think(dt, ctx);
    if (!this.dying && this.alive) this.physicsStep(dt, ctx);
  }
  physicsStep(dt, ctx = this.ctx) {
    const b = this.body, w = ctx?.world; if (!w) return;
    const swim = !!b.water && !this.ignoreWater;
    const gs = this.ignoreGravityScale ? 1 : (ctx.gravityScale ?? 1);
    b.vel.y -= this.gravity * gs * (swim ? 0.25 : 1) * dt;
    const term = swim ? 4 : this.terminal;
    if (b.vel.y < -term) b.vel.y = -term;
    const g = b.grounded ? b.groundCollider : null;
    // p2_moving: standing on ground steeper than it can hold (a tilting wall's face, a steep ramp): slide down it, never perch
    // half inside the slope
    if (g && b.steep && b.groundNormal) { const k = this.gravity * gs * dt; b.vel.x += b.groundNormal.x * k; b.vel.z += b.groundNormal.z * k; }
    const cv = g && g.conveyorWorld;
    if (cv) { b.vel.x += cv[0]; b.vel.z += cv[1]; }
    w.moveBody(b, dt);
    if (cv) { b.vel.x -= cv[0]; b.vel.z -= cv[1]; }
    // squeezed by a moving collider (a slab / stamp / press came down on it, a lift pinned it to a ceiling): crushed like the hero
    // (systems/hazards.js crushActor; the hero's own path is PlayerController._crushCheck)
    const sq = b.squeezedBy; if (this._crushCd > 0) this._crushCd -= dt;
    if (sq && this.isEnemy && !this.isBoss && sq.owner !== this && !this.dying && !(this._crushCd > 0) && sq.vel) { const down = sq.vel.y < -0.5; if (down || sq.vel.lengthSq() > 0.04 || sq._prev) { this._crushCd = 0.8; crushActor(ctx, this, { by: sq.owner || null, damage: down || sq._prev ? 3 : 1 }); } }
    const ng = b.grounded ? b.groundCollider : null;
    if (ng && ng.flags.bouncy) b.vel.y = typeof ng.flags.bouncy === 'number' ? ng.flags.bouncy : 18;
    if (!this.fireproof && !this.dying) {
      let lava = ng && ng.flags.hazard === 'lava';
      if (!lava) for (const o of b.overlaps || []) if (o.flags.hazard === 'lava') { lava = true; break; }
      if (lava) { try { ctx.particles?.burst('fire', this.pos.clone(), { count: 10 }); } catch (e) {} this.die('poof'); }
    }
  }
  // true when there is no walkable ground (or a hazard / water) `dist` metres ahead of the body's front edge
  ledgeAhead(dist = 0.8, maxDrop = 1.2) {
    const w = this.ctx.world; if (!w?.groundAt) return false;
    const b = this.body, d = b.radius + dist;
    const x = this.pos.x + Math.sin(this.yaw) * d, z = this.pos.z + Math.cos(this.yaw) * d;
    const g = w.groundAt(x, z, this.pos.y + (b.stepHeight ?? 0.3) + 0.05, maxDrop);
    if (!g) return true;
    if (g.collider?.flags?.hazard) return true;
    if (!this.canSwim && w.waterAt?.(_v.set(x, g.y, z), 0)) return true;
    return false;
  }
  // the actor this one hunts (see header): provider result for enemies, else the player (may be null / dead)
  getTarget() {
    if (this._borrowGrace > this.ctx.time) return null;
    const f = this.ctx.targetProvider;
    if (f && this.isEnemy && !this.isPal) return f(this);
    return this.ctx.player;
  }
  dirToPlayer() {
    const p = this.getTarget(); const out = new THREE.Vector3();
    if (!p?.pos) return out;
    out.set(p.pos.x - this.pos.x, 0, p.pos.z - this.pos.z);
    const l = out.length(); if (l > 1e-6) out.divideScalar(l);
    return out;
  }
  distToPlayer() { const p = this.getTarget(); if (!p?.pos || p.dead) return Infinity; return p.pos.distanceTo(this.pos); }
  // turn toward the player at `rate` rad/s; returns the remaining absolute angle
  facePlayer(rate = 6, dt = 1 / 60) {
    const p = this.getTarget(); if (!p?.pos) return Math.PI;
    const target = Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
    this.yaw = angleApproach(this.yaw, target, rate * dt);
    return Math.abs(wrapAngle(target - this.yaw));
  }
  _center() { return this.pos.clone().addScaledVector(UP, this.body.height * 0.5); }
  die(style = 'poof', hit = null) {
    if (this.dead || this.dying) return;
    this.dead = true; this.stompable = false; this.contactDamage = 0;
    this.dying = { style, t: 0, vel: new THREE.Vector3(), spin: (Math.random() < 0.5 ? -1 : 1) * 12 };
    this.setCollidersEnabled(false);
    const ctx = this.ctx;
    try {
      if (style === 'squash') { ctx.audio?.play('stomp', { pos: this.pos }); ctx.particles?.burst('dust', this.pos.clone(), { count: 8 }); }
      else if (style === 'launch') {
        let dir = hit?.dir?.isVector3 ? hit.dir.clone() : null;
        const from = hit?.from?.pos?.isVector3 ? hit.from.pos : hit?.from?.isVector3 ? hit.from : ctx.player?.pos;
        if ((!dir || dir.lengthSq() < 1e-6) && from) dir = this.pos.clone().sub(from);
        if (!dir) dir = new THREE.Vector3(0, 0, 1);
        dir.y = 0; if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1); dir.normalize();
        this.dying.vel.copy(dir).multiplyScalar(5).setY(13);
        ctx.audio?.play('kick', { pos: this.pos }); ctx.particles?.burst('star', this._center(), { count: 8 });
      } else { ctx.audio?.play('stomp', { pos: this.pos, pitch: 1.4 }); }
      ctx.events?.emit('enemyDied', { entity: this, type: this.part?.type, pos: this.pos.clone(), style });
    } catch (e) { console.error(e); }
  }
  _dieStep(dt, ctx = this.ctx) {
    const d = this.dying; d.t += dt;
    if (d.style === 'squash') {
      const k = Math.min(1, d.t / 0.08); this.visScale.set(1 + 0.6 * k, 1 - 0.8 * k, 1 + 0.6 * k);
      if (d.t > 0.45) this._finishDeath(true);
    } else if (d.style === 'launch') {
      d.vel.y -= 40 * dt; this.pos.addScaledVector(d.vel, dt);
      this.yaw += d.spin * dt; this.object3D.rotation.x += 9 * dt;
      if (d.t > 1.3) this._finishDeath(false);
    } else {
      const k = Math.max(0.01, 1 - d.t / 0.18); this.visScale.set(1 + (1 - k) * 0.5, k, 1 + (1 - k) * 0.5);
      if (d.t > 0.18) this._finishDeath(true);
    }
  }
  _finishDeath(poof) {
    if (!this.alive) return;
    if (poof) { try { this.ctx.particles?.burst('poof', this._center(), { count: 12 }); } catch (e) {} }
    this.destroy();
  }
  onHit(hit, ctx = this.ctx) {
    if (this.dead || this.dying || this.invuln > 0) return false;
    const kind = hit?.kind;
    const lethal = kind === 'star' || kind === 'crush' || kind === 'explosion' || kind === 'shell';
    const mult = damageMult(this, hit);
    if (mult <= 0) { try { ctx?.audio?.play('clang', { pos: this.pos }); ctx?.particles?.burst('sparkle', this._center(), { count: 4 }); } catch (e) {} return false; }
    this.hp -= lethal ? Infinity : (Number.isFinite(hit?.damage) ? hit.damage : 1) * mult;
    if (this.hp <= 0) { this.die(deathStyleFor(kind), hit); return true; }
    this.invuln = hit?.punch === 1 || hit?.punch === 2 ? 0.12 : 0.6; this.hitFlash(0.45);
    let dir = hit?.dir?.isVector3 ? _v.copy(hit.dir) : _v.copy(this.pos).sub(ctx?.player?.pos ?? this.pos);
    const kn = Number.isFinite(hit?.knock) ? hit.knock : KNOCK;
    dir.y = 0; if (kn > 0 && dir.lengthSq() > 1e-6) { dir.normalize(); this.body.vel.x = dir.x * kn; this.body.vel.z = dir.z * kn; this.body.vel.y = Math.max(this.body.vel.y, knockLift(kn)); this.body.grounded = false; this.knockT = knockStun(kn); }
    try { ctx?.audio?.play('kick', { pos: this.pos }); ctx?.particles?.burst('star', this._center(), { count: 5 }); ctx?.hitstop?.(0.03); } catch (e) {} // same beat as EnemyBase hits
    return true;
  }
  onPlayerContact(player, contact, ctx = this.ctx) {
    if (this.dead || this.dying || !player) return;
    const kind = contact?.kind;
    if (kind === 'stomp') {
      if (this.stompable) {
        const pound = player.isPounding;
        this.onHit({ kind: pound ? 'pound' : 'stomp', from: player, dir: new THREE.Vector3(0, -1, 0) }, ctx);
        player.bounce?.(11); // a pound bounces higher (bouncy.js poundLift)
      } else player.hurt?.(this.contactDamage || 1, { from: this.pos.clone(), knockback: true });
    } else if (kind === 'side') {
      if (player.diveHurts) this.onHit({ kind: 'dive', from: player, dir: _v.copy(this.pos).sub(player.pos).setY(0).normalize().clone() }, ctx);
      else if (this.contactDamage > 0) player.hurt?.(this.contactDamage, { from: this.pos.clone(), knockback: true });
    }
  }
  // white blink on cloned materials (clones are created lazily on first flash and disposed with the entity)
  hitFlash(t = 0.4) { this._flashT = t; }
  _flashStep(dt) {
    if (this._flashT <= 0 && !this._flashOn) { if (this._flashSusp) { this._flashSusp = false; batcherOf(this)?.suspend?.(this, false); } return; }
    // V1-11: while blinking, draw the originals (the actor batcher's merged meshes share materials with other actors)
    if (!this._flashSusp) { const ab = batcherOf(this); if (ab?.suspend) { ab.suspend(this, true); this._flashSusp = true; } }
    if (!this._flashMats) {
      this._flashMats = [];
      this.object3D.traverse((o) => {
        if (!o.isMesh || !o.material || Array.isArray(o.material) || !o.material.emissive) return;
        o.material = o.material.clone();
        this._flashMats.push({ m: o.material, e: o.material.emissive.clone() });
      });
    }
    this._flashT = Math.max(0, this._flashT - dt);
    const on = this._flashT > 0 && Math.sin(this._flashT * 45) > -0.2;
    if (on !== this._flashOn) {
      this._flashOn = on;
      for (const r of this._flashMats) { if (on) r.m.emissive.setRGB(0.9, 0.9, 0.9); else r.m.emissive.copy(r.e); }
    }
  }
  _disposeFlash() { if (this._flashSusp) { this._flashSusp = false; batcherOf(this)?.suspend?.(this, false); } if (this._flashMats) for (const r of this._flashMats) r.m.dispose?.(); this._flashMats = null; }
}
