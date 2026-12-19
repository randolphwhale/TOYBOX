// Targeted API checks for a lane return at the edge of a chamber. A pivot
// about the feet must leave the *next* centre in the checked frame.
import {engine,makeWorld} from '../lib.mjs';
import {Vector3 as V} from 'three';
import {checkDestination,placeGroup} from '../../../src/kits/view/laneReturn.js';
import assert from 'node:assert/strict';
const {registry}=await engine();await registry.ensureAll();
const part=(id,type,pos,props={},scale=[1,1,1])=>({id,type,pos,props,scale,yaw:0,rot:0});
const L={a:Math.PI*.5,ax:1,az:0,cx:0,cz:1,ox:0,oy:0,oz:0};
for(const supported of [false,true])for(const x of [-5.65,-4.9]){
 const w=await makeWorld({version:1,name:'Edge',settings:{killY:-50},parts:[
   part('start','start',[10,0,0]),part('field','gravity_field',[0,-5,0],{direction:'right',entered:'seen'}),
   ...(supported?[part('wall','block',[x+.5,-2,0],{},[.5,7,10])]:[]),
   part('floor','block',[0,-1,0],{},[18,1,18]),
  ]});
 try{
  const p=w.player;
  for(let i=0;i<10;i++)w.update(1/60);
  let pulses=0;w.signals.on('seen',v=>{if(v)pulses++});
  const start=p.pos.clone(),target=new V(x,1,0);
  const landing=checkDestination(w,p,target,L,()=>true,supported);
  assert.ok(p.pos.equals(start)&&pulses===0&&!p.gravityFrame);
  const stable=x>-5;
  assert.equal(!!landing,stable);
  if(stable){
   assert.equal(landing.airborne,!supported);
   assert.equal(landing.frame.field?.id,'field');
   placeGroup(w,p,landing,true);
   assert.equal(w.gravity.sample(p).field?.id,'field');
   w.update(1/60);
   assert.ok(p.pos.distanceTo(target)<.02&&p.grounded===supported);
   assert.equal(pulses,1);
  }
  console.log(JSON.stringify({x,supported,accepted:!!landing,pulses,ok:true}));
 }finally{w.dispose()}
}
