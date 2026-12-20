// Explicit lifecycle probes. A nested shot gets its own scene and a
// cleared collision world may only empty storage that it owns itself.
import assert from 'node:assert/strict';
import {engine,makeWorld,setInput,stubInput,seedRandom} from '../lib.mjs';
import {CollisionWorld} from '../../../src/collision/CollisionWorld.js';
import {box} from '../../../src/collision/shapes.js';
import {mission} from './levels.mjs';
const {registry}=await engine();await registry.ensureAll();
let faults=0;
async function check(test,fn){
 const row={test,issues:[]};
 try{await fn(row)}catch(e){row.issues.push(e.message);console.error(e.stack);faults++}
 console.log(JSON.stringify(row));
}
await check('retire',row=>{
 const col=new CollisionWorld(),external=[];
 for(let i=0;i<23;i++)col.add(box(2,1,2,[i,0,0],{}));
 const internal=col.query(-2,-2,30,2),copy=internal.slice();
 assert.equal(internal.length,23);
 assert(col.query(-2,-2,30,2,external)===external);
 col.clear();
 Object.assign(row,{caller:external.length,retained:internal.length});
 assert(!col.all.size&&!col.cells.size&&!col.ccells.size&&!col.big.length);
 assert(external.length===23&&external.every((c,i)=>c===copy[i]&&c.removed&&!c.enabled));
 assert.equal(internal.length,0,'retained stale candidates');
});
for(const shape of ['moon','column'])await check('nested '+shape,async row=>{
 const restore=seedRandom(45);let w;
 try{
  const id='cloud_captain_petrel';
  const {level}=mission(id,shape,{gear:'gallery_six'});
  w=await makeWorld(level);setInput(w,stubInput());
  for(let i=0;i<15;i++)w.update(1/60);
  const ship=w.entities.find(e=>e.part.type===id).sloops[0];
  const s=ship.gravityFrame.space;
  assert(s.pending);
  const api=w.ctx.world;
  w.gravity.run(ship,()=>{
   const shot=w.ctx.spawn('cloud_spark_bolt',{pos:ship.pos.clone().toArray(),vel:[0,1,0]});
   const child=shot.gravityFrame.space;
   assert(child.api.collision===child.col&&child.col!==s._col);
   assert(s.pending,'new child unexpectedly activated deck');
   row.shot=shot.part.type;
  });
  assert(w.ctx.world===api&&!w.gravity.inFrame&&s.pending);
 }finally{w?.dispose();restore()}
});
assert(!faults,faults+' lifecycle failures');
