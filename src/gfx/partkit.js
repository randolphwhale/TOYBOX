import {kartOf} from '../play/contactShape.js';
// Stream D owns. Shared runtime helpers for stream D part files (land/water/items/pickups).
import * as THREE from 'three';
import { Entity } from '../play/Entity.js';
import { tiltedMover, moverPoint } from '../play/movingPose.js';

const _v = new THREE.Vector3();
const _one = new THREE.Vector3(1, 1, 1);
const _c = new THREE.Vector3(); // scratch for per-frame proximity checks (no allocations in update loops)
// local (unscaled part space) -> world position for an entity
export function toWorld(ent, x, y, z, out = new THREE.Vector3()) {
  const s = ent.scale || _one; const c = Math.cos(ent.yaw || 0), sn = Math.sin(ent.yaw || 0);
  const lx = x * s.x, ly = y * s.y, lz = z * s.z;
  if(ent._pickupPose)return out.set(lx,ly,lz).applyQuaternion(ent._pickupPose.rotation).add(ent.pos);
  if(tiltedMover(ent))return moverPoint(ent,x,y,z,out);
  return out.set(ent.pos.x + lx * c + lz * sn, ent.pos.y + ly, ent.pos.z - lx * sn + lz * c);
}
// is the player touching a sphere-ish item at world position p with radius r?
export function playerTouches(ctx, p, r = 0.5) {
  const pl = ctx?.player; if (!pl || !pl.pos || pl.dead) return false;
  const kart=kartOf(pl);
  const frame=ctx.worldRef?.gravity?.inFrame;
  if(pl.gravityFrame||frame){
    const touching=(base,radius,height)=>{
      const delta=new THREE.Vector3().subVectors(p,base);
      if(frame)delta.applyQuaternion(frame.q);
      if(pl.gravityFrame)delta.applyQuaternion(pl.gravityFrame.inv);
      return delta.x**2+delta.z**2<=(r+radius)**2&&delta.y+r>=-.05&&delta.y-r<=height;
    };
    if(kart&&touching(kart.pos,kart.body.radius,kart.body.height))return true;
    return touching(pl.pos,pl.radius??.4,pl.height??1.6);
  }
  if(kart){
    const dx=kart.pos.x-p.x,dz=kart.pos.z-p.z;
    if(dx*dx+dz*dz<=(r+kart.body.radius)**2&&p.y+r>=kart.pos.y-.05&&p.y-r<=kart.pos.y+kart.body.height)return true;
  }
  const pr = pl.radius ?? 0.4, ph = (pl.height ?? 1.6) * (pl.object3D?.scale?.y > 1.2 ? 1.5 : 1);
  const dx = pl.pos.x - p.x, dz = pl.pos.z - p.z;
  if (dx * dx + dz * dz > (r + pr) * (r + pr)) return false;
  return p.y + r >= pl.pos.y - 0.05 && p.y - r <= pl.pos.y + ph;
}
export const burst = (ctx, kind, pos, opts) => { try { ctx?.particles?.burst?.(kind, pos, opts); } catch (e) {} };
export const sound = (ctx, name, opts) => { try { ctx?.audio?.play?.(name, opts); } catch (e) {} };
export const P = (part) => part?.props || {};

