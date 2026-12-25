import {beginWave,wavePose} from '../play/orbits.js';
// Stream C. Enemy behaviours (Actor subclasses). Each class gets its rig from its def's buildMesh (enemies_models.js).
import * as THREE from 'three';
import { EnemyBase, fwd, yawOf, num, UP, styleFor, rand, rnd } from './enemies_base.js';
import { clamp, wrapAngle } from '../core/math.js';

const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const legSwing = (t, i) => Math.sin(t + (i % 2 ? Math.PI : 0));

// ======================= patrolling ground walker (shared by Wobbler, Prickle, Shellby) =======================
export class Patroller extends EnemyBase {
  constructor(part, ctx, opts) {
    super(part, ctx, opts);
    this.speed = num(this.props.speed, opts.speed ?? 2);
    this.patrol = num(this.props.patrol, 4);
    this.axis = fwd(this.yaw).clone();
    this.turnT = 0; this.turnTarget = this.yaw;
    this.setState('patrol');
  }
  startTurn(toYaw) { if (this.turnT > 0) return; this.turnT = 0.4; this.turnTarget = toYaw ?? this.yaw + Math.PI; this.poke(-0.6); }
  patrolStep(dt, speed = this.speed) {
    if (this.turnT > 0) { this.turnT -= dt; this.stopH(dt, 40); this.turnToward(this.turnTarget, 9, dt); return; }
    this.walk(speed);
    if (this.ledgeAhead(0.4)) { this.startTurn(); return; }
    if (this.patrol > 0) {
      const along = v1.copy(this.pos).sub(this.home).dot(this.axis);
      const heading = fwd(this.yaw, v2).dot(this.axis);
      if (Math.abs(along) > this.patrol && Math.sign(along) === Math.sign(heading)) this.startTurn(yawOf(-Math.sign(along) * this.axis.x, -Math.sign(along) * this.axis.z));
    }
  }
  afterPhysics(dt) { if (this.state === 'patrol' && this.turnT <= 0 && this.wallHit(dt)) this.startTurn(); }
  onCarryYaw(a) { this.axis.applyAxisAngle(UP, a); }
  waddle(feet, rate = 10, amt = 0.1) {
    const moving = Math.min(1, Math.hypot(this.body.vel.x, this.body.vel.z) / 2);
    this.rig.spin.rotation.z = Math.sin(this.t * rate) * amt * moving;
    if (feet) feet.forEach((f, i) => { f.position.y = 0.07 + Math.max(0, legSwing(this.t * rate, i)) * 0.08 * moving; });
  }
}

// ======================= 1. Wobbler: patrols, notices you, gives chase =======================
export class Wobbler extends Patroller {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.0, speed: 2 }); this.chase = this.props.chase ?? true; }
  think(dt) {
    const d = this.toPlayer(v1); const dy = this.playerDY();
    const roused = this.roused, sees = this.chase && d < (roused ? 13 : 6) && Math.abs(dy) < 2.5; // roused: another foe near it was hit (systems/alarm.js)
    if (this.state === 'patrol' && sees && roused) this.setState('chase');
    if (this.state === 'patrol' && sees) { this.setState('notice'); this.showAlert(); if (this.body.grounded) this.body.vel.y = 5; this.sfx('jump', { pitch: 1.8, volume: 0.4 }); }
    if (this.state === 'notice') { this.stopH(dt); this.turnToPlayer(10, dt); if (this.stateT > 0.45) this.setState('chase'); return; }
    if (this.state === 'chase') {
      if (d > (roused ? 14 : 9) || !this.plr()) { this.setState('patrol'); return; }
      if (!this.myTurn()) { this.circleHero(dt); return; }
      this.turnToPlayer(4, dt);
      if (this.ledgeAhead(0.3)) this.stopH(dt, 40); else this.walk((this.speed < 0.5 ? 2 : this.speed) * 1.7); // one that stands guard (speed 0) runs like the others once it is after him
      return;
    }
    this.patrolStep(dt);
  }
  animate(dt) {
    const r = this.rig; this.waddle(r.feet, this.state === 'chase' ? 16 : 10, 0.14);
    r.sprout.rotation.z = Math.sin(this.t * 3) * 0.2; r.sprout.rotation.x = Math.sin(this.t * 2.3) * 0.1;
    r.body.scale.y = 0.92 + Math.sin(this.t * 4) * 0.02;
    this.eyeAnim(r.eyes);
  }
}

// ======================= 2. Ramrod: telegraphed charge =======================
export class Ramrod extends EnemyBase {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.6, height: 1.15 });
    this.dashSpeed = num(this.props.speed, 12); this.sight = num(this.props.sight, 10); this.cd = 0; this.dustT = 0;
    this.glowColor.setHex(0xff2020); this.setState('idle');
  }
  think(dt) {
    const d = this.toPlayer(v1); const dy = this.playerDY(); this.cd -= dt;
    switch (this.state) {
      case 'idle': {
        this.stopH(dt, 20);
        // lazy grazing wander around home; between two charges, or waiting for its turn, it keeps its eyes on him instead
        const near = d < this.sight + (this.roused ? 4 : 0) && Math.abs(dy) < 3; if (near) this.turnToPlayer(3, dt);
        if (!near && this.stateT > 2.5) { this.setState('wander'); this.turnTarget = this.homeYaw + rnd(-1.2, 1.2); }
        if (near && this.cd <= 0 && this.myTurn(12)) { this.setState('aim'); this.showAlert(); this.sfx('whoosh', { pitch: 0.6, volume: 0.5 }); }
        break;
      }
      case 'wander': {
        this.turnToward(this.turnTarget, 3, dt);
        if (this.ledgeAhead(0.4) || this.pos.distanceTo(this.home) > 3 && this.stateT > 0.4) { this.turnTarget = yawOf(this.home.x - this.pos.x, this.home.z - this.pos.z); }
        this.walk(1.2); if (this.stateT > 1.6 || d < this.sight + (this.roused ? 4 : 0) && Math.abs(dy) < 3) this.setState('idle'); // idle looks at him
        break;
      }
      case 'aim': this.stopH(dt, 40); this.turnToPlayer(8, dt); if (this.stateT > 0.35) this.setState('paw'); break;
      case 'paw': {
        this.stopH(dt, 40); this.turnToPlayer(2.5, dt);
        this.glow = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(this.stateT * 22));
        this.dustT -= dt; if (this.dustT <= 0) { this.dustT = 0.22; this.fx('dust', v2.copy(this.pos).addScaledVector(fwd(this.yaw), 0.45), { count: 4, speed: 2 }); this.sfx('land', { pitch: 0.7, volume: 0.35 }); }
        if (this.stateT > 0.95) { this.setState('dash'); this.glow = 0.6; this.sfx('whoosh', { pitch: 0.8 }); this.poke(1.0); }
        break;
      }
      case 'dash': {
        this.walk(this.dashSpeed); this.glow = Math.max(0, this.glow - dt);
        this.dustT -= dt; if (this.dustT <= 0) { this.dustT = 0.08; this.fx('dust', this.pos, { count: 2, speed: 1.5 }); }
        if (this.ledgeAheadFast(this.dashSpeed)) { this.setState('skid'); this.sfx('land', { pitch: 0.6 }); this.body.vel.x *= 0.4; this.body.vel.z *= 0.4; }
        else if (this.stateT > 1.3) this.setState('skid');
        break;
      }
      case 'skid': this.stopH(dt, 25); if (this.ledgeAhead(0.1)) { this.body.vel.x = this.body.vel.z = 0; } this.glow = 0; if (this.stateT > 0.7) { this.setState('idle'); this.cd = 1.0; this.releaseTurn(1.5); } break;
      case 'stunned': this.stopH(dt, 40); if (this.stateT > 1.8) { this.rig.dizzy.visible = false; this.setState('idle'); this.cd = 0.8; this.releaseTurn(1); } break;
    }
  }
  onBrawlEnd() { this.setState('idle'); this.cd = 0.7; }
  afterPhysics(dt) {
    if (this.state === 'dash' && this.stateT > 0.05 && this.wallHit(dt)) {
      this.setState('stunned'); this.glow = 0; this.rig.dizzy.visible = true;
      this.body.vel.x = -Math.sin(this.yaw) * 3; this.body.vel.z = -Math.cos(this.yaw) * 3; this.body.vel.y = 4;
      this.poke(-1.5); this.shake(0.3, 200); this.sfx('pound', { pitch: 1.2 }); this.fx('star', v2.copy(this.pos).addScaledVector(fwd(this.yaw), 0.7).setY(this.pos.y + 0.8), { count: 6 });
    }
  }
  animate(dt) {
    const r = this.rig; const sp = Math.hypot(this.body.vel.x, this.body.vel.z);
    const rate = this.state === 'dash' ? 28 : 9; const amt = Math.min(1, sp / 2) * (this.state === 'dash' ? 0.9 : 0.5);
    r.legs.forEach((l, i) => { l.rotation.x = legSwing(this.t * rate, i + (i > 1 ? 1 : 0)) * amt; });
    if (this.state === 'paw') { r.legs[0].rotation.x = -0.6 + Math.sin(this.stateT * 20) * 0.6; r.head.rotation.x = 0.25; r.spin.rotation.x = 0.06; }
    else { r.head.rotation.x = this.state === 'dash' ? 0.35 : Math.sin(this.t * 1.5) * 0.06 + (this.state === 'idle' ? 0.25 + Math.sin(this.t * 3) * 0.1 : 0); r.spin.rotation.x = this.state === 'dash' ? 0.12 : 0; }
    r.head.rotation.z = this.state === 'stunned' ? Math.sin(this.t * 8) * 0.25 : 0;
    r.wool.scale.y = 1 + Math.sin(this.t * 3) * 0.03;
    this.eyeAnim(r.eyes);
  }
}

