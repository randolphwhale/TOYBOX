import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import assert from 'node:assert/strict';
import {capsuleHitsPlayer,distToPlayer} from '../../src/parts/mech_util.js';
import {Vector3 as V} from 'three';
const {registry}=await engine();await registry.ensureAll();
const part=(type,pos,scale=[1,1,1],props={})=>({id:type,type,pos,scale,rot:0,yaw:0,props});
const list=registry.allDefs().filter(d=>!d.hidden&&['obstacles','contraptions',...(process.argv.includes('foes')?['enemies']:[])].includes(d.category));
let errors=0;
const log=console.error;console.error=(...args)=>{errors++;log(...args)};
for(const mode of ['left','up','planet']){
 for(const d of [null,...list]){
  let w;
  try{
   const orbital=mode==='planet',at=orbital?[8,0,0]:mode==='up'?[0,8,0]:[-8,0,0];
   const parts=[part('start',at),...(orbital?[part('gravity_planet',[0,-8,0],[1,1,1],{enemies:true})]:[part('gravity_field',[0,-5,0],[3,3,3],{direction:mode,enemies:true}),part('block',mode==='up'?[0,8,0]:[-9,0,0],mode==='up'?[12,1,12]:[1,16,12])])];
   if(d)parts.push(part(d.id,[...at.slice(0,2),1.6]));
   w=await makeWorld({name:'Surface',version:1,ext:{},settings:{killY:-65},parts});
   const i=stubInput();setInput(w,i);
   const p=w.player;
   for(let j=0;j<50;j++){
    w.update(1/60);i.clearEdges();
    assert.ok(Number.isFinite(p.pos.lengthSq()+p.vel.lengthSq()));
    for(const e of w.entities)if(e.pos)assert.ok(Number.isFinite(e.pos.lengthSq()),e.part.type);
   }
   if(!d){
    const n=new V(0,1,0).applyQuaternion(p.gravityFrame.q);
    const head=p.pos.clone().addScaledVector(n,1.18);
    assert.ok(distToPlayer(w.ctx,head)<0);
    assert.ok(capsuleHitsPlayer(w.ctx,head,head.clone().add(new V(0,0,1)),.13));
    assert.ok(distToPlayer(w.ctx,p.pos.clone().addScaledVector(n,-1.1))>0);
    p.hurt(1,{from:head.clone().add(new V(0,0,1))});assert.ok(p.vel.dot(n)>1);
   }
   console.log(mode,d?.category,d?.id||'contact',p.dead?'death':w.game.hearts);
  }catch(err){console.error(mode,d?.id,err.stack.slice(0,240))}finally{w?.dispose()}
 }
}
console.log('cases',(list.length+1)*3,'errors',errors);if(errors)process.exitCode=1;
