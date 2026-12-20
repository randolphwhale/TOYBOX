// S1 Combat owns (Phase S0 baseline by the integrator). Entities for defineProjectile records.
// Spawn through ctx.combat.fire(projId, {from, dir, owner, speedMul}); or ctx.spawn(projId, {pos, vel}) then set e.owner.
// Behaviour: flies with velocity (+ rec.gravity m/s^2 down, x level gravity), raycasts the world each step (wall: bounce if
// rec.bounce > 0 else impact), hits Actors via onHit(hit) (skips its owner, other projectiles and props unless rec.hitsProps),
// hurts the player when the owner isn't the player, homing (rad/s) toward the nearest target, pierce (extra actors),
// splash (radius => ctx.combat.explode), trail (particle kind), life (s). hit = {kind, damage, element, knock, from, dir, pos}.
// rec.onImpact?(proj, {entity?, point, normal?}, ctx) runs on every impact. Set proj.owner = ctx.player to make it friendly.
// S1 extras: rec.returns (boomerang: flies out, comes back to its owner, pierces), rec.stick (arrows stay in walls for
// rec.stick seconds), rec.spin (rad/s visual spin of the mesh), rec.hitsProps (pushes PhysProps), rec.pitch (default true:
// the mesh pitches with its velocity), proj.damageMul / proj.hitOverride (set by combat.fire), player blocking/reflect via
// player.loadout.tryBlock(proj). F3: player shots that hit an actor feed the crosshair hit / kill marker (aim.markHit); a
// bouncing shot travels to the contact point before it reflects.
// W4: static / mechanism parts opt in to projectile hits. When the step's raycast hits a SOLID collider whose owner (not an
//   actor) has onProjectileHit(proj, info, ctx) or hittable:true:
//     onProjectileHit(proj, {hit (= proj.makeHit(owner)), point, normal, collider}, ctx) -> true: the projectile impacts there;
//       'pass': it flies on through this step (e.g. the part just broke); falsy: ordinary wall (bounce / impact / stick).
//     hittable:true (no onProjectileHit) -> owner.onHit(proj.makeHit(owner), ctx) once per projectile, then ordinary wall.
import * as THREE from 'three';
import { Actor } from '../play/Actor.js';
import { MASK } from '../core/constants.js';
import { getAim } from './aim.js';
import {materialMark,updateMark} from '../play/materialMark.js';
import {bodyPoint,fromBody} from '../play/actorFrame.js';
// W3-12 per-shot instance flags (set by the Loadout's family verbs / traits; never on the shared record):
//   hitOverride extras pass the whole hit vocabulary through makeHit (launch, pull, stagger, guardBreak, pierceArmor, weakMul,
//   precise, mark, status, traits, source, fabled ...); _cbSplit n (split into n shards on impact), _cbReturn (comes back like a
//   boomerang), _cbBurrow m (tunnels through the first m metres of wall), _cbSticky (sticks until detonated), _cbSurface kind
//   (leaves an elements surface), _cbBlast k (splash x k), _cbImpact(proj, info) callback, _cbDevice (sticks as a trap device),
//   _cbPath [entities] (visits painted targets in order, then returns), _cbPin s (pins the struck foe), _cbRoll (rolls along the
//   ground), _cbCatch() (called when a returning shot is caught), homingOverride (rad/s).
const HIT_EXTRA = ['launch', 'pull', 'stagger', 'guardBreak', 'pierceArmor', 'weakMul', 'precise', 'mark', 'status', 'traits', 'source', 'fabled', 'finisher', 'heavy', 'key', 'crit', 'edge', 'flank', 'backstab', 'imbue'];

