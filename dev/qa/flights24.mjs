import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import {Vector3 as V} from 'three';
import assert from 'node:assert/strict';
const {registry}=await engine();await registry.ensureAll();
const part=(type,pos,scale=[1,1,1],props={})=>({id:type+pos.join('_'),type,pos,scale,props,yaw:0,rot:0});
const shell=[part('block',[0,-1,0],[6,1,6]),part('block',[0,10,0],[6,1,6]),...[-6.5,6.5].flatMap(x=>[part('block',[x,0,0],[.5,10,6]),part('block',[0,0,x],[6,10,.5])])];
async function play(parts,ext={},legacy=false){
 const w=await makeWorld({name:'Gravity',version:1,ext,settings:{killY:-35,...(legacy?{pieces:{v:99,from:'legacy'}}:{})},parts});
 const i=stubInput();setInput(w,i);
 return {w,i,p:w.player,tick:n=>{while(n-->0)w.update(1/60)}};
}
import shots from '../../src/parts/orbitShots.json' with {type:'json'};
import {getProjectile} from '../../src/systems/api.js';
import {beginWave,wavePose} from '../../src/play/orbits.js';
const globe=(x=0,r=3)=>part('gravity_planet',[x,-r,0],[r/8,r/8,r/8],{reach:14,enemies:true});
const one=[1,1,1];
{
 const {w,p,tick}=await play([part('start',[0,3.1,0]),globe(),globe(11),{...part('gravity_sling',[0,3.9,0]),yaw:90}]);
 for(let n=0;n<6;n++){tick(12);console.log('sling',p.pos.toArray(),p.state)}
 w.dispose()
}
{
 const {w,p,tick}=await play([part('start',[0,8.1,0]),globe(0,8),part('gravity_battery',[9,0,0],one,{count:3,shotSize:1.5,gravity:20})]);
 tick(52);const ammo=w.entities.filter(e=>e.isProjectile);
 console.log('battery',ammo.map(e=>[e.pos.toArray(),e.body.radius,e.rec.radius,e.rec.gravity]));assert.equal(ammo.length,3);
 const shooter=w.entities.find(e=>e.part?.type==='gravity_battery');
 let shot;w.gravity.run(shooter,()=>{shot=w.ctx.combat.fire('cb_foe_bolt',{from:shooter.pos.clone(),dir:new V(0,1,0),owner:shooter})});
 console.log('muzzle',shot.pos.toArray(),shot.body.vel.toArray());assert.ok(shot.body.vel.x>10);
 w.dispose();
}
{
 const {w,p,tick}=await play([part('start',[0,16.1,0]),globe(0,16)]);
 tick(6);let checks=0;
 for(const id of shots){
  const orig=getProjectile(id),r=orig.radius;
  for(const s of [.5,1,3]){
   const a=w.spawn(id,{pos:[20,0,0],vel:[0,0,12],scale:[s,s,s],props:{flightGravity:14,flightLife:4,flightDamage:2}});
   assert.ok(a?.isProjectile,id);assert.equal(a.body.radius,r*s,id);assert.equal(a.body.height,r*s*2,id);assert.equal(a.rec.hit.damage,2,id);
   tick(1);assert.ok(Number.isFinite(a.pos.length())&&a.gravityFrame,id);assert.equal(orig.radius,r);w.despawn(a);checks++;
  }
 }
 console.log('scaled shots',checks);w.dispose()
}
import {orbitTour} from '../../src/parts/gravityShowcase.js';
{
 const {w,p,tick,i}=await play(orbitTour().parts);
 tick(30);i.move.z=1;
 for(let j=0;j<120;j++){
 i.move.z=p.state==='launched'?0:1;
 tick(1);if(j%15===0)console.log('tour',j,p.pos.toArray(),p.state,w.game.finished)
 if(j===60)assert.ok(w.game.finished);
 }
 w.dispose();
}
{
 const {w,p,tick,i}=await play([part('start',[0,3.1,0]),globe(),part('gravity_sling',[0,3.9,0],one,{orbitTime:10,speed:13,altitude:2})]);
 tick(80);let min=100,max=0,pole=false;
 for(let j=0;j<220;j++){tick(1);min=Math.min(min,p.pos.length());max=Math.max(max,p.pos.length());pole||=p.pos.y<-4.95}
 console.log('assist',min,max,pole,p.state);assert.ok(pole&&min>4.99&&max<5.01);
 i.jump.pressed=true;tick(1);assert.ok(!p._orbitRide);w.dispose();
}
// Reposition above the boss for each contact. The world still performs
// landing, damage, bounce, invulnerability, death and reward creation.
{
 const {w,p,tick}=await play(orbitTour(true).parts);
 const e=w.entities.find(e=>e.isBoss);tick(30);
 for(let n=0;n<3;n++){
  const axis=e.pos.clone().normalize();
  p.pos.copy(e.pos).addScaledVector(axis,e.body.height+.16);
  p.vel.copy(axis).multiplyScalar(-7);p.grounded=p.body.grounded=false;p.setState('fall');
  tick(6);console.log('stomp',e.hp,p.state,p.pos.length(),e.pos.length());assert.equal(e.hp,2-n);
  if(n<2)tick(111);
 }
 tick(170);const star=w.entities.find(e=>e.part.type==='goal_star');
 console.log('boss reward',star?.pos.toArray(),w.game.finished);
 assert.ok(star||w.game.finished);
 if(star){p.pos.copy(star.pos);tick(5)}
 assert.ok(w.game.finished);w.dispose()
}
for(const fromPlayer of [true,false]){
 const {w,p,tick}=await play([part('start',[0,8.1,0]),globe(0,8)]);
 tick(12);const origin=new V(9.2,0,0);
 const actor={pos:origin.clone(),isEnemy:true};
 const shot=w.ctx.combat.fire('cb_foe_bolt',{from:origin,dir:new V(0,0,1),owner:fromPlayer?p:actor});
 tick(12);console.log('trajectory',fromPlayer,shot.pos.toArray(),shot.body.vel.toArray());
 assert.ok(shot.body.vel.x<-1.5&&shot.body.vel.z>10);w.dispose()
}
{
 const {w,p,tick}=await play([part('start',[0,8.1,0]),globe(0,8)]);
 tick(8);const o=p.gravityFrame.orbit;
 const wave={r:Math.PI*4};w.gravity.run(p,()=>beginWave(p,wave));
 const a=wavePose(p,wave,{pos:new V(8,0,0)});assert.ok(a.hits&&a.pos.length()<.01&&a.radius>8);
 assert.ok(!wavePose(p,wave,{pos:new V(10,0,0)}).hits);
 assert.ok(!wavePose(p,wave,{pos:new V(0,-8,0)}).hits);
 console.log('equatorial shockwave and jump clearance OK');w.dispose()
}
for(const type of ['kart_racer','travel_trotter','travel_bounder','kart'])for(const legacy of (type==='travel_bounder'?[false,true]:[false])){
 const hops=type==='travel_bounder'&&!legacy;
 const {w,p,tick,i}=await play([part('start',[0,8.1,0]),globe(0,8),part(type,[0,8.08,0])],{},legacy);
 const ride=w.entities.find(a=>a.part?.type===type);p.mount(ride);tick(6);i.move.z=1;
 let min=100,max=0,south=100;
 for(let j=0;j<400;j++){
  tick(1);min=Math.min(min,ride.pos.length());max=Math.max(max,ride.pos.length());south=Math.min(south,ride.pos.y)
 }
 min>7.98&&max<(hops?9.05:8.02)&&south<-7.9&&p.mounted===ride||assert.fail(type);console.log('ride',type,min,max,south,p.mounted===ride);w.dispose()
}
