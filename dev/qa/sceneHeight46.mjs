// The fall plane is a level-space quantity. A ceiling at y=+8 must not
// despawn its inhabitants because a local controller sees y=-8.
import assert from 'node:assert/strict';
import {engine,makeWorld,stubInput,setInput,seedRandom,opt} from './lib.mjs';
import {sceneHeight} from '../../src/play/actorFrame.js';
seedRandom(4608);
const {registry,THREE:T}=await engine();await registry.ensureAll();
const only=opt('only','');
const part=(type,pos,props={},scale=[1,1,1])=>({type,id:type,pos,props,scale,rot:0,yaw:0});
const directions=['up','left','right','front','back','down'];
let tested=0,failed=0;
async function run(name,direction,fn){
 if(only&&!name.includes(only))return;
 const level={name,version:1,settings:{killY:-5},parts:[
  part('start',[0,.1,0]),part('block',[0,-2,0],{},[2,2,2]),
  part('gravity_field',[0,-95,0],{direction,enemies:true},[22,22,22])
 ]};
 const w=await makeWorld(level),i=stubInput(),p=w.player,g=w.gravity,c=w.ctx;
 setInput(w,i);p.hold('probe',{hide:false});
 const tick=(n=1)=>{while(n-->0){w.update(1/60);i.clearEdges()}};
 const spawn=(type,y,x=8,z=8)=>{
  const e=c.spawn(type,{pos:[x,y,z],props:{localGravity:true}});
  assert(e,'spawn '+type);
  g.select(e,true,{keepFeet:true});
  if(direction!=='down')assert(e.gravityFrame,'missing field');
  return e;
 };
 tested++;
 try{
  const result=await fn({w,c,g,p,tick,spawn});
  assert(!p.dead&&!w._pErr&&!w.entities.some(e=>e._errd),'world');
  console.log('PASS',name,result??'');
 }catch(err){
  failed++;console.log('FAIL',name,err.message.replaceAll('\n',' ').slice(0,123));
  if(process.env.TRACE_HEIGHT)console.log(err.stack.slice(0,325));
 }finally{w.dispose()}
}
for(const direction of directions){
 for(const y of [34,8,-4.75,-6]){
  await run('live '+direction+' '+y,direction,({g,c,spawn,tick})=>{
   const e=spawn('gloom_headless_coachman',y),other=new T.Vector3(3,71,-19);
   const untouched=e.pos.clone();
   g.run(e,()=>{
    assert(Math.abs(sceneHeight(c,e.pos)-y)<1e-6,'local feet');
    assert.equal(sceneHeight(c,other),71,'unregistered point');
    assert.deepEqual(other.toArray(),[3,71,-19]);
   });
   assert(e.pos.distanceTo(untouched)<1e-6,'unchanged');
   tick(3);
   assert.equal(e.dead||e.alive===false,y< -5,'wrong side of plane');
  });
 }
 await run('crossing '+direction,direction,({spawn,tick})=>{
  const e=spawn('gloom_headless_coachman',-4.7);
  e.body.vel.set(0,-16,0);
  let y=e.pos.y;
  for(let j=0;j<20&&e.alive!==false&&!e.dead;j++){
   y=e.pos.y;tick();
  }
  assert(y>=-5&&e.pos.y< -5&&e.dead,'kill at crossing');
  return y.toFixed(2)+' to '+e.pos.y.toFixed(2);
 });
}

// Secondary pieces may run in scene space during normal play. Here call
// their existing updates inside a real Gravity.run as well. Include both
// vehicle classes with a home and a current point 55 metres apart.
for(const type of ['kart','cloud_cadet_frigate','base_crate','rpg_drop','fun_crumble_meadow_block',
 'fern_rolling_boulder','fern_stampede_runner']){
 for(const direction of ['up','left','down'])for(const y of [55,-55]){
  await run(type+' '+direction+' '+y,direction,({spawn,c,g})=>{
   const e=spawn(type,y,18,6),low=y<0;
   if(e.home)e.home.set(18,0,6);
   let reset=false;
   const home=e.resetHome||e._returnHome;
   const key=e.resetHome?'resetHome':'_returnHome';
   if(home)e[key]=function(...a){reset=true;return home.apply(this,a)};
   g.run(e,()=>{
    assert.equal(c.world.killY,-5,'delegated fall limit');
    assert(Math.abs(sceneHeight(c,e.pos)-y)<1e-6);
    if(e.respawnCheck)e.respawnCheck();
    else if(e._respawnCheck)e._respawnCheck();
    else{
     if(e.startFall)e.startFall();
     e.update(1/120,c);
    }
   });
   if(home){
    assert.equal(reset,low,'reset');
    assert(Math.abs(e.pos.y-(low?0:y))<.02,'home location');
   }else if(e.isRpgDrop)assert.equal(e.magnet,low,'magnet');
   else if(e.isBreakable)assert.equal(e.broken,low,'break');
   else assert.equal(e.alive===false||!!e._gone,low,'destroy');
  });
 }
}
console.log('fall limit',tested-failed,'of',tested);
if(failed)process.exitCode=1;
