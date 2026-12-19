import ids from '../../src/parts/clockActors.json' with {type:'json'};
import {makeWorld,stubInput,setInput} from './lib.mjs';
import assert from 'node:assert/strict';
const part=(type,i,props={})=>({id:type,type,props,pos:[i*20,1,0],scale:[1,1,1],yaw:0,rot:0});
let tested=0,protectedCount=0;
for(let i=0;i<ids.length;i+=20){
 const parts=[part('start',-1),...ids.slice(i,i+20).map((type,j)=>part(type,j,{damageMultiplier:0,hitPolicy:'star only',defeatSignal:type}))];
 const w=await makeWorld({version:1,settings:{noBatch:true},parts});setInput(w,stubInput());
 let hurt=0;w.player.hurt=()=>{hurt++;return true};
 for(const {type}of parts.slice(1)){
  const e=w.byId.get(type);assert.ok(e?.def?.props.damageMultiplier,type);
  e.hurtPlayer(1);assert.equal(hurt,0,type);
  if(e.def.props.hitPolicy){assert.equal(e.onHit({kind:'spin'},w.ctx),false,type);protectedCount++}
  tested++;
 }
 w.dispose();
}
console.log({tested,protectedCount})
