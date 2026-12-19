import {openGame} from './lib_game.mjs';
import {loadRoutes,runRoute} from './gamebot/bot.mjs';
import assert from 'node:assert/strict';
const id='tb-school',routes=await loadRoutes(id);
let frames=0,round=0;
while(frames<108000){
 const G=await openGame(id,{mode:round%2?'hands':'keys'});
 try{
 for(const key of ['a1','a2','a3','a4','a5','a6','a7','a8','a9','a10','a11']){
   G.travel(key);
   const r=runRoute(G,routes[key],{levelId:key});
   assert(r.ok,key+' '+r.reason);
   frames+=r.frames;
 }
 }finally{assert.deepEqual(G.close(),[])}
 global.gc?.();
 console.log(++round,Math.round(frames/60),'s',Math.round(process.memoryUsage().heapUsed/1048576),'MiB');
}
console.log('PASS 30 simulated minutes');
