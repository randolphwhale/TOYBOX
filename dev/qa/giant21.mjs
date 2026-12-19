// Exercise real placements and isolate contact dispatch from game-specific hit reactions.
import {makeWorld,engine,stubInput,setInput,silence} from './lib.mjs';
import {radiusOf} from '../../src/gfx/particles.js';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const {registry}=await engine();
const ids=['enemy_walker'];
const part=(type,x,s,props={})=>({id:type,type,pos:[x,0,0],yaw:0,scale:[s,s,s],props});
const report=['Type,Scale,Requested behaviour,Behaviour installed,Foot,Kart,Body radius,Height,Errors'];
let runs=0,checks=0,skips=0;const fails=[];
for(const [size,mode] of [[10,'line'],[10,'both'],[10,'pace']]){
 for(let start=0;start<ids.length;start+=10){
  if(size===10&&start>0)break;
  const group=ids.slice(start,start+10);
  const parts=[part('start',0,1),{...part('grass_block',0,1),pos:[0,-1,0],scale:[80,1,80]}];
  for(const [i,id] of group.entries()){
   const props={};
   if(mode==='line'||mode==='both')props.$motion={kind:'line',offset:[0,0,6],speed:2};
   if(!['native','line'].includes(mode))props.$ai={mode:mode==='both'?'pace':mode,range:3,aggro:'never'};
   parts.push(part(id,18,size,props));
  }
  const q=silence();let w;
  try{
   w=await makeWorld({settings:{noBatch:true},parts,version:1,name:'Movement combinations'});
   setInput(w,stubInput());const p=w.player;let hits=0;p.hurt=()=>{hits++;return true};
   let min=Infinity,max=-Infinity;
   for(let j=0;j<720;j++){
    w.update(1/60);
    const actor=w.byId.get(ids[0]);
    const loc=actor.pos.z;
    min=Math.min(min,loc);max=Math.max(max,loc);
    if(j%6)continue;
    const prev=p.pos.clone();
   for(const id of group){
    runs++;
    const e=w.byId.get(id),b=e?.body,errors=[],result=[];
    if(!e||!b||!e.isActor||e.noContact||e.inactive||e.dead||e.dying||e._act===2||!e.alive){
      skips++;report.push([id,size,mode,e?.behavior?.mode,'skip','skip',b?.radius,b?.height,'special or inactive'].join(','));continue;
    }
    if(![b.radius,b.height,...e.pos.toArray()].every(Number.isFinite)||!e.pos.equals(e.object3D.position))errors.push('pose');
    if(radiusOf(e)!==b.radius)errors.push('shadow');
    const contact=e.onPlayerContact;
    for(const kart of [false,true]){
     let called=0;
     e.onPlayerContact=function(...args){called++;if(id==='enemy_walker')return contact.apply(this,args)};
     for(const inside of [false,true]){
      hits=0;called=0;p.vel.set(0,0,0);p.pos.copy(e.pos);p.pos.x+=b.radius+(kart?.96:p.radius)+(inside?-.1:.1);
      p.mounted=kart?{isKart:true,pos:p.pos.clone(),body:{height:.7,radius:.96}}:null;
      if(kart)p.pos.y+=b.height+1;
      w._actorContacts(p);checks++;
      if(called!==+inside)errors.push((kart?'kart':'foot')+(inside?' missed':' outside'));
      if(inside&&id==='enemy_walker'&&!hits)errors.push('no damage');
     }
     result.push(called);
    }
    p.mounted=null;p.pos.copy(prev);e.onPlayerContact=contact;
    report.push([id,size,mode,e.behavior?.mode,...result,b.radius,b.height,errors.join(' ')].join(','));
    if(errors.length)fails.push([id,size,mode,errors]);
   }
   }
   assert.ok(max-min>5.9,mode+' must traverse the segment');
   process.stdout.write(JSON.stringify({mode,min,max})+'\n');
  }finally{w?.dispose();q.restore();if(q.errs.length)fails.push(q.errs.slice(0,2))}
 }
}
fs.writeFileSync('docs/qa/release/appearance21/giant.csv',report.join('\n')+'\n');
console.log({runs,checks,skips,failures:fails.length},fails.slice(0,8));
assert.equal(fails.length,0);
