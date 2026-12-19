import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import {Vector3 as V} from 'three';
import assert from 'node:assert/strict';
const {registry}=await engine();await registry.ensureAll();
const part=(type,pos,scale=[1,1,1],props={})=>({id:type+pos.join('_'),type,pos,scale,props,yaw:0,rot:0});
const shell=[part('block',[0,-1,0],[6,1,6]),part('block',[0,10,0],[6,1,6]),...[-6.5,6.5].flatMap(x=>[part('block',[x,0,0],[.5,10,6]),part('block',[0,0,x],[6,10,.5])])];
async function play(parts,ext={}){
 const w=await makeWorld({name:'Gravity',version:1,ext,settings:{killY:-35},parts});
 const i=stubInput();setInput(w,i);
 return {w,i,p:w.player,tick:n=>{while(n-->0)w.update(1/60)}};
}
const moon=(x,r=3,props={})=>part('gravity_planet',[x,-r,0],[r/8,r/8,r/8],{reach:14,enemies:true,...props});
import {surfaceTour} from '../../src/parts/gravityShowcase.js';
for(const eight of [false,true]){
 const {w,p,i,tick}=await play(surfaceTour(eight).parts);
 let target=1;tick(20);i.move.z=1;
 for(let n=0;n<600&&!w.game.finished;n++){
  if(eight){
   const a=target*Math.PI/24;
   const delta=new V(14*Math.sin(a),6-4*Math.cos(a),9*Math.sin(2*a)).sub(p.pos).applyQuaternion(p.gravityFrame.inv);
   delta.y=0;if(delta.length()<1.1&&target<24)target++;
   delta.normalize();const yaw=w.camera.inputYaw??w.camera.yaw??0;
   i.move.x=-Math.cos(yaw)*delta.x+Math.sin(yaw)*delta.z;
   i.move.z=Math.sin(yaw)*delta.x+Math.cos(yaw)*delta.z;
  }
  tick(1);if(n%60===0)console.log(eight,n,p.pos.toArray(),w.game.coins);
 }
 console.log('target',eight,w.game.finished,w.game.coins,p.pos.toArray(),p.state,target);assert.ok(w.game.finished);w.dispose();
}
