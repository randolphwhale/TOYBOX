import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import assert from 'node:assert/strict';
const {registry}=await engine();await registry.ensureAll();
const part=(type,pos,scale=[1,1,1],props={})=>({id:type,type,pos,scale,props,rot:0,yaw:0});
let fail=0,count=0;
const err=console.error;console.error=(...a)=>{fail++;err(...a)};
for(const dir of ['equator'])for(const mode of ['pace','circle','loop','hop'])for(const size of [1,3])for(const id of process.argv.slice(2).length?process.argv.slice(2):['enemy_walker']){
 const ball=dir==='pole'||dir==='equator',wall=dir==='wall';
 const at=dir==='pole'?[0,8,0]:dir==='equator'?[8,0,0]:wall?[-8,0,0]:[0,8,0];
 const pieces=ball?[part('block',[0,-8,0],[8,8,8],{wrapGravity:true,wrapEnemies:true,wrapReach:14})]:[part('gravity_field',[0,-9,0],[4,4,4],{direction:wall?'left':'up',enemies:true}),part('block',wall?[-9,-12,0]:[0,8,0],wall?[1,24,14]:[14,1,14])];
 const parts=[part('start',ball?[0,0,-8]:wall?[-8,0,-9]:[0,8,-9]),...pieces,part(id,at,[size,size,size],{$ai:{mode,range:11,radius:5,speed:4,period:4,aggro:'never'}}),part('moving_platform',ball?[4,9,5]:wall?[-7,3,3]:[4,6,3],[2,1,1],{offset:[0,0,-6],speed:3})];
 const w=await makeWorld({name:'Combination',settings:{killY:-65},version:1,ext:{},parts});
 try{
 const e=w.entities.find(x=>x.part.type===id);
 const input=stubInput();setInput(w,input);w.player.invincible=true;
 let below=0,above=0,max=0,prev=null,minr=Infinity;
 for(let n=0;n<300;n++){
 w.update(1/60);
 const x=e.pos;
 const gap=ball?Math.max(Math.abs(x.x),Math.abs(x.z),Math.abs(x.y))-8:wall?x.x+8:8-x.y;
 below=Math.min(below,gap);above=Math.max(above,gap);
 if(prev)max=Math.max(max,x.distanceTo(prev));prev=x.clone();
 minr=Math.min(minr,e.body.radius);
 assert.ok(Number.isFinite(gap+max));assert.ok(e.alive);
 }
 const ok=below>-.23&&max<.9&&!!e.behavior;
 console.log(ok?'ok':'BAD',dir,mode,size,id,...[below,above,max,minr].map(x=>x.toFixed(2)),e.behavior?.mode);if(!ok)fail++;
 }catch(ex){console.error(dir,mode,id,ex.message)}finally{count++;w.dispose()}
}
console.log('total',count,'errors',fail);if(fail)process.exitCode=1;
