import {courses} from './trials33.mjs';
import {trialLevel} from '../../src/parts/orbitTrials.js';
import {createBeatClock} from '../../src/audio/beat.js';
import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import assert from 'node:assert/strict';
const {registry,THREE}=await engine();await registry.ensureAll();
const V=THREE.Vector3,up=new V(0,1,0);
// --legacy replays the earlier input policy against today's mechanics.
const legacy=process.argv.includes('--legacy'),missed=[];
const type='carni_ringmaster_overwind';
for(const shape of ['moon','column']){
 const level=shape==='column'?courses.find(l=>l.parts.some(p=>p.type===type)):trialLevel(type,shape);
 const w=await makeWorld(level);
 w.ctx.beat??=createBeatClock(w.ctx);
 const p=w.player,i=stubInput();setInput(w,i);const e=w.entities.find(x=>x.part.type===type),cam=w.ctx.firstPerson;
 const phases=new Set(),states=new Set();
 let last='',wins=false,jumpEnd=0;
 const coord=o=>o.getWorldPosition(new V());
 function walk(dest){
  const rel=dest.clone().sub(p.pos).applyQuaternion(p.gravityFrame.inv),len=Math.hypot(rel.x,rel.z);
  const s=Math.sin(cam.yaw),c=Math.cos(cam.yaw),f=Math.min(1,Math.max(0,(len-.18)*1.3))/(len||1);
  i.move.x=(-c*rel.x+s*rel.z)*f;i.move.z=(s*rel.x+c*rel.z)*f;
 }
 for(let n=0;n<5500&&!p.dead;n++){
  i.attack.pressed=i.attack.held=i.action.pressed=false;i.move.x=i.move.z=0;
  if(cam.active&&p.gravityFrame){
   const guest=!legacy&&e.state!=='rundown'&&e.minions.find(x=>x.alive!==false&&!x.dead&&!x.dying&&!x.inactive&&x.pos.distanceTo(p.pos)<14);
   let aim=guest||e;
   const target=w.gravity.aimPoint(aim,aim.body.height*.52,new V()).sub(w.camera.camera.position).normalize().applyQuaternion(p.gravityFrame.inv);
   const diff=Math.atan2(target.x,target.z)-cam.yaw;
   i.lookMouse={dx:-Math.atan2(Math.sin(diff),Math.cos(diff))/.0025,dy:(-Math.asin(target.y)-cam.pitch)/.0025};
   const feet=p.pos.clone().sub(e.ringSites?.[2]||e.pos).applyQuaternion(e.stageQ?.clone().invert()||e.gravityFrame.inv);
   const angle=Math.atan2(-feet.z,feet.x);
   const gap=Math.atan2(Math.sin(angle-e.handA),Math.cos(angle-e.handA));
   let jump=feet.length()>1.1 && gap>0 && gap<.22+[.55,.8,1.1][e.phase]*.22;
   if(e.state==='whip'&&e.stateT>.34&&e.stateT<.6)jump=true;
   const heal=!legacy&&w.game.hearts<2&&w.entities.filter(s=>s.part.type==='watch_supplies'&&s.ready)
    .sort((a,b)=>p.pos.distanceTo(a.pos)-p.pos.distanceTo(b.pos))[0];
   if(heal)walk(heal.pos);
   else if(e.state==='rundown'||e.state==='hop'){if(p.pos.distanceTo(e.pos)>4)walk(e.pos)}
   else {const supply=w.entities.filter(s=>s.part.type==='watch_supplies'&&s.ready).sort((a,b)=>a.pos.distanceTo(p.pos)-b.pos.distanceTo(p.pos))[0];if(supply&&w.game.hearts<3)walk(supply.pos);else if(p.pos.distanceTo(e.pos)>7)walk(e.pos)}
   if(!legacy){
    if(e.state==='dash'&&e.stateT>.54&&e.stateT<.96&&p.pos.distanceTo(e.pos)<6)jump=true;
    if(e.bombs?.some(b=>b.shot&&b.mark.pos.distanceTo(p.pos)<b.radius+.85))i.move.x=i.move.x>0?1:-1;
   }
   i.jump.pressed=jump&&p.grounded&&n>jumpEnd+8;if(i.jump.pressed)jumpEnd=n+18;i.jump.held=n<jumpEnd;
   if(e.state==='rundown'||guest)i.attack.pressed=i.attack.held=n%7===0;
  }
  w.update(1/60);i.clearEdges();
  const key=[e.state,e.phase,e.stage,e.hp,e.rung,e.ans,e.onPlate].join('/');
  if(key!==last||n%300===0){console.log(shape,type,n,key,p.pos.toArray().map(x=>+x.toFixed(2)),w.game.hearts);last=key}
  phases.add(e.phase??e.stage??e.asked);states.add(e.state);
  if(e.hp<=0&&(e.dead||e.dying||e.alive===false)){wins=true;break}
 }
 const goal=w.entities.find(a=>a.part.type==='goal_star')||w._spawnQ.find(a=>a.part.type==='goal_star');
 if(wins&&goal){
  for(let j=0;j<400&&!w.game.finished&&!p.dead;j++){
   i.attack.pressed=i.attack.held=i.jump.held=i.jump.pressed=false;
   if(j%80===42&&p.pos.distanceTo(goal.pos)<3){i.jump.held=i.jump.pressed=true}
   i.lookMouse={dx:0,dy:0};walk(goal.pos);w.update(1/60);i.clearEdges();
  }
  console.log('goal',shape,type,w.game.finished,goal.pos.toArray(),p.pos.toArray());
 }
 console.log(wins?'win':'open',shape,type,e.hp,...phases,[...states].join(','),w.signals.get('victory'));w.dispose();
 if(![0,1,2].every(x=>phases.has(x)))missed.push(shape);
 if(!wins||!goal||!w.game.finished)process.exitCode=1
}
assert.deepEqual(missed,[],'Incomplete phases on '+missed.join(', '));
