import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const {registry}=await engine();await registry.ensureAll();
const types=readFileSync('docs/qa/release/build37/contact37.log','utf8').split('\n').filter(x=>x.startsWith('skip ')).map(x=>x.split(' ')[1]);
const kart=process.argv[2]==='kart';
const part=(type,pos,props={},s=1)=>({id:type,type,pos,props,scale:[s,s,s],yaw:0,rot:0});
console.log('type,ticks,mounted,activeBody,requests,accepted,states,spawns,end');
for(const type of types){
 if(process.argv.length>3&&!process.argv.slice(3).includes(type))continue;
 const pad=kart&&['tide_shoal_wheel','crumb_meatball_orbit','frost_flurry_devil'].includes(type)?[14.2,0,-8]:[16.15,0,-3];
 const parts=[part('gravity_planet',[0,-16,0],{enemies:true},2),part(type,[16,0,0]),part('start',pad)];
 if(kart)parts.push(part('kart_racer',pad));
 const w=await makeWorld({name:'Approach',version:1,parts,settings:{killY:-64}});try{
 const p=w.player,input=stubInput(),e=w.byId.get(type);setInput(w,input);
 if(kart)p.mount(w.entities.find(a=>a.isKart));
 const hurt=p.hurt,states=new Set(),children=new Set();let requests=0,accepted=0,mounted=0,active=0,j=0;
 p.hurt=function(...args){requests++;const ok=hurt.apply(this,args);if(ok)accepted++;return ok};
 for(;j<240&&!p.dead;j++){
  if(kart){input.move.z=j<28?1:0}
  else if(p.gravityFrame){
   const at=e.pos.clone().sub(p.pos).applyQuaternion(p.gravityFrame.inv);
   const yaw=w.camera.rig?.yaw||0,cs=Math.cos(yaw),sn=Math.sin(yaw);
   const k=Math.min(.6,Math.hypot(at.x,at.z))/(Math.hypot(at.x,at.z)||1);
   input.move.x=(-cs*at.x+sn*at.z)*k;input.move.z=(sn*at.x+cs*at.z)*k;
  }
  w.update(1/60);input.clearEdges();
  if(p.mounted?.isKart)mounted++;
  if(e.isActor&&e.body&&!e.noContact&&e.alive&&!e.dead&&!e.inactive)active++;
  states.add(e.ph||e.st||e.state||'-');
  for(const a of w.entities)if(!parts.some(u=>u.id===a.part.id))children.add(a.part.type);
  assert(Number.isFinite(p.pos.lengthSq()+e.pos.lengthSq()),type);
 }
 console.log([type,j,mounted,active,requests,accepted,[...states].join('|'),[...children].join('|'),p.dead?'dead':'alive'].join(','));
 }finally{w.dispose()}
}
