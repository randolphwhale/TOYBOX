import {propRecord} from '../systems/tuning.js';
// S1 Combat owns (Phase S0 baseline by the integrator). Physics props created by defineProp (systems/api.js).
// PhysProp extends Actor: gravity (x rec.gravityScale x level gravity), moveBody, restitution bounce on landing, ground/air
// friction, rolling spin for balls, simple kick when the player runs into it, onHit -> impulse (never dies).
// Fields for other systems: isProp, carryable, kickable, mass, rec (the defineProp record), lastTouch ('player'|entity|null).
// rec.onImpact?(prop, {speed, normal, collider}, ctx) is called on hard landings / wall hits.
// S1: moving props (thrown / kicked by the player, speed > 5) hit Actors: onHit({kind: rec.hit.kind, damage, from, dir}) and
// rebound; rec.fuse (s) = bomb: lights when picked up / kicked / hit / thrown (or rec.lit / props.lit), blinks faster, then
// ctx.combat.explode(pos, rec.blast ?? 3) and despawns (rec.respawn: comes back at home after 4 s). Props that fall below
// killY return home. Resting props sleep (cheap) and wake on any impulse / kick / ground motion.
// Carry: carriedBy = player => no physics, no contacts (the Carry system positions it).
import * as THREE from 'three';
import { Actor } from '../play/Actor.js';

const _v = new THREE.Vector3();
let _pid = 1;
const _near = [];

// A tilting support can be stationary at its pivot. Its material
// displacement lives in the previous pose, not in linear / yaw speed.
function movingSupport(g) {
  return !!(g && (g._prev || g.enabled===false || g.removed ||
    g.vel?.lengthSq?.()>1e-4 || Math.abs(g.angVel || 0)>1e-3 ||
    g.conveyorWorld?.[0] || g.conveyorWorld?.[1]));
}

export function propMesh(rec, kit, part) {
  if (typeof rec.buildMesh === 'function') { try { const m = rec.buildMesh(kit, part); if (m) return m; } catch (e) { console.error('[prop buildMesh ' + rec.id + ']', e); } }
  const r = rec.radius, c = rec.color ?? 0xffffff;
  const spin = kit.group(); spin.name = 'spin'; spin.position.y = r;
  let body;
  if (rec.shape === 'box') { body = kit.roundedBox(r * 2, r * 2, r * 2, r * 0.15, c); body.position.y = -r; }
  else if (rec.shape === 'oval') { body = kit.blob(r, c, undefined, 0.75, 0.75, 1.25); body.position.y = -r * 0.75; }
  else { body = kit.sphere(r, c); body.position.y = -r; }
  spin.add(body);
  return kit.group(spin);
}

