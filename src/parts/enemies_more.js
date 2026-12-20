import {groundLane} from './clockworkContacts.js';
import {strikeBox} from '../play/contactShape.js';
import {inheritBorrow} from '../play/borrowForms.js';
// Stream C. Second wave of original enemies (behaviours). Models live in enemies_models2.js, projectiles in projectiles.js.
// Poffer (inflating pufferfish), Stackle (totem that loses a block per stomp), Nimbo (cloud rider dropping spike seeds),
// Rangler (boomerang sentry), Gulpcoin (coin mimic), Magnetle (magnet beetle that pulls you), Clanksworth (clockwork
// knight: only its back is weak), Sidesnap (sideways crab that pinches), Frostmaul (4 HP ice golem mini-boss).
import * as THREE from 'three';
import { EnemyBase, fwd, yawOf, num, UP, styleFor, rand, rnd } from './enemies_base.js';
import { Patroller } from './enemies_ai.js';
import { TOTEM_SEG_H, TOTEM_HEAD_H } from './enemies_models2.js';
import { clamp, wrapAngle } from '../core/math.js';

const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const right = (yaw, out = new THREE.Vector3()) => out.set(Math.cos(yaw), 0, -Math.sin(yaw)); // local +X in world
const legSwing = (t, i) => Math.sin(t + (i % 2 ? Math.PI : 0));
const CORE_HOT = new THREE.Color(1, 0.95, 0.45);

function spawn(ctx, type, opts) { try { return ctx.spawn?.(type, opts) || null; } catch (e) { console.error(e); return null; } }

// ============================== 16. Poffer: inflating pufferfish ==============================
export class Poffer extends EnemyBase {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.45, height: 0.9, gravity: 0 });
    this.gravity = 0; this.ignoreWater = true; this.canSwim = true;
    this.range = num(this.props.range, 3.5); this.puffTime = num(this.props.puffTime, 2.5); this.speed = num(this.props.speed, 1.2);
    this.leash = num(this.props.leash, 6);
    this.r0 = this.body.radius; this.h0 = this.body.height; this.inflate = 0; this.cd = 0.6;
    this.cy = this.pos.y + this.h0 / 2; this.glowColor.setHex(0xff5a00); this.setState('calm');
  }
  get puffed() { return this.inflate > 0.3; }
  think(dt) {
    const v = this.body.vel; const d = this.toPlayer(v1); const p = this.plr(); this.cd -= dt;
    let tx = 0, tz = 0;
    if (this.state === 'calm') {
      if (p && d < 9 && d > 1.4 && Math.abs(this.playerDY()) < 4) { tx = v1.x * this.speed; tz = v1.z * this.speed; this.turnToPlayer(3, dt); }
      else { const a = this.t * 0.5; tx = this.home.x + Math.cos(a) * 0.8 - this.pos.x; tz = this.home.z + Math.sin(a) * 0.8 - this.pos.z; if (Math.hypot(tx, tz) > 0.2) this.turnToward(yawOf(tx, tz), 2, dt); }
    } else if (this.state === 'deflate') { tx = -v1.x * 2.5 + Math.sin(this.t * 17) * 2; tz = -v1.z * 2.5 + Math.cos(this.t * 13) * 2; this.yaw += dt * 9; }
    else this.turnToPlayer(2, dt);
    const hx = this.pos.x - this.home.x, hz = this.pos.z - this.home.z, hd = Math.hypot(hx, hz);
    if (hd > this.leash) { tx -= (hx / hd) * 2.5; tz -= (hz / hd) * 2.5; }
    const k = Math.min(1, dt * 3); v.x += (tx - v.x) * k; v.z += (tz - v.z) * k;
    switch (this.state) {
      case 'calm':
        this.inflate = Math.max(0, this.inflate - dt * 3);
        if (p && this.cd <= 0 && d < this.range + this.body.radius && Math.abs(p.pos.y + 0.8 - this.cy) < 2.5) { this.setState('puffing'); this.showAlert(0.5); this.sfx('whoosh', { pitch: 1.8, volume: 0.5 }); }
        break;
      case 'puffing': // telegraph: cheeks swell and it shivers
        this.inflate = Math.min(0.28, this.stateT * 0.6); this.rig.spin.rotation.z = Math.sin(this.t * 60) * 0.08;
        if (this.stateT > 0.45) { this.setState('puffed'); this.rig.spin.rotation.z = 0; this.sfx('spring', { pitch: 0.6 }); this.poke(1.2); this.fx('sparkle', this.center(), { count: 6, color: 0xffd23f }); }
        break;
      case 'puffed':
        this.inflate = Math.min(1, this.inflate + dt * 7);
        if (this.stateT > this.puffTime) { this.setState('deflate'); this.sfx('whoosh', { pitch: 0.6 }); }
        break;
      case 'deflate':
        this.inflate = Math.max(0, this.inflate - dt * 1.8);
        if (rand() < dt * 25) this.fx('smoke', v2.copy(this.center()).addScaledVector(fwd(this.yaw), -0.5 * this.body.radius), { count: 1, size: 0.4 });
        if (this.inflate <= 0) { this.setState('calm'); this.cd = 1.8; }
        break;
    }
    this.setSize();
    const ty = this.cy + Math.sin(this.t * 2) * 0.12 - this.body.height / 2;
    v.y = (ty - this.pos.y) * 5;
  }
  setSize() {
    const k = 1 + 0.75 * this.inflate;
    this.body.radius = this.r0 * k; this.body.height = this.h0 * k;
    this.rig.puff.scale.setScalar(k); this.rig.puff.position.y = 0.45 * k;
    this.rig.spikes.scale.setScalar(0.35 + 0.65 * smooth(this.inflate));
  }
  onStomp(player, ctx) {
    if (this.puffed) { this.hurtPlayer(1, 1); this.bouncePlayer(13); this.poke(-0.6); this.sfx('spring', { pitch: 1.4 }); return; }
    super.onStomp(player, ctx);
  }
  onHit(hit, ctx) {
    if (this.dying || this.dead) return;
    const k = hit?.kind;
    if ((k === 'stomp' || k === 'dive') && this.puffed) { this.hurtPlayer(1); return; }
    if (k === 'pound' && this.puffed) { this.sfx('break', { pitch: 1.6 }); return this.die('poof', hit); }
    super.onHit(hit, ctx);
  }
  animate(dt) {
    const r = this.rig; const sp = this.state === 'deflate' ? 30 : 9;
    r.tail.rotation.y = Math.sin(this.t * sp) * 0.5;
    r.fins.forEach((f, i) => { f.rotation.y = (i ? -1 : 1) * Math.sin(this.t * sp * 1.3) * 0.5; });
    r.lips.scale.setScalar(this.state === 'deflate' ? 1.4 : 1 + Math.sin(this.t * 4) * 0.1);
    r.eyes.scale.setScalar(1 - 0.2 * this.inflate);
    this.eyeAnim(r.eyes);
  }
}

// ============================== 17. Stackle: totem that loses a block per stomp ==============================
export class Stackle extends EnemyBase {
  constructor(part, ctx) {
    const n = Math.max(0, Math.min(5, Math.round(num(part?.props?.segments, 3))));
    super(part, ctx, { radius: 0.5, height: n * TOTEM_SEG_H + TOTEM_HEAD_H, gravity: 34 });
    this.n = n; this.n0 = Math.max(1, n); this.range = num(this.props.range, 9); this.hopPow = num(this.props.hop, 5.5);
    this.hopT = rnd(0.6, 1.2); this.wasGrounded = true; this.flying = []; this.headY = n * TOTEM_SEG_H;
  }
  think(dt) {
    if (!this.body.grounded) return;
    this.stopH(dt, 30); this.hopT -= dt;
    const d = this.toPlayer(v1); const near = d < this.range && Math.abs(this.playerDY()) < 3;
    if (near) this.turnToPlayer(5, dt);
    if (this.hopT < 0.25) this.sq += (0.8 - this.sq) * Math.min(1, dt * 12); // crouch before the hop
    if (this.hopT <= 0) {
      const angry = 1 - this.n / this.n0; // fewer blocks = faster, bouncier
      this.hopT = Math.max(0.35, 1.1 - angry * 0.6) * rnd(0.85, 1.15);
      let dir;
      if (near) dir = v1.clone();
      else { const back = v2.copy(this.home).sub(this.pos).setY(0); dir = back.length() > 2.5 ? back.normalize().clone() : new THREE.Vector3(Math.sin(this.yaw + rnd(-1, 1)), 0, Math.cos(this.yaw + rnd(-1, 1))); this.turnToward(yawOf(dir.x, dir.z), 20, 1); }
      const h = near ? Math.min(2.4 + angry * 2.2, d * 1.4) : 1.2;
      if (this.ledgeAheadDir(dir, h * 0.5 + 0.3)) dir.set(0, 0, 0);
      this.body.vel.set(dir.x * h, this.hopPow + angry * 1.5, dir.z * h); this.body.grounded = false; this.poke(1.2);
      this.sfx('jump', { pitch: 0.6 + angry * 0.6, volume: 0.4 });
    }
  }
  ledgeAheadDir(dir, dist) {
    const w = this.ctx.world; if (!w?.groundAt || (Math.abs(dir.x) + Math.abs(dir.z) < 0.01)) return false;
    try { return !w.groundAt(this.pos.x + dir.x * (this.body.radius + dist), this.pos.z + dir.z * (this.body.radius + dist), this.pos.y + 0.6, 1.6); } catch (e) { return false; }
  }
  afterPhysics() {
    if (this.body.grounded && !this.wasGrounded) { this.poke(-1.2); this.fx('dust', this.pos, { count: 5, speed: 2 }); this.sfx('land', { pitch: 0.7, volume: 0.5 }); }
    this.wasGrounded = this.body.grounded;
  }
  knockSegment(from, count = 1) {
    for (let k = 0; k < count && this.n > 0; k++) {
      const seg = this.rig.segs.pop(); this.n--;
      const root = this.ctx.root || this.ctx.scene;
      if (seg && root) {
        root.attach(seg); this.extras.push(seg);
        let dir = from ? v2.copy(this.pos).sub(from.pos ?? from).setY(0) : v2.set(0, 0, 0);
        if (dir.lengthSq() < 0.01) dir.copy(fwd(this.yaw + Math.PI)); dir.normalize();
        dir.applyAxisAngle(UP, rnd(-0.5, 0.5));
        this.flying.push({ obj: seg, vel: dir.multiplyScalar(9).setY(5 + k * 2).clone(), spin: new THREE.Vector3(rnd(-8, 8), rnd(-6, 6), rnd(-8, 8)), t: 0 });
      }
    }
    this.body.height = (this.n * TOTEM_SEG_H + TOTEM_HEAD_H) * this.sc;
    this.invuln = 0.3; this.poke(-1.4); this.sfx('kick', { pitch: 1.1 }); this.fx('debris', this.center(), { count: 6, color: 0xc98a4b });
    this.fx('star', v3.copy(this.pos).setY(this.pos.y + this.body.height), { count: 4 });
  }
  onStomp(player, ctx) {
    if (this.n > 0) { if (this.invuln > 0) { this.bouncePlayer(11); return; } this.bouncePlayer(12); this.knockSegment(player, player.isPounding ? 2 : 1); return; }
    super.onStomp(player, ctx);
  }
  onHit(hit, ctx) {
    if (this.dying || this.dead) return;
    const k = hit?.kind;
    if (this.n > 0 && (k === 'stomp' || k === 'pound' || k === 'fire' || k === 'dive') && this.invuln <= 0) { this.knockSegment(hit.from, k === 'pound' ? 2 : 1); return; }
    if (this.n > 0 && this.invuln > 0 && (k === 'stomp' || k === 'pound' || k === 'fire' || k === 'dive')) return;
    super.onHit(hit, ctx);
  }
  update(dt, ctx) {
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i]; f.t += dt; f.vel.y -= 30 * dt; f.obj.position.addScaledVector(f.vel, dt);
      f.obj.rotation.x += f.spin.x * dt; f.obj.rotation.y += f.spin.y * dt; f.obj.rotation.z += f.spin.z * dt;
      if (f.t > 0.9) { this.fx('poof', f.obj.position, { count: 8 }); f.obj.parent?.remove(f.obj); const xi = this.extras.indexOf(f.obj); if (xi >= 0) this.extras.splice(xi, 1); f.obj.traverse((m) => { if (m.isMesh) m.geometry?.dispose?.(); }); this.flying.splice(i, 1); }
    }
    super.update(dt, ctx);
  }
  animate(dt) {
    const r = this.rig; const target = this.n * TOTEM_SEG_H;
    this.headY += (target - this.headY) * Math.min(1, dt * 14); r.head.position.y = this.headY;
    r.segs.forEach((s, i) => { s.position.x = Math.sin(this.t * 3 + i * 1.3) * 0.02; s.rotation.y = Math.sin(this.t * 2 + i) * 0.06; });
    r.crown.rotation.z = Math.sin(this.t * 4) * 0.08;
    if (r.alert) r.alert.position.y = this.headY + TOTEM_HEAD_H + 0.45;
    this.eyeAnim(r.eyes);
  }
}

// ============================== 18. Nimbo: cloud rider that drops spiky seeds ==============================
export class Nimbo extends EnemyBase {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.85, height: 1.6, gravity: 0 });
    this.gravity = 0; this.ignoreWater = true; this.stompWindow = 0.35;
    this.range = num(this.props.range, 12); this.speed = num(this.props.speed, 3.2); this.interval = Math.max(0.8, num(this.props.interval, 2.4));
    this.dropT = this.interval; this.target = new THREE.Vector3(); this.telegraphing = false;
    this._bellyMats = []; this.rig.belly.traverse((o) => { if (o.isMesh) this._bellyMats.push(o.material); });
    this._c0 = new THREE.Color(0x9aa6c8); this._c1 = new THREE.Color(0x3a3f5a);
  }
  think(dt) {
    const v = this.body.vel; const p = this.plr(); const d = this.toPlayer(v1);
    const engaged = p && d < this.range && p.pos.y < this.pos.y + 0.5 && p.pos.y > this.pos.y - 14;
    if (engaged) {
      this.target.set(p.pos.x + (p.vel?.x ?? 0) * 0.35, 0, p.pos.z + (p.vel?.z ?? 0) * 0.35);
      const lx = this.target.x - this.home.x, lz = this.target.z - this.home.z, ll = Math.hypot(lx, lz), lim = this.range * 1.2;
      if (ll > lim) { this.target.x = this.home.x + (lx / ll) * lim; this.target.z = this.home.z + (lz / ll) * lim; }
    } else { const a = this.t * 0.4; this.target.set(this.home.x + Math.cos(a) * 2, 0, this.home.z + Math.sin(a) * 2); }
    let dx = (this.target.x - this.pos.x) * 1.6, dz = (this.target.z - this.pos.z) * 1.6; const l = Math.hypot(dx, dz), sp = this.telegraphing ? this.speed * 0.5 : this.speed;
    if (l > sp) { dx *= sp / l; dz *= sp / l; }
    const k = Math.min(1, dt * 2.5); v.x += (dx - v.x) * k; v.z += (dz - v.z) * k;
    v.y = (this.home.y + Math.sin(this.t * 1.3) * 0.15 - this.pos.y) * 3;
    if (engaged) this.turnToPlayer(3, dt); else if (Math.hypot(v.x, v.z) > 0.3) this.turnToward(yawOf(v.x, v.z), 2, dt);
    this.dropT -= dt * (engaged ? 1 : 0.0);
    if (!engaged) this.dropT = Math.max(this.dropT, 0.9);
    const tele = 0.75;
    this.telegraphing = engaged && this.dropT < tele;
    if (this.telegraphing && !this._rumbled) { this._rumbled = true; this.sfx('whoosh', { pitch: 0.4, volume: 0.6 }); this.fx('sparkle', v2.copy(this.pos).setY(this.pos.y + 0.2), { count: 3, color: 0xfff27a }); }
    if (this.dropT <= 0) { this.drop(); this.dropT = this.interval; this._rumbled = false; }
  }
  drop() {
    const v = this.body.vel;
    const e = spawn(this.ctx, 'proj_spikeseed', { pos: [this.pos.x, this.pos.y + 0.05, this.pos.z], yaw: 0, vel: [v.x * 0.3, -1.5, v.z * 0.3] });
    if (e) e.owner = this;
    this.poke(-0.6); this.sfx('shoot', { pitch: 0.8, volume: 0.6 }); this.fx('dust', this.pos, { count: 4, color: 0xdde4ff });
  }
  animate(dt) {
    const r = this.rig; const tk = this.telegraphing ? 1 - Math.max(0, this.dropT) / 0.75 : 0;
    for (const m of this._bellyMats) m.color.copy(this._c0).lerp(this._c1, tk);
    r.cloud.position.x = this.telegraphing ? Math.sin(this.t * 50) * 0.04 : 0;
    r.cloud.children.forEach((c, i) => { if (c.isMesh) c.scale.y = 0.82 + Math.sin(this.t * 2 + i) * 0.04; });
    r.sack.rotation.z = -tk * 1.2; r.sack.position.y = 0.12 + tk * 0.15;
    r.rider.position.y = 0.82 + Math.abs(Math.sin(this.t * 3)) * 0.04;
    r.rider.rotation.z = Math.sin(this.t * 1.7) * 0.08;
    this.eyeAnim(r.eyes); this.eyeAnim(r.ceyes, 0.02);
  }
}

// ============================== 19. Rangler: boomerang sentry ==============================
export class Rangler extends EnemyBase {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.45, height: 1.15 });
    this.range = num(this.props.range, 12); this.interval = Math.max(0.8, num(this.props.interval, 2.6)); this.reach = num(this.props.reach, 9);
    this.cd = 1.2; this.boom = null; this.glowColor.setHex(0xffd000); this.setState('idle');
  }
  think(dt) {
    this.stopH(dt, 30);
    const p = this.plr(); const d = this.toPlayer(v1); const inRange = p && d < this.range && Math.abs(this.playerDY()) < 4;
    if (this.boom && (this.boom.alive === false || this.boom.dying)) this.lostBoomerang();
    switch (this.state) {
      case 'idle':
        if (inRange) this.turnToPlayer(4, dt); else this.turnToward(this.homeYaw, 1.5, dt);
        if (!this.boom) this.cd -= dt;
        else if (this.body.grounded && rand() < dt * 1.2) { this.body.vel.y = 4.5; this.poke(0.8); } // excited hop while it waits
        if (inRange && !this.boom && this.cd <= 0) { this.setState('windup'); this.showAlert(0.55); this.sfx('whoosh', { pitch: 1.4, volume: 0.4 }); }
        break;
      case 'windup':
        this.turnToPlayer(6, dt); this.glow = 0.5 * Math.abs(Math.sin(this.stateT * 18));
        if (this.stateT > 0.6) { this.glow = 0; if (p) this.throwIt(d); else this.setState('idle'); }
        break;
      case 'throw': if (this.stateT > 0.35) this.setState('idle'); break;
    }
  }
  handPos(out) { const f = fwd(this.yaw); const rt = right(this.yaw, v3); return out.copy(this.pos).addScaledVector(rt, 0.35 * this.sc).addScaledVector(f, 0.25 * this.sc).setY(this.pos.y + 0.95 * this.sc); }
  throwIt(d) {
    const R = clamp(d + 1.5, 3.5, this.reach);
    const hp = this.handPos(new THREE.Vector3());
    const e = spawn(this.ctx, 'proj_boomerang', { pos: [hp.x, hp.y, hp.z], yaw: (this.yaw * 180) / Math.PI });
    if (e && e.launch) { e.launch(this, fwd(this.yaw).clone(), R); this.boom = e; this.rig.held.visible = false; }
    this.setState('throw'); this.sfx('whoosh', { pitch: 1.1 }); this.poke(0.6);
  }
  lostBoomerang() { this.boom = null; this.rig.held.visible = true; this.cd = this.interval; }
  catchBoomerang() { this.lostBoomerang(); this.sfx('ui', { pitch: 1.6, volume: 0.4 }); this.poke(-0.5); }
  onDeath() { if (this.boom?.drop) this.boom.drop(); this.boom = null; }
  animate(dt) {
    const r = this.rig;
    let ax = 0;
    if (this.state === 'windup') ax = -2.4 * smooth(this.stateT / 0.4) + Math.sin(this.t * 30) * 0.05;
    else if (this.state === 'throw') ax = -2.4 + 3.6 * smooth(this.stateT / 0.12);
    else ax = this.boom ? -0.3 + Math.sin(this.t * 8) * 0.3 : Math.sin(this.t * 2) * 0.1;
    r.arm.rotation.x += (ax - r.arm.rotation.x) * Math.min(1, dt * 20);
    r.held.rotation.z += dt * (this.state === 'windup' ? 14 : 0);
    r.head.rotation.z = this.boom ? Math.sin(this.t * 6) * 0.1 : 0;
    this.eyeAnim(r.eyes);
  }
}

