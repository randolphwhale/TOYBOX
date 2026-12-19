// Compare submission counts for exactly the same animation. No GPU timing.
import {makeWorld,stubInput,setInput} from './lib.mjs';
import {instanceSets} from '../../src/gfx/instancing.js';
import assert from 'node:assert/strict';
const parts=[];
const add=(type,x,y,z,scale=[1,1,1])=>parts.push({id:'p'+parts.length,type,pos:[x,y,z],props:{},scale,yaw:0,rot:0});
add('start',0,1,0);
for(let z=0;z<25;z++)for(let x=-12;x<12;x++)add('block',x*16,0,z*16,[16,1,16]);
for(let z=0;z<50;z++)for(let x=-25;x<25;x++)add('coin',x*7,1.3,z*7);
const w=await makeWorld({version:1,settings:{},parts});setInput(w,stubInput());
let worst=0,steps=0,draws=0,prior=0;
for(const z of [0,80,150,275,150,80,0]){
 w.player.pos.set(3,1,z);
 for(let i=0;i<24;i++){w.update(1/60);w.ctx.scene.updateMatrixWorld();w.ctx.scene.onBeforeRender()}
 const sets=instanceSets(w.root).map(s=>s.set).filter(s=>s.packed);
 assert.ok(sets.length);
 let live=0,submitted=0,previous=0;
 for(const set of sets){
  for(const part of set.parts){
   const n=(part.geometry.index||part.geometry.attributes.position).count/3;
   assert.equal(part.mesh.count,set.stats.visible);
   submitted+=n*part.mesh.count;previous+=n*set.top;
  }
  live+=set.stats.visible;
 }
 console.log({z,live,submitted,previous});draws+=submitted;prior+=previous;worst=Math.max(worst,submitted/previous);steps++;
}
assert.ok(worst<1);
console.log({steps,draws,prior,reduction:1-draws/prior});w.dispose();