const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _t = new THREE.Vector3();
const _toBody=new THREE.Vector3(),_up=new THREE.Vector3();
// The contact search allows a little aim error. That margin must not
// reach through a wall before the round has struck it. Check the short
// line to the nearest point on the receiver's axis, including when their
// feet and the projectile obey different gravity fields. Deliberate
// tunnelling remains a projectile travel rule above the contact test.
export function covered(ctx,center,actor){
  const h=actor.body?.height??actor.height??1;
  bodyPoint(ctx,actor,0,_toBody).sub(center);
  fromBody(ctx,actor,_up.set(0,1,0));
  const end=Math.min(.02,h*.5);
  _toBody.addScaledVector(_up,Math.max(end,Math.min(h-end,-_toBody.dot(_up))));
  const d=_toBody.length();
  return d>.01&&!!ctx.world.raycast?.(center,_toBody,d-.005,MASK.SOLID,{ignore:actor,skipOneWay:true});
}

export function projectileMesh(rec, kit, part) {
  if (typeof rec.buildMesh === 'function') { try { const m = rec.buildMesh(kit, part); if (m) return m; } catch (e) { console.error('[projectile buildMesh ' + rec.id + ']', e); } }
  const r = rec.radius, c = rec.color ?? 0xffe066;
  const m = kit.sphere(r, c, { emissive: c }); m.castShadow = false;
  return kit.group(m);
}

