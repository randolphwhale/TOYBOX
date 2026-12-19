import {makeWorld,stubInput,setInput} from './lib.mjs';
import assert from 'node:assert/strict';
let failures=0;
for(const type of ['meadow_log_tunnel','meadow_root_arch','meadow_footbridge','realm_drawbridge']){
 for(const hz of [30,60,144]){
 const parts=[
  {id:'start',type:'start',pos:[0,0,-5]},
  {id:'g',type:'ground_slab',pos:[0,-1,0],scale:[2,1,4]},
  {id:'s',type,pos:[0,0,0],props:{startDown:true}}
 ];
 const w=await makeWorld({version:1,name:type,parts,settings:{killY:-20}});
 const p=w.player,i=stubInput();setInput(w,i);
 let hurt=0,peak=0,low=20;
 for(const event of ['respawn','playerCrushed','playerHurt'])w.events.on(event,()=>hurt++);
 for(let n=0;n<3*hz;n++){
   i.move.z=1; w.update(1/hz);
   peak=Math.max(p.pos.y,peak);
   if(p.pos.z>0&&p.pos.z<1)low=Math.min(low,p.pos.y);
   if(p.pos.z>9)break;
 }
 const ok=low<20 && p.pos.z>8.8 && !hurt && !p.dead && (type!=='meadow_footbridge'||low>0.7) && (type!=='realm_drawbridge'||low>0.18);
 console.log(type,hz,'Z',p.pos.z.toFixed(2),'high',peak.toFixed(2),'mid',low.toFixed(2),'damage',hurt,ok?'PASS':'FAIL');
 if(!ok)failures++;
 w.dispose();
 }
}
assert.equal(failures,0);
