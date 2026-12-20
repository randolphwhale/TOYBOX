// Read Dot's hint without entering the Mascot's attack range. Quantify drift
// of the distant court after settling, with even and uneven render intervals.
import assert from 'node:assert/strict';
import {engine,makeWorld} from './lib.mjs';
import {world} from '../../src/games/unboxing/w1/index.js';
const baseline=process.argv.includes('--baseline');
const {THREE}=await engine();
const f=x=>Math.round(x*10000)/10000,d=x=>f(x*180/Math.PI);
const span=a=>Math.max(...a)-Math.min(...a);
for(const pattern of [[60],[120,30,60,45,72,90,48,144]]){
 const w=await makeWorld(world.levels['w1-boss'],{aspect:1914/1038}),i=w.input,p=w.player,r=w.camera.rig,c=r.camera,hub=w.ctx._npcHub;
 const read=w.entities.find(e=>e._signReader)?._signReader;
 const tick=(dt=1/60)=>{w.update(dt);c.updateMatrixWorld(true)};
 const report={rates:pattern};
 try{
  assert(read,'reader');
  for(let j=0;j<36;j++)tick();
  i.simulateKey('KeyA',true);i.simulateKey('KeyW',true);
  for(let j=0;j<45&&!hub.near;j++)tick();
  i.simulateKey('KeyA',false);i.simulateKey('KeyW',false);
  for(let j=0;j<22;j++)tick();
  report.at=p.pos.toArray().map(f);report.boss=!!r.bossT;report.from=d(r.yaw);
  assert(hub.near===read,'did not reach sign at '+report.at);
  i.simulateKey('KeyE',true);tick();i.simulateKey('KeyE',false);
  assert(hub.panel?.owner===read,'failed to open');
  const positions=[],rates=[],bearing=[],lens=[],width=[],step=[],look=[];
  for(let t=0,j=0;t<6.75;j++){
   const dt=1/pattern[j%pattern.length];tick(dt);t+=dt;
   assert(hub.panel?.owner===read&&!p.dead,'unexpected interruption at '+f(t));
   if(t<1.25)continue;
   if(!positions.length){
    // Fixed landmark on the horizon, forty metres down the first measured sightline.
    const axis=c.getWorldDirection(new THREE.Vector3());axis.y=0;axis.normalize();
    look.push(c.position.clone().addScaledVector(axis,40));
   }
   const pixel=look[0].clone().project(c).x*957;
   if(positions.length)step.push(Math.abs(pixel-positions.at(-1)));
   positions.push(pixel);rates.push(r.autoRate);bearing.push(r.yaw);lens.push(c.position.x);width.push(c.fov);
  }
  Object.assign(report,{ticks:positions.length,reading:d(r.yaw),optical:!!r.readView,
   pixelRange:f(span(positions)),pixelStep:f(Math.max(...step)),yawSpanDeg:d(span(bearing)),autoDegSec:rates.map(Math.abs).reduce((a,b)=>Math.max(a,d(b)),0),
   eyeXRange:f(span(lens)),fovSpan:f(span(width))});
  hub.closePanel();for(let j=0;j<60;j++)tick();
  report.released=d(r.yaw);report.bossAfter=!!r.bossT;
  console.log(JSON.stringify(report));
  if(!baseline){
   assert(report.pixelRange<.5&&report.pixelStep<.05,'unstable skyline');
   assert(!report.optical&&Math.abs(report.reading-report.from)<.04,'overrode the boss camera');
   assert(report.bossAfter&&!w._pErr&&!w.entities.some(e=>e._errd));
  }
 }finally{w.dispose()}
}
