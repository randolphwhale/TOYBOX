// Trace the opening sign in The Unbeaten Mascot. A free-running camera
// must not tug against a conversation when render cadence varies.
import {engine,makeWorld,seedRandom,silence} from './lib.mjs';
import {world as w1} from '../../src/games/unboxing/w1/index.js';
import assert from 'node:assert/strict';
const level=w1.levels['w1-boss'],{registry,THREE}=await engine();
await registry.ensureFor(level);
const n=v=>+v.toFixed(6),rad=180/Math.PI;
const stub=seedRandom(85);
async function run(cadence,{yaw=0,real=true,noBoss=false,trace=false}={}){
 const q=silence();
 let w;try{w=await makeWorld(level,{aspect:1914/936})}finally{q.restore()}
 try{
  const i=w.input,p=w.player,c=w.camera,r=c.rig,cam=c.camera;
  const k=(s,on=true)=>i.simulateKey(s,on),t=(f=1)=>{while(f-->0)w.update(1/60)};
  t(15);k('KeyA');k('KeyW');t(19);k('KeyA',false);k('KeyW',false);t(35);
  const hub=w.ctx._npcHub;
  if(trace)console.log('at',p.pos.toArray(),p.yaw,c.yaw,hub?.near?.pos,r.bossT);
  assert(hub?.near&&r.bossT);
  if(yaw)c.yaw=yaw;
  if(noBoss){r._boss.noBossFrame=true;r._bossScan=0}
  const before=c.yaw;
  k('KeyE');t();k('KeyE',false);
  assert(hub.panel?.owner?.isSign&&w.ctx.paused);
  if(!real)hub.panel.owner.isSign=false;
  const loc=p.pos.clone(),mark=new THREE.Vector3(13,5,-8);
  let last,biggest=0,drift=0,elapsed=0,motion=0,ns=0;
  const x=[],y=[],ys=[],rates=[];
  for(let j=0;elapsed<7;j++){
   const dt=1/cadence[j%cadence.length];elapsed+=dt;w.update(dt);
   cam.updateMatrixWorld();
   const screen=mark.clone().project(cam);
   screen.x*=957;screen.y*=468;screen.z=0;
   drift=Math.max(drift,p.pos.distanceTo(loc));
   if(elapsed>2.5){
    const shift=last?last.distanceTo(screen):0;
    if(shift>.25)ns++;motion+=shift;
    biggest=Math.max(biggest,shift);x.push(screen.x);y.push(screen.y);ys.push(c.yaw*rad);rates.push(r.autoRate);
    last=screen;
   }
   if(trace&&(j%50===0||j>=160&&j<167))console.log(j,dt,n(c.yaw),n(r.autoRate),r.bossT,n(r.shakeT),n(screen.x),n(screen.y),p.state);
  }
  const during=c.yaw;
  const span=a=>n(Math.max(...a)-Math.min(...a));
  assert(hub.panel&&w.ctx.paused);
  hub.closePanel();
  let peakRate=0;
  for(let j=0;j<180;j++){const y0=c.yaw;t();peakRate=Math.max(peakRate,Math.abs(c.yaw-y0)*60)}
  const d={cadence,real,noBoss,yaw,approach:n(before*rad),paused:n(during*rad),released:n(c.yaw*rad),player:n(drift),px:[span(x),span(y)],jump:n(biggest),motion:n(motion),unstable:ns,yawRange:span(ys),rate:n(Math.max(...rates.map(Math.abs))),maxExitRate:n(peakRate)};
  console.log(JSON.stringify(d));return d;
 }finally{w.dispose()}
}
const mixed=[60,30,45,60,20,90,48,80,35,50,120,60];
try{
 const rows=[];
 rows.push(await run(mixed,{trace:true}));
 for(const cad of [[60],[20],[120]])rows.push(await run(cad));
 rows.push(await run(mixed,{noBoss:true}));
 rows.push(await run(mixed,{yaw:1.3}));
 rows.push(await run(mixed,{real:false}));
 if(!process.argv.includes('--baseline')){
  for(const d of rows){
   assert(d.player<1e-5 && d.px[0]<.12 && d.px[1]<.12 && d.jump<.05 && d.rate<.001);
   if(d.yaw===1.3||!d.real)assert(d.released<d.paused-8&&d.maxExitRate<2.2);
  }
  console.log('PASS Mascot stationary conversation and boss recovery',rows.length);
 }
} finally {stub()}
