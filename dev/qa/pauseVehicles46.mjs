// Dialogue keeps the room alive. Hold propulsion and racing, while moving
// supports, explicit opt-outs and dialogue input retain their own clocks.
import assert from 'node:assert/strict';
import {engine,makeWorld,setInput,stubInput,seedRandom} from './lib.mjs';
const {registry}=await engine();await registry.ensureAll();
const part=(type,pos,id=type,props={},scale=[1,1,1])=>({type,id,pos,props,rot:0,yaw:0,scale});
const basic=['kart','kart_racer','champ_race_kart','hoverboard','travel_trotter','vh_puddlejumper','volt_delivery_drone'];
const ordinary=['kart','kart_racer','champ_race_kart','travel_trotter'];
const movers={
 drift:{kind:'line',to:[12,0,0],speed:2},
 lift:{kind:'line',to:[0,12,0],speed:2},
 spin:{kind:'spin',period:8}
};
let n=0,failed=0;
const run=async(type,label,fn,{motion,gate=false,rival=false,mounted=true}={})=>{
 n++;seedRandom(46);
 const parts=[part('start',[0,.1,-8]),part('block',[0,-1,0],'base',{},[120,1,120]),
   part(type,[motion?1:0,motion?3.1:.1,0],'machine')];
 if(motion)parts.push(part('block',[0,2,0],'support',{$motion:movers[motion]},[8,1,8]));
 if(gate)parts.push(part('circuit_start_gate',[14,0,0],'gate',{autoStart:false}));
 const w=await makeWorld({name:'Pause the pit',version:1,parts,settings:{hero:'pip'}});
 const c=w.ctx,p=w.player,input=stubInput(),get=id=>w.entities.find(e=>e.part?.id===id);
 const m=get('machine'),deck=get('support'),line=get('gate'),tick=(k=1)=>{while(k-->0)w.update(1/60)};
 setInput(w,input);
 let calls=0,events=0;
 c.events.on('dialogue',()=>events++);
 const pause=open=>{c.events.emit('dialogue',{open});assert.equal(c.paused,open)};
 const count=()=>calls;
 try{
  assert(m,'part missing');const update=m.update;
  m.update=function(...args){calls++;return update.apply(this,args)};
  if(mounted&&!rival){assert(m.mountable);assert(p.mount(m))}
  tick(24);assert(calls>0);
  const report=await fn({c,p,m,w,input,deck,line,tick,pause,count});
  assert(events>=2,'no pause and resume');
  assert(!w._pErr&&!w.player._loErr&&!w.entities.some(e=>e._errd),'entity update failed');
  console.log('PASS',type,label,m.constructor.name,report||'');
 }catch(e){
  failed++;console.log('FAIL',type,label,m?.constructor.name,e.message.replace(/\s+/g,' ').slice(0,166),e.stack.match(/pauseVehicles46.mjs:\d+:\d+/)?.[0]||'');
 }finally{w.dispose()}
};
for(const type of basic)for(const mounted of [true,false])await run(type,mounted?'rider':'parked',s=>{
 const {m,p,input,tick,pause,count}=s;
 input.move.z=1;tick(20);const prev=count(),origin=m.pos.clone(),seat=p.pos.clone();
 pause(true);input.action.pressed=input.action.held=input.attack.pressed=true;tick(40);
 assert.equal(count(),prev,'motor ran');assert(m.pos.distanceTo(origin)<.001,'drift in dialogue');
 if(mounted){assert(p.mounted===m,'exited during dialogue');assert(p.pos.distanceTo(seat)<.001,'rider moved')}
 input.action.held=false;input.move.z=0;pause(false);tick(2);assert(count()>prev,'motor did not resume');
 if(mounted){
  assert(p.mounted===m,'stale exit');input.action.pressed=true;tick();
  assert(!p.mounted,'ordinary exit was lost');
 }
},{mounted});
for(const type of ['circuit_rival','tide_regatta_rival','kart_rival'])await run(type,'grid',({line,tick,pause,count,m})=>{
 const before=count(),t=line.t,passes=m.pausable===false;
 pause(true);tick(18);
 assert.equal(count()>before,passes,'rival clock');assert.equal(line.t,t,'race clock ran');
 pause(false);tick(4);assert(count()>before);assert(line.t>t);
 return passes?'explicit opt-out':'default pause';
},{gate:true,rival:true});
await run('champ_race_kart','explicit nonpausable ride',({input,tick,pause,p,m,count})=>{
 m.pausable=false;const before=count();pause(true);input.move.z=1;tick(10);
 assert(count()>before);input.action.pressed=true;tick();assert(!p.mounted);
 pause(false);assert.equal(m.pausable,false);
});
await run('kart','hold to leave after dialogue',({c,p,m,line,input,tick,pause})=>{
 input.action.held=true;tick(12);assert(p.mounted===m,'left early');
 pause(true);tick(40);assert(p.mounted===m,'left on dialogue hold');
 pause(false);tick(30);assert(p.mounted===m,'dialogue hold leaked');
 input.action.held=false;tick();input.action.held=true;tick(19);assert(p.mounted===m);
 tick(7);assert(!p.mounted,'new exit hold ignored');
},{gate:true});
for(const type of ordinary)for(const motion of Object.keys(movers))for(const mounted of [true,false]){
 await run(type,motion+(mounted?' seat':' parked'),({p,m,deck,pause,tick,count})=>{
   const body=m.kb?.body||m.body,rel=()=>m.pos.clone().sub(deck.pos).applyAxisAngle({x:0,y:1,z:0},-deck.yaw);
   const before=rel(),at=deck.pos.clone(),offset=p.pos.distanceTo(m.pos),yaw=m.yaw-deck.yaw;
   assert(body.grounded&&body.groundCollider?.owner===deck,'unstable setup');
   const steps=count();pause(true);tick(35);const gap=before.distanceTo(rel());
   assert(motion==='spin'||at.distanceTo(deck.pos)>.7,'platform did not move');
   assert(gap<.12,'slipped '+gap.toFixed(3)+' m');
   assert.equal(steps,count(),'the ride drove');
   if(mounted)assert(Math.abs(p.pos.distanceTo(m.pos)-offset)<.04,'rider detached');
   if(motion==='spin')assert(Math.abs(m.yaw-deck.yaw-yaw)<.08,'support yaw lost');
   pause(false);tick(3);
   assert(body.grounded&&body.groundCollider?.owner===deck,'slipped on resume');
   assert(before.distanceTo(rel())<.22,'resume jump');
   return 'slip '+gap.toFixed(3)+' m';
 },{motion,mounted});
}
console.log('Ride pause',n-failed,'of',n);
if(failed)process.exitCode=1;
