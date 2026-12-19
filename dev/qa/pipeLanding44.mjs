// Run after Build 40 sockets and Build 42's playerTeleported event. Compare the same passage with
// no obstruction, an obstacle touching only the parcel, and the obstacle left
// in place with no parcel. Actual world ticks use the normal fixed step.
import assert from 'node:assert/strict';
import {Vector3 as V} from 'three';
import {vectors} from '../../src/parts/gravity.js';
import {carryBob, carryOffset} from '../../src/play/player/sockets.js';
import {engine, makeWorld, setInput, stubInput} from './lib.mjs';
const {registry}=await engine();
await registry.ensureAll();
let seq=0, worlds=0, failures=0, maxSocketError=0;
const part=(type,pos,props={},rot=0,scale=[1,1,1],yaw=0)=>({id:'dock'+ ++seq,type,pos,scale,yaw,rot,props});
const close=(x,t,d=1e-6)=>assert(Math.abs(x-t)<d,x+' expected '+t+' ±'+d);
const mounted=['travel_trotter','travel_bounder'];
const parcels=['base_crate','stomp_traffic_cone'];

function makeCourse(shape,direction,parcel,wall) {
  const yaw=shape==='oblique'?37:0;
  function point(z,y=0){return [Math.sin(yaw*Math.PI/180)*z,y,Math.cos(yaw*Math.PI/180)*z];}
  const pipe=(k,z,y,rot)=>part('glass_'+k,point(z,y),{},rot,undefined,yaw);
  const down=shape==='shaft-down', rise=shape==='shaft-up';
  const course=[part('start',down?point(13,8.1):point(-5,.1)),part('block',[0,direction?-5:-1,0],{},0,[28,1,28])];
  if(down)course.push(pipe('mouth',8,8,2),pipe('drop',4,8,0),pipe('shaft',4,4,0));
  else if(rise)course.push(pipe('mouth',0,0,0),pipe('rise',4,0,0),pipe('shaft',4,4,0));
  else course.push(pipe('mouth',0,0,0),pipe('tube',4,0,0),pipe('mouth',8,0,2));
  // The centre crosses this boundary in the final half metre. A clearance
  // preview may not emit the signal, even if the field turns the parcel.
  if(direction)course.push(part('gravity_field',rise?point(4,7.43):down?point(4,-7.07):point(16.25,-1),{direction,entered:'G'},0,undefined,yaw));
  if(parcel)course.push(part(parcel,[3,down?8:0,-3]));
  if(wall)course.push(part('block',wall,{},0,[.11,.2,.11]));
  return {name:'Dock clearance',version:1,settings:{killY:-50},parts:course};
}

async function trial(label,c,fn) {
  const w=await makeWorld(c), p=w.player, net=w.pipes, i=stubInput();
  setInput(w,i);
  const find=type=>w.entities.find(e=>e.part.type===type);
  const tick=(n=1)=>{for(let k=0;k<n;k++){w.update(1/120);i.clearEdges();}};
  const enter=()=>{
    p.pos.copy(net.docks[0].lip.at);p.pos.y-=.78;
    p.vel.set(0,0,0);tick();assert(net.ride&&p.isHeldBy('glass'),'entry');
  };
  const finish=()=>{
    for(let k=0;k<340&&net.ride;k++)tick();
    assert(!net.ride&&!p.held&&!p.dead,'released');
  };
  try{worlds++;return fn({w,p,net,i,tick,enter,finish,find});}
  catch(error){failures++;console.error('FAIL',label,'at',p.pos.toArray().map(x=>+x.toFixed(3)),error.message.split('\n')[0]);}
  finally{w.dispose();}
}

function socket(p,prop) {
  const q=p.gravityFrame?.q;
  const bob=p.grounded?Math.abs(Math.sin(p.model?.phase??0))*carryBob:0;
  const at=carryOffset(p,prop,p.yaw,bob,new V());
  if(q)at.applyQuaternion(q);
  at.add(p.pos);
  const error=prop.pos.distanceTo(at);
  assert.equal(prop.carriedBy,p);assert.equal(p.loadout.carry.item,prop);
  maxSocketError=Math.max(error,maxSocketError);
  close(error,0);
}

for(const shape of ['line','oblique','shaft-up','shaft-down'])for(const direction of Object.keys(vectors))for(const parcel of parcels){
  const label=[shape,direction,parcel].join(' ');
  let wall;
  const before=failures;
  for(const mode of ['clear','parcel','body']){
    const cargo=mode==='body'?null:parcel;
    if(mode!=='clear'&&!wall)break;
    await trial(label+' '+mode,makeCourse(shape,direction,cargo,wall),({w,p,net,tick,enter,finish,find})=>{
      let entered=0;w.signals.on('G',on=>{if(on)entered++;});
      const item=cargo&&find(cargo);
      if(item)assert(p.loadout.carry.pickUp(item));
      enter();tick(50);if(item)socket(p,item);
      finish();if(item)socket(p,item);
      const source=net.docks[0].lip.at;
      if(mode==='parcel'){
        assert(p.pos.distanceTo(source)<1.3,'did not return');
        assert.equal(entered,0,'preview pulsed');
        return;
      }
      assert(p.pos.distanceTo(source)>5,'missed outlet');
      assert.equal(entered,1,'wrong number of field entries');
      const up=new V(0,1,0);
      if(p.gravityFrame)up.applyQuaternion(p.gravityFrame.q);
      close(up.distanceTo(new V(...vectors[direction]).negate()),0);
      if(item){
        const at=item.pos.clone().addScaledVector(up,item.body.height*.5);
        wall=[at.x,at.y-.1,at.z];
      }
      tick(2);if(item)socket(p,item);
      assert.equal(entered,1,'field chattered');
    });
  }
  if(failures===before)console.log('PASS',label,'clear, parcel blocked, body clear');
}