// ======================= 3. Flit: hovering swooper (ignores gravity) =======================
export class Flit extends EnemyBase {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.4, height: 0.9, gravity: 0 });
    this.gravity = 0; this.R = num(this.props.radius, 2); this.swoops = this.props.swoop ?? true; this.cd = 1; this.target = new THREE.Vector3();
    this.setState('hover');
  }
  think(dt) {
    const v = this.body.vel; this.cd -= dt;
    const p = this.plr(); const d = this.toPlayer(v1);
    if (this.state === 'hover') {
      const a = this.t * 0.7;
      this.target.set(this.home.x + Math.cos(a) * this.R, this.home.y + Math.sin(this.t * 2.2) * 0.35, this.home.z + Math.sin(a) * this.R);
      v.copy(this.target).sub(this.pos).multiplyScalar(2.5);
      if (v.length() > 5) v.setLength(5);
      if (d > 0.2 && d < 12) this.turnToPlayer(4, dt); else this.turnToward(yawOf(v.x, v.z), 4, dt);
      if (this.swoops && p && this.cd <= 0 && d < 8 && p.pos.y < this.pos.y - 0.5 && p.pos.y > this.pos.y - 9) { this.setState('windup'); this.showAlert(0.6); this.sfx('whoosh', { pitch: 1.6, volume: 0.5 }); }
    } else if (this.state === 'windup') {
      v.set(0, 2.2, 0); this.turnToPlayer(10, dt); this.glow = 0.5 + 0.4 * Math.sin(this.stateT * 30);
      if (this.stateT > 0.6) {
        this.glow = 0; if (!p) { this.setState('return'); return; }
        v.copy(p.pos).add(v2.set(0, 0.4, 0)).sub(this.pos).setLength(11); this.setState('swoop'); this.sfx('whoosh', { pitch: 1.2 });
      }
    } else if (this.state === 'swoop') {
      this.turnToward(yawOf(v.x, v.z), 8, dt);
      if (this.stateT > 1.0 || this.body.grounded) { this.setState('return'); this.cd = 2.5; }
    } else if (this.state === 'return') {
      v.copy(this.home).sub(this.pos); const dist = v.length(); v.setLength(Math.min(4.5, dist * 2 + 0.5));
      this.turnToward(yawOf(v.x, v.z), 5, dt);
      if (dist < 0.4 || this.stateT > 5) this.setState('hover');
    }
  }
  afterPhysics(dt) { if (this.state === 'swoop' && this.wallHit(dt)) { this.setState('return'); this.cd = 2.5; this.poke(-0.8); } }
  animate(dt) {
    const r = this.rig; const fast = this.state === 'windup' ? 3 : this.state === 'swoop' ? 0.4 : 1;
    r.rotor.rotation.y += dt * 14 * fast;
    r.wings.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * Math.sin(this.t * 22 * Math.max(1, fast)) * 0.6; });
    r.spin.rotation.x = this.state === 'swoop' ? 0.7 : Math.sin(this.t * 2.2) * 0.08;
    this.eyeAnim(r.eyes);
  }
}

// ======================= 4. Shellby: stomp into shell, kick it =======================
export class Shellby extends Patroller {
  constructor(part, ctx, startMode) {
    super(part, ctx, { radius: 0.5, height: 0.85, speed: 1.6 });
    this.mode = 'walk'; this.grace = 0; this.dir = new THREE.Vector3(); this.kickSpeed = num(this.props.kickSpeed, 14);
    if (startMode) this.enterShell(startMode);
  }
  enterShell(mode = 'shell', dir) {
    this.mode = mode; this.setState(mode); this.rig.creature.visible = false; this.rig.peek.visible = false; this.rig.alert && (this.rig.alert.visible = false);
    this.body.height = 0.7 * this.sc;
    if (mode === 'slide') { if (dir) this.dir.copy(dir).setY(0).normalize(); else fwd(this.yaw, this.dir); this.grace = 0.3; }
    else { this.body.vel.x = this.body.vel.z = 0; }
  }
  exitShell() { this.mode = 'walk'; this.setState('patrol'); this.rig.creature.visible = true; this.rig.peek.visible = false; this.body.height = 0.85 * this.sc; this.rig.shell.rotation.set(0, 0, 0); this.poke(1.5); if (this.body.grounded) this.body.vel.y = 5; this.sfx('jump', { pitch: 1.6, volume: 0.5 }); }
  kick(player) {
    const d = v1.copy(this.pos).sub(player.pos).setY(0);
    if (d.lengthSq() < 0.01) d.copy(fwd(player.yaw ?? 0));
    // mostly away from the player, nudged by player's facing
    d.normalize().addScaledVector(fwd(player.yaw ?? 0, v2), 0.35).normalize();
    this.enterShell('slide', d); this.sfx('kick'); this.fx('star', this.center(), { count: 5 }); this.poke(1.2); this.shake(0.12, 100);
  }
  think(dt) {
    if (this.grace > 0) this.grace -= dt;
    if (this.mode === 'walk') { this.patrolStep(dt); return; }
    if (this.mode === 'shell') {
      this.stopH(dt, 30);
      // re-emerge after a while, with a wobble telegraph
      if (this.stateT > 4.5) { this.rig.peek.visible = true; this.rig.spin.rotation.z = Math.sin(this.t * 30) * 0.08 * Math.min(1, (this.stateT - 4.5)); }
      if (this.stateT > 7) { this.rig.spin.rotation.z = 0; this.exitShell(); }
      return;
    }
    // slide
    this.body.vel.x = this.dir.x * this.kickSpeed; this.body.vel.z = this.dir.z * this.kickSpeed;
    this.yaw = yawOf(this.dir.x, this.dir.z);
    for (const e of this.nearbyActors(this.body.radius + 0.55)) {
      if (e.isProjectile) continue;
      e.onHit({ kind: 'shell', from: this, dir: this.dir.clone() }, this.ctx);
      this.sfx('kick', { pitch: 1.3 });
      if (e.isBoss || (e instanceof Shellby && e.mode === 'slide')) { this.dir.negate(); if (e instanceof Shellby) this.die('launch', { dir: this.dir.clone() }); break; }
    }
    if (this.stateT > 20) this.die('poof');
  }
  afterPhysics(dt) {
    if (this.mode === 'slide') {
      const n = this.wallHit(dt);
      if (n) { const dp = this.dir.dot(n); if (dp < 0) this.dir.addScaledVector(n, -2 * dp).setY(0).normalize(); else this.dir.negate(); this.sfx('kick', { pitch: 0.7, volume: 0.6 }); this.fx('dust', this.center(), { count: 5 }); this.poke(-0.5); }
      return;
    }
    super.afterPhysics(dt);
  }
  onStomp(player, ctx) {
    this.bouncePlayer(11);
    if (this.mode === 'walk') { this.enterShell('shell'); this.sfx('stomp'); this.poke(-1.8); this.fx('star', this.center(), { count: 4 }); }
    else if (this.mode === 'slide') { this.enterShell('shell'); this.sfx('stomp', { pitch: 1.2 }); this.poke(-1.2); }
    else this.kick(player);
  }
  onTouch(player, ctx) {
    if (this.mode === 'shell') { this.kick(player); return; }
    if (this.mode === 'slide' && this.grace > 0) return;
    this.hurtPlayer(1);
  }
  onHit(hit, ctx) {
    if (this.dying || this.dead) return;
    const k = hit?.kind;
    if (k === 'stomp' || k === 'pound') { if (this.mode === 'walk') { this.enterShell('shell'); this.poke(-1.5); } return; }
    if (k === 'dive' && this.mode !== 'walk' && hit.from?.pos) { this.kick(hit.from); return; }
    if (k === 'crush') return this.die('squash', hit);
    this.die(k === 'fire' ? 'burn' : 'launch', hit);
  }
  animate(dt) {
    const r = this.rig;
    if (this.mode === 'walk') {
      this.waddle(r.feet, 9, 0.08); r.head.position.y = 0.36 + Math.sin(this.t * 5) * 0.02; r.head.rotation.y = Math.sin(this.t * 1.3) * 0.3;
      this.eyeAnim(r.eyes);
    } else if (this.mode === 'slide') r.shell.rotation.y += dt * 22;
  }
}

