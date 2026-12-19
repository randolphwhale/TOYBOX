// Walk through the original weak spots using normal movement with no jumps.
import { makeWorld, setInput, stubInput, finish } from './lib.mjs';
const offenders=[];
for(const [type,z,top] of [['kt_ramp_up',16,4],['kt_arch_bridge',29,3],['kt_meadow_barn_run',22,0.3],['kt_halfpipe',26,0.3]]) {
  const level={version:1,name:type,settings:{killY:-8,kits:{kart:true}},parts:[
    {id:'road',type,pos:[0,0,0],scale:[1,1,1],props:{}},
    {id:'start',type:'start',pos:[0,0.4,1],yaw:0,props:{}}
  ]};
  const w=await makeWorld(level,{noBatch:true}), i=stubInput();
  setInput(w,i);
  let highest=-Infinity, hurt=0, deaths=0;
  w.events.on('playerHurt',()=>hurt++);
  w.events.on('respawn',()=>deaths++);
  i.move.z=1;
  for(let n=0;n<360 && w.player.pos.z<z;n++){
    w.update(1/60);
    highest=Math.max(highest,w.player.pos.y);
  }
  const end=w.player.pos.toArray();
  console.log(type, {end, highest, hurt, deaths});
  if(end[2]<z||highest<top||hurt||deaths||end[1]<0) offenders.push(type);
  w.dispose();
}
finish({name:'p5_track_walk',status:offenders.length?'FAIL':'PASS',summary:'Four on-foot traversals, '+offenders.length+' failed',offenders});
