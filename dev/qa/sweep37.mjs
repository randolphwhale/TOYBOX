// A projected route point may be beyond field reach while the moving body
// must still be on the surface. Small reach makes this fail early.
import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import assert from 'node:assert/strict';
const {registry}=await engine();await registry.ensureAll();
const part=(type,pos,props={},s=1)=>({id:type,type,pos,props,scale:[s,s,s],yaw:0,rot:0});
for(const reach of [2,8])for(const speed of [2.2,10]){
 const w=await makeWorld({version:1,name:'Long sweep',settings:{killY:-80},parts:[
 part('start',[16,6,0]),part('cylinder',[0,-16,0],{wrapGravity:true,wrapEnemies:true,wrapReach:reach},16),
 part('fold_cw_shredder',[16,0,0],{range:30,speed,rest:2})]});
 try{
 setInput(w,stubInput());const e=w.byId.get('fold_cw_shredder');let peak=0,wraps=0,last=null,u=0;
 for(let j=0;j<Math.ceil((30/speed+2.5)*60);j++){
  w.update(1/60);
  assert(e.gravityFrame?.orbit&&e.alive);
  const v=e.pos;
  assert(Math.abs(Math.hypot(v.x,v.z)-16)<.02);
  if(u>e.u+1){wraps++;assert(!e.object3D.visible)}
  else if(last)peak=Math.max(peak,last.distanceTo(v));
  last=v.clone();u=e.u;
 }
 console.log({reach,speed,peak,wraps});assert.equal(wraps,1);assert(peak<.4);
 }finally{w.dispose()}
}