// ======================= 5. Prickle: spiky, hurts on stomp =======================
export class Prickle extends Patroller {
  constructor(part, ctx) { super(part, ctx, { radius: 0.48, height: 1.0, speed: 1.3 }); this.stompable = false; this.diveable = false; }
  think(dt) { this.patrolStep(dt); }
  onStomp(player) { this.hurtPlayer(1, 1.2); this.bouncePlayer(9); this.poke(-0.8); this.rig.spikes.scale.setScalar(1.3); this.sfx('hurt', { pitch: 1.5, volume: 0.4 }); }
  onTouch(player) { this.hurtPlayer(1); this.rig.spikes.scale.setScalar(1.25); }
  onHit(hit, ctx) {
    if (this.dying || this.dead) return;
    const k = hit?.kind;
    if (k === 'stomp' || k === 'dive') { this.hurtPlayer(1); return; }
    if (k === 'pound') { this.poke(-1); if (this.body.grounded) this.body.vel.y = 6; this.rig.spikes.scale.setScalar(1.3); return; }
    this.die(styleFor(k), hit);
  }
  animate(dt) {
    const r = this.rig; this.waddle(r.feet, 8, 0.1);
    const s = r.spikes.scale.x; r.spikes.scale.setScalar(s + (1 - s) * Math.min(1, dt * 6));
    r.spikes.rotation.y = Math.sin(this.t * 1.2) * 0.1;
    r.flower.rotation.y += dt * 0.8; r.flower.position.y = 0.95 + Math.sin(this.t * 3) * 0.02;
    this.eyeAnim(r.eyes);
  }
}

// ======================= 6. Spitter: turret that glows then spits seeds =======================
export class Spitter extends EnemyBase {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.45, height: 1.4 });
    this.interval = Math.max(0.4, num(this.props.interval, 2)); this.range = num(this.props.range, 14); this.shotSpeed = num(this.props.shotSpeed, 9);
    this.aims = this.props.aim ?? true; this.cd = this.interval; this.glowColor.setHex(0xffd000); this.pitch = 0; this.awake = false;
  }
  think(dt) {
    this.stopH(dt, 40);
    const p = this.plr(); const d = this.toPlayer(v1);
    const inRange = p && d < this.range && Math.abs(this.playerDY()) < this.range * 0.6;
    if (inRange && !this.awake) { this.awake = true; this.showAlert(0.6); }
    if (!inRange) { this.awake = false; this.glow = 0; this.rig.glow.visible = false; this.cd = Math.max(this.cd, 0.8); this.turnToward(this.homeYaw, 1, dt); this.pitch *= 0.95; return; }
    if (this.aims) {
      this.turnToPlayer(3.5, dt);
      const dy = p.pos.y + 0.8 - (this.pos.y + 1.05 * this.sc); this.pitch += (clamp(-Math.atan2(dy, d), -0.8, 0.8) - this.pitch) * Math.min(1, dt * 5);
    }
    this.cd -= dt;
    const tele = 0.65;
    if (this.cd < tele) { const k = 1 - this.cd / tele; this.glow = k * (0.6 + 0.4 * Math.sin(this.t * 40)); this.rig.glow.visible = true; this.rig.glow.scale.setScalar(0.6 + k * 0.9); this.rig.head.scale.setScalar(1 + k * 0.15); }
    if (this.cd <= 0) { this.fire(); this.cd = this.interval; }
  }
  fire() {
    this.glow = 0; this.rig.glow.visible = false; this.rig.head.scale.setScalar(0.85); this.poke(-0.6);
    const f = fwd(this.yaw); const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const dir = v1.set(f.x * cp, -sp, f.z * cp).normalize();
    const mouth = v2.copy(this.pos).addScaledVector(f, 0.55 * this.sc); mouth.y += 1.04 * this.sc - 0.15;
    const vel = dir.clone().multiplyScalar(this.shotSpeed);
    try {
      const e = this.ctx.spawn?.('proj_seed', { pos: [mouth.x, mouth.y, mouth.z], rot: 0, yaw: (this.yaw * 180) / Math.PI, props: {}, vel: [vel.x, vel.y, vel.z] });
      if (e) { e.owner = this; e.body?.vel?.copy(vel); }
    } catch (err) {}
    this.sfx('shoot', { pitch: 1.3 }); this.fx('smoke', v2.clone().setY(mouth.y + 0.15), { count: 3, speed: 1, size: 0.5 });
  }
  animate(dt) {
    const r = this.rig; r.head.rotation.x = this.pitch + Math.sin(this.t * 2) * 0.05;
    r.stalk.rotation.z = Math.sin(this.t * 1.7) * 0.05;
    const hs = r.head.scale.x; if (this.cd > 0.65) r.head.scale.setScalar(hs + (1 - hs) * Math.min(1, dt * 8));
    this.eyeAnim(r.eyes);
  }
}

// ======================= 7. Boing: hops toward you =======================
export class Boing extends EnemyBase {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.2, gravity: 30 }); this.hop = num(this.props.hop, 9); this.range = num(this.props.range, 10); this.waitT = rnd(0.3, 1); this.wasGrounded = true; this.coil = 1; }
  think(dt) {
    if (!this.body.grounded) return;
    this.stopH(dt, 40); this.waitT -= dt;
    const d = this.toPlayer(v1);
    if (d < this.range) this.turnToPlayer(6, dt);
    if (this.waitT < 0.35) this.coil = Math.max(0.45, this.coil - dt * 2.5);
    if (this.waitT <= 0) {
      this.waitT = rnd(0.8, 1.3);
      let dir;
      if (d < this.range) { dir = v1.clone(); if (d < 0.2) dir.set(0, 0, 0); }
      else { const back = v2.copy(this.home).sub(this.pos).setY(0); dir = back.length() > 3 ? back.normalize().clone() : new THREE.Vector3(Math.sin(rnd(0, 7)), 0, Math.cos(rnd(0, 7))); this.yaw = yawOf(dir.x, dir.z); }
      const h = d < this.range ? Math.min(3.5, d * 1.3) : 1.5;
      this.body.vel.set(dir.x * h, this.hop, dir.z * h); this.body.grounded = false; this.coil = 1.6; this.poke(1.4); this.sfx('spring', { pitch: 1.4, volume: 0.45 });
    }
  }
  afterPhysics() {
    if (this.body.grounded && !this.wasGrounded) { this.poke(-1.6); this.fx('dust', this.pos, { count: 6, speed: 2 }); this.sfx('land', { volume: 0.5 }); this.coil = 0.6; }
    this.wasGrounded = this.body.grounded;
  }
  animate(dt) {
    const r = this.rig; this.coil += (1 - this.coil) * Math.min(1, dt * 6);
    r.spring.scale.y = this.coil; r.cube.position.y = 0.42 * this.coil;
    r.ant.rotation.z = Math.sin(this.t * 9) * 0.3; r.ant.rotation.x = Math.sin(this.t * 7) * 0.2;
    r.cube.rotation.y = Math.sin(this.t * 2) * 0.08;
    this.eyeAnim(r.cube.children[2]);
  }
}

