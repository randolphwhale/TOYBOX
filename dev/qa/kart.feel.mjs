// Measurements through a mounted kart. Keyboard diagonals and the edges of
// the analogue stick are normalised to a unit circle by Input.poll().
import assert from 'node:assert/strict';
import { makeWorld, stubInput, setInput, heavySlot } from './lib.mjs';
heavySlot('kart-feel');
const part=(type,pos,scale=[1,1,1],props={})=>({id:type,type,pos,scale,props,rot:0,yaw:0});
const lvl={version:1,name:'Handling pad',settings:{killY:-50,kartDrive:'old'},parts:[
  part('ground_slab',[0,0,0],[48,1,48]),
  part('kart_racer',[0,1,-40]),part('start',[5,1,-40])
]};
const w=await makeWorld(lvl,{noBatch:true}), input=stubInput(); setInput(w,input);
const kart=w.entities.find(x=>x.isKart), k=kart.kb;
w.player.mount(kart);
const move=(x,z,n=1)=>{
  const len=Math.max(1,Math.hypot(x,z));
  input.move.x=x/len; input.move.z=z/len;
  for(let i=0;i<n;i++)w.update(1/60);
};
move(0,0,10);
const top=k.topBase();
let t90=0;
while(k.speed<top*.90 && t90<240) {move(0,1);t90++;}
move(0,1,60);
const initial=k.yaw;
move(1,1,4);
const tap=Math.abs(k.yaw-initial)*180/Math.PI;
move(1,1,56);
const turn=Math.abs(k.yaw-initial)*180/Math.PI;
const speed=k.speed/top;
input.crouch.held=true;
move(1,1,42);
const tier=k.tier;
input.crouch.held=false;
move(0,1,6);
const turbo=k.boostT;
move(0,1,90);
move(0,-1,100);
const reverseGap=Math.acos(Math.cos(w.camera.yaw-k.yaw))*180/Math.PI;
let recovery=0;
while(k.speed<0 && recovery<80) {move(0,1);recovery++;}
console.log({top,t90:t90/60,tap,turn,speed,tier,turbo,reverseGap,recovery:recovery/60});
w.dispose();
assert.ok(t90<2.25*60,'slow launch');
assert.ok(tap>1 && tap<5,'tap correction');
assert.ok(turn>72 && turn<105,'corner authority');
assert.ok(speed>.95,'losing throttle in a corner');
assert.ok(tier>=1 && turbo>0,'no turbo for a full corner');
assert.ok(reverseGap<25 && recovery<18,'reverse control or camera');

// Also drive each maker-supplied gravity pattern with a real mounted camera.
// The driver holds no steering at all, including while stopping upside down.
const {gravityPresets,DECK_Y,FLAG}=await import('../../src/parts/kit_kart_track.js');
for(const [name,route] of Object.entries(gravityPresets)){
  const world=await makeWorld({version:1,name,settings:{killY:-130},parts:[
    part('kt_gravity_run',[0,15,0],[1,1,1],{route,grip:'magnetic',width:12}),
    part('kart_racer',[0,15+DECK_Y,2]),part('start',[7,16,2])
  ]},{noBatch:true});
  const rider=world.entities.find(x=>x.isKart), b=rider.kb;
  const controls=stubInput();setInput(world,controls);
  world.player.mount(rider);
  const track=b.track, road=track.segs[0];
  assert.ok(road.flags.every(f=>f&FLAG.MAG));
  let maxSide=0, maxTurn=0, stopFrames=0, minUp=1, done=false, prev=null;
  for(let f=0; f<2600;f++){
    if(name==='Ceiling run' && b.up.y<-.95 && stopFrames<260){
      controls.move.z=b.speed>0.5 ? -1 : 0;stopFrames++;
    } else controls.move.z=1;
    world.update(1/60);
    assert.ok(Number.isFinite(b.pos.x+b.pos.y+b.pos.z));
    if(f<2)continue;
    const cam=world.camera.camera;
    maxSide=Math.max(maxSide,Math.abs(b.u));minUp=Math.min(minUp,b.up.y);
    if(prev)maxTurn=Math.max(maxTurn,prev.angleTo(cam.quaternion)*60);
    prev=cam.quaternion.clone();
    assert.equal(b.mode,'track',name);
    if(b.s>=road.len-1){done=true;break;}
  }
  console.log({name,maxSide,maxTurn,minUp,stopFrames,done});
  world.dispose();
  assert.ok(done && maxSide<0.2,name);
  if(name==='Ceiling run')assert.equal(stopFrames,260);
}

// A basic terrain Go-Kart needs the same independent pedals on its own.
{
  const simple=structuredClone(lvl);
  simple.parts[1]=part('kart',[0,1,-40]);
  const world=await makeWorld(simple,{noBatch:true});
  const controls=stubInput();setInput(world,controls);
  const car=world.entities.find(x=>x.part?.type==='kart');
  world.player.mount(car);
  function drive(x,z,n) {
    const r=Math.max(1,Math.hypot(x,z));
    controls.move.x=x/r;
    controls.move.z=z/r;
    for(let i=0;i<n;i++) world.update(1/60);
  }
  drive(0,1,100);
  drive(-1,1,60);
  const full=car.spd/car.max, angle=car.yaw*180/Math.PI;
  controls.crouch.held=true;
  drive(-1,1,48);
  const slide=car.slip;
  controls.crouch.held=false;
  drive(0,1,6);
  const boost=car.boost;
  drive(0,1,80);
  drive(0,-1,120);
  const back=Math.acos(Math.cos(world.camera.yaw-car.yaw))*180/Math.PI;
  console.log({basic:true,full,angle,slide,boost,back});
  world.dispose();
  assert.ok(full>.99 && angle>85 && angle<120 && slide<0 && boost>0 && back<25);
}
