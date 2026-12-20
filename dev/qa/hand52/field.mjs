import assert from 'node:assert/strict';
import {test,finish,bat,racket,part} from './core.mjs';

// Instrument the input of the enemy's real defence handler. A shield or a
// protected boss phase can refuse damage even when the return reaches it.
for(const [type,distance] of [
 ['enemy_turret',7],['enemy_boomerang',6],['enemy_golem',14.5],
 ['champ_tennis_turret',8],['champ_pingpong_paddle',7],['carni_juggle_jack',7]
]){
 for(const id of [bat,racket]){
  const foe=part(type,[0,.05,distance],[1,1,1],{},180);
  await test(type+' '+id,id,({p,tick,tap,w,c,events})=>{
   const e=w.entities.find(x=>x.part.type===type),log=[];
   const fn=e.onHit;
   e.onHit=function(hit,...rest){log.push(hit);return fn.call(this,hit,...rest)};
   let shot,dist=Infinity,frame=0;
   while(frame++<420){
    const shots=w.entities.filter(x=>x.owner===e&&x.isProjectile&&!x._done&&!x.dying);
    shot=shots.sort((a,b)=>a.pos.distanceToSquared(p.pos)-b.pos.distanceToSquared(p.pos))[0];
    if(shot){
     const dz=shot.pos.z-p.pos.z,d=shot.pos.distanceTo(p.pos);
     dist=Math.min(dist,d);
     if(dz>0&&d<(id===racket?1.99:1.72+Math.min(1.8,shot.body.vel.length()*.125)))break;
    }
    tick();
   }
   assert(shot&&frame<=420,'no incoming shot, nearest '+dist);
   const origin=shot.pos.clone();
   tap();tick(6);
   if(type==='carni_juggle_jack'){
    // A second attack close to a freshly returned pin must leave it on
    // the same course, with a single copy of Jack's return bonus.
    tap();
    assert(shot._batted&&shot.damageMul===2,'pin bonus');
    assert.equal(events.filter(e=>e.name==='batted').length,1,'credited twice');
   }
   tick(70);
   if(process.argv.includes('--trace'))console.log(type,id,'at',frame,origin.toArray().map(x=>x.toFixed(2)),
    'return',shot.owner===p,'hits',log.length,'hearts',c.game.hearts,'credit',events.filter(e=>e.name==='batted').length);
   assert(shot.owner===p&&shot.reflectedFrom===e,'no transfer');
   assert(log.some(h=>h.projectile===shot&&h.from===p),'missed original shooter');
   if(type==='enemy_boomerang')assert(!e.boom&&e.rig.held.visible,'arm remains empty');
  },{extra:[foe],first:true});
 }
}
await test('unarmed juggler',bat,({w,p,tap,tick,eq,events})=>{
 eq.remove(bat);tick();
 let pin;
 for(let k=0;k<280;k++){
  pin=w.entities.find(e=>e.part.type==='carni_juggle_pin'&&e.pos.distanceTo(p.pos)<1.9);
  if(pin)break;
  tick();
 }
 assert(pin);tap();
 assert(pin.owner===p&&pin.damageMul===2);
 assert.equal(events.filter(e=>e.name==='batted').length,1);
},{extra:[part('carni_juggle_jack',[0,.05,7],undefined,{},180)]});
const level={name:'Borrowed parry',version:1,settings:{sky:'day'},ext:{view:{preset:'first',possession:true}},parts:[
 part('start',[0,.05,0]),part('block',[0,-2,0],[32,2,32]),part('gear_'+bat,[0,.1,0]),part('enemy_knight',[0,.05,3])
]};
for(const type of ['proj_seed','champ_pingpong_shot']){
 await test('guard '+type,bat,({c,w,p,i,tick,dummy,fire})=>{
  i.crouch.held=i.action.pressed=true;tick();i.crouch.held=false;tick(8);
  const host=w.borrow.host;assert(host&&host.part.type==='enemy_knight');
  const z=host.pos.z,src=dummy(host.pos.x,z+6);
  const s=type==='proj_seed'?c.spawn(type,{pos:[host.pos.x,.9,z+2.25],vel:[0,0,-9]}):fire(src,{type,x:host.pos.x,z:z+2.25});
  s.owner=src;
  i.crouch.held=true;tick(4);i.crouch.held=false;tick(32);
  assert(s.owner===p&&s.spawner===host&&s.reflectedFrom===src,'guard ownership');
  assert(src.tape.some(hit=>hit.projectile===s)&&w.borrow.host===host,'guard return');
 },{first:true,level});
}
finish();