// ============================== 20. Gulpcoin: coin mimic ==============================
export class Gulpcoin extends EnemyBase {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.42, height: 1.0 });
    this.range = num(this.props.range, 2.6); this.coins = Math.round(num(this.props.coins, 3)); this.chaseTime = num(this.props.chase, 4);
    this.spinA = 0; this.hopT = 0.2; this.jaw = 0; this.wasGrounded = true; this.peekT = rnd(2, 4);
    this.setState('coin'); this.applyDisguise(true);
  }
  applyDisguise(on) {
    const r = this.rig; r.eyes.visible = !on; r.teethT.visible = r.teethB.visible = !on; r.tongue.visible = !on; r.feet.forEach((f) => { f.visible = !on; });
  }
  think(dt) {
    const p = this.plr(); const d = this.toPlayer(v1); const dy = this.playerDY();
    switch (this.state) {
      case 'coin':
        this.stopH(dt, 30); this.spinA += dt * 3.2;
        this.peekT -= dt; if (this.peekT <= 0) { this.peekT = rnd(2.5, 4.5); this._peek = 0.18; }
        if (p && d < this.range && Math.abs(dy) < 2.2) this.reveal();
        break;
      case 'reveal':
        this.stopH(dt, 30); this.turnToPlayer(14, dt); this.spinA = 0; this.jaw = Math.min(1, this.stateT * 4);
        if (this.stateT > 0.35) { this.setState('chomp'); this.hopT = 0.05; }
        break;
      case 'chomp':
        if (this.body.grounded) {
          this.stopH(dt, 40); this.turnToPlayer(8, dt); this.hopT -= dt; this.jaw = Math.max(0, this.jaw - dt * 6);
          if (this.hopT <= 0) {
            this.hopT = 0.45; const h = p ? Math.min(4.5, d * 2.2) : 0;
            this.body.vel.set(v1.x * h, 6.5, v1.z * h); this.body.grounded = false; this.jaw = 1; this.poke(1); this.sfx('jump', { pitch: 1.9, volume: 0.4 });
          }
        }
        if ((this.stateT > this.chaseTime && d > 4) || !p || d > 12) this.setState('return');
        break;
      case 'return': {
        this.jaw = 0.2; const bx = this.home.x - this.pos.x, bz = this.home.z - this.pos.z, bd = Math.hypot(bx, bz);
        if (bd < 0.25) { this.stopH(dt, 40); this.setState('coin'); this.applyDisguise(true); this.yaw = this.homeYaw; this.fx('sparkle', this.center(), { count: 6, color: 0xffe27a }); break; }
        this.turnToward(yawOf(bx, bz), 8, dt); this.walk(Math.min(2.5, bd * 3));
        if (p && d < this.range * 0.8) this.reveal();
        break;
      }
    }
  }
  reveal() { if (this.state === 'reveal' || this.state === 'chomp') return; this.setState('reveal'); this.applyDisguise(false); this.showAlert(0.45); this.sfx('coin', { pitch: 0.55 }); this.poke(1.4); this.fx('sparkle', this.center(), { count: 5, color: 0xffe27a }); }
  afterPhysics() {
    if (this.state === 'chomp' && this.body.grounded && !this.wasGrounded) { this.jaw = 0; this.sfx('kick', { pitch: 2, volume: 0.5 }); this.poke(-0.8); }
    this.wasGrounded = this.body.grounded;
  }
  onTouch(player, ctx) {
    if (this.state === 'coin' || this.state === 'return') { this.reveal(); this.jaw = 0; }
    this.hurtPlayer(1); this.sfx('kick', { pitch: 2.2 });
  }
  onStomp(player, ctx) {
    if (this.state === 'coin') { this.reveal(); this.hurtPlayer(1); this.bouncePlayer(9); return; } // it was a trap: chomp from below
    super.onStomp(player, ctx);
  }
  onDeath() {
    const n = Math.max(0, Math.min(8, this.coins));
    for (let i = 0; i < n; i++) { const a = (i / Math.max(1, n)) * Math.PI * 2 + this.yaw; spawn(this.ctx, 'coin', { pos: [this.pos.x + Math.sin(a) * 1.1, this.pos.y + 0.2, this.pos.z + Math.cos(a) * 1.1] }); }
  }
  animate(dt) {
    const r = this.rig; const disguised = this.state === 'coin';
    r.coin.rotation.y = disguised ? this.spinA : r.coin.rotation.y * Math.max(0, 1 - dt * 12);
    r.coin.position.y = 0.5 + (disguised ? Math.sin(this.t * 3) * 0.06 : 0);
    const open = this.jaw * 0.55;
    r.jawTop.rotation.x = -open; r.jawBot.rotation.x = open * 0.4; r.jawTop.position.y = open * 0.12;
    if (this._peek > 0) { this._peek -= dt; r.eyes.visible = this._peek > 0; if (this._peek <= 0) r.eyes.visible = !disguised; }
    r.feet.forEach((f, i) => { f.position.y = 0.04 + (this.state === 'return' ? Math.max(0, legSwing(this.t * 14, i)) * 0.06 : 0); });
    r.shine.visible = disguised;
    if (!disguised) this.eyeAnim(r.eyes);
  }
}

// ============================== 21. Magnetle: magnet beetle that pulls you in ==============================
export class Magnetle extends Patroller {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.5, height: 0.95, speed: 1.2 });
    this.range = num(this.props.range, 8); this.strength = num(this.props.strength, 4.5); this.interval = num(this.props.interval, 3.5); this.pullTime = num(this.props.pullTime, 2.2);
    this.cd = 1.5; this.glowColor.setHex(0xff3bc8);
  }
  think(dt) {
    const p = this.plr(); const d = this.toPlayer(v1); const dy = this.playerDY();
    switch (this.state) {
      case 'patrol':
        this.cd -= dt; this.patrolStep(dt);
        if (p && this.cd <= 0 && d < this.range && Math.abs(dy) < 3) { this.setState('charge'); this.showAlert(0.6); this.sfx('switch', { pitch: 0.7 }); }
        break;
      case 'charge':
        this.stopH(dt, 40); this.turnToPlayer(4, dt); this.glow = 0.3 + 0.5 * Math.abs(Math.sin(this.stateT * 16));
        if (rand() < dt * 20) this.fx('sparkle', v2.copy(this.pos).setY(this.pos.y + 1.1 * this.sc), { count: 1, color: 0xff66cc });
        if (this.stateT > 0.8) { this.setState('pull'); this.sfx('whoosh', { pitch: 0.45, volume: 0.7 }); this.rig.field.visible = true; }
        break;
      case 'pull': {
        this.stopH(dt, 40); this.turnToPlayer(2, dt); this.glow = 0.6;
        if (p && !p.mounted && d < this.range * 1.2 && d > 0.3 && Math.abs(dy) < 4) {
          const f = this.strength * (0.55 + 0.45 * Math.max(0, 1 - d / this.range));
          p.addExternalVelocity?.(v2.set(-v1.x * f, 0, -v1.z * f).clone());
          if (rand() < dt * 8) this.fx('sparkle', v3.copy(p.pos).setY(p.pos.y + 0.9), { count: 1, color: 0xff66cc });
        }
        if (this.stateT > this.pullTime) { this.setState('cool'); this.rig.field.visible = false; this.glow = 0; this.cd = this.interval; this.sfx('switch', { pitch: 1.3, volume: 0.4 }); }
        break;
      }
      case 'cool': this.stopH(dt, 30); if (this.stateT > 0.7) this.setState('patrol'); break;
    }
  }
  animate(dt) {
    const r = this.rig; const active = this.state === 'charge' || this.state === 'pull';
    r.magnet.position.y = 0.72 + (active ? 0.12 + Math.sin(this.t * 40) * 0.015 : Math.sin(this.t * 2) * 0.02);
    r.magnet.rotation.x = active ? -0.2 : 0;
    const moving = Math.min(1, Math.hypot(this.body.vel.x, this.body.vel.z));
    r.legs.forEach((l, i) => { l.rotation.x = Math.sin(this.t * 16 + i * 2.1) * 0.5 * moving; });
    if (r.field.visible) {
      r.field.children.forEach((c) => { const k = 1 - ((this.t * 0.9 + c.userData.k) % 1); const R = 0.6 + k * this.range * 0.85; c.scale.setScalar(R); c.material.opacity = 0.7 * (1 - k) + 0.05; });
    }
    this.eyeAnim(r.eyes);
  }
}

// ============================== 22. Clanksworth: clockwork knight, only weak from behind ==============================
export class Clanksworth extends Patroller {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.5, height: 1.35, speed: 1.3 });
    this.sight = num(this.props.sight, 8); this.turnRate = num(this.props.turnRate, 1.8); this.marchSpeed = num(this.props.speed, 2.3) ;
    this.speed = Math.min(this.speed, 1.3); this.keyA = 0; this.diveable = false; this.stompAssist = true;
  }
  behind(pos) {
    if (!pos) return false; const f = fwd(this.yaw, v3); const dx = pos.x - this.pos.x, dz = pos.z - this.pos.z; const l = Math.hypot(dx, dz) || 1;
    return (f.x * dx + f.z * dz) / l < -0.25;
  }
  think(dt) {
    const p = this.plr(); const d = this.toPlayer(v1); const dy = this.playerDY();
    switch (this.state) {
      case 'patrol':
        this.patrolStep(dt);
        if (p && d < this.sight && Math.abs(dy) < 2.5 && !this.behind(p.pos)) { this.setState('march'); this.showAlert(0.6); this.sfx('switch', { pitch: 0.6 }); }
        break;
      case 'march':
        this.turnToPlayer(this.turnRate, dt);
        if (this.ledgeAhead(0.3)) this.stopH(dt, 40); else this.walk(this.marchSpeed);
        if (!p || d > this.sight * 1.6 || Math.abs(dy) > 4) this.setState('patrol');
        break;
      case 'clang': this.stopH(dt, 30); if (this.stateT > 0.6) this.setState(p && d < this.sight * 1.6 ? 'march' : 'patrol'); break;
    }
  }
  clang(player) {
    this.setState('clang'); this.poke(-0.8); this.sfx('kick', { pitch: 0.55 }); this.sfx('switch', { pitch: 1.8, volume: 0.5 });
    this.fx('sparkle', v2.copy(this.pos).addScaledVector(fwd(this.yaw), 0.5).setY(this.pos.y + 0.8), { count: 8, color: 0xffffff });
    if (player?.vel) { const f = fwd(this.yaw); player.vel.x = f.x * 7; player.vel.z = f.z * 7; }
  }
  onStomp(player, ctx) {
    if (this.behind(player.pos)) { this.bouncePlayer(12); this.onHit({ kind: player.isPounding ? 'pound' : 'stomp', from: player, back: true }, ctx); return; }
    this.bouncePlayer(10); this.clang(player); // helmet: boing, no damage either way
  }
  onTouch(player, ctx) {
    if (this.behind(player.pos)) { if (player.isDiving) { this.onHit({ kind: 'dive', from: player, back: true }, ctx); return; } const f = fwd(this.yaw); if (player.vel && player.vel.x * -f.x + player.vel.z * -f.z < 3) { player.vel.x = -f.x * 3; player.vel.z = -f.z * 3; } return; }
    if (player.isDiving) { this.clang(player); player.vel && (player.vel.y = 6); return; }
    this.hurtPlayer(1, 1.2); this.rig.shield.position.z = 0.6;
  }
  onHit(hit, ctx) {
    if (this.dying || this.dead) return;
    const k = hit?.kind;
    if (k === 'star' || k === 'shell' || k === 'explosion' || k === 'crush') return super.onHit(hit, ctx);
    let back = !!hit?.back;
    if (!back && k === 'fire' && hit.dir) { const f = fwd(this.yaw); back = f.x * hit.dir.x + f.z * hit.dir.z > 0.2; }
    if (!back && (k === 'pound' || k === 'dive' || k === 'stomp')) back = this.behind(hit.from?.pos ?? hit.from);
    if (back) { this.fx('debris', v2.copy(this.pos).addScaledVector(fwd(this.yaw), -0.5).setY(this.pos.y + 0.7), { count: 8, color: 0xffc61a }); this.sfx('break', { pitch: 1.5 }); return this.die(k === 'fire' ? 'burn' : k === 'stomp' || k === 'pound' ? 'squash' : 'launch', hit); }
    this.clang(null);
  }
  animate(dt) {
    const r = this.rig; const sp = Math.hypot(this.body.vel.x, this.body.vel.z); const m = Math.min(1, sp / 1.5);
    this.keyA += dt * (this.state === 'march' ? 9 : 4); r.key.rotation.z = this.keyA;
    r.legs.forEach((l, i) => { l.rotation.x = legSwing(this.t * 9, i) * 0.45 * m; });
    r.spin.rotation.z = Math.sin(this.t * 9) * 0.05 * m;
    r.helmet.rotation.z = this.state === 'clang' ? Math.sin(this.t * 40) * 0.12 : 0;
    r.plume.rotation.x = Math.sin(this.t * 5) * 0.1 - m * 0.2;
    r.shield.position.z += (0.42 - r.shield.position.z) * Math.min(1, dt * 6);
    r.sword.rotation.x = this.state === 'march' ? -0.5 + Math.sin(this.t * 9) * 0.15 : 0;
    r.eyes.scale.y = this.state === 'march' ? 0.6 : 1;
  }
}

// ============================== 23. Sidesnap: sideways crab with a pinch ==============================
export class Sidesnap extends EnemyBase {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.6, height: 0.8 });
    this.speed = num(this.props.speed, 3); this.patrol = num(this.props.patrol, 3); this.reach = num(this.props.reach, 1.7); this.sight = num(this.props.sight, 7);
    this.side = 1; this.axis = right(this.yaw).clone(); this.hitDone = false; this.claw = 0; this.setState('scuttle');
  }
  ledgeDir(dx, dz, dist = 0.35) {
    const w = this.ctx.world; if (!w?.groundAt || !this.body.grounded) return false;
    const r = this.body.radius + dist;
    try { const g = w.groundAt(this.pos.x + dx * r, this.pos.z + dz * r, this.pos.y + 0.6, 1.1); return !g || !!g.collider?.flags?.hazard; } catch (e) { return false; }
  }
  onCarryYaw(a) { this.axis.applyAxisAngle(UP, a); }
  think(dt) {
    const p = this.plr(); const d = this.toPlayer(v1); const dy = this.playerDY(); const f = fwd(this.yaw); const rt = right(this.yaw, v2);
    const v = this.body.vel;
    switch (this.state) {
      case 'scuttle': {
        const engaged = p && d < this.sight && Math.abs(dy) < 2;
        let sx = 0, fz = 0;
        if (engaged) {
          this.turnToPlayer(2.2, dt);
          const lat = (p.pos.x - this.pos.x) * rt.x + (p.pos.z - this.pos.z) * rt.z;
          sx = clamp(lat * 3, -this.speed, this.speed);
          const fwdD = (p.pos.x - this.pos.x) * f.x + (p.pos.z - this.pos.z) * f.z;
          if (fwdD > this.reach * 0.7) fz = Math.min(1.2, fwdD - this.reach * 0.7);
          if (d < this.reach + 0.25 && Math.abs(lat) < 0.7) { this.setState('raise'); this.showAlert(0.4); this.sfx('kick', { pitch: 2.4, volume: 0.35 }); break; }
        } else {
          const along = (this.pos.x - this.home.x) * this.axis.x + (this.pos.z - this.home.z) * this.axis.z;
          if (this.patrol > 0 && Math.abs(along) > this.patrol && Math.sign(along) === this.side) this.side = -this.side;
          this.turnToward(this.homeYaw, 3, dt);
          sx = this.side * this.speed * 0.6 * ((rt.x * this.axis.x + rt.z * this.axis.z) >= 0 ? 1 : -1);
        }
        let mx = rt.x * sx + f.x * fz, mz = rt.z * sx + f.z * fz; const ml = Math.hypot(mx, mz);
        if (ml > 0.05 && this.ledgeDir(mx / ml, mz / ml)) { mx = mz = 0; if (!engaged) this.side = -this.side; }
        v.x += (mx - v.x) * Math.min(1, dt * 12); v.z += (mz - v.z) * Math.min(1, dt * 12);
        this.claw += (0 - this.claw) * Math.min(1, dt * 8);
        break;
      }
      case 'raise': this.stopH(dt, 40); this.turnToPlayer(3, dt); this.claw = Math.min(1, this.stateT / 0.35); if (this.stateT > 0.5) { this.setState('snap'); this.hitDone = false; this.sfx('kick', { pitch: 1.7 }); } break;
      case 'snap': {
        const lunge = this.stateT < 0.15 && !this.ledgeAhead(0.2) ? 5 : 0; v.x = f.x * lunge; v.z = f.z * lunge; this.claw = -0.6;
        if (!this.hitDone && p) {
          const fx = (p.pos.x - this.pos.x) * f.x + (p.pos.z - this.pos.z) * f.z, lat = Math.abs((p.pos.x - this.pos.x) * rt.x + (p.pos.z - this.pos.z) * rt.z);
          if (fx > -0.2 && fx < this.reach + 0.5 && lat < 1.1 && Math.abs(dy) < 1.0) { this.hitDone = true; this.hurtPlayer(1, 1.1); }
        }
        if (this.stateT > 0.3) this.setState('rest');
        break;
      }
      case 'rest': this.stopH(dt, 40); this.claw += (-0.3 - this.claw) * Math.min(1, dt * 6); if (this.stateT > 0.9) this.setState('scuttle'); break;
    }
  }
  afterPhysics(dt) { if (this.state === 'scuttle' && this.wallHit(dt) && !(this.plr() && this.toPlayer(v1) < this.sight)) this.side = -this.side; }
  animate(dt) {
    const r = this.rig; const sp = Math.hypot(this.body.vel.x, this.body.vel.z); const m = Math.min(1, sp / 1.5);
    r.legs.forEach((l, i) => { l.rotation.z = Math.sin(this.t * 22 + i * 1.7) * 0.35 * m; });
    r.claws.forEach((c, i) => {
      const sx = i ? 1 : -1; const up = Math.max(0, this.claw);
      c.rotation.x = -up * 0.9 + Math.sin(this.t * 3 + i) * 0.05; c.rotation.y = sx * (this.state === 'snap' ? -0.35 : 0);
      c.userData.pin.rotation.x = -(up * 0.8 + (this.state === 'scuttle' ? Math.max(0, Math.sin(this.t * 6 + i * 2)) * 0.4 : 0));
    });
    r.stalks.forEach((s, i) => { s.rotation.z = Math.sin(this.t * 4 + i * 2) * 0.15; s.rotation.x = this.state === 'raise' ? -0.3 : 0; });
    r.spin.rotation.z = Math.sin(this.t * 22) * 0.04 * m;
  }
}

