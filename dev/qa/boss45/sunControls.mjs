import assert from 'node:assert/strict';
import {run,finish} from './controlWorld.mjs';
import {num,up,local as relative,live} from './drive.mjs';
const {floorDistance}=await import('../../../src/parts/bossPath.js');
const {setEclipse}=await import('../../../src/franchises/dune/common.js');
const {BeamDraw,traceBeams}=await import('../../../src/franchises/dune/beams.js');
const {materialRotation}=await import('../../../src/play/materialMark.js');
const {sunDir}=await import('../../../src/franchises/dune/sun.js');

const king='dune_pharaoh_solstice',sphinx='dune_sphinx_of_riddles',dial='dune_sundial_sentinel',worm='dune_dune_leviathan';
const off=e=>e.setActive(false,{fx:false});
const idleDial=e=>{e.angles=[0];e.glyphSite=null;e.openT=0;e.cd=90;e.cancelAttacks()};
function jump(input){input.jump.pressed=input.jump.held=true}
for(const shape of ['moon','column']){
 for(const mode of ['grounded','jump']){
  await run(sphinx,shape,'roar '+mode,({e,p,step,w,row,input})=>{
   e.setState('punish');
   step(18);assert(e.roarCue.mesh.visible);
   if(mode==='jump')jump(input);
   step(19);
   const n=up(p);
   row.vertical=num(p.vel.dot(n));row.outward=num(p.vel.clone().projectOnPlane(n).length());
   assert.equal(row.hits.length,mode==='jump'?0:1);
   if(mode==='grounded')assert(row.vertical>7.9&&row.outward>11.3,'sideways launch');
   assert(!e.roarCue.mesh.visible);off(e);step();
   assert(!w.entities.some(x=>x.owner===e&&x.isProjectile&&x.alive));
  });
 }
 await run(sphinx,shape,'far side roar',({p,e,step,local,row})=>{
  // Follow the shell in small increments to keep the support normal
  // settled. A single teleport also exercises transfer smoothing instead.
  for(let i=1;i<=40;i++){
   const angle=.43+(Math.PI-.43)*i/40;
   p.pos.set(Math.cos(angle)*16.02,0,Math.sin(angle)*16.02);
   p.vel.set(0,0,0);step();
  }
  e.setState('punish');step(37);
  row.range=local(()=>num(floorDistance(e,p.pos)));
  assert(!row.hits.length&&row.range>45&&row.range<55);
 });
 for(const mode of ['unarmed','away','face']){
  await run(king,shape,'beam '+mode,({e,p,local,w,row})=>{
   const caster=e.pos.clone().addScaledVector(up(e),2);
   const aim=relative(p,e.pos.clone().sub(p.pos));
   if(mode!=='unarmed'){
    p._duneMirror=1;
    p.loadout.faceLock=Math.atan2(aim.x,aim.z)+(mode==='away'?Math.PI:0);
   }
   const draw=new BeamDraw(w.ctx);
   try{
    local(()=>{
     const from=e.pos.clone();from.y+=2;
     const dir=w.gravity.aimPoint(p,.9,p.pos.clone()).sub(from).normalize();
     draw.begin();traceBeams(w.ctx,e,from,dir,'gold',1,draw,{scorch:true});draw.end();
    });
    row.origin=num(draw.segs[0].core.getWorldPosition(e.pos.clone()).distanceTo(caster));
    row.rays=draw.n;row.broken=!e.shield;
    assert(row.origin<.02);
    assert.equal(row.rays,mode==='unarmed'?1:2);
    assert.equal(row.broken,mode==='face');
    assert.equal(row.hits.length,mode==='unarmed'?1:0);
   }finally{draw.dispose()}
  });
 }
 for(const mode of ['active','hidden']){
  await run(king,shape,'intervening dancer '+mode,({e,p,local,w,row})=>{
   const from=e.pos.clone().addScaledVector(up(e),2);
   const end=w.gravity.aimPoint(p,.9,p.pos.clone());
   const at=from.clone().lerp(end,.5);
   const actor=w.ctx.spawn('dune_bandage_dancer',{pos:at.clone().sub(up(e)).toArray()});
   actor.pos.copy(at).addScaledVector(up(actor),-actor.body.height*.5);
   if(mode==='hidden')off(actor);
   const hp=actor.hp;
   const draw=new BeamDraw(w.ctx);
   try{
    local(()=>{
     const origin=e.pos.clone();origin.y+=2;
     const dir=w.gravity.aimPoint(p,.9,p.pos.clone()).sub(origin).normalize();
     draw.begin();traceBeams(w.ctx,e,origin,dir,'gold',1,draw,{scorch:true});draw.end();
    });
    row.dancer=hp-actor.hp;
    assert.equal(row.dancer>0,mode==='active');
    assert.equal(row.hits.length,mode==='hidden'?1:0);
   }finally{draw.dispose()}
  });
 }
 await run(king,shape,'eclipse recast',({e,w,local,step,row})=>{
  const dark=()=>w.ctx._duneEclipse.src.has(e);
  const lamp={};setEclipse(w.ctx,lamp,true);
  e.setState('eclipse');step(8);assert(dark());
  local(()=>e.onHit({element:'light'}));assert(!dark()&&!e._ecl&&w.ctx._duneEclipse.on);
  setEclipse(w.ctx,lamp,false);
  e.shield=true;e.setState('eclipse');step(8);assert(dark());
  off(e);step();row.dark=w.ctx._duneEclipse.on;assert(!row.dark);
 });
 await run(king,shape,'interrupted flares',({e,local,step,spawned,row})=>{
  e.setState('flares');step(40);local(()=>e.onHit({element:'light'}));
  assert(!e._fired);
  e.shield=true;e.setState('flares');step(40);
  row.count=spawned.dune_sun_spark.length;assert.equal(row.count,14);
 });
 await run(king,shape,'dismiss dancers',({e,w,step,row,foreign})=>{
  const other=foreign('dune_bandage_dancer');
  e.setState('summon');step(43);
  const own=e.adds.slice();assert.equal(own.length,3);
  off(e);step(2);row.retained=live(other);row.left=own.filter(live).length;
  assert(row.retained&&!row.left);
  assert(!w.entities.some(x=>x.owner===e&&x.isProjectile&&x.alive));
 });
 for(const held of [false,true]){
  await run(dial,shape,'head rebound '+(held?'held':'released'),({e,p,w,input,step,row})=>{
   idleDial(e);e.openT=4;
   p.pos.copy(e.pos).addScaledVector(up(e),6.12);
   p.vel.set(0,0,0);p.grounded=p.body.grounded=false;step();
   const height=p.gravityFrame.orbit.d;
   assert(height>6&&height<6.3,'not on the crown');
   p._lastInput.jump.held=input.jump.held=held;
   w.gravity.run(p,()=>e.onStomp(p));
   row.velocity=num(p.vel.dot(up(p)));row.height=num(height);
   assert(held?row.velocity>=16:row.velocity<14);
   if(!held){
    input.move.x=1;
    let peak=height;
    for(let n=0;n<60;n++){step();assert(p.gravityFrame?.orbit,'rebound lost field');peak=Math.max(peak,p.gravityFrame.orbit.d)}
    row.peak=num(peak);assert(peak<11.95);
   }
  });
 }
 for(const move of ['stomp','sweep','glare']){
  for(const mode of ['grounded','jump','interrupt']){
   await run(dial,shape,move+' '+mode,({e,p,w,step,local,row,input})=>{
    idleDial(e);e.mi=['stomp','sweep','glare'].indexOf(move);e.cd=0;
    step(10);assert(e._sunCast?.timeline?.phase==='windup');
    assert.equal(e.casting,move);assert(!row.hits.length);
    if(mode==='interrupt'){
     const d=sunDir(w.ctx);
     e.angles=[Math.atan2(-d.x,-d.z)];e.glyphSite=null;
     step(1);assert(e.openT>0);step(145);
     assert(!e._sunCast&&!e.rings.list.length&&!e.extraRings.length&&!e.sweep&&!e.glare&&!e.armSwing);
     assert(!e._beam.visible&&e.blades.every(x=>!x.visible));
    }else{
     for(let i=0;i<155;i++){
      const d=e.pos.distanceTo(p.pos);
      if(mode==='jump'&&p.grounded&&(e.sweep&&e.sweep.t>.29&&e.sweep.t<.37||e.glare&&e.glare.t>.3&&e.glare.t<.41||e.rings.list.some(x=>d-x.r>.72&&d-x.r<1.45)))jump(input);
      step();
     }
    }
    assert.equal(row.hits.length,mode==='grounded'?1:0);
   },{prepare(level){level.settings.clock={start:15,speed:1}}});
  }
 }
 for(const mode of ['grounded','jump','interrupt']){
  await run(worm,shape,'spout '+mode,({e,w,step,input,row})=>{
   e.cd=0;e.lob=1;step(38);
   const traps=e.traps.slice();assert.equal(traps.length,2);
   const first=traps[0],at=first.ring.site.clone();
   step(16);row.drift=num(first.ring.site.distanceTo(at));assert(row.drift<.02&&first.ring.mesh.visible);
   if(mode==='interrupt')e.onSignal('A',true);
   step(12);
   if(mode==='jump')jump(input);
   step(40);
   assert.equal(row.hits.length,mode==='grounded'?1:0);
   assert(e.traps.length===0&&traps.every(t=>!t.ring.mesh.visible),'stale site');
   if(mode==='interrupt')assert(e.strandT>0);
  });
 }
 await run(worm,shape,'turning sand',({e,step,row})=>{
  e.cd=0;e.lob=1;step(38);
  const {mark,ring}=e.traps[0],field=mark.field;
  const at=ring.site.clone(),local=()=>ring.site.clone().sub(field.pos).applyQuaternion(materialRotation(field).invert());
  const base=local();
  step(20);
  row.travel=num(at.distanceTo(ring.site));row.drift=num(base.distanceTo(local()));
  assert(row.travel>.5&&row.drift<.14&&ring.mesh.visible);
 },{prepare(level){
  const base=level.parts.find(x=>x.type==='gravity_planet'||x.type==='cylinder');
  base.props.$motion={kind:'spin',axis:'y',period:12,delay:.5};
 }});
 await run(worm,shape,'interrupt breach',({e,step,row})=>{
  e.cd=0;step(18);assert(e.biteRing.mesh.visible&&!e.breach);
  e.onSignal('A',true);step(151);
  assert(!e.breach&&!e._sunCast&&!e.biteRing.mesh.visible&&!e.rings.list.length&&e.strandT>0&&!row.hits.length);
 });
 await run(worm,shape,'queue distinct drains',({e,step,row})=>{
  for(const ch of ['B','B','A','C']){e.onSignal(ch,true);e.onSignal(ch,false)}
  row.states=[];
  for(let i=1;i<=3;i++){
   step(i===1?10:80);row.states.push([e.stage,e.drained.size,e.hp]);
   assert(e.stage===i&&e.strandT>0&&e.drained.size===3);
   if(i<3)e.onHit({kind:'shot'});
  }
 });
 await run(worm,shape,'repeated channel',({e,step,row})=>{
  e.onSignal('A',true);e.onSignal('A',false);step(12);
  assert(e.wound());step(80);
  row.unique=e.drains.length;assert.equal(e.drains.length,1);
  assert.equal(e.stage,1);assert(!e.strandT);
  step(170);row.retry=e.strandT>0;assert(row.retry&&e.stage===1);
 },{props:{drains:'A, A, A'}});
}
finish();