// The same for a light ball that was hit or kicked ('hit': the air slows it too) or thrown ('thrown': its flight stays as it was aimed, it only goes on less after it lands).
const STRUCK = [5, 2.4], LANDED = [6, 3.5]; // hit, and thrown once it has come down
const HOP = 5.6, SOFT = [18, 11]; // a ball he walked into: speed up of its hop, what it loses each second on the ground and in the air (m/s)
export class PhysProp extends Actor {
  constructor(part, ctx, rec) {
    rec=propRecord(part,rec);
    super(part, ctx, { radius: rec.radius, height: rec.height, gravity: 30, hp: Infinity, stompable: false, contactDamage: 0 });
    this.rec = rec; this.isProp = true; this.carryable = rec.carry !== 'none'; this.kickable = !!rec.kickable;
    this.mass = rec.mass; this.restitution = rec.bounce; this.lastTouch = null; this.carriedBy = null;
    this.spinNode = this.object3D.getObjectByName('spin') || null;
    this.body.stepHeight = Math.min(0.25, rec.radius * 0.5);
    this._kickCd = 0; this.sleepT = 0; this.asleep = false; this._wakeT = 0;
    this.home = this.pos.clone(); this.homeYaw = this.yaw;
    this.fuseT = -1; this.thrownT = 0; this._hitSet = new Set(); this._goneT = 0; this._pid = _pid++; this._onProp = false;
    this._ride = null; this._rideAt = new THREE.Vector3(); // the crate this one stands on, and where that was
    if (rec.fuse && (rec.lit || part.props?.lit)) this.light();
  }
  get noContact() { return !!this.carriedBy || this._goneT > 0; }
  set noContact(v) {}
  get noSeparate() { return !!this.carriedBy || this._goneT > 0; }
  set noSeparate(v) {}
  light() { if (!this.rec.fuse || this.fuseT >= 0 || this._goneT > 0) return; this.fuseT = this.rec.fuse; try { this.ctx.audio?.play('fire', { pos: this.pos, pitch: 1.6, volume: 0.5 }); } catch (e) {} }
  wake() { this.asleep = false; this.sleepT = 0; }
  onPickedUp(player) { this.nudged = false; this.wake(); this.light(); this._hitSet.clear(); }
  onThrown(player) { this.wake(); this.thrownT = 1.5; this._hitSet.clear(); this.lastTouch = 'player'; this.light(); if (this.lightBall) { this._slows('thrown'); this._from = this.pos.y; } }
  // hits, kicks and throws send it only so far, except in a match, where shooting far is the game
  get lightBall() { return this.rec.shape === 'ball' && !!this.rec.roll && !this.rec.golf && this.mass < 1 && !this.ctx.match; }
  _slows(how) { this.nudged = how; this._slowFor = this.lastTouch; this._slowV = 99; }
  get gravityScale() { return (this.rec.gravityScale ?? 1) * (this.ctx.gravityScale ?? 1); }
  impulse(v, from = null) {
    this.nudged = false;
    this.wake();
    const k = 1 / Math.max(0.2, this.mass);
    this.body.vel.x += v.x * k; this.body.vel.y += v.y * k; this.body.vel.z += v.z * k;
    if (v.y > 0) this.body.grounded = false;
    this.sleepT = 0; if (from) this.lastTouch = from;
  }
  update(dt, ctx = this.ctx) {
    if ((this.rec.localGravity || this._onPlanet) && this.asleep && !this.body.grounded && !this._onProp) this.wake();
    if (this._opening) { this._opening = false; ctx.particles?.burst('poof', this.pos.clone(), { count: 8 }); try { ctx.audio?.play('break', { pos: this.pos }); this.rec.onBreak?.(this, ctx); } catch (e) { console.error(e); } this.broken = true; ctx.inside?.fire(this, 'broken'); this.destroy(); return; }
    if(this.impactDelay>0)this.impactDelay-=dt;
    if(this.impactPending){
      this.impactPending=false;
      if(this.rec.impactSignal)ctx.signals?.pulse(this.rec.impactSignal);
      if(this.rec.impactAction==='break'){ctx.particles?.burst('poof',this.pos.clone(),{count:12});try{this.rec.onBreak?.(this,ctx)}catch(e){console.error(e)}ctx.inside?.fire(this,'broken');this.destroy();return}
      if(this.rec.impactAction==='return home'){this._returnHome(ctx);return}
    }
    if (this._goneT > 0) { // exploded; waiting to respawn at home
      this._goneT -= dt;
      if (this._goneT <= 0) { this._resetSurface(); this.object3D.visible = true; this.pos.copy(this.home); this.yaw = this.homeYaw; this.body.vel.set(0, 0, 0); this.fuseT = -1; this.visScale.set(1, 1, 1); this.wake(); try { ctx.particles?.burst('sparkle', this.pos.clone().setY(this.pos.y + 0.4), { count: 10 }); } catch (e) {} }
      return;
    }
    if (this.fuseT >= 0) {
      this._fuseStep(dt, ctx);
      if (this._goneT > 0 || this.alive===false) return;
    }
    if (this.carriedBy) return; // carry system positions us
    if (this._kickCd > 0) this._kickCd -= dt;
    if (this._hopCd > 0) this._hopCd -= dt;
    if (this.thrownT > 0) this.thrownT -= dt;
    this.think(dt, ctx);
    this._rideStep();
    if (this.asleep) {
      this._wakeT -= dt;
      const g = this.body.groundCollider;
      if (movingSupport(g)) this.wake();
      else if (this._wakeT > 0) return;
      this._wakeT = 0.5;
    }
    this.physicsStep(dt, ctx);
    this._propContacts(ctx);
    const b = this.body, sp2 = b.vel.x * b.vel.x + b.vel.z * b.vel.z;
    if (this.nudged && (b.grounded && sp2 < .04 || this.nudged !== true && this.lastTouch !== this._slowFor)) this.nudged = false; // at rest, or a game has taken it over
    if ((b.grounded || this._onProp) && sp2 < .01 && Math.abs(b.vel.y)<.05 &&
        !(this.fuseT>0) && !movingSupport(b.groundCollider)) {
      this.sleepT += dt;
      if (this.sleepT>.8) { this.asleep=true; this._wakeT=.5; }
    } else this.wake();
    // Heavy crushing props can be dropped from above without a sideways kick.
    // Keep ordinary balls harmless until thrown or kicked by the player.
    const fallingCrush = this.rec.hit.kind === 'crush' && b.vel.y < -5;
    if (fallingCrush) this._hitActors(ctx, Math.sqrt(sp2 + b.vel.y ** 2));
    else if (sp2 > 25 && (this.thrownT > 0 || this.lastTouch === 'player' || this.lastTouch === ctx.player)) this._hitActors(ctx, Math.sqrt(sp2));
    else if (sp2 < 9) this._hitSet.clear();
    const ky = ctx.world?.killY ?? -30;
    const frame = ctx.worldRef?.gravity?.inFrame;
    const at = frame ? _v.copy(this.pos).applyQuaternion(frame.q) : this.pos;
    if (at.y < ky + 2 || ctx.worldRef?.deathZones?.wallPast(at)) this._returnHome(ctx);
  }
  // A crate on another crate goes where that one goes: pushed along, or carried by a moving platform.
  _rideStep() {
    const o = this._ride; if (!o) return;
    this._ride = null;
    if (o.alive === false || o.carriedBy || o._goneT > 0) { this.wake(); return; }
    _v.copy(o.pos).sub(this._rideAt);
    const d = _v.lengthSq(); if (d > 1) return; // sent home or through a door: it leaves without its load
    if (d > 1e-8) { this.pos.add(_v); this.wake(); }
    else if (this.asleep) this._ride = o;
  }
  // W3-feel: simple prop-vs-prop contacts (spheres around each prop's middle): positional separation weighted by mass,
  // inelastic-ish impulse along the normal, stacking (a prop resting on a sleeping / grounded one doesn't push it down).
  _propContacts(ctx) {
    const w = ctx.world; if (!w?.entitiesInRadius) return;
    const b = this.body, ra = this.rec.radius, ha = b.height ?? ra * 2;
    const ay = this.pos.y + ha * 0.5;
    let list;
    try { list = w.entitiesInRadius(this.pos, ra * 2 + 1.2, (e) => e !== this && e.isProp && !e.carriedBy && !(e._goneT > 0) && e.alive !== false, _near); } catch (e) { list = null; }
    this._onProp = false; this._ride = null;
    if (!list || !list.length) return;
    for (let i = 0; i < list.length; i++) {
      const o = list[i], ob = o.body; if (!ob) continue;
      const rb = o.rec?.radius ?? 0.4, hb = ob.height ?? rb * 2;
      const by = o.pos.y + hb * 0.5;
      let nx = this.pos.x - o.pos.x, ny = ay - by, nz = this.pos.z - o.pos.z, pen;
      if (this.rec.shape === 'box' && o.rec?.shape === 'box') { // crates: axis-aligned boxes (flat tops stack)
        const px = ra + rb - Math.abs(nx), py = (ha + hb) * 0.5 - Math.abs(ny), pz = ra + rb - Math.abs(nz);
        if (px <= 0 || py <= 0 || pz <= 0) continue;
        if (py <= px && py <= pz) { pen = py; nx = 0; nz = 0; ny = ny >= 0 ? 1 : -1; }
        else if (px <= pz) { pen = px; ny = 0; nz = 0; nx = nx >= 0 ? 1 : -1; }
        else { pen = pz; nx = 0; ny = 0; nz = nz >= 0 ? 1 : -1; }
      } else {
        const rr = ra + rb, d2 = nx * nx + ny * ny + nz * nz;
        if (d2 >= rr * rr) continue;
        let d = Math.sqrt(d2);
        if (d < 1e-4) { nx = ((this._pid * 7) % 5) - 2 || 1; ny = 0; nz = 1; d = Math.hypot(nx, nz); }
        nx /= d; ny /= d; nz /= d; pen = rr - d;
      }
      // the lower prop of a stack stays put when it rests on the ground (it carries the weight)
      const ma = Math.max(0.2, this.mass), mb = Math.max(0.2, o.mass ?? 1);
      let wa = mb / (ma + mb), wb = ma / (ma + mb);
      const boxes = this.rec.shape === 'box' && o.rec?.shape === 'box';
      if (ny > 0.55 && (ob.grounded || o.asleep || boxes && o._onProp)) {
        wa = 1; wb = 0; this._onProp = true;
        if (boxes && !this.gravityFrame) { this._ride = o; this._rideAt.copy(o.pos); }
      }
      else if (ny < -0.55 && (b.grounded || boxes && this._onProp)) { wa = 0; wb = 1; }
      this.pos.x += nx * pen * wa; this.pos.y += ny * pen * wa; this.pos.z += nz * pen * wa;
      if (wb > 0) { o.pos.x -= nx * pen * wb; o.pos.y -= ny * pen * wb; o.pos.z -= nz * pen * wb; }
      const vrel = (b.vel.x - ob.vel.x) * nx + (b.vel.y - ob.vel.y) * ny + (b.vel.z - ob.vel.z) * nz;
      if (vrel < 0) {
        const e = -vrel > 2 ? Math.min(this.restitution ?? 0.4, o.restitution ?? 0.4) : 0;
        const ima = wa > 0 ? 1 / ma : 0, imb = wb > 0 ? 1 / mb : 0;
        const j = (-(1 + e) * vrel) / Math.max(1e-6, ima + imb);
        b.vel.x += nx * j * ima; b.vel.y += ny * j * ima; b.vel.z += nz * j * ima;
        if (imb) { ob.vel.x -= nx * j * imb; ob.vel.y -= ny * j * imb; ob.vel.z -= nz * j * imb; if (-vrel > 0.6) { o.wake?.(); if (ny > -0.5) ob.grounded = ob.grounded && ny > -0.5; } }
        if (-vrel > 4) this._impact(-vrel, null, null);
        if (o.lastTouch == null && (this.lastTouch === 'player' || this.thrownT > 0) && -vrel > 3) o.lastTouch = 'player';
      }
      if (this._onProp && b.vel.y < 0 && ny > 0.55) b.vel.y = 0;
    }
  }
  _hitActors(ctx, sp) {
    const b = this.body, r = this.rec.radius;
    let list = [];
    try { list = ctx.world.entitiesInRadius(this.pos, r + 0.9, (e) => e !== this && e.isActor && !e.dead && !e.dying && !e.isProjectile && !e.isProp && !this._hitSet.has(e)) || []; } catch (e) { list = []; }
    for (const e of list) {
      const er = e.body?.radius ?? 0.5, eh = e.body?.height ?? 1;
      const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d > er + r + 0.1 || this.pos.y > e.pos.y + eh + 0.1 || this.pos.y + r * 2 < e.pos.y - 0.1) continue;
      this._hitSet.add(e);
      const dir = new THREE.Vector3(b.vel.x, 0, b.vel.z).normalize();
      const dmg = (this.rec.hit.damage ?? 1) * (sp > 14 ? 2 : 1);
      try { e.onHit?.({ kind: this.rec.hit.kind || 'ball', damage: dmg, from: this.ctx.player, dir, pos: this.pos.clone(), prop: this }, ctx); } catch (err) { console.error(err); }
      try { ctx.audio?.play('kick', { pos: this.pos, pitch: 0.9 }); ctx.particles?.burst('star', this.pos.clone().setY(this.pos.y + r), { count: 6 }); ctx.combat?.hitstop?.(0.03); } catch (err) {}
      // rebound off the target
      b.vel.x = -b.vel.x * 0.35 + (d > 1e-3 ? -dx / d : 0) * 1.5; b.vel.z = -b.vel.z * 0.35 + (d > 1e-3 ? -dz / d : 0) * 1.5; b.vel.y = Math.max(b.vel.y, 4); b.grounded = false;
      if (this.rec.fuse && this.fuseT > 0.25) this.fuseT = 0.25;
      break;
    }
  }
  _resetSurface() {
    this.body.grounded=false;
    this.body.groundCollider=null;
    this._propFrameReady=false;
    this._onProp=false;
  }
  _returnHome(ctx) {
    this._resetSurface();
    this.pos.copy(this.home); this.yaw = this.homeYaw; this.body.vel.set(0, 0, 0); this.fuseT = -1; this.lastTouch = null; this.wake();
    try { ctx.particles?.burst('poof', this.pos.clone().setY(this.pos.y + 0.4), { count: 8 }); } catch (e) {}
  }
  _fuseStep(dt, ctx) {
    this.fuseT -= dt;
    const f = this.fuseT, rate = f < 1 ? 16 : f < 2 ? 8 : 4;
    const on = Math.sin((this.rec.fuse - f) * rate * Math.PI) > 0;
    const k = 1 + (on ? 0.12 : 0) + (f < 0.6 ? (0.6 - f) * 0.5 : 0);
    this.visScale.set(k, k, k);
    if (on !== this._fuseOn) { this._fuseOn = on; if (on) this.hitFlash(0.08); }
    if (Math.random() < dt * 12) { try { ctx.particles?.burst('ember', this.pos.clone().setY(this.pos.y + this.rec.radius * 2.1), { count: 1, size: 0.25, speed: 1.5 }); } catch (e) {} }
    if (f <= 0) this.detonate(ctx);
  }
  detonate(ctx = this.ctx) {
    if (this._goneT > 0) return;
    const c = this.pos.clone().setY(this.pos.y + this.rec.radius);
    const carrier = this.carriedBy;
    if (carrier?.loadout?.carry?.item === this) { try { carrier.loadout.carry.release(); } catch (e) {} }
    this.carriedBy = null;
    const byPlayer = this.lastTouch === 'player' || this.lastTouch === ctx.player;
    try { ctx.combat?.explode?.(c, this.rec.blast ?? 3, { kind: 'explosion', damage: this.rec.blastDamage ?? 3, owner: byPlayer && !carrier ? ctx.player : this, from: this }); } catch (e) { console.error(e); }
    this.fuseT = -1;
    if (this.rec.respawn === false) { this.object3D.visible = false; this.destroy(); return; }
    this._goneT = 4; this.object3D.visible = false; this.body.vel.set(0, 0, 0);
  }
  physicsStep(dt, ctx = this.ctx) {
    const b = this.body, w = ctx?.world; if (!w) return;
    const swim = !!b.water;
    b.vel.y -= this.gravity * this.gravityScale * (swim ? -0.4 : 1) * dt; // props float up in water
    if (swim) b.vel.multiplyScalar(Math.max(0, 1 - 2 * dt));
    if (b.vel.y < -this.terminal) b.vel.y = -this.terminal;
    const vy0 = b.vel.y, vx0 = b.vel.x, vz0 = b.vel.z, wasG = b.grounded;
    const cv = b.grounded ? b.groundCollider?.conveyorWorld : null; // W3-feel: conveyors carry props too
    if (cv) { b.vel.x += cv[0]; b.vel.z += cv[1]; }
    w.moveBody(b, dt);
    if (cv) { b.vel.x -= cv[0]; b.vel.z -= cv[1]; }
    // bounce on landing
    if (b.grounded && this.nudged === 'thrown' && this.pos.y < this._from - 0.3) this.nudged = 'landed'; // it has come down where it was aimed (a hoop's rim is not the ground)
    if (b.grounded && !wasG && vy0 < -2.5) {
      b.vel.y = -vy0 * this.restitution * (this.nudged && this.nudged !== 'thrown' ? 0.8 : 1); if (b.vel.y > 1) b.grounded = false;
      this._impact(-vy0, b.groundNormal, b.groundCollider);
    } else if (b.grounded && b.vel.y < 0) b.vel.y = 0;
    // walls: reflect the horizontal velocity
    const wn = b.wallNormal;
    if (wn && (wn.x || wn.z)) {
      const dot = vx0 * wn.x + vz0 * wn.z;
      if (dot < -1) { b.vel.x = (vx0 - 2 * dot * wn.x) * Math.max(0.3, this.restitution); b.vel.z = (vz0 - 2 * dot * wn.z) * Math.max(0.3, this.restitution); this._impact(-dot, wn, null); }
    }
    // friction (balls roll far, boxes stop quickly)
    const gf = b.grounded ? b.groundCollider?.flags : null;
    const ice = !!(gf && gf.ice);
    if (this.nudged && this.nudged !== true && Math.hypot(b.vel.x, b.vel.z) > this._slowV + 1.5) this.nudged = false; // sent off by something else
    const slow = this.nudged === true ? SOFT : this.nudged === 'hit' ? STRUCK : this.nudged === 'landed' ? LANDED : null;
    const fr = b.grounded || this._onProp ? (ice ? (this.rec.roll ? 0.4 : 0.9) : slow ? slow[0] : this.rec.roll ? 3 : 9) : slow ? slow[1] : 0.15; // ice: props slide too
    const h = Math.hypot(b.vel.x, b.vel.z);
    if (h > 1e-3) { const k = Math.max(0, h - fr * dt) / h; b.vel.x *= k; b.vel.z *= k; }
    if (this.nudged) this._slowV = h;
    const ng = b.grounded ? b.groundCollider : null;
    if (ng?.flags?.bouncy) b.vel.y = typeof ng.flags.bouncy === 'number' ? ng.flags.bouncy * 0.8 : 14;
    // rolling spin (visual)
    if (this.spinNode && this.rec.roll && h > 0.05) {
      _v.set(b.vel.z, 0, -b.vel.x).normalize();
      const ang = (h * dt) / Math.max(0.05, this.rec.radius);
      const c = Math.cos(this.yaw), s = Math.sin(this.yaw); // axis into local space
      this.spinNode.rotateOnWorldAxis(_v.set(_v.x * c - _v.z * s, 0, _v.x * s + _v.z * c), ang);
    }
  }
  // Something inside that comes out when it breaks: then a throw, a hit or a ground pound breaks it. Otherwise it is as tough as ever.
  get opens() { const s = this.ctx.inside?.of(this); return !!s && s.when === 'broken' && !s.given; }
  _impact(speed, normal, collider) {
    if (speed > 5 && this.thrownT > 0 && this.opens) this._opening = true;
    if(this.rec.impactCount>0 && !(this.impactDelay>0) && speed>=this.rec.impactSpeed){
      this.impactDelay=.12;
      this.impactTally=(this.impactTally||0)+1;
      if(this.impactTally>=this.rec.impactCount){this.impactPending=true;this.impactTally=0}
    }
    if (speed > 4) { try { this.ctx.audio?.play('bounce', { pos: this.pos, volume: Math.min(1, speed / 14) }); } catch (e) {} }
    if(this.rec.impactCount>0)return; // explicit maker rule overrides the native impact callback
    try { this.rec.onImpact?.(this, { speed, normal, collider }, this.ctx); } catch (e) { console.error(e); }
  }
  // from: another character kicks as far as ever, the shorter flight is for what Lad does
  kick(dir, power = 1, from = null) {
    if (!this.kickable) return;
    _v.set(dir.x, 0, dir.z); if (_v.lengthSq() < 1e-6) return; _v.normalize();
    const light = this.lightBall && (from == null || from === 'player' || from === this.ctx.player), sp = light ? 8.5 + 2.8 * power : (5 + 5 * power) / Math.sqrt(Math.max(0.2, this.mass));
    const b = this.body; b.vel.x = _v.x * sp; b.vel.z = _v.z * sp; b.vel.y = Math.max(b.vel.y, light ? 3 + 2 * power : (3 + 3 * power) / Math.sqrt(this.mass)); b.grounded = false;
    this.sleepT = 0; this.asleep = false; if (from) this.lastTouch = from;
    this.nudged = false; this._kickCd = 0.25; this._hitSet.clear(); this.thrownT = 1; this.light(); if (light) this._slows('hit');
    try { this.ctx.audio?.play('kick', { pos: this.pos }); this.ctx.particles?.burst('dust', this.pos.clone(), { count: 4 }); } catch (e) {}
  }
  // Does he kick it by going into it? Only in a dive or slide, or in a match, where dribbling at a walk is the game.
  kickedBy(player) { const m = this.ctx.match; return !!(player.isDiving || m && m.ctrl?.alive !== false); }
  // Walked or run into: a hop ahead of him (at a run a little higher and farther), and it soon lies still again, so he can go right up to it
  // and pick it up. While he keeps going he pushes it along.
  nudge(x, z, speed, deep) {
    const v = this.body.vel, along = v.x * x + v.z * z, want = deep ? speed + 0.5 : speed * 0.45;
    if (along < want) { v.x += x * (want - along); v.z += z * (want - along); }
    if (this.body.grounded && !(this._hopCd > 0) && speed > 3) { v.y = HOP * (speed > 9.5 ? 1.2 : 1) / Math.sqrt(Math.max(1, this.mass)); this.body.grounded = false; this._hopCd = 0.5; this.light(); try { this.ctx.audio?.play('kick', { pos: this.pos, volume: 0.4, pitch: 1.25 }); } catch (e) {} }
    this.nudged = true; this.lastTouch = 'player';
  }
  onPlayerContact(player, contact, ctx = this.ctx) {
    if (!player || this.carriedBy || this._goneT > 0) return;
    if (this.rec.stand) return; // solid for him (play/bouncy.js): he stands on it, and pushedBy() moves it
    this.wake();
    if (contact?.kind === 'stomp') { player.bounce?.(8); this.impulse(_v.set(0, -2, 0), 'player'); return; }
    // side: a dive or slide kicks it, walking or running just nudges
    const hs = Math.hypot(player.vel?.x ?? 0, player.vel?.z ?? 0);
    const dx = this.pos.x - player.pos.x, dz = this.pos.z - player.pos.z;
    if (this.kickable && !this.kickedBy(player)) { const l = Math.hypot(dx, dz) || 1; if (!(this._kickCd > 0 || this.thrownT > 0)) this.nudge(dx / l, dz / l, hs, l < ((player.radius ?? 0.4) + this.rec.radius) * 0.75); }
    else if (this._kickCd <= 0 && (hs > 3 || player.isDiving)) this.kick({ x: dx, z: dz }, player.isDiving ? 1.6 : Math.min(1, hs / 8), 'player');
    else { const l = Math.hypot(dx, dz) || 1; this.body.vel.x += (dx / l) * 0.4; this.body.vel.z += (dz / l) * 0.4; }
  }
  // walking into a solid prop slides it along, up to a slow walk
  pushedBy(player, normal) {
    const l = Math.hypot(normal.x, normal.z); if (l < 0.5 || this.carriedBy || this._goneT > 0) return;
    const x = -normal.x / l, z = -normal.z / l, v = this.body.vel; if (v.x * x + v.z * z > 2.2) return;
    this.wake(); v.x += x * 0.6; v.z += z * 0.6; this.lastTouch = 'player';
  }
  onHit(hit, ctx = this.ctx) {
    if (!hit) return false;
    const fp = hit.from?.pos?.isVector3 ? hit.from.pos : hit.from?.isVector3 ? hit.from : ctx?.player?.pos ?? this.pos;
    const d = hit.dir?.isVector3 ? _v.copy(hit.dir) : _v.copy(this.pos).sub(fp);
    d.y = 0; if (d.lengthSq() < 1e-6) d.set(0, 0, 1); d.normalize();
    if (this.carriedBy || this._goneT > 0) return false;
    if (hit.prop === this) return false;
    const k = hit.kind === 'explosion' ? 14 : hit.kind === 'pound' ? 6 : hit.kind === 'water' ? 4 : 9 + (hit.knock ?? 0) * 0.5;
    const fromPlayer = hit.from === ctx?.player || hit.from?.isPlayer;
    if (this.lightBall && hit.kind !== 'water') { // how hard it is hit sets its speed, not how little it weighs: it used to leave the level
      const n = hit.kind === 'explosion' ? 20 : hit.knock ?? 0, sp = (hit.kind === 'fire' && !n ? 7.5 : 10.5) + 0.21 * n, up = Math.min(9, 4 + 0.12 * n + 0.3 * (hit.launch ?? 0)), v = this.body.vel;
      this.impulse({ x: 0, y: 0, z: 0 }, fromPlayer ? 'player' : hit.from ?? null); v.set(d.x * sp, Math.max(v.y, up), d.z * sp); this.body.grounded = false; this._slows('hit');
    } else this.impulse(d.set(d.x * k, hit.kind === 'water' ? 1.5 : 5 + Math.min(4, (hit.knock ?? 0) * 0.3), d.z * k), fromPlayer ? 'player' : hit.from ?? null);
    if ((fromPlayer || hit.kind === 'explosion') && hit.kind !== 'water' && this.opens) this._opening = true;
    if (fromPlayer) { this.thrownT = 1; this._hitSet.clear(); }
    if (this.rec.fuse) { if (hit.kind === 'explosion' || hit.kind === 'fire') { if (this.fuseT < 0 || this.fuseT > 0.15) this.fuseT = 0.15; } else this.light(); }
    return true;
  }
}
