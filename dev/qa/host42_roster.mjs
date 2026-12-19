// Every enemy, including spawned-only actors. The normal run captures on
// tick one. --warm lets native AI place the piece first. --csv FILE writes
// per-world evidence. This exercise intentionally inspects no saved games.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {engine,makeWorld,stubInput,setInput,seedRandom} from './lib.mjs';
import {formFor,protectedParts} from '../../src/play/Possession.js';
import {roster} from '../../src/play/borrowForms.js';
import {species} from '../../src/play/borrowSpecies.js';
import {attacks,movements} from '../../src/play/borrowTechniques.js';
import {signatures} from '../../src/play/signatures.js';

seedRandom(42);
const {registry}=await engine();await registry.ensureAll();
const args=process.argv.slice(2);
const warm=args.includes('--warm'),output=args.includes('--csv')?args[args.indexOf('--csv')+1]:null;
const filter=args.includes('--types')?new Set(args[args.indexOf('--types')+1].split(',')):null;
const all=registry.allDefs().filter(d=>d.category==='enemies'&&(!filter||filter.has(d.id)));
const part=(type,pos,props={},scale=[1,1,1])=>({type,id:type,pos,props,scale,yaw:0,rot:0});
const n=x=>Number(x.toFixed(3));
const finite=v=>v.toArray().every(Number.isFinite);
const fields='id label hidden type reason setup form movement attack signature stages activeView joints walk primary effect exit initialStep nativeFrames survived result'.split(' ');
const records=[],bad=[];
const unique=new Set();
assert.equal(new Set([...roster.keys(),...species.keys(),...Object.keys(signatures)]).size,roster.size,'authoring maps diverge');
for(const type of roster.keys()){
 const s=species.get(type);
 assert.ok(s&&attacks[s.attack]&&movements[s.movement],type+' profile');
 const seq=signatures[type]?.[0];assert.ok(seq&&!unique.has(seq),type+' signature');
 unique.add(seq);
}
for(const def of all){
 const type=def.id,r={id:type,label:def.label,hidden:!!def.hidden,type:'excluded'};
 const hatch=type==='cw_zoomer';
 let w;
 try{
  w=await makeWorld({name:'Borrowed body',version:1,settings:{killY:-80},
   ext:{view:{preset:'first',possession:true}},parts:[
    part('start',hatch?[2,.05,3]:[0,.05,0]),part('block',[0,-2,0],{},[40,2,40]),
    hatch?part('cw_zoom_hatch',[0,.05,1],{period:8,range:50}):part(type,[0,.05,3],type==='cloud_storm_petrel'?{flock:0}:{})
   ]});
  const ctx=w.ctx,i=stubInput(),b=w.borrow,p=w.player,fp=ctx.firstPerson;
  setInput(w,i);
  function tick(count=1,check){
   for(let j=0;j<count;j++){
    w.update(1/60);i.clearEdges();
    assert.ok(finite(p.pos)&&finite(p.vel),'player coordinate');
    check?.();
   }
  }
  // Inactive Zoomer slots are invisible. Use one launched by a hatch.
  if(hatch)tick(6);
  const e=w.entities.find(o=>hatch?o.part?.type===type&&o.object3D.visible:o.part?.id===type);
  const key=formFor(e);
  assert.equal(key,roster.get(type),'eligibility');
  if(!key){
   r.reason=protectedParts.get(type)||(!e?'no actor':e.isBoss?'boss':e.isPal||e.friendly?'ally':
    e.isProjectile?'projectile':!e.isEnemy?'controller or support':'protected');
   r.result='excluded';continue;
  }
  r.type='host';r.form=key;r.signature=signatures[type][0];
  if(warm)tick();
  r.setup=hatch?'hatch':warm?'after AI':'spawn';
  if(warm&&(type==='frost_geyser_marmot'||type==='stomp_manhole_mole')){
   // Wait for the visible part of the cycle. The slot starts underground.
   for(let n=0;n<300&&(e.object3D.visible===false||e.pos.y<0);n++)tick();
   r.setup='emerged';
  }
  if(warm&&e.pos.distanceTo(p.pos)>(e.body.radius||.4)+4.9){
   const at=e.pos.clone();at.z-=e.body.radius+1;
   p.teleport(at,0,true);r.setup='approach';
  }
  let updated=0,released=0,restored=false,seen='',active=0;
  const update=e.update;
  e.update=function(...a){updated++;return update.apply(this,a)};
  const dimensions=[e.body.radius,e.body.height];
  ctx.events.on('releasedHost',({entity,reason})=>{
   if(entity!==e)return;
   released++;r.exit=reason;restored=dimensions[0]===e.body.radius&&dimensions[1]===e.body.height;
  });
  i.crouch.held=i.action.pressed=true;tick();i.crouch.held=false;
  assert.ok(b.host===e,'capture');
  r.movement=b.mode;r.attack=b.skill;r.activeView=fp.hands?.kind;r.joints=b.limbs.length;
  assert.ok(fp.hands?.host===e&&fp.active,'first person');
  const check=()=>{
   assert.ok(b.host===e&&p.isHeldBy('borrow')&&fp.active&&fp.host===e,'lost host');
   assert.ok(finite(e.pos)&&finite(e.body.vel),'host coordinate');
   assert.ok(e.pos.distanceTo(p.pos)<.01,'hero tether');
   assert.ok(finite(e.object3D.quaternion)&&finite(e.object3D.scale)&&e.object3D.scale.y>0,'model transform');
   if(b.stage>active){
    seen+=b.op;active=b.stage;
    for(const a of b.limbs)assert.ok(finite(a.o.position)&&finite(a.o.quaternion)&&finite(a.o.scale),'joint '+a.type);
    for(const piece of fp.hands.parts)assert.ok(finite(piece.root.position)&&finite(piece.root.quaternion),'first person model');
   }
  };
  const start=e.pos.clone();
  i.move.z=1;tick(30,check);i.move.z=0;
  r.walk=n(Math.hypot(e.pos.x-start.x,e.pos.z-start.z));
  if(b.speed)assert.ok(r.walk>.12,'movement');
  else assert.ok(r.walk<.16,'base drift');
  i.aim.pressed=true;tick(115,check);r.stages=seen;
  assert.equal(seen,r.signature,'sequence');
  assert.equal(b.stage,-1,'sequence return');
  assert.equal(updated,0,'native AI ran during turn');
  const old=ctx.combat.fire,shots=[];
  ctx.combat.fire=function(id,...a){
   const shot=old.call(this,id,...a);if(shot)shots.push(id);return shot;
  };
  const primary=()=>{if(b.host)check()};
  i.attack.held=i.attack.pressed=true;tick(1,primary);
  if(b.attack.scope)tick(90,primary);
  i.attack.held=false;tick(1,primary);
  r.primary=b.startedAt>=0||b.focus>0;
  assert.ok(r.primary,'attack input');
  tick(100,primary);
  assert.ok(b.finishedAt>=0,'attack execution');
  r.effect=shots.join(' ')||b.attack.type;
  if(b.attack.type==='shot')assert.ok(shots.length>=b.attack.count,'missing projectile');
  if(key!=='bomb'){
   check();
   assert.equal(updated,0,'native AI resumed early');
   const before=e.pos.clone();
   i.action.pressed=true;tick();r.initialStep=n(e.pos.distanceTo(before));
   assert.ok(r.initialStep<=1,'exit jump');
  }
  assert.equal(released,1,'release events');
  assert.equal(r.exit,key==='bomb'?'burst':'exit','exit reason');
  assert.ok(!b.host&&!p.isHeldBy('borrow')&&restored,'release state');
  assert.ok(fp.active&&!fp.host&&!fp.hands,'camera return');
  if(key!=='bomb'){
   tick(80);
   assert.ok(updated>0,'AI did not resume');
   assert.ok(!b.host&&!e._borrowed,'stale turn');
  }
  r.nativeFrames=updated;r.survived=e.alive!==false&&!e.dead&&!e.dying;r.result='pass';
 }catch(err){
  r.result=err.message.split('\n')[0].slice(0,120);bad.push(type);
  console.log('FAIL',type,err.stack.slice(0,215));
 }finally{
  records.push(r);w?.dispose();
  if(records.length%100===0)console.log(records.length,'of',all.length);
 }
}
const hosts=records.filter(r=>r.type==='host');
console.log(JSON.stringify({
 variant:warm?'after AI':'spawn',worlds:records.length,excluded:records.filter(r=>r.result==='excluded').length,
 hosts:hosts.length,passed:hosts.filter(r=>r.result==='pass').length,visible:hosts.filter(r=>!r.hidden).length,
 motions:new Set(hosts.map(r=>r.movement)).size,primaries:new Set(hosts.map(r=>r.attack)).size,
 signatures:new Set(hosts.map(r=>r.stages)).size,assistedStarts:hosts.filter(r=>r.setup==='approach').length,
 hopOut:hosts.filter(r=>r.exit==='exit').length,burst:hosts.filter(r=>r.exit==='burst').length,
 otherDeaths:hosts.filter(r=>r.survived===false&&r.exit!=='burst').map(r=>r.id),
 maxStep:Math.max(0,...hosts.map(r=>r.initialStep||0)),
 errors:bad.length
}));
if(output){
 const escape=s=>s==null?'':/[",\n]/.test(String(s))?'"'+String(s).replaceAll('"','""')+'"':String(s);
 writeFileSync(output,[fields.join(','),...records.map(r=>fields.map(k=>escape(r[k])).join(','))].join('\n')+'\n');
}
if(bad.length)process.exitCode=1;
