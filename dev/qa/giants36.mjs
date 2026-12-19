import {courses} from './trials33.mjs';
import {trials,trialLevel} from '../../src/parts/orbitTrials.js';
import {createBeatClock} from '../../src/audio/beat.js';
import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import assert from 'node:assert/strict';
const {registry,THREE}=await engine();await registry.ensureAll();
const V=THREE.Vector3,up=new V(0,1,0);
const types=['meadow_boss_strawgantua','stomp_boss_mega_mungo','star_hollow_moon','stomp_boss_gridlock','volt_midnight_express'];
for(const type of process.argv.length>2?process.argv.slice(2):types)
for(const shape of ['moon','column']){
 const level=trials.find(t=>t[0]===type)[2]===shape?courses.find(l=>l.parts.some(p=>p.type===type)):trialLevel(type,shape);
 const w=await makeWorld(level);
 w.ctx.beat??=createBeatClock(w.ctx);
 const p=w.player,i=stubInput();setInput(w,i);const e=w.entities.find(x=>x.part.type===type),cam=w.ctx.firstPerson;
 const period=Number(process.env.PERIOD)||(type.endsWith('mungo')?120:190);
 const phases=new Set(),states=new Set();
 let skipped=false,recovered=false;let last='',wins=false,jumpEnd=0;
 const coord=o=>o.getWorldPosition(new V());
 function walk(dest){
  const rel=dest.clone().sub(p.pos).applyQuaternion(p.gravityFrame.inv),len=Math.hypot(rel.x,rel.z);
  const s=Math.sin(cam.yaw),c=Math.cos(cam.yaw),f=Math.min(1,Math.max(0,(len-.18)*1.3))/(len||1);
  i.move.x=(-c*rel.x+s*rel.z)*f;i.move.z=(s*rel.x+c*rel.z)*f;
 }
 for(let n=0;n<5500&&!p.dead;n++){
  i.attack.pressed=i.attack.held=i.action.pressed=false;i.move.x=i.move.z=0;
  if(cam.active&&p.gravityFrame){
   const live=(e.gens||[]).filter(a=>a.alive!==false&&!a.dead&&!a.dying);
   const aim=live.sort((a,b)=>p.pos.distanceTo(a.pos)-p.pos.distanceTo(b.pos))[0]||e;
   const target=w.gravity.aimPoint(aim,(aim.body?.height||1.5)*(aim===e&&e.pattern==='climb_giant'?.96:.52),new V()).sub(w.camera.camera.position).normalize().applyQuaternion(p.gravityFrame.inv);
   const diff=Math.atan2(target.x,target.z)-cam.yaw;
   i.lookMouse={dx:-Math.atan2(Math.sin(diff),Math.cos(diff))/.0025,dy:(-Math.asin(target.y)-cam.pitch)/.0025};
   i.attack.pressed=i.attack.held=n%11===1;
   if(process.env.SKIP_FIRST&&e.pattern==='machine_tender'){
    if(skipped&&e.gens.length)recovered=true;
    if(!recovered&&e.openT>0){skipped=true;i.attack.pressed=i.attack.held=false}
   }
   const gap=p.pos.distanceTo(aim.pos);
   i.move.x=n%period<period/2?.84:-.84;i.move.z=gap>9?.86:gap<5?-.8:0;
   if(gap>12)walk(aim.pos);
   const jump=n%88===40;
   i.jump.pressed=jump&&p.grounded;if(i.jump.pressed)jumpEnd=n+17;i.jump.held=n<jumpEnd;
  }
  w.update(1/60);i.clearEdges();
  const key=[e.state,e.phase,e.stage,e.hp,e.gens?.length,e.openT>0,e.modI].join('/');
  if(key!==last||n%300===0){console.log(shape,type,n,key,p.pos.toArray().map(x=>+x.toFixed(2)),w.game.hearts);last=key}
  phases.add(e.phase??e.stage??e.asked);states.add(e.state);
  if(e.hp<=0&&(e.dead||e.dying||e.alive===false)){wins=true;break}
 }
 if(process.env.SKIP_FIRST){assert(recovered);console.log('Recovered after missed opening',shape,type)}
 const goal=w.entities.find(a=>a.part.type==='goal_star')||w._spawnQ.find(a=>a.part.type==='goal_star');
 if(wins&&goal){
  for(let j=0;j<400&&!w.game.finished&&!p.dead;j++){
   i.attack.pressed=i.attack.held=i.jump.held=i.jump.pressed=false;
   if(j%80===42&&p.pos.distanceTo(goal.pos)<3){i.jump.held=i.jump.pressed=true}
   i.lookMouse={dx:0,dy:0};walk(goal.pos);w.update(1/60);i.clearEdges();
  }
  console.log('goal',shape,type,w.game.finished,goal.pos.toArray(),p.pos.toArray());
 }
 if(wins)for(let j=1;j<=e.phases;j++)assert(phases.has(j));
 console.log(wins?'win':'open',shape,type,e.hp,...phases,[...states].join(','),w.signals.get('victory'));w.dispose();

 if(!wins||!goal||!w.game.finished)process.exitCode=1
}
