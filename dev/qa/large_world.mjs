// Cost of simulation + scene graph updates (no GPU) in a 100 x 100 test district.
import { PerformanceObserver } from 'node:perf_hooks';
import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import {strict as assert} from 'node:assert';
const N=Number(process.argv[2]||100),mixed=process.argv.includes('--mixed');
const trace=process.argv.includes('--pauses'),gc=[],slow=[];
const observer=new PerformanceObserver(list=>gc.push(...list.getEntries()));
if(trace)observer.observe({entryTypes:['gc']});
const spread=process.argv.includes('--islands');
const streaming=process.argv.includes('--eager')?'off':'auto';
const parts=[];
function add(type,x,y,z){
 parts.push({id:'town'+parts.length,type,pos:[x,y,z],yaw:0,rot:0,props:{},scale:[1,1,1]});
}
add('start',0,1,0);
for(let z=0;z<N;z++)for(let x=0;x<N;x++){
 const index=x-Math.floor(N/2);
 const dx=index*2+(spread?Math.floor((index+10)/20)*360:0);
 add('block',dx,0,z*2);
 if(mixed && x%5===0 && z%3===1) add('coin',dx,1.1,z*2);
}
if(process.argv.includes('--festival')){
 const {registry}=await engine();
 const ids=registry.allDefs().filter(d=>d.id.startsWith('festival_')).map(d=>d.id);
 assert.equal(ids.length,48);
 let i=0;
 for(let x=-N+6;x<N;x+=12)for(let z=6;z<N*2;z+=12)
   if(Math.abs(x)>7)add(ids[i++%ids.length],x,1,z);
}
const start=performance.now(),w=await makeWorld({version:1,name:'District',settings:{streaming},parts});
const input=stubInput();setInput(w,input);
const built=performance.now()-start, scene=w.ctx.scene, times=[],sim=[],render=[];
let meshes=0,tris=0;
// --soak repeats the same route back and forth over one minute of play.
const soak=process.argv.includes('--soak'),steps=soak?3600:600;
for(let i=0;i<steps+60;i++){
 input.move.z=i>40?(soak && Math.floor((i-60)/600)%2===1?-1:1):0;
 const cpu=trace&&process.threadCpuUsage?.();
 const t=performance.now();
 w.update(1/60);
 const u=performance.now();
 scene.updateMatrixWorld();scene.onBeforeRender();
 const end=performance.now();
 if(trace && i>=60 && end-t>1000/60){
   const delta=cpu&&process.threadCpuUsage(cpu);
   slow.push({frame:i-60,start:t,end,sim:u-t,scene:end-u,threadMs:delta?(delta.user+delta.system)/1000:null});
 }
 if(i>=60){times.push(end-t);sim.push(u-t);render.push(end-u)}
}
scene.traverseVisible(o=>{if(o.isMesh&&(o.layers.mask&1)){meshes++;tris+=(o.isInstancedMesh?o.count:1)*((o.geometry.index||o.geometry.attributes.position)?.count||0)/3}});
const metrics=a=>{a.sort((a,b)=>a-b);return [.50,.95,.99,1].map(p=>+a[Math.ceil(p*a.length)-1].toFixed(3))};
console.log(JSON.stringify({streaming,spread,batch:w._batch?.stats,parts:parts.length,built,meshes,tris,position:w.player.pos.toArray(),sim:metrics(sim),scene:metrics(render),total:metrics(times),over16:times.filter(x=>x>1000/60).length,over50:times.filter(x=>x>50).length}));
assert.ok((soak?w.player.pos.z>=-1:w.player.pos.z>15) && !w.player.dead);
if(trace){
 await new Promise(resolve=>setImmediate(()=>setImmediate(resolve)));
 gc.push(...observer.takeRecords());observer.disconnect();
 const events=slow.map(s=>({frame:s.frame,start:s.start,end:s.end,sim:s.sim,scene:s.scene,threadMs:s.threadMs,gcMs:gc.reduce((sum,g)=>sum+Math.max(0,Math.min(s.end,g.startTime+g.duration)-Math.max(s.start,g.startTime)),0)}));
 console.error(JSON.stringify(events));
}
w.dispose();
