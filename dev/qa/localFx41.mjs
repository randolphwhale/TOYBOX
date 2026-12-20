// Restart, insert an unrelated trap and change the level seed. The same six
// traps should have repeatable detail without spending a gameplay RNG draw.
import assert from 'node:assert/strict';
import {makeWorld,stubInput,setInput} from './lib.mjs';
const types=['lava','fire_bar','saw','flame_jet','wind_zone','electric_floor'];
const part=(type,id,x,z)=>({id,type,pos:[x,0,z],scale:[1,1,1],yaw:0,rot:0,props:{}});
async function world(seed,extra=false){
 const parts=[part('start','spawn',0,0),part('block','pad',0,0),...types.map((t,i)=>part(t,t,i*4+6,2))];
 parts[0].pos[1]=1;
 if(extra)parts.splice(2,0,part('wind_zone','other',0,-9));
 const w=await makeWorld({version:1,name:'Hazard room',settings:{seed},parts});
 setInput(w,stubInput());return w;
}
function trace(w){
 const result=types.map(()=>[]);
 const draw=()=>w.ctx.rng();
 const before=[draw()];
 for(const [i,id] of types.entries()){
  const e=w.byId.get(id);
  assert(e?.object3D,id);
  e.burst=(kind,p)=>result[i].push([kind,p?.x,p?.y,p?.z]);
 }
 for(let t=0;t<240;t++){
  w.update(1/60);w.input.clearEdges();
  if(t%15===0)for(const [i,id] of types.entries()){
   const e=w.byId.get(id);
   const v=[];
   e.object3D.traverse(child=>v.push([child.visible,...child.position,...child.scale,child.rotation.y]));
   result[i].push(v);
  }
 }
 assert(!w._pErr&&!w.entities.some(x=>x._errd));
 return {game:[...before,draw()],fx:result.map(r=>JSON.stringify(r))};
}
const w=await world(331),sibling=await world(331,true),variant=await world(902);
try{
 const a=trace(w);w.restart();const b=trace(w),c=trace(sibling),d=trace(variant);
 assert.deepEqual(a.game,b.game);assert.deepEqual(a.game,c.game);
 for(const [i,name] of types.entries()){
  const row=[a.fx[i]===b.fx[i],a.fx[i]===c.fx[i],a.fx[i]!==d.fx[i]];
  console.log(name,'restart, extra trap, different seed',row.join(' '));
  assert.deepEqual(row,[true,true,true],name);
 }
 console.log('PASS six independent visual streams, 240 ticks each');
}finally{w.dispose();sibling.dispose();variant.dispose()}
