import {engine,makeWorld} from './lib.mjs';
import {world} from '../../src/games/unboxing/w1/index.js';
import {followGrubb} from './npcWalk40Route.mjs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const {registry}=await engine(),level=world.levels['w1-hub'];
await registry.ensureFor(level);
let passed=0,failed=0;
const test=async(label,fn)=>{
 const w=await makeWorld(level);
 try{await fn(w);passed++}
 catch(err){console.log('FAIL',label,err.message.slice(0,165));failed++}
 finally{w.dispose()}
};
for(const hz of [20,30,60,120]){
 let orig;
 for(const age of [2.1,60,3600.5])await test('Clover Common '+hz+' Hz '+age+'s',w=>{
   const result=followGrubb(w,hz,age);
   const {metrics:m,rows,track}=result;
   m.path=createHash('sha256').update(JSON.stringify(track)).digest('hex').slice(0,12);
   console.log('walk',JSON.stringify(m));
   if(!orig)orig=result;
   assert.deepEqual(track,orig.track);
   assert(m.end>hz*1.5&&m.end<hz*2.2&&m.at[4]<.01,'did not walk and settle');
   assert(m.maxStep*hz<1.605&&m.maxYaw*hz<7.01,'jump in navigation');
   assert(m.peakAngles.every(x=>x*hz<7.2),'hip or shoulder flicked between frames');
   assert(m.lift*hz<.62,'body jerked on transition');
   assert(m.swings>=4&&m.swings<=7&&m.travel[0]<1.7&&m.travel[2]<1.1,'extra or missing swings');
   assert(Math.max(...rows.map(r=>Math.abs(r[1])))>.54,'legs froze');
   // The same walk with a different time spent idling must keep the same stride.
   assert(rows.every((r,i)=>Math.abs(r[1]-orig.rows[i][1])<.00001),'age-dependent leg');
 });
}
console.log('npc walk:',passed,'passed,',failed,'failed');
if(failed)process.exitCode=1;