// ======================= 8. Shade: moves only when you look away =======================
export class Shade extends EnemyBase {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.3 }); this.speed = num(this.props.speed, 4.5); this.cur = 0; this.shy = 0; this.whooshT = 0; }
  think(dt) {
    const d = this.toPlayer(v1); const p = this.plr();
    const active = p && d < 22 && Math.abs(this.playerDY()) < 6;
    const watched = active && this.playerFacingMe(0.4);
    this.shy += ((watched ? 1 : 0) - this.shy) * Math.min(1, dt * 10);
    if (active && !watched) {
      this.turnToPlayer(6, dt); this.cur = Math.min(this.speed, this.cur + dt * 6);
      this.whooshT -= dt; if (this.whooshT <= 0) { this.whooshT = 1.6; this.sfx('whoosh', { pitch: 0.5, volume: 0.3 }); }
    } else { this.cur = Math.max(0, this.cur - dt * 20); if (active) this.turnToPlayer(2, dt); }
    if (d < 0.5) this.cur = 0;
    this.walk(this.cur);
    if (this.ledgeAhead(0.3)) this.stopH(dt, 100);
  }
  animate(dt) {
    const r = this.rig; const s = this.shy;
    r.floater.position.y = 0.12 + Math.sin(this.t * 2.5) * 0.08;
    r.floater.rotation.x = (this.cur / this.speed) * 0.25;
    r.hands.forEach((h, i) => { const sx = i ? 1 : -1; h.position.set(sx * (0.5 - 0.36 * s), 0.7 + 0.2 * s + Math.sin(this.t * 3 + i) * 0.04 * (1 - s), 0.12 + 0.36 * s); });
    r.spin.rotation.z = s * Math.sin(this.t * 40) * 0.03;
    r.tails.forEach((t) => { t.rotation.x = Math.sin(this.t * 4) * 0.15 - (this.cur / this.speed) * 0.4; t.rotation.z = Math.sin(this.t * 3) * 0.2; });
    this.setOpacity(1 - 0.35 * s);
    r.eyes.scale.y = 1 - 0.5 * s;
  }
}

// ======================= 9. Fizz: shaken soda that pops =======================
export class Fizz extends EnemyBase {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.4, height: 1.1 });
    this.fuseTime = num(this.props.fuse, 2.5); this.blast = num(this.props.radius, 3); this.speed = num(this.props.speed, 1.8);
    this.fuse = -1; this.tick = 0; this.glowColor.setHex(0xffffff); this.setState('wander'); this.wTurn = 0;
  }
  light(t = this.fuseTime) { if (this.fuse >= 0) { this.fuse = Math.min(this.fuse, t); return; } this.fuse = t; this.fuseMax = t; this.setState('fuse'); this.showAlert(0.5); this.sfx('fire', { pitch: 1.6, volume: 0.5 }); }
  think(dt) {
    const d = this.toPlayer(v1);
    if (this.state === 'wander') {
      if (d < 9 && Math.abs(this.playerDY()) < 3) { this.turnToPlayer(3, dt); this.walk(this.speed); if (d < 2.2) this.light(); }
      else { this.wTurn -= dt; if (this.wTurn <= 0) { this.wTurn = rnd(1.5, 3); this.turnTarget = this.pos.distanceTo(this.home) > 3 ? yawOf(this.home.x - this.pos.x, this.home.z - this.pos.z) : rnd(-3, 3); } this.turnToward(this.turnTarget ?? this.yaw, 2, dt); this.walk(this.speed * 0.4); }
      if (this.ledgeAhead(0.3)) this.stopH(dt, 100);
      return;
    }
    // fuse burning: blink faster and faster, waddle toward the player
    this.fuse -= dt; const k = 1 - Math.max(0, this.fuse) / this.fuseMax;
    const freq = 2.5 + k * 14; this.tick += dt * freq;
    const on = Math.sin(this.tick * Math.PI * 2) > 0; this.glow = on ? 0.6 + 0.4 * k : 0;
    if (on && !this.wasOn) this.sfx('ui', { pitch: 1 + k, volume: 0.35 });
    this.wasOn = on;
    if (d < 9) this.turnToPlayer(2, dt);
    this.walk(this.speed * 0.6 * (1 - k)); if (this.ledgeAhead(0.3)) this.stopH(dt, 100);
    if (rand() < dt * 20) this.fx('sparkle', v2.copy(this.pos).setY(this.pos.y + 1.15 * this.sc), { count: 1, color: 0xffcc33 });
    if (this.fuse <= 0) this.boom();
  }
  boom() { if (this.dying) return; this.die('poof'); this.explode(this.blast, 1); }
  onStomp(player) { this.bouncePlayer(11); this.poke(-1.8); this.sfx('stomp', { pitch: 1.3 }); this.light(Math.min(this.fuseTime, 1.6)); }
  onHit(hit) {
    if (this.dying || this.dead) return;
    const k = hit?.kind;
    if (k === 'stomp' || k === 'pound') { this.poke(-1.5); this.light(1.2); return; }
    if (k === 'fire') { this.light(0.5); return; }
    if (k === 'explosion') { const src = hit.from?.pos; this.light(0.15 + (src ? src.distanceTo(this.pos) : 2) * 0.09); this.body.vel.y = 5; this.poke(1.2); return; } // chain reaction with a readable stagger
    if (k === 'dive') return this.die('launch', hit);
    this.boom();
  }
  animate(dt) {
    const r = this.rig; const k = this.state === 'fuse' ? 1 - Math.max(0, this.fuse) / this.fuseMax : 0;
    const moving = Math.min(1, Math.hypot(this.body.vel.x, this.body.vel.z));
    r.spin.rotation.z = Math.sin(this.t * 12) * 0.1 * moving + (k > 0 ? Math.sin(this.t * (30 + 40 * k)) * 0.06 * (0.5 + k) : 0);
    r.feet.forEach((f, i) => { f.position.y = 0.05 + Math.max(0, legSwing(this.t * 12, i)) * 0.07 * moving; });
    r.cap.position.y = 1.0 + (k > 0 ? Math.abs(Math.sin(this.t * 25)) * 0.06 * k : 0);
    r.spark.visible = this.state === 'fuse' || Math.sin(this.t * 3) > -0.6;
    r.spark.rotation.y += dt * 12; r.spark.scale.setScalar(0.8 + rand() * 0.4 + k * 0.6);
    r.bubbles.children.forEach((b, i) => { b.position.y = ((b.userData.y0 ??= b.position.y) + ((this.t * (0.3 + k * 2) + i * 0.27) % 0.5)) % 0.95; });
    this.eyeAnim(r.eyes);
  }
}

