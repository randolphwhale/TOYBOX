// Heat comes from the placed, switched burner. The timed kettle and jets
// have independent clocks and are checked separately, including cold gaps.
import {assert,check,mark,point,axis,up,riding,part,finish,fmt,frames,pos,V} from './special40-world.mjs';
import {heatAt,heatPuff} from '../../src/franchises/crumb/heat.js';
const hob='crumb_hob',boil='crumb_kettle_geyser',meter='crumb_thermometer',jelly='crumb_jelly_guard';
const kettle='crumb_kettle_puffer',huff='cw_huffkin',ring='gulch_cw_steam_kettle',signal='gulch_cw_signal_arm';
const battery='cloud_cw_broadside_battery',k='kart_racer';
const arc=(d,h=0)=>new V((16+h)*Math.cos(d/16),0,(16+h)*Math.sin(d/16));
for(const test of ['cold','hot','kart','legacy','chassis','miss','jump','boat','cooling','disable','upright','reenter']){
 await check(hob,test,({w,p,e,tick,place,damage,surface})=>{
  const fire=e.colliders[1],switchOn=()=>w.signals.set('stove',true);
  tick(12);
  if(test==='upright'){assert.ok(!e.gravityFrame&&!e._colTilt,'tilted when disabled');return}
  assert.ok(up(e).x>.999&&e._colTilt,'burner upright');
  if(test==='reenter'){
   const field=w.byId.get(surface==='sphere'?'gravity_planet':'cylinder');
   field.setActive(false);tick(4);assert.ok(!e.gravityFrame&&!e._colTilt,'stale tilt');
   field.setActive(true);tick(6);assert.ok(up(e).x>.999&&e._colTilt);return;
  }
  assert.ok(!e.on&&e.cold.visible&&!e.hot.visible&&!fire.enabled,'cold burner dangerous');
  if(test==='cold'){
   place(point(e,0,.6,0));tick(32);assert.ok(riding(p,e));damage(0);return;
  }
  switchOn();tick(46);
  const power=()=>heatAt(w.ctx,point(e,0,.5,0));
  assert.ok(e.on&&e.hot.visible&&!e.cold.visible&&fire.enabled&&power()>.8,'ignition failed');
  if(test==='disable'){e.setActive(false);tick();assert.ok(power()===0,'hidden burner still heating');return}
  if(test==='cooling'){
   w.signals.set('stove',false);tick(2);
   assert.ok(!fire.enabled&&power()>.4,'missing cooling tail');tick(90);assert.ok(power()<.05);
  }
  place(point(e,test==='chassis'?1.62:test==='miss'?2.35:0,test==='jump'?1.7:.54,0));
  tick(['jump','boat','chassis','miss'].includes(test)?2:24);
  damage(['jump','boat','cooling','miss'].includes(test)?0:1);
 },{props:{channel:'stove'},orient:test!=='upright',kart:test==='legacy'?'kart':test==='boat'?'boat':['kart','chassis','miss','jump'].includes(test)?k:null});
}
await check(boil,'live-hob-and-meter',({w,e,p,tick,place,damage})=>{
 tick(12);place(point(e,0,1.78,0));tick(39);damage(0);
 assert.ok(riding(p,e)&&!e.blowT&&!e.press&&!w.signals.get('hot'),'cold lid failed');
 w.signals.set('stove',true);
 let max=0,launch=-1,heat=0,steaming=false;
 for(let j=0;j<100;j++){
  tick();heat=Math.max(heat,e.heat);steaming ||= e.blowT>0;
  const speed=p.vel.dot(up(e));max=Math.max(max,speed);if(speed>15&&launch<0)launch=j;
 }
 assert.ok(steaming&&heat>.6&&w.signals.get('hot')&&max>17&&launch>24,'heat='+fmt(heat)+' speed='+fmt(max)+' launch='+launch);
 w.signals.set('stove',false);tick(104);
 assert.ok(e.blowT<=0&&!w.signals.get('hot')&&e.heat<.06,'did not cool');damage(0);
 return 'heat='+fmt(heat)+' speed='+fmt(max)+' launchFrame='+launch;
},{origin:[16.3,0,0],props:{boil:.55,blow:.55},extras:[part(hob,[16,0,0],{channel:'stove',radius:6}),part(meter,[16,0,2],{channel:'hot',threshold:.4})]});
await check(jelly,'hot-and-cold-guard',({w,e,tick,damage})=>{
 tick(26);assert.ok(!e.stompable&&e.rig.helm.visible);
 w.signals.set('stove',true);tick(51);
 assert.ok(e.stompable&&e.melt>2&&!e.rig.helm.visible,'armor stayed hard');
 w.signals.set('stove',false);tick(350);assert.ok(!e.stompable&&e.rig.helm.visible&&e.melt<=0,'armor never recovered');damage(0);
},{origin:[16.3,0,0],props:{width:1,depth:1,speed:.3},extras:[part(hob,[16,0,0],{channel:'stove',radius:6})]});
await check(meter,'local-puff',({w,e,p,tick,place,damage})=>{
 tick(4);place(point(e,0,0,1));tick();
 w.gravity.run(p,()=>heatPuff(w.ctx,p.pos,2.5,3,.7));
 tick(22);assert.ok(w.signals.get('heated'),'lost local puff');tick(60);
 assert.ok(!w.signals.get('heated'),'puff never cooled');damage(0);
},{props:{channel:'heated',threshold:.35}});
for(const test of ['idle','whistle','lift','scald','edge','high','chassis']){
 const scald=test!=='lift';
 await check(kettle,test,({e,p,tick,place,damage})=>{
  tick(test==='idle'?20:test==='whistle'?130:150);
  const safe=test==='idle'||test==='whistle',y=test==='high'?9.1:0;
  assert.equal(e.on,!safe);
  if(test==='whistle')assert.ok(e.warnK>0&&e.warnK<1,'no warning');
  if(!safe)assert.ok(e.rig.steam.visible,'missing steam');
  place(point(e,test==='edge'?1.55:test==='chassis'?1.1:0,y,1.72));
  const at=p.pos.clone();tick(test==='lift'?35:5);
  damage(test==='scald'||test==='chassis'?1:0);
  if(test==='lift'){
   const rise=p.pos.clone().sub(at).dot(up(e));assert.ok(rise>1.2,'lift '+fmt(rise));return 'rise='+fmt(rise);
  }
 },{props:{scald},kart:test==='chassis'?k:null});
}
for(const test of ['fire','frost','wind','water','behind','high','side','off','turn','sweep','kart']){
 const push=test==='wind'||test==='water',element=push||test==='frost'?test:'fire';
 await check(huff,test,({e,p,tick,place,damage})=>{
  tick(test==='off'?111:test==='turn'?182:test==='sweep'?45:4);
  const x=test==='side'?1.4:test==='kart'?.94:0;
  const z=test==='behind'?-2.2:2.65;
  place(point(e,x,test==='high'?1.65:.02,z));
  const start=p.pos.clone();tick(push?29:3);
  assert.equal(e.rig.jet.visible,test!=='off','jet visibility');
  const hit=['fire','frost','turn','sweep','kart'].includes(test);damage(hit?1:0);
  if(push){
   const d=p.pos.clone().sub(start).dot(axis(e,0,0,1));
   assert.ok(d>.4,'weak push '+fmt(d));return 'travel='+fmt(d);
  }
 },{props:{element,turn:test==='turn'?90:0,sweep:test==='sweep'?65:0},kart:test==='kart'?k:null});
}
for(const test of ['green','standing','duck','side','behind','over','tip','kart','swing-high']){
 await check(signal,test,({e,p,tick,place,input,damage})=>{
  tick(test==='green'?25:test==='swing-high'?130:100);
  const x=test==='behind'?-1.5:test==='tip'?4.8:test==='swing-high'?3.6:1.75;
  const at=point(e,x,test==='over'?2.3:.03,test==='side'?.9:0);
  if(test==='duck')input.crouch.held=true;
  if(test==='over'||test==='kart')tick(44);
  place(at);tick(['green','swing-high','over','kart'].includes(test)?3:51);
  if(test==='duck')assert.ok(p.body.height<1,'not crouched');
  damage(test==='standing'||test==='kart'?1:0);
 },{kart:test==='kart'?k:null});
}
for(const test of ['charge','crossing','jump','behind','kart','guide','hide','second-wave']){
 await check(ring,test,({e,p,tick,place,hits,damage,surface})=>{
  tick(frames(test==='charge'?.8:2.65));
  if(test==='charge'){assert.ok(!e.ring.visible);place(arc(5.6));tick(14);damage(0);return}
  if(test==='guide'){
   for(const m of e.extras){
    const a=m.geometry.attributes.position,world=v=>m.localToWorld(v);
    const samples=[];
    for(let i=0;i<a.count;i++)samples.push(world(new V().fromBufferAttribute(a,i)));
    const h=Math.max(...samples.map(q=>Math.abs(Math.hypot(q.x,q.z)-16)));
    const roof=Math.max(...samples.map(q=>Math.abs(q.length()-16)));
    const error=surface==='sphere'?roof:h;assert.ok(error<.24,'floating ring '+fmt(error));
   }
   return;
  }
  if(test==='hide'){e.setActive(false);tick();assert.ok(!e.extras.some(m=>m.visible),'disabled steam visible');return}
  assert.ok(e.ring.visible);
  const d=test==='behind'?3.5:test==='kart'?6.39:5.6;
  place(arc(d,test==='jump'?1.45:.04));tick(test==='kart'?1:4);
  damage(['jump','behind'].includes(test)?0:1);
  if(test==='second-wave'){
   place(arc(-9));tick(174);place(arc(5.6));tick(5);damage(2);
   assert.equal(hits.length,2);
  }
 },{kart:test==='kart'?k:null});
}
for(const test of ['flight','high','miss','impact','chassis','fuse','sync','disable','landing']){
 await check(battery,test,({e,tick,place,damage,hits})=>{
  tick(2);
  const spot=e.spots[0],m=spot.decal;
  if(test==='sync'){
   const fired=new Set();
   for(let i=0;i<frames(e._cycleLen);i++){tick();e.spots.forEach((s,j)=>{if(s.ball.visible)fired.add(j)})}
   assert.equal(fired.size,e.n,'not all cannons fired');return;
  }
  if(test==='fuse'){
   tick(frames(e._cycleLen-.2)-2);
   const f=e.rig.barrels.children.map(b=>b.getObjectByName('fuse').material.emissiveIntensity);
   assert.ok(f[0]>.5&&f.slice(1).every(v=>v<.25),'pre-wrap fuse '+f.map(fmt).join('/'));damage(0);return;
  }
  if(test==='disable'){
   e.setActive(false);tick(2);assert.ok(!e.extras.some(o=>o.visible),'disabled shot visible');return;
  }
  const normal=new V(0,1,0).applyQuaternion(m.quaternion);
  if(test==='landing'){
   tick(52);assert.ok(spot.ball.visible);
   const error=mark(spot.ball).distanceTo(mark(m).addScaledVector(normal,.29));
   assert.ok(error<.08,'landing offset '+fmt(error));return;
  }
  if(test==='flight'||test==='high'){
   tick(24);const at=mark(spot.ball).addScaledVector(up(e),test==='flight'?-.61:1.32);
   place(at);tick(2);damage(test==='flight'?1:0);return;
  }
  tick(48);const x=test==='miss'?2.2:test==='chassis'?1.62:0;
  place(mark(m).addScaledVector(axis(e,1,0,0),x));tick(10);
  const hit=test!=='miss';
  damage(hit?1:0);
  if(hit)return 'hit='+hits[0].time;
 },{props:{count:test==='fuse'||test==='sync'?3:1,range:7,flight:.9,step:.55,arc:2.7,rest:1,...(test==='sync'?{sync:'beat',beats:2}:{})},kart:test==='chassis'?k:null});
}
finish();
