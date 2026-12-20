import assert from 'node:assert/strict';
import {sim,course,pt,registry} from './world.mjs';
import {padHeight} from '../../../src/parts/homePlay.js';
const ids=['base_trampoline','base_swing_set','canopy_vineswing','bunk9_gravpad','clover_springsofa','stomp_manhole_rug','gloom_bat_rug',
  ...['moon','eye','octo','planet','alien','saucer','lava','jelly'].map(k=>'odd_'+k)];
const {FURNITURE}=await import('../../../src/parts/kit_home.js');
for(const f of FURNITURE)if(f.verb==='bounce')assert(ids.includes(f.id),f.id);
const make=(id,props={},yaw=0,scale=1)=>pt('boing','home_f_'+id,[0,1,0],props,yaw,scale);
const events=(s,name='homeBounce')=>{
  const signals=[],fires=[];
  s.w.ctx.signals.pulse=k=>signals.push(k);
  s.w.ctx.events.on(name,e=>fires.push(e));
  return {signals,fires};
};
const use=s=>{s.inp.action.pressed=true;s.tick(2);};
const at=(c,x,z,y=0)=>{
  const {ent:e}=c,a=e.yaw;
  return [(x*Math.cos(a)+z*Math.sin(a))*e.scale.x,1+y*e.scale.y,(z*Math.cos(a)-x*Math.sin(a))*e.scale.z];
};
for(const id of ids){
  const def=registry.getDef('home_f_'+id);
  for(const k of ['springMode','springOutput','springPower'])assert(def.props[k]);
  const old=await sim(course('Old springs',[make(id)])),c=old.H.first('furniture');
  const {fires}=events(old);
  old.spot([0,1.4,0]);old.tick(35);assert(!fires.length&&old.p.grounded);
  use(old);if(id==='clover_springsofa')old.H.panels.lastArgs[2]('usual');
  assert.equal(fires.length,1,id);
  assert.equal(fires[0].vy,id==='bunk9_gravpad'?24:18);
  assert(old.p.vel.y>12);old.done();
}
console.log('PASS fifteen hand-operated springs retain the previous launch speeds');
for(const id of ids){
  const s=await sim(course('Jump pad',[make(id,{springMode:'on landing',springOutput:'P',springPower:9.5},44,1.31)]));
  const {p,H,tick}=s,c=H.first('furniture'),h=padHeight(c.f);
  const {signals,fires}=events(s),x=id==='base_swing_set'?-.54:0;
  let place;
  s.w.ctx.events.on('homeBounce',()=>place=p.pos.y);
  p.teleport(at(c,x,0,h+1.56),c.ent.yaw);
  for(let j=0;j<65&&!fires.length;j++)tick(1);
  assert.equal(fires.length,1,id);assert.equal(fires[0].vy,9.5);
  assert(Math.abs(place-1-h*1.31)<.055,id+' '+place+' expected '+(1+h*1.31));
  assert.deepEqual(signals,['P']);assert(p.vel.y>8);
  tick(9);
  if(id==='base_swing_set'){
    const find=key=>c.ent.object3D.getObjectByName('animSwing'+key);
    assert(find('L').rotation.x>.028&&!find('R').rotation.x);
  }
  if(id==='canopy_vineswing')assert(c.ent.object3D.getObjectByName('animSwing').rotation.x>.014);
  if(id==='clover_springsofa')assert(c.ent.object3D.getObjectByName('animFoam').scale.y>1.025);
  if(id==='gloom_bat_rug')assert(c.ent.object3D.getObjectByName('animBatL').rotation.z<0);
  if(id==='stomp_manhole_rug')assert(c.ent.object3D.getObjectByName('animManhole').position.y>.032);
  tick(65);assert(signals.length>=2,id+' did not rearm');
  assert.equal(signals.length,fires.length);s.done();
  console.log('PASS',id,'rotated and scaled touchdown, emitted once then rearmed',fires.length);
}
for(const id of ['gloom_bat_rug','stomp_manhole_rug']){
  const s=await sim(course('Step',[make(id,{springMode:'on step',springPower:8,springOutput:'S'},-83)]));
  const c=s.H.first('furniture'),a=c.ent.yaw;
  const {signals}=events(s);
  s.spot(at(c,0,1.5),a+Math.PI);
  for(let j=0;j<30&&!signals.length;j++)s.run(a+Math.PI,1);
  s.stop();assert.deepEqual(signals,['S']);
  s.tick(100);assert(s.p.grounded);assert.deepEqual(signals,['S']);
  s.spot(at(c,0,2));s.spot(at(c,0,0));assert.deepEqual(signals,['S','S']);
  s.done();
}
console.log('PASS stepping on either mat triggers once, leaving and returning works');
{
  const s=await sim(course('Study',[make('clover_springsofa')]));
  const {H,D,tick}=s;
  const hours=[];H.sleep=({hours:n})=>hours.push(n);
  s.spot([0,1,.94],Math.PI);use(s);H.panels.lastArgs[2]('sit');tick(3);
  assert(D.seat&&s.p.isHeldBy('homeSeat'));assert.equal(H.near.label(),'Stand up');
  use(s);assert(!D.seat);use(s);H.panels.lastArgs[2]('nap');assert.deepEqual(hours,[3]);s.done();
  console.log('PASS Springy Sofa rests, releases, offers a three-hour nap and retains direct launch');
}
{
  const s=await sim(course('Toy city',[make('stomp_city_model_table',{targetSignal:'T'},21,1.27)]));
  const c=s.H.first('furniture');
  const {signals,fires}=events(s,'homeStomp');
  s.p.teleport(at(c,-.476,-.314,2.48),c.ent.yaw);
  for(let j=0;j<70&&!signals.length;j++)s.tick(1);
  assert.deepEqual(signals,['T']);assert(!fires[0].manual);assert(s.p.grounded);
  const towers=[];c.ent.object3D.traverse(a=>{if(a.name==='animTown')towers.push(a);});
  assert.equal(towers.length,9);s.tick(9);
  assert(towers[0].scale.y<.4&&towers.at(-1).scale.y===1);
  s.tick(12);assert(towers.at(-1).scale.y<.56&&towers[0].scale.y>.95);
  s.tick(41);assert(towers.every(t=>t.scale.y===1));use(s);assert(fires[1].manual);
  assert.deepEqual(signals,['T','T']);s.done();
  console.log('PASS physical and manual city stomps, first tower to last, no duplicate output, restored skyline');
}
{
  const s=await sim(course('Fortunes',[make('gloom_crystal_ball_table')]));
  const toasts=[];s.H.toast=t=>toasts.push(t);
  s.spot([0,1,1.17],Math.PI);use(s);
  assert(toasts.includes(s.H.forecastLine()));assert(s.H.first('furniture').spin>2);s.done();
  console.log('PASS the fortuneteller shares the actual weather forecast');
}
{
  const s=await sim(course('Raven',[make('gloom_raven_perch')]));
  const c=s.H.first('furniture'),eyes=c.ent.object3D.getObjectByName('animBlink');
  s.spot([0,1,1.15],Math.PI);c.t=Math.PI/(2*1.733);c.tick(0);assert.equal(eyes.scale.y,1);
  s.p.yaw=0;c.tick(0);assert(eyes.scale.y<.15);s.done();
  console.log('PASS a sleepy raven blinks when the player looks away');
}
{
  const room=pt('r','home_room',[0,1,0],{name:'Tumble',layout:'empty',$homeId:'spring'});
  const spring=make('base_trampoline',{springMode:'on landing',springPower:16,springOutput:'K'},55.5,1.05);
  spring.pos[1]=1.2;
  const s=await sim(course('Store',[room,spring]));
  const z=s.D.zones()[0],r=z.data().items[0];
  assert.equal(r[8].props.springMode,'on landing');assert.equal(r[8].props.springPower,16);
  s.D.rebuild(z);const live=z.live[0].ent;
  assert.equal(live.part.props.springOutput,'K');assert.equal(live.colliders.length,1);assert(live.colliders[0].flags.oneWay);s.done();
  console.log('PASS room adoption and rebuild preserve automatic pad settings');
}
