import assert from 'node:assert/strict';
import {pt,sim,course,THREE} from './world.mjs';
const ride=(id,yaw=0,scale=1)=>pt('horse','home_f_'+id,[0,1,0],{rideTime:2.4,rideDone:'R'},yaw,scale);
const on=(s,z)=>{
  const c=s.H.first('furniture'),a=c.ent.yaw;
  s.spot([Math.sin(a)*z,1.02,Math.cos(a)*z],a+(z>0?Math.PI:0));
  assert.equal(s.H.near?.f.id,c.f.id);s.inp.action.pressed=true;s.tick(4);
  return c;
};
const stationary=s=>{
  assert(!s.p.isHeldBy('homeSeat'));assert(!s.D.seat);assert(!s.p.dead);
  assert(s.w.ctx.world.canStand(s.p.pos,s.p.radius,s.p.height));
};
function cue(s){
  const signals=[],notes=[],events=[];let voices=0;
  s.w.ctx.signals.pulse=k=>signals.push(k);
  s.w.ctx.events.on('homeRide',e=>events.push(e.id));
  s.w.ctx.music={note:q=>{notes.push(q);voices++;let stopped=false;return ()=>{if(!stopped)voices--;stopped=true;};}};
  return {signals,notes,events,voices:()=>voices};
}
for(const id of ['base_rocking_horse','bigtop_carousel']){
  for(const [yaw,scale] of [[0,1],[124.4,1.25]]){
    const s=await sim(course('Ride '+id+yaw,[ride(id,yaw,scale)])),{p,D,H,inp,tick}=s;
    const {signals,notes,events,voices}=cue(s);
    const c=on(s,1.36*scale),anchor=c.ent.object3D.getObjectByName('animSaddle');
    assert(p.isHeldBy('homeSeat'));assert.equal(H.near.label(),'Hop off');
    assert(D.seat.ride);assert(Math.abs(p.model.tgt.legLZ)>.5);
    let error=0;
    const start=p.pos.clone(),direction=p.yaw;
    let travel=0;
    for(let i=0;i<110;i++){
      tick(1);assert.equal(p.state,'held');assert(D.seat);
      error=Math.max(error,anchor.getWorldPosition(new THREE.Vector3()).distanceTo(p.pos));
      travel=Math.max(travel,p.pos.distanceTo(start));
    }
    assert(error<.001,'saddle error '+error);assert(travel>.02);
    if(id==='bigtop_carousel'){
      assert(Math.abs(direction-p.yaw)>2.8);assert.deepEqual(notes.slice(0,4),[0,4,7,12]);assert.equal(voices(),1);
    }
    tick(40);stationary(s);assert.equal(voices(),0);assert.deepEqual(signals,['R']);assert.deepEqual(events,[id]);
    const where=p.pos.clone();
    on(s,1.36*scale);tick(11);
    inp.jump.pressed=true;tick(3);stationary(s);assert.equal(voices(),0);assert.deepEqual(signals,['R']);
    assert(p.vel.y>0&&p.pos.y>where.y);
    tick(40);stationary(s);assert(p.grounded);assert(p.pos.distanceTo(where)<.03);
    on(s,1.36*scale);tick(8);inp.action.pressed=true;tick(3);stationary(s);
    assert.equal(voices(),0);assert.deepEqual(events,[id]);
    on(s,1.36*scale);tick(8);c.ent.setActive(false);tick(3);stationary(s);assert.equal(voices(),0);
    s.done();
    console.log('PASS',id,'yaw',yaw,'scale',scale,'max seat error',error,'travel',travel.toFixed(3),'finish, jump, action, deactivate and note cleanup');
  }
}
for(const [yaw,scale] of [[0,1],[-32.5,1.45]]){
  const s=await sim(course('Slide '+yaw,[ride('base_slide',yaw,scale)])),{p,D,tick}=s;
  const {signals}=cue(s);
  const c=on(s,-1.95*scale);assert(p.isHeldBy('homeSeat'));
  const at=()=>Math.sin(c.ent.yaw)*p.pos.x+Math.cos(c.ent.yaw)*p.pos.z;
  const v0=at(),y0=p.pos.y;
  tick(25);assert(D.seat);const v1=at(),y1=p.pos.y;
  tick(20);assert(D.seat);const v2=at(),y2=p.pos.y;
  assert(v2-v1>v1-v0&&v0<v1&&y0>y1&&y1>y2);
  tick(70);stationary(s);assert(at()>scale*1.25+.39);assert.deepEqual(signals,['R']);
  assert(p.grounded);s.done();
  console.log('PASS slide follows its slope, accelerates and leaves forward on safe ground',yaw,scale);
}
{
  const s=await sim(course('Blocked slide',[ride('base_slide'),pt('b','block',[0,1,2.4])]));
  const {signals}=cue(s),toasts=[];s.H.toast=t=>toasts.push(t);
  on(s,-1.95);stationary(s);assert.deepEqual(signals,[]);assert.match(toasts.at(-1),/landing/);
  s.done();
  console.log('PASS blocked end refuses the ride');
}
{
  const s=await sim(course('Ride release',[ride('bigtop_carousel')]));
  const {signals,voices}=cue(s);on(s,1.36);s.tick(5);s.w.ctx.despawn(s.H.first('furniture').ent);
  s.tick(2);stationary(s);assert.equal(voices(),0);assert.deepEqual(signals,[]);s.done();
  console.log('PASS active rider released when component disappears');
}
for(const danger of [pt('c','spikes',[0,.694,2.45]),pt('v','gravity_field',[0,0,3],{direction:'right'},0,[.25,.54,.265])]){
  const s=await sim(course('Danger toward exit',[ride('base_slide'),danger]));
  const {signals}=cue(s),toasts=[];s.H.toast=t=>toasts.push(t);
  on(s,-1.95);stationary(s);assert.deepEqual(signals,[]);assert.match(toasts.at(-1),/landing/);
  s.done();console.log('PASS refuses slide exit on',danger.type);
}
{
  const s=await sim(course('Door shut',[ride('base_rocking_horse'),pt('x','block',[0,1,1.72])]));
  const b=s.w.entities.find(e=>e.part?.id==='x');b.setActive(false);
  on(s,1.36);assert(s.D.seat);
  b.setActive(true);s.tick(150);stationary(s);
  assert(s.p.grounded&&s.p.pos.distanceTo(b.pos)>1);
  s.done();console.log('PASS a moving obstacle occupies the start, seat finds another safe position');
}
{
  const s=await sim(course('Reduced motion',[ride('bigtop_carousel')]));
  const {signals}=cue(s),orig=globalThis.document;
  globalThis.document={documentElement:{dataset:{tbReduceMotion:''}}};
  try{
    on(s,1.36);const a=s.p.pos.clone(),yaw=s.p.yaw;
    s.tick(85);assert(a.equals(s.p.pos));assert.equal(yaw,s.p.yaw);
    s.inp.move.z=.9;s.tick(4);stationary(s);assert.deepEqual(signals,[]);
  }finally{globalThis.document=orig;s.done();}
  console.log('PASS reduced motion silences nonessential spin and bob while preserving dismount');
}
