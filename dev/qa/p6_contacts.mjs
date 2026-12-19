import assert from 'node:assert/strict';
import {makeWorld,stubInput,setInput,engine,silence} from './lib.mjs';
import fs from 'node:fs';
const {registry}=await engine(); await registry.ensureAll();
const ids=Object.keys(JSON.parse(fs.readFileSync('docs/qa/release/start.json')).offenders);
const part=(type,pos,props={},id=type)=>({id,type,pos,props,scale:[1,1,1],yaw:0});
const failures=[];
for(let i=0;i<ids.length;i+=18){
 const batch=ids.slice(i,i+18);
 const q=silence();
 let w;
 try {
  w=await makeWorld({version:1,name:'Spawn audit',settings:{noBatch:true},parts:[part('start',[0,0,-400]),...batch.map((id,k)=>part(id,[k*60,0,0]))]},{noBatch:true});
  for(let frame=0;frame<3;frame++)w.update(1/60);
  for(const id of batch){
    const e=w.byId.get(id);
    if(!e)failures.push('missing '+id);
    else if(e.colliders?.some(c=>![c.minX,c.minY,c.minZ,c.maxX,c.maxY,c.maxZ].every(Number.isFinite)))failures.push('bounds '+id);
  }
 } finally {w?.dispose();q.restore();failures.push(...q.errs)}
}
console.log('spawned and updated',ids.length,'problems',failures.length);
console.log(failures.slice(0,20));
for(const hz of [30,60,144]){
 for(const [type,y,z] of [['spikes',3,0],['plank_bridge',0,-5],['vw_layer_door',0,0],['collapse_bridge',.1,-5],['cloud_platform',0,0]]){
  const w=await makeWorld({version:1,name:type,settings:{},parts:[
    part('start',[type==='vw_layer_door'?-3:0,y,z]), {...part('ground_slab',[0,-1,0],{},'floor'),scale:[5,1,5]},
    part(type,[0,type==='cloud_platform'?1.3:0,0])]});
  const p=w.player, input=stubInput();setInput(w,input);
  let hurt=0,high=0,landed=false;
  w.events.on('playerHurt',()=>hurt++);
  const hit=p.hurt.bind(p);p.hurt=(...args)=>{hurt++;return hit(...args)};
  for(let n=0;n<hz*1.65;n++){
    if(type==='vw_layer_door')input.move.x=-1;
    else if(type!=='spikes')input.move.z=1;
    if(type==='cloud_platform'){
      if(n===Math.floor(hz*.12))input.jump.pressed=true;
      input.jump.held=n<hz*.7;
      input.move.z=0;
    }
    w.update(1/hz);high=Math.max(high,p.pos.y);
    if(p.grounded && p.pos.y>1.7)landed=true;
  }
  const pass=type==='spikes'?hurt>0:type==='vw_layer_door'?p.pos.x>2:type==='cloud_platform'?landed:p.pos.z>3;
  console.log(type,hz,p.pos.toArray().map(x=>x.toFixed(2)),high.toFixed(2),hurt,pass?'PASS':'FAIL');
  if(!pass)failures.push(type+' '+hz);
  w.dispose();
 }
}
assert.equal(failures.length,0);