// ============================== 24. Frostmaul: ice golem mini-boss (4 HP) ==============================
export class Frostmaul extends EnemyBase {
  constructor(part, ctx) {
    super(part, ctx, { radius: 1.2, height: 2.9, hp: 4, gravity: 40 });
    this.maxHp = Math.max(1, Math.round(num(this.props.hp, 4))); this.hp = this.maxHp; this.aggro = num(this.props.aggro, 16);
    this.drop = typeof this.props.drop === 'string' ? this.props.drop : 'big_coin';
    this.isBoss = true; this.diveable = false; this.spikes = []; this.next = 'slam'; this.throwsLeft = 0; this.meltHits = 0;
    this.glowColor.setHex(0x33ccff); this.coreGlow = 0; this.stompWindow = 0.55; this.setState('sleep');
    this._coreMats = []; this.rig.core.traverse((o) => { if (o.isMesh) this._coreMats.push({ m: o.material, e: o.material.emissive.clone() }); });
  }
  get phase() { return this.maxHp - this.hp; }
  get vulnerable() { return this.state === 'stuck' || this.state === 'pullFree'; }
  afterPhysics() { this.body.height = (this.vulnerable ? 2.35 : 2.9) * this.sc; }
  think(dt) {
    const p = this.plr(); const d = this.toPlayer(v1); const ph = this.phase;
    switch (this.state) {
      case 'sleep': this.stopH(dt, 30); if (p && d < this.aggro && Math.abs(this.playerDY()) < 8) { this.setState('roar'); this.showAlert(1); } break;
      case 'roar':
        this.stopH(dt, 30); this.turnToPlayer(3, dt);
        if (this.stateT > 0.4 && !this.roared) { this.roared = true; this.sfx('pound', { pitch: 0.45 }); this.shake(0.5, 600); this.poke(1.4); this.fx('debris', this.center(), { count: 10, color: 0xc8f0ff }); try { this.ctx.game?.toast?.('Frostmaul stirs!'); } catch (e) {} }
        if (this.stateT > 1.4) this.setState('walk');
        break;
      case 'walk':
        this.turnToPlayer(2.2, dt); if (this.ledgeAhead(0.6)) this.stopH(dt, 40); else this.walk(1.7 + ph * 0.35);
        if (this.stateT > 1.7 - ph * 0.25) {
          const choice = d > 9 ? 'throw' : this.next; this.next = choice === 'throw' ? 'slam' : 'throw';
          if (choice === 'throw') { this.throwsLeft = 1 + Math.min(2, ph); this.setState('throwWind'); } else { this.setState('slamWind'); this.showAlert(0.6); }
        }
        break;
      case 'throwWind':
        this.stopH(dt, 40); this.turnToPlayer(3.5, dt); this.rig.rock.visible = true;
        this.rig.rock.scale.setScalar(Math.max(0.05, smooth(this.stateT / 0.6)));
        if (this.stateT > 0.85 - ph * 0.1) {
          this.throwRock(); this.throwsLeft--;
          this.setState(this.throwsLeft > 0 ? 'throwWind' : 'recover');
        }
        break;
      case 'slamWind':
        this.stopH(dt, 40); this.turnToPlayer(4, dt); this.glow = 0.3 + 0.4 * Math.abs(Math.sin(this.stateT * 14));
        if (this.stateT > 0.85 - ph * 0.08) this.slam();
        break;
      case 'stuck': this.stopH(dt, 40); this.glow = 0; this.sq += (0.8 - this.sq) * Math.min(1, dt * 10); /* hunched over: head in reach of a plain jump */ if (this.stateT > 2.6 - ph * 0.25) { this.setState('pullFree'); this.sfx('break', { pitch: 0.6 }); this.fx('debris', this.pos, { count: 10, color: 0xc8f0ff }); } break;
      case 'pullFree': this.stopH(dt, 40); if (this.stateT > 0.45) this.setState('walk'); break;
      case 'recover': this.stopH(dt, 30); if (this.stateT > 0.8) this.setState('walk'); break;
      case 'hurt': this.stopH(dt, 8); if (this.stateT > 1.0) { this.rig.dizzy.visible = false; this.setState('walk'); } break;
    }
  }
  throwRock() {
    const p = this.plr(); this.rig.rock.visible = false; this.poke(0.8); this.sfx('whoosh', { pitch: 0.5 });
    const from = v2.copy(this.pos).setY(this.pos.y + 3.1 * this.sc).addScaledVector(fwd(this.yaw), 0.4);
    const tgt = p ? v3.copy(p.pos).addScaledVector(v1.set(p.vel?.x ?? 0, 0, p.vel?.z ?? 0), 0.35) : v3.copy(this.pos).addScaledVector(fwd(this.yaw), 6);
    const T = clamp(from.distanceTo(tgt) / 9, 0.7, 1.3), g = 25;
    const vel = [(tgt.x - from.x) / T, (tgt.y + 0.4 - from.y + 0.5 * g * T * T) / T, (tgt.z - from.z) / T];
    const e = spawn(this.ctx, 'proj_iceball', { pos: [from.x, from.y - 0.5, from.z], yaw: (this.yaw * 180) / Math.PI, vel });
    if (e) e.owner = this;
  }
  slam() {
    this.setState('stuck'); this.poke(-2); this.shake(0.7, 450); this.sfx('pound', { pitch: 0.5 }); this.sfx('break', { pitch: 0.8 });
    this.fx('debris', v2.copy(this.pos).addScaledVector(fwd(this.yaw), 1.4), { count: 14, color: 0xc8f0ff, speed: 5 }); this.fx('ring', this.pos, { size: 2.5 });
    const ph = this.phase; const fans = ph >= 2 ? [-0.45, 0, 0.45] : ph >= 1 ? [-0.25, 0.25] : [0];
    for (const a of fans) this.spikeLine(this.yaw + a);
  }
  spikeLine(yaw) {
    const dir = fwd(yaw).clone(); const kit = this.ctx.kit; if (!kit) return;
    for (let i = 0; i < 9; i++) {
      const x = this.pos.x + dir.x * (1.6 + i * 1.15), z = this.pos.z + dir.z * (1.6 + i * 1.15);
      let g = null; try { g = this.ctx.world.groundAt(x, z, this.pos.y + 2, 4); } catch (e) {}
      if (!g) break;
      const grp = new THREE.Group(); grp.position.set(x, g.y + 0.02, z);
      const warn = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.6, 20), new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.0, depthWrite: false, side: THREE.DoubleSide })); warn.rotation.x = -Math.PI / 2; warn.userData.ownMat = true;
      const spike = new THREE.Group(); spike.scale.set(1, 0.01, 1);
      const c1 = kit.mesh(new THREE.ConeGeometry(0.42, 1.5, 6).translate(0, 0.75, 0), 0xc8f0ff, { emissive: 0x2a6a9a });
      const c2 = kit.mesh(new THREE.ConeGeometry(0.22, 0.9, 5).translate(0.3, 0.45, -0.1), 0xe8fbff, { emissive: 0x2a6a9a }); c2.rotation.z = -0.3;
      spike.add(c1, c2); grp.add(warn, spike); this.addFx(grp);
      this.spikes.push({ grp, warn, spike, x, z, y: g.y, t: -i * 0.09, hit: false, popped: false });
    }
  }
  updateSpikes(dt) {
    const p = this.plr();
    for (let i = this.spikes.length - 1; i >= 0; i--) {
      const s = this.spikes[i]; s.t += dt;
      if (s.t < 0) continue;
      const W = 0.45; // warning time
      if (s.t < W) { s.warn.material.opacity = 0.25 + 0.5 * Math.abs(Math.sin(s.t * 20)); continue; }
      const u = s.t - W;
      if (!s.popped) { s.popped = true; s.warn.visible = false; this.fx('debris', v2.set(s.x, s.y + 0.3, s.z), { count: 4, color: 0xc8f0ff }); if (i % 3 === 0) this.sfx('break', { pitch: 1.4, volume: 0.35 }); }
      const up = u < 0.1 ? u / 0.1 : u < 0.8 ? 1 : Math.max(0.01, 1 - (u - 0.8) / 0.25);
      s.spike.scale.set(1, Math.max(0.01, up), 1);
      if (p && !s.hit && up > 0.5 && !p.invincible) { const dd = Math.hypot(p.pos.x - s.x, p.pos.z - s.z); if (dd < 0.75 + (p.radius ?? 0.4) * 0.5 && p.pos.y < s.y + 1.3 * up && p.pos.y > s.y - 0.5) { s.hit = true; this.hurtPlayer(1, 1.2, v2.set(s.x, s.y, s.z)); } }
      if (u > 1.05) { this.removeFx(s.grp); this.spikes.splice(i, 1); }
    }
  }
  update(dt, ctx) { this.updateSpikes(dt); super.update(dt, ctx); }
  damage(hit) {
    if (this.invuln > 0 || this.dying || this.dead) return false;
    this.hp -= 1; this.invuln = 1.3; this.hurtFlash(0.9, 0xffffff); this.poke(-2); this.shake(0.5, 300); this.sfx('break', { pitch: 0.7 }); this.sfx('hurt', { pitch: 0.5 });
    const pip = this.rig.pipList?.[this.hp]; if (pip) { pip.visible = false; this.fx('sparkle', v2.copy(this.pos).setY(this.pos.y + 3.55), { count: 8, color: 0x7ff3ff }); }
    this.fx('debris', this.center(), { count: 12, color: 0xc8f0ff, speed: 5 });
    if (this.hp <= 0) { this.die('boss', hit); return true; }
    this.setState('hurt'); this.rig.dizzy.visible = true; this.rig.rock.visible = false;
    const from = hit?.from?.pos?.isVector3 ? hit.from.pos : this.pos; const away = v1.copy(this.pos).sub(from).setY(0); if (away.lengthSq() < 0.01) fwd(this.yaw + Math.PI, away); away.normalize();
    this.body.vel.set(away.x * 3, 6, away.z * 3);
    return true;
  }
  onStomp(player) {
    if (this.vulnerable && this.invuln <= 0) { this.bouncePlayer(15); this.damage({ kind: 'stomp', from: player }); return; }
    this.bouncePlayer(12); this.poke(-0.6); this.sfx('kick', { pitch: 0.45 }); this.fx('sparkle', v2.copy(this.pos).setY(this.pos.y + 3), { count: 4, color: 0xffffff });
    if (player?.vel) { const a = v1.copy(player.pos).sub(this.pos).setY(0); if (a.lengthSq() < 0.01) fwd(this.yaw, a); a.normalize(); player.vel.x = a.x * 6; player.vel.z = a.z * 6; }
  }
  onTouch() { if (this.state === 'sleep') this.setState('roar'); this.hurtPlayer(1, 1.5); }
  onHit(hit) {
    if (this.dying || this.dead) return;
    const k = hit?.kind;
    if (k === 'fire') { this.meltHits++; this.hurtFlash(0.15, 0xff8800); this.poke(-0.3); this.fx('smoke', this.center(), { count: 3 }); if (this.meltHits % 3 === 0) this.damage(hit); return; }
    if (k === 'dive') { this.hurtPlayer(1, 1.5); return; }
    if ((k === 'pound' || k === 'stomp') && !this.vulnerable) return;
    this.damage(hit);
  }
  onDeath() {
    this.shake(1, 900); this.rig.pips.visible = false; this.rig.dizzy.visible = true;
    for (const s of this.spikes) this.removeFx(s.grp); this.spikes = [];
    try { this.ctx.game?.toast?.('Frostmaul shatters!'); } catch (e) {}
  }
  updateDeath(dt) {
    const d = this.dying; if (d.style !== 'boss') return super.updateDeath(dt);
    d.t += dt; d.puffT = (d.puffT ?? 0) - dt;
    this.rig.spin.rotation.z = Math.sin(d.t * 26) * 0.08; this.flash = 0.2; this.flashColor.setHex(Math.sin(d.t * 30) > 0 ? 0xffffff : 0x66ddff);
    if (d.puffT <= 0) { d.puffT = 0.15; this.fx('debris', v2.copy(this.pos).add(v1.set(rnd(-1.2, 1.2), rnd(0.4, 2.8), rnd(-1.2, 1.2))), { count: 6, color: 0xc8f0ff, speed: 4 }); this.sfx('break', { pitch: rnd(0.7, 1.3), volume: 0.5 }); }
    const k = Math.max(0.02, 1 - Math.max(0, d.t - 1.0) / 0.5); this.rig.base.scale.set(k, k * (1 + Math.sin(d.t * 25) * 0.04), k);
    if (d.t > 1.5) {
      this.fx('confetti', this.center(), { count: 40, speed: 8 }); this.fx('poof', this.center(), { count: 20, color: 0xffffff }); this.sfx('star');
      const drop = this.drop;
      if (drop && drop !== 'none') spawn(this.ctx, drop, { pos: [this.pos.x, this.pos.y + 0.5, this.pos.z], yaw: 0 });
      this.finishDeath();
    }
  }
  animate(dt) {
    const r = this.rig; const sp = Math.hypot(this.body.vel.x, this.body.vel.z); const m = Math.min(1, sp / 1.5);
    r.feet.forEach((f, i) => { f.position.y = Math.max(0, legSwing(this.t * 5, i)) * 0.25 * m; f.position.z = 0.1 + legSwing(this.t * 5, i) * 0.25 * m; });
    const st = this.state; let armX = legSwing(this.t * 5, 1) * 0.3 * m, armZ = 0.08;
    if (st === 'throwWind') { armX = -2.9; armZ = 0.35; } else if (st === 'slamWind') { armX = -2.7 - Math.sin(this.t * 30) * 0.05; armZ = 0.15; }
    else if (st === 'stuck') { armX = -0.9; armZ = 0.15; } else if (st === 'roar') { armX = -1.2; armZ = 0.9; }
    r.arms.forEach((a, i) => { const sx = i ? -1 : 1; a.rotation.x += (armX - a.rotation.x) * Math.min(1, dt * (st === 'stuck' ? 30 : 10)); a.rotation.z += (sx * armZ - a.rotation.z) * Math.min(1, dt * 10); });
    r.spin.rotation.x = st === 'stuck' ? 0.35 : st === 'slamWind' ? -0.12 : 0;
    r.spin.rotation.z = Math.sin(this.t * 5) * 0.03 * m;
    r.head.rotation.y = st === 'sleep' ? 0 : Math.sin(this.t * 0.9) * 0.15;
    // the core glows and spins while the golem is stuck = the stomp window
    this.coreGlow += ((this.vulnerable ? 1 : 0) - this.coreGlow) * Math.min(1, dt * 8);
    r.core.rotation.y += dt * (1 + this.coreGlow * 5); r.core.position.y = 0.72 + this.coreGlow * 0.15 + Math.sin(this.t * 6) * 0.03 * this.coreGlow;
    const pulse = this.coreGlow * (0.6 + 0.4 * Math.sin(this.t * 12));
    for (const c of this._coreMats) c.m.emissive.copy(c.e).lerp(CORE_HOT, pulse);
    r.pips.rotation.y += dt * 2;
    if (st === 'sleep') { r.eyes.scale.y = 0.15; if (rand() < dt * 0.6) this.fx('sparkle', v2.copy(this.pos).setY(this.pos.y + 3), { count: 1, color: 0xccf4ff }); } else r.eyes.scale.y = 1;
    if (this.invuln > 0) this.object3D.visible = Math.sin(this.invuln * 30) > -0.3; else this.object3D.visible = true;
  }
}

// =====================================================================================================================
// V1-10. Clockwork obstacle-course enemies (docs/design/mech_combat.md part C, designs 1-16). Original designs.
// They never chase and never roll dice: every position is a pure function of the clock T = ctx.time (+ phase) and the level
// geometry, so each attempt plays out the same (dev/qa/v1_ai.determinism.mjs). Touch contract (def.touch, shown in the
// description): S stompable, B bounce pad (not defeated), P platform, H harmful, X cannot be defeated.
// Shared props: phase, warn, sync/beats, bounce, respawn/respawnTime, combat (weapons only work when on). Rules: they accept
// motionStart / motionStop / motionReverse (the clock), fire ctx.events 'clockworkCycle' each cycle.
// The part list is CLOCKWORK_DEFS (exported; listed by src/parts/volumes.js so meadow picks them up).
// =====================================================================================================================
import * as Mdl from './enemies_models.js';
import { Entity } from '../play/Entity.js';
import { box as boxCollider } from '../collision/shapes.js';
import { partGroups } from '../core/LevelStore.js';
import { Clock, levelBpm, bounceVy, walkableExtent, buildTimeline, evalTimeline, evalHop, pingpong } from '../systems/behaviors.js';
import { makePath } from '../motion/Path.js';
import { angleApproach } from './enemies_base.js';

const TAU = Math.PI * 2;
const cwv = new THREE.Vector3(), cwv2 = new THREE.Vector3();
const cwMod = (a, n) => (n > 0 ? ((a % n) + n) % n : 0);
const LOCAL = (yaw, lx, lz) => [lx * Math.cos(yaw) + lz * Math.sin(yaw), -lx * Math.sin(yaw) + lz * Math.cos(yaw)]; // part-local -> world offset
const INSTANT_HITS = new Set(['stomp', 'pound', 'star', 'crush', 'explosion', 'shell']);

// ------------------------------------------------------------------ base class
export class Clockwork extends EnemyBase {
  constructor(part, ctx, opts = {}) {
    super(part, ctx, { gravity: 0, ...opts, noAI: true });
    this.gravity = 0; this.noPhysics = true; this.isClockwork = true; this.noSeparate = true;
    const pp = this.props;
    this.warnT = clamp(num(pp.warn, 0.4), 0, 1.5);
    this.bounceH = Math.max(0.5, num(pp.bounce, opts.bounce ?? 3));
    this.combat = pp.combat === true;
    this.respawnMode = pp.respawn === 'seconds' ? 'seconds' : 'never'; this.respawnTime = Math.max(0.5, num(pp.respawnTime, 5));
    this.phase = num(pp.phase, 0);
    this.clock = new Clock(ctx, 0, 0);
    this._cycleLen = null; this._lastCycle = null; this._placed = false; this._ready = false;
    this._saved = null;
  }
  // seconds per cycle; subclasses override. With sync 'beat' every period prop is a number of beats instead (see period()).
  cycleLen() { return 1; }
  period(sec, beatsDefault = 4) { return this.props.sync === 'beat' ? Math.max(0.25, num(this.props.beats, beatsDefault)) * 60 / levelBpm(this.ctx) : sec; }
  init() {}
  clockNow() { return this.ctrl?.clock ? this.ctrl.clock.now() : this.clock.now(); }
  T() {
    if (this._cycleLen == null) { this._cycleLen = Math.max(1e-3, this.cycleLen()); this.clock.T0 = this.phase * this._cycleLen; }
    return this.clockNow();
  }
  groundY(x, z, ref, up = 0.7, down = 1.6) {
    const w = this.ctx.world; if (!w?.groundAt) return null;
    try { const g = w.groundAt(x, z, ref + up, up + down, {ignore:this}); return g ? g.y : null; } catch (e) { return null; }
  }
  // kinematic placement (+ derived velocity so animation, riders and contacts see the motion)
  place(x, y, z, yaw, dt, o = {}) {
    const b = this.body, px = this.pos.x, py = this.pos.y, pz = this.pos.z;
    this.pos.set(x, y, z);
    const jump = o.snap || !this._placed || (x - px) ** 2 + (y - py) ** 2 + (z - pz) ** 2 > 4, inv = dt > 0 ? 1 / dt : 0;
    if (jump) b.vel.set(0, 0, 0); else b.vel.set((x - px) * inv, (y - py) * inv, (z - pz) * inv);
    b.grounded = !o.air;
    if (yaw != null && Number.isFinite(yaw)) this.yaw = jump || o.turnRate === Infinity ? yaw : angleApproach(this.yaw, yaw, (o.turnRate ?? 11) * dt);
    this._placed = true;
  }
  think(dt) {
    if (!this._ready) { this._ready = true; this.saveTouch(); this.init(); this.ctx.worldRef?.gravity?.bindRoute(this); }
    const T = this.T(); this.clockStep(T, dt);
    const n = Math.floor(T / (this._cycleLen || 1));
    if (this._lastCycle !== null && n !== this._lastCycle) { try { this.ctx.events?.emit?.('clockworkCycle', { entity: this, cycle: n }); } catch (e) {} }
    this._lastCycle = n;
  }
  clockStep(T, dt) {}
  // telegraph: glow + squash + two rising ticks across the warn window (w = 0..1)
  telegraph(w) {
    if (w > 0) {
      this.glow = Math.max(this.glow * 0.85, 0.5 * w);
      if (!this._tw) { this._tw = 1; this.poke(-0.35); this.sfx('blip', { pitch: 1.1, volume: 0.35 }); }
      else if (this._tw === 1 && w > 0.5) { this._tw = 2; this.poke(-0.25); this.sfx('blip', { pitch: 1.5, volume: 0.35 }); }
    } else if (this._tw) { this._tw = 0; this.glow = 0; }
  }
  bounceUp(h = this.bounceH) { const p = this.ctx.player; try { p?.bounce?.(bounceVy(p, h)); } catch (e) {} }
  // B contract: a springboard that is never defeated by stomps
  springStomp(h = this.bounceH) { this.bounceUp(h); this.poke(-1.1); this.sfx('spring', { pitch: 1.3 }); this.fx('star', this.center(), { count: 3 }); try { this.ctx.events?.emit?.('enemyBounced', { entity: this }); } catch (e) {} }
  // X while stomped: bounce off with a clang, no damage either way
  clangStomp(h = 2.5) { this.bounceUp(h); this.poke(-0.4); this.sfx('kick', { pitch: 0.7 }); this.fx('sparkle', this.center(), { count: 5, color: 0xd8e0ea }); }
  onHit(hit, ctx = this.ctx) {
    if (this.dying || this.dead) return;
    if (!this.combat && !INSTANT_HITS.has(hit?.kind)) { this.sfx('clang'); this.fx('sparkle', null, { count: 4, color: 0xd8e0ea }); this.poke(-0.15); return false; }
    // def.structural (true or a reason string; HOOKS3 w4_champ): structural clockwork yields to a blast like to a power star
    if (this.unkillable && hit?.kind === 'explosion' && this.def?.structural) return super.onHit({ ...hit, kind: 'star' }, ctx);
    if (this.unkillable && hit?.kind !== 'star') { this.sfx('clang'); this.poke(-0.2); return false; }
    return super.onHit(hit, ctx);
  }
  onRuleAction(verb, args) {
    const c = this.ctrl?.clock || this.clock;
    if (verb === 'motionStop') { c.stop(); return true; }
    if (verb === 'motionStart') { c.start(); return true; }
    if (verb === 'motionReverse') { c.reverse(); return true; }
    if (verb === 'setSpeed') { c.setSpeed(args?.value); return true; }
    return false;
  }
  // A launched or hidden machine cannot carry riders. Remember each
  // handle individually, including deliberately disabled trap segments.
  // The first live think() can change that snapshot for its current beat.
  die(style, hit) {
    if (this.dead || this.dying) return;
    if (this.colliders?.length) {
      this._deadDeck = new Map();
      this.colliders.forEach((c, i) => {
        if (c.removed || c.owner !== this) return;
        const was = this.inactive ? this._actCol?.[i] ?? c.enabled : c.enabled;
        this._deadDeck.set(c, was);
        if (this.inactive && this._actCol) this._actCol[i] = false;
        c.enabled = false;
      });
    }
    super.die(style, hit);
  }
  // respawn: 'seconds' keeps the entity, hides it, and brings it back (in its clock slot) after respawnTime
  finishDeath() {
    if (this.respawnMode !== 'seconds' || this._removed) return super.finishDeath();
    this.fx('poof', this.center(), { count: 12 });
    this._respawnLeft = this.respawnTime; this.object3D.visible = false; this.noContact = true;
    this.onRespawnHide?.();
  }
  update(dt, ctx = this.ctx) {
    if (this._respawnLeft > 0) {
      this._respawnLeft -= dt;
      if (this._respawnLeft <= 0) this.revive();
      return;
    }
    super.update(dt, ctx);
  }
  revive() {
    this._respawnLeft = 0; this.dying = null; this.dead = false; this.noContact = this._baseNoContact ?? false;
    this.stompable = this._saved?.stompable ?? true; this.contactDamage = this._saved?.contactDamage ?? 1; this.hp = this._saved?.hp ?? 1;
    this.rig.base.scale.set(1, 1, 1); this.rig.spin.rotation.set(0, 0, 0); this.object3D.visible = true; this._placed = false;
    if (this._deadDeck) {
      for (const [c, was] of this._deadDeck) if (!c.removed && c.owner === this) c.enabled = was;
      this._deadDeck = null;
    }
    this.think(0); this.fx('poof', this.center(), { count: 10 }); this.sfx('pop', { pitch: 1.3, volume: 0.5 });
    this.onRevive?.();
  }
  saveTouch() { this._saved = { stompable: this.stompable, contactDamage: this.contactDamage, hp: this.hp }; this._baseNoContact = this.noContact; }
  // front-only harm: true when the player is in front of the enemy (dot > cos limit)
  playerInFront(limit = -0.1) {
    const p = this.plr() || this.ctx.player; if (!p?.pos) return false;
    const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, d = Math.hypot(dx, dz) || 1;
    return (Math.sin(this.yaw) * dx + Math.cos(this.yaw) * dz) / d > limit;
  }
  gentlePush(player, k = 4) { // harmless contact: nudge the player out of the body
    if (player.grounded && (player.groundCollider || player.body?.groundCollider)?.owner === this) return;
    const normal = cwv2.set(0, 1, 0), frame = this.ctx.worldRef?.gravity?.inFrame;
    if (player.gravityFrame) normal.applyQuaternion(player.gravityFrame.q);
    if (frame) normal.applyQuaternion(frame.inv);
    const dir = cwv.subVectors(player.pos, this.pos).projectOnPlane(normal).normalize();
    if (player.vel) player.vel.addScaledVector(dir, k * 0.1);
  }
}

// Non-actor controller for multi-body clockwork (Conga, Carousel Moths, Rollstone Chute): owns the clock, spawns members.
export class ClockworkRig extends Entity {
  constructor(part, ctx, opts = {}) {
    super(part, ctx, opts);
    this.props = part.props || {}; this.noSlow = true; this.alwaysActive = true; this.members = [];
    this.clock = new Clock(ctx, 0, 0); this.phase = num(this.props.phase, 0); this._spawned = false;
    this.groups = partGroups(part);
  }
  spawnMember(type, pos, yaw, extraIn = {}) {
    const { scale, ...extra } = extraIn; const props = { ...extra }; if (this.groups.length) props.$group = this.groups.length === 1 ? this.groups[0] : [...this.groups];
    for (const k of ['warn', 'bounce', 'respawn', 'respawnTime', 'combat', 'sync', 'beats']) if (this.props[k] !== undefined && props[k] === undefined) props[k] = this.props[k];
    const e = spawn(this.ctx, type, { pos: [pos.x, pos.y, pos.z], yawRad: yaw, props:inheritBorrow(this.part,props), scale });
    if (e) { e.ctrl = this; this.members.push(e); }
    return e;
  }
  // the controller itself is not an enemy: keep it out of its group's counts so "defeat all" rules see only the members
  _leaveGroups() { const G = this.ctx.rules?.groups; if (!G?.remove) return; for (const g of this.groups) { try { G.remove(this, g); } catch (e) {} } }
  update(dt) { if (!this._spawned) { this._spawned = true; try { this.spawnAll(); } catch (e) { console.error('[clockwork]', e); } this._leaveGroups(); } this.tick?.(dt); }
  spawnAll() {}
  live() { return this.members.filter((m) => m && m.alive !== false && !m.dead && !m._removed); }
  onActiveChange(on) { for (const m of this.members) if (m && m.alive !== false) { try { m.setActive?.(on, { fx: true }); } catch (e) {} } }
  onRuleAction(verb, args) {
    const c = this.clock;
    if (verb === 'motionStop') { c.stop(); return true; }
    if (verb === 'motionStart') { c.start(); return true; }
    if (verb === 'motionReverse') { c.reverse(); return true; }
    if (verb === 'setSpeed') { c.setSpeed(args?.value); return true; }
    return false;
  }
  dispose() { this.members.length = 0; }
}

