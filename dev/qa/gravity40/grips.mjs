// Holds and endpoints on moving projected colliders. No teleports or
// controller overrides. Stand the course upright in each gravity frame.
import {engine,makeWorld} from '../lib.mjs';
import {Vector3 as V,Quaternion as Q} from 'three';
import assert from 'node:assert/strict';
const {registry}=await engine();await registry.ensureAll();
const up=new V(0,1,0);
const frames={down:[0,1,0],up:[0,-1,0],left:[1,0,0],right:[-1,0,0],front:[0,0,-1],back:[0,0,1]};
const part=(id,type,pos,scale=[1,1,1],props={})=>({id,type,pos,scale,props,rot:0,yaw:0});
function chamber(face,type,move){
 const q=new Q().setFromUnitVectors(up,new V(...frames[face])),inv=q.clone().invert();
 const at=(x,y,z)=>new V(x,y,z).applyQuaternion(q).toArray();
 const block=(id,x,y,z,sx,h,sz,p={})=>{
  const size=new V(2*sx,h,2*sz).applyQuaternion(q).toArray().map(Math.abs);
  const pos=at(x,y+h/2,z);pos[1]-=size[1]/2;
  return part(id,'block',pos,[size[0]/2,size[1],size[2]/2],p);
 };
 const level={version:1,name:'A wall on the wall',settings:{killY:-50},parts:[
  part('field','gravity_field',[0,-25,0],[8,6,8],{direction:face,strength:1.04}),
  block('floor',0,-1,0,15,1,15),part('start','start',at(0,1,-2))]};
 const [x,y,z,r]=q.toArray(),angle=2*Math.acos(r);
 const tilt=angle?{$motion:{kind:'spin',axis:[x,y,z],phase:angle/(2*Math.PI),period:60,delay:50}}:{};
 const shift={$motion:{kind:'line',period:5,pts:[[0,0,0],at(.8,0,0)],delay:1.1,ease:'smooth',mode:'pingpong'}};
 const climb=type!=='edge';
 if(climb)level.parts.push(part('rungs',type,at(0,0,0),[1,1,1],{height:5,length:5,width:type==='climb_net'?4:1,
   ...(move==='grip'?shift:tilt)}));
 if(type!=='climb_pole')level.parts.push(block('top',0,0,climb?2.1:3,4,climb?5:3.3,2,move==='deck'?shift:{}));
 return {level,inv};
}
let pass=0,fail=0;
for(const face of Object.keys(frames))for(const type of ['ladder','climb_net','climb_pole','edge']){
 for(const move of ['still',...(type==='climb_pole'?[]:['deck']),...(face==='down'&&type!=='edge'?['grip']:[])]){
  const key=face+'/'+type+'/'+move;
  const {level,inv}=chamber(face,type,move),w=await makeWorld(level),p=w.player,i=w.input;
  const pos=()=>p.pos.clone().applyQuaternion(inv);
  let n=0,peak=0,seen=0,entered=false,dropped=false,rebuilds=0,last,old,gap=0;
  const tick=()=>{
   const st=p.state,v=pos();
   w.update(1/60);n++;
   const a=pos(),path=p.climb?.top||p.ledge.path;
   if(process.env.TRACE===key&&(st!==p.state||n%25===0))console.log(key,n,p.state,a.toArray(),p.gravityFrame?.q.toArray(),p.climb?.kind);
   if(['climbUp','climb'].includes(st)||['climbUp','climb'].includes(p.state)){
     const col=type==='edge'?p.ledge.col:p.climb?.collider;
     if(col&&old&&col!==old)rebuilds++; if(col)old=col;
     const high=path?.high?.c;
     if(high&&last&&high!==last)rebuilds++; if(high)last=high;
     seen++;peak=Math.max(peak,v.distanceTo(a));if(p.state==='fall')dropped=true;
     gap=Math.max(gap,p.model.root.position.distanceTo(p.pos));
   }
   if(p.climb||p.state==='climb'||p.state==='ledge')entered=true;
  };
  const count=m=>{while(m-->0)tick()};
  try{
   count(45);assert(p.grounded&&p.gravityFrame,'field spawn '+pos().toArray());
   i.simulateKey('KeyW',true);
   if(type==='edge'){count(8);i.simulateKey('Space',true);count(21);i.simulateKey('Space',false)}
   for(let j=0;j<195;j++){
    tick();
    if(seen&&(p.state==='polePerch'||p.grounded))break;
   }
   i.simulateKey('KeyW',false);
   assert(entered&&seen>14&& !dropped,'lost grip '+seen+' '+p.state+' '+pos().toArray());
   const stop=type==='edge'?3.3:5;assert(Math.abs(pos().y-stop)<.04,'landing '+pos().toArray());
   assert(peak<.205&&gap<.02,'jump or drift '+peak+' '+gap);
   if(move!=='still')assert(rebuilds>4,'no projection changes '+rebuilds);
   assert(!p.dead&&!w._pErr);
   console.log('PASS',key,'step',+peak.toFixed(3),'rebuilds',rebuilds);pass++;
  }catch(e){console.error('FAIL',key,e.message.slice(0,135));fail++}
  finally{i.simulateBlur();w.dispose()}
 }
}
console.log('Oriented grips',pass,'passed',fail,'failed');if(fail)process.exitCode=1;
