import {readFileSync} from 'node:fs';
const records=readFileSync('docs/qa/release/build35/boss-matrix.md','utf8').split('\n').filter(l=>l.includes(' Won ')).map(l=>l.split('|').map(x=>x.trim()));
import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
const {registry,THREE}=await engine();await registry.ensureAll();
const V=THREE.Vector3;
const part=(type,pos,props={},scale=[1,1,1])=>({type,id:type,pos,props,scale,yaw:0,rot:0});
const all=registry.allDefs().filter(d=>d.boss||d.id==='enemy_boss'||d.id==='boss_core'||d.id==='enemy_golem');
let wins=0,fail=0;
for(const shape of ['moon','column'])for(const d of all){
 if(process.argv.length>2&&!process.argv.slice(2).includes(d.id))continue;
 const moon=shape==='moon',row=records.find(r=>r[1]===d.id&&r[2]===(moon?'Sphere':'Cylinder'));
 if(!row)continue;
 const weapon=row.indexOf('Won')-3,close=weapon===2,r=16,a=close?.26:.42;
 const at=[r+.1,0,0],pos=[r*Math.cos(a),0,r*Math.sin(a)];
 const parts=[part('start',at),part(['gear_gallery_carbine','gear_gallery_six','gear_gallery_pump'][weapon],at),moon?part('gravity_planet',[0,-r,0],{enemies:true},[2,2,2]):part('cylinder',[0,-16,0],{wrapGravity:true,wrapEnemies:true},[16,16,16]),part(d.id,pos,d.id==='enemy_golem'?{drop:'goal_star'}:{dropStar:true,loot:'goal_star'})];
 let w;
 try{
 w=await makeWorld({name:'Bridge duel',version:1,settings:{killY:-60},ext:{view:{preset:'first'}},parts});
 const p=w.player,i=stubInput();setInput(w,i);const e=w.entities.find(x=>x.part.type===d.id),hp=e.hp,cam=w.ctx.firstPerson;
 const reward={volt_mecha_bouncer:'volt_token',realm_ser_cinder:'realm_token',crumb_fridge_yeti:'crumb_golden_spoon',gulch_boiler_twins:'gulch_token'}[d.id];
 const twins=d.id==='gulch_boiler_twins';
 const alive=t=>t&&t.alive!==false&&!t.dead&&!t.dying&&!(t.hp<=0);
 let frames=0,peak=0;
 for(;frames<2400&&!p.dead&&(alive(e)||twins&&alive(e.twin));frames++){
  if(cam.active&&p.gravityFrame){
   const weak=twins&&!alive(e)?e.twin:weapon===0?e:[...(e.engines||[]),...(e.envs||[]),...(e.nodes||[])].filter(t=>t?.pos&&t.alive!==false&&!t.dead&&!t.dying).sort((a,b)=>a.pos.distanceToSquared(p.pos)-b.pos.distanceToSquared(p.pos))[0]||e;
   const target=w.gravity.aimPoint(weak,(weak.body?.height||1.6)*(close?.78:weapon?.52:.46),new V()).sub(w.camera.camera.position).normalize().applyQuaternion(p.gravityFrame.inv);
   const diff=Math.atan2(target.x,target.z)-cam.yaw;
   i.lookMouse={dx:-Math.atan2(Math.sin(diff),Math.cos(diff))/.0025,dy:(-Math.asin(target.y)-cam.pitch)/.0025};
   if(!weapon){i.attack.pressed=!i.attack.held;i.attack.held=true}
   else{
   i.attack.pressed=i.attack.held=frames%(close?9:12)===1;
   i.move.x=frames%(close?100:160)<(close?50:80)?.68:-.68;
   const gap=p.pos.distanceTo(weak.pos);
   i.move.z=gap<(close?2.2:4)?-.75:gap>(close?4:8)?.75:0;}
   const hop=(frames+(d.id==='cloud_captain_petrel'?20:0)+(d.id==='realm_wyrm_emberjaw'&&moon?Number(process.env.HOP??10):0))%88;
   if(hop===45)i.jump.pressed=true;
   i.jump.held=hop>=45&&hop<58;
  }
  w.update(1/60);i.clearEdges();peak=Math.max(peak,e.pos.length());
  if(!Number.isFinite(e.pos.lengthSq()+p.pos.lengthSq()))throw Error('invalid transform');
 }
 const ok=(!twins||e.twin?.dead)&&!p.dead&&e.hp<=0&&(e.dead||e.dying||e.alive===false);
 console.log(ok?'win':'open',shape,d.id,hp,e.hp,frames,p.dead?'death':'alive',w.ctx.equipment.active,peak.toFixed(1));
 if(ok){
  wins++;
  let goal;
  for(let j=0;j<600&&!w.game.finished&&!p.dead;j++){
    goal??=w.entities.find(a=>a.part.type===(reward||'goal_star'));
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
  console.log(reward||'goal',shape,d.id,reward?!!goal?.collected:!!(goal&&w.game.finished),goal?.pos.toArray(),p.pos.toArray());
 }
 }catch(err){fail++;console.log('ERROR',d.id,err.message)}finally{w?.dispose()}
}
console.log('wins',wins,'errors',fail);if(fail)process.exitCode=1;
