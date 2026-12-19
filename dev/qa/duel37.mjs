import {courses} from './trials33.mjs';
import {trialLevel,trials} from '../../src/parts/orbitTrials.js';
import assert from 'node:assert/strict';
import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
const {registry,THREE}=await engine();await registry.ensureAll();
const V=THREE.Vector3;
const all=trials.slice(11,20).map(([id,,shape])=>({id,shape}));
let wins=0,fail=0;
for(const shape of ['moon','column'])for(const d of all){
 if(process.argv.length>2&&!process.argv.slice(2).includes(d.id))continue;
 const moon=shape==='moon',level=d.shape===shape?courses.find(l=>l.parts.some(p=>p.type===d.id)):trialLevel(d.id,shape);
 const tower=d.id==='volt_overlord_mainframe',prism=tower||d.id==='dune_pharaoh_solstice';
 let w;
 try{
 w=await makeWorld(level);
 const p=w.player,i=stubInput();setInput(w,i);const e=w.entities.find(x=>x.part.type===d.id),hp=e.hp,cam=w.ctx.firstPerson;
 const alive=t=>t&&t.alive!==false&&!t.dead&&!t.dying&&!(t.hp<=0);
 const period=Number(process.env.PERIOD||(d.id==='stomp_titan_bot_five'?275:250));const phases=new Set();let frames=0,peak=0;
 for(;frames<7200&&!p.dead&&(alive(e));frames++){
  phases.add(e.trial??e.phase??e.stage??e.state);
  if(cam.active&&p.gravityFrame){
   const weak=[...(e.engines||[]),...(e.envs||[]),...(e.nodes||[]),...(e.gens||[]),...(e.mitts||[]).filter(m=>m.state==='rest')].filter(t=>t?.pos&&t.alive!==false&&!t.dead&&!t.dying).sort((a,b)=>a.pos.distanceToSquared(p.pos)-b.pos.distanceToSquared(p.pos))[0]||e;
   const target=w.gravity.aimPoint(weak,(weak.body?.height||1.6)*(weak===e&&e.pattern==='climb_giant'?.96:.52),new V()).sub(w.camera.camera.position).normalize().applyQuaternion(p.gravityFrame.inv);
   const diff=Math.atan2(target.x,target.z)-cam.yaw;
   i.lookMouse={dx:-Math.atan2(Math.sin(diff),Math.cos(diff))/.0025,dy:(-Math.asin(target.y)-cam.pitch)/.0025};
   
   {
   if(prism){i.attack.pressed=!i.attack.held;i.attack.held=true}
   else i.attack.pressed=i.attack.held=frames%12===1;
   i.move.x=tower?Number(process.env.RUN||.68):frames%period<period/2?.68:-.68;
   const gap=p.pos.distanceTo(weak.pos);
   i.move.z=gap<4?-.75:gap>8?.75:0;}
   const hop=frames%88;
   if(hop===45)i.jump.pressed=true;
   i.jump.held=hop>=45&&hop<58;
  }
  if(e.mitts&&frames%600===0)console.log('chef',frames,e.state,e.hp,e.mitts.map(m=>m.state+'/'+m.hp));
  if(d.id==='champ_unbeaten_mascot'&&cam.active){
   const orb=w.entities.find(t=>t._bossOrb===e&&!t.fromPlayer&&!t.dead);
   const gap=p.pos.distanceTo(e.pos);
   i.jump.held=i.jump.pressed=false;
   i.move.z=gap>(e.openT>0?1.8:4)?.8:gap<1.25?-.5:0;i.move.x=0;
   i.attack.pressed=i.attack.held=e.openT>0?frames%12===0:!!orb&&p.pos.distanceTo(orb.pos)<Number(process.env.SWING||3.1);
   if(e.openT>0)phases.add('reflected');
  }
  if(e.trial<2&&cam.active&&p.gravityFrame){
   i.attack.pressed=i.attack.held=i.jump.pressed=i.jump.held=false;
   i.move.x=i.move.z=0;i.lookMouse={dx:0,dy:0};
   const marker=e.trial===0?e.markers[e.next]:e.markers.find(a=>!a.lit);
   if(marker){
    const rel=marker.pos.clone().sub(p.pos).applyQuaternion(p.gravityFrame.inv);
    const s=Math.sin(cam.yaw),c=Math.cos(cam.yaw),len=Math.hypot(rel.x,rel.z),f=Math.min(1,Math.max(0,len*1.4))/(len||1);
    i.move.x=(-c*rel.x+s*rel.z)*f;i.move.z=(s*rel.x+c*rel.z)*f;
    if(!e.trial&&len<2.6&&p.grounded)i.jump.pressed=i.jump.held=true;
   }
   if(frames%300===0)console.log('exam',shape,frames,e.state,e.trial,e.next,e.markers.map(m=>+m.lit),p.pos.toArray());
  }
  w.update(1/60);i.clearEdges();peak=Math.max(peak,e.pos.length());
  if(!Number.isFinite(e.pos.lengthSq()+p.pos.lengthSq()))throw Error('invalid transform');
 }
 const ok=!p.dead&&e.hp<=0&&(e.dead||e.dying||e.alive===false);
 console.log(ok?'win':'open',shape,d.id,hp,e.hp,frames,p.dead?'death':'alive',w.ctx.equipment.active,peak.toFixed(1),Array.from(phases).join('/'));
 if(ok){

  let goal;
  for(let j=0;j<600&&!w.game.finished&&!p.dead;j++){
    goal??=w.entities.find(a=>a.part.type===('goal_star'));
    if(goal?.collected)break;
    i.attack.held=i.attack.pressed=i.jump.pressed=i.jump.held=false;
    i.move.x=i.move.z=0;i.lookMouse={dx:0,dy:0};
    if(goal&&p.gravityFrame){
      const rel=goal.pos.clone().sub(p.pos).applyQuaternion(p.gravityFrame.inv),len=Math.hypot(rel.x,rel.z);
      const s=Math.sin(cam.yaw),c=Math.cos(cam.yaw),f=Math.min(1,Math.max(0,(len-.18)*1.3))/(len||1);
      i.move.x=(-c*rel.x+s*rel.z)*f;i.move.z=(s*rel.x+c*rel.z)*f;
      if(j%80===42&&(len<4||d.id==='realm_wyrm_emberjaw'))i.jump.held=i.jump.pressed=true;
    }
    w.update(1/60);i.clearEdges();
  }
  if(d.id==='champ_unbeaten_mascot')assert(phases.has('reflected'));
  if(goal&&w.game.finished)wins++;
  console.log('goal',shape,d.id,!!(goal&&w.game.finished),goal?.pos.toArray(),p.pos.toArray());
 }
 }catch(err){fail++;console.log('ERROR',d.id,err.message)}finally{w?.dispose()}
}
console.log('wins',wins,'errors',fail);if(fail)process.exitCode=1;

assert.equal(wins,2*all.filter(d=>process.argv.length===2||process.argv.slice(2).includes(d.id)).length);
