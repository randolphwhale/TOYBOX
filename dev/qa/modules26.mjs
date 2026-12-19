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
import {BOSS_MODULES} from '../../src/parts/kit_combat.js';
let count=0;
for(const cube of [false,true])for(const phase of [1,2,3]){
 const land=cube?part('cylinder',[25,-12,0],[12,12,12],{wrapGravity:true,wrapEnemies:true,wrapReach:14}):moon(25,12);
 for(const id of Object.keys(BOSS_MODULES)){
  const {w,p,tick}=await play([part('start',[25,4,12]),land,part('boss_core',[25,0,12])]);
  p.iframes=10;tick(4);const e=w.entities.find(e=>e.part.type==='boss_core');
  e.cd=100;e.phase=phase;
  let committed=false;
  const tele=e.telegraph;
  e.telegraph=function(key,o){const start=o.onCommit;o.onCommit=()=>{start();committed=true};return tele.call(this,key,o)};
  w.gravity.run(e,()=>e.module(id));
  tick(215);
  const r=e.pos.distanceTo(new V(25,0,0));
  console.log(cube?'column':'sphere',phase,id,committed,r);
  assert.ok(committed&&r>9&&r<27&&e.alive&&e.gravityFrame);
  count++;w.dispose();
 }
}
console.log('commits',count);
