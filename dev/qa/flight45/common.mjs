// Source-world probes. A failed case never prevents the rest from running.
import {engine,makeWorld} from '../lib.mjs';
import assert from 'node:assert/strict';
import {Vector3 as V,Quaternion as Q,Matrix4 as M} from 'three';
const {registry}=await engine();
await registry.ensureAll();
export {assert,V,Q,M,registry};
export const part=(id,type,pos,props={},scale=[1,1,1],yaw=0)=>({id,type,pos,props,scale,yaw,rot:0});
export const ups={down:[0,1,0],up:[0,-1,0],right:[-1,0,0],left:[1,0,0],front:[0,0,-1],back:[0,0,1]};
export const run=async(parts,fn,extra={})=>{
 const w=await makeWorld({version:1,name:'Field lab',settings:{killY:-100},parts,...extra});
 try{return await fn(w,w.player,w.ctx)}finally{w.dispose()}
};
export const round=x=>Number.isFinite(x)?+x.toFixed(7):String(x);
export const arr=v=>v.toArray().map(round);
export const tick=(w,n=1,hz=120)=>{for(let i=0;i<n;i++)w.update(1/hz)};
export const suite=async(cases)=>{
 const log=console.error,errors=[],bad=[];
 console.error=(...a)=>{errors.push(a.join(' '));log(...a)};
 try{
  for(const [name,fn] of cases){
   try{
    const result=await fn();
    console.log(JSON.stringify({name,...result}));
    if(!result.ok)bad.push(name);
   }catch(e){console.log(JSON.stringify({name,ok:false,error:e.stack?.slice(0,700)}));bad.push(name)}
  }
 }finally{console.error=log}
 console.log(JSON.stringify({cases:cases.length,failed:bad,errors:errors.length}));
 assert.deepEqual(errors,[]);assert.deepEqual(bad,[]);
};
export const chamber=(direction,props={})=>part('field','gravity_field',[12,-8,0],{direction,...props},[5,3,5]);
// Author in a simple Y-up room, then rotate the geometry into a chamber.
// Wall and floor hitboxes use the same transformed dimensions as their meshes.
export function room(direction){
 const up=new V(...ups[direction]),q=new Q().setFromUnitVectors(new V(0,1,0),up);
 const origin=new V(12,5,0);
 const at=(x=0,y=0,z=0)=>new V(x,y,z).applyQuaternion(q).add(origin);
 const slab=(id,x,y,z,width,height,depth)=>{
  const size=new V(width,height,depth).applyQuaternion(q).toArray().map(Math.abs);
  const pos=at(x,y+height/2,z);pos.y-=size[1]/2;
  return part(id,'block',pos.toArray(),{},[size[0]/2,size[1],size[2]/2]);
 };
 const parts=[part('p','start',at(0,.08).toArray()),chamber(direction),slab('floor',0,-1,0,20,1,20)];
 return {parts,up,q,at,slab,origin};
}
