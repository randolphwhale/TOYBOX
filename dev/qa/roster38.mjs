import {readFileSync} from 'node:fs';
import {trialLevel,trials} from '../../src/parts/orbitTrials.js';
import assert from 'node:assert/strict';
import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
const {registry,THREE}=await engine();await registry.ensureAll();
const V=THREE.Vector3;
const all=readFileSync(process.env.REVIEW||'docs/qa/release/build37/contact37.log','utf8').split(/\n/).filter(l=>l.startsWith('review ')).map(l=>({id:l.split(' ')[1]}));
let wins=0,fail=0;
for(const shape of [process.env.SHAPE||'moon'])for(const d of all){
 if(process.argv.length>2&&!process.argv.slice(2).includes(d.id))continue;
 const moon=shape==='moon',level=trialLevel('dune_pharaoh_solstice',shape);
 level.parts[3].type=d.id;
 level.parts[3].props={};
 level.name=d.id;
 let reward=({star_vanguard_walker:'big_coin',tide_brine_bess:'tide_token',gloom_headless_coachman:'gloom_token_capsule',champ_coach_klaxon:'champ_trophy',frost_chief_yodelmop:'frost_aurora_shard',frost_cornice_king:'frost_aurora_shard',fold_shredder_shogun:'fold_seal_stamp',fold_bookworm:'fold_seal_stamp',crumb_blender_baron:'crumb_golden_spoon',crumb_souffle_sultan:'crumb_golden_spoon'})[d.id]||'goal_star';
 const prism=!['fern_grumblejaw','star_vanguard_walker','tide_maelstrom_kraken','frost_cornice_king', 'frost_grandmother_glacier'].includes(d.id);
 if(!prism)level.parts[1].type='gear_star_rocket_pod';
 if(d.id==='frost_grandmother_glacier')level.parts[1].type='gear_frost_ember_lantern';
 if(d.id==='crumb_souffle_sultan')level.parts.push({...level.parts[3],type:'crumb_hob',id:'oven',pos:level.parts[3].pos.map(v=>v*.92)});
 if(d.id==='fold_great_unraveller'||d.id==='frost_cornice_king')level.ext.view.injury=false;
 if(d.id==='fold_great_unraveller')level.parts[3].props.arena=6;
 if(d.id.startsWith('crumb_')){
  level.ext.view.recovery=1;
  Object.assign(level.parts[2].props,moon?{reach:18,falloff:0}:{wrapReach:18,wrapPull:1.15});
  for(let n=0;n<6;n++){
   const a=n*Math.PI/3,x=3*Math.sin(a),z=3*Math.cos(a);
   const loc=new V(...level.parts[3].pos).add(new V(-.417*z,x,.909*z));
   if(moon)loc.setLength(16.3);else{const k=16.3/Math.hypot(loc.x,loc.z);loc.x*=k;loc.z*=k}
   level.parts.push({type:'heart',id:'extra'+n,pos:loc.toArray(),props:{},scale:[1,1,1],rot:0,yaw:0});
  }
 }
 if(trials.slice(20).some(([type])=>type===d.id)){
   Object.assign(level,trialLevel(d.id,shape));reward='goal_star';
 }
 const twin=d.id==='star_twin_tugs';
 let w;
 try{
 w=await makeWorld(level);
 const p=w.player,i=stubInput();setInput(w,i);const e=w.entities.find(x=>x.part.type===d.id),hp=e.hp,cam=w.ctx.firstPerson;
 const alive=t=>t&&t.alive!==false&&!t.dead&&!t.dying&&!(t.hp<=0);
 const period=Number(process.env.PERIOD||(250));const phases=new Set();let frames=0,peak=0;
 for(;frames<8100&&!p.dead&&(alive(e)||twin&&alive(e.partner));frames++){
  phases.add(e.form??e.trial??e.phase??e.stage??e.state);
  if(cam.active&&p.gravityFrame){
   const weak=twin&&!alive(e)?e.partner:[...(e.engines||[]),...(e.tentacles||[]),...(e.envs||[]),...(e.nodes||[]),...(e.gens||[]),...(e.mitts||[]).filter(m=>m.state==='rest')].filter(t=>t?.pos&&t.alive!==false&&!t.dead&&!t.dying).sort((a,b)=>a.pos.distanceToSquared(p.pos)-b.pos.distanceToSquared(p.pos))[0]||e;
   const target=w.gravity.aimPoint(weak,(weak.body?.height||1.6)*(weak===e&&e.pattern==='climb_giant'?.96:.52),new V()).sub(w.camera.camera.position).normalize().applyQuaternion(p.gravityFrame.inv);
   const diff=Math.atan2(target.x,target.z)-cam.yaw;
   i.lookMouse={dx:-Math.atan2(Math.sin(diff),Math.cos(diff))/.0025,dy:(-Math.asin(target.y)-cam.pitch)/.0025};
   
   {
   if(prism){i.attack.pressed=!i.attack.held;i.attack.held=true}
   else i.attack.pressed=i.attack.held=frames%12===1;
   i.move.x=frames%period<period/2?.68:-.68;
   const gap=p.pos.distanceTo(weak.pos);
   i.move.z=gap<4?-.75:gap>8?.75:0;}
   const hop=(frames+Number(process.env.OFF||0))%88;
   if(hop===45)i.jump.pressed=true;
   i.jump.held=hop>=45&&hop<58;
  }
  if(d.id.startsWith('crumb_')&&p.gravityFrame){
   const b=e.pos.clone(),baron=d.id==='crumb_blender_baron';
   const go=baron?e.st==='rest':e.shown>1.12;
   const offset=baron?go?1.75:5.8:go?0:3.2;
   b.add(new V(Math.sin(e.yaw)*offset,.1,Math.cos(e.yaw)*offset).applyQuaternion(e.gravityFrame.q));
   const rel=b.sub(p.pos).applyQuaternion(p.gravityFrame.inv),len=Math.hypot(rel.x,rel.z),sn=Math.sin(cam.yaw),cs=Math.cos(cam.yaw),f=Math.min(1,len*1.7)/(len||1);
   i.move.x=(-cs*rel.x+sn*rel.z)*f;i.move.z=(sn*rel.x+cs*rel.z)*f;
   i.attack.pressed=i.attack.held=false;
   i.jump.pressed=p.grounded&&(!baron||go||e.pulse>2);i.jump.held=go&&p.state!=="bounce"&&len>1.4;
   phases.add(e.st||e.tiers);
  }
  w.update(1/60);i.clearEdges();peak=Math.max(peak,e.pos.length());
  if(!Number.isFinite(e.pos.lengthSq()+p.pos.lengthSq()))throw Error('invalid transform');
 }
 const ok=!p.dead&&e.hp<=0&&(e.dead||e.dying||e.alive===false);
 console.log(ok?'win':'open',shape,d.id,hp,e.hp,frames,p.dead?'death':'alive',w.ctx.equipment.active,peak.toFixed(1),Array.from(phases).join('/'));
 if(twin){const both=ok&&!!e.partner&&e.partner.hp<=0&&!alive(e.partner);if(both)wins++;console.log('pair',shape,d.id,both,e.partner?.hp);continue}
 if(ok){

  let goal;
  for(let j=0;j<600&&!w.game.finished&&!p.dead;j++){
    goal??=w.entities.find(a=>a.part.type===reward);
    if(goal?.collected)break;
    i.attack.held=i.attack.pressed=i.jump.pressed=i.jump.held=false;
    i.move.x=i.move.z=0;i.lookMouse={dx:0,dy:0};
    if(goal&&p.gravityFrame){
      const rel=goal.pos.clone().sub(p.pos).applyQuaternion(p.gravityFrame.inv),len=Math.hypot(rel.x,rel.z);
      const s=Math.sin(cam.yaw),c=Math.cos(cam.yaw),f=Math.min(1,Math.max(0,(len-.18)*1.3))/(len||1);
      i.move.x=(-c*rel.x+s*rel.z)*f;i.move.z=(s*rel.x+c*rel.z)*f;
      if(j>120&&j%80===42&&(len<4||d.id==='realm_wyrm_emberjaw'))i.jump.held=i.jump.pressed=true;
    }
    w.update(1/60);i.clearEdges();
  }
  if(d.id==='champ_unbeaten_mascot')assert(phases.has('reflected'));
  const verified=reward==='goal_star'?!!(goal&&w.game.finished):!!goal?.collected;
  if(!verified)console.log('reason',d.id,p.dead,p.state,w.game.finished,goal?.alive,goal?.collected,goal?.pos.length(),p.pos.length());
  if(verified)wins++;
  console.log('pickup',shape,d.id,verified,reward,goal?.pos.toArray(),p.pos.toArray());
 }
 }catch(err){fail++;console.log('ERROR',d.id,err.message)}finally{w?.dispose()}
}
console.log('wins',wins,'errors',fail);assert.equal(fail,0);
assert.equal(wins,all.filter(d=>process.argv.length===2||process.argv.slice(2).includes(d.id)).length);
