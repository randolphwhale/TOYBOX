// Spell callbacks run in the caster's current gravity frame. Spawned
// mechanisms and detached meshes live in the scene even during a callback.
import {Vector3 as V,Quaternion as Q} from 'three';
import {materialMark,updateMark} from './materialMark.js';
const Y=new V(0,1,0);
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
 return localPoint(e.ctx,e.pos.clone().addScaledVector(shapeAxis(e),height));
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
