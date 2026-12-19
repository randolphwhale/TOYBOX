import {engine,makeWorld} from './lib.mjs';
import assert from 'node:assert/strict';
const {registry,THREE:{Vector3:V,Quaternion:Q}}=await engine();await registry.ensureAll();
const w=await makeWorld({name:'Cross-face hits',version:1,settings:{},parts:[{type:'gravity_planet',id:'p',pos:[0,-8,0],props:{enemies:true},yaw:0,rot:0,scale:[1,1,1]},{type:'start',id:'s',pos:[0,0,0],props:{},yaw:0,rot:0,scale:[1,1,1]}]});
const g=w.gravity,hook=w.ctx.hitHooks.find(h=>h.name==='defence');
let checks=0;
for(const up of [[0,1,0],[0,-1,0],[0,0,1],[1,0,0],[-1,2,3]])for(const mode of [0,1,2]){
 const q=new Q().setFromUnitVectors(new V(0,1,0),new V(...up).normalize()),a=new Q().setFromAxisAngle(new V(1,0,0),1.32),inv=a.clone().invert();
 const feet=new V(3,2,6);
 const e={isActor:true,body:{height:4},pos:feet.clone(),gravityFrame:{q,inv:q.clone().invert()},yaw:0};
 g.inFrame=mode?{q:a,inv}:null;g.localVectors=new Set();
 if(mode===2){e.pos.applyQuaternion(inv);g.localVectors.add(e.pos)}
 for(const weak of ['top','head','front','back'])for(const ok of [true,false]){
  e._cbDef=undefined;e.cbDef={weak};
  const pos=new V(0,ok?3.8:1,0).applyQuaternion(q).add(feet),dir=new V(0,0,(weak==='front')===ok?-1:1).applyQuaternion(q);
  if(mode){pos.applyQuaternion(inv);dir.applyQuaternion(inv)}
  const r=hook.pre(e,{kind:'bullet',damage:1,from:w.player,precise:true,pos,dir});
  assert.equal(r.hit.damage,ok?3:1,JSON.stringify({weak,mode,up,ok}));checks++;
 }
}
g.inFrame=null;g.localVectors=null;w.dispose?.();console.log(checks,'weak point checks passed')
