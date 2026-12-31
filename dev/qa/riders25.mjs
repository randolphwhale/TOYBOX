import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import {Vector3 as V} from 'three';
import assert from 'node:assert/strict';
const {registry}=await engine();await registry.ensureAll();
const part=(type,pos,scale=[1,1,1],props={})=>({id:type+pos.join('_'),type,pos,scale,props,yaw:0,rot:0});
const shell=[part('block',[0,-1,0],[6,1,6]),part('block',[0,10,0],[6,1,6]),...[-6.5,6.5].flatMap(x=>[part('block',[x,0,0],[.5,10,6]),part('block',[0,0,x],[6,10,.5])])];
async function play(parts,ext={},legacy=false){
 const w=await makeWorld({name:'Gravity',version:1,ext,settings:{killY:-35,...(legacy?{pieces:{v:99,from:'legacy'}}:{})},parts});
 const i=stubInput();setInput(w,i);
 return {w,i,p:w.player,tick:n=>{while(n-->0)w.update(1/60)}};
}
const moon=(x,r=3,props={})=>part('gravity_planet',[x,-r,0],[r/8,r/8,r/8],{reach:14,enemies:true,...props});
const b=(z=0,sz=6)=>part('block',[0,-4,z],[5,8,sz],{surfaceMoon:true,moonLink:'A',enemies:true});
import {support} from '../../src/play/surfaceMoon.js';
let failed=[]; // the Bounder Toad goes round in hops of 0.9 m, up to 2 m where it hops past a corner
for(const field of [b(),part('gravity_ribbon',[0,0,0])])for(const type of ['kart_racer','travel_trotter','travel_bounder','kart'])for(const legacy of (type==='travel_bounder'?[false,true]:[false])){
 const hops=type==='travel_bounder'&&!legacy;
 const z=field.type==='block'?0:9;
 const {w,p,tick,i}=await play([part('start',[0,4.1,z]),field,part(type,[0,4.08,z])],{},legacy);
 const ride=w.entities.find(a=>a.part?.type===type);p.mount(ride);tick(10);i.move.z=1;
 let max=0,south=100;
 for(let j=0;j<420;j++){
  tick(1);const {center,r}=support(w.gravity.fields[0],ride.pos);
  max=Math.max(max,Math.abs(ride.pos.distanceTo(center)-r));south=Math.min(south,ride.pos.y);
 }
 if(max>(hops?2.1:.14)||south>(z?.1:-3.9)||p.mounted!==ride)failed.push([type,z,legacy]);
 console.log(field.type,type,max,south,p.mounted===ride);w.dispose();
}
assert.deepEqual(failed,[]);
