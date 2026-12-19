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
import {support,tiles} from '../../src/play/surfaceMoon.js';
for(const type of [...tiles,'ring','eight']){
 const loop=['ring','eight'].includes(type);
 const w0=type==='ground_slab'?8:2;
 const a=part(loop?'gravity_ribbon':type,[20,-3,7],loop?[1.5,1.5,1.5]:[9/w0,6,14/w0],{surfaceMoon:true,rounding:1.8,path:type,lengthFactor:1.3});
 a.yaw=37;
 const {w,p,tick,i}=await play([part('start',[20,3.05,7]),a]);
 const f=w.gravity.fields[0];
 if(loop){
  const v=f._surface.curve.getPoint(0).multiplyScalar(1.5).applyQuaternion(f._surface.q).add(f.pos);
  p.pos.copy(v);p.pos.y+=3.05;
 }
 tick(18);
 i.move.z=1;let loss=0,err=0,peak=0;
 for(let j=0;j<360;j++){
  const q=p.gravityFrame.q;tick(1);
  if(!p.grounded)loss++;
  const {r,center}=support(f,p.pos);
  err=Math.max(err,Math.abs(center.distanceTo(p.pos)-r));peak=Math.max(peak,p.gravityFrame.q.angleTo(q));
 }
 console.log(type,loss,err,peak);assert.ok(!loss&&err<.06&&peak<.22);
 w.dispose();
}
