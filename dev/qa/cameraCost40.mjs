// A timing probe, not a gameplay pass. Same steering and invulnerable
// timing fixture as v1_camera.test. Node 24+, no renderer, no FPS claims.
// Set TOYBOX_QA_LIB to the other checkout's dev/qa/lib.mjs for comparison.
import {pathToFileURL} from 'node:url';
import {strict as assert} from 'node:assert';
import {performance} from 'node:perf_hooks';
const {makeWorld,showcases,seedRandom,stubInput,setInput,silence}=await import(
  process.env.TOYBOX_QA_LIB?pathToFileURL(process.env.TOYBOX_QA_LIB).href:'./lib.mjs');
const cpu=process.threadCpuUsage;
assert(cpu,'Use Node 24 so the current JS thread can be measured separately');
const r=n=>+n.toFixed(4);
const avg=a=>a.reduce((n,b)=>n+b,0)/a.length;
function dist(samples){
 const s=samples.slice().sort((a,b)=>a-b);
 const p=k=>r(s[Math.ceil(k*s.length)-1]);
 return {mean:r(avg(s)),p50:p(.5),p95:p(.95),p99:p(.99),max:p(1)};
}
const cases=(await showcases('')).slice(0,6);
for(const sc of cases){
 const name=sc.key||sc.name;
 if(process.env.ONLY&&!name.includes(process.env.ONLY))continue;
 const restore=seedRandom(1),quiet=silence();
 let w;
 try{
  w=await makeWorld(sc.level,{scene:false});
  const i=stubInput();setInput(w,i);w.ctx.player.iframes=1e9;
  const rig=w.camera.rig,run=rig.update;
  const frames=[],calls=[],legacy=[],rays=[];
  let tick=0,skips=0,cutscene=0,stale=0;
  rig.update=function(...args){
    const inactive=!!this.ctx.cutscene||!this.ctx.player||!this.camera;
    if(this.ctx.cutscene)cutscene++;
    const start=cpu(),time=performance.now();
    const result=run.apply(this,args);
    const elapsed=performance.now()-time,used=cpu(start);
    if(inactive&&(this.stats.rays||this.stats.ms))stale++;
    calls.push({tick,inactive,elapsed:r(elapsed),cpu:r((used.user+used.system)/1000),rays:this.stats.rays});
    return result;
  };
  for(;tick<600;tick++){
   i.move.z=tick%300<270?1:0;
   i.move.x=Math.sin(tick/50)*.35;
   const n=calls.length,begin=performance.now();w.update(1/60);frames.push(performance.now()-begin);
   if(n===calls.length){skips++;if(rig.stats.ms||rig.stats.rays)stale++}
   if(tick<599){legacy.push(rig.stats.ms);rays.push(rig.stats.rays)}
  }
  assert(calls.length>0&&frames.every(Number.isFinite)&&!w._pErr&&!w.entities.some(e=>e._errd));
  const info={name,calls:calls.length,skips,cutscene,stale,rayMean:r(avg(rays)),legacyMean:r(avg(legacy)),
    activeMS:dist(calls.filter(v=>!v.inactive).map(v=>v.elapsed)),
    cameraMS:dist(calls.map(v=>v.elapsed)),threadMS:dist(calls.map(v=>v.cpu)),simulationMS:dist(frames),
    slowest:calls.slice().sort((a,b)=>b.elapsed-a.elapsed).slice(0,4),
    pose:w.player.pos.toArray().map(r)};
  quiet.restore();
  console.log(JSON.stringify(info));
 }finally{quiet.restore();restore();w?.dispose?.()}
}

