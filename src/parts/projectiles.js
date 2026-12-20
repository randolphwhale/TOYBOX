// Stream C. Hidden projectile parts: proj_fireball (player's blaster), proj_seed (Spitter shot), proj_cannonball (cannon spawners),
// proj_shell (a loose Shellby shell). Spawn with ctx.spawn(type, { pos:[x,y,z], yaw:degrees, vel:[vx,vy,vz], props }).
// If vel is omitted the projectile flies along its yaw at its default speed. Set entity.owner to skip hitting the shooter.
import * as THREE from 'three';
import { EnemyBase, fwd, yawOf, num } from './enemies_base.js';
import { Shellby } from './enemies_ai.js';
import { buildFireball, buildSeed, buildCannonball, buildShellby } from './enemies_models.js';
import { buildSpikeSeed, buildBoomerang, buildIceball } from './enemies_models2.js';
import { covered as shotCovered } from '../systems/projectileKit.js';

const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const rnd = (a, b) => a + Math.random() * (b - a);

function readVel(part) {
  const v = part?.vel ?? part?.props?.vel;
  if (Array.isArray(v) && v.length >= 3) return new THREE.Vector3(+v[0] || 0, +v[1] || 0, +v[2] || 0);
  if (v && typeof v.x === 'number') return new THREE.Vector3(v.x, v.y || 0, v.z || 0);
  return null;
}

export class Projectile extends EnemyBase {
  constructor(part, ctx, opts, speed) {
    super(part, ctx, opts);
    this.isProjectile = true; this.quietDeath = true; this.diveable = false; this.stompable = false; this.contactDamage = 0;
    this.life = num(this.props.life, opts.life ?? 3); this.body.stepHeight = opts.stepHeight ?? 0.05;
    const v = readVel(part); if (v) this.body.vel.copy(v); else this.body.vel.copy(fwd(this.yaw)).multiplyScalar(speed);
    this.started = false;
  }
  // World may set body.vel after construction: derive heading lazily
  start() { this.started = true; const v = this.body.vel; if (Math.hypot(v.x, v.z) > 0.01) this.yaw = yawOf(v.x, v.z); }
  onReflected() {
    // These originals use enemy thinkers. They must stop attacking through
    // both their explicit proximity checks and ordinary player contacts.
    this.fromPlayer=true;this.noContact=true;this.noSeparate=true;
    this.contactDamage=0;this.noPhysics=false;this.hitSet=new Set();
    this.returned=true;
    if(this.thrower?.boom===this)this.thrower.lostBoomerang?.();
    this.thrower=null;
  }
  onPlayerContact(...args) { if(!this.returned)super.onPlayerContact(...args); }
  think(dt) {
    if(!this.started)this.start();
    this.life-=dt;
    if(this.life<=0){this.pop();return true}
    if(this.dying)return true;
    if(!this.returned)return false;
    const type=this.part.type,cannon=type==='proj_cannonball';
    const kind=cannon?'shell':type==='proj_iceball'?'ice':type==='proj_boomerang'?'slash':'blunt';
    const at=this.center(),vel=this.body.vel;
    if(Math.hypot(vel.x,vel.z)>.01)this.yaw=yawOf(vel.x,vel.z);
    for(const e of this.nearbyActors(this.body.radius+.4,at)){
      if(e===this.owner||e.isProjectile||e.isPal||e.isCompanion||e.friendly||e.team==='player'||e._borrowed||e.ctrl?._borrowed||e.carriedBy||this.hitSet.has(e))continue;
      if(shotCovered(this.ctx,at,e))continue;
      this.hitSet.add(e);
      const hit={kind,damage:1,...this.hitOverride,from:this.owner,projectile:this,
        dir:vel.clone().setY(0).normalize(),pos:at.clone()};
      e.onHit(hit,this.ctx);
      this.ctx.aim?.markHit?.({kind:e.dead?'kill':'hit',pos:at.clone()});
      this.fx('star',at,{count:5});
      if(!cannon&&!(this.pierceLeft>0)){this.pop();break}
      if(this.pierceLeft>0)this.pierceLeft--;
    }
    return true;
  }
  pop() { this.die('poof'); }
  hitsPlayer(r) { const p = this.plr(); if (!p) return false; v1.copy(p.pos); v1.y += (p.height ?? 1.6) * 0.5; return v1.distanceTo(this.center()) < r + (p.radius ?? 0.4) + 0.15; }
  inWater() { const w = this.ctx.world; try { return !!w?.waterAt?.(this.center()); } catch (e) { return false; } }
}

