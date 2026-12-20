import assert from 'node:assert/strict';
import {test,finish,bat,racket,cricket,part} from './core.mjs';
const score=(events,n=1)=>{
 const hits=events.filter(e=>e.name==='batted');
 assert.equal(hits.reduce((x,e)=>x+e.n,0),n,'batted value');
};
for(const type of ['champ_tennis_shot','champ_pingpong_shot','champ_javelin','champ_discus_shot','champ_puck_shot',
 'cloud_spark_bolt','cloud_cannonball','star_rocket','gulch_outlaw_bullet','base_arrow','base_laser','watch_tracer','watch_pea']){
 await test('return '+type,bat,({p,tick,tap,dummy,fire,events})=>{
  const owner=dummy(),s=fire(owner,{type});tap();tick(72);
  assert(s.owner===p&&s.fromPlayer&&s.fromPlayerShot,'owner unchanged');
  score(events);
  assert(owner.tape.some(h=>h.from===p),'missed original thrower');
 });
}
for(const id of [bat,cricket,racket,'champ_hockey_stick','base_club','base_toy_mallet','gulch_prospector_pan']){
 await test('identity '+id,id,({p,tick,tap,dummy,fire,events})=>{
  const owner=dummy(),s=fire(owner,{t:.15});tap();tick(25);
  assert(s.owner===p&&s.fromPlayer&&s.fromPlayerShot,'missed travel through active bat');
  assert(s.reflectedFrom===owner&&s.spawner==null,'lost original thrower');score(events);
 });
}
for(const hz of [20,30,60,120])for(const first of [false,true]){
 await test('timing '+hz+' '+(first?'first':'free'),bat,({p,tick,tap,dummy,fire,events})=>{
  const s=fire(dummy(),{t:.16,type:'champ_tennis_shot'});tap();tick(hz);
  assert(s.owner===p,'incoming ball');score(events);
 },{first,hz});
}
for(const [label,opts,extra=[]] of [
 ['before windup',{t:0,z:.82}],['after swing',{t:.38}],
 ['at the back',{z:-2.8,v:[0,0,1]}],['outgoing',{z:.74,v:[0,0,1],speed:5}],
 ['too high',{y:3.65}],['off the shoulder',{x:1.57,z:1.39,speed:8}],
 ['screened by wall',{z:2.5,speed:9},[part('block',[0,0,.85],[4,2.4,.12])]]
]){
 await test(label,bat,({tick,tap,dummy,fire,events})=>{
  const owner=dummy(),s=fire(owner,opts);tap();tick(32);
  assert(s.owner===owner,'ineligible shot taken');score(events,0);
 },{extra});
}
for(const id of [bat,racket]){
 for(const kind of ['friendly','owner','lodged','leaving','behind','retired']){
  await test('charged exclusion '+kind+' '+id,id,({p,tick,down,up,dummy,fire,events})=>{
   down(62);
   const owner=kind==='owner'?p:dummy();
   const s=fire(owner,{z:kind==='behind'?-.92:1.45,v:[0,0,['leaving','behind'].includes(kind)?1:-1],speed:5});
   if(kind==='friendly')s.fromPlayerShot=true;
   if(kind==='lodged'){s.stuckT=2;s.body.vel.set(0,0,0)}
   if(kind==='retired')s._done=true;
   const start=s.body.vel.clone();up();tick(2);
   assert(s.owner===owner,'ownership changed');
   assert(s.body.vel.distanceTo(start)<.01,'velocity changed');score(events,0);
  });
 }
}
await test('racket immediate',racket,({p,tap,dummy,fire,events})=>{
 const owner=dummy(),s=fire(owner,{z:.85});tap();
 assert(s.owner===p,'lost a close return');score(events);
 assert.equal(events.find(e=>e.name==='batted').weapon,racket,'pickup id instead of weapon');
});
await test('two incoming shots',bat,({tick,tap,dummy,fire,events})=>{
 const e=dummy();fire(e,{x:-.24,t:.09});fire(e,{x:.24,t:.17});
 tap();tick(22);score(events,2);
});
await test('away from sender on aimed return',bat,({p,tick,down,tap,dummy,fire,events})=>{
 const e=dummy(3,7),target=dummy(0,7);down(24,'aim');const s=fire(e,{t:.15});tap();tick(42);
 assert(s.owner===p&&target.tape.length&&!e.tape.length,'missed centred target');score(events);
},{first:true});
await test('recover aim after interrupted swing',bat,({p,tick,tap,dummy,fire,events,lo})=>{
 const e=dummy(),s=fire(e,{t:.16});tap();lo.suspend();tick(15);
 assert(s.owner!==p,'interrupted bat still active');score(events,0);
});
finish();
