import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
const {registry,THREE}=await engine();await registry.ensureAll();
const V=THREE.Vector3;
const part=(type,pos,props={},scale=[1,1,1])=>({type,id:type,pos,props,scale,yaw:0,rot:0});
const all=registry.allDefs().filter(d=>d.boss||d.id==='enemy_boss'||d.id==='boss_core'||d.id==='enemy_golem');
let wins=0,fail=0;
for(const shape of ['moon','column'])for(const d of all){
 if(process.argv.length>2&&!process.argv.slice(2).includes(d.id))continue;
 const moon=shape==='moon',r=16,a=.26;
 const at=[r+.1,0,0],pos=[r*Math.cos(a),0,r*Math.sin(a)];
 const parts=[part('start',at),part('gear_gallery_pump',at),moon?part('gravity_planet',[0,-r,0],{enemies:true},[2,2,2]):part('cylinder',[0,-16,0],{wrapGravity:true,wrapEnemies:true},[16,16,16]),part(d.id,pos)];
 let w;
 try{
 w=await makeWorld({name:'Bridge duel',version:1,settings:{killY:-60},ext:{view:{preset:'first'}},parts});
 const p=w.player,i=stubInput();setInput(w,i);const e=w.entities.find(x=>x.part.type===d.id),hp=e.hp,cam=w.ctx.firstPerson;
 let frames=0,peak=0;
 for(;frames<2400&&!p.dead&&e.alive!==false&&!e.dead&&!e.dying&&!(e.hp<=0);frames++){
  if(cam.active&&p.gravityFrame){
   const weak=[...(e.engines||[]),...(e.envs||[]),...(e.nodes||[])].filter(t=>t?.pos&&t.alive!==false&&!t.dead&&!t.dying).sort((a,b)=>a.pos.distanceToSquared(p.pos)-b.pos.distanceToSquared(p.pos))[0]||e;
   const target=w.gravity.aimPoint(weak,(weak.body?.height||1.6)*.78,new V()).sub(w.camera.camera.position).normalize().applyQuaternion(p.gravityFrame.inv);
   const diff=Math.atan2(target.x,target.z)-cam.yaw;
   i.lookMouse={dx:-Math.atan2(Math.sin(diff),Math.cos(diff))/.0025,dy:(-Math.asin(target.y)-cam.pitch)/.0025};
   i.attack.pressed=i.attack.held=frames%9===1;
   i.move.x=frames%100<50?.68:-.68;
   const gap=p.pos.distanceTo(weak.pos);
   i.move.z=gap<2.2?-.75:gap>4?.75:0;
   if(frames%88===45)i.jump.pressed=true;
   i.jump.held=frames%88>=45&&frames%88<58;
  }
  w.update(1/60);i.clearEdges();peak=Math.max(peak,e.pos.length());
  if(!Number.isFinite(e.pos.lengthSq()+p.pos.lengthSq()))throw Error('invalid transform');
 }
 const ok=!p.dead&&e.hp<=0&&(e.dead||e.dying||e.alive===false);
 console.log(ok?'win':'open',shape,d.id,hp,e.hp,frames,p.dead?'death':'alive',w.ctx.equipment.active,peak.toFixed(1));
 if(ok)wins++;
 }catch(err){fail++;console.log('ERROR',d.id,err.message)}finally{w?.dispose()}
}
console.log('wins',wins,'errors',fail);if(fail)process.exitCode=1;
