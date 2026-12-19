import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
const {registry}=await engine();await registry.ensureAll();
const part=(type,pos,scale=[1,1,1],props={})=>({id:type,type,pos,scale,props,rot:0,yaw:0});
let errors=0;
for(const axis of ['down','up','left','right','planet'])for(const speed of [2,6]){
 const moon=axis==='planet',wall=['left','right'].includes(axis),side=axis==='left'?1:-1;
 const p0=moon?[0,10.5,0]:wall?[side*4,-.55,0]:[0,axis==='up'?-2:.5,0];
 const parts=[part('start',p0),part('moving_platform',moon?[0,10,0]:[0,0,0],[4/3,1,2],{offset:[0,0,4],speed,easing:'linear',pause:.35}),moon?part('gravity_planet',[0,-8,0],[1,1,1],{enemies:true}):part('gravity_field',[0,-10,0],[3,3,3],{direction:axis,enemies:true}),part('enemy_walker',moon?[0,8,-4]:[0,0,-8],[2,2,2],{$ai:{mode:'circle',radius:2,aggro:'never'}})];
 const w=await makeWorld({name:'Ferry',version:1,ext:{},settings:{killY:-80},parts});try{
 const p=w.player,e=w.entities.find(x=>x.part.type==='moving_platform');setInput(w,stubInput());
 let slip=0,air=0,travel=0;
 for(let j=0;j<360;j++){w.update(1/60);if(j<15)continue;slip=Math.max(slip,Math.abs(p.pos.z-e.pos.z));travel=Math.max(travel,e.pos.z);if(!p.grounded)air++}
 const ok=slip<.25&&travel>3.7&&air===0;
 if(!ok)errors++;
 console.log(ok?'ok':'BAD',axis,speed,'slip',slip.toFixed(3),'air',air,'travel',travel.toFixed(2));
 }finally{w.dispose()}
}
if(errors)process.exitCode=1;