// route shapes shared by Conga / Rollstone Chute / formation (part-local metres, then rotated by the part yaw)
export function routeLocalPts(pp) {
  const shape = pp.shape || 'line';
  if (shape === 'loop') { const w = Math.max(0.5, num(pp.width, 6)) / 2, d = Math.max(0.5, num(pp.depth, 4)) / 2; return { pts: [[-w, 0, -d], [-w, 0, d], [w, 0, d], [w, 0, -d]], closed: true }; }
  if (shape === 'circle') { const R = Math.max(0.5, num(pp.radius, 3)), n = 40, pts = []; for (let i = 0; i < n; i++) { const a = (i / n) * TAU; pts.push([Math.sin(a) * R, 0, -Math.cos(a) * R + 0]); } return { pts, closed: true }; }
  return { pts: [[0, 0, 0], [0, 0, Math.max(0.5, num(pp.length, 10))]], closed: false };
}
export function routePath(ctx, part, pos, yaw) {
  const pp = part.props || {};
  if (pp.shape === 'track' && pp.track) {
    for (const e of ctx.world?.entities || []) {
      if (e?.part?.type !== 'path_track' || (e.part.props?.name ?? e.name) !== pp.track) continue;
      if (e.path?.at) return e.path;
      const tp = e.part.props?.pts; if (Array.isArray(tp) && tp.length > 1) return makePath({ pts: tp.map((p) => [e.pos.x + (+p[0] || 0), e.pos.y + (+p[1] || 0), e.pos.z + (+p[2] || 0)]), closed: !!e.part.props?.closed, curve: e.part.props?.curve });
    }
  }
  const r = routeLocalPts({ ...pp, shape: pp.shape === 'track' ? 'line' : pp.shape });
  return makePath({ pts: r.pts.map(([x, y, z]) => { const [wx, wz] = LOCAL(yaw, x, z); return [pos.x + wx, pos.y + y, pos.z + wz]; }), closed: r.closed, curve: 'line' });
}

// ------------------------------------------------------------------ editor gizmo helpers (part-local)
function gMat(color) { return new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85, depthTest: false }); }
function gLine(pts, color = 0x7fd3ff, closed = false) {
  const v = pts.map((p) => (p.isVector3 ? p : new THREE.Vector3(p[0], p[1], p[2]))); if (closed && v.length) v.push(v[0].clone());
  return new THREE.Line(new THREE.BufferGeometry().setFromPoints(v), gMat(color));
}
function gTicks(pts, color = 0xffffff, h = 0.25) { const s = []; for (const p of pts) s.push(new THREE.Vector3(p[0], p[1] - h * 0.5, p[2]), new THREE.Vector3(p[0], p[1] + h, p[2])); return new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(s), gMat(color)); }
function gArc(a, b, h, n = 16) { const out = []; for (let i = 0; i <= n; i++) { const u = i / n; out.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u + h * 4 * u * (1 - u), a[2] + (b[2] - a[2]) * u]); } return out; }
function gGroup(...c) { const g = new THREE.Group(); for (const o of c) if (o) g.add(o); return g; }
function gRoute(part, color = 0x7fd3ff) { const r = routeLocalPts(part.props || {}); return gLine(r.pts.map(([x, y, z]) => [x, y + 0.1, z]), color, r.closed); }

// small decal helpers for readable in-world course markings (owned by the enemy: removed on dispose)
function decalDisc(kit, r, color, opacity = 0.5) { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 24).rotateX(-Math.PI / 2), kit?.mat ? kit.mat(color, { transparent: true, opacity, depthWrite: false }) : new THREE.MeshBasicMaterial({ color, transparent: true, opacity })); m.renderOrder = 2; return m; }
function decalStrip(kit, w, len, color, opacity = 0.45) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, len).rotateX(-Math.PI / 2).translate(0, 0, len / 2), kit?.mat ? kit.mat(color, { transparent: true, opacity, depthWrite: false }) : new THREE.MeshBasicMaterial({ color, transparent: true, opacity })); m.renderOrder = 2; return m; }

// ------------------------------------------------------------------ models (original; bottom-centre origin, front +Z)
const { makeRig, ball, cylC, coneC, torusC, at, sc, bigEyes, cheeks, alertMark } = Mdl;
function keyWinder(kit, c = 0xffc94d) { // wind-up key: the clockwork tell every course enemy wears
  const g = new THREE.Group(); g.add(at(cylC(kit, 0.04, 0.04, 0.3, c, 8), 0, 0, -0.15, Math.PI / 2, 0, 0));
  for (const sx of [-1, 1]) g.add(at(sc(torusC(kit, 0.1, 0.035, c, undefined, 16), 1, 1, 0.6), sx * 0.11, 0, -0.32, 0, Math.PI / 2, 0));
  return g;
}
export function buildTrundle(kit) {
  const r = makeRig(kit, 0.9), I = r.inner;
  const shell = at(sc(ball(kit, 0.5, 0x3fb37a), 1, 0.72, 1.1), 0, 0.42, -0.05); I.add(shell);
  I.add(at(kit.box(0.04, 0.02, 1.0, 0x226b45), 0, 0.77, -0.05));
  for (const [x, z] of [[-0.22, -0.2], [0.24, 0.12], [-0.12, 0.25], [0.18, -0.35]]) I.add(at(sc(ball(kit, 0.08, 0xc8f5a0), 1, 0.4, 1), x, 0.74, z));
  const head = new THREE.Group(); head.position.set(0, 0.36, 0.48); I.add(head);
  head.add(sc(ball(kit, 0.25, 0x2b2b3a), 1, 0.9, 0.9));
  const eyes = at(bigEyes(kit, 0.1, 0.11), 0, 0.06, 0.18); head.add(eyes);
  for (const sx of [-1, 1]) head.add(at(cylC(kit, 0.015, 0.015, 0.25, 0x2b2b3a, 6), sx * 0.1, 0.25, 0.05, 0.4, 0, sx * 0.3));
  const legs = []; for (let i = 0; i < 6; i++) { const sx = i % 2 ? 1 : -1, z = -0.25 + Math.floor(i / 2) * 0.25; const l = at(cylC(kit, 0.035, 0.03, 0.26, 0x2b2b3a, 6), sx * 0.42, 0.12, z, 0, 0, sx * 0.7); I.add(l); legs.push(l); }
  const key = keyWinder(kit); key.position.set(0, 0.62, -0.55); I.add(key);
  I.add(alertMark(kit, 1.3));
  Object.assign(r, { eyes, legs, key, head, shell }); r.alert = I.getObjectByName('alert');
  return r.root;
}
export function buildHemcrawler(kit) {
  const r = makeRig(kit, 0.5), I = r.inner; const crawl = new THREE.Group(); r.root.remove(r.base); crawl.add(r.base); r.root.add(crawl); r.crawl = crawl;
  const segs = [];
  for (let i = 0; i < 5; i++) {
    const s = new THREE.Group(); s.position.set(0, 0.2, 0.32 - i * 0.2); I.add(s); segs.push(s);
    s.add(sc(ball(kit, 0.2, i % 2 ? 0x9b6bff : 0xb68cff), 1.25, 0.75, 1));
    s.add(at(coneC(kit, 0.06, 0.24, 0xff8a3d, 8), 0, 0.2, 0));
    for (const sx of [-1, 1]) s.add(at(sc(ball(kit, 0.06, 0xf3e6ff), 1, 0.5, 1), sx * 0.2, -0.13, 0));
  }
  const eyes = at(bigEyes(kit, 0.08, 0.09), 0, 0.3, 0.5); I.add(eyes);
  I.add(at(cheeks(kit, 0.14, 0.04), 0, 0.2, 0.5));
  I.add(alertMark(kit, 0.9)); Object.assign(r, { segs, eyes }); r.alert = I.getObjectByName('alert');
  return r.root;
}
export function buildBoxstep(kit) {
  const r = makeRig(kit, 1.1), I = r.inner;
  const wheel = at(torusC(kit, 0.17, 0.07, 0x2b2b3a, undefined, 20), 0, 0.24, 0, 0, Math.PI / 2, 0); I.add(wheel);
  I.add(at(kit.box(0.08, 0.2, 0.08, 0x8899aa), 0, 0.3, 0));
  const body = at(kit.roundedBox(0.78, 0.66, 0.78, 0.1, 0x2ec4b6), 0, 0.42, 0); I.add(body);
  const screen = at(kit.box(0.56, 0.38, 0.04, 0x15303a, { emissive: 0x0b2730 }), 0, 0.56, 0.39); I.add(screen);
  const eyes = new THREE.Group(); eyes.position.set(0, 0.76, 0.42); I.add(eyes); const pupils = [];
  for (const sx of [-1, 1]) { const e = at(kit.box(0.1, 0.12, 0.02, 0x9fffe8, { emissive: 0x3fcfb0 }), sx * 0.12, -0.06, 0); eyes.add(e); pupils.push(e); }
  eyes.userData.pupils = pupils;
  I.add(at(cylC(kit, 0.02, 0.02, 0.25, 0x8899aa, 6), 0.25, 1.15, 0)); const lamp = at(ball(kit, 0.06, 0xffd23f, { emissive: 0x806600 }, 10), 0.25, 1.3, 0); I.add(lamp);
  const key = keyWinder(kit); key.position.set(0, 0.75, -0.42); I.add(key);
  I.add(alertMark(kit, 1.5)); Object.assign(r, { wheel, eyes, lamp, key, body }); r.alert = I.getObjectByName('alert');
  return r.root;
}
export function buildCongaBug(kit, part) {
  const r = makeRig(kit, 0.8), I = r.inner; const lead = !!part?.props?.armored;
  const glow = at(sc(ball(kit, 0.3, 0xffe066, { emissive: 0xffb020, emissiveIntensity: 0.9 }), 1, 0.9, 1.15), 0, 0.42, -0.18); I.add(glow);
  for (let i = 0; i < 3; i++) I.add(at(sc(torusC(kit, 0.27 - i * 0.04, 0.02, 0x6b4a1f, undefined, 18), 1, 1, 1), 0, 0.42, -0.1 - i * 0.12, 0, 0, 0));
  const head = new THREE.Group(); head.position.set(0, 0.48, 0.2); I.add(head);
  head.add(sc(ball(kit, 0.2, 0x5a3d2b), 1, 0.95, 0.9));
  const eyes = at(bigEyes(kit, 0.08, 0.085), 0, 0.03, 0.15); head.add(eyes);
  for (const sx of [-1, 1]) head.add(at(cylC(kit, 0.012, 0.012, 0.22, 0x5a3d2b, 5), sx * 0.08, 0.22, 0, -0.3, 0, sx * 0.3));
  const wings = []; for (const sx of [-1, 1]) { const w = new THREE.Group(); w.position.set(sx * 0.12, 0.66, 0); w.add(at(sc(ball(kit, 0.2, 0xdff6ff, { transparent: true, opacity: 0.6 }), 1, 0.1, 0.6), sx * 0.16, 0, -0.05)); I.add(w); wings.push(w); }
  const feet = []; for (let i = 0; i < 4; i++) { const f = at(sc(ball(kit, 0.05, 0x5a3d2b, undefined, 8), 1, 0.6, 1.4), (i % 2 ? 1 : -1) * 0.16, 0.05, i < 2 ? 0.12 : -0.15); I.add(f); feet.push(f); }
  let helmet = null; if (lead) { helmet = at(sc(ball(kit, 0.23, 0x9aa6b8), 1, 0.7, 1), 0, 0.12, -0.02); head.add(helmet); head.add(at(coneC(kit, 0.06, 0.18, 0xd0d8e4, 8), 0, 0.3, 0)); }
  I.add(alertMark(kit, 1.1)); Object.assign(r, { glow, head, eyes, wings, feet, helmet }); r.alert = I.getObjectByName('alert');
  return r.root;
}
export function buildSidler(kit) {
  const r = makeRig(kit, 0.9), I = r.inner;
  const body = at(sc(ball(kit, 0.45, 0xe0533d), 1.35, 0.65, 0.95), 0, 0.42, 0); I.add(body);
  const visor = new THREE.Group(); visor.position.set(0, 0.42, 0.38); I.add(visor);
  visor.add(sc(kit.box(0.9, 0.26, 0.08, 0xb8c2cf), 1, 1, 1));
  for (let i = 0; i < 5; i++) visor.add(at(coneC(kit, 0.06, 0.22, 0xeef3f8, 8), -0.36 + i * 0.18, 0.13, 0.1, Math.PI / 2, 0, 0));
  const eyes = new THREE.Group(); eyes.position.set(0, 0.8, 0.12); I.add(eyes); const pupils = [];
  for (const sx of [-1, 1]) { eyes.add(at(cylC(kit, 0.025, 0.03, 0.2, 0xe0533d, 6), sx * 0.15, -0.1, 0)); const e = at(ball(kit, 0.08, 0xffffff, undefined, 10), sx * 0.15, 0.02, 0); const pu = at(ball(kit, 0.04, 0x1b1530, undefined, 8), 0, 0, 0.06); e.add(pu); eyes.add(e); pupils.push(pu); }
  eyes.userData.pupils = pupils;
  const claws = []; for (const sx of [-1, 1]) { const c = new THREE.Group(); c.position.set(sx * 0.65, 0.38, 0.1); c.add(sc(ball(kit, 0.17, 0xff7a5c), 1.2, 0.8, 1)); c.add(at(coneC(kit, 0.07, 0.2, 0xff7a5c, 8), sx * 0.12, 0.08, 0.1, 0, 0, -sx * 0.9)); I.add(c); claws.push(c); }
  const legs = []; for (let i = 0; i < 6; i++) { const sx = i % 2 ? 1 : -1; const l = at(cylC(kit, 0.04, 0.03, 0.32, 0xb83a28, 6), sx * 0.5, 0.15, -0.2 + Math.floor(i / 2) * 0.18, 0, 0, sx * 0.8); I.add(l); legs.push(l); }
  const key = keyWinder(kit); key.position.set(0, 0.6, -0.42); I.add(key);
  I.add(alertMark(kit, 1.3)); Object.assign(r, { eyes, claws, legs, key, visor }); r.alert = I.getObjectByName('alert');
  return r.root;
}
export function buildRamrail(kit) {
  const r = makeRig(kit, 1.1), I = r.inner;
  const body = at(kit.roundedBox(0.8, 0.62, 1.2, 0.2, 0xb0b8c8), 0, 0.3, -0.05); I.add(body);
  for (let i = 0; i < 3; i++) I.add(at(kit.box(0.84, 0.06, 0.08, 0x6b7385), 0, 0.62, -0.45 + i * 0.3));
  const head = new THREE.Group(); head.position.set(0, 0.62, 0.55); I.add(head);
  head.add(kit.roundedBox(0.56, 0.5, 0.45, 0.14, 0x8f98aa));
  for (const sx of [-1, 1]) head.add(at(sc(torusC(kit, 0.16, 0.06, 0xffc94d, undefined, 18, Math.PI * 1.5), 1, 1, 1), sx * 0.3, 0.32, 0.05, 0, Math.PI / 2, sx > 0 ? 0 : Math.PI));
  const eyes = at(bigEyes(kit, 0.08, 0.13, { angry: true }), 0, 0.3, 0.23); head.add(eyes);
  head.add(at(kit.box(0.3, 0.08, 0.05, 0x3a3f4d), 0, 0.08, 0.23));
  const legs = []; for (let i = 0; i < 4; i++) { const l = new THREE.Group(); l.position.set((i % 2 ? 1 : -1) * 0.28, 0.3, i < 2 ? 0.35 : -0.4); l.add(at(kit.box(0.14, 0.32, 0.14, 0x4d5566), 0, -0.32, 0)); I.add(l); legs.push(l); }
  const key = keyWinder(kit); key.position.set(0, 0.75, -0.7); I.add(key);
  I.add(Mdl.dizzyStars(kit, 1.4)); I.add(alertMark(kit, 1.5)); Object.assign(r, { head, eyes, legs, key }); r.alert = I.getObjectByName('alert'); r.dizzy = I.getObjectByName('dizzy');
  return r.root;
}
export function buildWhirligig(kit) {
  const r = makeRig(kit, 1.2), I = r.inner;
  const top = new THREE.Group(); I.add(top);
  top.add(at(coneC(kit, 0.62, 0.6, 0xff5d8f, 20), 0, 0.3, 0, Math.PI, 0, 0));
  const rim = at(torusC(kit, 0.62, 0.08, 0xffd23f, undefined, 28), 0, 0.62, 0, Math.PI / 2, 0, 0); top.add(rim);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; top.add(at(kit.box(0.08, 0.5, 0.05, i % 2 ? 0xffffff : 0x7a3cff), Math.sin(a) * 0.4, 0.15, Math.cos(a) * 0.4, -0.55 * Math.cos(a), 0, 0.55 * Math.sin(a))); }
  top.add(at(cylC(kit, 0.04, 0.02, 0.12, 0x2b2b3a, 8), 0, -0.02, 0));
  const knob = new THREE.Group(); knob.position.set(0, 0.68, 0); I.add(knob);
  knob.add(at(cylC(kit, 0.1, 0.12, 0.2, 0xffd23f, 12), 0, 0.1, 0)); knob.add(at(sc(ball(kit, 0.24, 0x7fe0ff), 1, 0.85, 1), 0, 0.38, 0));
  const eyes = at(bigEyes(kit, 0.07, 0.08), 0, 0.42, 0.18); knob.add(eyes);
  knob.add(at(torusC(kit, 0.07, 0.015, 0x1b1530, undefined, 12, Math.PI), 0, 0.3, 0.2, 0, 0, Math.PI));
  I.add(alertMark(kit, 1.6)); Object.assign(r, { top, knob, eyes, rim }); r.alert = I.getObjectByName('alert');
  return r.root;
}
export function buildRollstone(kit) {
  const r = makeRig(kit, 1.0), I = r.inner;
  const ballG = new THREE.Group(); ballG.position.y = 0.5; I.add(ballG);
  ballG.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), kit.mat(0x9a8f86, { flat: true })));
  for (const [x, y, z] of [[0.3, 0.25, 0.25], [-0.35, -0.1, 0.3], [0.1, -0.35, -0.3], [-0.2, 0.3, -0.3]]) ballG.add(at(sc(ball(kit, 0.12, 0x7d736b, undefined, 8), 1, 0.6, 1), x, y, z));
  const face = new THREE.Group(); face.position.set(0, 0.08, 0.44); ballG.add(face);
  face.add(at(bigEyes(kit, 0.08, 0.12, { angry: true }), 0, 0.1, 0));
  face.add(at(torusC(kit, 0.14, 0.03, 0x2b2420, undefined, 14, Math.PI), 0, -0.08, 0.02, 0, 0, Math.PI));
  Object.assign(r, { ballG });
  return r.root;
}
export function buildRollChute(kit) {
  const g = new THREE.Group();
  g.add(at(kit.box(1.5, 0.3, 1.4, 0x6b4a2b), 0, 0, 0));
  const barrel = at(cylC(kit, 0.75, 0.8, 1.3, 0x8a6a46, 20), 0, 1.1, 0, Math.PI / 2, 0, 0); g.add(barrel);
  for (const z of [-0.45, 0.45]) g.add(at(torusC(kit, 0.78, 0.05, 0x3a3f4d, undefined, 24), 0, 1.1, z));
  g.add(at(cylC(kit, 0.55, 0.55, 0.06, 0x1b1410, 20), 0, 1.1, 0.64, Math.PI / 2, 0, 0));
  g.add(at(kit.box(0.2, 0.5, 0.2, 0x3a3f4d), -0.6, 1.6, -0.3)); g.add(at(ball(kit, 0.12, 0xff5d5d, { emissive: 0x801010 }, 10), -0.6, 2.2, -0.3));
  return g;
}
export function buildDozer(kit) {
  const r = makeRig(kit, 1.0), I = r.inner;
  for (const sx of [-1, 1]) { I.add(at(kit.roundedBox(0.34, 0.36, 1.9, 0.12, 0x2b2b3a), sx * 0.62, 0, 0)); }
  const treadMarks = []; for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) { const m = at(kit.box(0.36, 0.04, 0.08, 0x55555f), sx * 0.62, 0.34, -0.8 + i * 0.32); I.add(m); treadMarks.push(m); }
  I.add(at(kit.roundedBox(1.0, 0.6, 1.5, 0.12, 0xf0a030), 0, 0.3, -0.05));
  I.add(at(kit.box(1.36, 0.06, 1.8, 0x7a5a2b), 0, 0.92, 0)); // flat ridable deck
  for (let i = 0; i < 4; i++) I.add(at(kit.box(1.3, 0.02, 0.08, 0xffe066), 0, 0.98, -0.6 + i * 0.4));
  const head = new THREE.Group(); head.position.set(0, 0.55, 0.78); I.add(head);
  head.add(sc(ball(kit, 0.32, 0xd9b28a), 1.3, 0.9, 0.8)); for (const sx of [-1, 1]) head.add(at(sc(ball(kit, 0.16, 0xc79a6e), 1, 0.8, 0.9), sx * 0.22, -0.12, 0.12));
  head.add(at(ball(kit, 0.07, 0x2b2b3a, undefined, 8), 0, 0.02, 0.27));
  const eyes = at(bigEyes(kit, 0.07, 0.14), 0, 0.15, 0.2); head.add(eyes);
  for (const sx of [-1, 1]) head.add(at(sc(ball(kit, 0.1, 0x8a6040), 0.6, 1, 0.3), sx * 0.34, 0.2, -0.02, 0, 0, sx * 0.5));
  const blade = at(kit.box(1.6, 0.5, 0.12, 0xc0c8d4), 0, 0.0, 1.05); I.add(blade);
  const pipe = at(cylC(kit, 0.07, 0.07, 0.5, 0x3a3f4d, 8), -0.3, 1.05, -0.6); I.add(pipe);
  Object.assign(r, { head, eyes, blade, treadMarks, pipe });
  return r.root;
}
export function buildPogopod(kit) {
  const r = makeRig(kit, 1.2), I = r.inner;
  const spring = new THREE.Group(); I.add(spring);
  for (let i = 0; i < 5; i++) spring.add(at(sc(torusC(kit, 0.16, 0.03, 0xb8c2cf, undefined, 16), 1, 1, 1), 0, 0.05 + i * 0.08, 0, Math.PI / 2, 0, 0));
  I.add(at(cylC(kit, 0.25, 0.28, 0.06, 0x6b7385, 16), 0, 0.03, 0));
  const pod = new THREE.Group(); pod.position.y = 0.45; I.add(pod);
  pod.add(at(sc(ball(kit, 0.36, 0x8bd450), 1, 1.25, 1), 0, 0.42, 0));
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; pod.add(at(sc(ball(kit, 0.36, 0x6fb53c), 0.25, 1.15, 0.25), Math.sin(a) * 0.3, 0.42, Math.cos(a) * 0.3)); }
  pod.add(at(coneC(kit, 0.1, 0.25, 0x5a8a2b, 8), 0, 0.92, 0));
  const eyes = at(bigEyes(kit, 0.09, 0.11), 0, 0.5, 0.31); pod.add(eyes);
  pod.add(at(cheeks(kit, 0.18, 0.045), 0, 0.38, 0.3));
  I.add(alertMark(kit, 1.6)); Object.assign(r, { spring, pod, eyes }); r.alert = I.getObjectByName('alert');
  return r.root;
}
export function buildLeapfrog(kit, part) {
  const r = makeRig(kit, 0.7), I = r.inner; const sturdy = !!part?.props?.sturdy;
  const col = sturdy ? 0xff9f45 : 0x7fd88a, dark = sturdy ? 0xd9772b : 0x4fae5c;
  const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), kit.mat(col, { flat: true })); body.scale.set(1.1, 0.6, 1.2); body.position.set(0, 0.3, 0); I.add(body);
  const fold = new THREE.Mesh(new THREE.TetrahedronGeometry(0.22, 0), kit.mat(dark, { flat: true })); fold.position.set(0, 0.5, -0.2); I.add(fold);
  const legs = []; for (const sx of [-1, 1]) { const l = new THREE.Group(); l.position.set(sx * 0.3, 0.18, -0.25); l.add(at(new THREE.Mesh(new THREE.TetrahedronGeometry(0.2, 0), kit.mat(dark, { flat: true })), 0, -0.05, 0)); I.add(l); legs.push(l); }
  const eyes = new THREE.Group(); eyes.position.set(0, 0.52, 0.22); I.add(eyes); const pupils = [];
  for (const sx of [-1, 1]) { const e = at(ball(kit, 0.09, 0xffffff, undefined, 10), sx * 0.14, 0, 0); const pu = at(ball(kit, 0.045, 0x1b1530, undefined, 8), 0, 0, 0.06); e.add(pu); eyes.add(e); pupils.push(pu); }
  eyes.userData.pupils = pupils;
  I.add(at(kit.box(0.24, 0.02, 0.02, 0x1b1530), 0, 0.34, 0.47));
  I.add(alertMark(kit, 1.1)); Object.assign(r, { legs, eyes, body }); r.alert = I.getObjectByName('alert');
  return r.root;
}
export const STACK_SEG_H = 0.8;
export function buildStackaroo(kit, part) {
  const r = makeRig(kit, 3.5), I = r.inner; const n = clamp(Math.round(num(part?.props?.segments, 4)), 1, 6);
  const drums = []; const cols = [0xff5d5d, 0xffb347, 0x4dc3ff, 0x9b6bff, 0x5ed17a, 0xffd23f];
  for (let i = 0; i < 6; i++) {
    const d = new THREE.Group(); d.position.y = i * STACK_SEG_H; I.add(d); drums.push(d);
    d.add(at(cylC(kit, 0.42, 0.42, STACK_SEG_H - 0.04, cols[i], 18), 0, STACK_SEG_H / 2, 0));
    for (const y of [0.06, STACK_SEG_H - 0.1]) d.add(at(torusC(kit, 0.43, 0.035, 0xf4ead8, undefined, 20), 0, y, 0, Math.PI / 2, 0, 0));
    for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + i; d.add(at(coneC(kit, 0.07, 0.18, 0xf4ead8, 6), Math.sin(a) * 0.45, STACK_SEG_H / 2, Math.cos(a) * 0.45, Math.cos(a) * Math.PI / 2, 0, -Math.sin(a) * Math.PI / 2)); }
    d.visible = i < n;
  }
  const face = new THREE.Group(); face.position.y = n * STACK_SEG_H; I.add(face);
  face.add(at(sc(ball(kit, 0.4, 0xffe9c4), 1, 0.7, 1), 0, 0.2, 0));
  const eyes = at(bigEyes(kit, 0.1, 0.13), 0, 0.28, 0.3); face.add(eyes);
  face.add(at(torusC(kit, 0.1, 0.025, 0x1b1530, undefined, 12, Math.PI), 0, 0.12, 0.36, 0, 0, Math.PI));
  face.add(at(coneC(kit, 0.12, 0.3, 0xff5d8f, 10), 0, 0.5, 0));
  const legs = []; for (const sx of [-1, 1]) { const l = at(kit.box(0.16, 0.12, 0.3, 0x6b4a2b), sx * 0.2, -0.06, 0.06); I.add(l); legs.push(l); }
  I.add(alertMark(kit, n * STACK_SEG_H + 1.2)); Object.assign(r, { drums, face, eyes, legs }); r.alert = I.getObjectByName('alert');
  return r.root;
}
export function buildPopper(kit) {
  const r = makeRig(kit, 1.0), I = r.inner;
  const pot = new THREE.Group(); I.add(pot);
  pot.add(at(cylC(kit, 0.5, 0.38, 0.7, 0xc8693a, 18), 0, 0.35, 0)); pot.add(at(torusC(kit, 0.5, 0.07, 0xa9532c, undefined, 22), 0, 0.72, 0, Math.PI / 2, 0, 0));
  pot.add(at(cylC(kit, 0.44, 0.44, 0.04, 0x4a3322, 18), 0, 0.74, 0));
  const stalk = new THREE.Group(); stalk.position.y = 0.74; I.add(stalk);
  stalk.add(at(cylC(kit, 0.06, 0.08, 1, 0x4fae5c, 8), 0, 0.5, 0));
  const head = new THREE.Group(); head.position.y = 0.74; I.add(head);
  head.add(at(sc(ball(kit, 0.3, 0x8a5a3b), 1, 0.85, 1), 0, 0.3, 0));
  const petals = []; for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; const p = at(coneC(kit, 0.1, 0.34, 0xff4fa0, 6), Math.sin(a) * 0.34, 0.3, Math.cos(a) * 0.34, Math.cos(a) * Math.PI / 2, 0, -Math.sin(a) * Math.PI / 2); head.add(p); petals.push(p); }
  const eyes = at(bigEyes(kit, 0.08, 0.1, { angry: true }), 0, 0.38, 0.24); head.add(eyes);
  head.add(at(kit.box(0.16, 0.05, 0.04, 0x1b1530), 0, 0.2, 0.28));
  Object.assign(r, { pot, stalk, head, petals, eyes });
  return r.root;
}
export function buildSlamjack(kit) {
  const r = makeRig(kit, 1.4), I = r.inner;
  const block = at(kit.roundedBox(1.8, 1.4, 1.8, 0.12, 0x8a7fb0), 0, 0, 0); I.add(block);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) I.add(at(coneC(kit, 0.1, 0.18, 0x5b5180, 6), sx * 0.75, -0.02, sz * 0.75, Math.PI, 0, 0));
  const face = new THREE.Group(); face.position.set(0, 0.72, 0.91); I.add(face);
  const eyes = new THREE.Group(); face.add(eyes); const lids = [];
  for (const sx of [-1, 1]) { const e = at(sc(ball(kit, 0.17, 0xffffff, undefined, 12), 1, 0.85, 0.35), sx * 0.34, 0.05, 0); eyes.add(e); e.add(at(sc(ball(kit, 0.09, 0x1b1530, undefined, 10), 1, 1, 0.5), 0, -0.02, 0.06)); const lid = at(sc(ball(kit, 0.18, 0x6f6496, undefined, 12), 1, 0.9, 0.4), sx * 0.34, 0.1, 0.01); eyes.add(lid); lids.push(lid); }
  face.add(at(kit.box(0.5, 0.06, 0.04, 0x3b3358), 0, -0.3, 0));
  const chain = new THREE.Group(); chain.position.y = 1.4; I.add(chain); // scaled to reach the anchor: a plain rod
  chain.add(at(cylC(kit, 0.05, 0.05, 1, 0x6b7385, 6), 0, 0.5, 0));
  for (let i = 0; i < 4; i++) I.add(at(torusC(kit, 0.11, 0.035, 0x9aa3b5, undefined, 10), 0, 1.52 + i * 0.17, 0, 0, (i % 2) * Math.PI / 2, 0)); // links above the shackle
  I.add(at(kit.box(0.5, 0.12, 0.5, 0x5b5180), 0, 1.38, 0));
  Object.assign(r, { block, eyes, lids, chain, face });
  return r.root;
}
export function buildBounder(kit) {
  const r = makeRig(kit, 1.0), I = r.inner;
  const b = new THREE.Group(); b.position.y = 0.5; I.add(b);
  b.add(ball(kit, 0.5, 0xff4d6d, undefined, 22));
  b.add(at(torusC(kit, 0.5, 0.05, 0xffffff, undefined, 32), 0, 0, 0, 0, 0, Math.PI / 2));
  for (let i = 0; i < 7; i++) { const a = -0.6 + i * 0.2; b.add(at(kit.box(0.02, 0.09, 0.02, 0x1b1530), Math.sin(a) * 0.47, -0.12, Math.cos(a) * 0.47 - 0.02, 0, a, 0)); }
  b.add(at(torusC(kit, 0.18, 0.02, 0x1b1530, undefined, 14, Math.PI), 0, -0.12, 0.46, 0, 0, Math.PI));
  const eyes = at(bigEyes(kit, 0.1, 0.13), 0, 0.12, 0.42); b.add(eyes);
  b.add(at(sc(ball(kit, 0.12, 0xffffff, undefined, 10), 1, 0.4, 1), 0.15, 0.42, 0.15));
  I.add(alertMark(kit, 1.5)); Object.assign(r, { b, eyes }); r.alert = I.getObjectByName('alert');
  return r.root;
}
export function buildMoth(kit) {
  const r = makeRig(kit, 0.7), I = r.inner;
  const body = at(sc(ball(kit, 0.2, 0xf4e3c1), 1, 1, 1.5), 0, 0.35, 0); I.add(body);
  const lamp = at(ball(kit, 0.14, 0xfff2a0, { emissive: 0xffc020, emissiveIntensity: 1 }), 0, 0.35, -0.3); I.add(lamp);
  const wings = []; for (const sx of [-1, 1]) { const w = new THREE.Group(); w.position.set(sx * 0.12, 0.42, 0); w.add(at(sc(ball(kit, 0.3, 0xb7a6ff, { transparent: true, opacity: 0.85 }), 1, 0.08, 0.75), sx * 0.26, 0, 0)); w.add(at(sc(ball(kit, 0.1, 0xffffff), 1, 0.1, 1), sx * 0.32, 0.03, 0.05)); I.add(w); wings.push(w); }
  const eyes = at(bigEyes(kit, 0.07, 0.08), 0, 0.42, 0.25); I.add(eyes);
  for (const sx of [-1, 1]) I.add(at(cylC(kit, 0.01, 0.01, 0.25, 0x6b5a3b, 5), sx * 0.06, 0.62, 0.22, -0.5, 0, sx * 0.3));
  Object.assign(r, { wings, lamp, eyes });
  return r.root;
}
function buildCarouselHub(kit) {
  const g = new THREE.Group();
  g.add(at(cylC(kit, 0.25, 0.32, 0.2, 0x6b5a3b, 14), 0, 0.1, 0)); g.add(at(cylC(kit, 0.05, 0.05, 1.5, 0x8a7a5a, 8), 0, 0.95, 0));
  g.add(at(ball(kit, 0.16, 0xfff2a0, { emissive: 0xffc020 }, 12), 0, 1.75, 0));
  return g;
}