function targetPoint(ctx,actor,height,out){
  const g=ctx.worldRef?.gravity;
  if(g)return g.aimPoint(actor,height,out);
  return out.copy(actor.pos).setY(actor.pos.y+height);
}
// Steering by lerp + normalisation never turns when a toss is exactly
// outbound. Bank through that half-turn about local up, then close in
// faster as the target crosses our path. A dead-vertical shot banks on X.
const turnAxis = new THREE.Vector3();
function pursue(shot, delta, distance, speed, rate, dt){
  const v=shot.body.vel;
  if(!speed||distance<1e-6)return;
  const towards=_d.copy(delta).divideScalar(distance);
  if(v.lengthSq()<1e-8){v.copy(towards).multiplyScalar(speed);return}
  v.normalize();
  // Ease into the bank to preserve the reach of an ordinary toss.
  const dot=v.dot(towards),bank=dot<0?Math.max(.14,Math.sqrt(Math.max(0,1-dot*dot))):1;
  const turn=Math.min(Math.PI,dt*Math.max(rate*bank,speed/distance-1.5));
  if(dot>=-.8)shot._bankAxis=null;
  if(dot>=Math.cos(turn)){v.copy(towards).multiplyScalar(speed);return}
  const axis=turnAxis.crossVectors(v,towards);
  if(dot<-.8){
    // A chamber seam may turn "up" half way through a bank. Keep its
    // original world plane until pursuit has an unambiguous direction.
    const frame=shot.ctx.worldRef?.gravity?.inFrame;
    if(shot._bankAxis){
      axis.copy(shot._bankAxis);
      if(frame)axis.applyQuaternion(frame.inv);
    }else{
      const sign=axis.y<-.0001?-1:1;
      if(Math.abs(v.y)<.96)axis.set(0,sign,0);
      else axis.set(1,0,0);
      shot._bankAxis=axis.clone();
      if(frame)shot._bankAxis.applyQuaternion(frame.q);
    }
    axis.addScaledVector(v,-axis.dot(v));
    if(axis.lengthSq()<1e-8){
      if(Math.abs(v.y)<.96)axis.set(0,1,0).addScaledVector(v,-v.y);
      else axis.set(1,0,0).addScaledVector(v,-v.x);
    }
  }
  v.applyAxisAngle(axis.normalize(),turn).multiplyScalar(speed);
}
export class ProjectileEntity extends Actor {
  constructor(part, ctx, rec) {
    // Instance changes must never mutate the shared weapon definition.
    const p=part.props||{},s=part.scale?.[0]||1;
    const read=(v,d,lo,hi)=>Number.isFinite(v)?Math.max(lo,Math.min(hi,v)):d;
    if(s!==1||p.flightSpeed!=null||p.flightGravity!=null||p.flightLife!=null||p.flightDamage!=null)
      rec={...rec,radius:rec.radius*s,speed:read(p.flightSpeed,rec.speed,0,150),
        gravity:read(p.flightGravity,rec.gravity,0,120),life:read(p.flightLife,rec.life,.05,30),
        hit:{...rec.hit,damage:read(p.flightDamage,rec.hit.damage,0,50)}};
    super(part, ctx, { radius: rec.radius, height: rec.radius * 2, gravity: rec.gravity, hp: 1, stompable: false, contactDamage: 0 });
    this.rec = rec; this.isProjectile = true; this.noContact = true; this.noSeparate = true;
    this.life = rec.life; this.bouncesLeft = rec.bounce; this.pierceLeft = rec.pierce; this.hitSet = new Set(); this.trailT = 0;
    this.owner = null; // set by combat.fire / spawner (ctx.player for player shots)
    this.vis = this.object3D.children[0] || null; this.age = 0; this.stuckT = 0; this.returning = false;
    const v = part.vel ?? part.props?.vel;
    if (Array.isArray(v)) this.body.vel.set(+v[0] || 0, +v[1] || 0, +v[2] || 0);
    else this.body.vel.set(Math.sin(this.yaw) * rec.speed, 0, Math.cos(this.yaw) * rec.speed);
  }
  get fromPlayer() { const o = this.owner ?? this.spawner; return !!o && (o === this.ctx.player || o.isPlayer || o === 'player'); }
  center(out = _o) {
    const g=this.ctx.worldRef?.gravity;
    if(this._lodged){
      const m=this._lodged;
      out.set(0,this.rec.radius,0).applyQuaternion(m.rotation).add(m.pos);
      return g?.inFrame?out.applyQuaternion(g.inFrame.inv):out;
    }
    // Outside update(), trails, mods and remote detonators may query the
    // same shot from another actor's frame, or directly in scene space.
    if(g&&(this.gravityFrame||g.inFrame)&&this.gravityFrame!==g.inFrame)return g.aimPoint(this,this.rec.radius,out);
    return out.set(this.pos.x, this.pos.y + this.rec.radius, this.pos.z);
  }
  _stick(seconds,collider){
    this._done=false;this.stuckT=seconds;this.body.vel.set(0,0,0);
    const support=(collider?.original||collider)?.owner;
    if(!support?.pos||support.isActor)return;
    const f=this.ctx.worldRef?.gravity?.inFrame;
    const pos=f?this.pos.clone().applyQuaternion(f.q):this.pos;
    this._lodged=materialMark(pos,f?.q||new THREE.Quaternion(),support);
    this.towerBasis=this._lodged.rotation;
  }
  update(dt, ctx = this.ctx) {
    if (!this.alive) return;
    const v = this.body.vel, r = this.rec;
    this.age += dt;
    if(this.stuckT>0){
      this.stuckT-=dt;
      // A pinned shot lives on the material, even after its surrounding
      // gravity changes. Remote detonation reads the same moved centre.
      const m=this._lodged;
      if(m&&(m.field.alive===false||m.field.inactive))this.stuckT=0;
      if(this.stuckT<=0){this.destroy();return}
      if(m)this.pos.copy(updateMark(m).pos);
      if(this.stuckT<.3&&this.vis)this.vis.scale.setScalar(Math.max(.01,this.stuckT/.3));
      return;
    }
    if (this._cbPath?.length) { if (this._pathStep(dt, ctx)) return; }
    else if (r.returns || this._cbReturn) { if (this._returnStep(dt, ctx)) return; }
    else if ((this.life -= dt) <= 0) { this.impact(null, null, null, true); return; }
    if (this._cbRoll && v.y < -1 && this.age > 0.1) { const c0 = this.center(_o); let g = null; try { g = ctx.world.raycast(c0, _t.set(0, -1, 0), r.radius + 0.15, MASK.SOLID); } catch (e) {} if (g) { v.y = 0; this.pos.y = g.point.y; } }
    if (r.gravity) v.y -= r.gravity * (ctx.gravityScale ?? 1) * dt;
    if (r.homing > 0 || this.homingOverride > 0) this._home(dt);
    // world: raycast along the step
    const sp = v.length();
    let bounced = false;
    if (sp > 1e-4) {
      const c = this.center(_o); _d.copy(v).divideScalar(sp);
      let hit = null; try { hit = ctx.world.raycast(c, _d, sp * dt + r.radius, MASK.SOLID); } catch (e) { hit = null; }
      let pass = false;
      if (hit && hit.collider?.flags?.solid !== false && !hit.collider?.flags?.oneWay) {
        const ow = hit.collider.owner;
        if (ow && ow !== this && !ow.isActor && ow.alive !== false && (typeof ow.onProjectileHit === 'function' || ow.hittable === true)) {
          const res = this._hitStatic(ow, hit, ctx);
          if (!this.alive || this._done) return;
          if (res === true) { this.pos.addScaledVector(_d, Math.max(0, hit.dist - r.radius)); this.impact(null, hit.point, hit.normal,false,hit.collider); return; }
          if (res === 'pass') pass = true;
        }
      }
      if (!pass && hit && this._cbBurrow > 0) { const th = this._cbBurrow; let back = null; try { back = ctx.world.raycast(_t.copy(c).addScaledVector(_d, hit.dist + th), _o.copy(_d).negate(), th, MASK.SOLID); } catch (e) {} if (!back || back.dist > 0.05) { this._cbBurrow = 0; pass = true; this.pos.addScaledVector(_d, hit.dist + th - (back ? back.dist : 0) + r.radius); try { ctx.particles?.burst('dust', this.pos.clone(), { count: 6 }); } catch (e) {} } }
      if (!pass && hit && hit.collider?.flags?.solid !== false && !hit.collider?.flags?.oneWay) {
        if ((r.returns || this._cbReturn) && !this.returning) { this.returning = true; v.multiplyScalar(-0.8); }
        else if (r.returns || this._cbReturn) { /* fly through on the way home */ }
        else if (this.bouncesLeft > 0 && hit.normal) {
          // F3: travel to the contact point first, then reflect (reflecting at the start of the step turned bouncy shots
          // around up to speed * dt + radius in front of the wall, i.e. off the aimed point)
          this.pos.addScaledVector(_d, Math.max(0, hit.dist - r.radius)); bounced = true;
          this.bouncesLeft--; const dn = v.dot(hit.normal); v.addScaledVector(hit.normal, -2 * dn).multiplyScalar(0.85);
          try { ctx.audio?.play('bounce', { pos: this.pos, volume: 0.4 }); } catch (e) {}
        } else { this.pos.addScaledVector(_d, Math.max(0, hit.dist - r.radius)); this.impact(null, hit.point, hit.normal,false,hit.collider); return; }
      }
    }
    if (!bounced) this.pos.addScaledVector(v, dt);
    if (!r.spin) this.yaw = Math.atan2(v.x, v.z);
    if (this.vis) {
      if (r.spin) this.vis.rotation.y += r.spin * dt;
      else if (r.pitch !== false) this.vis.rotation.x = -Math.atan2(v.y, Math.hypot(v.x, v.z) || 1e-6);
    }
    // actors
    const c = this.center(_o);
    let list = [];
    try { list = ctx.world.entitiesInRadius(c, r.radius + 0.25 + (this.fromPlayer ? 0.15 : 0), (e) => e !== this && e.isActor && !e.dead && !e.dying && !e.isProjectile && !e.carriedBy && (r.hitsProps || !e.isProp) && e !== this.owner && e !== this.spawner) || []; } catch (e) { list = []; }
    for (const e of list) {
      if (this.hitSet.has(e)) continue;
      if (this.fromPlayer && (e._borrowed || e.ctrl?._borrowed)) continue;
      // A Pal can stand in a firing lane. Ignoring damage in its onHit
      // alone would still consume the shot and flash a false hit marker.
      if(this.fromPlayer&&!r.friendlyFire&&(e.isPal||e.isCompanion||e.friendly||e.team==='player'))continue;
      if (!this.fromPlayer && e.isEnemy && !r.friendlyFire) continue; // enemy shots don't hit enemies
      if(covered(ctx,c,e))continue;
      this.hitSet.add(e);
      const wasDead = !!e.dead;
      try { e.onHit?.(this.makeHit(e), ctx); } catch (err) { console.error(err); }
      if (this.fromPlayer) {
        if (!e.isProp) { try { getAim(ctx)?.markHit({ kind: !wasDead && e.dead ? 'kill' : 'hit', pos: c.clone() }); } catch (err) {} } // F3 crosshair hit marker
        try { ctx.audio?.play(r.hit.kind === 'water' ? 'splash' : 'slash', { pos: c, volume: 0.6, pitch: 1.3 }); ctx.particles?.burst(r.hit.kind === 'water' ? 'splash' : 'star', c.clone(), { count: 4 }); } catch (err) {}
        const kn = (r.hit.knock ?? (r.hit.kind === 'water' ? 3 : 1.5)) * (this.damageMul ?? 1);
        if (!wasDead && !e.dead && !e.isProp && e.body?.vel && kn > 0 && !e.heavy) { const h = Math.hypot(v.x, v.z) || 1; e.body.vel.x += (v.x / h) * kn; e.body.vel.z += (v.z / h) * kn; }
      }
      if (e.isProp && r.hitsProps) { try { e.impulse?.(_t.copy(v).multiplyScalar(0.12).setY(1.5), this.owner); } catch (err) {} }
      if (this._cbPin && this.fromPlayer && !e.dead && 'stopT' in e) e.stopT = Math.max(e.stopT || 0, this._cbPin);
      if (r.returns || this._cbReturn || this._cbPath) continue;
      if (this.pierceLeft-- <= 0) { this.impact(e, c.clone(), null); return; }
    }
    // player
    const source=this.owner??this.spawner;
    const ally=source&&(source.isPal||source.isCompanion||source.friendly||source.team==='player');
    if (!this.fromPlayer&&(!ally||r.friendlyFire)) {
      const p = ctx.player;
      if (p && !p.dead && p.pos) {
        const target=ctx.borrow?.subject||p, height=target.height??1.6;
        const end=Math.min(.3,height*.5);
        const y = Math.min(Math.max(c.y, p.pos.y + end), p.pos.y + height - end);
        const gravity=ctx.worldRef?.gravity;
        const hit=gravity&&(p.gravityFrame||gravity.inFrame)
          ?gravity.shotTouches(c,r.radius,target)
          :Math.hypot(c.x - p.pos.x, c.y - y, c.z - p.pos.z) < r.radius + (target.radius ?? 0.4);
        if (hit&&!covered(ctx,c,target)) {
          let blocked = false; try { blocked = !!p.loadout?.tryBlock?.(this); } catch (err) {}
          if (blocked) return;
          if (!p.invincible&&r.hit.damage!==0) { try { p.hurt?.(Math.max(1, Math.round(r.hit.damage)), { from: this.pos.clone(), knockback: true, reason: r.hit.kind }); } catch (err) { console.error(err); } }
          this.impact(p, c.clone(), null); return;
        }
      }
    }
    if (r.trail) { this.trailT -= dt; if (this.trailT <= 0) { this.trailT = 0.05; try { ctx.particles?.burst(r.trail, c.clone(), { count: 1, size: 0.5, speed: 0.3, color: r.color }); } catch (e) {} } }
  }
  _returnStep(dt, ctx) {
    const r = this.rec, v = this.body.vel, o = this.owner?.pos ? this.owner : ctx.player;
    if (!this.returning && this.age > r.life * 0.45) this.returning = true;
    if (this.returning && o?.pos) {
      const sp = Math.max(r.speed, v.length());
      targetPoint(ctx,o,1,_t).sub(this.center(_o));
      const d = _t.length();
      pursue(this,_t,d,sp,6,dt);
      // Fast recalls may cross the hand completely in a single tick.
      const toHand=sp>0?Math.min(dt,Math.max(0,v.dot(_t)/(sp*sp))):0;
      if (_d.copy(_t).addScaledVector(v,-toHand).lengthSq()<.81) {
        this.pos.addScaledVector(v,toHand);
        try { ctx.audio?.play('pickup', { pos: this.pos, pitch: 1.4, volume: 0.5 }); } catch (e) {}
        this.caught=true;try { this._cbCatch?.(); } catch (e) {}
        this.destroy();return true;
      }
      if(this.age>r.life*2.5){this.destroy();return true}
      if (this._cbRecallDrag) { for (const e of ctx.world.entitiesInRadius(this.pos, 1.2, (x) => x.isEnemy && !x.dead && x.body?.vel) || []) { e.body.vel.x = _t.x * 0.5; e.body.vel.z = _t.z * 0.5; } }
      this.hitSet.clear?.();
    } else v.multiplyScalar(Math.max(0, 1 - dt * 1.2));
    return false;
  }
  // returners hold-paint: fly to each painted target in order, then come home
  _pathStep(dt, ctx) {
    const v = this.body.vel, sp = Math.max(this.rec.speed, v.length()), tgt = this._cbPath[0];
    this.life = Math.max(this.life, 1);
    if (!tgt || tgt.dead || tgt.alive === false) { this._cbPath.shift(); if (!this._cbPath.length) { this._cbReturn = true; this.returning = true; this._cbPath = null; } return false; }
    targetPoint(ctx,tgt,(tgt.body?.height ?? 1)*.5,_t).sub(this.center(_o));
    const d = _t.length();
    if (d < 0.8) { this._cbPath.shift(); this.hitSet.delete(tgt); if (!this._cbPath.length) { this._cbReturn = true; this.returning = true; this._cbPath = null; } return false; }
    pursue(this,_t,d,sp,9,dt);
    if (this.age > 8) { this._cbPath = null; this._cbReturn = true; this.returning = true; }
    return false;
  }
  _hitStatic(ow, hit, ctx) {
    if (typeof ow.onProjectileHit === 'function') {
      try { return ow.onProjectileHit(this, { hit: this.makeHit(ow), point: hit.point, normal: hit.normal, collider: hit.collider }, ctx); } catch (e) { console.error('[onProjectileHit ' + (ow.part?.type ?? '?') + ']', e); return false; }
    }
    if (this.hitSet.has(ow) || typeof ow.onHit !== 'function') return false;
    this.hitSet.add(ow);
    try { ow.onHit(this.makeHit(ow), ctx); } catch (e) { console.error(e); }
    return false;
  }
  makeHit(target) {
    const h = this.hitOverride ? { ...this.rec.hit, ...this.hitOverride } : this.rec.hit;
    const out = { kind: h.kind, damage: h.damage * (this.damageMul ?? 1), element: h.element, knock: h.knock, from: this.owner ?? this, dir: _t.copy(this.body.vel).setY(0).normalize().clone(), pos: this.center(new THREE.Vector3()), projectile: this };
    if (this.hitOverride) for (const k of HIT_EXTRA) if (h[k] != null) out[k] = h[k];
    return out;
  }
  _home(dt) {
    const c = this.center(_o); let best = null, bd = 30 * 30;
    if (this.fromPlayer) {
      for (const e of this.ctx.world.entitiesInRadius(c, 30, (e) => e.isEnemy && !e.dead && !e.isProjectile && !e._borrowed && e!==this.spawner && !e.friendly && !e.isPal) || []) { const d = e.pos.distanceToSquared(c); if (d < bd) { bd = d; best = e; } }
    } else if (this.ctx.player && !this.ctx.player.dead) best = this.ctx.player;
    if (!best) return;
    const v = this.body.vel, sp = v.length();
    targetPoint(this.ctx,best,.8,_d).sub(c).normalize().multiplyScalar(sp);
    v.lerp(_d, Math.min(1, (this.homingOverride ?? this.rec.homing) * dt * 0.5)).setLength(sp);
  }
  impact(entity, point, normal, expired = false, collider = null) {
    if (!this.alive || this._done) return; this._done = true;
    const ctx = this.ctx, r = this.rec, p = point || this.center(new THREE.Vector3());
    try { r.onImpact?.(this, { entity, point: p, normal, expired }, ctx); } catch (e) { console.error(e); }
    try { this._cbImpact?.(this, { entity, point: p, normal, expired }); } catch (e) { console.error(e); }
    if ((this._cbSticky || this._cbDevice) && !expired && !entity && normal) {
      this._stick(this._cbDevice ? .05 : 8,collider);
      if(this._cbDevice){try{ctx.player?.loadout?._placeDevice?.(this._cbDevice.rec,p.clone(),{})}catch(e){}}
      try{ctx.audio?.play('land',{pos:p,pitch:1.6,volume:.5})}catch(e){}
      return;
    }
    if(this._cbSurface&&!expired){
      const k=this._cbSurface;
      if(k==='grow'){
        const y=new THREE.Vector3(0,1,0),axis=normal||y;
        const shape=ctx.spawn?.('cb_temp_shape',{pos:p.clone().addScaledVector(axis,-.1),
          props:{shape:'flower',life:10,w:1.4,h:.5,d:1.4,color:0xff6ad5}});
        if(shape){
          const q=new THREE.Quaternion().setFromUnitVectors(y,axis),f=ctx.worldRef?.gravity?.inFrame;
          if(f)q.premultiply(f.q);
          const owner=(collider?.original||collider)?.owner;
          shape.arenaMark=materialMark(shape.pos,q,owner?.pos&&!owner.isActor?owner:null);
          shape._colTilt=q.toArray();
          ctx.world?._refreshOwner?.(shape);
        }
      }else{
        const paint=k==='slick'||k==='sticky'||k==='bouncy';
        ctx.elements?.surface?.(p.clone(),1.6,paint?'paint':k,paint?8:6,{variant:k,hitNormal:normal,collider});
      }
    }
    if (this._cbSplit > 0 && !expired && this.fromPlayer) { const n = this._cbSplit; this._cbSplit = 0; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; try { const sh = ctx.combat?.fire?.('cb_shard', { from: p.clone().setY(p.y + 0.2), dir: new THREE.Vector3(Math.sin(a), 0.25, Math.cos(a)), owner: this.owner, aimed: true, damageMul: Math.max(0.4, (this.damageMul ?? 1) * 0.5) }); if (sh && entity) sh.hitSet.add(entity); } catch (e) {} } }
    if (r.stick && !entity && !expired && normal) {
      this._stick(+r.stick||2,collider);
      try{ctx.audio?.play('land',{pos:p,pitch:1.8,volume:.4});ctx.particles?.burst('dust',p,{count:3,size:.3})}catch(e){}
      return;
    }
    if (r.splash > 0 && !expired) { try { ctx.combat?.explode?.(p, r.splash * (this._cbBlast || 1), { ...r.hit, ...(this.hitOverride || {}), damage: r.hit.damage * (this.damageMul ?? 1), kind: r.hit.kind === 'shot' ? 'explosion' : r.hit.kind, from: this.owner ?? this, owner: this.owner }); } catch (e) { console.error(e); } }
    try { ctx.particles?.burst(expired ? 'poof' : 'sparkle', p, { count: expired ? 3 : 6, size: 0.6, color: r.color }); } catch (e) {}
    this.destroy();
  }
  onHit() { return false; } // reflect etc. is S1's job
  onPlayerContact() {}
}
