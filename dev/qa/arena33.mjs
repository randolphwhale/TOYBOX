import {courses} from './trials33.mjs';
import {trials} from '../../src/parts/orbitTrials.js';
import {trialLevel} from '../../src/parts/orbitTrials.js';
import {createBeatClock} from '../../src/audio/beat.js';
import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import assert from 'node:assert/strict';
const {registry,THREE}=await engine();await registry.ensureAll();
const V=THREE.Vector3,up=new V(0,1,0);
// --legacy keeps the earlier piloting choices on the current courses.
const legacy=process.argv.includes('--legacy');
const filter=process.argv.slice(2).find(x=>!x.startsWith('--'));
const types=['dune_sphinx_of_riddles','carni_maestro_metronome','dune_sundial_sentinel','dune_dune_leviathan','carni_carousel_cavalry'];
for(const type of types.filter(t=>!filter||t.includes(filter)))for(const shape of ['moon','column']){
 const idx=trials.findIndex(t=>t[0]===type);
 const level=trials[idx][2]===shape?courses[idx]:trialLevel(type,shape);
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
   let aim=e;
   if(e.drained&&e.strandT<=0){
    const relay=w.entities.find(a=>a.part.type==='watch_relay'&&!e.drained.has(a.part.props.output));
    if(relay)aim=relay;
   }
   const horse=e.horses?.find(h=>h.state==='dizzy'&&!h.dead);
   if(horse)aim=horse;
   const target=w.gravity.aimPoint(aim,aim.body.height*.52,new V()).sub(w.camera.camera.position).normalize().applyQuaternion(p.gravityFrame.inv);
   const diff=Math.atan2(target.x,target.z)-cam.yaw;
   i.lookMouse={dx:-Math.atan2(Math.sin(diff),Math.cos(diff))/.0025,dy:(-Math.asin(target.y)-cam.pitch)/.0025};
   let jump=false,ring=false;
   if(e.horses){
    jump=e.horses.some(h=>!h.dead&&h.state==='charge'&&p.pos.distanceTo(h.pos)<2.9);
    if(e.state==='exposed'&&!e.w.over){i.attack.pressed=i.attack.held=n%20===0}
    if(horse&&p.pos.distanceTo(horse.pos)>5)walk(horse.pos);
    if(!legacy&&e.state==='exposed'){
     // Recover a line of sight to the hub after chasing the last horse.
     if(p.pos.distanceTo(e.pos)>6)walk(e.pos);
     if(e.bombs?.some(b=>b.shot&&b.mark.pos.distanceTo(p.pos)<b.radius+.85))i.move.x=i.move.x>0?1:-1;
    }
   }
   if(e.plateAngle){
    const dist=p.pos.distanceTo(e.pos);
    if(dist>6)walk(e.pos);
    jump=e.rings.list.some(a=>dist-a.r>1.2&&dist-a.r<2.15)||!!e.sweep&&e.sweep.t<.15||!!e.glare&&e.glare.t>.3&&e.glare.t<.55;
   }
   if(e.gongs?.length&&e.state==='fight'){
    const B=e.beatPos,sig=e.sig,bar=Math.floor(B/sig),beat=B-bar*sig;
    const idx=(bar+(beat>.34||e._struck?1:0))%4;
    const target=e.gongs[idx].obj.position;
    walk(target);
    if(legacy){if(beat<.28&&!e._struck&&target.distanceTo(p.pos)<1.9)i.action.pressed=true}
    else if(!e._struck&&(beat<.34||beat>sig-.19&&e.phase>0)&&target.distanceTo(p.pos)<1.95){
     if(e.phase===1)ring=true;
     else i.action.pressed=true;
    }
    const loc=p.pos.clone().sub(e.pos).applyQuaternion(e.gravityFrame.inv);
    const dot=Math.cos(e.batonA)*loc.x-Math.sin(e.batonA)*loc.z;
    jump=dot>loc.length()*(shape==='moon'?.62:.72)||e.ringR>=0&&Math.abs(loc.length()-e.ringR-3)<1.1;
    if(!legacy){
     const guard=e.guard&&e.guard.until>B&&e.guard.gong.obj.position.distanceTo(p.pos)<e.guard.radius;
     const reversal=e.phase===2&&beat>1.99&&beat<2.22;
     jump=!e.countingIn&&(reversal||jump&&!guard);
     if(w.game.hearts<3&&beat>.45&&beat<2.6){
      const supplies=w.entities.filter(x=>x.part.type==='watch_supplies'&&x.ready)
       .sort((a,b)=>a.pos.distanceTo(p.pos)-b.pos.distanceTo(p.pos))[0];
      if(supplies)walk(supplies.pos);
     }
    }
   }
   if(e.drained&&e.strandT>0&&p.pos.distanceTo(e.pos)>6)walk(e.pos);
   const measured=e.gongs&&!legacy;
   i.jump.pressed=jump&&p.grounded&&n>jumpEnd+(measured?38:10);
   if(i.jump.pressed)jumpEnd=n+(measured?(e.phase===2?16:12):19);
   i.jump.held=n<jumpEnd;
   if(e.plates&&e.state==='ask')walk(coord(e.plates[e.ans]));
   if(ring)i.attack.pressed=true;
   if(aim!==e||e.state==='stunned'||e.openT>0||e.strandT>0)i.attack.pressed=i.attack.held=n%8===0;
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
 if(!wins||!goal||!w.game.finished)process.exitCode=1
}