// ------------------------------------------------------------------ 1. Trundle: wind-up beetle that paces its facing line
export class Trundle extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.45, height: 0.85 });
    const pp = this.props; this.range = Math.max(0.5, num(pp.range, 6)); this.speed = Math.max(0.2, num(pp.speed, 2)); this.pause = Math.max(0, num(pp.pause, 0.3));
    this.ledge = ['turn', 'ignore', 'fall'].includes(pp.ledge) ? pp.ledge : 'turn';
  }
  init() {
    const f = fwd(this.homeYaw, cwv);
    this.L = this.ledge === 'turn' ? Math.max(0.25, walkableExtent(this.ctx, this.home.x, this.home.y, this.home.z, f.x, f.z, this.range, { radius: this.body.radius * 0.7 })) : this.range;
    this.tl = buildTimeline([0, this.L], this.L, { speed: this.speed, endWait: this.pause + 0.3 });
  }
  cycleLen() { return this.tl.cycle; }
  clockStep(T, dt) {
    if (this.falling) { this.walk(this.speed); return; }
    const r = evalTimeline(this.tl, T, this._r || (this._r = {}));
    const fx = Math.sin(this.homeYaw), fz = Math.cos(this.homeYaw), x = this.home.x + fx * r.s, z = this.home.z + fz * r.s;
    let y = this.groundY(x, z, this.pos.y);
    if (y == null) { if (this.ledge === 'fall' && this._placed) { this.falling = true; this.noPhysics = false; this.gravity = 40; this.body.grounded = false; this.yaw = this.homeYaw; return; } y = this.home.y; }
    const d = r.dir || (r.waitLeft < 0.3 ? r.next : r.lastDir) || 1;
    this.place(x, y, z, d > 0 ? this.homeYaw : this.homeYaw + Math.PI, dt, { turnRate: Math.PI / 0.3 });
    this.telegraph(r.dir === 0 && r.waitLeft > 0.3 ? 1 - (r.waitLeft - 0.3) / Math.max(1e-3, this.pause) : 0);
    this.moving = r.dir !== 0;
  }
  animate(dt) {
    const r = this.rig, sp = Math.hypot(this.body.vel.x, this.body.vel.z), m = Math.min(1, sp / 1.5);
    r.legs.forEach((l, i) => { l.rotation.x = Math.sin(this.t * 18 + i * 2.1) * 0.6 * m; });
    r.key.rotation.z += dt * (2 + sp * 4); r.shell.position.y = 0.42 + Math.abs(Math.sin(this.t * 14)) * 0.03 * m;
    this.rig.spin.rotation.z = Math.sin(this.t * 14) * 0.05 * m; this.eyeAnim(r.eyes);
  }
}

// ------------------------------------------------------------------ 2. Hemcrawler: crawls around the cross-section of its block
export class Hemcrawler extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.35, height: 0.5 }); this.speed = Math.max(0.2, num(this.props.speed, 1.5)); this.dirSign = this.props.dir === 'ccw' ? -1 : 1; this.crawlPitch = 0; }
  init() {
    const w = this.ctx.world, h = this.home; const F = this.dirSign > 0 ? this.homeYaw : this.homeYaw + Math.PI; this.F = F;
    const fx = Math.sin(F), fz = Math.cos(F);
    let top = h.y, bottom = h.y - 1, a = -1, b = 1, col = null;
    try { const g = w?.groundAt?.(h.x, h.z, h.y + 0.3, 1); if (g) { top = g.y; col = g.collider; } } catch (e) {}
    if (col) {
      bottom = Number.isFinite(col.minY) ? col.minY : top - 1;
      const edge = (sgn) => { let d = 0; for (let s = 0.05; s <= 40; s += 0.05) { let g = null; try { g = w.groundAt(h.x + fx * s * sgn, h.z + fz * s * sgn, top + 0.05, 0.1); } catch (e) {} if (!g || Math.abs(g.y - top) > 0.06) break; d = s; } return d; };
      b = edge(1); a = -edge(-1);
    }
    if (top - bottom < 0.2) bottom = top - 0.2;
    this.topY = top; this.bottom = bottom; this.a = a; this.b = b; this.H = top - bottom;
    this.P = 2 * (b - a) + 2 * this.H; // perimeter of the block's cross-section
    this.stompable = true;
  }
  cycleLen() { return this.P / this.speed; }
  // perimeter point at arc u (from home on the top face, travelling F): s along F, y, face 0 top 1 front 2 under 3 back
  perim(u) {
    const { a, b, H, bottom } = this, top = this.topY; let s, y, face;
    const l0 = b, l1 = H, l2 = b - a, l3 = H;
    if (u < l0) { s = u; y = top; face = 0; }
    else if ((u -= l0) < l1) { s = b; y = top - u; face = 1; }
    else if ((u -= l1) < l2) { s = b - u; y = bottom; face = 2; }
    else if ((u -= l2) < l3) { s = a; y = bottom + u; face = 3; }
    else { u -= l3; s = a + u; y = top; face = 0; }
    return { s, y, face };
  }
  clockStep(T, dt) {
    const u = cwMod(this.speed * T, this.P), q = this.perim(u), F = this.F, fx = Math.sin(F), fz = Math.cos(F), hh = this.body.height;
    // contact-cylinder offset from the feet per face (along F, up), blended across each corner so the body rolls
    // around the edge continuously instead of popping (also keeps every frame rate on the same path)
    const O = [[0, 0], [hh / 2, -hh / 2], [0, -hh], [-hh / 2, -hh / 2]], PITCH = [0, Math.PI / 2, Math.PI, Math.PI * 1.5];
    const { a, b, H } = this, C = [b, b + H, b + H + (b - a), b + 2 * H + (b - a)], bw = Math.min(0.3, hh);
    let o = O[q.face], pitch = PITCH[q.face];
    for (let k = 0; k < 4; k++) {
      const d = u - C[k]; if (Math.abs(d) >= bw / 2) continue;
      const t = smooth((d + bw / 2) / bw), A = O[k], B = O[(k + 1) % 4];
      o = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]; pitch = PITCH[k] + (Math.PI / 2) * t; break;
    }
    const px = q.s + o[0], py = q.y + o[1];
    this.place(this.home.x + fx * px, py, this.home.z + fz * px, F, dt, { turnRate: Infinity, air: q.face !== 0 });
    // the model rolls so its feet stay on the surface (visual only)
    const c = this.rig.crawl; let target = pitch; if (Math.abs(target - this.crawlPitch) > Math.PI) target += target < this.crawlPitch ? TAU : -TAU;
    this.crawlPitch += (target - this.crawlPitch) * Math.min(1, dt * 20); this.crawlPitch = cwMod(this.crawlPitch, TAU);
    c.rotation.x = this.crawlPitch; c.position.set(0, -o[1], -o[0]);
    this.stompable = q.face === 0 && q.s > this.a + 0.2 && q.s < this.b - 0.2;
  }
  animate(dt) { const r = this.rig; r.segs.forEach((s, i) => { s.position.y = 0.2 + Math.max(0, Math.sin(this.t * 9 - i * 0.9)) * 0.06; s.scale.z = 1 + Math.sin(this.t * 9 - i * 0.9) * 0.08; }); this.eyeAnim(r.eyes); }
}

// ------------------------------------------------------------------ 3. Boxstep: grid stepper running a step program
export class Boxstep extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.42, height: 1.05 });
    const pp = this.props; this.cell = Math.max(0.25, num(pp.cell, 1)); this.stepTime = Math.max(0.15, num(pp.stepTime, 0.5));
    this.program = String(pp.steps ?? 'FFRFFRFFRFFR').toUpperCase().replace(/[^FLRBW]/g, '') || 'W';
  }
  init() {
    const keys = []; let x = 0, z = 0, h = 0; const start = [0, 0, 0];
    const dirs = [[0, 1], [1, 0], [0, -1], [-1, 0]]; // heading 0 forward, 1 left (+local X), 2 back, 3 right
    const run = () => { for (const ch of this.program) { const k = { x0: x, z0: z, h0: h, turn: 0 }; if (ch === 'L') { h = (h + 1) % 4; k.turn = 1; } else if (ch === 'R') { h = (h + 3) % 4; k.turn = -1; }
      if (ch === 'F' || ch === 'L' || ch === 'R') { x += dirs[h][0]; z += dirs[h][1]; } else if (ch === 'B') { x -= dirs[h][0]; z -= dirs[h][1]; }
      k.x1 = x; k.z1 = z; k.h1 = h; k.back = ch === 'B'; k.wait = ch === 'W'; keys.push(k); } };
    let closed = false; for (let rep = 0; rep < 4; rep++) { run(); if (x === start[0] && z === start[1] && h === start[2]) { closed = true; break; } }
    if (!closed) { keys.length = 0; x = 0; z = 0; h = 0; run(); const back = keys.slice().reverse().map((k) => ({ x0: k.x1, z0: k.z1, x1: k.x0, z1: k.z0, h0: (k.h1 + 2) % 4, h1: (k.h0 + 2) % 4, turn: 0, wait: k.wait, back: false, rev: true })); keys.push(...back); }
    this.keys = keys; this.closedProgram = closed;
  }
  cycleLen() { return this.keys.length * this.stepTime; }
  clockStep(T, dt) {
    const n = this.keys.length, st = this.stepTime, i = cwMod(Math.floor(T / st), n), c = cwMod(T, st), k = this.keys[i];
    const u = smooth(Math.min(1, c / (st * 0.5)));
    const lx = (k.x0 + (k.x1 - k.x0) * u) * this.cell, lz = (k.z0 + (k.z1 - k.z0) * u) * this.cell;
    const [wx, wz] = LOCAL(this.homeYaw, lx, lz); const x = this.home.x + wx, z = this.home.z + wz;
    const y = this.groundY(x, z, this.pos.y) ?? this.home.y;
    const hd = k.back ? k.h0 : k.rev ? k.h0 : k.h1; const yaw = this.homeYaw + (hd * Math.PI) / 2;
    this.place(x, y, z, yaw, dt, { turnRate: 16 });
    if (i !== this._lastStep) { this._lastStep = i; if (!k.wait) { this.sfx('blip', { pitch: 1.8, volume: 0.18 }); this.poke(0.25); } }
    if (c > st * 0.5 && c - dt <= st * 0.5 && !k.wait) this.poke(-0.4);
    // eyes look where it goes next (the turn telegraph)
    const nk = this.keys[(i + 1) % n]; this._look = c > st * 0.5 ? (nk.turn || 0) : 0;
  }
  animate(dt) {
    const r = this.rig; r.wheel.rotation.x += Math.hypot(this.body.vel.x, this.body.vel.z) * dt * 5;
    const pu = r.eyes.userData.pupils; for (const p of pu) p.position.x += (((p === pu[0] ? -0.12 : 0.12) + (this._look || 0) * 0.07) - p.position.x) * Math.min(1, dt * 14);
    r.lamp.scale.setScalar(1 + (this._look ? 0.4 * Math.abs(Math.sin(this.t * 20)) : 0)); r.key.rotation.z += dt * 3;
  }
}

