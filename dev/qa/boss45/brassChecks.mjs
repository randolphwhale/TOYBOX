// Deliberate attacks and interrupts, separate from the input-only fights.
import assert from 'node:assert/strict';
import {createBeatClock} from '../../../src/audio/beat.js';
import {run,finish} from './controlWorld.mjs';
import {live,num,up} from './drive.mjs';
import {arenaPoint,surfaceLine} from '../../../src/parts/bossPath.js';
const cards='carni_madame_auguri',baton='carni_maestro_metronome';
const cavalry='carni_carousel_cavalry',master='carni_ringmaster_overwind';
const clock={before:w=>{w.ctx.beat=createBeatClock(w.ctx,{bpm:113})}};
const off=e=>e.setActive(false,{fx:false}),on=e=>e.setActive(true,{fx:false});
const attack=(kind,p)=>({kind,damage:9,from:p});
function once(row,expect){assert.equal(row.hits.length,expect?1:0,'hit count')}
for(const shape of ['moon','column']){
 for(const kind of ['star','crush','shell','explosion','pound']){
  await run(cards,shape,'hand cap '+kind,({e,p,row,step})=>{
   assert.equal(e.onHit(attack(kind,p)),false);
   e.setState('open');
   e.onHit(attack(kind,p));row.first=e.maxHp-e.hp;step(36);
   e.onHit(attack(kind,p));row.hand=e.maxHp-e.hp;
   assert.equal(row.first,2);assert.equal(row.hand,3);
   assert.equal(e.state,'recover');
  });
 }
 for(const side of ['left','right'])for(const how of ['inside','other side','high','outside']){
  await run(cards,shape,'half '+side+' '+how,({e,p,local,row})=>local(()=>{
   const yaw=e.homeYaw+(side==='left'?-1:1)*(how==='other side'?-1:1)*Math.PI/2;
   const r=how==='outside'?e.arena+1:5;
   p.pos.copy(surfaceLine(e,yaw,r,how==='high'?2:0).at(-1));
   const act=e.start(side,p);
   const attr=e.half.geometry.attributes.position;
   const middle=e.pos.clone().fromBufferAttribute(attr,(attr.count+20)/2|0);
   const axis=e.pos.clone().set(Math.sin(act.yaw),0,Math.cos(act.yaw));
   row.forward=num(middle.dot(axis));
   assert(row.forward>6&&e.half.visible);
   e.stepAct(act,1.08,p);assert(!row.hits.length);
   e.stepAct(act,.04,p);e.stepAct(act,.04,p);once(row,how==='inside');
   e.stepAct(act,.3,p);assert(!e.half.visible);
  }));
 }
 for(const id of ['hands','stars','orbs'])for(const high of [false,true]){
  await run(cards,shape,id+(high?' over':' on target'),({e,p,local,row})=>local(()=>{
   p.pos.copy(surfaceLine(e,e.homeYaw,5).at(-1));
   const a=e.start(id,p);
   if(id==='orbs'){
    e.stepAct(a,.51,p);assert.equal(e.orbs.filter(x=>x.on).length,5);
    if(high)p.pos.copy(surfaceLine(e,e.homeYaw,5,3).at(-1));
    for(let i=0;i<84;i++)e.updOrbs(1/120,p);
   }else{
    row.targets=a.marks.length;
    assert.equal(row.targets,id==='hands'?2:8);
    p.pos.copy(arenaPoint(e,a.marks[0],high?2.3:0));
    e.stepAct(a,id==='hands'?1.03:1.28,p);
    assert(!row.hits.length);e.stepAct(a,.05,p);assert(!e.marks[0].visible);
    if(id==='stars')assert(e.marks[1].visible);
   }
   once(row,!high);
   off(e);
   assert(!e.extras.some(m=>m.visible),'hidden strike');
  }));
 }
 for(const phase of [0,2]){
  await run(baton,shape,'green guard '+phase,({e,p,row,step,local})=>{
   if(phase){e.phase=phase;e.setTempo()}
   const g=e.gongs[1];
   local(()=>{
    const v=g.pos.clone().sub(e.pos);e.batonA=Math.atan2(-v.z,v.x);
    p.pos.copy(g.pos);e.strike(1,true);
    assert(e.guarded(p)&&e.cover.mesh.visible);
    row.size=e.guard.radius;
    e.batonCheck(p);once(row,false);
    p.pos.copy(e.pos);assert(!e.guarded(p));
    p.pos.copy(g.pos);
   });
   const duration=phase?2:1;
   step(Math.floor(60*duration*60/e.ctx.beat.bpm*.75));
   row.later=num(e.guard.radius);
   assert(phase?row.later>5:row.later===row.size);
   step(15);assert(!e.guard&&!e.cover.mesh.visible);
   local(()=>{
    p.pos.copy(g.pos);
    const v=g.pos.clone().sub(e.pos);e.batonA=Math.atan2(-v.z,v.x);
    e.batonCheck(p);once(row,true);
   });
  },clock);
 }
 for(const edge of ['action','attack','both']){
  await run(baton,shape,'one edge '+edge,({e,p,row,input,step})=>{
   p.pos.copy(e.gongs[1].obj.position);
   p.vel.copy(e.gongs[2].obj.position).sub(p.pos).setLength(8);
   for(let i=0;i<2;i++){
    input.action.pressed=edge!=='attack';input.attack.pressed=edge!=='action';step();
   }
   assert(e._pressCd>e.ctx.time,'no gong response');
   row.motion=p.state;assert(!p.isDiving);
  },clock);
 }
 await run(baton,shape,'two conductors',({w,e,row,foreign,step})=>{
  const second=foreign(baton);step(3);assert.equal(second.state,'fight');
  second.phase=1;second.setTempo();assert.equal(w.ctx.beat.bpm,132);
  off(e);assert.equal(w.ctx.beat.bpm,132);
  on(e);assert.equal(w.ctx.beat.bpm,96);
  w.despawn(e);assert.equal(w.ctx.beat.bpm,132);
  w.despawn(second);row.final=w.ctx.beat.bpm;assert.equal(row.final,113);
 },clock);
 for(const mode of ['off','remove','external']){
  await run(baton,shape,'tempo '+mode,({e,w,p,row,step})=>{
   const b=w.ctx.beat;assert.equal(b.bpm,96);step(129);
   const beat=b.beatsAt();
   assert.equal(e.onHit(attack('star',p)),false);
   e.setState('stunned');e.onHit(attack('star',p));
   row.hitBudget=e.maxHp-e.hp;assert.equal(row.hitBudget,2);
   assert.equal(b.bpm,132);assert.equal(b.beatsAt(),beat);
   step(20);assert(e.countingIn);assert(!e.rodMesh?.visible);
   if(mode==='external')b.setBpm(172);
   if(mode==='off'){
    off(e);assert.equal(b.bpm,113);assert(e.gongs.every(g=>!g.obj.visible));
    on(e);step(2);assert.equal(b.bpm,132);
    assert(e.gongs.every(g=>g.obj.visible));
   }
   w.despawn(e);row.bpm=b.bpm;
   assert.equal(row.bpm,mode==='external'?172:113);
  },clock);
 }
 for(const mode of ['bonk','hand','far']){
  await run(cavalry,shape,'wind '+mode,({w,e,p,step,local,input,row})=>{
   e.setState('exposed');e.w.disabled=false;step(2);
   const key=e.w.keyPos().clone(),axis=up(e);
   row.offset=num(e.w.proxy.pos.clone().sub(key).dot(axis));
   if(mode!=='far')p.pos.copy(key).addScaledVector(axis,-1.151);
   if(mode==='hand'){input.action.pressed=input.action.held=true;step()}
   else{input.attack.pressed=true;local(()=>e.w.step(1/120))}
   row.winds=e.windsDone;
   assert.equal(row.winds,mode==='far'?0:1);assert(Math.abs(row.offset+.4)<.016);
   off(e);assert(!e.w.canInteract());
  });
 }
 await run(cavalry,shape,'release and pause',({e,w,row,local,step})=>{
  const h=e.horses[0];assert(h.attached);
  local(()=>h.release());
  const axis=up(h);
  row.lift=num(h.body.vel.dot(axis));row.side=num(h.body.vel.clone().projectOnPlane(axis).length());
  off(e);step(40);row.active=e.horses.filter(x=>live(x)&&!x.inactive).length;
  on(e);step(2);assert(e.horses.every(x=>live(x)&&!x.inactive));
  w.despawn(e);step(2);row.left=e.horses.filter(live).length;
  assert(!row.active&&!row.left&&row.lift>5.93&&row.side<.1);
 });
 await run(cavalry,shape,'preview and dizzy cue',({e,w,step,row,local})=>{
  const preview=e.def.buildMesh(e.part,w.ctx.kit),steeds=[];
  preview.traverse(x=>{if(x.name==='steed')steeds.push(x)});
  row.editor=steeds.length;assert.equal(row.editor,4);
  assert(!e.object3D.getObjectByName('steed'),'doubled runtime horses');
  for(const h of steeds)assert(h.getObjectByName('horseEyes').position.z>.4);
  step(110);assert(e.nextHorse);
  row.slot=e.nextHorse.slot;
  assert(e.poles.every((pole,i)=>(pole.scale.x>1.2)===(i===row.slot)));
  step(67);const h=e.horses[row.slot];
  assert(!h.attached&&!e.poles[row.slot].visible&&h.track);
  h.setState('dizzy');step();assert(h.rig.dizzy.visible);
  h.setState('eye');step();assert(!h.rig.dizzy.visible);
  // Bound scene-space hops separately from the initial release.
  h.setState('charge');h.body.grounded=true;
  local(()=>h.onBeat());
  row.lift=num(h.body.vel.dot(up(h)));assert.equal(row.lift,7);
 });
 for(const where of ['near','behind','beyond']){
  await run(master,shape,'whip '+where,({e,p,local,row,step})=>{
   e.setState('whip');step(10);assert(e.whipCue.visible);
   row.segments=e.whipCue.count;assert.equal(row.segments,24);
   local(()=>{
    const at=e.yaw+(where==='behind'?Math.PI:0);
    p.pos.copy(surfaceLine(e,at,where==='beyond'?5.5:3).at(-1));
    const middle=e.whipArc[12].clone().sub(e.pos);
    row.middle=num(Math.atan2(middle.x,middle.z));
    assert(Math.cos(row.middle-e.yaw)>.99);
    e.strike(4.2,.5,1,2);once(row,where==='near');
   });
   off(e);assert(!e.whipCue.visible);
  });
 }
 await run(master,shape,'bomb warnings',({w,e,p,step,row})=>{
  e.setState('bombs');step(26);
  const entries=e.bombs.filter(x=>x.shot);
  row.live=entries.length;assert.equal(row.live,2);
  for(const x of entries){
   const point=x.mark.pos.clone();if(shape==='column')point.y=0;
   assert(x.ring.mesh.visible&&Math.abs(point.length()-16)<.06);
   assert(x.shot.alive!==false&&x.shot.owner===e);
  }
  const [theirs,ours]=entries.map(x=>x.shot);
  theirs.owner=p;assert(theirs.fromPlayer);
  off(e);step();
  row.kept=theirs.alive!==false;
  assert(row.kept&&ours.alive===false&&entries.every(x=>!x.ring.mesh.visible));
 });
 await run(master,shape,'clock rotation',({e,step,row})=>{
  const f=e.gravityFrame.orbit.field,axis=f.pos.clone().set(0,1,0);
  const start=e.ringSites[2].clone();
  f.yaw+=.18;step(2);
  const expected=start.clone().sub(f.pos).applyAxisAngle(axis,.18).add(f.pos);
  row.travel=num(expected.distanceTo(start));row.drift=num(expected.distanceTo(e.ringSites[2]));
  assert(row.travel>2&&row.drift<.05);
 });
 await run(master,shape,'clock pause',({e,p,step,w,row})=>{
  e.setState('call');step(56);const minions=e.minions.slice();
  off(e);step(32);
  row.count=minions.length;row.active=minions.filter(x=>live(x)&&!x.inactive).length;
  row.hand=e.hand.visible||e.clockRod?.visible||e.clockTrim?.visible;
  on(e);step(2);assert(minions.every(x=>live(x)&&!x.inactive));
  w.despawn(e);step(2);
  row.left=minions.filter(live).length;
  assert(row.count===2&&!row.active&&!row.hand&&!row.left);
 });
}
finish();
