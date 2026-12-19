// Place each enemy directly on its intended surface, as an author would.
// First position, support and later movement are checked independently.
import assert from 'node:assert/strict';
import {engine,makeWorld} from './lib.mjs';
const {registry,THREE}=await engine();await registry.ensureAll();
const {Vector3:V,Quaternion:Q}=THREE;
const axes={down:[0,1,0],up:[0,-1,0],left:[1,0,0],right:[-1,0,0],front:[0,0,-1],back:[0,0,1]};
const crew=['enemy_walker','enemy_chaser','enemy_spiky','enemy_shell','enemy_bomb','enemy_turret','tinker_dummy'];
const Y=new V(0,1,0);
const part=(id,type,pos,scale=[1,1,1],props={})=>({id,type,pos,scale,props,rot:0,yaw:0});
let failed=0,total=0;
for(const [direction,axis] of Object.entries(axes))for(const factor of [.5,1,2.4]){
 const up=new V(...axis),q=new Q().setFromUnitVectors(Y,up),inv=q.clone().invert();
 const at=(x,y,z)=>new V(x,y,z).applyQuaternion(q);
 const platform=at(0,-.5,0),size=at(70,1,70).toArray().map(Math.abs);platform.y-=size[1]/2;
 const parts=[
  part('start','start',at(-17,.08,-18).toArray()),
  part('slab','block',platform.toArray(),[size[0]/2,size[1],size[2]/2]),
  part('field','gravity_field',[0,-48,0],[8,10,8],{direction,enemies:true}),
  ...crew.map((type,k)=>part('a'+k,type,at((k-3)*8,.022,8).toArray(),[factor,factor,factor]))
 ];
 const w=await makeWorld({version:1,name:direction,settings:{killY:-100},parts});
 const actors=crew.map((type,k)=>w.byId.get('a'+k));assert(actors.every(e=>e?.isEnemy));
 const start=actors.map(e=>e.pos.clone());
 w.update(1/120);
 const startError=actors.map((e,k)=>e.pos.distanceTo(start[k]));
 const report=actors.map((e,k)=>({type:crew[k],first:+startError[k].toFixed(3),min:Infinity,settled:false}));
 for(let j=0;j<37;j++){
  w.update(1/60);
  actors.forEach((e,k)=>{
   const r=report[k],floor=e.pos.dot(up);
   r.min=Math.min(r.min,+floor.toFixed(3));
   r.settled ||= (!!e.body.grounded && Math.abs(floor)<.05);
  });
 }
 for (const [k,r] of report.entries()) {
  total++;
  const e=actors[k];
  if(!(r.first<.115 && r.min>-.075 && r.settled && e.alive && !e._errd)) {
   console.error('FAIL',direction,factor,r.type,JSON.stringify(r));
   failed++;
  }
 }
 console.log('TRACE',direction,factor,JSON.stringify(report));
 w.dispose();
}
console.log(total-failed,'passed,',failed,'failed');
if(failed)process.exitCode=1;
