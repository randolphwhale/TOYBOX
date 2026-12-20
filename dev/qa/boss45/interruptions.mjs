import assert from 'node:assert/strict';
import {gloomLive} from '../../../src/franchises/gloom/enemies_base.js';
import {live,num} from './drive.mjs';
import {run,finish} from './controlWorld.mjs';
const coach='gloom_headless_coachman',vesper='gloom_countess_vesper';
const king='frost_cornice_king',stag='frost_aurora_stag',glacier='frost_grandmother_glacier',chief='frost_chief_yodelmop';
for(const shape of ['moon','column']){
 await run(coach,shape,'interrupt pumpkins',({e,step,row,spawned})=>{
  e.setState('throw');step(20);
  row.visible=e.headMarks.filter(x=>x.ring.mesh.visible).length;
  e.stun(1.25);step(52);
  row.late=spawned.gloom_pumpkin_head?.length||0;
  assert.equal(row.visible,3);assert.equal(row.late,0);
  assert(e.headMarks.every(x=>!x.mark&&!x.ring.mesh.visible));
 });
 await run(vesper,shape,'delayed fan',({e,step,row,spawned})=>{
  e.setState('bolts');step(27);
  e.stun(1.5);step(124);
  row.cast=spawned.gloom_vesper_bolt;
  assert.equal(row.cast?.length,4);
  assert(row.cast[1]-row.cast[0]>=60);
  assert(row.cast.slice(1).every((x,i)=>x-row.cast[i]>=20),'bunched shots');
 });
 for(const action of ['off','death','despawn']){
  await run(vesper,shape,'court '+action,({e,step,w,foreign,row})=>{
   const other=foreign('gloom_bat');
   e.setState('bats');step(46);
   const own=e.court.slice();
   assert.equal(own.length,3);
   if(action==='off')e.setActive(false,{fx:false});
   if(action==='death')e.die('poof');
   if(action==='despawn')w.despawn(e);
   step(2);
   row.retained=live(other)&&gloomLive(w.ctx).has(other);
   row.left=own.filter(b=>live(b)||gloomLive(w.ctx).has(b)).length;
   assert(row.retained&&!row.left,'wrong bat ownership');
  });
 }
 await run(glacier,shape,'melt interruptions',({e,step,local,w,row})=>{
  const initial=e.hp;
  local(()=>e.onHit({kind:'shot',damage:12},w.ctx));
  assert.equal(e.hp,initial,'cold damage');
  e.setState('rain');step(39);
  const count=()=>e.marks.filter(x=>x.alive&&x.mesh.visible).length;
  row.early=count();assert.equal(row.early,6);
  const melt=i=>local(()=>e.heatJoint(e.jointWorld(e.joints[i]),e.perJoint));
  melt(0);
  assert(!e._rn&&e.state==='stagger','rain latch');
  e.setState('rain');step(39);row.recast=count();
  assert(row.recast>=6&&e._rn,'disabled next rain');
  e.setState('breath');step(57);
  assert(e.breath.visible&&e.gust.mesh.visible,'missing breath');
  melt(1);assert(!e.breath.visible&&!e.gust.mesh.visible,'breath outside cast');
  e.die('poof');row.late=count();assert.equal(row.late,0);
  assert(!w.entities.some(x=>x.owner===e&&x.isProjectile&&x.alive),'orphaned ice');
 });
 await run(chief,shape,'imp ownership',({e,step,w,foreign,row})=>{
  const other=foreign('frost_snowball_imp');
  e.setState('summon');step(52);
  const own=e.sky.adds.slice();assert.equal(own.length,2);
  w.despawn(e);step(2);
  row.retained=live(other);row.left=own.filter(live).length;
  assert(row.retained&&!row.left,'wrong imp ownership');
 });
 await run(king,shape,'recall crown',({e,step,local,w,row})=>{
  e.setState('crown');step(50);
  assert(e._cm?.visible&&!e.crown.visible,'missing crown flight');
  local(()=>e.onHit({kind:'fire',damage:1},w.ctx));
  row.mode=e.state;row.crown=e.crown.visible;
  assert(e.state==='slump'&&row.crown&&!e._cm.visible&&!e._cr,'orphaned crown');
 });
 for(const mode of ['full','gap','jump']){
  await run(king,shape,'avalanche '+mode,({e,step,local,face,row,input})=>{
   const wave=local(()=>{face();return e.wave(mode==='gap'?2:0,mode==='jump')});
   step(26);assert(!wave.hit&&wave.delay>0&&!row.hits.length,'harmful preview');
   step(22);
   if(mode==='jump')input.jump.pressed=input.jump.held=true;
   step(48);
   row.traveled=num(wave.d);row.contact=wave.hit;
   assert(row.traveled>8,'short advance');
   assert.equal(row.hits.length,mode==='full'?1:0);
   assert.equal(row.contact,mode==='full');
   e.setActive(false,{fx:false});assert(!wave.g.visible,'sleep leak');
  });
 }
 for(const mode of ['warning','beam','jump']){
  await run(stag,shape,'antler '+mode,({e,w,row,p,input,local,step,face})=>{
   if(mode==='jump'){input.jump.held=input.jump.pressed=true;step(15);assert(!p.grounded)}
   local(()=>{face();e.beam(1/60,mode==='warning'?.5:.8)});
   assert(e._beam.visible);
   assert.equal(row.hits.length,mode==='beam'?1:0);
   const strike=()=>local(()=>e.onHit({kind:'shot',damage:1},w.ctx));
   const start=e.hp;strike();row.covered=start-e.hp;
   e.setState('dazed');strike();row.exposed=start-e.hp;
   assert(row.covered===0&&row.exposed>0);
   e.setActive(false,{fx:false});assert(!e._beam.visible);
  });
 }
}
finish();