// ---------- player fireball: bounces along the ground ----------
export class Fireball extends Projectile {
  get reflectable(){return false}
  constructor(part, ctx) { super(part, ctx, { radius: 0.22, height: 0.44, gravity: 32, life: 3 }, 12); this.speed = 12; this.dir = new THREE.Vector3(); this.trailT = 0; }
  start() {
    super.start(); const v = this.body.vel; const h = Math.hypot(v.x, v.z);
    if (h > 0.01) { this.dir.set(v.x / h, 0, v.z / h); this.speed = Math.max(8, h); } else fwd(this.yaw, this.dir);
  }
  think(dt) {
    if(super.think(dt))return;
    this.body.vel.x = this.dir.x * this.speed; this.body.vel.z = this.dir.z * this.speed;
    for (const e of this.nearbyActors(this.body.radius + 0.5, this.center())) {
      if (e.isProjectile || e === this.owner) continue;
      e.onHit({ kind: 'fire', from: this, dir: this.dir.clone() }, this.ctx); this.pop(); return;
    }
    this.trailT -= dt; if (this.trailT <= 0) { this.trailT = 0.05; this.fx('fire', this.center(), { count: 1, size: 0.5, speed: 0.5 }); }
  }
  afterPhysics(dt) {
    if (this.body.grounded) { this.body.vel.y = 7.5; this.body.grounded = false; this.poke(-0.8); }
    if (this.wallHit(dt)) { this.pop(); return; }
    if (this.inWater()) { this.fx('smoke', this.center(), { count: 6 }); this.sfx('splash', { pitch: 2, volume: 0.4 }); this.die('poof'); }
  }
  pop() { if (this.dying) return; this.fx('fire', this.center(), { count: 8, speed: 3 }); this.sfx('fire', { pitch: 1.4, volume: 0.5 }); this.die('poof'); }
  onPlayerContact() {}
  onHit() {}
  animate(dt) { this.rig.spin.rotation.x += dt * 18; this.rig.spin.rotation.y += dt * 7; }
}

// ---------- enemy seed: straight shot, hurts player, breaks on walls ----------
export class Seed extends Projectile {
  constructor(part, ctx) { super(part, ctx, { radius: 0.16, height: 0.3, gravity: 0, life: 4, stepHeight: 0.01 }, 9); this.gravity = num(this.props.gravity, 0); }
  think(dt) {
    if(super.think(dt))return;
    if (this.hitsPlayer(0.18)) this.hitPlayer();
  }
  hitPlayer() { const p = this.plr(); if (p && !p.invincible) this.hurtPlayer(1, 0.8); this.pop(); }
  afterPhysics(dt) { if (this.wallHit(dt) || (this.body.grounded && this.t > 0.05)) this.pop(); }
  pop() { if (this.dying) return; this.fx('debris', this.center(), { count: 6, color: 0x8a5a2e, speed: 3 }); this.sfx('break', { pitch: 1.8, volume: 0.4 }); this.die('poof'); }
  onPlayerContact(player) { if (!this.dying&&!this.returned) this.hitPlayer(); }
  onHit() { this.pop(); }
  animate(dt) { this.rig.spin.rotation.z += dt * 12; }
}

