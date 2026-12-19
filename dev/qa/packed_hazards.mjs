import assert from 'node:assert/strict';
import {engine,makeWorld} from './lib.mjs';
import {createHazards} from '../../src/systems/hazards.js';
const {THREE}=await engine();
const parts=['start','ground_slab',...Array(12).fill('festival_checker')].map((type,i)=>({type,id:'p'+i,pos:[0,i===1?0:1,i>1?(i-2)*9:0],props:{},scale:[1,1,1],yaw:0,rot:0}));
const w=await makeWorld({name:'dense',version:1,settings:{},parts});
const ctx=w.ctx, hazards=w.entities.filter(e=>e.def?.hazard);
assert.equal(hazards.length,12);
const events=[];
for(const h of hazards){
 assert.ok(h.baked.length);
 h.kartHit=(l,k)=>{if(k.actor!==ctx.player)events.push([h.part.id,k.actor.id]);return null;};
}
const pool=Array.from({length:120},(_,id)=>({id,pos:new THREE.Vector3(0,1,id+0.1),isEnemy:id%2===0,isClassVehicle:id%2===1,body:{radius:0.4,height:1.1},inactive:id%9===0,dead:id%11===0}));
const sys=createHazards(ctx);
for(const n of [0,5,40,100,120]){
 const extra=pool.slice(w.entities.length-parts.length,n);
 w.entities.push(...extra);
 const expected=[];
 for(const h of hazards)for(const e of pool.slice(0,n)){
   if(!e.dead&&!e.inactive&&Math.abs(e.pos.z-h.pos.z)<=30.4)expected.push([h.part.id,e.id]);
 }
 events.length=0; w._egDirty=true;sys.update(1/60);
 assert.deepEqual(events,expected);
}
w.entities.splice(parts.length);sys.dispose();w.dispose();
console.log('PASS dense hazards, 0 to 120 moving targets, radius, ordering, exclusions and fallback');
