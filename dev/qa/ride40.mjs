// Real collision and carry through a complete out-and-back, including
// weight, release, timed attacks, rhythm and alternative controllers.
import {assert,check,part,point,axis,up,riding,fmt,frames,mark,pos,finish,V} from './special40-world.mjs';
import {setPressure} from '../../src/franchises/cloud/skyway.js';
import {beatsOf} from '../../src/franchises/volt/cw.js';
const bob='cloud_cw_barometer_bobber',fly='fern_cw_dragonfly',jaw='fern_cw_snapjaw';
const beetle='gulch_cw_freight_beetle',bee='meadow_cw_bumblebarge',ray='tide_reef_ray';
const pixels='volt_cw_pixel_flock',dozer='cw_dozer',curl='frost_curling_penguin';
const jack='carni_cw_jack_sprung',roller='carni_cw_steamroller',crowd='champ_crowd_wave';
const route={shape:'line',length:6,speed:3},roll={...route,repeat:'pingpong',wait:3,sync:'time',stepTime:.5};
const decks=[
 [bob,.3,{period:4,travel:3}], [fly,.7,{...route,stop:.65}], [jaw,.7,{...route,closed:12}],
 [beetle,1.45,{range:6,speed:3,pause:.65}], [bee,2.05,{...route,wait:.65,patience:12}],
 [ray,.42,route], [dozer,.98,{range:4,speed:3,wait:.5}], [curl,.56,{range:6,speed:3,pause:.65}],
 [roller,2.3,roll,-1.1]
];
for(const [type,height,props,z=0] of decks){
 await check(type,'ride-cycle',({w,e,p,tick,place,damage})=>{
  tick(6);place(point(e,0,height+.47,z));
  let first=-1,longest=0,run=0,travel=0,start,high=0,radial=0;
  const duration=type===jaw?4.3:type===roller?3.35:e._cycleLen+.35;
  const steps=frames(duration);
  for(let j=0;j<steps;j++){
   tick();
   if(type===jaw)radial=Math.max(radial,Math.abs(e.pos.length()-16));
   if(riding(p,e)){
    if(first<0){first=j;start=p.pos.clone()}
    high=Math.max(high,Math.abs(p.pos.clone().sub(e.pos).dot(up(e))-height));
    travel=Math.max(travel,p.pos.distanceTo(start));longest=Math.max(longest,++run);
   }else run=0;
  }
  damage(0);
  const detail='ride='+longest+'/'+steps+' first='+first+' travel='+fmt(travel)+' deckError='+fmt(high)+' radiusError='+fmt(radial);
  assert.ok(first>=0&&first<24&&longest>=steps-first-2&&high<.12&&radial<.12,detail);
  assert.ok(travel>(type===bob?2.5:type===dozer?3.3:3.8),detail);
  return detail;
 },{props});
}
await check(bob,'pressure',({w,e,p,tick,place,damage})=>{
 tick(3);place(point(e,0,.6,0));tick(30);assert.ok(riding(p,e)&&e.lift<.01);
 const start=p.pos.clone();
 setPressure(w.ctx,.5,'gauge');tick(110);
 const rise=p.pos.distanceTo(start);
 assert.ok(Math.abs(rise-2)<.06&&riding(p,e),'pressure height '+rise);
 setPressure(w.ctx,0,'gauge');tick(110);
 assert.ok(riding(p,e)&&p.pos.distanceTo(start)<.06);damage(0);
 return 'rise='+fmt(rise);
},{props:{follow:'pressure',travel:4,var:'gauge'}});
await check(bee,'sag-recovery',({e,p,tick,place,damage})=>{
 tick(3);place(point(e,0,2.5,0));tick(32);assert.ok(riding(p,e)&&e.sag<.03);
 tick(75);const sag=e.sag;
 assert.ok(sag>.65&&riding(p,e),'did not sink');
 place(new V(0,0,-16));tick(128);damage(0);
 assert.ok(e.sag<.05&&!e.rideT,'did not recover');return 'sag='+fmt(sag);
},{props:{patience:.6,altitude:2.5}});
for(const test of ['bite','leave']){
 await check(jaw,test,({e,p,tick,place,damage,hits})=>{
  tick(4);place(point(e,0,1.1,0));tick(46);damage(0);
  assert.ok(riding(p,e)&&!e.isOpen&&e.jaw>.02,'closed warning');
  if(test==='leave')place(point(e,2.5,.1,0));
  tick(22);assert.ok(e.isOpen&&e.jaw>.6);damage(test==='bite'?1:0);
  if(hits.length)assert.ok(hits[0].time>=1&&hits[0].time<1.05,'bite timing');
  return 'hit='+String(hits[0]?.time??'none');
 },{props:{closed:1,open:1,speed:1}});
}
for(const test of ['grab','miss']){
 await check(fly,test,({e,p,tick,place,damage,input})=>{
  tick(3);
  place(point(e,test==='miss'?2.2:0,-3,0),up(e).multiplyScalar(4.8));input.jump.held=true;tick(5);input.jump.held=false;
  if(test==='miss'){assert.ok(!p.climb);return}
  assert.equal(p.climb?.kind,'bars','failed to grab');const start=p.pos.clone();tick(75);
  assert.ok(p.climb?.kind==='bars'&&p.pos.distanceTo(start)>1.2,'lost grip '+pos(p.pos));
  assert.ok(p.pos.distanceTo(point(e,0,-3.2,0))<.6,'detached bar');
  input.jump.pressed=input.jump.held=true;tick(3);
  assert.ok(!p.climb&&p.vel.dot(up(p))>4,'failed to release');damage(0);
 },{origin:[20,0,0],props:{...route,speed:2}});
}
for(const type of [curl,beetle]){
 await check(type,'station-marks',({e,tick,damage})=>{
  tick(2);assert.equal(e.extras.length,2);
  const d0=e.extras[0].position.distanceTo(e.pos);
  assert.ok(d0<.24,'first mark error '+fmt(d0));
  const end=e.extras[1].position.clone();
  tick(130);const d1=end.distanceTo(e.pos);
  assert.ok(d1<.15&&end.distanceTo(e.home)>5.4,'turn mark error '+fmt(d1));
  assert.ok(e.extras[1].position.distanceTo(end)<.04,'mark followed rider');
  damage(0);return 'maxError='+fmt(Math.max(d0,d1));
 },{props:{range:6,speed:3,pause:.7}});
}
await check(ray,'return-heading',({e,tick,damage})=>{
 tick(80);assert.ok(axis(e,0,0,1).dot(e.body.vel)>1.8,'outbound facing');
 tick(136);const forward=axis(e,0,0,1).dot(e.body.vel);assert.ok(forward>1.8,'backwards '+fmt(forward));
 damage(0);return 'forwardSpeed='+fmt(forward);
},{props:route});
await check(dozer,'polite-and-rule-pause',({e,tick,place,damage})=>{
 tick(3);place(point(e,0,.04,1.57));tick(6);assert.ok(!e.clock.running,'failed to yield');
 const stop=e.pos.clone();tick(25);
 assert.ok(stop.distanceTo(e.pos)<.04,'creeping');
 e.onRuleAction('motionStop');place(point(e,3,.02,0));tick(18);
 assert.ok(!e.clock.running&&stop.distanceTo(e.pos)<.04,'rule pause ignored');
 e.onRuleAction('motionStart');tick(30);assert.ok(e.clock.running&&stop.distanceTo(e.pos)>.4);damage(0);
},{props:{crush:false,range:4}});
for(const [test,height] of [['short-pop',.5],['normal-pop',3],['stomp-head',3],['miss',3]]){
 await check(jack,test,({p,e,tick,place,damage})=>{
  tick(test==='stomp-head'?45:2);
  place(point(e,test==='miss'?1.5:0,1.4+e.lift,0));
  let speed=0,before=0,standing=0;
  for(let j=0;j<45;j++){
   tick();if(riding(p,e))standing++;
   const v=p.vel.dot(up(e));
   if(e.T()<.5)before=Math.max(before,v);
   speed=Math.max(speed,v);
  }
  damage(0);assert.ok(before<.3,'premature launch');
  const detail='standing='+standing+' peak='+fmt(speed);
  if(test==='miss')assert.ok(speed<1,detail);else assert.ok(speed>10,detail);
  return detail;
 },{props:{height,sync:'time',stepTime:.5}});
}
for(const test of ['clock','beat']){
 await check(crowd,test,({p,e,tick,place,damage})=>{
  tick(2);
  const crest=e.fans.map(()=>0);
  const m=e.fans[0].children.at(-1);
  const top=()=>mark(m).addScaledVector(up(e),m.geometry.boundingBox?.max.y??.12);
  m.geometry.computeBoundingBox();place(top().addScaledVector(up(e),.3));
  let maxError=0,ride=0;
  for(let j=0;j<frames(e._cycleLen);j++){
   tick();
   e.fans.forEach((o,i)=>{crest[i]=Math.max(crest[i],o.position.y)});
   if(riding(p,e)){ride++;maxError=Math.max(maxError,Math.abs(p.pos.clone().sub(top()).dot(up(e))))}
  }
  damage(0);const detail='ride='+ride+' crest='+fmt(Math.min(...crest))+' deckError='+fmt(maxError);
  assert.ok(ride>38&&maxError<.1&&Math.min(...crest)>1.05,detail);return detail;
 },{props:test==='beat'?{sync:'beat',beats:4}:{}});
}
for(const test of ['waiting','out-front','out-rear','high','return-front','return-rear','clock']){
 await check(roller,test,({p,e,tick,place,damage})=>{
  const reverse=test.startsWith('return');
  tick(test==='waiting'?15:reverse?330:120);
  if(test==='clock'){assert.equal(e._cycleLen,7,'wrong cycle length');return}
  const front=test.endsWith('front');
  assert.equal(e.waiting,test==='waiting');assert.equal(e.dirNow,reverse?-1:1);
  const forward=axis(e,0,0,1);
  place(point(e,test.endsWith('rear')?2.38:0,test==='high'?2.7:.1,test.endsWith('rear')?-2.9:1.7));tick(2);
  damage(front?1:0);if(front)assert.ok(p.vel.dot(forward)>6,'wrong shove');
 },{props:roll});
}
for(const test of ['bridge','stomp','sting','kart-edge','jump']){
 await check(pixels,test,({w,p,e,tick,place,damage})=>{
  const beat=()=>beatsOf(w.ctx);
  tick(4);
  if(test==='bridge'){
   place(point(e,0,.35,.55));tick(55);
   assert.ok(riding(p,e)&&e.colliders.every(h=>h.enabled),'not solid on bridge');
   tick(72);assert.ok(!riding(p,e)&&e.colliders.every(h=>!h.enabled),'no drop on cloud');
   damage(0);return;
  }
  for(let n=0;beat()<4.4&&n<270;n++)tick();
  assert.ok(beat()>=4.4&&beat()<5);
  const target=mark(e.px[0]);
  const height=test==='stomp'?.35:test==='jump'?1.5:-.35;
  const edge=test==='kart-edge'?.89:0;
  place(target.addScaledVector(up(e),height).addScaledVector(axis(e,0,0,1),edge),test==='stomp'?up(e).multiplyScalar(-4):null);
  tick(2);damage(test==='sting'||test==='kart-edge'?1:0);
  if(test==='stomp'){
   assert.ok(!e.alive8[0]&&p.vel.dot(up(e))>4,'no stomp');
   place(new V(0,0,-16));
   for(let n=0;beat()<8.2&&n<270;n++)tick();
   assert.ok(!e.colliders[0].enabled&&!e.px[0].visible&&e.colliders[1].enabled,'no hole');
   // A fall into the hole and a landing one tile over.
   place(point(e,0,.4,.5));tick(20);assert.ok(!riding(p,e),'empty slot solid');
   place(point(e,0,.4,1.5));tick(20);assert.ok(riding(p,e),'neighbor missing');damage(0);
  }
 },{origin:[18,0,0],kart:test==='kart-edge'?'kart_racer':null});
}
for(const test of ['pin','release','pass-by']){
 await check(dozer,test,({w,p,e,tick,place,damage})=>{
  let pins=0;w.ctx.events.on('playerCrushed',()=>pins++);
  tick(4);assert.ok(e.Rp<3.2&&e.Rp>2,'wall limit '+e.Rp);
  place(point(e,test==='pass-by'?2:0,.08,1.64));
  const start=p.pos.clone();
  tick(26);damage(0);assert.equal(pins,0);
  if(test==='release'){
   assert.ok(!e.clock.running,'did not yield');
   place(point(e,2,0,1.55));tick(20);
   assert.ok(e.clock.running&&e.pos.z>.62,'did not drive on');
  }
  tick(61);
  const travel=p.pos.distanceTo(start);
  if(test==='pin'){
   assert.equal(pins,1,'failed pin, travel='+fmt(travel));damage(1);assert.ok(!p.dead);
  }else{assert.equal(pins,0);damage(0)}
  return 'pins='+pins+' limit='+fmt(e.Rp);
 },{props:{crush:test!=='release',range:8,speed:2.6},extras:[part('block',[17,-3,4],{},[6,6,.5])]});
}
for(const type of [beetle,curl]){
 for(const test of ['left','right','behind','above','marks-hidden']){
  await check(type,test,({e,p,tick,place,damage})=>{
   tick(4);
   if(test==='marks-hidden'){
    const marks=e.extras;
    assert.equal(marks.length,2);
    e.setActive(false);tick(3);assert.ok(marks.every(o=>!o.visible),'stale endpoint');
    e.setActive(true);tick(3);assert.ok(marks.every(o=>o.visible),'lost endpoint');return;
   }
   const active=['left','right'].includes(test),sg=test==='left'?-1:1;
   const dir=axis(e,sg,0,0),offset=type===beetle?.32:.77;
   const at=point(e,offset*sg,test==='above'?3:.04,test==='behind'?-2.9:type===beetle?1.91:.08);
   place(at);let speed=0;
   for(let i=0;i<13;i++){tick();speed=Math.max(speed,p.vel.dot(dir))}
   damage(0);
   const side=p.pos.clone().sub(at).dot(dir),detail='side='+fmt(side)+' speed='+fmt(speed);
   assert.ok(active?side>.07&&speed>.12:Math.abs(side)<.06,detail);return detail;
  },{props:{range:6,speed:2.5}});
 }
}
for(const test of ['kart-edge','kart-miss','kart-rear']){
 await check(roller,test,({e,tick,place,damage})=>{
  tick(120);
  place(point(e,test==='kart-miss'?3.65:test==='kart-rear'?0:2.87,.03,test==='kart-rear'?-3.12:1.75));
  tick(2);damage(test==='kart-edge'?1:0);
 },{props:roll,kart:'kart_racer'});
}
for(const test of ['rule-stop','phase','second-life']){
 await check(pixels,test,({w,e,p,tick,place,damage})=>{
  tick(8);
  if(test==='phase'){assert.ok(e.colliders.every(c=>!c.enabled),'ignored phase');return}
  if(test==='rule-stop'){
   e.onRuleAction('motionStop');tick(150);
   assert.ok(e.colliders.every(c=>c.enabled),'clock kept ticking');
   e.onRuleAction('motionStart');tick(124);
   assert.ok(e.colliders.every(c=>!c.enabled),'clock stayed frozen');return;
  }
  tick(124);
  const top=mark(e.px[0]).addScaledVector(up(e),.35);
  place(top,up(e).multiplyScalar(-4));tick(3);assert.ok(!e.alive8[0]);
  place(new V(0,0,-16));e.onHit({kind:'star'});
  tick(160);
  assert.ok(!e.dead&&!e.dying&&e.alive8.every(Boolean),'lost pixel after respawn');damage(0);
 },{props:{phase:test==='phase'?.5:0,respawn:'seconds',respawnTime:.5},origin:[18,0,0]});
}
for(const type of [dozer,curl,beetle,pixels]){
 await check(type,'death-deck',({w,e,p,tick,place,damage})=>{
  tick(4);
  // Deliberately disabled unrelated handle on the same owner, to
  // distinguish restoring the snapshot from enabling all geometry.
  const extra=e.addCollider({shape:'box',offset:[0,12,0],half:[.2,.2],h:.2,flags:{solid:true}});
  assert.ok(e.colliders.includes(extra),'inactive collider missing');extra.enabled=false;
  const deck=e.colliders[0];
  assert.ok(deck.enabled);
  assert.ok(e.onHit({kind:'star'}));
  assert.ok(!deck.enabled&&!extra.enabled,'dead deck still enabled');
  tick(89);
  assert.ok(e._respawnLeft>0&&!e.object3D.visible&&!deck.enabled,'invisible deck');
  e.setActive(false);tick(20);assert.ok(!e.object3D.visible&&!deck.enabled&&!extra.enabled,'vanished deck');
  e.setActive(true);tick(2);assert.ok(e.dead&&!deck.enabled,'appeared before revival');
  tick(48);
  assert.ok(!e.dead&&e.object3D.visible&&!extra.enabled,'lost disabled handle');
  if(type===pixels){
   assert.ok(!deck.enabled,'restored stale bridge');
   tick(120);assert.ok(deck.enabled,'next bridge missing');
  }else assert.ok(deck.enabled,'deck did not return');
  damage(0);
 },{props:{respawn:'seconds',respawnTime:.75,range:3,speed:1}});
}
// The old four-second approach recorded two hearts against each of
// these safe decks. Verify actual landings after respecting zero damage.
for(const [type,height] of [['star_shuttlebug',.7],['star_sweepbot',1.1]]){
 await check(type,'safe-deck',({e,p,tick,place,damage})=>{
  tick(6);place(point(e,0,height+.43,0));let ride=0;
  for(let i=0;i<72;i++){tick();if(riding(p,e))ride++}
  assert.ok(ride>51,'ride '+ride);damage(0);return 'ride='+ride+'/72';
 },{props:{shape:'line',length:5,dock:1.5,dump:false}});
}
finish();