// Collectible: spins/bobs its child named 'spin', detects the player via sensor overlap OR a distance check,
// calls this.collect(ctx) once. Supports props.pop (rise out of an item box) and props.autoCollect.
export class Collectible extends Entity {
  constructor(part, ctx, opts = {}) {
    super(part, ctx, opts);
    this.spinNode = this.object3D.getObjectByName('spin') || this.object3D;
    this.spinRate = opts.spinRate ?? 3; this.bobAmp = opts.bobAmp ?? 0.12; this.radius = opts.radius ?? 0.5; this.centerY = opts.centerY ?? 0.5;
    this.t = Math.random() * 6; this.collected = false; this.baseY = this.spinNode.position.y;
    const pr = P(part);
    if(this.def?.props?.takeWhen){
      this.fixedColliderOffsets=true;
      this.takeWhen=pr.takeWhen;
      this.reachMul=Number.isFinite(pr.collectRadius)?Math.min(4,Math.max(.25,pr.collectRadius)):1;
      this.radius*=this.scale.x*this.reachMul;
      this.floatSpeed=Number.isFinite(pr.floatSpeed)?Math.min(4,Math.max(0,pr.floatSpeed)):1;
      this.collectSignal=pr.collectSignal;this.hideLocked=pr.lockedLook==='hide';
      this.rewardMode=pr.rewardMode;
      if(Number.isFinite(pr.spinMul))this.spinRate*=Math.min(3,Math.max(-3,pr.spinMul));
      if(Number.isFinite(pr.bobMul))this.bobAmp*=Math.min(2,Math.max(0,pr.bobMul));
      this.rewardSignal=pr.rewardSignal;
    }
    if(this.def?.props?.supplyCount && Number.isFinite(pr.supplyCount) && pr.supplyCount!==1 && !pr.pop && !part.vel){
      this.stock={left:Math.min(50,Math.max(0,Math.round(pr.supplyCount)))||Infinity,
        delay:Math.max(.5,Math.min(300,Number.isFinite(pr.refillTime)?pr.refillTime:10)),scale:this.spinNode.scale.clone()};
    }
    this.pop = pr.pop ? { t: 0, h: pr.popHeight ?? 1.2, auto: !!pr.autoCollect } : null;
    this.vel = part.vel ? new THREE.Vector3(...(Array.isArray(part.vel) ? part.vel : [part.vel.x, part.vel.y, part.vel.z])) : null;
    this.isCollectible=true;
    if (this.pop) this.spinNode.scale.setScalar(0.3);
  }
  update(dt, ctx) {
    this.t += dt;
    if (this.collected) {
      if(this.stock?.left>0 && this.stock.waiting){
        const stock=this.stock;
        if(this.ct<.22){
          this.ct+=dt;this.spinNode.scale.copy(stock.scale).multiplyScalar(Math.max(0,1-this.ct/.22));
          if(this.ct>=.22)this.spinNode.visible=false;
        }
        if((stock.remaining-=dt)>0)return;
        stock.waiting=false;
        this.collected=false;this.spinNode.scale.copy(stock.scale);this.spinNode.visible=true;
        this.setCollidersEnabled(true);
      } else {this.afterCollect(dt);return}
    }
    if(this.stock?.leave){
      const p=ctx.player, r=this.radius+(p?.radius??.4)+.2;
      if(p?.pos){
        const delta=_v.subVectors(p.pos,this.pos);
        if(this._pickupPose)delta.addScaledVector(this._pickupPose.up,-delta.dot(this._pickupPose.up));
        else delta.y=0;
        if(delta.lengthSq()>r*r)this.stock.leave=false;
      }
    }
    const n = this.spinNode;
    if(this.collectSignal&&this.hideLocked){
      const hide=!ctx.signals?.get(this.collectSignal);
      if(hide&&!this._locked){this._beforeLock=n.visible;n.visible=false;this._locked=true}
      else if(!hide&&this._locked){n.visible=this._beforeLock;this._locked=false}
    }
    n.rotation.y += this.spinRate * dt * (this.pop && this.pop.t < 0.5 ? 3 : 1);
    let y = this.baseY + Math.sin(this.t * 2.6 * (this.floatSpeed??1)) * this.bobAmp;
    if (this.pop) {
      const p = this.pop; p.t += dt;
      const k = Math.min(1, p.t / 0.45); n.scale.setScalar(0.3 + 0.7 * (1 - Math.pow(1 - k, 3)));
      y += p.h * (p.auto ? Math.sin(Math.min(1, p.t / 0.5) * Math.PI * 0.5) : 1 - Math.pow(1 - k, 3));
      // On a wall the pickup's local Y is the surface normal. Let the
      // initial pop settle within walking reach instead of hovering overhead.
      if(this.gravityFrame&&!p.auto&&p.h>.32&&p.t>.45)
        y-=(p.h-.32)*Math.min(1,(p.t-.45)/.35);
      if (p.auto && p.t > 0.45) { this.collect(ctx); return; }
      if (p.t < 0.3) { n.position.y = y; return; } // can't grab mid-pop
    }
    if (this.vel) { this.vel.y -= 25 * dt; this.pos.addScaledVector(this.vel, dt); const g = ctx.world?.groundAt?.(this.pos.x, this.pos.z, this.pos.y + 0.5, 1); if (g && this.pos.y <= g.y && this.vel.y < 0) { this.pos.y = g.y; this.vel.y *= -0.35; this.vel.x *= 0.6; this.vel.z *= 0.6; if (Math.abs(this.vel.y) < 1) this.vel = null; } this.setPose(this.pos, this.yaw); }
    n.position.y = y;
    // The spin axis passes through local (0,y,0). Yaw leaves it unchanged.
    // Avoid trig and vertical bounds work for every distant pickup each tick.
    const pl=ctx.player;
    if(!pl?.pos || this.takeWhen==='display only')return;
    const reach=this.radius+(pl.radius??.4);
    if(!pl.mounted&&!pl.gravityFrame&&!this.gravityFrame&&!this._pickupPose&&(Math.abs(this.pos.x-pl.pos.x)>reach||Math.abs(this.pos.z-pl.pos.z)>reach))return;
    if(this._pickupPose)toWorld(this,0,this.centerY+(y-this.baseY),0,_c);
    else _c.set(this.pos.x,this.pos.y+(this.centerY+(y-this.baseY))*this.scale.y,this.pos.z);
    if(playerTouches(ctx,_c,this.radius))this.collect(ctx);
  }
  onPlayerContact(player, contact, ctx) { if (!(this.reachMul<1)&&contact?.kind === 'overlap' && !(this.pop && this.pop.t < 0.3)) this.collect(ctx); }
  canCollect(ctx) {
    if (this.collected||this.stock?.leave)return false;
    if(this.collectSignal&&!ctx.signals?.get(this.collectSignal))return false;
    const how=this.takeWhen;
    if(how==='in kart'&&!kartOf(ctx.player)||how==='on foot'&&ctx.player?.mounted||how==='ground pound'&&!ctx.player?.isPounding)return false;
    if(how && how!=='touch'){
      const hero=ctx.player;
      if(!hero||hero.dead||how==='display only'||(how==='spin'&&!hero.isSpinning)||(how==='in air'&&hero.grounded)||(how==='on ground'&&!hero.grounded))return false;
    }
    return true;
  }
  collect(ctx){
    if(!this.canCollect(ctx))return;
    this.collected = true; this.ct = 0;
    if(this.stock && --this.stock.left>0){
      this.stock.remaining=this.stock.delay;this.stock.waiting=this.stock.leave=true;
    }
    try { this.setCollidersEnabled(false); } catch (e) {}
    this.onCollect(ctx);
    const ch=this.rewardSignal;
    if(ch){
      if(this.rewardMode==='pulse')ctx.signals?.pulse(ch);
      else if(this.rewardMode==='toggle')ctx.signals?.toggle(ch);
      else ctx.signals?.set?.(ch,this.rewardMode!=='turn off');
    }
  }
  onCollect(ctx) {}
  // default: quick shrink+rise then despawn (once)
  afterCollect(dt) { this.ct += dt; const n = this.spinNode; n.position.y += dt * 4; n.rotation.y += dt * 20; n.scale.multiplyScalar(Math.max(0, 1 - dt * 6)); if (this.ct > 0.3) this.gone(); }
  gone() { if (this._gone) return; this._gone = true; this.object3D.visible = false; this.destroy(); }
}

// colour prop parser: number, '#rrggbb', '0x..', COLORS key
import { COLORS } from '../core/constants.js';
export function colorOf(v, def = 0xffffff) {
  if (typeof v === 'number' && isFinite(v)) return v;
  if (typeof v === 'string') { if (v[0] === '#') return parseInt(v.slice(1), 16) || def; if (v.startsWith('0x')) return parseInt(v, 16) || def; if (COLORS[v] != null) return COLORS[v]; }
  return def;
}
export const scaleOf = (part) => (Array.isArray(part?.scale) && part.scale.length === 3 ? part.scale.map((x) => +x || 1) : [1, 1, 1]);
