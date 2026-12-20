// Misses, actual incoming fire, a sidestep, recovery, checkpoint deaths
// and an unassisted rail reload. Every step is a controller input or wait.
import assert from 'node:assert/strict';
import {engine,makeWorld,opt} from './lib.mjs';
import {signalTour,tourRoute} from './fps46_course.mjs';
const {registry}=await engine(),source=signalTour(),only=opt('only','');
await registry.ensureFor(source);
let passed=0,count=0;
for(const name of ['Copper wait','Copper dodge','Copper cover','Copper empty','Willow retry','Aurora retry','Rail regular']){
 if(only&&!name.includes(only))continue;
 count++;
 const w=await makeWorld(structuredClone(source)),p=w.player,c=w.ctx,g=w.game,e=c.equipment,i=w.input;
 const seen=[],coins=[],events=[];
 const watch=()=>({time:+c.time.toFixed(2),x:+p.pos.x.toFixed(2),z:+p.pos.z.toFixed(2),gear:e.active,clip:e.clip(e.active),stock:e.ammo(e.active)});
 const rounds=()=>e.clip(e.active)+e.ammo(e.active);
 const log=label=>{events.push([label,watch()])};
 i.bindings.reset('keys');
 const step=(n,key)=>{
  if(key)i.simulateKey(key,true);
  for(let j=0;j<n;j++){
   const wound=g.wound>0,dead=!!p.dead;
   w.update(1/60);
   if(!wound&&g.wound>0){seen.push(c.time);log('injury')}
   if(!dead&&p.dead)log('died');
   if(dead&&!p.dead)log('back');
   assert(!w._pErr&&!w.entities.some(x=>x._errd),'world');
  }
  if(key)i.simulateKey(key,false);
 };
 const until=(fn,maximum,why)=>{
  for(let j=0;j<maximum&&!fn();j++)step(1);
  assert(fn(),why);
 };
 const course=stop=>{
  for(const [key,n,label] of tourRoute()){
   if(label==='Aurora-timing')step(36);
   else step(n,key);
   if(stop&&label===stop)break;
  }
 };
 w.signals.on('CopperStock',on=>{if(on){coins.push(rounds());log('supply')}});
 try{
  if(name.startsWith('Copper')){
   course('entry');
   if(name.endsWith('wait')){
    until(()=>g.wound>0,300,'nest did not hit');
    until(()=>!g.wound,312,'recovery');
    assert(!p.dead&&g.hearts===g.maxHearts);
    until(()=>seen.length===2,90,'second action');
    assert(!p.dead&&!g.deaths);
   }else if(name.endsWith('dodge')||name.endsWith('cover')){
    const guard=w.entities.find(x=>x.part.type==='watch_nest');
    const cover=name.endsWith('cover');
    until(()=>cover?guard.lock>2:guard.last>0,190,'no tell or shot');
    step(31,'KeyD');step(73);
    assert.equal(!!guard.last,!cover,'cover should break the lock');
    assert(Math.abs(p.pos.x)>3,'sidestep');
    assert(!g.wound&&!seen.length);
   }else{
    for(let j=0;j<3;j++){
     step(2,'Slash');
     if(j<2)until(()=>e.clip(e.active)>0,94,'musket cycle');
    }
    assert.equal(rounds(),0);assert(!w.signals.get('CopperGate'));
    until(()=>g.wound,65,'shot');
    step(52);
    i.simulateKey('KeyA',true);
    until(()=>p.pos.x>-.9,73,'sidestep to the cache');
    i.simulateKey('KeyA',false);step(10);
    i.simulateKey('KeyW',true);
    until(()=>coins.length,136,'walk through knockback');
    i.simulateKey('KeyW',false);step(4);
    assert.equal(rounds(),2,'two single-round magazines');
    until(()=>rounds()===3,155,'cache refresh');
    assert.deepEqual(coins,[2,3]);
    assert(!p.dead&&!g.deaths);
   }
  }else if(name.endsWith('retry')){
   const willow=name.startsWith('Willow');
   course(willow?'Copper-end':'Willow-end');
   const checkpoint=willow?29.8:61.8,gear=e.active;
   assert(Math.abs(g.checkpoint.pos.z-checkpoint)<.1);
   until(()=>g.wound>0,360,'first injury');
   const at=c.time;
   until(()=>p.dead,330,'second injury');
   assert(c.time-at<g.recovery&&g.deaths===1);
   until(()=>!p.dead,160,'respawn');step(5);
   assert(Math.abs(p.pos.z-checkpoint)<.12);
   assert(!g.wound&&g.hearts===g.maxHearts&&c.firstPerson.active);
   assert.equal(e.active,gear);assert(w.signals.get('CopperGate'));
   if(!willow)assert(w.signals.get('WillowGate'));
  }else{
   course();
   assert(g.finished&&g.coins===27&&c.firstPerson.active&&!g.deaths);
   assert(!p.loadout._fam?.perfectClip,'timing bonus');
  }
  passed++;console.log('PASS',name,JSON.stringify({injury:seen.map(v=>+v.toFixed(2)),deaths:g.deaths,cache:coins,finish:g.finished}));
 }catch(err){
  console.log('FAIL',name,err.message.slice(0,145),JSON.stringify({at:watch(),events}));
 }finally{w.dispose()}
}
console.log('pressure',passed,'of',count);
if(passed<count)process.exitCode=1;
