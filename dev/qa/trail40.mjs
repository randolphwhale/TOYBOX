// Read mesh vertices after World.update. This catches a ribbon in an old
// gravity frame even if the player controller and the model agree exactly.
import {engine,makeWorld} from './lib.mjs';
import {islandTour} from '../../src/parts/gravityShowcase.js';
import {Vector3 as V,Quaternion as Q} from 'three';
import assert from 'node:assert/strict';
const {registry}=await engine();await registry.ensureAll();
const up=new V(0,1,0);
let fails=0,passes=0;
const fmt=x=>+x.toFixed(6);
const part=(type,pos,scale=[1,1,1],props={})=>({type,id:type+pos.join('_'),pos,scale,props,yaw:0,rot:0});
const axes={down:[0,1,0],up:[0,-1,0],left:[1,0,0],right:[-1,0,0],front:[0,0,-1],back:[0,0,1]};
function arena(face){
 const q=new Q().setFromUnitVectors(up,new V(...axes[face]));
 const center=new V(2,3,-6).applyQuaternion(q),size=new V(24,1,42).applyQuaternion(q).toArray().map(Math.abs);
 center.y-=size[1]/2;
 return {version:1,name:face,settings:{killY:-80},parts:[
  part('gravity_field',[0,-30,0],[12,8,12],{direction:face}),
  part('block',center.toArray(),[size[0]/2,size[1],size[2]/2]),
  part('start',new V(2,4.1,-11).applyQuaternion(q).toArray())
 ]};
}
async function check(label,level,hz,act){
 const w=await makeWorld(level),p=w.player,i=w.input,m=p.model,dt=1/hz;
 const events=[],pts=[],a=new V(),b=new V(),mid=new V(),tip=new V(),base=new V();
 let maxError=0,maxBlade=0,maxSegment=0,maxHistory=0,shown=0,swings=0,turn=0,maxWidthError=0,count=0;
 const key=(code,on=true)=>i.simulateKey(code,on);
 const tick=(n=1)=>{while(n-->0) {
  const old=p.state;w.update(dt);count++;
  m.root.updateWorldMatrix(true,true);
  const pt=new V(0,.75*p.scale,0).applyQuaternion(m.root.quaternion).add(m.root.position);
  pts.unshift({pos:pt,t:count*dt});if(pts.length>140)pts.pop();
  const angle=p.gravityFrame?.q.angleTo(new Q())||0;
  if(process.env.TRACE===label&&(old!==p.state||count%12===0))
    console.log('step',count,p.state,p.pos.toArray().map(fmt),fmt(angle),m.trail.visible,w.game.coins,w.game.finished);
  if(m.trail.visible) {
   shown++;turn=Math.max(turn,angle);
   m.trail.updateWorldMatrix(true,false);
   const v=m.trail.geometry.attributes.position;
   for(let j=0;j<v.count;j+=2){
    a.fromBufferAttribute(v,j).applyMatrix4(m.trail.matrixWorld);
    b.fromBufferAttribute(v,j+1).applyMatrix4(m.trail.matrixWorld);
    assert([...a.toArray(),...b.toArray()].every(Number.isFinite));
    if(j>0)maxSegment=Math.max(maxSegment,mid.distanceTo(a.clone().lerp(b,.5)));
    mid.lerpVectors(a,b,.5);
    if(j===0) {
     maxError=Math.max(maxError,mid.distanceTo(pt));
     maxWidthError=Math.max(maxWidthError,Math.abs(a.distanceTo(b)-.3*p.scale));
    }
    // Distance to a recent *segment* of the rendered path. Accommodates
    // interpolation between two frame samples but no distance from Lad.
    let nearest=mid.distanceTo(pt);
    for(let k=1;k<pts.length&&pts[0].t-pts[k-1].t<.27;++k){
     const q=pts[k].pos,r=pts[k-1].pos;
     const d=a.subVectors(r,q),f=b.subVectors(mid,q).dot(d)/Math.max(1e-15,d.lengthSq());
     nearest=Math.min(nearest,b.copy(q).addScaledVector(d,Math.max(0,Math.min(1,f))).distanceTo(mid));
    }
    maxHistory=Math.max(maxHistory,nearest);
   }
  }
  if(m.swingTrail.visible) {
   swings++;
   m.swingTrail.updateWorldMatrix(true,false);
   const v=m.swingTrail.geometry.attributes.position;
   m.tipNode.getWorldPosition(tip);m.baseNode.getWorldPosition(base);
   maxBlade=Math.max(maxBlade,a.fromBufferAttribute(v,0).applyMatrix4(m.swingTrail.matrixWorld).distanceTo(tip),
     b.fromBufferAttribute(v,1).applyMatrix4(m.swingTrail.matrixWorld).distanceTo(base));
  }
 }};
 const wait=(fn,n=4)=>{for(let k=0;k<n*hz&&!fn();k++)tick();assert(fn(),fn+' '+p.state+' '+p.pos.toArray())};
 try{
  i.bindings.setScheme('th');w.ctx.events.on('playerMove',e=>events.push(e.name));tick(hz/2);
  await act({w,p,m,i,tick,key,wait,events,hz});
  const data={shown,swings,angle:fmt(turn),error:fmt(maxError),segment:fmt(maxSegment),path:fmt(maxHistory),blade:fmt(maxBlade),events};
  console.log('Trail',label,JSON.stringify(data));
  assert(!w._pErr&&!w.entities.some(e=>e._errd),'runtime fault');
  assert(shown>hz*.1&&maxWidthError<.001,'missing or malformed speed ribbon');
  if(label.startsWith('Harbour'))assert(turn>.7,'missed reorientation');
  else assert(swings>0,'swing not exercised');
  assert(maxSegment<.60,'stretched segment '+maxSegment);
  assert(maxError<.0001,'detached jump stripe '+maxError);assert(maxHistory<.0001,'stale trail '+maxHistory);
  assert(maxBlade<.0001,'detached blade '+maxBlade);
  passes++;
 }catch(e){console.error('FAIL',label,e.message.slice(0,158));fails++}
 finally{i.simulateBlur();w.dispose()}
}
for(const hz of [20,30,60,120])await check('Harbour '+hz,islandTour(),hz,({p,tick,key,wait,events,hz})=>{
 key('KeyW');wait(()=>p.pos.z>7.9&&p.pos.y<2.6,3);
 key('ShiftLeft');key('Space');tick(2);key('ShiftLeft',false);tick(Math.round(.28*hz));key('Space',false);tick(Math.round(.8*hz));
 assert(events.includes('longJump'),'long jump not executed '+events);
});
await check('Harbour triple',islandTour(),60,({p,w,key,tick,wait,events,m})=>{
 key('KeyW');tick(24);
 for(let j=0;j<3;j++){
  key('Space');tick(5);key('Space',false);
  if(j<2)wait(()=>p.grounded,3);
 }
 assert(events.includes('tripleJump'),'chain '+events);
 tick(25);assert(m.trail.visible);
 // A discontinuous restart is different from a new surface direction.
 p.teleport(new V(0,4.06,-4),0,true);
 assert(!m.trail.visible&&!m.swingTrail.visible,'visible across teleport');
 tick(5);assert(!m.trail.visible);
});
for(const face of Object.keys(axes))await check(face,arena(face),60,({p,w,key,tick,wait,events})=>{
 const e=w.ctx.equipment;assert(p.grounded);
 e.give('realm_short_sword');tick(3);
 key('Slash');tick(4);key('Slash',false);tick(34);
 key('KeyW');tick(18);key('ShiftLeft');key('Space');tick(2);key('ShiftLeft',false);tick(6);key('Space',false);tick(38);
 assert(events.includes('longJump'),events.join(','));
});
console.log('Speed and swing trails',passes,'passed',fails,'failed');if(fails)process.exitCode=1;
