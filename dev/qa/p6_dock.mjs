import {showcases,makeWorld,seedRandom} from './lib.mjs';
import assert from 'node:assert/strict';
const sc=(await showcases()).find(s=>s.key==='cloud:The_Archipelago_Above');
for(const fps of [30,60,144]){
 const restore=seedRandom(1234), w=await makeWorld(sc.level,{scene:false});
 try{
  const crew=w.entities.filter(e=>e.part?.props?.$group==='boarders');
  assert.equal(crew.length,3);
  for(let i=0;i<fps*20;i++){
   w.update(1/fps);
   for(const e of crew)assert(e.alive!==false && e.pos.y>=-.2,`${fps} Hz ${e.id} lost at ${i/fps}: ${e.pos.toArray()}`);
  }
  console.log('PASS',fps,'Hz all three boarders on dock for 20 s');
 }finally{w.dispose();restore();}
}
