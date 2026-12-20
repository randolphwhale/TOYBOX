// Spell callbacks run in the caster's current gravity frame. Spawned
// mechanisms and detached meshes live in the scene even during a callback.
import {Vector3 as V,Quaternion as Q} from 'three';
import {materialMark,updateMark} from './materialMark.js';
import {bodyPoint} from './actorFrame.js';
const Y=new V(0,1,0),identity=new Q();
const grown=new Set(['pole','flower','tree','disc','rope']);
const cards={
 cb_beanstalk:['pole',12],cb_lilypad_hop:['disc',8],cb_bramble_fence:['disc',10],
 cb_springcap:['flower',12],cb_rime_floe:['disc',8,2],cb_spout:['disc',6,2],
 cb_kiln_hand:['pillar',6,4],cb_icicle_rungs:['peg',10]
};
export function spellLifetime(shape,seconds,growMul=1){
 const scale=grown.has(shape)&&Number.isFinite(growMul)&&growMul>0?growMul:1;
 const life=Math.max(.5,Number.isFinite(+seconds)&&+seconds!==0?+seconds:8)*scale;
 return {life,warning:Math.min(life,scale)};
}
export function cardTerrain(id,level=1,growMul=1){
 if(!Object.hasOwn(cards,id))return null;
 const [shape,base,increment=0]=cards[id];
 return {shape,...spellLifetime(shape,base+increment*(+level||1),growMul)};
}
export function scenePoint(ctx,v){
 const f=ctx.worldRef?.gravity?.inFrame;
 return f?v.clone().applyQuaternion(f.q):v.clone();
}
export function localPoint(ctx,v){
 const f=ctx.worldRef?.gravity?.inFrame;
 return f?v.clone().applyQuaternion(f.inv):v.clone();
}
// Only worn effects track turns and the player's visual easing from a
// lane. A cloud or a projectile trail keeps the basis of the cast.
export function orientEffect(ctx,group,wearer=null){
 const frame=ctx.worldRef?.gravity?.inFrame;
 if(frame)group.quaternion.copy(frame.q);else group.quaternion.identity();
 if(wearer?._laneOffset)group.position.copy(wearer._laneOffset);
 else group.position.set(0,0,0);
}
export function shotPoint(ctx,shot,out=new V()){
 const height=shot.body?.height??shot.height??2*(shot.radius??0);
 return bodyPoint(ctx,shot,height*.5,out);
}

