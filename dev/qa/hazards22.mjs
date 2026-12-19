import assert from 'node:assert/strict';
import {hazardTouches} from '../../src/play/contactShape.js';
import {engine,makeWorld} from './lib.mjs';
const {registry}=await engine();await registry.ensureAll();
const id='star_sparklet_swarm';
const w=await makeWorld({name:'Spark contacts',version:1,parts:[{id:'p',type:'start',pos:[0,0,0]},{type:id,id,pos:[10,2,3],yaw:60,props:{count:2,rise:0}}]});
const p=w.player,e=w.byId.get(id);let hits=0;
e.hurtPlayer=()=>++hits;e._cycleLen=5;
for(const kart of [false,true]){
 for(const offset of [0,.5,-.5,1,1.25]){
  const x=10+offset,y=3.2;
  p.pos.set(x,y+(kart?.9:-.75),3);
  p.mounted=kart?{isKart:true,pos:p.pos.clone().setY(y-.4),body:{radius:.94,height:.72}}:null;
  hits=0;e.clockStep(0,1/60);
  assert.equal(hits>0,Math.abs(offset)<(kart?.94:p.radius)+.18);
  assert.equal(hazardTouches(p,10,3,3,.22,.4),Math.abs(offset)<(kart?.94:p.radius)+.22);
  assert.ok(!hazardTouches(p,10,0,3,.2,.25));
  assert.ok(!hazardTouches(p,10,6,3,.18));
 }
}
p.mounted=null;w.dispose();console.log('PASS Sparklet Swarm, chassis, rider, low and overhead hazards');
