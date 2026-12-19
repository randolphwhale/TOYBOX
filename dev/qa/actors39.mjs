import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import {support} from '../../src/play/surfaceMoon.js';
import assert from 'node:assert/strict';
const {registry}=await engine();await registry.ensureAll();
const part=(type,pos,props={},s=1)=>({type,id:type,pos,scale:[s,s,s],props,yaw:0,rot:0});
let bad=0;
for(const type of ['kart_racer','travel_trotter','travel_bounder','kart','enemy_walker','enemy_charger','crumb_jelly_wobbler','cw_dozer'])for(const variant of [0,1]){
 const ride=type.startsWith('kart')||type.startsWith('travel');
 const ai=!ride&&variant?{$ai:{mode:'pace',range:4,speed:3,aggro:'never'}}:{};
 const size=variant&&!ride&&type!=='cw_dozer'?2:1;
 const w=await makeWorld({name:'Ribbon actors',version:1,settings:{killY:-60},parts:[part('gravity_ribbon',[0,-2,0],{path:'eight',enemies:true}),part('start',ride?[0,2.1,0]:[0,10.1,0]),part(type,[0,2.08,0],ai,size)]});
 try{
 const p=w.player,i=stubInput(),e=w.byId.get(type);setInput(w,i);
 if(ride)p.mount(e);
 const field=w.gravity.fields[0];let err=0,travel=0,prior=e.pos.clone(),surface=0,on=0,seat=0;
 for(let n=0;n<420;n++){
  if(ride){i.move.z=1;i.move.x=variant?.38:0}
  w.update(1/60);
  travel+=prior.distanceTo(e.pos);prior.copy(e.pos);
  err=Math.max(err,e.pos.distanceTo(e.object3D.position));
  if(ride)seat=Math.max(seat,p.pos.distanceTo(p.model.root.position));
  if(n>15&&(e.kb?.body?.grounded||e.body?.grounded||e.grounded)){
   on++;const {center,r}=support(field,e.pos);
   surface=Math.max(surface,Math.abs(e.pos.distanceTo(center)-r));
  }
 }
 console.log(type,variant,e.behavior?.mode||'native',...[travel,err,seat,surface].map(x=>x.toFixed(4)),on,e.alive,p.mounted===e);
 if(!on||surface>.04||err>.001||seat>.001||!e.alive||ride&&p.mounted!==e||travel<.2)bad++;
 }finally{w.dispose()}
}
assert.equal(bad,0);
