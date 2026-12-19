// Only routes actually projected onto orbital surfaces should request the
// longer extent. The original planar option remains available to other AI.
import {engine,makeWorld,stubInput,setInput} from '../lib.mjs';
import {walkableExtent} from '../../../src/systems/behaviors.js';
import assert from 'node:assert/strict';
const {registry}=await engine();
await registry.ensureAll();
const part=(type,pos,props={},scale=[1,1,1])=>({id:type,type,pos,props,scale,yaw:0,rot:0});
const bad=[];
for(const shape of ['cylinder','gravity_planet'])for(const obstacle of [false,true]){
 const deck=shape==='cylinder'?part(shape,[0,-16,0],{wrapGravity:true,wrapEnemies:true},[16,16,16])
   :part(shape,[0,-16,0],{enemies:true},[2,2,2]);
 const w=await makeWorld({name:'Patrol horizon',version:1,settings:{killY:-70},parts:[
  deck,part('start',[0,16.1,0]),part('enemy_walker',[16,0,0],{$ai:{mode:'pace',range:8,aggro:'never'}}),
  ...(obstacle?[part('block',[16,-2,4],{},[3,4,.4])]:[])
 ]});
 try{
  setInput(w,stubInput());w.update(1/60);
  const e=w.byId.get('enemy_walker'),ai=e.behavior;
  const test=(dir,surface)=>w.gravity.run(e,()=>walkableExtent(w.ctx,e.home.x,e.home.y,e.home.z,0,dir,20,{surface,owner:e}));
  const fore=test(1,true),aft=test(-1,true),planar=test(-1,false);
  const ok=!!e.gravityFrame&&aft===20&&planar<20&&ai.paceA===-8&&
   (obstacle?fore>=2&&fore<4&&ai.paceB>=2&&ai.paceB<4:fore===20&&ai.paceB===8);
  console.log(JSON.stringify({shape,obstacle,ok,fore,aft,planar,pace:[ai.paceA,ai.paceB]}));
  if(!ok)bad.push([shape,obstacle]);
 }finally{w.dispose()}
}
assert.deepEqual(bad,[]);
