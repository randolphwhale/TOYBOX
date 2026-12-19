// All positions here are in the active controller's Y-up frame. A targeted
// creature can stand on another face, so its centre uses its own up axis.
import {Vector3 as V} from 'three';
import {eye} from './firstPerson.js';
import {available} from './borrowRecovery.js';

export function hostSight(h){
 const c=h.w.ctx,fp=c.firstPerson;
 return fp?.active&&c.kits?.view?.key==='first'?fp:null;
}

export function clearLine(h,from,target){
 const w=h.w,mid=target.body?.height*.5||0;
 const tip=w.gravity?w.gravity.aimPoint(target,mid,new V()):target.pos.clone().addScaledVector(new V(0,1,0),mid);
 const ray=tip.sub(from),d=ray.length();
 if(d<.05)return true;
 const hit=w.ctx.world.raycast(from,ray.multiplyScalar(1/d),d,undefined,{ignore:h.host});
 return !hit||hit.collider?.owner===target||hit.dist>=d-.025;
}

export function foes(h,range){
 const e=h.host,from=e.pos.clone();
 from.y+=e.body.height*.52;
 const list=h.w.ctx.world.entitiesInRadius(from,range+e.body.radius,t=>
  t!==e&&t.ctrl!==e&&t.isEnemy&&!t.friendly&&!t.isPal&&!t.isProjectile&&t.body?.vel&&
  !t._borrowReturn&&!t.carriedBy&&available(t)
 );
 return list.filter(t=>clearLine(h,from,t));
}

export function sweep(h,forward,move,hits){
 const e=h.host,c=h.w.ctx,p=c.player,list=foes(h,move.range*h.reach);
 if(move.one)list.sort((a,b)=>a.pos.distanceToSquared(e.pos)-b.pos.distanceToSquared(e.pos));
 let count=0;
 for(const t of list){
  if(hits?.has(t))continue;
  const d=t.pos.clone().sub(e.pos);d.y=0;
  if(move.beam&&Math.abs(d.x*forward.z-d.z*forward.x)>move.beam+(t.body.radius||0))continue;
  d.normalize();
  if(d.dot(forward)<(move.cone??-1))continue;
  hits?.add(t);count++;
  const damage=move.power*h.power;
  if(damage)t.onHit?.({kind:move.kind||'spin',element:move.element,from:p,damage,dir:d.clone(),knock:move.knock??0},c);
  if(available(t)&&!t.isBoss&&!t.isBossy&&!t.isClockwork&&move.force!=null){
   const v=t.body.vel;
   v.x=d.x*move.force;v.z=d.z*move.force;
   v.y=Math.max(v.y,move.lift||0);
   if(move.lift)t.body.grounded=false;
   t.knockT=Math.max(t.knockT||0,move.stun||.21);
  }
  if(move.one)break;
 }
 if(count){
  c.audio?.play?.('kick',{pos:e.pos,volume:.58});
  h.contactAt=c.time;
 }
 return count;
}

export function parry(h,aim){
 const e=h.host,c=h.w.ctx,p=c.player;
 const pos=e.pos.clone();pos.y+=e.body.height*.5;
 const list=c.world.entitiesInRadius(pos,2.6+e.body.radius,t=>
  t.isProjectile&&!t.fromPlayer&&!t.fromPlayerShot&&t.owner!==p&&t.alive&&!t._done&&t.body?.vel
 );
 for(const shot of list){
  if(!clearLine(h,pos,shot))continue;
  const mag=Math.max(18,shot.body.vel.length());
  shot.body.vel.copy(aim).multiplyScalar(mag);
  shot.owner=p;shot.fromPlayerShot=true;
  // Reflected rounds start inside the protector. They must not immediately
  // damage their host or curve back toward it when homing.
  shot.spawner=e;shot.hitSet?.clear();shot.life=Math.max(1,shot.life||0);
  c.audio?.play?.('clang',{pos:e.pos});
  h.contactAt=c.time;
 }
}

export function fire(h,count,step,id='borrow_seed',pitch=.04,opts={}){
 const e=h.host,b=e.body,c=h.w.ctx,fp=hostSight(h);
 const range=opts.range??Infinity,origin=e.pos.clone();
 origin.y+=fp?eye(e):e.sc&&e.ray?e.sc:b.height*.62;
 // While free-aiming keep a deliberately arcing toss or down-facing rain
 // pattern, but don't add a third-person sight correction to a straight bolt.
 const offset=id==='borrow_arc'||opts.pitch!=null?Math.atan(pitch):0;
 const elevation=fp?Math.max(-1.5,Math.min(1.5,-fp.pitch+offset)):Math.atan(pitch);
 const y=Math.sin(elevation),flat=Math.cos(elevation);
 for(let j=0;j<count;j++){
  const a=e.yaw+step*(j-(count-1)*.5);
  const dir=new V(Math.sin(a)*flat,y,Math.cos(a)*flat);
  const from=origin.clone();
  if(!fp){
   const reach=b.radius*.72,wall=c.world.raycast(from,dir,reach+.03,undefined,{ignore:e});
   from.addScaledVector(dir,wall?Math.max(0,wall.dist-.08):reach);
  }
  const shot=c.combat.fire(id,{owner:c.player,from,dir,aimed:true,
   speedMul:opts.velocity??1,damageMul:h.power*(opts.damage??1),hit:opts.hit});
  if(!shot)continue;
  shot.spawner=e;
  if(opts.returns)shot._cbReturn=true;
  if(Number.isFinite(range))shot.life=Math.min(shot.life,range/Math.max(.01,shot.body.vel.length()));
 }
 h.shotAt=c.time;
 if(c.aim)c.aim.lastShot={from:origin,t:c.time};
 c.particles?.burst?.('muzzle',origin,{count:3,size:.23,color:h.tint,speed:2});
}