// ======================= 10. Snapper: leaps out of water =======================
export class Snapper extends EnemyBase {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.45, height: 0.9 });
    this.leap = num(this.props.leap, 14); this.range = num(this.props.range, 6); this.cd = 1;
    this.surface = null; this.checkedWater = false; this.setState('swim'); this.wasGrounded = false; this.ignoreWater = true; this.canSwim = true;
  }
  wetAt(x, z) { const w = this.ctx.world; try { return !!w?.waterAt?.(v2.set(x, (this.surface ?? this.pos.y) - 0.3, z)); } catch (e) { return false; } }
  water() {
    const w = this.ctx.world; if (!w?.waterAt) return null;
    try { return w.waterAt(this.pos) || w.waterAt(v1.copy(this.pos).setY(this.pos.y - 0.6)) || w.waterAt(v1.copy(this.pos).setY(this.pos.y + 0.3)); } catch (e) { return null; }
  }
  think(dt) {
    if (!this.checkedWater) { this.checkedWater = true; const w = this.water(); if (w && Number.isFinite(w.surfaceY)) { this.surface = w.surfaceY; this.home.y = w.surfaceY - 0.95 * this.sc; } else this.setState('flop'); }
    this.cd -= dt; const v = this.body.vel; const d = this.toPlayer(v1); const p = this.plr();
    switch (this.state) {
      case 'swim': {
        this.gravity = 0; const a = this.t * 0.8;
        const tx = this.home.x + Math.cos(a) * 1.2, tz = this.home.z + Math.sin(a) * 1.2, ty = this.home.y + Math.sin(this.t * 1.7) * 0.1;
        v.set((tx - this.pos.x) * 2, (ty - this.pos.y) * 3, (tz - this.pos.z) * 2);
        this.turnToward(yawOf(v.x, v.z), 4, dt);
        if (p && this.cd <= 0 && d < this.range && p.pos.y > this.surface - 0.6 && p.pos.y < this.surface + 6) { this.setState('aim'); this.showAlert?.(0.5); }
        break;
      }
      case 'aim': {
        this.turnToPlayer(10, dt); v.set(0, (this.home.y - 0.35 - this.pos.y) * 4, 0);
        if (rand() < dt * 12) this.fx('splash', v2.set(this.pos.x, this.surface, this.pos.z), { count: 1, size: 0.4 });
        if (this.stateT > 0.55) {
          // aim so the apex is near the player, but always arc back down into water (no beaching)
          const Ta = this.leap / 30; let h = Math.min(7, (p ? d : 0) / Ta);
          const dy = this.surface - this.pos.y; const T = (this.leap + Math.sqrt(Math.max(0, this.leap * this.leap - 60 * dy))) / 30; // time to fall back to the surface
          for (let k = 0; k < 7 && h > 0.05; k++) {
            if (this.wetAt(this.pos.x + v1.x * (h * T + 0.7), this.pos.z + v1.z * (h * T + 0.7)) && this.wetAt(this.pos.x + v1.x * h * T * 0.5, this.pos.z + v1.z * h * T * 0.5)) break;
            h *= k < 6 ? 0.7 : 0;
          }
          v.set(v1.x * h, this.leap, v1.z * h); this.gravity = 30; this.setState('leap');
          this.fx('splash', v2.set(this.pos.x, this.surface, this.pos.z), { count: 14 }); this.sfx('splash'); this.poke(1.5);
        }
        break;
      }
      case 'leap': {
        if (this.stateT > 0.2 && v.y < 0 && this.pos.y < this.surface - 0.2) {
          this.fx('splash', v2.set(this.pos.x, this.surface, this.pos.z), { count: 12 }); this.sfx('splash', { pitch: 1.2 });
          this.setState('swim'); this.gravity = 0; this.cd = 1.4; v.multiplyScalar(0.2);
        }
        if (this.body.grounded && this.stateT > 0.2) this.setState('flop');
        break;
      }
      case 'flop': {
        this.gravity = 30;
        if (this.body.grounded) {
          this.stopH(dt, 20);
          if (this.stateT > 0.9) { // flop back toward the water it came from
            this.setState('flop'); v1.set(this.home.x - this.pos.x, 0, this.home.z - this.pos.z);
            const l = v1.length(); if (l > 0.3 && this.surface != null) v1.multiplyScalar(Math.min(3.5, l) / l); else v1.set(rnd(-1.5, 1.5), 0, rnd(-1.5, 1.5));
            v.set(v1.x, 6.5, v1.z); this.poke(1); this.sfx('land', { pitch: 1.5, volume: 0.4 });
          }
        }
        const w = this.water(); if (w && this.stateT > 0.3 && !this.body.grounded) { this.surface = w.surfaceY; if (!this.wetAt(this.home.x, this.home.z)) this.home.copy(this.pos); this.home.y = w.surfaceY - 0.95 * this.sc; this.setState('swim'); this.gravity = 0; this.cd = 1.2; this.fx('splash', v2.set(this.pos.x, this.surface, this.pos.z), { count: 10 }); this.sfx('splash', { pitch: 1.3 }); }
        break;
      }
    }
  }
  animate(dt) {
    const r = this.rig; const v = this.body.vel;
    const swimRate = this.state === 'aim' ? 25 : 8;
    r.tail.rotation.y = Math.sin(this.t * swimRate) * 0.5;
    r.fins.forEach((f, i) => { f.rotation.z = (i ? -1 : 1) * (0.3 + Math.sin(this.t * swimRate * 0.8) * 0.3); });
    r.jaw.rotation.x = this.state === 'leap' ? 0.25 + Math.sin(this.t * 18) * 0.25 : Math.sin(this.t * 2) * 0.06;
    if (this.state === 'leap') r.spin.rotation.x = -Math.atan2(v.y, Math.max(0.5, Math.hypot(v.x, v.z))) * 0.8;
    else if (this.state === 'flop') r.spin.rotation.z = Math.PI / 2 * 0.8 + Math.sin(this.t * 10) * 0.2;
    else { r.spin.rotation.x *= 0.9; r.spin.rotation.z = Math.sin(this.t * 2) * 0.05; }
    this.eyeAnim(r.eyes);
  }
}

