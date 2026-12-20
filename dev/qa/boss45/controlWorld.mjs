// Deliberate boundary checks. Direct actor commands, custom starting
// positions and interrupted attacks are excluded from victory totals.
import assert from 'node:assert/strict';
import {engine,makeWorld,setInput,stubInput,seedRandom} from '../lib.mjs';
import {mission} from './levels.mjs';
const {registry}=await engine();await registry.ensureAll();
const filter=process.argv.slice(2);
let failures=0,count=0;
export async function run(id,shape,name,fn,opts={}){
 if(filter.length&&!filter.some(f=>name.includes(f)||id.includes(f)))return;
 const restore=seedRandom(45),input=stubInput();
 const row={id,shape,name,hits:[],issues:[]};count++;
 let w;
 try{
  const {level}=mission(id,shape,opts);
  w=await makeWorld(level);setInput(w,input);
  const e=w.entities.find(x=>x.part.type===id),p=w.player;
  let frame=0;
  const step=(n=1)=>{for(let i=0;i<n;i++){w.update(1/60);input.clearEdges();frame++}};
  const local=fn=>w.gravity.run(e,fn,true);
  const face=()=>{e.yaw=Math.atan2(p.pos.x-e.pos.x,p.pos.z-e.pos.z)};
  const spawned={};
  w.ctx.events.on('playerHurt',()=>row.hits.push(frame));
  w.ctx.events.on('entitySpawned',x=>{(spawned[x.part.type]??=[]).push(frame)});
  opts.before?.(w);
  step(opts.warmup??29);
  assert(e.gravityFrame?.orbit&&p.gravityFrame?.orbit&&p.grounded,'invalid fixture');
  const foreign=id=>local(()=>w.ctx.spawn(id,{pos:e.pos.clone().add(e.pos.clone().set(0,1,4)).toArray()}));
  await fn({w,e,p,step,local,face,foreign,row,input,spawned});
 }catch(error){row.issues.push(error.message);console.error(error.stack);failures++}
 finally{w?.dispose();restore()}
 console.log(JSON.stringify(row));
}
export function finish(){assert(count&&!failures,failures+' failures in '+count+' controls');}