// ------------------------------------------------------------------ 4. Conga: a lantern-bug train on a route; stomped bugs close up
export class CongaTrain extends ClockworkRig {
  constructor(part, ctx) { super(part, ctx, { object3D: new THREE.Group() }); const pp = this.props; this.count = clamp(Math.round(num(pp.count, 5)), 1, 16); this.gap = Math.max(0.15, num(pp.gap, 0.45)); this.speed = Math.max(0.2, num(pp.speed, 2.5)); this.repeat = pp.repeat === 'loop' ? 'loop' : 'pingpong'; }
  spawnAll() {
    this.path = routePath(this.ctx, this.part, this.pos, this.yaw); this.L = Math.max(0.01, this.path.length);
    this.clock.T0 = this.phase * (this.path.closed || this.repeat === 'loop' ? this.L / this.speed : 2 * this.L / this.speed);
    for (let i = 0; i < this.count; i++) { const q = this.sAt(this.clock.now(), i); const p = this.path.at(q.s, cwv); const e = this.spawnMember('cw_conga_bug', p, this.yaw, { armored: !!this.props.armoredLead && i === 0 }); if (e) { e.slot = i; e.slotF = i; } }
  }
  // arc position of a bug at slot k (followers trail the leader by gap seconds each)
  sAt(T, k) { const u = this.speed * (T - k * this.gap); if (this.path.closed || this.repeat === 'loop') return { s: cwMod(u, this.L), dir: 1 }; const m = cwMod(u, 2 * this.L); return { s: m <= this.L ? m : 2 * this.L - m, dir: m <= this.L ? 1 : -1 }; }
  closeUp() { const live = this.live().sort((a, b) => a.slot - b.slot); live.forEach((m, i) => { m.slot = i; }); const lead = live[0]; if (lead && this.props.armoredLead) lead.makeLeader?.(); }
}
export class CongaBug extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.38, height: 0.8 }); this.slot = 0; this.slotF = 0; this.armored = !!this.props.armored; if (this.armored) this.stompable = false; }
  makeLeader() { if (this.armored) return; this.armored = true; this.stompable = false; this._saved && (this._saved.stompable = false); this.sfx('switch', { pitch: 1.4 }); this.poke(0.8); }
  clockStep(T, dt) {
    const tr = this.ctrl; if (!tr?.path) return;
    this.slotF += clamp(this.slot - this.slotF, -dt * 2.2, dt * 2.2); // close the gap smoothly (2.2 slots per second)
    const q = tr.sAt(T, this.slotF), p = tr.path.at(q.s, cwv);
    const t = tr.path.tangentAt(q.s, cwv2); const yaw = Math.hypot(t.x, t.z) > 1e-3 ? yawOf(t.x * q.dir, t.z * q.dir) : this.yaw;
    const y = this.groundY(p.x, p.z, p.y) ?? p.y;
    this.place(p.x, y, p.z, yaw, dt, { turnRate: 12 });
  }
  onDeath() { this.ctrl?.closeUp?.(); }
  onRevive() { this.ctrl?.closeUp?.(); }
  animate(dt) {
    const r = this.rig, k = this.t * 10 + this.slot * 0.9; r.head.position.y = 0.48 + Math.abs(Math.sin(k)) * 0.06; r.glow.scale.y = 0.9 + Math.sin(k) * 0.05;
    r.wings.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * (0.3 + Math.sin(this.t * 30) * 0.3); }); r.feet.forEach((f, i) => { f.position.y = 0.05 + Math.max(0, Math.sin(k + i * Math.PI)) * 0.06; });
    if (r.helmet) r.helmet.visible = this.armored; this.eyeAnim(r.eyes);
  }
}

// ------------------------------------------------------------------ 5. Sidler: crab-knight sliding side to side, visor forward
export class Sidler extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.55, height: 0.85 }); const pp = this.props; this.range = Math.max(0, num(pp.range, 4)); this.periodS = Math.max(0.4, num(pp.period, 3)); this.ease = pp.ease === 'linear' ? 'linear' : 'sine'; }
  cycleLen() { return this.period(this.periodS); }
  clockStep(T, dt) {
    const P = this._cycleLen, ph = T / P;
    const w = this.ease === 'sine' ? Math.sin(TAU * ph) : 1 - 4 * Math.abs(cwMod(ph + 0.25, 1) - 0.5);
    const off = (this.range / 2) * w; const [wx, wz] = LOCAL(this.homeYaw, off, 0);
    const x = this.home.x + wx, z = this.home.z + wz, y = this.groundY(x, z, this.pos.y) ?? this.home.y;
    this.place(x, y, z, this.homeYaw, dt, { turnRate: Infinity });
    const sgn = Math.sign(Math.cos(TAU * ph)); if (sgn !== this._sg) { if (this._sg !== undefined) { this.poke(-0.3); this.sfx('kick', { pitch: 2, volume: 0.25 }); } this._sg = sgn; }
  }
  onTouch(player) { if (this.playerInFront(0.2)) this.hurtPlayer(1); else this.gentlePush(player); }
  animate(dt) { const r = this.rig, sp = Math.hypot(this.body.vel.x, this.body.vel.z), m = Math.min(1, sp / 1.2); r.legs.forEach((l, i) => { l.rotation.x = Math.sin(this.t * 20 + i * 1.7) * 0.5 * m; }); r.claws.forEach((c, i) => { c.rotation.y = Math.sin(this.t * 6 + i * Math.PI) * 0.25; }); r.key.rotation.z += dt * (1 + sp * 3); this.eyeAnim(r.eyes); }
}

// ------------------------------------------------------------------ 6. Ramrail: waits, shakes, dashes down its groove, walks back
export class Ramrail extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 1.05 }); const pp = this.props; this.range = Math.max(1, num(pp.range, 8)); this.dashSpeed = Math.max(2, num(pp.dashSpeed, 12)); this.returnSpeed = Math.max(0.3, num(pp.returnSpeed, 2)); this.pause = Math.max(0.3, num(pp.pause, 1.2)); }
  init() {
    const f = fwd(this.homeYaw, cwv); this.R = Math.max(0.5, walkableExtent(this.ctx, this.home.x, this.home.y, this.home.z, f.x, f.z, this.range, { radius: this.body.radius * 0.8 }));
    this.tDash = this.R / this.dashSpeed; this.tBack = this.R / this.returnSpeed;
    try { const g = decalStrip(this.ctx.kit, 0.7, this.R + 0.9, 0x5a4a3a, 0.4); g.position.set(this.home.x, this.home.y + 0.03, this.home.z); g.rotation.y = this.homeYaw; g.translateZ(-0.45); this.addFx(g);
      for (let s = 0; s <= this.R; s += 1) { const n = decalStrip(this.ctx.kit, 0.9, 0.08, 0xffd23f, 0.5); n.position.set(this.home.x + f.x * s, this.home.y + 0.035, this.home.z + f.z * s); n.rotation.y = this.homeYaw; this.addFx(n); } } catch (e) {}
  }
  cycleLen() { return this.pause + this.tDash + 0.6 + this.tBack; }
  clockStep(T, dt) {
    const c = cwMod(T, this._cycleLen), P = this.pause; let s, st;
    if (c < P) { s = 0; st = 'wait'; } else if (c < P + this.tDash) { s = (c - P) * this.dashSpeed; st = 'dash'; } else if (c < P + this.tDash + 0.6) { s = this.R; st = 'rest'; } else { s = this.R - (c - P - this.tDash - 0.6) * this.returnSpeed; st = 'back'; }
    const fx = Math.sin(this.homeYaw), fz = Math.cos(this.homeYaw), x = this.home.x + fx * s, z = this.home.z + fz * s, y = this.groundY(x, z, this.pos.y) ?? this.home.y;
    this.place(x, y, z, this.homeYaw, dt, { turnRate: Infinity });
    if (st !== this.st) {
      if (st === 'dash') { this.sfx('whoosh', { pitch: 0.8 }); this.poke(1); }
      if (st === 'rest') { this.poke(-1.2); this.sfx('pound', { pitch: 1.3, volume: 0.6 }); this.fx('star', cwv2.set(x + fx * 0.8, y + 0.8, z + fz * 0.8), { count: 5 }); const p = this.ctx.player; if (p?.pos && p.pos.distanceTo(this.pos) < 6) this.shake(0.15, 120); }
      this.st = st;
    }
    this.stompable = st === 'back'; this.shakeAmt = st === 'wait' && c > P - 0.5 ? (c - (P - 0.5)) / 0.5 : 0;
    this.telegraph(this.shakeAmt); if (st === 'dash' && (this._dust = (this._dust || 0) - dt) <= 0) { this._dust = 0.06; this.fx('dust', this.pos, { count: 2, speed: 1.5 }); }
  }
  onStomp(player, ctx) { if (this.st === 'back') return super.onStomp(player, ctx); this.clangStomp(2.5); }
  onTouch(player) { if (this.st === 'dash' || this.playerInFront(0.3)) this.hurtPlayer(1, this.st === 'dash' ? 1.6 : 1); else this.gentlePush(player); }
  animate(dt) {
    const r = this.rig, sp = Math.hypot(this.body.vel.x, this.body.vel.z), dash = this.st === 'dash';
    r.legs.forEach((l, i) => { l.rotation.x = Math.sin(this.t * (dash ? 30 : 10) + i * Math.PI * 0.5) * Math.min(1, sp / 2) * 0.7; });
    this.rig.spin.rotation.z = this.shakeAmt > 0 ? Math.sin(this.t * 55) * 0.07 * this.shakeAmt : 0; r.head.rotation.x = dash ? 0.35 : this.st === 'wait' ? 0.15 + this.shakeAmt * 0.2 : 0;
    r.key.rotation.z += dt * (dash ? 25 : 3); this.eyeAnim(r.eyes);
  }
}

// ------------------------------------------------------------------ 7. Whirligig: spinning top tracing a figure-eight; the knob is a springboard
export class Whirligig extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.62, height: 1.15, bounce: 4 }); const pp = this.props; this.a = Math.max(0, num(pp.a, 3)); this.b = Math.max(0, num(pp.b, 1.5)); this.periodS = Math.max(0.5, num(pp.period, 6)); this.diveable = false; }
  cycleLen() { return this.period(this.periodS); }
  clockStep(T, dt) {
    const w = TAU / this._cycleLen, lx = this.a * Math.sin(w * T), lz = this.b * Math.sin(2 * w * T);
    const [wx, wz] = LOCAL(this.homeYaw, lx, lz); const x = this.home.x + wx, z = this.home.z + wz, y = this.groundY(x, z, this.pos.y) ?? this.home.y;
    const tx = this.a * w * Math.cos(w * T), tz = 2 * this.b * w * Math.cos(2 * w * T); const [dx, dz] = LOCAL(this.homeYaw, tx, tz);
    this.place(x, y, z, Math.hypot(dx, dz) > 1e-3 ? yawOf(dx, dz) : this.yaw, dt, { turnRate: 8 });
  }
  onStomp() { this.springStomp(this.bounceH); this._knob = 0.25; }
  animate(dt) { const r = this.rig; r.top.rotation.y += dt * 16; r.top.rotation.z = Math.sin(this.t * 3) * 0.06; if (this._knob > 0) this._knob -= dt; r.knob.scale.y = this._knob > 0 ? 0.7 + (0.25 - this._knob) * 1.2 : 1; this.eyeAnim(r.eyes); }
}

// ------------------------------------------------------------------ 8. Rollstone Chute + Rollstone: stones roll down a route on a timer
export class RollChute extends ClockworkRig {
  constructor(part, ctx) { super(part, ctx); const pp = this.props; this.periodS = Math.max(0.5, num(pp.period, 4)); this.speed = Math.max(0.5, num(pp.speed, 5)); this.liveMax = clamp(Math.round(num(pp.live, 4)), 1, 12); this.size = clamp(num(pp.size, 1), 0.5, 3); }
  spawnAll() {
    const f = fwd(this.yaw, cwv); const mouth = { x: this.pos.x + f.x * 0.9, y: this.pos.y, z: this.pos.z + f.z * 0.9 };
    this.path = routePath(this.ctx, { ...this.part, props: { ...this.props, shape: this.props.shape === 'track' ? 'track' : 'line' } }, mouth, this.yaw);
    // speed table: v(s) = speed * (1 + 0.2 * metres dropped); t(s) by integration (deterministic: static ground samples)
    const L = this.path.length, ds = 0.25, n = Math.max(1, Math.ceil(L / ds)); this.tab = []; let t = 0, y0 = null, prevY = mouth.y;
    const w = this.ctx.world;
    for (let i = 0; i <= n; i++) {
      const s = Math.min(L, i * ds), p = this.path.at(s, cwv2); let gy = null;
      try { const g = w?.groundAt?.(p.x, p.z, prevY + 0.6, 4); gy = g ? g.y : null; } catch (e) {}
      const y = gy ?? prevY; if (y0 == null) y0 = y; prevY = y;
      const v = this.speed * (1 + 0.2 * Math.max(0, y0 - y));
      if (i > 0) t += (s - this.tab[i - 1].s) / v;
      this.tab.push({ s, t, y, v });
    }
    this.tRoll = t; this.life = t + 0.7;
    this.clock.T0 = this.phase * this.periodS; this.nextK = Math.floor((this.clock.now() - this.life) / this.periodS) + 1; // stones already on the route at the start (phase) appear mid-roll
  }
  sample(age, out) { // pose of a stone `age` seconds after launch
    const tab = this.tab;
    if (age >= this.tRoll) { // rolled off the end: carries on along the end tangent and drops
      const e = tab[tab.length - 1], tt = age - this.tRoll, d = this.path.tangentAt(this.path.length, cwv2), end = this.path.at(this.path.length, cwv);
      out.x = end.x + d.x * e.v * tt; out.z = end.z + d.z * e.v * tt; out.y = e.y - 12.5 * tt * tt; out.s = this.path.length + e.v * tt; out.off = true; return out;
    }
    let lo = 0, hi = tab.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (tab[m].t <= age) lo = m; else hi = m - 1; }
    const A = tab[lo], B = tab[Math.min(lo + 1, tab.length - 1)], f = B.t > A.t ? (age - A.t) / (B.t - A.t) : 0;
    const s = A.s + (B.s - A.s) * f; const p = this.path.at(s, cwv); out.x = p.x; out.z = p.z; out.y = A.y + (B.y - A.y) * f; out.s = s; out.off = false; return out;
  }
  tick() {
    if (!this.tab || this.inactive) return;
    const T = this.clock.now(); const k = Math.floor(T / this.periodS + 1e-9);
    while (this.nextK <= k) {
      const kk = this.nextK++; const age = T - kk * this.periodS; if (age > this.life) continue;
      const live = this.live(); if (live.length >= this.liveMax) live.sort((a, b) => a.k - b.k)[0]?.pop?.();
      const q = this.sample(Math.max(0, age), {}); const e = this.spawnMember('cw_rollstone', q, this.yaw, { scale: [this.size, this.size, this.size] });
      if (e) { e.k = kk; this.members = this.live(); }
      this.sfxPuff();
    }
  }
  sfxPuff() { try { const f = fwd(this.yaw, cwv); this.ctx.particles?.burst?.('smoke', cwv2.set(this.pos.x + f.x * 0.9, this.pos.y + 1.1, this.pos.z + f.z * 0.9), { count: 6, speed: 2 }); this.ctx.audio?.play?.('cannon', { pos: this.pos, volume: 0.35, pitch: 1.4 }); } catch (e) {} }
}
export class Rollstone extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.48, height: 0.95 }); this.stompable = false; this.unkillable = true; this.diveable = false; this.k = 0; this.q = {}; }
  clockStep(T, dt) {
    const ch = this.ctrl; if (!ch?.tab) return; const age = T - this.k * ch.periodS;
    if (age > ch.life || age < -0.05) { this.pop(); return; }
    const q = ch.sample(Math.max(0, age), this.q); const t = ch.path.tangentAt(Math.min(q.s, ch.path.length), cwv2);
    this.place(q.x, q.y, q.z, Math.hypot(t.x, t.z) > 1e-3 ? yawOf(t.x, t.z) : this.yaw, dt, { turnRate: Infinity, air: q.off });
    this.rig.ballG.rotation.x = q.s / (0.5 * this.sc);
    if ((this._dust = (this._dust || 0) - dt) <= 0 && !q.off) { this._dust = 0.15; this.fx('dust', this.pos, { count: 1, speed: 1 }); }
  }
  pop() { if (this.dying || this.dead) return; this.fx('debris', this.center(), { count: 8, color: 0x9a8f86, speed: 4 }); this.sfx('break', { pitch: 1.1, volume: 0.5 }); this.quietDeath = true; this.respawnMode = 'never'; this.die('poof'); }
  onStomp() { this.hurtPlayer(1); }
  onHit(hit) { if (hit?.kind === 'star') return EnemyBase.prototype.onHit.call(this, hit); this.sfx('clang'); return false; }
}

// ------------------------------------------------------------------ 9. Dozer: drives to the wall or ledge, waits, reverses; its deck is a ride
export class Dozer extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.9, height: 1.0 }); const pp = this.props; this.speed = Math.max(0.2, num(pp.speed, 1.2)); this.wait = Math.max(0, num(pp.wait, 1)); this.range = Math.max(1, num(pp.range, 20)); this.crush = pp.crush !== false; this.noContact = true; this.stompable = false; this.contactDamage = 0; this.diveable = false; }
  init() {
    const f = fwd(this.homeYaw, cwv), ex = (s) => walkableExtent(this.ctx, this.home.x, this.home.y, this.home.z, f.x * s, f.z * s, this.range, { radius: 1.0, surface: true, owner: this });
    this.Rp = ex(1); this.Rm = ex(-1); const L = this.Rp + this.Rm;
    this.path = groundLane(this, -this.Rm, this.Rp);
    this.tl = buildTimeline([0, L], L, { speed: this.speed, endWait: this.wait }); this.tOff = this.Rm / this.speed;
  }
  cycleLen() { return this.tl.cycle; }
  clockStep(T, dt) {
    const r = evalTimeline(this.tl, T + this.tOff, this._r || (this._r = {}));
    const tangent = this.path.tangentAt(r.s, cwv2);
    const yaw = Math.hypot(tangent.x, tangent.z) > 1e-5 ? yawOf(tangent.x, tangent.z) : this.homeYaw;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    if (!this.crush) { // polite: holds still while the hero stands in its way (reactive by request)
      const p = this.ctx.player; const block = p?.pos && r.dir !== 0 && ((p.pos.x - this.pos.x) * fx + (p.pos.z - this.pos.z) * fz) * r.dir > 0.6 && Math.abs((p.pos.x - this.pos.x) * fz - (p.pos.z - this.pos.z) * fx) < 1 && ((p.pos.x - this.pos.x) * fx + (p.pos.z - this.pos.z) * fz) * r.dir < 1.8 && Math.abs(p.pos.y - this.pos.y) < 1.2;
      if (block && this.clock.running) this.clock.stop(); else if (!block && !this.clock.running && !this._ruleStopped) this.clock.start();
    }
    const q = this.path.at(r.s, cwv);
    this.place(q.x, this.groundY(q.x, q.z, q.y) ?? q.y, q.z, yaw, dt, { turnRate: Infinity }); this.dirNow = r.dir;
    if (r.dir === 0 && r.waitLeft < this.wait && r.waitLeft > this.wait - dt * 1.5) { this.poke(-0.3); this.sfx('pound', { pitch: 0.7, volume: 0.35 }); }
  }
  onRuleAction(verb, args) { if (verb === 'motionStop') this._ruleStopped = true; if (verb === 'motionStart') this._ruleStopped = false; return super.onRuleAction(verb, args); }
  animate(dt) { const r = this.rig, v = (this.body.vel.x * Math.sin(this.homeYaw) + this.body.vel.z * Math.cos(this.homeYaw)); this._tread = (this._tread || 0) + v * dt; r.treadMarks.forEach((m, i) => { m.position.z = -0.96 + cwMod((i % 6) * 0.32 + this._tread, 1.92); }); r.head.rotation.y = Math.sin(this.t * 2) * 0.1; if ((this._puff = (this._puff || 0) - dt) <= 0) { this._puff = 0.5; this.fx('smoke', cwv2.set(0, 0, 0).copy(this.pos).add(cwv.set(...LOCALv(this.yaw, -0.3, 1.4, -0.6))), { count: 1, size: 0.5, speed: 1 }); } this.eyeAnim(r.eyes); }
}
function LOCALv(yaw, lx, y, lz) { const [x, z] = LOCAL(yaw, lx, lz); return [x, y, z]; }

// ------------------------------------------------------------------ 10. Pogopod: hops in place on its spring
export class Pogopod extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.38, height: 1.2, bounce: 3 }); const pp = this.props; this.height = Math.max(0.3, num(pp.height, 2.2)); this.air = Math.max(0.2, num(pp.air, 0.9)); this.rest = Math.max(0.1, num(pp.rest, 0.5)); }
  cycleLen() { return this.air + this.rest; }
  clockStep(T, dt) {
    const c = cwMod(T, this._cycleLen); let lift = 0, air = false; this.squat = 0;
    if (c >= this.rest) { const u = (c - this.rest) / this.air; lift = this.height * 4 * u * (1 - u); air = true; } else { const w = Math.min(this.warnT, this.rest); if (c > this.rest - w) this.squat = (c - (this.rest - w)) / Math.max(1e-3, w); }
    const y = (this.groundY(this.home.x, this.home.z, this.home.y) ?? this.home.y) + lift;
    this.place(this.home.x, y, this.home.z, this.homeYaw, dt, { turnRate: Infinity, air });
    if (air !== this._air) { if (air) { this.poke(1.2); this.sfx('spring', { pitch: 1.5, volume: 0.35 }); } else { this.poke(-1); this.fx('dust', this.pos, { count: 4, speed: 2 }); } this._air = air; }
    this.lift = lift; this.telegraph(this.squat);
  }
  onStomp(player, ctx) { if (this.lift < 0.6) return super.onStomp(player, ctx); this.springStomp(2); }
  animate(dt) { const r = this.rig; const sq = this.squat || 0, vy = this.body.vel.y; r.spring.scale.y = clamp(1 - sq * 0.45 + Math.max(0, vy) * 0.05, 0.4, 1.6); r.pod.position.y = 0.45 * r.spring.scale.y; this.eyeAnim(r.eyes); }
}

// ------------------------------------------------------------------ 11. Leapfrog: hops between fixed lily pads along its line, ping-pong
export class Leapfrog extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.36, height: 0.65, bounce: 3 }); const pp = this.props; this.hop = Math.max(0.5, num(pp.hop, 2)); this.len = Math.max(this.hop, num(pp.length, 8)); this.periodS = Math.max(0.5, num(pp.period, 1.2)); this.height = Math.max(0.2, num(pp.height, 1.2)); this.sturdy = !!pp.sturdy; this.hops = Math.max(1, Math.floor(this.len / this.hop + 1e-6)); this._gy = new Map(); }
  init() {
    const f = fwd(this.homeYaw, cwv);
    for (let i = 0; i <= this.hops; i++) { try { const y = this.padY(i); const d = decalDisc(this.ctx.kit, 0.45, 0x5ed17a, 0.45); d.position.set(this.home.x + f.x * this.hop * i, y + 0.03, this.home.z + f.z * this.hop * i); this.addFx(d); } catch (e) {} }
  }
  padY(i) { let y = this._gy.get(i); if (y !== undefined) return y; const f = fwd(this.homeYaw, cwv2); y = this.groundY(this.home.x + f.x * this.hop * i, this.home.z + f.z * this.hop * i, this.home.y, 1.2, 3) ?? this.home.y; this._gy.set(i, y); return y; }
  cycleLen() { return this.period(this.periodS) * 2 * this.hops; }
  clockStep(T, dt) {
    const P = this._cycleLen / (2 * this.hops), o = evalHop({ home: this.home, yaw: this.homeYaw, period: P, hops: this.hops, dist: this.hop, height: this.height, warn: this.warnT }, T, (i) => this.padY(i), this._o || (this._o = {}));
    this.place(o.x, o.y, o.z, o.yaw, dt, { turnRate: Math.PI / 0.25, air: o.air });
    if (o.air !== this._air) { if (o.air) { this.poke(1.1); this.sfx('jump', { pitch: 1.9, volume: 0.3 }); } else { this.poke(-1); this.fx('splash', this.pos, { count: 3, size: 0.4 }); } this._air = o.air; }
    this.squat = o.warn; this.telegraph(o.warn * 0.6);
  }
  onStomp(player, ctx) { if (this.sturdy) return this.springStomp(this.bounceH); return super.onStomp(player, ctx); }
  animate(dt) { const r = this.rig, air = this._air; r.legs.forEach((l) => { l.rotation.x = air ? -0.9 : 0.2 * (this.squat || 0); }); r.body.scale.y = 0.6 * (1 - (this.squat || 0) * 0.25); this.eyeAnim(r.eyes); }
}

