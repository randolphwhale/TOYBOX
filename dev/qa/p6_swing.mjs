import {makeWorld,engine} from './lib.mjs';
import assert from 'node:assert/strict';
const {registry}=await engine();await registry.ensureAll();
for(const hz of [30,60,144])for(const yaw of [0,37,90])for(const distance of [8,400]){
 const w=await makeWorld({version:1,name:'Swing alignment',settings:{killY:-1000},parts:[
 {id:'start',type:'start',pos:[0,2,distance],props:{}},
 {id:'ride',type:'ch_swing_plat',pos:[0,0,0],yaw,props:{width:3,depth:2,length:4}}]},{scene:false,noBatch:true});
 try{
  const e=w.byId.get('ride'),c=e.colliders[0],beam=e.colliders[3];
  assert(beam&&Math.abs(beam.maxY-5.55)<.001);
  let peak=0;
  for(let i=0;i<4*hz;i++){
   w.update(1/hz);
   const b=e.refs.body.position, v=e.w(b.x,b.y,b.z);
   peak=Math.max(peak,Math.hypot(v.x-c.cx,v.y-c.minY,v.z-c.cz));
   assert(peak<.001,'mismatch '+[i,peak,yaw,distance]);
   if(!i)assert(c.vel.length()<10,'launch on first step');
  }
  console.log('PASS',hz,yaw,distance,'max gap',peak);
 }finally{w.dispose()}
}
