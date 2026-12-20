// A saved Rest Spring is a reference into one room. Its old position is
// kept for older readers. Never use a saved coordinate as collision evidence.
import {Quaternion,Vector3} from 'three';
import {MASK} from '../../../core/constants.js';
import {carryOffset,carryBob} from '../../../play/player/sockets.js';

const identity=new Quaternion(),Y=new Vector3(0,1,0);
const finitePoint=a=>Array.isArray(a)&&a.length===3&&a.every(Number.isFinite);
const key=e=>String(e.part?.$pid||e.part?.props?.$pid||e.part?.id||'');
function scope(ctx){
  const info=ctx.gameInfo,level=ctx.level;
  return [info?.game?.id??ctx.save?.gameId??'',info?.levelId??level?.ext?.gamePreview?.id??level?.id??level?.name??'',level?.ext?.atlas?.current||'main'].map(String);
}
function previousAnchor(e){
  const yaw=e.yaw||0;
  return {pos:[e.pos.x+Math.sin(yaw)*2.6,e.pos.y,e.pos.z+Math.cos(yaw)*2.6],yaw:yaw+Math.PI};
}
export function springRecord(ctx,e){
  return {...previousAnchor(e),scope:scope(ctx),spring:key(e)};
}
export function restPoint(ctx,at){
  if(!finitePoint(at?.pos))return null;
  // A direct host request made through healParty({at}) has no spring owner.
  return {pos:at.pos.slice(),yaw:Number.isFinite(at.yaw)?at.yaw:0,scope:scope(ctx),point:true};
}
function findSpring(ctx,at,springs){
  if(!at)return null;
  const scoped=Object.hasOwn(at,'scope');
  if(scoped){
    const here=scope(ctx);
    if(!Array.isArray(at.scope)||at.scope.length!==here.length||!here.every((s,i)=>s===at.scope[i]))return null;
    if(at.point===true&&finitePoint(at.pos))return {point:new Vector3(...at.pos),yaw:Number.isFinite(at.yaw)?at.yaw:0};
    if(!at.spring)return null;
  }else if(!finitePoint(at.pos)||!Number.isFinite(at.yaw))return null;
  for(const e of springs){
    if(e.inactive||e.alive===false||e.part?.type!=='bt_healer'||!e.pos)continue;
    if(scoped){
      if(key(e)===at.spring)return {spring:e};
    }else{
      // Build 39 wrote a fixed point 2.6 m in front of the spring. Accept
      // rounded placement coordinates, but require a real local match.
      const expected=previousAnchor(e);
      if(expected.pos.every((x,i)=>Math.abs(x-at.pos[i])<=.03)&&Math.cos(expected.yaw-at.yaw)>.9999)return {spring:e};
    }
  }
  return null;
}