// ------------------------------------------------------------------ 12. Stackaroo: drum tower; each stomp knocks off the top drum
export class Stackaroo extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.45, height: 3.5, bounce: 3 }); const pp = this.props;
    this.maxSegs = clamp(Math.round(num(pp.segments, 4)), 1, 6); this.segs = this.maxSegs; this.speed = Math.max(0.2, num(pp.speed, 1.5)); this.range = Math.max(0.5, num(pp.range, 6)); this.pause = Math.max(0, num(pp.pause, 0.3)); this.regrow = Math.max(0, num(pp.regrow, 0)); this.regT = 0; this.flying = [];
    this.setSegs(this.segs);
  }
  setSegs(n) { this.segs = n; const r = this.rig; r.drums.forEach((d, i) => { d.visible = i < n; }); r.faceY = n * STACK_SEG_H; this.body.height = (n * STACK_SEG_H + 0.45) * this.sc; if (r.alert) r.alert.position.y = n * STACK_SEG_H + 1.2; }
  init() { const f = fwd(this.homeYaw, cwv); this.L = Math.max(0.25, walkableExtent(this.ctx, this.home.x, this.home.y, this.home.z, f.x, f.z, this.range, { radius: 0.35 })); this.tl = buildTimeline([0, this.L], this.L, { speed: this.speed, endWait: this.pause + 0.3 }); }
  cycleLen() { return this.tl.cycle; }
  clockStep(T, dt) {
    const r = evalTimeline(this.tl, T, this._r || (this._r = {})), fx = Math.sin(this.homeYaw), fz = Math.cos(this.homeYaw), x = this.home.x + fx * r.s, z = this.home.z + fz * r.s;
    const y = this.groundY(x, z, this.pos.y) ?? this.home.y, d = r.dir || (r.waitLeft < 0.3 ? r.next : r.lastDir) || 1;
    this.place(x, y, z, d > 0 ? this.homeYaw : this.homeYaw + Math.PI, dt, { turnRate: Math.PI / 0.3 });
    if (this.regrow > 0 && this.segs < this.maxSegs) { this.regT += dt; if (this.regT >= this.regrow) { this.regT = 0; this.setSegs(this.segs + 1); this.poke(1.2); this.sfx('pop', { pitch: 1.2 }); this.fx('sparkle', this.center(), { count: 6 }); } }
  }
  onStomp(player, ctx) {
    if (this.invuln > 0) return;
    if (this.segs <= 1) return super.onStomp(player, ctx);
    this.bounceUp(this.bounceH); this.sfx('stomp', { pitch: 1.2 + (this.maxSegs - this.segs) * 0.1 }); this.poke(-0.9); this.regT = 0;
    const top = this.rig.drums[this.segs - 1]; const clone = top.clone(); clone.traverse((o) => { if (o.isMesh) o.userData.noClone = true; });
    const wp = cwv.copy(this.pos).setY(this.pos.y + (this.segs - 1) * STACK_SEG_H * this.sc); clone.position.copy(wp); clone.scale.setScalar(this.sc); this.addFx(clone);
    const p = player?.pos; const away = p ? cwv2.set(this.pos.x - p.x, 0, this.pos.z - p.z) : cwv2.set(0, 0, 1); if (away.lengthSq() < 1e-4) away.set(0, 0, 1); away.normalize();
    this.flying.push({ obj: clone, vel: away.multiplyScalar(6).setY(7).clone(), t: 0 });
    this.fx('star', this.center(), { count: 5 }); this.setSegs(this.segs - 1); this.invuln = 0.25;
  }
  afterPhysics(dt) {}
  animate(dt) {
    const r = this.rig; r.face.position.y += (r.faceY - r.face.position.y) * Math.min(1, dt * 18);
    r.drums.forEach((d, i) => { d.rotation.z = Math.sin(this.t * 10 + i) * 0.03 * Math.min(1, Math.hypot(this.body.vel.x, this.body.vel.z)); });
    r.legs.forEach((l, i) => { l.position.z = 0.06 + Math.sin(this.t * 12 + i * Math.PI) * 0.1 * Math.min(1, Math.hypot(this.body.vel.x, this.body.vel.z)); });
    for (const f of this.flying) { f.t += dt; f.vel.y -= 30 * dt; f.obj.position.addScaledVector(f.vel, dt); f.obj.rotation.x += dt * 8; f.obj.rotation.z += dt * 5; }
    for (const f of this.flying.filter((q) => q.t > 1.2)) { this.removeFx(f.obj); this.fx('poof', f.obj.position, { count: 6 }); }
    this.flying = this.flying.filter((q) => q.t <= 1.2); this.eyeAnim(r.eyes);
  }
  revive() { this.setSegs(this.maxSegs); super.revive(); }
}

// ------------------------------------------------------------------ 13. Popper: mole-flower that pops out of its pot on a timer
export class Popper extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 0.8 }); const pp = this.props; this.height = Math.max(0.5, num(pp.height, 2.5)); this.up = Math.max(0.2, num(pp.up, 1)); this.periodS = Math.max(num(pp.period, 3), 1 + this.up + 0.2); this.polite = pp.polite !== false; this.stompable = false; this.noContact = true; this.diveable = false; this.lift = 0; }
  cycleLen() { return this.period(this.periodS); }
  clockStep(T, dt) {
    const P = this._cycleLen, c = cwMod(T, P), n = Math.floor(T / P);
    if (n !== this._n) { this._n = n; const p = this.ctx.player; this.skip = this.polite && !!p && p.grounded !== false && p.body?.groundCollider?.owner === this; }
    let lift = 0, rattle = 0;
    if (!this.skip) { if (c < 0.4) rattle = c / 0.4; else if (c < 0.7) lift = this.height * smooth((c - 0.4) / 0.3); else if (c < 0.7 + this.up) lift = this.height; else if (c < 1 + this.up) lift = this.height * (1 - smooth((c - 0.7 - this.up) / 0.3)); }
    this.place(this.home.x, this.groundY(this.home.x, this.home.z, this.home.y) ?? this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    if (lift > 0.05 && this.lift <= 0.05) { this.sfx('pop', { pitch: 0.9 }); this.fx('debris', cwv.copy(this.pos).setY(this.pos.y + 0.8), { count: 6, color: 0x4a3322 }); }
    this.lift = lift; this.rattle = rattle; this.noContact = lift < 0.35; this.body.height = (0.75 + lift + 0.55) * this.sc; this.telegraph(rattle);
  }
  onStomp() { if (!this.noContact) this.hurtPlayer(1); }
  animate(dt) {
    const r = this.rig; r.pot.rotation.z = this.rattle ? Math.sin(this.t * 60) * 0.05 * this.rattle : 0;
    r.head.position.y = 0.74 + this.lift - 0.25; r.head.visible = this.lift > 0.02 || this.rattle > 0; r.stalk.scale.y = Math.max(0.01, this.lift - 0.2); r.stalk.visible = this.lift > 0.25;
    r.head.rotation.y += dt * (this.lift > 0.1 ? 3 : 0); r.petals.forEach((p, i) => { p.scale.setScalar(1 + Math.sin(this.t * 14 + i) * 0.08); });
    if (this.rattle && !this.lift) r.head.position.y = 0.5 + this.rattle * 0.12;
  }
}

// ------------------------------------------------------------------ 14. Slamjack: hanging weight; eyes open, slams, rests (ride the top), rises
export class Slamjack extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.9, height: 1.4 }); const pp = this.props; this.H = Math.max(1, num(pp.height, 4)); this.rest = Math.max(0.2, num(pp.rest, 1)); this.periodS = Math.max(0.5, num(pp.period, 4)); this.trigger = pp.trigger === 'proximity' ? 'proximity' : 'time'; this.dropSpeed = 20; this.riseSpeed = 2; this.noContact = true; this.stompable = false; this.contactDamage = 0; this.diveable = false; this.y0 = this.home.y; this.rig.base.position.y = 0; }
  init() {
    this.floorY = this.groundY(this.home.x, this.home.z, this.home.y + 0.2, 0.4, 2) ?? this.home.y;
    this.tDrop = this.H / this.dropSpeed; this.tRise = this.H / this.riseSpeed;
    try { this.shadowDecal = decalStrip(this.ctx.kit, 1.8, 1.8, 0x1b1530, 0.15); this.shadowDecal.position.set(this.home.x, this.floorY + 0.03, this.home.z); this.shadowDecal.rotation.y = this.homeYaw; this.shadowDecal.translateZ(-0.9); this.addFx(this.shadowDecal); } catch (e) {}
    this.anchorY = this.floorY + this.H + 1.4 + 2.5;
    const start=this.home.clone().setY(this.floorY);
    this.path={at:(s,out)=>out.copy(start)};
    if(this.shadowDecal)this.shadowDecal.material=this.shadowDecal.material.clone();
  }
  cycleLen() { return Math.max(this.period(this.periodS), 0.5 + this.tDrop + this.rest + this.tRise + 0.05); }
  seqAt(c) { // local sequence time c -> {y offset, phase}
    if (c < 0.5) return { off: this.H, ph: 'warn', w: c / 0.5 };
    if ((c -= 0.5) < this.tDrop) return { off: this.H - this.dropSpeed * c, ph: 'drop', w: 1 };
    if ((c -= this.tDrop) < this.rest) return { off: 0, ph: 'rest', w: 0 };
    if ((c -= this.rest) < this.tRise) return { off: this.riseSpeed * c, ph: 'rise', w: 0 };
    return { off: this.H, ph: 'hang', w: 0 };
  }
  clockStep(T, dt) {
    let q;
    if (this.trigger === 'time') q = this.seqAt(cwMod(T, this._cycleLen));
    else {
      const p = this.ctx.player; if (this._seq == null && p?.pos) { const l = this.local(p.pos); if (Math.abs(l.x) < 0.9 + 1 && Math.abs(l.z) < 0.9 + 1 && p.pos.y < this.floorY + this.H) this._seq = T; }
      q = this._seq != null ? this.seqAt(T - this._seq) : { off: this.H, ph: 'hang', w: 0 }; if (q.ph === 'hang' && this._seq != null && T - this._seq > 1) this._seq = null;
    }
    const base=this.path.at(0,cwv),frame=this.gravityFrame;
    this.anchorY=base.y+this.H+3.9;
    if(this.shadowDecal){
      const decal=this.shadowDecal,s=this.sc||1;
      decal.position.copy(base);decal.position.y+=.035;
      decal.rotation.set(0,this.homeYaw,0);
      decal.scale.setScalar(s);decal.translateZ(-.9*s);
      if(frame){decal.position.applyQuaternion(frame.q);decal.quaternion.premultiply(frame.q)}
    }
    this.place(base.x,base.y+q.off,base.z,this.homeYaw,dt,{turnRate:Infinity,air:q.ph!=='rest'});
    if (q.ph==='drop'||q.ph==='rest'&&this.ph==='drop')this.crushCheck();
    if (q.ph === 'rest' && this.ph === 'drop') { this.sfx('pound', { pitch: 0.8 }); this.fx('dust', this.pos, { count: 14, speed: 4 }); this.fx('ring', cwv.copy(this.pos).setY(this.floorY + 0.1), { size: 2.2 }); const p = this.ctx.player; const d = p?.pos ? p.pos.distanceTo(this.pos) : 99; if (d < 10) this.shake(0.35 * (1 - d / 10), 220); }
    this.ph = q.ph; this.telegraph(q.ph === 'warn' ? q.w : 0); this.eyesOpen = q.ph === 'warn' || q.ph === 'drop' || q.ph === 'rest';
    if (this.shadowDecal) this.shadowDecal.material.opacity = 0.12 + 0.4 * (1 - q.off / this.H);
  }
  local(p) { const dx = p.x - this.pos.x, dz = p.z - this.pos.z, c = Math.cos(-this.yaw), s = Math.sin(-this.yaw); return { x: dx * c + dz * s, z: -dx * s + dz * c }; }
  crushCheck() {
    const p=this.ctx.player,s=this.sc||1,r=.9*s;
    const target=strikeBox(this,p,r,-r,r,-.05,.6*s);
    if(target){
      const away=cwv.set(target.pos.x-this.pos.x,0,target.pos.z-this.pos.z);
      if(away.lengthSq()<1e-4)away.set(Math.sin(this.yaw),0,Math.cos(this.yaw));
      away.normalize();
      this.hurtPlayer(1, 1.8, cwv2.copy(this.pos).addScaledVector(away, -1));
    }
  }
  animate(dt) {
    const r = this.rig; r.lids.forEach((l) => { l.position.y += ((this.eyesOpen ? 0.3 : 0.1) - l.position.y) * Math.min(1, dt * 20); });
    r.chain.scale.y = Math.max(0.1, this.anchorY - (this.pos.y + 1.4)); r.block.rotation.z = this.ph === 'warn' ? Math.sin(this.t * 50) * 0.02 : 0;
  }
}

// ------------------------------------------------------------------ 15. Bounder: rubber ball bouncing along its lane; arcs fixed in space
export class Bounder extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.48, height: 0.95, bounce: 5 }); const pp = this.props; this.speed = Math.max(0.3, num(pp.speed, 3)); this.height = Math.max(0.2, num(pp.height, 2.5)); this.hopLen = Math.max(0.5, num(pp.hopLen, 3)); this.L = Math.max(this.hopLen, Math.round(Math.max(0.5, num(pp.range, 9)) / this.hopLen) * this.hopLen); this.diveable = false; }
  init() {
    const f = fwd(this.homeYaw, cwv); for (let s = 0; s <= this.L + 1e-6; s += this.hopLen) { try { const d = decalDisc(this.ctx.kit, 0.35, 0xff4d6d, 0.35); const y = this.groundY(this.home.x + f.x * s, this.home.z + f.z * s, this.home.y) ?? this.home.y; d.position.set(this.home.x + f.x * s, y + 0.03, this.home.z + f.z * s); this.addFx(d); } catch (e) {} }
  }
  cycleLen() { return 2 * this.L / this.speed; }
  clockStep(T, dt) {
    const m = cwMod(this.speed * T, 2 * this.L), d = m <= this.L ? m : 2 * this.L - m, dir = m <= this.L ? 1 : -1;
    const f = cwMod(d / this.hopLen, 1), lift = this.height * 4 * f * (1 - f);
    const fx = Math.sin(this.homeYaw), fz = Math.cos(this.homeYaw), x = this.home.x + fx * d, z = this.home.z + fz * d;
    const gy = this.groundY(x, z, this.home.y) ?? this.home.y;
    this.place(x, gy + lift, z, dir > 0 ? this.homeYaw : this.homeYaw + Math.PI, dt, { turnRate: 14, air: lift > 0.05 });
    const low = f < 0.06 || f > 0.94; if (low && !this._low) { this.poke(-1.2); this.sfx('spring', { pitch: 1.8, volume: 0.25 }); } this._low = low;
  }
  onStomp() { this.springStomp(this.bounceH); }
  animate(dt) { const r = this.rig; r.b.rotation.x += Math.hypot(this.body.vel.x, this.body.vel.z) * dt * 2; this.eyeAnim(r.eyes); }
}

// ------------------------------------------------------------------ 16. Carousel Moths: a ring of lantern moths circling the hub
export class Carousel extends ClockworkRig {
  constructor(part, ctx) {
    super(part, ctx, { object3D: buildCarouselHub(ctx.kit) }); const pp = this.props;
    this.count = clamp(Math.round(num(pp.count, 4)), 1, 8); this.radius = Math.max(0.5, num(pp.radius, 2.5)); this.periodS = Math.max(0.5, num(pp.period, 4));
    this.plane = ['horizontal', 'vertical', 'tilted'].includes(pp.plane) ? pp.plane : 'horizontal'; this.breathe = Math.max(0, num(pp.breathe, 0)); this.breatheP = Math.max(0.5, num(pp.breathePeriod, 4)); this.dir = pp.dir === 'cw' ? -1 : 1;
    this.hub = { x: this.pos.x, y: this.pos.y + (this.plane === 'horizontal' ? 1.4 : this.radius + this.breathe + 0.6), z: this.pos.z };
  }
  spawnAll() { this.clock.T0 = this.phase * this.periodS; for (let i = 0; i < this.count; i++) { const q = this.slotPose(this.clock.now(), i, {}); const e = this.spawnMember('cw_moth', q, q.yaw, { touch: this.props.touch === 'X' ? 'X' : 'S' }); if (e) e.slot = i; } }
  slotPose(T, i, out) {
    const th = this.dir * TAU * (T / this.periodS) + (TAU * i) / this.count, R = this.radius + this.breathe * Math.sin(TAU * T / this.breatheP);
    let lx = Math.sin(th) * R, ly = 0, lz = Math.cos(th) * R, tx = Math.cos(th) * this.dir, ty = 0, tz = -Math.sin(th) * this.dir;
    if (this.plane === 'vertical') { ly = lz; lz = 0; ty = tz; tz = 0; }
    else if (this.plane === 'tilted') { const a = 0.6, c = Math.cos(a), s = Math.sin(a); const y2 = lz * s, z2 = lz * c, ty2 = tz * s, tz2 = tz * c; ly = y2; lz = z2; ty = ty2; tz = tz2; }
    const [wx, wz] = LOCAL(this.yaw, lx, lz), [twx, twz] = LOCAL(this.yaw, tx, tz);
    out.x = this.hub.x + wx; out.y = this.hub.y + ly - 0.35; out.z = this.hub.z + wz; out.yaw = Math.hypot(twx, twz) > 0.05 ? yawOf(twx, twz) : this.yaw; out.pitch = ty;
    return out;
  }
}
export class Moth extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.36, height: 0.7 }); this.slot = 0; this.q = {}; if (this.props.touch === 'X') { this.unkillable = true; } }
  clockStep(T, dt) { const c = this.ctrl; if (!c?.slotPose) return; const q = c.slotPose(T, this.slot, this.q); this.place(q.x, q.y, q.z, q.yaw, dt, { turnRate: Infinity, air: true }); this.rig.spin.rotation.x = -Math.atan2(q.pitch || 0, 1) * 0.6; }
  onStomp(player, ctx) { if (this.unkillable) return this.clangStomp(3); return super.onStomp(player, ctx); }
  animate(dt) { const r = this.rig; r.wings.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * Math.sin(this.t * 26 + this.slot) * 0.7; }); r.lamp.scale.setScalar(1 + Math.sin(this.t * 5 + this.slot) * 0.1); this.eyeAnim(r.eyes); }
}

// ------------------------------------------------------------------ part definitions
const CN = (label, def, min, max, step, tip) => ({ type: 'number', label, default: def, min, max, step, tip });
const CB = (label, def, tip) => ({ type: 'bool', label, default: def, tip });
const CS = (label, options, def, tip) => ({ type: 'select', label, options, default: def, tip });
const CT = (label, def, tip) => ({ type: 'text', label, default: def, tip });
const TOUCH_TEXT = { S: 'Stomp it.', B: 'Bounce pad: stomping springs you up, it is never defeated.', P: 'Safe to ride on top.', H: 'Harmful: dodge it.', X: 'Cannot be defeated.' };
// cwProps / CWD / ROUTE_PROPS are exported for franchise clockwork defs (W4-INT, HOOKS3 Wave 4: frost, cloud): build a def with
// CWD({id, label, description, touch: 'SBPHX' letters, props, bounce?, noSync?, ...}) and get the shared clockwork props + text.
export function cwProps(o) {
  const p = {
    phase: CN('Phase', 0, 0, 1, 0.05, 'Where in its cycle it starts (0 to 1). Give neighbours 0, 0.5 or 1/N steps for alternating or wave patterns'),
    warn: CN('Warning time (s)', 0.4, 0, 1.5, 0.05, 'How long it squashes, glows and ticks before each change'),
    sync: CS('Timing', ['time', 'beat'], 'time', 'Beat: one cycle lasts the set number of beats of the level music tempo'),
    beats: CN('Beats per cycle', 4, 1, 32, 1, 'Used when Timing is Beat'),
    respawn: CS('Comes back', ['never', 'seconds'], 'never', 'Seconds: returns to its slot after the respawn time (it always comes back on retry)'),
    respawnTime: CN('Respawn after (s)', 5, 1, 60, 1, 'Used when Comes back is Seconds'),
    combat: CB('Weapons defeat it', false, 'Off: a pure stomp-and-dodge obstacle that weapons bounce off'),
  };
  if (o.bounce != null) p.bounce = CN('Bounce height (m)', o.bounce, 1, 12, 0.5, 'How high it springs you when you land on it');
  if (o.noSync) { delete p.sync; delete p.beats; }
  return p;
}
export const ROUTE_PROPS = (len = 10) => ({
  shape: CS('Route', ['line', 'loop', 'circle', 'track'], 'line', 'Line: straight ahead. Loop: a rectangle around the part. Circle: around the part. Track: a named path track'),
  length: CN('Line length (m)', len, 1, 64, 0.5, 'Route length for the Line shape'),
  width: CN('Loop width (m)', 6, 1, 64, 0.5, 'Rectangle width for the Loop shape'),
  depth: CN('Loop depth (m)', 4, 1, 64, 0.5, 'Rectangle depth for the Loop shape'),
  radius: CN('Circle radius (m)', 3, 0.5, 32, 0.25, 'Radius for the Circle shape'),
  track: CT('Track name', '', 'Name of a Path Track part to follow (Route = Track)'),
});
export const CWD = (o) => ({
  category: 'enemies', scaleMode: 'uniform', hidden: false, clockwork: true,
  emits: ['defeated', 'stomped', 'cycle'], accepts: ['motionStart', 'motionStop', 'motionReverse', 'appear', 'vanish', 'toggle'],
  ...o, description: o.description + (o.touch ? ' ' + o.touch.split('').map((t) => TOUCH_TEXT[t]).join(' ') : '') + ' Same every attempt.',
  tags: ['clockwork', 'obstacle course', 'course', 'pattern', ...(o.tags || [])],
  props: { ...(o.props || {}), ...cwProps(o) },
});
const fwdLine = (len, color = 0x7fd3ff) => gLine([[0, 0.1, 0], [0, 0.1, len]], color);