// A conventional floor under the dock is itself an obstruction for an
// inverted overhead parcel, even though the inverted passenger fits.
for(const parcel of [null,...parcels]){
  const c=makeCourse('line','up',parcel);
  c.parts[1].pos[1]=-1;
  const label='inverted deck '+(parcel||'body');
  await trial(label,c,({p,net,enter,finish,find})=>{
    if(parcel)assert(p.loadout.carry.pickUp(find(parcel)));
    enter();finish();
    if(parcel==='base_crate')assert(p.pos.distanceTo(net.docks[0].lip.at)<1.3);
    else assert(p.pos.z>10);
    console.log('PASS',label,parcel==='base_crate'?'returned':'released');
  });
}
for(const parcel of parcels){
  const c=makeCourse('line',null,parcel);
  c.parts[1].pos[1]=-5;
  c.parts.push(part('gravity_planet',[9,-6.82,10.52],{reach:3}));
  const label='planet '+parcel;
  await trial(label,c,({p,net,tick,enter,finish,find})=>{
    const item=find(parcel);assert(p.loadout.carry.pickUp(item));
    enter();finish();
    assert(p.pos.z>10&&p.gravityFrame?.orbit);
    socket(p,item);
    const orientation=p.gravityFrame.q.clone();tick(3);
    assert(p.gravityFrame?.orbit&&!p.dead&&p.gravityFrame.q.angleTo(orientation)<.15);
    socket(p,item);
    console.log('PASS',label);
  });
}

for(const type of mounted)for(const mode of ['before','during']){
  const label='mount '+type+' '+mode;
  await trial(label,makeCourse('line',null,type),({p,net,find,tick,enter})=>{
    const ride=find(type);
    if(mode==='during'){enter();tick(15);}
    assert(p.mount(ride));
    if(mode==='before'){
      const desired=net.docks[0].lip.at.clone().add(new V(0,-.78,0));
      ride.pos.add(desired.sub(p.pos));p._seat();
    }
    tick(5);
    assert(!net.ride&&!p.isHeldBy('glass')&&p.mounted===ride);
    console.log('PASS',label);
  });
}
await trial('same-place teleport',makeCourse('line'),({p,net,tick,enter})=>{
  enter();tick(40);
  p.teleport(p.pos.clone(),p.yaw,true);
  assert(!net.ride&&!p.isHeldBy('glass'));
  console.log('PASS same-place teleport');
});
// The destination plane is 1.52 m beyond the lip release point. A wall
// halfway between leaves both endpoints clear but prevents a lane correction.
for(const [label,wallZ,high,crate,accept] of [
  ['clear',null,false,true,true],
  ['plane',-12,false,false,false],
  ['between',-12.75,false,false,false],
  ['lip',-13.5,false,false,false],
  ['overhead with empty hands',-12.75,true,false,true],
  ['overhead with cargo',-12.75,true,true,false],
]){
  const pieces=[part('start',[0,.02,-3]),part('block',[0,-1,0],{},0,[35,1,80]),
    part('glass_mouth',[0,0,-7],{},2),part('glass_mouth',[0,0,-11],{mode:'exit'})];
  if(wallZ)pieces.push(part('block',[0,high?2.22:0,wallZ],{},0,[6,high ? .18 : 5,.07]));
  if(crate)pieces.push(part('base_crate',[3,0,-3]));
  const c={version:1,name:'Layer spacing',settings:{killY:-100},parts:pieces,
    ext:{view:{preset:'side',side:{axis:90,flip:true,spacing:9,layers:3}}}};
  await trial('layer '+label,c,({p,w,tick,enter,finish,find})=>{
    const v=w.ctx.kits.view, events=[], fire=w.ctx.rules.fire.bind(w.ctx.rules);
    w.ctx.rules.fire=(key,data)=>{if(key==='layerChanged')events.push(data);return fire(key,data);};
    tick(60);
    const item=crate&&find('base_crate');
    if(item)assert(p.loadout.carry.pickUp(item));
    enter();finish();
    if(item)socket(p,item);
    assert.equal(v.layer,accept?1:0);
    assert.deepEqual(events,accept?[{group:'2',value:'2'}]:[]);
    tick(240);close(p.pos.z,accept?-12:-3,.055);
    if(item)socket(p,item);
    console.log('PASS layer',label,accept?'aligned':'returned');
  });
}
assert.equal(failures,0);
console.log('PASS',worlds,'landing and ownership worlds, maximum carry offset error',maxSocketError.toExponential(3));