// A spell's path and destination are different questions. A doorway
// can skip the path check. It can never leave a body inside a solid.
function reachable(ctx,p,dir,dist,margin){
 const c=ctx.world,feet=p.pos,r=p.radius,h=p.height;
 // A shallow connected step (for example the rim of a neighbouring
 // lily pad) should not trap a grounded cast at its take-off point.
 // Keep the smaller threshold for suspended edges and free fall.
 const step=p.grounded&&dir.y>=-1e-6?Math.min(.15*(p.scale||1),p.body?.stepHeight??.15):.035;
 const opts={ignore:p,stepClear:.035,skin:.005};
 if(step>.035)opts.filter=c=>c.minY>feet.y+.035||c.maxY>feet.y+step;
 const pad=Math.max(.035,margin-r);
 if(Math.abs(dir.y)<1e-6&&c?.sweepBody){
  const hit=c.sweepBody({pos:feet,radius:r,height:h,stepHeight:.035,owner:p},dir.x,dir.z,dist,opts);
  if(hit)return Math.max(0,hit.dist-pad);
  return dist;
 }
 // A tilted path changes both hand and foot height. Subdivide by body
 // radius and refine the first overlap at the obstacle, not at its far side.
 const probe=new V(),steps=Math.min(512,Math.ceil(dist/Math.min(.15,r*.4)));
 const blocked=t=>c?.canStand?.(probe.copy(feet).addScaledVector(dir,t),r,h,opts)===false;
 for(let i=1;i<=steps;i++){
  let hi=dist*i/steps;
  if(!blocked(hi))continue;
  let lo=dist*(i-1)/steps;
  for(let j=0;j<10;j++){
   const mid=(lo+hi)*.5;
   if(blocked(mid))hi=mid;else lo=mid;
  }
  return Math.max(0,lo-pad);
 }
 return dist;
}
function landing(ctx,p,target,{ignore=p,snap=true,enemy=false,upright=false}={}){
 const g=ctx.worldRef?.gravity,pos=scenePoint(ctx,target);
 const height=p.height||p.body?.height||1.6,r=p.body?.radius||p.radius||.4;
 const opts={ignore,skin:.005,stepClear:.035};
 const sample=gravityFrame=>upright?{q:identity}:g.sample({pos,height,gravityFrame},enemy);
 let frame=g&&sample(p.gravityFrame);
 if(snap){
  const up=Y.clone().applyQuaternion(frame?.q||identity),raise=Math.min(1.2,.4*(p.scale||1));
  const origin=pos.clone().addScaledVector(up,raise);
  const floor=g?g.groundAt(frame,origin,raise+.04,opts):
   ctx.world?.groundAt?.(origin.x,origin.z,origin.y,raise+.04,opts);
  if(floor)pos.addScaledVector(up,Math.max(0,floor.y+.02-pos.dot(up)));
 }
 if(g){
  // A field selected using the old up axis can change once the new
  // centre is known. Check the same axis the following tick will use.
  const next=sample(frame);
  if(next.field!==frame.field&&sample(next).field!==next.field)return null;
  frame=next;
  if(g.standBlocker(frame,pos,r,height,opts))return null;
 }else if(ctx.world?.canStand?.(pos,r,height,opts)===false)return null;
 return {point:localPoint(ctx,pos),scene:pos,frame};
}
export function travelTo(ctx,p,dest,opts={}){
 if(!p||!dest||p.mounted||p.dead)return null;
 const d=new V().subVectors(dest,p.pos),length=d.length();
 if(!Number.isFinite(length)||length<1e-5)return null;
 d.divideScalar(length);
 const reach=opts.through?length:reachable(ctx,p,d,length,opts.margin??.6);
 if(reach<(opts.min??.6))return null;
 const target=landing(ctx,p,p.pos.clone().addScaledVector(d,reach),opts);
 if(!target)return null;
 opts.leaving?.();
 const yaw=opts.yaw??p.yaw;
 if(p.teleport)p.teleport(target.point,yaw);
 else{p.pos.copy(target.point);p.yaw=yaw}
 if(target.frame)ctx.worldRef.gravity.arrive(p,target.frame);
 return target.point;
}
// Validate both destinations with both old bodies absent before moving
// either one. An ordinary prop keeps world gravity even on a wall level.
export function tradePlaces(ctx,p,t,range){
 if(!p||p.dead||p.mounted||!t?.pos||t===p||t.dead||t.dying||t.alive===false||t.inactive||
    t.isProjectile||t.isBoss||t.boss||t.heavy||t.carriedBy||t._goneT>0)return null;
 const g=ctx.worldRef?.gravity,a=p.pos.clone(),b=bodyPoint(ctx,t,0,new V());
 const d=a.distanceToSquared(b);
 if(!(d>1e-5&&d<=range*range))return null;
 const ignore=new Set([p,t]),enemy=!!(t.isEnemy||t.isActor&&t.isAlly);
 const upright=!(enemy||t.isProp&&t.rec?.localGravity);
 const self=landing(ctx,p,b,{ignore,snap:false});
 const other=landing(ctx,t,a,{ignore,snap:false,enemy,upright});
 if(!self||!other)return null;
 // Some callers use an actor returned by a query, others a scene
 // reference from the crosshair. Only the former may have been rotated.
 const target=g?.inFrame&&!g.localVectors?.has(t.pos)?other.scene:other.point;
 t.pos.copy(target);
 if(t.body){
  t.body.vel?.set(0,0,0);t.body.grounded=false;t.body.groundCollider=null;
  t.body.platformVel?.set?.(0,0,0);
 }
 if(t.isProp){t._onProp=false;t.wake?.()}
 t.setPose?.(target);
 if(g&&!upright)g.arrive(t,other.frame,enemy);
 if(p.teleport)p.teleport(self.point,p.yaw);else p.pos.copy(self.point);
 if(g)g.arrive(p,self.frame);
 // Swap Places adds a little upward kick to ordinary foes. Its velocity
 // belongs to the other body, even before the queued frames are installed.
 const kick=Y.clone().applyQuaternion(other.frame?.q||identity);
 if(g?.inFrame&&g.localVectors.has(t.body?.vel))kick.applyQuaternion(g.inFrame.inv);
 const axis=localPoint(ctx,Y.clone().applyQuaternion(self.frame?.q||identity));
 return {a,b,kick,axis};
}
// The scene applies frame * yaw. Collider construction applies yaw * tilt.
// Transport the basis to the actual placement surface, without limiting
// the turn as would be appropriate for a live character taking one step.
function setBasis(e,q){
 e.towerBasis=q;
 const yaw=new Q().setFromAxisAngle(Y,e.yaw||0);
 e._colTilt=yaw.clone().invert().multiply(q).multiply(yaw).toArray();
}
export function orientTerrain(e,base=null){
 if(!e.part.spawned)return;
 const g=e.ctx.worldRef?.gravity;
 if(!g)return;
 const active=g.inFrame;
 const frame=g.sample({pos:e.pos,_gravityDevice:true,gravityFrame:{q:active?.q}});
 const q=base?.towerBasis||frame.q;
 const field=base?._spellMark?.field||frame.orbit?.field;
 if(!field&&Math.abs(q.w)>1-1e-14)return;
 setBasis(e,q);
 if(field)e._spellMark=materialMark(e.pos,q,field);
}
export function followTerrain(e){
 const mark=e._spellMark;
 if(!mark)return;
 const old=mark.turn;
 updateMark(mark);
 if(mark.turn!==old)setBasis(e,mark.rotation);
 e.pos.copy(mark.pos);
}
export function shapeAxis(e){
 const q=e.arenaMark?.rotation||e.towerBasis;
 return q?Y.clone().applyQuaternion(q):Y.clone();
}
export function shapePoint(e,height){
 const g=e.ctx.worldRef?.gravity;
 const pos=g?.localVectors?.has(e.pos)?scenePoint(e.ctx,e.pos):e.pos.clone();
 return localPoint(e.ctx,pos.addScaledVector(shapeAxis(e),height));
}
function heldBy(e,p){
 if(!p||p.dead||p.dying||p.inactive||p.alive===false)return false;
 const body=p.kb?.body||p.body||p;
 const own=c=>(c?.original||c)?.owner===e;
 return (p.grounded??body.grounded)&&own(p.groundCollider||body.groundCollider)
  ||own(p.climb?.collider)||own(p.ledge?.col)||own(p.climb?.top?.high?.c)||own(p.ledge?.path?.high?.c);
}
// Stop the lift before the rider overlaps a roof. Checking after the
// collider moves leaves the character solver no valid landing height.
export function canRaise(e,distance){
 const ctx=e.ctx,p=ctx.player,w=ctx.worldRef;
 if(!p||!w)return false;
 const carrier=ctx.borrow?.host||p.mounted;
 if(!heldBy(e,p)&&!heldBy(e,carrier))return false;
 const opts={ignore:carrier?new Set([carrier,e]):e,skin:0,stepClear:.035};
 const feet=p.pos.clone().addScaledVector(shapeAxis(e),distance);
 const radius=p.body?.radius||p.radius,h=p.body?.height||p.height;
 const blocked=p.gravityFrame?w.gravity.standBlocker(p.gravityFrame,feet,radius,h,opts):
  w.col.standBlocker(feet,radius,h,opts);
 return !blocked;
}
// Only consult other actors once a timer actually runs out. An active
// grip or a body supported by this terrain counts, a bystander does not.
export function expireTerrain(e){
 const ctx=e.ctx,p=ctx.player,settings=ctx.settings?.spellTerrain;
 const player=heldBy(e,p)||heldBy(e,p?.mounted)||heldBy(e,ctx.borrow?.host);
 if(settings?.waitForEmpty){
  if(player||heldBy(e,e._occupant))return false;
  for(const a of ctx.entities||[])if(a!==e&&heldBy(e,a)){
   e._occupant=a;return false;
  }
 }
 if(player&&settings?.expiry==='boost')p?.bounce?.(10);
 e.destroy();
 if(typeof settings?.channel==='string'&&settings.channel.trim())ctx.signals?.pulse(settings.channel);
 return true;
}