function hazard(world,feet,up,r,h,tilted){
  if(!tilted)return !!world?.overlapCylinder?.(feet.clone().addScaledVector(up,-.04),r,h+.04,MASK.HAZARD)?.length;
  if(!world?.overlapSphere)return false;
  const at=new Vector3(),count=Math.max(1,Math.ceil(h/r));
  for(let i=0;i<=count;i++){
    at.copy(feet).addScaledVector(up,r-.04+Math.max(0,h-2*r)*i/count);
    if(world.overlapSphere(at,r,MASK.HAZARD).length)return true;
  }
  return false;
}
function safePoint(ctx,pos,yaw,source,face){
  const p=ctx.player,w=ctx.world,gravity=ctx.worldRef?.gravity;
  const height=p.height||1.6,radius=p.radius||.4;
  const frame=gravity?.sample?.({pos,height,gravityFrame:source})||{q:identity};
  const {q}=frame,up=Y.clone().applyQuaternion(q),inv=q.clone().invert();
  const tilted=!!frame.orbit||Math.abs(q.w)<.999999;
  const parcel=p.loadout?.carry?.item;
  const opts={ignore:parcel?new Set([p,parcel]):p,skin:.01,stepClear:.035};
  const from=pos.clone().addScaledVector(up,.7);
  const hit=tilted?gravity.groundAt(frame,from,1.9,opts):w?.groundAt?.(from.x,from.z,from.y,1.9,opts);
  if(!Number.isFinite(hit?.y)||(hit.normal?.y??1)<.72||hit.collider?.flags?.hazard)return null;
  const feet=from.applyQuaternion(inv).setY(hit.y+.04).applyQuaternion(q);
  if(feet.y<=(w?.killY??-Infinity))return null;
  const next=gravity?.sample?.({pos:feet,height,gravityFrame:frame});
  if(next&&next.q.angleTo(q)>.05)return null;
  const blocked=(at,r,h)=>hazard(w,at,up,r,h,tilted)||(tilted?
    !!gravity.standBlocker(frame,at,r,h,opts):w?.canStand?.(at,r,h,opts)===false);
  if(blocked(feet,radius,height))return null;
  if(face){
    const local=face.clone().sub(feet).applyQuaternion(inv);
    yaw=Math.atan2(local.x,local.z);
  }
  if(parcel){
    const at=carryOffset(p,parcel,yaw,0,new Vector3()).applyQuaternion(q).add(feet);
    const r=parcel.body?.radius||parcel.rec?.radius||.4;
    const h=(parcel.body?.height||2*r)+(parcel.rec?.carry==='hand'?0:carryBob);
    if(blocked(at,r,h))return null;
  }
  return {pos:feet,yaw,frame};
}
function aroundSpring(ctx,e){
  const sample=ctx.worldRef?.gravity?.sample?.({pos:e.pos,height:.15})||{q:identity};
  const rot=new Quaternion().setFromAxisAngle(Y,e.yaw||0);
  if(e._colTilt)rot.multiply(new Quaternion().fromArray(e._colTilt).normalize());
  else rot.premultiply(sample.q);
  // Test ahead first, then walk round the rim towards the back. A rail,
  // a new wall or a removed platform may have changed since the last visit.
  for(const step of [0,1,-1,2,-2,3,-3,4]){
    const a=step*Math.PI/4;
    const at=new Vector3(Math.sin(a)*2.6,0,Math.cos(a)*2.6).applyQuaternion(rot).add(e.pos);
    const hit=safePoint(ctx,at,0,sample,e.pos);
    if(hit)return hit;
  }
  return null;
}
export function lossLanding(ctx,world,at,springs=[]){
  const p=ctx.player;
  if(!p?.pos||p.dead)return null;
  const target=findSpring(ctx,at,springs);
  if(target){
    const hit=target.spring?aroundSpring(ctx,target.spring):safePoint(ctx,target.point,target.yaw);
    if(hit)return {...hit,source:'spring',record:target.spring?springRecord(ctx,target.spring):at};
  }
  const cp=ctx.game?.respawnPoint?.();
  if(cp?.pos?.isVector3){
    const hit=safePoint(ctx,cp.pos,cp.yaw||0);
    if(hit)return {...hit,source:'checkpoint'};
  }
  const spawn=world?.spawnPoint;
  if(spawn?.pos?.isVector3){
    const hit=safePoint(ctx,spawn.pos,spawn.yaw||0);
    if(hit)return {...hit,source:'start'};
  }
  return null;
}
export function returnFromLoss(ctx,landing){
  if(!landing)return;
  const p=ctx.player,{pos,yaw,frame}=landing;
  if(p.mounted)p.dismount?.(true);
  if(p.teleport)p.teleport(pos,yaw,true);
  else {p.pos.copy(pos);p.body?.vel?.set?.(0,0,0);p.yaw=yaw}
  p.ext?.set?.(0,0,0);
  const gravity=ctx.worldRef?.gravity;
  if(gravity?.arrive)gravity.arrive(p,frame);
  else gravity?.select?.(p,false,{keepFeet:true});
  ctx.camera?.snapBehind?.();
}