// ---------- cannonball: big, hurts player, flattens actors ----------
export class Cannonball extends Projectile {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 1.0, gravity: 0, life: 8, stepHeight: 0.02 }, 8); this.gravity = num(this.props.gravity, 0); this.smokeT = 0; }
  think(dt) {
    if(super.think(dt))return;
    const v = this.body.vel; if (Math.hypot(v.x, v.z) > 0.1) this.yaw = yawOf(v.x, v.z);
    for (const e of this.nearbyActors(this.body.radius + 0.5, this.center())) { if (e.isProjectile || e === this.owner) continue; e.onHit({ kind: 'shell', from: this, dir: v.clone().setY(0).normalize() }, this.ctx); }
    if (this.hitsPlayer(0.45)) { const p = this.plr(); if (p?.invincible) this.die('launch', { from: p }); else this.hurtPlayer(1, 1.5); }
    this.smokeT -= dt; if (this.smokeT <= 0) { this.smokeT = 0.08; this.fx('smoke', v1.copy(this.center()).addScaledVector(fwd(this.yaw), -0.6), { count: 1, size: 0.6 }); }
  }
  afterPhysics(dt) { if (this.wallHit(dt)) this.pop(); }
  pop() { if (this.dying) return; this.fx('smoke', this.center(), { count: 12, speed: 3 }); this.fx('debris', this.center(), { count: 8, color: 0x2b2b3a }); this.sfx('explode', { pitch: 1.3, volume: 0.6 }); this.shake(0.2, 150); this.die('poof'); }
  onPlayerContact(player, contact) {
    if (this.dying||this.returned) return;
    if (player?.invincible) return this.die('launch', { from: player });
    if (contact?.kind === 'stomp') { this.bouncePlayer(11); this.sfx('stomp'); this.die('launch', { from: player }); return; }
    this.hurtPlayer(1, 1.5);
  }
  onHit(hit) { const k = hit?.kind; if (k === 'star' || k === 'pound' || k === 'stomp' || k === 'explosion') this.die('launch', hit); }
  animate(dt) { this.rig.spin.rotation.z = Math.sin(this.t * 10) * 0.05; }
}

// ---------- spike seed (dropped by Nimbo): falls, sprouts into a short-lived spiky hazard ----------
export class SpikeSeed extends Projectile {
  get reflectable(){return this.mode==='fall'}
  constructor(part, ctx) { super(part, ctx, { radius: 0.24, height: 0.5, gravity: 26, life: 9, stepHeight: 0.02 }, 0); this.contactDamage = 1; this.mode = 'fall'; this.sproutT = num(this.props.sprout, 3); }
  think(dt) {
    if(super.think(dt))return;
    if (this.mode === 'fall') { this.stopH(dt, 2); if (this.t > 0.05 && Math.random() < dt * 20) this.fx('sparkle', this.center(), { count: 1, color: 0xb5e86a, size: 0.4 }); }
    else { this.stopH(dt, 60); if (this.stateT > this.sproutT) { this.fx('poof', this.center(), { count: 6, color: 0xb5e86a }); this.die('poof'); } }
  }
  afterPhysics(dt) {
    if(this.returned){if(this.body.grounded||this.wallHit(dt))this.pop();return}
    if (this.mode === 'fall' && this.body.grounded) { this.mode = 'sprout'; this.setState('sprout'); this.poke(-1.4); this.sfx('land', { pitch: 1.8, volume: 0.4 }); this.fx('dust', this.pos, { count: 4 }); this.rig.spikes.scale.setScalar(1.4); }
    if (this.inWater()) { this.fx('splash', this.center(), { count: 4 }); this.die('poof'); }
  }
  onStomp() { this.hurtPlayer(1, 1); this.bouncePlayer(9); }
  onTouch() { this.hurtPlayer(1); }
  onHit(hit) { const k = hit?.kind; if (k === 'stomp' || k === 'dive') { this.hurtPlayer(1); return; } this.pop(); }
  pop() { if (this.dying) return; this.fx('debris', this.center(), { count: 5, color: 0x6a8a2a }); this.sfx('break', { pitch: 2, volume: 0.35 }); this.die('poof'); }
  animate(dt) {
    const s = this.rig.spikes; const k = s.scale.x; s.scale.setScalar(k + (1 - k) * Math.min(1, dt * 6));
    if (this.mode === 'fall') this.rig.spin.rotation.y += dt * 6;
    else { const left = this.sproutT - this.stateT; if (left < 0.6) this.rig.base.scale.setScalar(Math.max(0.2, left / 0.6)); }
  }
}

