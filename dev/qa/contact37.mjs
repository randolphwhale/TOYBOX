import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import assert from 'node:assert/strict';
import {tiltedContact} from '../../src/play/contactShape.js';
const {registry,THREE:{Vector3:V,Quaternion:Q}}=await engine();await registry.ensureAll();
const part=(type,pos,props={},s=1)=>({id:type,type,pos,scale:[s,s,s],props,yaw:0,rot:0});
const defs=registry.allDefs().filter(d=>d.category==='enemies'&&!d.hidden&&!d.boss&&!['enemy_boss','boss_core','enemy_golem'].includes(d.id));
const up=new V(0,1,0);
let tests=0,skips=0,failed=0,n=0;
for(const d of defs){
 const size=d.scaleMode==='uniform'?Math.min(2,d.scaleLimits?.[1]??2):1;
 const w=await makeWorld({name:'Side contact',version:1,settings:{killY:-64},parts:[part('start',[16,0,0]),part('gravity_planet',[0,-16,0],{enemies:true},2),part(d.id,[14,0,7],{},size)]});
 try{
 setInput(w,stubInput());const p=w.player,e=w.byId.get(d.id);
 w.update(1/60);
 if(e?.isBoss||e?.boss||/boss/i.test(d.label))console.log('review',d.id,e?.isBoss,e?.boss===true,d.label);
 if(!e?.isEnemy||!e.isActor||!e.body||!e.gravityFrame||e.noContact||e.dead||e.inactive||e.alive===false){skips++;console.log('skip',d.id);continue}
 n++;
 const b=e.body;
 let hits=0;
 e.onPlayerContact=()=>{hits++};
 w._combatCandidates=[e];
 w.gravity.run(p,()=>{
  for(const kart of [false,true])for(const angle of [0,.01,.2,.6,1.4,Math.PI/2,2.4,Math.PI-.1,Math.PI]){
   const axis=new V(Math.sin(angle),Math.cos(angle),0);
   e.gravityFrame.q=p.gravityFrame.q.clone().multiply(new Q().setFromUnitVectors(up,axis));
   const h=kart?.7:p.height,r=kart?.96:p.radius;
   for(const sign of [-1,1]){
    // The axes cross at mid-height. Z is orthogonal to both axes, so
    // the contact threshold is exactly the sum of the two radii.
    e.pos.copy(p.pos).add(new V(0,h/2,r+b.radius+sign*.03)).addScaledVector(axis,-b.height/2);
    if(kart){p.mounted={isKart:true,pos:p.pos.clone(),body:{height:h,radius:r}};p.pos.y+=b.height+3}
    p.vel.set(0,0,0);hits=0;w._actorContacts(p);tests++;
    if(kart){p.pos.copy(p.mounted.pos);p.mounted=null}
    if(hits!==+(sign<0)){if(failed<10)console.log('failure',d.id,angle,kart,sign,hits);failed++}
   }
  }
 },true);
 }finally{w.dispose()}
}
console.log({n,skips,tests,failed});assert.equal(failed,0);
// Separating caps and oblique grazes, far from the centreline.
for(const a of [.01,.15,.6,1.5,1.57,2.5,3.13]){
 const axis=new V(Math.sin(a),Math.cos(a),0);
 const low=.7-Math.min(0,axis.y*1.1)+.4*axis.x;
 const x=axis.y<0?-1.1*axis.x:0;
 for(const dz of [-.01,.01])assert.equal(tiltedContact(new V(),.7,.96,new V(x,low+dz,0),1.1,.4,axis),dz<0);
}
console.log('14 vertical gap checks passed');