// ======================= 11. Big Grumble: boss =======================
export class Grumble extends EnemyBase {
  constructor(part, ctx) {
    super(part, ctx, { radius: 1.4, height: 2.6, hp: 3, contactDamage: 1 }); // contact height a bit under the crown so a plain jump can reach the stomp zone
    this.maxHp = Math.max(1, Math.round(num(this.props.hp, 3))); this.hp = this.maxHp; this.aggro = num(this.props.aggro, 18);
    this.isBoss = true; this.diveable = false; this.waves = []; this.fireHits = 0; this.next = 'charge'; this.jumpsLeft = 0; this.dustT = 0;
    this.glowColor.setHex(0xff2020); this.setState('sleep');
  }
  get phase() { return this.maxHp - this.hp; } // 0,1,2...
  think(dt) {
    const d = this.toPlayer(v1); const p = this.plr(); const ph = this.phase;
    switch (this.state) {
      case 'sleep': this.stopH(dt, 30); if (p && d < this.aggro && Math.abs(this.playerDY()) < 8) { this.setState('roar'); this.showAlert?.(1); } break;
      case 'roar':
        this.stopH(dt, 30); this.turnToPlayer(4, dt);
        if (this.stateT > 0.4 && !this.roared) { this.roared = true; this.sfx('pound', { pitch: 0.5 }); this.shake(0.6, 700); this.poke(1.5); try { this.ctx.game?.toast?.('Big Grumble wakes up!'); } catch (e) {} }
        if (this.stateT > 1.4) this.setState('walk');
        break;
      case 'walk':
        this.turnToPlayer(2.5, dt); if (this.ledgeAhead(0.6)) this.stopH(dt, 40); else this.walk(2.4 + ph * 0.7);
        if (this.stateT > 2.4 - ph * 0.4) {
          const choice = d > 8 ? 'charge' : this.next; this.next = choice === 'charge' ? 'jump' : 'charge';
          if (choice === 'charge') { this.setState('chargeWind'); this.showAlert?.(0.6); } else { this.setState('jumpWind'); this.jumpsLeft = ph >= 2 ? 2 : 1 + (ph >= 1 && rand() < 0.5 ? 1 : 0); }
        }
        break;
      case 'chargeWind':
        this.stopH(dt, 40); this.turnToPlayer(3, dt);
        this.glow = 0.4 + 0.4 * Math.sin(this.stateT * 24);
        this.dustT -= dt; if (this.dustT <= 0) { this.dustT = 0.2; this.fx('dust', v2.copy(this.pos).addScaledVector(fwd(this.yaw), 1.2), { count: 6, speed: 3 }); this.sfx('land', { pitch: 0.5, volume: 0.6 }); }
        if (this.stateT > 1.1 - ph * 0.2) { this.glow = 0.5; this.setState('charge'); this.sfx('whoosh', { pitch: 0.5 }); this.poke(1); }
        break;
      case 'charge':
        this.walk(13 + ph * 1.5); this.glow = Math.max(0, this.glow - dt);
        this.dustT -= dt; if (this.dustT <= 0) { this.dustT = 0.06; this.fx('dust', this.pos, { count: 3, speed: 2 }); this.shake(0.05, 60); }
        if (this.ledgeAheadFast(13 + ph * 1.5, 1.0) || this.stateT > 2.0) { this.setState('recover'); this.sfx('land', { pitch: 0.5 }); this.body.vel.x *= 0.4; this.body.vel.z *= 0.4; }
        break;
      case 'jumpWind':
        this.stopH(dt, 40); this.turnToPlayer(3, dt); this.sq += (0.7 - this.sq) * Math.min(1, dt * 10);
        if (this.stateT > 0.55 - ph * 0.1) {
          const T = 30 / 40; const h = Math.min(6, (p ? d : 0) / (T * 1.0));
          this.body.vel.set(v1.x * h, 15, v1.z * h); this.body.grounded = false; this.setState('jump'); this.poke(2); this.sfx('jump', { pitch: 0.45 });
        }
        break;
      case 'jump':
        if (this.body.grounded && this.stateT > 0.15) {
          this.poke(-2.2); this.shake(0.7, 450); this.sfx('pound', { pitch: 0.6 }); this.fx('dust', this.pos, { count: 18, speed: 6 }); this.fx('ring', this.pos, { size: 3 });
          this.spawnWave();
          this.jumpsLeft--; if (this.jumpsLeft > 0) this.setState('jumpWind'); else this.setState('recover');
        }
        break;
      case 'recover': this.stopH(dt, 25); if (this.ledgeAhead(0.2)) { this.body.vel.x = this.body.vel.z = 0; } this.glow = 0; if (this.stateT > 0.9 - ph * 0.2) this.setState('walk'); break;
      case 'stunned': this.stopH(dt, 40); if (this.stateT > 2.2) { this.rig.dizzy.visible = false; this.setState('walk'); } break;
      case 'hurt': this.stopH(dt, 8); if (this.stateT > 1.1) { this.rig.dizzy.visible = false; this.setState(this.hp > 0 ? 'walk' : 'hurt'); } break;
    }
  }
  afterPhysics(dt) {
    if (this.state === 'charge' && this.stateT > 0.1 && this.wallHit(dt)) {
      this.setState('stunned'); this.rig.dizzy.visible = true; this.glow = 0;
      this.body.vel.set(-Math.sin(this.yaw) * 4, 6, -Math.cos(this.yaw) * 4); this.shake(0.8, 400); this.sfx('pound', { pitch: 0.8 }); this.poke(-2);
      this.fx('star', v2.copy(this.pos).setY(this.pos.y + 2.6), { count: 8 });
    }
  }
  spawnWave() {
    const THREEm = THREE;
    const geo = new THREEm.CylinderGeometry(1, 1, 0.55, 48, 1, true); geo.translate(0, 0.275, 0);
    const mat = new THREEm.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.85, side: THREEm.DoubleSide, depthWrite: false });
    const m = new THREEm.Mesh(geo, mat); m.userData.ownMat = true; m.position.set(this.pos.x, this.pos.y + 0.02, this.pos.z); m.scale.set(1.4, 1, 1.4);
    const geo2 = new THREEm.TorusGeometry(1, 0.06, 6, 48); geo2.rotateX(Math.PI / 2); geo2.translate(0, 0.55, 0);
    const rim = new THREEm.Mesh(geo2, new THREEm.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 })); rim.userData.ownMat = true; m.add(rim);
    this.addFx(m);
    const wave={mesh:m,r:1.4,y:this.pos.y,x:this.pos.x,z:this.pos.z,hit:false};
    beginWave(this,wave);this.waves.push(wave);
  }
  updateWaves(dt) {
    const p = this.plr();
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i]; w.r += dt * (8 + this.phase); const k = w.r / 15;
      if(w.orbit){
        const a=wavePose(this,w,p);
        if(a.points){
          w.mesh.visible=false;
          if((w.fxT=(w.fxT||0)-dt)<=0){
            w.fxT=.065;
            for(const at of a.points)this.fx('sparkle',at.applyQuaternion(this.gravityFrame?.inv||new THREE.Quaternion()),{count:1,color:0xffb347,size:.32,speed:.05});
          }
        }else {w.mesh.position.copy(a.pos);w.mesh.quaternion.copy(a.q);w.mesh.scale.set(a.radius,1-k*.5,a.radius);w.mesh.material.opacity=.85*(1-k);}
        if(a.hits&&!w.hit&&!p.invincible){w.hit=true;p.hurt?.(1,{from:this.pos.clone(),knockback:10})}
        if(a.done||w.r>15){this.removeFx(w.mesh);this.waves.splice(i,1)}
        continue;
      }
      w.mesh.scale.set(w.r, 1 - k * 0.5, w.r); w.mesh.material.opacity = 0.85 * (1 - k);
      if (p && !w.hit && !p.invincible) {
        const dist = Math.hypot(p.pos.x - w.x, p.pos.z - w.z);
        if (Math.abs(dist - w.r) < 0.55 && p.pos.y < w.y + 0.5 && p.pos.y > w.y - 1.5) { w.hit = true; try { p.hurt?.(1, { from: new THREE.Vector3(w.x, w.y, w.z), knockback: 10 }); } catch (e) {} }
      }
      if (w.r > 15) { this.removeFx(w.mesh); this.waves.splice(i, 1); }
    }
  }
  update(dt, ctx) { this.updateWaves(dt); super.update(dt, ctx); }
  damage(hit, amount = 1) {
    if (this.invuln > 0 || this.dying) return false;
    this.hp -= amount; this.invuln = 1.6; this.hurtFlash(1.0); this.poke(-2); this.shake(0.5, 300);
    const pip = this.rig.pipList?.[this.hp]; if (pip) { pip.visible = false; this.fx('sparkle', v2.copy(this.pos).setY(this.pos.y + 3.65), { count: 8, color: 0xff4d6d }); }
    this.sfx('hurt', { pitch: 0.55 }); this.fx('star', this.center(), { count: 10 });
    if (this.hp <= 0) { this.die('boss', hit); return true; }
    const from = hit?.from?.pos?.isVector3 ? hit.from.pos : this.pos;
    const away = v1.copy(this.pos).sub(from).setY(0); if (away.lengthSq() < 0.01) fwd(this.yaw + Math.PI, away); away.normalize();
    this.body.vel.set(away.x * 5, 7, away.z * 5); this.setState('hurt'); this.rig.dizzy.visible = true; this.glow = 0;
    return true;
  }
  onStomp(player) {
    if (this.invuln > 0) { this.bouncePlayer(12); return; }
    this.bouncePlayer(15); this.damage({ kind: 'stomp', from: player });
  }
  onTouch(player) { if (this.state === 'sleep') { this.setState('roar'); } this.hurtPlayer(1, 1.6); }
  onHit(hit) {
    if (this.dying || this.dead) return;
    const k = hit?.kind;
    if (k === 'fire') { this.fireHits++; this.hurtFlash(0.15, 0xff8800); this.poke(-0.4); if (this.fireHits % 4 === 0) this.damage(hit); return; }
    if (k === 'dive') { this.hurtPlayer(1, 1.6); return; }
    this.damage(hit);
  }
  onDeath() {
    this.sfx('explode', { pitch: 0.6 }); this.shake(1, 900); this.rig.dizzy.visible = true; this.rig.pips.visible = false;
    try { this.ctx.game?.toast?.('Big Grumble is defeated!'); } catch (e) {}
  }
  updateDeath(dt) {
    const d = this.dying; if (d.style !== 'boss') return super.updateDeath(dt);
    d.t += dt; d.puffT = (d.puffT ?? 0) - dt;
    this.rig.spin.rotation.y += dt * (4 + d.t * 10); this.rig.spin.rotation.z = Math.sin(d.t * 20) * 0.15;
    this.flash = 0.2; this.flashColor.setHex(Math.sin(d.t * 30) > 0 ? 0xffffff : 0xff3355);
    if (d.puffT <= 0) { d.puffT = 0.18; this.fx('poof', v2.copy(this.pos).add(v1.set(rnd(-1.4, 1.4), rnd(0.5, 2.8), rnd(-1.4, 1.4))), { count: 6 }); this.sfx('explode', { pitch: rnd(0.8, 1.4), volume: 0.5 }); }
    const k = Math.max(0.02, 1 - Math.max(0, d.t - 1.2) / 0.6); this.rig.base.scale.setScalar(k * (1 + Math.sin(d.t * 25) * 0.05));
    if (d.t > 1.8) {
      this.fx('confetti', this.center(), { count: 60, speed: 9 }); this.fx('star', this.center(), { count: 16, speed: 8 }); this.sfx('star');
      try { this.ctx.spawn?.('goal_star', { pos: [this.pos.x, this.pos.y + 0.5, this.pos.z], rot: 0, yaw: 0, props: {}, scale: [1, 1, 1] }); } catch (e) {}
      this.finishDeath();
    }
  }
  animate(dt) {
    const r = this.rig; const sp = Math.hypot(this.body.vel.x, this.body.vel.z);
    const rate = this.state === 'charge' ? 18 : 6; const m = Math.min(1, sp / 2);
    r.feet.forEach((f, i) => { f.position.y = 0.18 + Math.max(0, legSwing(this.t * rate, i)) * 0.3 * m; f.position.z = 0.25 + legSwing(this.t * rate, i) * 0.3 * m; });
    r.arms.forEach((a, i) => { a.rotation.x = this.state === 'charge' ? -1.0 : legSwing(this.t * rate, i + 1) * 0.5 * m + Math.sin(this.t * 2) * 0.05; a.rotation.z = (i ? -1 : 1) * (this.state === 'roar' || this.state === 'jumpWind' ? 0.9 : 0.1); });
    r.spin.rotation.z = Math.sin(this.t * rate) * 0.06 * m; r.spin.rotation.x = this.state === 'charge' ? 0.15 : this.state === 'chargeWind' ? 0.1 : 0;
    r.jaw.rotation.x = this.state === 'roar' ? 0.4 : Math.sin(this.t * 1.5) * 0.04;
    r.crown.rotation.z = Math.sin(this.t * 2) * 0.05;
    r.pips.rotation.y += dt * 2; r.pips.position.y = 3.65 + Math.sin(this.t * 3) * 0.08;
    if (this.state === 'sleep') { r.eyes.scale.y = 0.12; r.body.scale.y = 1 + Math.sin(this.t * 1.5) * 0.03; if (rand() < dt * 0.8) this.fx('sparkle', v2.copy(this.pos).setY(this.pos.y + 3), { count: 1, color: 0xccccff }); }
    else this.eyeAnim(r.eyes, 0.06);
    if (this.invuln > 0) this.object3D.visible = Math.sin(this.invuln * 30) > -0.3; else this.object3D.visible = true;
  }
}

