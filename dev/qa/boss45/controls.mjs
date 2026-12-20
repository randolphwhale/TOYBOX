// Deliberate interventions. Directly issue a strike, cancel a phase or
// disable the boss in a live World. None of these are victory runs.
import assert from 'node:assert/strict';
import {engine,makeWorld,setInput,stubInput,seedRandom} from '../lib.mjs';
import {mission} from './levels.mjs';
import {num,world} from './drive.mjs';
import {arenaMark} from '../../../src/play/materialMark.js';
import {surfaceLine} from '../../../src/parts/bossPath.js';
const {registry,THREE:T}=await engine();await registry.ensureAll();
const only=process.argv.slice(2);
let failed=0,controls=0;
async function run(tag,shape,fn,{pace='normal',hz=60,radius=16,props={}}={}){
 if(only.length&&!only.includes(tag))return;
 controls++;
 const {level}=mission('boss_core',shape==='flat'?'moon':shape,{props});
 level.parts=level.parts.filter(x=>!['heart','watch_supplies'].includes(x.type));
 level.settings.combatPace=pace;
 const body=level.parts.find(x=>x.type==='boss_core');
 const start=level.parts.find(x=>x.type==='start');
 const field=level.parts.find(x=>['gravity_planet','cylinder'].includes(x.type));
 const gear=level.parts.find(x=>x.type.startsWith('gear_'));
 if(shape==='flat'){
  Object.assign(field,{type:'block',pos:[0,-1,0],scale:[36,1,36],props:{}});
  body.pos=[0,0,0];start.pos=gear.pos=[0,.1,6.8];
 }else{
  field.pos=[0,-radius,0];field.scale.fill(shape==='moon'?radius/8:radius);
  const a=6.8/radius;
  body.pos=[radius*Math.cos(a),0,radius*Math.sin(a)];
  start.pos=gear.pos=[radius+.1,0,0];
 }
 const restore=seedRandom(45),input=stubInput();
 const row={test:tag,shape,pace,hz,radius:shape==='flat'?null:radius};
 let w;
 try{
  w=await makeWorld(level);setInput(w,input);
  const e=w.entities.find(x=>x.part.type==='boss_core'),p=w.player;
  const hits=[];
  let frame=0;
  w.ctx.events.on('playerHurt',()=>hits.push(frame));
  const step=(n=1)=>{
   for(let i=0;i<n;i++){w.update(1/hz);input.clearEdges();frame++}
  };
  const local=fn=>w.gravity?w.gravity.run(e,fn,true):fn();
  step(Math.round(hz*.4));
  assert(e.awake&&p.grounded,'fixture');
  if(shape!=='flat')assert(p.gravityFrame?.orbit&&e.gravityFrame?.orbit,'missing field');
  await fn({w,p,e,input,row,hits,step,local,hz});
  row.hits=hits;
  row.issues=[];
 }catch(err){row.issues=[err.message];failed++;console.error(err.stack)}
 finally{w?.dispose();restore()}
 console.log(JSON.stringify(row));
}
for(const shape of ['flat','moon','column']){
 for(const hz of [30,60,120])for(const radius of shape==='flat'?[16]:[8,16,24]){
  await run('lob',shape,({w,e,p,row,step,local,hz})=>{
   const data=local(()=>{
    const away=Math.atan2(e.pos.x-p.pos.x,e.pos.z-p.pos.z);
    const at=surfaceLine(e,away,7.2).at(-1);
    const mark=arenaMark(e,at);
    const shot=e.lob(mark);
    return {shot,mark};
   });
   const {shot,mark}=data;
   row.speed=num(shot.body.vel.length());
   let frames=0;const hit=shot.impact;
   shot.impact=function(victim,point,...args){
    if(point){
     const at=w.gravity?.inFrame?world(this,point.clone()):point;
     row.gap=num(at.distanceTo(mark.pos));
     row.offset=at.clone().sub(mark.pos).toArray().map(num);
    }
    return hit.call(this,victim,point,...args);
   };
   while(shot.alive&&frames<2*hz){step();frames++}
   row.time=num(frames/hz);
   step();
   assert(!shot.alive&&e.impacts.length===0,'orphan warning');
   assert(row.gap<.25,'impact over 0.25m from indicated centre');
  },{hz,radius});
 }
 for(const pace of ['gentle','normal','sharp'])for(const hz of [30,60,120]){
  await run('beat',shape,({w,e,row,step,hz})=>{
   const prior=e.fan;
   e.fan=function(...args){
    row.time=num(w.ctx.time);
    row.error=num(Math.abs(w.ctx.time-Math.round(w.ctx.time*2)/2));
    return prior.apply(this,args);
   };
   for(let i=0;i<hz*6&&row.time==null;i++){
    step();
    if(e.T?.phase==='windup')row.wind=num(e.T.wind);
   }
   assert(row.wind>={gentle:1.399,normal:.999,sharp:.749}[pace],'short warning');
   assert(row.error<=.019,'off beat');
  },{hz,pace,props:{pattern:'conductor',modules:'bullet_fan'}});
 }
 for(const aim of ['straight','wide','jump']){
  await run('beam-'+aim,shape,({e,p,input,row,hits,step,local})=>{
   if(aim==='jump'){
    input.jump.pressed=input.jump.held=true;
    step(12);
    assert(!p.grounded,'did not jump');
   }
   local(()=>{
    const yaw=Math.atan2(p.pos.x-e.pos.x,p.pos.z-e.pos.z);
    e.beam(yaw+(aim==='wide'?1.5:0),0,.12,.75);
   });
   step();
   row.live=e.rays[0].visible;
   step(12);
   assert(row.live&&!e.rays[0].visible,'beam lifetime');
   assert.equal(hits.length,aim==='straight'?1:0,'beam contact');
  });
 }
 for(const jump of [false,true]){
  await run(jump?'jump-wave':'wave',shape,({e,p,input,row,hits,step,local})=>{
   local(()=>e.waveRing(1.4,9,9));
   step(18);
   if(jump)input.jump.pressed=input.jump.held=true;
   step(20);row.grounded=p.grounded;row.waveRadius=num(e.waves[0].r);
   step(18);
   assert(!e.fronts[0].visible,'wave lifetime');
   assert.equal(hits.length,jump?0:1,'wave contact');
  });
 }
 await run('sleep',shape,({e,row,w,step,local})=>{
  local(()=>e.module('charge_lane'));step(16);
  assert(e.lanes[0].mesh.visible,'no warning');
  e.setActive(false,{fx:false});
  step(96);
  assert(!e.charge&&!e.lanes[0].mesh.visible&&!e.cue,'committed while asleep');
  e.setActive(true,{fx:false});
  local(()=>{e.waveRing(1.3,9,9);e.beam(0,0,1,.8);e.warnAt(arenaMark(e,e.pos),1,1)});
  step(3);
  const visible=()=>[e.fronts[0],e.rays[0],e.boundaries[0].mesh].filter(x=>x.visible).length;
  row.before=visible();
  e.setActive(false,{fx:false});step(2);row.off=visible();
  e.setActive(true,{fx:false});step(2);row.on=visible();
  local(()=>{e.later(.2,()=>e.open('tired'));e.nextPhase()});
  step(24);
  row.pending=e.mods.length;row.after=visible();
  assert.deepEqual([row.before,row.off,row.on,row.pending,row.after,e.isOpen()],[3,0,3,0,0,false]);
 });
 await run('adds',shape,({e,row,step,local})=>{
  row.counts=[];
  for(const n of [3,4,5]){
   local(()=>e.summon('swarm',n,3));
   row.counts.push(e.adds.length);
   e.clearMinions(true);step();
  }
  local(()=>{for(let n=0;n<6;n++)e.summon('trickster',2,4)});
  step(2);
  row.cloneCount=e.adds.length;row.scale=num(e.adds[0].object3D.scale.x);
  assert.deepEqual(row.counts,[3,4,5]);
  assert.equal(row.cloneCount,6);
  assert.equal(row.scale,.9);
  row.copyHeight=num(e.adds[0].body.height);
  assert.equal(row.copyHeight,num(e.body.height*.9));
  assert(e.adds.every(x=>x._echo&&x.glowColor.getHex()===0x9449ff),'duplicate tell');
  assert(!e.noBlobShadow&&e.adds.every(x=>x.noBlobShadow),'duplicate contact shadows');
  for(const x of e.adds)x.object3D.traverse(m=>assert(!m.isMesh||!m.castShadow,'duplicate map shadows'));
 });
 await run('devices',shape,({e,w,row,step,local})=>{
  row.first=e.gens.length;
  for(const g of e.gens)g.die('poof');
  step(2);
  assert(e.isOpen(),'missing first opening');
  local(()=>e.nextPhase());step(2);
  row.second=e.gens.length;
  for(const g of e.gens)g.die('poof');
  step(60);row.early=e.isOpen();
  step(65);row.after=e.isOpen();
  assert.deepEqual([row.first,row.second,row.early,row.after],[3,4,false,true]);
 },{props:{pattern:'machine_tender'}});
 await run('repair',shape,({e,w,p,row,step,local})=>{
  const support=e.gens[0];
  // Isolate one healer and a known phase. Start just under the cap.
  for(const g of e.gens.slice(1))g.die('poof');
  e.hp=21;local(()=>e.nextPhase());
  const cast=()=>{
   const invoke=()=>support.attack(p,8,w.ctx);
   if(w.gravity)w.gravity.run(support,invoke,true);else invoke();
   assert(support.T?.phase==='windup','repair tell');
   step(52);
   support.T.cancel();
   return e.hp;
  };
  row.repairs=[cast(),cast()];
  assert.deepEqual(row.repairs,[22,22]);
 },{props:{hp:34,phases:3,pattern:'machine_tender'}});
 await run('shield',shape,({e,w,row,step,local})=>{
  const guard=()=>w.ctx.combat.defenceOf(e)?.guard||0;
  row.before=guard();
  local(()=>e.module('shield_orbit'));
  step(70);row.raised=guard();
  local(()=>e.nextPhase());step(5);row.after=guard();
  assert.deepEqual([row.before,row.raised,row.after],[0,3,0]);
 },{props:{pattern:'conductor',modules:'shield_orbit'}});
 for(const [name,module,hit] of [
  ['pull','suction_bite',{pull:6}],['launch','wind_push',{launch:6}],['ordinary','suction_bite',{}]
 ]){
  await run('tug-'+name,shape,({e,p,w,row,step,local})=>{
   local(()=>e.module(module));step(72);
   const before=e.hp,active=()=>Boolean(e.suck||e.wind);
   assert(active()&&!e.isOpen(),'no active force');
   local(()=>e.onHit({kind:'slash',damage:1,from:p,...hit},w.ctx));
   row.active=active();row.open=e.isOpen();row.loss=before-e.hp;
   assert.deepEqual([row.active,row.open,row.loss],name==='ordinary'?[true,false,1]:[false,true,2]);
  },{props:{pattern:'tug_of_war'}});
 }
 for(const [element,kind] of Object.entries({
  fire:'flame',ice:'ice',water:'puddle',shock:'charged',earth:'mud',shadow:'shade',light:'glow',wind:'updraft'
 })){
  await run('flood-'+element,shape,({e,w,p,row,step,local})=>{
   local(()=>e.module('surface_flood'));step(72);
   const E=w.ctx.elements,owned=()=>E.surfaces().filter(s=>s.from===e);
   row.created=owned().length;
   assert(row.created>0&&owned().every(s=>s.kind===kind),'wrong floor');
   const first=owned()[0];
   const cast=E.surface(first.pos.clone(),first.r,kind,12,{from:p,mark:first.mark});
   const placed=E.surface(first.pos.clone(),first.r,kind,20,{source:p,permanent:true,mark:first.mark});
   assert(cast!==first&&placed!==first,'merged across owners');
   e.ownSurface(cast);e.ownSurface(placed);
   e.die('poof');
   row.remain=owned().length;
   assert(row.remain===0&&E.surfaces().includes(cast)&&E.surfaces().includes(placed),'ownership leak');
  },{props:{pattern:'element_lock',lockElement:element}});
 }
 for(const action of ['sleep','death','remove']){
  await run('shots-'+action,shape,({e,w,p,row,step,local})=>{
   const [shot,rebound]=local(()=>[e.shoot('cb_foe_bolt',6,1),e.shoot('cb_foe_bolt',6,-1)]);
   assert(shot.alive&&rebound.alive,'missing bolts');
   // Change ownership, as a successful reflection does.
   rebound.owner=p;
   if(action==='sleep')e.setActive(false,{fx:false});
   if(action==='death')e.die('poof');
   if(action==='remove')w.despawn(e);
   row.shot=shot.alive;row.rebound=rebound.alive;
   assert.deepEqual([row.shot,row.rebound],[false,true]);
  });
 }
 for(const held of [false,true]){
  await run('bounce-'+(held?'held':'released'),shape,({e,w,p,row,input,step})=>{
   const f=p.gravityFrame;
   // An isolated high contact at five metres. Move the player for this
   // control only, then recompute the live field at that height.
   if(f){
    p.pos.addScaledVector(new T.Vector3(0,1,0).applyQuaternion(f.q),5);
    p.body.grounded=p.grounded=false;step();
   }else p.pos.y+=5;
   p._lastInput.jump.held=input.jump.held=held;
   p.vel.set(0,0,0);
   const act=()=>{
    row.nearLimit=num(e.stompRebound());
    e.onHit({kind:'stomp',from:p},w.ctx);
    row.velocity=num(p.vel.y);
   };
   if(p.gravityFrame)w.gravity.run(p,act);else act();
   if(shape==='column')assert(row.nearLimit<12,'unlimited shallow bounce');
   if(shape==='flat')assert.equal(row.nearLimit,13);
   if(held)assert.equal(row.velocity,p._t.stompBounceHeld,'held impulse');
   else assert.equal(row.velocity,row.nearLimit);
  },{props:{pattern:'climb_giant'}});
 }
 await run('guard',shape,({e,w,row,step,local})=>{
  const guard=()=>w.ctx.combat.defenceOf(e)?.guard||0;
  row.before=guard();local(()=>e.open('missed'));row.exposed=guard();
  step(275);row.after=guard();
  assert.deepEqual([row.before,row.exposed,row.after],[3,0,3]);
 });
}
assert(controls&&!failed,failed+' failed out of '+controls);
