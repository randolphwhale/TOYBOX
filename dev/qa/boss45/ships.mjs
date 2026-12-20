// Time a fixed part of the actual convoy, with a stationary player and
// rotating ships. No renderer. Timings include world updates and teardown
// is outside the sample. Use the same number of frames for both revisions.
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {engine,makeWorld,setInput,stubInput,seedRandom} from '../lib.mjs';
import {mission} from './levels.mjs';
import {num} from './drive.mjs';
const {registry}=await engine();await registry.ensureAll();
const id='cloud_captain_petrel',frames=Number(process.env.FRAMES||160);
const elapsed=stamp=>{const t=process.cpuUsage(stamp);return (t.user+t.system)/1000};
for(const shape of ['moon','column']){
 const restore=seedRandom(45);let w;
 try{
  const {level}=mission(id,shape,{gear:'gallery_six'});
  w=await makeWorld(level);const i=stubInput();setInput(w,i);
  const e=w.entities.find(x=>x.part.type===id);
  const step=()=>{w.update(1/60);i.clearEdges()};
  for(let k=0;k<45;k++)step();
  const ship=e.sloops[0],counts={};
  for(const c of ship.colliderDescs)counts[c.shape]=(counts[c.shape]||0)+1;
  const start=ship.pos.clone();
  const stamps=[],cpu=process.cpuUsage(),now=performance.now();
  let mastError=0;
  for(let k=0;k<frames;k++){
   const before=performance.now();step();stamps.push(performance.now()-before);
   for(const [j,s]of e.sloops.entries()){
    const up=s.pos.clone().set(0,4.6,0).applyQuaternion(s.gravityFrame.q);
    mastError=Math.max(mastError,e.envs[j].pos.distanceTo(up.add(s.pos)));
   }
  }
  const wall=performance.now()-now,cost=elapsed(cpu);
  const travel=ship.pos.distanceTo(start);stamps.sort((a,b)=>a-b);
  const sample={shape,frames,counts,mastError:num(mastError),travel:num(travel),
   wallMs:num(wall),cpuMs:num(cost),perFrameCPU:num(cost/frames),medianMs:num(stamps[frames>>1]),p95Ms:num(stamps[Math.floor(frames*.95)])};
  console.log(JSON.stringify(sample));
  assert(e.sloops.length===3&&e.envs.length===3&&travel>1&&mastError<.12);
 }finally{w?.dispose();restore()}
}