// ======================= 12. Diggle: burrowing mole =======================
export class Diggle extends EnemyBase {
  constructor(part, ctx) { super(part, ctx, { radius: 0.42, height: 0.95 }); this.range = num(this.props.range, 10); this.upTime = num(this.props.upTime, 2.2); this.rise = 0; this.cd = 1; this.dustT = 0; this.setState('under'); this.body.height = 0.3 * this.sc; }
  get hidden() { return this.state === 'under' || (this.state === 'rumble' && this.rise < 0.2); }
  think(dt) {
    const d = this.toPlayer(v1); const p = this.plr(); this.cd -= dt;
    switch (this.state) {
      case 'under': {
        this.rise = Math.max(0, this.rise - dt * 6);
        if (p && d < this.range && Math.abs(this.playerDY()) < 3 && this.cd <= 0) {
          this.turnToPlayer(5, dt); if (this.ledgeAhead(0.2)) this.stopH(dt, 50); else this.walk(3.2);
          this.dustT -= dt; if (this.dustT <= 0) { this.dustT = 0.15; this.fx('dust', this.pos, { count: 2, speed: 1.5, color: 0x8a5a2e }); }
          if (d < 1.1 || this.stateT > 4) { this.setState('rumble'); this.sfx('land', { pitch: 0.5, volume: 0.6 }); }
        } else { this.stopH(dt, 30); if (this.stateT > 5) this.setState('rumble'); }
        break;
      }
      case 'rumble': this.stopH(dt, 60); if (rand() < dt * 15) this.fx('dust', this.pos, { count: 2, speed: 2 }); if (this.stateT > 0.7) { this.setState('up'); this.sfx('pound', { pitch: 1.6, volume: 0.6 }); this.fx('debris', this.center(), { count: 8, color: 0x7a5230 }); this.poke(1.5); this.body.height = 0.95 * this.sc; if (p && d < 0.5 * this.sc + 0.4) this.hurtPlayer(1); } break;
      case 'up': this.stopH(dt, 60); this.rise = Math.min(1, this.rise + dt * 8); this.turnToPlayer(2, dt); if (this.stateT > this.upTime) { this.setState('down'); this.sfx('whoosh', { pitch: 1.8, volume: 0.4 }); } break;
      case 'down': this.rise = Math.max(0, this.rise - dt * 4); if (this.rise <= 0) { this.setState('under'); this.cd = 1.2; this.body.height = 0.3 * this.sc; this.fx('dust', this.pos, { count: 5 }); } break;
    }
  }
  onPlayerContact(player, contact, ctx) { if (this.hidden) return; return super.onPlayerContact(player, contact, ctx); }
  onHit(hit, ctx) { if (this.hidden && hit?.kind !== 'pound' && hit?.kind !== 'explosion') return; if (this.hidden && hit?.kind === 'pound') { this.setState('rumble'); this.stateT = 0.5; return; } super.onHit(hit, ctx); }
  animate(dt) {
    const r = this.rig; const rumble = this.state === 'rumble';
    r.mover.position.y = -0.95 + this.rise * 0.95; r.mover.visible = this.rise > 0.02;
    r.mound.visible = true; r.mound.scale.set(1 + (rumble ? Math.sin(this.t * 40) * 0.08 : 0), 1 - this.rise * 0.6 + (rumble ? 0.25 : 0), 1);
    r.mound.position.x = rumble ? Math.sin(this.t * 55) * 0.05 : 0;
    r.claws.forEach((c, i) => { c.rotation.x = this.state === 'up' ? Math.sin(this.t * 6 + i) * 0.3 : 0; });
    r.mover.rotation.y = this.state === 'up' ? Math.sin(this.t * 1.5) * 0.5 : 0;
    this.eyeAnim(r.eyes);
  }
}

// ======================= 13. Whirlz: spinning top (bumper when spinning, stompable when dizzy) =======================
export class Whirlz extends EnemyBase {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 1.15 }); this.speed = num(this.props.speed, 4); this.spinRate = 25; this.dir = fwd(this.yaw).clone(); this.turnT = 0; this.setState('spin'); this.spinDur = rnd(3.5, 5); this.glowColor.setHex(0x66ccff); }
  get dangerous() { return this.state === 'spin' || this.state === 'windup'; }
  think(dt) {
    switch (this.state) {
      case 'spin': {
        this.spinRate += (28 - this.spinRate) * Math.min(1, dt * 4);
        this.turnT -= dt; if (this.turnT <= 0) { this.turnT = rnd(0.6, 1.4); const d = this.toPlayer(v1); const a = d < 8 ? yawOf(v1.x, v1.z) + rnd(-0.8, 0.8) : (this.pos.distanceTo(this.home) > 5 ? yawOf(this.home.x - this.pos.x, this.home.z - this.pos.z) : rnd(-Math.PI, Math.PI)); this.dir.set(Math.sin(a), 0, Math.cos(a)); }
        this.body.vel.x += (this.dir.x * this.speed - this.body.vel.x) * Math.min(1, dt * 3); this.body.vel.z += (this.dir.z * this.speed - this.body.vel.z) * Math.min(1, dt * 3);
        if (this.ledgeAhead(0.2)) { this.dir.negate(); this.body.vel.x *= -0.5; this.body.vel.z *= -0.5; }
        if (this.stateT > this.spinDur) { this.setState('slow'); this.sfx('whoosh', { pitch: 0.6, volume: 0.4 }); }
        break;
      }
      case 'slow': this.stopH(dt, 4); this.spinRate = 28 * Math.max(0.05, 1 - this.stateT / 1.2); if (this.stateT > 1.2) { this.setState('dizzy'); this.rig.dizzy.visible = true; this.poke(-1); this.sfx('land', { pitch: 1.4 }); } break;
      case 'dizzy': this.stopH(dt, 20); this.spinRate = 0; if (this.stateT > 2.0) { this.setState('windup'); this.rig.dizzy.visible = false; } break;
      case 'windup': this.spinRate = 28 * Math.min(1, this.stateT / 0.6); this.glow = 0.6 * Math.abs(Math.sin(this.stateT * 20)); if (this.stateT > 0.6) { this.glow = 0; this.setState('spin'); this.spinDur = rnd(3.5, 5); this.sfx('whoosh', { pitch: 1.5, volume: 0.5 }); } break;
    }
  }
  afterPhysics(dt) { if (this.state === 'spin') { const n = this.wallHit(dt); if (n) { const dp = this.dir.dot(n); this.dir.addScaledVector(n, -2 * dp).setY(0).normalize(); this.body.vel.x = this.dir.x * this.speed; this.body.vel.z = this.dir.z * this.speed; this.sfx('kick', { pitch: 1.6, volume: 0.4 }); this.poke(-0.4); } } }
  onStomp(player, ctx) {
    if (this.dangerous) { this.bouncePlayer(16); this.poke(-1.2); this.sfx('spring', { pitch: 1.3 }); this.fx('sparkle', this.center(), { count: 6 }); return; }
    super.onStomp(player, ctx);
  }
  onTouch(player) { if (this.dangerous) { this.hurtPlayer(1, 1.4); const away = v1.copy(this.pos).sub(player.pos).setY(0).normalize(); this.dir.copy(away); } }
  onHit(hit, ctx) {
    if (this.dying || this.dead) return;
    if (hit?.kind === 'pound' && this.dangerous) { this.setState('dizzy'); this.rig.dizzy.visible = true; this.poke(-1.5); return; }
    if (hit?.kind === 'dive' && this.dangerous) { this.hurtPlayer(1); return; }
    super.onHit(hit, ctx);
  }
  animate(dt) {
    const r = this.rig; r.spinner.rotation.y += this.spinRate * dt;
    const wob = this.state === 'slow' ? this.stateT / 1.2 * 0.35 : this.state === 'dizzy' ? 0.35 : this.state === 'spin' ? 0.04 : 0.15;
    const prec = this.t * (this.state === 'dizzy' ? 2 : 6);
    r.spin.rotation.x = Math.sin(prec) * wob; r.spin.rotation.z = Math.cos(prec) * wob;
    this.eyeAnim(r.eyes); if (this.state === 'dizzy') r.eyes.rotation.z = Math.sin(this.t * 6) * 0.3; else r.eyes.rotation.z = 0;
  }
}

