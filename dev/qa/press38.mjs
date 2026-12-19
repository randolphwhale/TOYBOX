import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import assert from 'node:assert/strict';
const {registry,THREE}=await engine();await registry.ensureAll();
const V=THREE.Vector3,Y=new V(0,1,0),part=(type,pos,props={},s=1)=>({id:type,type,pos,props,scale:[s,s,s],yaw:0,rot:0});
for(const type of ['star_pulsar_press','cw_slamjack'])for(const moon of [true,false])for(const size of [1,2]){
 const shell=moon?part('gravity_planet',[0,-16,0],{enemies:true},2):part('cylinder',[0,-16,0],{wrapGravity:true,wrapEnemies:true},16);
 const w=await makeWorld({name:'Press',version:1,settings:{killY:-80},parts:[shell,part(type,[16,0,0],{height:4,slots:3},size),part('start',[16,0,-6])]});
 try{
 const p=w.player,e=w.byId.get(type),f=w.byId.get(shell.id);setInput(w,stubInput());
 let count=0,worst=0,offset=0,n=0;
 const press=type==='star_pulsar_press';
 for(let j=0;j<640;j++){
  if(j>40&&j<370){f.pos.z+=.003;f.yaw+=.0007;w.ctx.world._refreshOwner(f)}
  w.update(1/60);
  const marks=press?e.marks:[e.shadowDecal];
  const ctr=f.pos.clone().addScaledVector(Y,16);
  const radial=v=>{v=v.clone().sub(ctr);if(!moon)v.y=0;return v.length()};
  for(const m of marks){
   const at=m.position.clone();
   if(!press)at.add(new V(0,0,.9*(e.sc||1)).applyQuaternion(m.quaternion));
   worst=Math.max(worst,Math.abs(radial(at)-16));
  }
  if(e.ph==='rest'){
   offset=Math.max(offset,Math.abs(radial(e.pos)-16));count++;
  }
 }
 console.log(type,moon,size,count,worst,offset);assert(count>40&&worst<.14&&offset<.15);
 const fn=press?'crush':'crushCheck',r=(press?1.3:.9)*(e.sc||1);
 e.crushFoes=()=>{};
 let hits=0;e.hurtPlayer=e.crushHero=()=>hits++;
 for(const kart of [false,true])for(const yaw of [0,.7,1.57])for(const delta of [-.04,.04])for(const high of [false,true]){
  e.yaw=yaw;p.dead=false;
  const at=e.pos.clone().add(new V(r+(kart?.96:p.radius)+delta,high?3:-.3,0).applyAxisAngle(Y,yaw));
  if(kart){p.mounted={isKart:true,pos:at,body:{height:.7,radius:.96}};p.pos.copy(at).addScaledVector(Y,4)}else p.pos.copy(at);
  hits=0;e[fn]();assert.equal(hits,+(!high&&delta<0));p.mounted=null;n++;
 }
 console.log('boundary',n);
 }finally{w.dispose()}
}