// ---------- boomerang (thrown by Rangler): loops out and comes back to the thrower ----------
export class Boomerang extends Projectile {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.38, height: 0.3, gravity: 0, life: 7, stepHeight: 0.01 }, 9);
    this.contactDamage = 1; this.u = 0; this.thrower = null; this.lost = false; this.noPhysics = true; this.start0 = this.pos.clone();
    this.dir = fwd(this.yaw).clone(); this.side = new THREE.Vector3(); this.R = num(this.props.range, 7); this.T = 1.5; this.whirT = 0;
  }
  start() { this.started = true; }
  launch(thrower, dir, R) {
    this.thrower = thrower; this.owner = thrower; this.dir.copy(dir).setY(0).normalize(); this.R = R; this.T = 1.0 + R * 0.1;
    this.side.set(this.dir.z, 0, -this.dir.x); this.start0.copy(this.pos); this.u = 0;
  }
  drop() { if (this.lost || this.dying) return; this.lost = true; this.noPhysics = false; this.gravity = 25; this.body.vel.set(this.dir.x * 3, 2, this.dir.z * 3); }
  think(dt) {
    if(this.returned)return super.think(dt);
    if (!this.started) this.start();
    this.life -= dt; if (this.life <= 0) return this.pop();
    this.whirT -= dt; if (this.whirT <= 0) { this.whirT = 0.22; this.sfx('whoosh', { pitch: 1.8, volume: 0.25 }); }
    if (this.lost) { if (this.body.grounded) this.pop(); return; }
    const thr = this.thrower;
    if (thr && (thr.dead || thr.dying || thr.alive === false)) { this.drop(); return; }
    this.u += dt / this.T; const u = this.u, a = u * Math.PI * 2;
    // straight out (jump over it!), then a wide curved swing back
    v1.copy(this.start0).addScaledVector(this.dir, this.R * Math.sin(Math.PI * Math.min(1, u))).addScaledVector(this.side, u > 0.5 ? this.R * 0.4 * Math.sin(a - Math.PI) : 0);
    if (thr && u > 0.55) { const k = Math.min(1, (u - 0.55) / 0.45); const kk = k * k * (3 - 2 * k); thr.handPos?.(v2) ?? v2.copy(thr.pos).setY(thr.pos.y + 0.9); v1.lerp(v2, kk); }
    this.body.vel.copy(v1).sub(this.pos).divideScalar(Math.max(dt, 1e-4));
    this.pos.copy(v1);
    if (u >= 1) {
      if (thr) thr.catchBoomerang?.(this);
      this.dead = true; this._removed = true; this.destroy(); // caught: vanish silently
    }
  }
  afterPhysics(dt) { if ((this.returned&&this.wallHit(dt))||(this.lost&&this.inWater())) this.pop(); }
  onStomp() { this.hurtPlayer(1, 1); this.bouncePlayer(10); }
  onTouch() { this.hurtPlayer(1, 1); }
  onHit(hit) { const k = hit?.kind; if (k === 'fire' || k === 'star' || k === 'explosion' || k === 'pound') this.drop(); }
  pop() { if (this.dying) return; this.fx('debris', this.center(), { count: 5, color: 0xffb347 }); this.sfx('break', { pitch: 1.6, volume: 0.4 }); this.die('poof'); }
  animate(dt) { this.rig.spin.rotation.y += dt * (this.lost ? 6 : 22); }
}

