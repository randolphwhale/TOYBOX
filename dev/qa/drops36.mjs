import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import {trialLevel} from '../../src/parts/orbitTrials.js';
import assert from 'node:assert/strict';
const {registry,THREE}=await engine();await registry.ensureAll();
const V=THREE.Vector3;
for(const shape of ['moon','column'])for(const rate of [30,60,120]){
 const level=trialLevel('stomp_boss_gridlock',shape);
 level.parts=level.parts.filter(a=>['start','gravity_planet','cylinder'].includes(a.type));
 const w=await makeWorld(level);setInput(w,stubInput());
 const drops=[];
 for(const a of [1.5,Math.PI,4.7]){
  const n=new V(Math.cos(a),0,Math.sin(a));
  drops.push(w.ctx.spawn('realm_token',{pos:n.clone().multiplyScalar(16.5),vel:n.clone().multiplyScalar(9).add(new V(0,1,0))}));
 }
 let max=0;
 for(let j=0;j<rate*4;j++){
  w.update(1/rate);
  for(const d of drops){
   const r=shape==='moon'?d.pos.length():Math.hypot(d.pos.x,d.pos.z);
   max=Math.max(max,r);
   assert(r>15.92&&r<19,shape+' '+rate+' '+r);
   if(j===rate*4-1){assert(Math.abs(r-16)<.05);assert(!d.vel)}
  }
 }
 console.log(shape,rate,drops.length,'settled, peak radius',max);w.dispose()
}
