import {engine,makeWorld,stubInput,setInput,silence} from './lib.mjs';
import {radiusOf} from '../../src/gfx/particles.js';
import fs from 'node:fs';
const {registry}=await engine(); await registry.ensureAll();
const defs=registry.allDefs().filter(d=>d.category==='enemies'&&!d.hidden);
const csv=['Type,Scale,Requested AI,Movement,Actual AI,Tick,State,Radius,Height,Result'];
const errors=[];let checks=0,skip=0,tests=0;
for(const [size,mode,path] of [[1,'native','none'],[.5,'pace','line'],[4,'pace','none'],[2,'circle','line'],[2,'hop','none'],[4,'sentry','line']]){
 for(let index=0;index<defs.length;index+=10){
  const batch=defs.slice(index,index+10);
  const parts=[{id:'start',type:'start',pos:[0,0,-3]},{id:'ground',type:'grass_block',pos:[0,-1,0],scale:[180,1,180]}];
  for(const [j,d] of batch.entries()){
   const s=d.scaleMode==='uniform'?size:1,props={};
   if(mode!=='native')props.$ai={mode,range:4,aggro:'never'};
   if(path==='line')props.$motion={kind:path,offset:[0,0,6],speed:3};
   parts.push({id:d.id,type:d.id,pos:[(j-4.5)*15,0,0],scale:[s,s,s],props});
  }
  const q=silence();let w;
  try{
   w=await makeWorld({name:'Enemy states',parts,version:1,settings:{noBatch:true}});
   setInput(w,stubInput());const p=w.player;
   for(let frame=1;frame<=125;frame++){
    w.update(1/60);
    if(![1,30,70,125].includes(frame))continue;
    const save=p.pos.clone(),vel=p.vel.clone(),mount=p.mounted,inv=p.invincible;
    for(const d of batch){
     const e=w.byId.get(d.id),b=e?.body;tests++;
     const row=[d.id,d.scaleMode==='uniform'?size:1,mode,path,e?.behavior?.mode||'-',frame,String(e?.st||e?.state||e?.phase||e?.mode||'-').replaceAll(',',' '),b?.radius,b?.height];
     if(!e||!b||!e.isActor||e.noContact||e.inactive||e.dead||e.dying||e._act===2||!e.alive){
       skip++;csv.push([...row,!e?'absent':!b?'custom':e.noContact?'noContact':'inactive'].join(','));continue;
     }
     const problems=[];
     if(!Number.isFinite(b.radius+b.height+e.pos.lengthSq())||b.radius<=0||b.height<=0)problems.push('invalid body');
     if(e.object3D.parent===w.root&&e.object3D.position.distanceTo(e.pos)>.01)problems.push('pose');
     if(radiusOf(e)!==b.radius)problems.push('shadow');
     const original=e.onPlayerContact,grace=e._stompGrace,passive=e.makerLanding;
     w._liveEntities();const current=w._combatCandidates;
     w._combatCandidates=current.includes(e)?[e]:[];
     let called;e.onPlayerContact=()=>called++;e._stompGrace=0;e.makerLanding=null;p.invincible=false;
     for(const kart of [false,true])for(const [x,y,inside] of [[-.04,0,true],[.04,0,false],[-.04,b.height+.02,false],[-.04,-(kart?.7:p.height)-.02,false]]){
      called=0;p.vel.set(0,0,0);p.pos.copy(e.pos);p.pos.x+=b.radius+(kart?.96:p.radius)+x;p.pos.y+=y;
      p.mounted=kart?{isKart:true,pos:p.pos.clone(),body:{height:.7,radius:.96}}:null;
      if(kart)p.pos.y=e.pos.y+b.height+3;
      w._actorContacts(p);checks++;
      if(called!==+(inside&&!(kart&&e.isAlly)))problems.push((kart?'kart':'foot')+(inside?' miss':' outside'));
     }
     e.onPlayerContact=original;e._stompGrace=grace;e.makerLanding=passive;w._combatCandidates=current;
     csv.push([...row,problems.join(' ')||'ok'].join(','));if(problems.length)errors.push([d.id,mode,frame,problems]);
    }
    p.pos.copy(save);p.vel.copy(vel);p.mounted=mount;p.invincible=inv;
   }
  }catch(e){errors.push([index,e.stack])}finally{w?.dispose();q.restore();if(q.errs.length)errors.push([index,q.errs.slice(0,2)])}
 }
 console.log({mode,tests,checks,skip,errors:errors.length});
}
fs.writeFileSync('docs/qa/release/guides22/states.csv',csv.join('\n')+'\n');
fs.writeFileSync('docs/qa/release/guides22/states-errors.json',JSON.stringify(errors));
console.log(errors.slice(0,4));if(errors.length)process.exitCode=1;
