// Exercise one real body per distinct primary, first with an unobstructed
// target, then behind a wall. The target is instrumented to count calls
// without dying, moving itself, bouncing projectiles or attacking back.
import assert from 'node:assert/strict';
import {engine,makeWorld,stubInput,setInput,seedRandom} from './lib.mjs';
import {species} from '../../src/play/borrowSpecies.js';
import {attacks} from '../../src/play/borrowTechniques.js';
seedRandom(429);
const {registry}=await engine();await registry.ensureAll();
const part=(type,pos,scale=[1,1,1],props={})=>({type,id:type,pos,props,scale,yaw:0,rot:0});
const reps=new Map();
for(const [type,s] of species){
 if(!reps.has(s.attack)||type.startsWith('enemy_')||registry.getDef(reps.get(s.attack)).hidden)reps.set(s.attack,type);
}
const counters={},filter=new Set(process.argv.slice(2));
const failures=[];let success=0,cases=0;
for(const [name,type] of reps){
 if(filter.size&&!filter.has(name))continue;
 for(const wall of [false,true]){
  const a=attacks[name],vertical=a.pitch<-.3?3:.08;
  const w=await makeWorld({name:'Primary contact',version:1,settings:{killY:-60},
   ext:{view:{possession:true,preset:'first'}},parts:[
    part('start',[0,.1,0]),part('block',[0,-2,0],[60,2,60]),
    part(type,[0,vertical,3],[1,1,1],{$borrow:{power:1.5}}),
    ...(wall?[part('grass_block',[0,0,4.06],[30,22,.18])]:[])]});
  const i=stubInput(),p=w.player,c=w.ctx,h=w.borrow,fp=c.firstPerson;
  setInput(w,i);cases++;
  const tick=(n=1,fn)=>{while(n-->0){w.update(1/60);i.clearEdges();fn?.()}};
  try{
   i.crouch.held=i.action.pressed=true;tick();i.crouch.held=false;
   const e=h.host;
   assert.equal(e?.part.type,type,'capture');assert.equal(h.skill,name,'skill');
   const shot=a.type==='shot';
   const target=c.spawn('enemy_walker',{pos:[0,0,4.86]});
   const hits=[];
   target.update=()=>{};target.onPlayerContact=()=>{};target.noContact=true;
   target.onHit=hit=>{hits.push({...hit});return true};
   target.noSeparate=true;
   // A two-metre training bag, standing 1.86 m ahead on the same floor.
   target.body.height=2;target.body.radius=.55;
   if(shot){
    const dy=1-fp.w.camera.camera.position.y;
    fp.pitch=Math.atan(a.pitch||0)-Math.atan2(dy,1.86);
    if(a.count%2===0)fp.yaw=(a.step||0)*.5;
   }
   i.attack.held=i.attack.pressed=true;
   let touched=false;
   const sample=()=>{if(target.knockT>0)touched=true};
   tick(a.scope?88:1,sample);i.attack.held=false;tick(98,sample);
   assert.ok(h.finishedAt>=0,'never executed');
   assert.ok(!p.dead,'self damage');
   const contacts=hits.length||Number(touched);
   if(wall)assert.equal(contacts,0,'through cover');
   else{
    assert.ok(contacts,'miss');
    if(!shot&&h.attack.power){
     const contact=hits.filter(hit=>hit.kind===(h.attack.kind||'spin'));
     assert.equal(contact.length,1,'repeated contact');
     const multiplier=contact[0].sneak?2.5:1;
     assert.equal(contact[0].damage,h.attack.power*1.5*multiplier,'damage tuning');
     if(a.finish)assert.ok(hits.some(hit=>hit.kind==='shot'),'missing follow-up volley');
    }
    if(shot)assert.ok(hits.some(hit=>hit.damage>0&&hit.from===p),'projectile owner');
    counters[a.type]=(counters[a.type]||0)+1;
   }
   success++;
  }catch(err){
   const msg=[name,type,wall?'covered':'open',err.message.split('\n')[0]].join(' ');
   failures.push(msg);console.log('FAIL',msg);
  }finally{w.dispose()}
 }
}
console.log('target probes',success,'of',cases,'successful open tests',JSON.stringify(counters));
if(failures.length)process.exitCode=1;