// ---------- ice boulder (lobbed by Frostmaul): shatters on impact with a small splash of damage ----------
export class Iceball extends Projectile {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 0.9, gravity: 25, life: 5, stepHeight: 0.02 }, 6); this.contactDamage = 1; this.spinV = new THREE.Vector3(rnd(-6, 6), rnd(-3, 3), rnd(-6, 6)); }
  think(dt) {
    if(super.think(dt))return;
    if (this.hitsPlayer(0.4)) { this.hurtPlayer(1, 1.2); this.pop(); return; }
    if (Math.random() < dt * 20) this.fx('sparkle', this.center(), { count: 1, color: 0xccf4ff, size: 0.5 });
  }
  afterPhysics(dt) { if (this.t > 0.08 && (this.body.grounded || this.wallHit(dt) || this.body.hitCeiling)) this.pop(); else if (this.inWater()) { this.fx('splash', this.center(), { count: 10 }); this.die('poof'); } }
  pop() {
    if (this.dying) return;
    const c = this.center(); this.fx('debris', c, { count: 14, color: 0xc8f0ff, speed: 5 }); this.fx('poof', c, { count: 8, color: 0xffffff }); this.sfx('break', { pitch: 0.9 }); this.shake(0.15, 120);
    const p = this.plr(); if (!this.returned&&p && p.pos.distanceTo(this.pos) < 1.5 && Math.abs(p.pos.y - this.pos.y) < 1.2) this.hurtPlayer(1, 1);
    this.die('poof');
  }
  onPlayerContact(player, contact) {
    if (this.dying||this.returned) return;
    if (player?.invincible) return this.pop();
    if (contact?.kind === 'stomp') { this.bouncePlayer(11); this.sfx('stomp'); this.die('launch', { from: player }); return; }
    this.hurtPlayer(1, 1.2); this.pop();
  }
  onHit(hit) { if (hit?.kind === 'fire') { this.fx('smoke', this.center(), { count: 6 }); this.sfx('fire', { pitch: 1.5, volume: 0.4 }); this.die('poof'); return; } this.pop(); }
  animate(dt) { this.rig.spin.rotation.x += this.spinV.x * dt; this.rig.spin.rotation.y += this.spinV.y * dt; this.rig.spin.rotation.z += this.spinV.z * dt; }
}

const ProjShell = class extends Shellby {
  constructor(part, ctx) { const v = readVel(part); super(part, ctx, v && Math.hypot(v.x, v.z) > 1 ? 'slide' : 'shell'); if (v && this.mode === 'slide') this.dir.set(v.x, 0, v.z).normalize(); this.quietDeath = true; }
};

const base = { category: 'enemies', hidden: true, scaleMode: 'none' };
export default [
  { ...base, id: 'proj_fireball', label: 'Fireball', description: 'Player blaster shot: bounces along the ground, burns enemies', size: [0.5, 0.5, 0.5], props: {}, buildMesh: (part, kit) => buildFireball(kit), create: (part, ctx) => new Fireball(part, ctx) },
  { ...base, id: 'proj_seed', label: 'Seed', description: 'Spitter seed: flies straight, hurts the player, breaks on walls', size: [0.4, 0.4, 0.4], props: {}, buildMesh: (part, kit) => buildSeed(kit), create: (part, ctx) => new Seed(part, ctx) },
  { ...base, id: 'proj_cannonball', label: 'Cannonball', description: 'Big cannon shot: hurts the player, flattens enemies, stomp it to stop it', size: [1, 1, 1], props: { gravity: { type: 'number', label: 'Gravity', default: 0, min: 0, max: 40, step: 1 }, life: { type: 'number', label: 'Lifetime (s)', default: 8, min: 1, max: 20, step: 1 } }, buildMesh: (part, kit) => buildCannonball(kit), create: (part, ctx) => new Cannonball(part, ctx) },
  { ...base, id: 'proj_spikeseed', label: 'Spike Seed', description: 'Dropped by Nimbo: falls, sprouts into a spiky hazard for a few seconds', size: [0.5, 0.5, 0.5], props: { sprout: { type: 'number', label: 'Sprout time (s)', default: 3, min: 0.5, max: 10, step: 0.5 } }, buildMesh: (part, kit) => buildSpikeSeed(kit), create: (part, ctx) => new SpikeSeed(part, ctx) },
  { ...base, id: 'proj_boomerang', label: 'Boomerang', description: 'Thrown by Rangler: loops out and back. Jump over it!', size: [1, 0.3, 1], props: { range: { type: 'number', label: 'Range', default: 7, min: 2, max: 14, step: 0.5 } }, buildMesh: (part, kit) => buildBoomerang(kit), create: (part, ctx) => new Boomerang(part, ctx) },
  { ...base, id: 'proj_iceball', label: 'Ice Boulder', description: 'Lobbed by Frostmaul: shatters on impact', size: [1, 1, 1], props: {}, buildMesh: (part, kit) => buildIceball(kit), create: (part, ctx) => new Iceball(part, ctx) },
  { ...base, id: 'proj_shell', label: 'Loose Shell', description: 'An empty Shellby shell: kick it! Spawn with vel to send it sliding', size: [1.1, 0.8, 1.1], props: {}, buildMesh: (part, kit) => buildShellby(kit, part), create: (part, ctx) => new ProjShell(part, ctx) },
];
