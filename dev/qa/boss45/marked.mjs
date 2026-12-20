// Stationary ground marks with the player clear of the flight. Real combat
// projectiles and terrain hits, scripted launch points and interruptions.
import assert from 'node:assert/strict';
import {run,finish} from './controlWorld.mjs';
import {markedLob,trackLobs} from '../../../src/parts/bossLobs.js';
import {surfaceLine} from '../../../src/parts/bossPath.js';
import {num,live} from './drive.mjs';
const ids=[
 ['carni_ringmaster_overwind','carni_confetti_bomb'],
 ['champ_grand_champion','champ_shot_lob'],
 ['tide_maelstrom_kraken','tide_cannonball'],
 ['tide_maelstrom_kraken','tide_ink']
];
for(const shape of ['moon','column']){
 for(const [id,shot]of ids)for(const distance of [4,11]){
  await run(id,shape,shot+' '+distance,({w,e,step,local,row})=>{
   let x,mark;
   local(()=>{
    const from=e.pos.clone();from.y+=2.55;
    const target=surfaceLine(e,e.homeYaw+1.186,distance,0).at(-1);
    x=markedLob(e,shot,from,target);
    const r=e.bombs.find(y=>y.shot===x);
    mark=r.mark.pos.clone();assert(r.ring.mesh.visible);
   });
   const strike=x.impact;
   x.impact=function(entity,point){
    const inFrame=w.gravity.inFrame,spot=point.clone();
    if(inFrame)spot.applyQuaternion(inFrame.q);
    row.miss=num(spot.distanceTo(mark));row.object=entity?.part?.type||'terrain';
    return strike.apply(this,arguments);
   };
   let frames=0;
   while(live(x)&&frames++<180)step();
   row.frames=frames;
   local(()=>trackLobs(e));
   assert.equal(row.object,'terrain');assert(row.miss<.181,'landing error '+row.miss);
   assert(e.bombs.every(r=>r.shot!==x));
  });
 }
 await run(ids[0][0],shape,'interruption on launch',({w,e,row,step})=>{
  let x;
  const think=e.think;
  e.think=function(){
   e.think=think;
   const from=e.pos.clone();from.y+=2.3;
   x=markedLob(e,ids[0][1],from,e.pos);
   row.queued=w._spawnQ.includes(x);
   e.setActive(false,{fx:false});
  };
  step();
  row.live=w.entities.includes(x)||live(x);row.ring=e.bombs[0].ring.mesh.visible;
  assert(row.queued&&!row.live&&!row.ring);
 });
}
finish();
