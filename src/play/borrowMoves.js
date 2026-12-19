import {Vector3,Quaternion} from 'three';
import {signatures} from './signatures.js';
const V=Vector3,up=new V(0,1,0);
const actions={
 A:['Pierce',.28,0xffd352],B:['Bank shot',.24,0x69edff],C:['Slash',.21,0xffe369],D:['Drive',.23,0xff9a44],
 E:['Shock',.25,0x7aeaff],F:['Flare',.27,0xff643c],G:['Brace',.51,0x9fe791],H:['Seeker',.32,0xbd94ff],
 I:['Frost',.27,0x90d9ff],J:['Lift',.24,0xffc857],K:['Retreat',.2,0xa9cfff],L:['Lob',.32,0xffb038],
 M:['Pull',.32,0xd674ff],N:['Spines',.3,0x76efbe],P:['Parry',.32,0xfff9a2],Q:['Slam',.34,0xf4a565],
 S:['Spread',.23,0x96ed62],T:['Hook',.26,0x62fbd6],U:['Gust lift',.28,0x7ad8ff],V:['Vault',.31,0x85ffdd],
 W:['Push',.28,0xb5ecff],X:['Crosscut',.26,0xff9e9b],Y:['Bind',.29,0xffb9e1],Z:['Vanish',.24,0xb989ff]
};
export function prepareMove(h,e){
 const [code,title]=signatures[e.part.type]||[];
 h.sequence=code;h.moveName=title;h.stage=-1;h.charge=0;h.elapsed=0;h.op=null;h.anim=0;h.travel=0;
 h.description=code?[...code].map(k=>actions[k][0]).join(' → '):'';
 h.limbs=[];
 const rig=e.rig||{};
 for(const [type,arr] of Object.entries({feet:rig.feet,wings:rig.wings,arms:rig.arms})){
  if(Array.isArray(arr))for(const [i,o] of arr.entries())if(o?.quaternion)h.limbs.push({o,base:o.quaternion.clone(),type,side:i%2?-1:1});
 }
 e.object3D.traverse(o=>{if(o.name==='rotor')h.limbs.push({o,base:o.quaternion.clone(),type:'rotor'})});
}
export function resetMove(h,e){
 for(const a of h.limbs)a.o.quaternion.copy(a.base);
 h.limbs=[];e.object3D.rotation.set(0,e.yaw,0);
 if(e.gravityFrame)e.object3D.quaternion.premultiply(e.gravityFrame.q);
 e.object3D.scale.copy(e.scale).multiply(e.visScale);
}
function perform(h,k,forward,fire){
 const e=h.host,b=e.body,c=h.w.ctx,p=c.player;
 const from=e.pos.clone().addScaledVector(up,b.height*.52);
 const near=(range,condition)=>c.world.entitiesInRadius(from,range+b.radius,a=>a!==e&&a.alive!==false&&!a.dead&&!a.inactive&&condition(a));
 const foes=r=>near(r,t=>t.isEnemy&&!t.friendly&&!t.isPal&&t.body?.vel).filter(t=>{
  const v=t.pos.clone().sub(from);v.y+=t.body.height*.5;const d=v.length();
  return d<.2||!c.world.raycast(from,v.normalize(),d,undefined,{ignore:e});
 });
 const strike=(radius,damage,cone,force,lift,element,stop=0,one=false)=>{
  const targets=foes(radius);
  if(one)targets.sort((a,b)=>a.pos.distanceToSquared(from)-b.pos.distanceToSquared(from));
  for(const t of targets){
   const d=t.pos.clone().sub(e.pos);d.y=0;d.normalize();
   if(d.dot(forward)<cone)continue;
   if(damage)t.onHit?.({kind:'spin',element,from:p,damage,dir:d.clone(),knock:0},c);
   if(!t.dead&&!t.isBoss){
    const v=t.body.vel;
    v.x=d.x*force;v.z=d.z*force;v.y=Math.max(v.y,lift);
    if(lift)t.body.grounded=false;
    t.knockT=Math.max(t.knockT||0,stop||.21);
   }
   if(one)break;
  }
 };
 c.particles?.burst?.('spark',from.clone(),{count:5,color:actions[k][2],size:.15});
 switch(k){
  case 'A':fire(1,0,'borrow_lance',0);break;
  case 'B':fire(1,0,'borrow_disc',.02);break;
  case 'C':strike(2.25,2,.04,7,3);break;
  case 'D':strike(1.5,1,.3,11,3);break;
  case 'E':strike(3,1,-1,0,0,'electric',.6);break;
  case 'F':fire(1,0,'borrow_ember',.07);break;
  case 'H':fire(1,0,'borrow_star',.1);break;
  case 'I':strike(4.2,1,.28,0,0,'ice',1.15);break;
  case 'J':strike(2,1,-.05,2,14);break;
  case 'L':fire(1,0,'borrow_arc',.46);break;
  case 'M':strike(5,0,-1,-12,2);break;
  case 'N':fire(8,Math.PI/4,'borrow_seed',.015);break;
  case 'Q':strike(3.2,2,-1,6,7);break;
  case 'S':fire(3,.24);break;
  case 'T':strike(8,0,.68,-20,3,null,.35,true);break;
  case 'U':strike(3,0,-1,4,15);break;
  case 'V':if(b.grounded||h.key==='hopper'||h.key==='spring'||h.key==='flit'||h.key==='drone')b.vel.y=12;break;
  case 'W':strike(5,0,.02,21,6);break;
  case 'X':fire(2,.78,'borrow_disc',0);strike(1.6,1,-.35,5,1);break;
  case 'Y':strike(4,0,.15,0,0,null,1.35);break;
 }
}
export function performMove(h,dt,i,aim,fire,fly){
 const e=h.host,v=e.body.vel,p=h.w.player;
 h.charge=Math.max(0,h.charge-dt);h.anim=Math.max(0,h.anim-dt);
 h.travel+=dt*Math.hypot(v.x,v.z)/Math.max(1,e.scale.x);
 if(h.stage<0&&h.sequence&&h.charge<=0&&i.aim?.pressed&&!h.rush&&!h.cool){
  h.stage=0;h.elapsed=0;h.duration=0;h.charge=2.35+h.sequence.length*.65;
  h.w.ctx.audio?.play?.('switch');
 }
 if(h.stage<0)return false;
 h.elapsed+=dt;
 if(!h.duration||h.elapsed>=h.duration){
  if(h.stage>=h.sequence.length){h.stage=-1;h.op=null;h.cool=.14;return false}
  h.op=h.sequence[h.stage++];h.elapsed=0;h.duration=actions[h.op][1];
  perform(h,h.op,aim,fire);
 }
 const k=h.op,phase=h.elapsed/h.duration;
 if(k==='G'||k==='P'||k==='Z'){
  e.invuln=Math.max(e.invuln||0,.08);p.iframes=Math.max(p.iframes||0,.08);
  if(k==='P'){
   const pos=e.pos.clone();pos.y+=e.body.height*.5;
   for(const t of h.w.ctx.world.entitiesInRadius(pos,2.6+e.body.radius,x=>x.isProjectile&&x.owner!==p&&x.alive&&!x._done)){
    if(!t.body?.vel)continue;
    const mag=Math.max(18,t.body.vel.length());t.body.vel.copy(aim).multiplyScalar(mag);
    t.owner=p;t.fromPlayerShot=true;t.spawner=null;t.hitSet?.clear();t.life=Math.max(1,t.life||0);
   }
  }
 }
 if(k==='D'||k==='K'||k==='Z'){
  const speed=(k==='K'?-10:k==='Z'?15:13)*(1-.38*phase);
  v.x=aim.x*speed;v.z=aim.z*speed;
 }else if(k==='G'||k==='Q'){v.x*=.18;v.z*=.18}
 if(fly&&k==='V')v.y=8;
 return true;
}
export function poseBorrowed(h,e,o){
 const active=h.stage>=0,k=h.op,t=active?h.elapsed/h.duration:1;
 const beat=Math.sin(t*Math.PI),stride=Math.sin(h.travel*3.2);
 const roll=h.rush>0&&(h.key==='shell'||h.key==='snow'),spin=h.rush>0&&h.key==='spin';
 let pitch=0,bank=0,yaw=0,stretch=1;
 const scale=e.body.height;
 if(roll)pitch=h.travel*2.4;
 else if(spin)yaw=h.travel*4+h.w.ctx.time*15;
 else if(active){
  switch(k){
   case 'G':stretch-=beat*.24;pitch=.24*beat;break;
   case 'Q':pitch=beat*.62;stretch-=beat*.33;break;
   case 'P':yaw=beat*1.09;bank=-beat*.28;break;
   case 'C':yaw=1.4*Math.sin(t*2*Math.PI);bank=.2*beat;break;
   case 'D':pitch=.44*beat;break;
   case 'K':pitch=-.38*beat;break;
   case 'M':stretch+=beat*.19;bank=Math.sin(t*6.28)*.22;break;
   case 'T':pitch=-.55*beat;stretch+=beat*.18;break;
   case 'X':bank=Math.sin(t*6.28)*.5;yaw=beat*.52;break;
   case 'Z':stretch-=beat*.46;bank=beat*.44;break;
   case 'N':yaw=t*6.283;stretch+=beat*.15;break;
   case 'V':pitch=t*6.283;break;
   case 'U':yaw=t*6.283;stretch+=beat*.22;break;
   case 'J':pitch=-beat*.45;stretch+=beat*.22;break;
   case 'E':bank=.13*Math.sin(t*19)*beat;stretch+=.12*beat;break;
   case 'I':pitch=beat*.3;stretch-=beat*.09;bank=beat*.04*Math.sin(t*30);break;
   case 'Y':yaw=.8*Math.sin(t*6.283);bank=-.25*beat;break;
   case 'A':pitch=-.36*Math.sin(Math.PI*Math.sqrt(t));stretch-=beat*.10;break;
   case 'B':yaw=-beat*.87;bank=beat*.42;break;
   case 'F':pitch=.3*beat;stretch+=beat*.11;break;
   case 'H':bank=.25*beat;pitch=-.28*beat;stretch+=beat*.16;break;
   case 'L':pitch=-beat*.57;stretch-=beat*.12;break;
   case 'W':pitch=beat*.48;bank=.1*Math.sin(t*6.283);break;
   case 'S':yaw=.39*Math.sin(t*6.283);pitch=-.18*beat;stretch-=beat*.17;break;
  }
 }else{
  bank=.055*stride;
  pitch=h.rush>0?.36:-.19*(h.anim/.23);
  stretch+=.034*Math.abs(stride)-.13*(h.anim/.23);
 }
 const q=new Quaternion().setFromAxisAngle(up,e.yaw);
 if(e.gravityFrame)q.premultiply(e.gravityFrame.q);
 o.quaternion.copy(q);o.rotateY(yaw);o.rotateX(pitch);o.rotateZ(bank);
 o.scale.y*=stretch;o.scale.x/=Math.sqrt(stretch);o.scale.z/=Math.sqrt(stretch);
 // Tilt around the body's midpoint. Never move its physics origin.
 const pivot=new V(0,scale*.5,0);
 o.position.add(pivot.clone().applyQuaternion(q)).sub(pivot.multiplyScalar(stretch).applyQuaternion(o.quaternion));
 for(const a of h.limbs){
  const limb=a.o;limb.quaternion.copy(a.base);
  if(a.type==='rotor')limb.rotateY(h.w.ctx.time*22);
  if(a.type==='wings')limb.rotateZ(a.side*.58*Math.sin(h.w.ctx.time*24));
  if(a.type==='feet')limb.rotateX(a.side*stride*.52);
  if(a.type==='arms')limb.rotateX(active?-1.25*beat:-a.side*stride*.22);
 }
 if(active){h.ring.material.color.setHex(actions[k][2]);h.ring.scale.setScalar(1+.45*beat)}
}