export const CLOCKWORK_DEFS = [
  CWD({ id: 'cw_trundle', label: 'Trundle', touch: 'S', size: [0.9, 0.9, 1.1], tags: ['beetle', 'pacer', 'walker'],
    description: 'Wind-up beetle: walks straight ahead, pauses, turns around and walks back, forever. Turns early at ledges and walls.',
    props: { range: CN('Walk distance (m)', 6, 0.5, 40, 0.5, 'How far it walks along its facing before turning back'), speed: CN('Speed (m/s)', 2, 0.2, 8, 0.1, 'Walking speed'), pause: CN('Pause at ends (s)', 0.3, 0, 5, 0.05, 'Rest before the 0.3 s turn'), ledge: CS('At ledges', ['turn', 'ignore', 'fall'], 'turn', 'Turn: turns back early at ledges and walls. Ignore: walks the full distance on thin air. Fall: walks off and drops') },
    buildMesh: (part, kit) => buildTrundle(kit), create: (part, ctx) => new Trundle(part, ctx),
    editorGizmo: (part) => { const L = num(part.props?.range, 6); const t = []; for (let s = 0; s <= L; s += num(part.props?.speed, 2)) t.push([0, 0.1, s]); return gGroup(fwdLine(L), gTicks(t)); } }),
  CWD({ id: 'cw_hemcrawler', label: 'Hemcrawler', touch: 'HS', size: [0.7, 0.5, 1.0], tags: ['caterpillar', 'crawler', 'block', 'edge'],
    description: 'Sucker-footed caterpillar that crawls all the way around the block it sits on: top, front side, underside, back side. Spiny back hurts; stomp it only while it is on top.',
    props: { speed: CN('Speed (m/s)', 1.5, 0.2, 6, 0.1, 'Crawling speed (no pauses)'), dir: CS('Direction', ['cw', 'ccw'], 'cw', 'Cw: starts crawling forward over the front edge. Ccw: starts backward') },
    buildMesh: (part, kit) => buildHemcrawler(kit), create: (part, ctx) => new Hemcrawler(part, ctx),
    editorGizmo: () => gGroup(gLine([[0, 0.1, 0], [0, 0.1, 1.2], [0, -0.6, 1.4]], 0x7fd3ff)) }),
  CWD({ id: 'cw_boxstep', label: 'Boxstep', touch: 'S', size: [0.8, 1.1, 0.8], tags: ['robot', 'grid', 'program', 'steps'],
    description: 'One-wheel cube robot that runs a step program on a grid: F forward, L / R turn then step, B back, W wait. Its eyes look where it turns next.',
    props: { steps: CT('Step program', 'FFRFFRFFRFFR', 'Letters F L R B W, repeated forever. A program that does not come home plays back and forth'), cell: CN('Cell size (m)', 1, 0.25, 4, 0.25, 'Length of one step'), stepTime: CN('Step time (s)', 0.5, 0.15, 3, 0.05, 'Half sliding, half resting') },
    buildMesh: (part, kit) => buildBoxstep(kit), create: (part, ctx) => new Boxstep(part, ctx),
    editorGizmo: (part) => { // trace the program on the grid
      const prog = String(part.props?.steps ?? 'FFRFFRFFRFFR').toUpperCase().replace(/[^FLRBW]/g, ''), c = num(part.props?.cell, 1), dirs = [[0, 1], [1, 0], [0, -1], [-1, 0]];
      let x = 0, z = 0, h = 0; const pts = [[0, 0.1, 0]];
      for (let rep = 0; rep < 4; rep++) { for (const ch of prog) { if (ch === 'L') h = (h + 1) % 4; if (ch === 'R') h = (h + 3) % 4; if ('FLR'.includes(ch)) { x += dirs[h][0]; z += dirs[h][1]; } if (ch === 'B') { x -= dirs[h][0]; z -= dirs[h][1]; } pts.push([x * c, 0.1, z * c]); } if (!x && !z && !h) break; }
      return gGroup(gLine(pts, 0x7fd3ff), gTicks(pts.slice(1), 0xffffff, 0.15));
    } }),
  CWD({ id: 'cw_conga', label: 'Conga Line', touch: 'S', size: [1, 0.8, 1], scaleMode: 'none', tags: ['lantern', 'bugs', 'train', 'parade', 'group'],
    description: 'A line of bobbing lantern bugs: the leader walks the route and each follower steps where the leader was a moment earlier. Stomp one and the rest close up.',
    props: { ...ROUTE_PROPS(10), count: CN('Bugs', 5, 1, 16, 1, 'How many bugs in the line'), gap: CN('Gap (s)', 0.45, 0.15, 3, 0.05, 'Delay between one bug and the next'), speed: CN('Speed (m/s)', 2.5, 0.2, 10, 0.1, 'Walking speed'), repeat: CS('Line / track ends', ['pingpong', 'loop'], 'pingpong', 'Pingpong: turns around at the ends. Loop: jumps back to the start (closed routes always loop)'), armoredLead: CB('Armoured leader', false, 'The bug at the front wears a spiked helmet and cannot be stomped') },
    buildMesh: (part, kit) => { const g = new THREE.Group(); const r = routeLocalPts(part.props || {}); const P = makePath({ pts: r.pts, closed: r.closed }); const n = clamp(Math.round(num(part.props?.count, 5)), 1, 16), gap = num(part.props?.gap, 0.45) * num(part.props?.speed, 2.5);
      for (let i = 0; i < n; i++) { const s = r.closed ? cwMod(-i * gap, P.length) : pingpong(-i * gap, P.length); const p = P.at(s, {}); const b = buildCongaBug(kit, { props: { armored: !!part.props?.armoredLead && i === 0 } }); b.position.set(p.x, p.y, p.z); g.add(b); } return g; },
    create: (part, ctx) => new CongaTrain(part, ctx), editorGizmo: (part) => gRoute(part) }),
  CWD({ id: 'cw_sidler', label: 'Sidler', touch: 'HS', size: [1.4, 0.9, 1], tags: ['crab', 'knight', 'side', 'slide'],
    description: 'Crab-knight that slides side to side and never turns: the spiked visor in front hurts, its sides and back are safe, stomp its shell.',
    props: { range: CN('Slide width (m)', 4, 0, 30, 0.5, 'Total side-to-side distance'), period: CN('Period (s)', 3, 0.4, 30, 0.1, 'Seconds for one full left-right-back cycle'), ease: CS('Motion', ['sine', 'linear'], 'sine', 'Sine: slows at the ends. Linear: constant speed') },
    buildMesh: (part, kit) => buildSidler(kit), create: (part, ctx) => new Sidler(part, ctx),
    editorGizmo: (part) => { const h = num(part.props?.range, 4) / 2; return gGroup(gLine([[-h, 0.1, 0], [h, 0.1, 0]]), gTicks([[-h, 0.1, 0], [h, 0.1, 0]], 0xffd23f)); } }),
  CWD({ id: 'cw_ramrail', label: 'Ramrail', touch: 'HSX', size: [0.9, 1.1, 1.3], tags: ['ram', 'dash', 'charge', 'groove'],
    description: 'Iron ram on a floor groove: waits, shakes for half a second, dashes down the groove, then walks back slowly. Its horns hurt; stomp it only while it walks back.',
    props: { range: CN('Dash length (m)', 8, 1, 40, 0.5, 'Length of the groove (stops early at walls and ledges)'), dashSpeed: CN('Dash speed (m/s)', 12, 2, 30, 0.5, 'Charging speed'), returnSpeed: CN('Return speed (m/s)', 2, 0.3, 10, 0.1, 'Walking-back speed'), pause: CN('Wait before dash (s)', 1.2, 0.3, 10, 0.1, 'The last 0.5 s of it is the shaking warning') },
    buildMesh: (part, kit) => buildRamrail(kit), create: (part, ctx) => new Ramrail(part, ctx), editorGizmo: (part) => fwdLine(num(part.props?.range, 8), 0xff6b6b) }),
  CWD({ id: 'cw_whirligig', label: 'Whirligig', touch: 'BH', size: [1.3, 1.2, 1.3], bounce: 4, tags: ['top', 'spinning', 'figure eight'],
    description: 'Spinning top tracing a figure-eight. The rim hurts; its smiling knob is a springboard.',
    props: { a: CN('Width (m)', 3, 0, 20, 0.25, 'Half-width of the figure-eight (side to side)'), b: CN('Depth (m)', 1.5, 0, 20, 0.25, 'Half-depth of the figure-eight (front to back)'), period: CN('Period (s)', 6, 0.5, 60, 0.5, 'Seconds per figure-eight') },
    buildMesh: (part, kit) => buildWhirligig(kit), create: (part, ctx) => new Whirligig(part, ctx),
    editorGizmo: (part) => { const a = num(part.props?.a, 3), b = num(part.props?.b, 1.5), pts = []; for (let i = 0; i <= 64; i++) { const t = (i / 64) * TAU; pts.push([a * Math.sin(t), 0.1, b * Math.sin(2 * t)]); } return gLine(pts); } }),
  CWD({ id: 'cw_rollstone_chute', label: 'Rollstone Chute', touch: 'HX', size: [1.6, 2.2, 1.4], scaleMode: 'none', tags: ['boulder', 'stone', 'roll', 'spawner', 'barrel'],
    description: 'Barrel that releases a grinning stone ball on a timer. Each stone rolls down its route, speeds up on every drop, rolls off the end and shatters. Jump over them.',
    props: { ...ROUTE_PROPS(12), period: CN('Every (s)', 4, 0.5, 30, 0.25, 'Seconds between stones'), speed: CN('Roll speed (m/s)', 5, 0.5, 20, 0.5, 'Start speed (+20% per metre of drop)'), live: CN('Max stones', 4, 1, 12, 1, 'The oldest stone shatters when a new one would go over this'), size: CN('Stone size', 1, 0.5, 3, 0.25, 'Stone scale (1 = 1 m)') },
    colliders: () => [boxCollider(1.5, 1.9, 1.4, [0, 0, 0])],
    buildMesh: (part, kit) => buildRollChute(kit), create: (part, ctx) => new RollChute(part, ctx),
    editorGizmo: (part) => { const g = gRoute({ props: { ...part.props, shape: part.props?.shape === 'track' ? 'line' : part.props?.shape } }, 0xff6b6b); g.position.z = 0.9; return g; } }),
  CWD({ id: 'cw_dozer', label: 'Dozer', touch: 'P', size: [1.6, 1.0, 2.1], tags: ['bulldozer', 'bulldog', 'platform', 'push', 'ride'],
    description: 'Bulldog bulldozer: drives forward until a wall or ledge, waits, reverses to the other end. Pushes without hurting; its flat deck is a moving platform. Only squashes you against a wall.',
    props: { speed: CN('Speed (m/s)', 1.2, 0.2, 8, 0.1, 'Driving speed'), wait: CN('Wait at ends (s)', 1, 0, 10, 0.1, 'Pause before reversing'), range: CN('Max travel (m)', 20, 1, 64, 1, 'Furthest it drives each way'), crush: CB('Squashes against walls', true, 'Off: it holds still while you stand in its way') },
    colliders: () => [boxCollider(1.4, 0.98, 2.0, [0, 0, 0])],
    buildMesh: (part, kit) => buildDozer(kit), create: (part, ctx) => new Dozer(part, ctx),
    editorGizmo: (part) => fwdLine(Math.min(8, num(part.props?.range, 20)), 0x7fd3ff) }),
  CWD({ id: 'cw_pogopod', label: 'Pogopod', touch: 'SH', size: [0.8, 1.2, 0.8], bounce: 3, tags: ['spring', 'hop', 'pod', 'seed'],
    description: 'Seed pod on a spring that hops in place to a fixed height. Run underneath while it is up, or stomp it when it lands. Do not be under it when it comes down.',
    props: { height: CN('Hop height (m)', 2.2, 0.3, 10, 0.1, 'Top of each hop'), air: CN('Air time (s)', 0.9, 0.2, 5, 0.05, 'Seconds in the air per hop'), rest: CN('Rest (s)', 0.5, 0.1, 5, 0.05, 'Seconds on the ground between hops') },
    buildMesh: (part, kit) => buildPogopod(kit), create: (part, ctx) => new Pogopod(part, ctx),
    editorGizmo: (part) => gGroup(gLine([[0, 0.1, 0], [0, 0.1 + num(part.props?.height, 2.2), 0]], 0x7fd3ff), gTicks([[0, num(part.props?.height, 2.2) + 1.2, 0]], 0xffd23f)) }),
  CWD({ id: 'cw_leapfrog', label: 'Leapfrog', touch: 'S', size: [0.8, 0.7, 0.9], bounce: 3, tags: ['frog', 'paper', 'hop', 'lily pad'],
    description: 'Paper frog that makes one exact hop every beat between marked lily pads along its line, turning around at the ends. It can hop gaps shorter than its hop.',
    props: { hop: CN('Hop length (m)', 2, 0.5, 8, 0.25, 'Distance of each hop (pads are this far apart)'), length: CN('Line length (m)', 8, 0.5, 64, 0.5, 'Length of its line of pads'), period: CN('Hop every (s)', 1.2, 0.5, 10, 0.1, 'One hop per period (0.6 s in the air)'), height: CN('Hop height (m)', 1.2, 0.2, 6, 0.1, 'Arc height'), sturdy: CB('Sturdy', false, 'On: a bounce pad that cannot be stomped flat') },
    buildMesh: (part, kit) => buildLeapfrog(kit, part), create: (part, ctx) => new Leapfrog(part, ctx),
    editorGizmo: (part) => { const h = Math.max(0.5, num(part.props?.hop, 2)), n = Math.max(1, Math.floor(Math.max(h, num(part.props?.length, 8)) / h + 1e-6)), g = new THREE.Group(); for (let i = 0; i < n; i++) g.add(gLine(gArc([0, 0.1, i * h], [0, 0.1, (i + 1) * h], num(part.props?.height, 1.2)))); return g; } }),
  CWD({ id: 'cw_stackaroo', label: 'Stackaroo', touch: 'SH', size: [0.9, 3.5, 0.9], bounce: 3, tags: ['tower', 'drums', 'stack', 'pacer'],
    description: 'Tower of spiky drums with a face on top, pacing like a Trundle. Each stomp knocks off the top drum; the sides hurt. Knock off the last drum to defeat it.',
    props: { segments: CN('Drums', 4, 1, 6, 1, 'Stack height (0.8 m per drum)'), speed: CN('Speed (m/s)', 1.5, 0.2, 6, 0.1, 'Walking speed'), range: CN('Walk distance (m)', 6, 0.5, 40, 0.5, 'Pacing distance along its facing'), pause: CN('Pause at ends (s)', 0.3, 0, 5, 0.05, 'Rest before turning'), regrow: CN('Regrow every (s)', 0, 0, 60, 1, 'Grows a drum back after this long (0 = never)') },
    buildMesh: (part, kit) => buildStackaroo(kit, part), create: (part, ctx) => new Stackaroo(part, ctx), editorGizmo: (part) => fwdLine(num(part.props?.range, 6)) }),
  CWD({ id: 'cw_popper', label: 'Popper', touch: 'HP', size: [1, 1, 1], noSync: false, tags: ['flower', 'pot', 'mole', 'timed', 'gate'],
    description: 'Mole-flower in a pot: rattles, pops up high, stays up, sinks back. The pot is a safe step while it is down. Polite poppers wait while you stand on the pot.',
    props: { period: CN('Period (s)', 3, 1, 30, 0.25, 'Seconds per pop cycle'), height: CN('Pop height (m)', 2.5, 0.5, 8, 0.25, 'How high the flower rises'), up: CN('Time up (s)', 1, 0.2, 10, 0.1, 'Seconds at full height'), polite: CB('Polite', true, 'Does not pop while you stand on its pot') },
    colliders: () => [boxCollider(0.95, 0.76, 0.95, [0, 0, 0])],
    buildMesh: (part, kit) => buildPopper(kit), create: (part, ctx) => new Popper(part, ctx),
    editorGizmo: (part) => gLine([[0, 0.8, 0], [0, 0.8 + num(part.props?.height, 2.5), 0]], 0xff6b6b) }),
  CWD({ id: 'cw_slamjack', label: 'Slamjack', touch: 'HP', size: [1.8, 1.4, 1.8], scaleMode: 'none', tags: ['crusher', 'weight', 'slam', 'chain', 'timed'],
    description: 'Square weight with sleepy eyes on a chain. On its timer the eyes open, it slams down, rests (ride its top), then winches back up. Never be under it.',
    props: { height: CN('Hang height (m)', 4, 1, 20, 0.25, 'Gap between the floor and the hanging weight'), rest: CN('Rest on floor (s)', 1, 0.2, 10, 0.1, 'Seconds it sits on the floor'), period: CN('Period (s)', 4, 0.5, 60, 0.25, 'Seconds per slam (at least the time it needs)'), trigger: CS('Trigger', ['time', 'proximity'], 'time', 'Time: slams on its clock. Proximity: slams when you come within 1 m of its shadow') },
    colliders: () => [boxCollider(1.8, 1.4, 1.8, [0, 0, 0])],
    buildMesh: (part, kit) => { const g = buildSlamjack(kit); const H = num(part.props?.height, 4); g.userData.rig.base.position.y = H; g.userData.rig.chain.scale.y = 3; return g; },
    create: (part, ctx) => new Slamjack(part, ctx),
    editorGizmo: () => { const s = 0.9; return gLine([[-s, 0.05, -s], [s, 0.05, -s], [s, 0.05, s], [-s, 0.05, s]], 0xff6b6b, true); } }),
  CWD({ id: 'cw_bounder', label: 'Bounder', touch: 'BH', size: [1, 1, 1], bounce: 5, tags: ['ball', 'rubber', 'bounce', 'lane'],
    description: 'Rubber ball with a stitched grin bouncing up and down its lane. Its bounces land on the same marked spots every pass. Bounce off its top for a big boost; the sides hurt.',
    props: { range: CN('Lane length (m)', 9, 1, 64, 0.5, 'Rounded to whole bounces'), speed: CN('Speed (m/s)', 3, 0.3, 12, 0.1, 'Horizontal speed'), height: CN('Bounce height (m)', 2.5, 0.2, 10, 0.1, 'Top of each arc'), hopLen: CN('Bounce length (m)', 3, 0.5, 12, 0.25, 'Distance between landings') },
    buildMesh: (part, kit) => buildBounder(kit), create: (part, ctx) => new Bounder(part, ctx),
    editorGizmo: (part) => { const hl = Math.max(0.5, num(part.props?.hopLen, 3)), L = Math.max(hl, Math.round(num(part.props?.range, 9) / hl) * hl), g = new THREE.Group(); for (let s = 0; s < L - 1e-6; s += hl) g.add(gLine(gArc([0, 0.1, s], [0, 0.1, s + hl], num(part.props?.height, 2.5)))); return g; } }),
  CWD({ id: 'cw_carousel', label: 'Carousel Moths', touch: 'S', size: [1, 2, 1], scaleMode: 'none', tags: ['moths', 'ring', 'orbit', 'circle', 'lantern'],
    description: 'A ring of lantern moths circling their hub post, evenly spaced. Stomp one and the others keep their places. Lay the ring flat, stand it up, or tilt it.',
    props: { count: CN('Moths', 4, 1, 8, 1, 'How many moths on the ring'), radius: CN('Radius (m)', 2.5, 0.5, 16, 0.25, 'Ring radius'), period: CN('Lap time (s)', 4, 0.5, 60, 0.25, 'Seconds per lap'), dir: CS('Direction', ['ccw', 'cw'], 'ccw', 'Which way the ring turns seen from above or from the front'), plane: CS('Ring', ['horizontal', 'vertical', 'tilted'], 'horizontal', 'Flat, standing up across its facing, or tilted'), breathe: CN('Breathe (m)', 0, 0, 8, 0.25, 'The radius swells and shrinks by this much'), breathePeriod: CN('Breathe period (s)', 4, 0.5, 60, 0.5, 'Seconds per swell'), touch: CS('Moths', ['S', 'X'], 'S', 'S: stompable. X: cannot be defeated (stomping just bounces off)') },
    buildMesh: (part, kit) => { const g = buildCarouselHub(kit); const pp = part.props || {}; const n = clamp(Math.round(num(pp.count, 4)), 1, 8), R = num(pp.radius, 2.5), pl = pp.plane || 'horizontal', hy = pl === 'horizontal' ? 1.4 : R + num(pp.breathe, 0) + 0.6;
      for (let i = 0; i < n; i++) { const th = (TAU * i) / n; let x = Math.sin(th) * R, y = 0, z = Math.cos(th) * R; if (pl === 'vertical') { y = z; z = 0; } else if (pl === 'tilted') { y = z * Math.sin(0.6); z *= Math.cos(0.6); } const m = buildMoth(kit); m.position.set(x, hy + y - 0.35, z); g.add(m); }
      return g; },
    create: (part, ctx) => new Carousel(part, ctx),
    editorGizmo: (part) => { const pp = part.props || {}, R = num(pp.radius, 2.5), pl = pp.plane || 'horizontal', hy = pl === 'horizontal' ? 1.4 : R + num(pp.breathe, 0) + 0.6, pts = []; for (let i = 0; i <= 64; i++) { const th = (i / 64) * TAU; let x = Math.sin(th) * R, y = 0, z = Math.cos(th) * R; if (pl === 'vertical') { y = z; z = 0; } else if (pl === 'tilted') { y = z * Math.sin(0.6); z *= Math.cos(0.6); } pts.push([x, hy + y, z]); } return gLine(pts); } }),
  // members spawned by the rigs above (hidden from the palette)
  CWD({ id: 'cw_conga_bug', label: 'Conga Bug', touch: 'S', hidden: true, size: [0.8, 0.8, 0.9], description: 'One lantern bug of a Conga Line (spawned by the line; it walks where the bug ahead of it was a moment ago).', buildMesh: (part, kit) => buildCongaBug(kit, part), create: (part, ctx) => new CongaBug(part, ctx) }),
  CWD({ id: 'cw_rollstone', label: 'Rollstone', touch: 'HX', hidden: true, size: [1, 1, 1], description: 'Grinning stone ball released by a Rollstone Chute: rolls its route, speeds up on drops and shatters at the end.', buildMesh: (part, kit) => buildRollstone(kit), create: (part, ctx) => new Rollstone(part, ctx) }),
  CWD({ id: 'cw_moth', label: 'Lantern Moth', touch: 'S', hidden: true, size: [0.8, 0.7, 0.8], description: 'One lantern moth of a Carousel Moths ring (spawned by the ring; it keeps its slot even when its neighbours are stomped).', buildMesh: (part, kit) => buildMoth(kit), create: (part, ctx) => new Moth(part, ctx) }),
];