// ======================= 14. Rollo: snowball that curls up and rolls at you =======================
export class Rollo extends EnemyBase {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.0 }); this.speed = num(this.props.speed, 7); this.range = num(this.props.range, 11); this.regrow = this.props.regrow ?? true; this.cur = 0; this.grow = 1; this.baseR = this.body.radius; this.baseH = this.body.height; this.baseScale = this.scale.clone(); this.setState('idle'); }
  setGrow(g) { this.grow = g; this.scale.copy(this.baseScale).multiplyScalar(g); this.body.radius = this.baseR * g; this.body.height = this.baseH * g; }
  think(dt) {
    const d = this.toPlayer(v1);
    switch (this.state) {
      case 'idle': this.stopH(dt, 30); if (d < 12) this.turnToPlayer(3, dt); if (d < this.range && Math.abs(this.playerDY()) < 3) { this.setState('curl'); this.showAlert(0.6); this.sfx('whoosh', { pitch: 1.3, volume: 0.4 }); } break;
      case 'curl': this.stopH(dt, 30); this.turnToPlayer(6, dt); this.sq += (0.75 - this.sq) * Math.min(1, dt * 12); if (this.stateT > 0.55) { this.setState('roll'); this.cur = 1; this.poke(1); } break;
      case 'roll': {
        this.cur = Math.min(this.speed, this.cur + dt * 4);
        if (d < 30) this.turnToPlayer(1.1, dt);
        this.walk(this.cur); this.setGrow(Math.min(1.6, this.grow + dt * 0.12));
        for (const e of this.nearbyActors(this.body.radius + 0.4)) if (!e.isProjectile && !e.isBoss) e.onHit({ kind: 'shell', from: this, dir: fwd(this.yaw).clone() }, this.ctx);
        if (rand() < dt * 10) this.fx('dust', this.pos, { count: 1, color: 0xffffff });
        if (this.pos.y < this.home.y - 8 || this.stateT > 12) this.shatter();
        break;
      }
      case 'gone': this.body.vel.set(0, 0, 0); if (this.stateT > 3.5) { this.pos.copy(this.home); this.yaw = this.homeYaw; this.setState('reform'); this.object3D.visible = true; this.setGrow(0.05); this.fx('sparkle', this.center(), { count: 8, color: 0xffffff }); } break;
      case 'reform': this.stopH(dt, 30); this.setGrow(Math.min(1, 0.05 + this.stateT * 1.5)); if (this.stateT > 0.65) { this.setGrow(1); this.setState('idle'); } break;
    }
  }
  get noPhysics() { return this.state === 'gone'; }
  set noPhysics(v) {}
  afterPhysics(dt) { if (this.state === 'roll' && this.stateT > 0.2 && this.wallHit(dt)) this.shatter(); }
  shatter() {
    this.fx('debris', this.center(), { count: 16, color: 0xf4f8ff, speed: 6 }); this.fx('poof', this.center(), { count: 10, color: 0xffffff }); this.sfx('break', { pitch: 1.2 }); this.shake(0.15, 150);
    if (!this.regrow) { this.dying = null; this.die('poof'); return; }
    this.setState('gone'); this.object3D.visible = false; this.rig.spin.rotation.set(0, 0, 0); this.setGrow(1);
  }
  onPlayerContact(player, contact, ctx) { if (this.state === 'gone' || this.state === 'reform') return; return super.onPlayerContact(player, contact, ctx); }
  onHit(hit, ctx) { if (this.state === 'gone') return; super.onHit(hit, ctx); }
  onDeath() { this.object3D.visible = true; }
  animate(dt) {
    const r = this.rig;
    if (this.state === 'roll') { r.spin.rotation.x += (this.cur / (this.body.radius || 0.45)) * dt; r.eyes.visible = Math.cos(r.spin.rotation.x) > -0.2; }
    else { r.spin.rotation.x *= 0.85; r.eyes.visible = true; r.base.position.y = this.state === 'idle' ? Math.abs(Math.sin(this.t * 3)) * 0.05 : 0; r.muffs.forEach((m, i) => { m.scale.y = 1 + Math.sin(this.t * 4 + i) * 0.06; }); }
    this.eyeAnim(r.eyes);
  }
}

// ======================= 15. Glimmer: phasing jellyfish =======================
export class Glimmer extends EnemyBase {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 1.3, gravity: 0 }); this.gravity = 0; this.solidT = num(this.props.solidTime, 2.5); this.phaseT = num(this.props.phaseTime, 2); this.alpha = 1; this.glowColor.setHex(0xaaddff); this.setState('solid'); this.stateT = rand(); }
  get phased() { return this.state === 'phased' || (this.state === 'fading' && this.stateT > 0.45) || (this.state === 'appearing' && this.stateT < 0.2); }
  think(dt) {
    const v = this.body.vel; const d = this.toPlayer(v1);
    const ty = this.home.y + Math.sin(this.t * 1.6) * 0.3;
    if (d < 10 && this.plr()) { v.x = v1.x * 1.4; v.z = v1.z * 1.4; this.turnToPlayer(2, dt); if (d < 0.6) v.x = v.z = 0; }
    else { const a = this.t * 0.4; v.x = (this.home.x + Math.cos(a) * 1.5 - this.pos.x) * 1.5; v.z = (this.home.z + Math.sin(a) * 1.5 - this.pos.z) * 1.5; }
    v.y = (ty - this.pos.y) * 3;
    switch (this.state) {
      case 'solid': this.alpha = 1; if (this.stateT > this.solidT) { this.setState('fading'); this.sfx('whoosh', { pitch: 2, volume: 0.3 }); } break;
      case 'fading': this.alpha = Math.sin(this.stateT * 40) > 0 ? 0.9 : 0.35; this.glow = 0.5; if (this.stateT > 0.6) { this.setState('phased'); this.glow = 0; } break;
      case 'phased': this.alpha = 0.22; if (this.stateT > this.phaseT) { this.setState('appearing'); this.fx('sparkle', this.center(), { count: 6, color: 0xaaddff }); } break;
      case 'appearing': this.alpha = Math.min(1, 0.22 + this.stateT * 2); if (this.stateT > 0.4) this.setState('solid'); break;
    }
  }
  onPlayerContact(player, contact, ctx) { if (this.phased && !player?.invincible) return; return super.onPlayerContact(player, contact, ctx); }
  onTouch(player) { this.hurtPlayer(1); this.fx('sparkle', this.center(), { count: 5, color: 0x88ccff }); this.sfx('fire', { pitch: 2, volume: 0.4 }); }
  onHit(hit, ctx) { if (this.phased && hit?.kind !== 'star') return; super.onHit(hit, ctx); }
  animate(dt) {
    const r = this.rig; const pulse = Math.sin(this.t * 3);
    r.bell.scale.set(1 + pulse * 0.06, 1 - pulse * 0.08, 1 + pulse * 0.06);
    r.tentacles.forEach((t, i) => { t.rotation.x = Math.sin(this.t * 3 + i) * 0.25; t.rotation.z = Math.cos(this.t * 2.5 + i * 1.3) * 0.25; });
    this.setOpacity(this.alpha);
    this.eyeAnim(r.eyes);
  }
}
