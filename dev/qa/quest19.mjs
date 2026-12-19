import {makeWorld,engine} from './lib.mjs';
import assert from 'node:assert/strict';
import ids from './resized19.json' with {type:'json'};
const {registry}=await engine();
let checks=0;
for(const type of ids){
 const d=registry.getDef(type);
 for(const scale of d.scaleLimits){
   const record=(type,id,x,y,sc,props={})=>({type,id,pos:[x,y,0],rot:0,yaw:0,scale:[sc,sc,sc],props});
   const w=await makeWorld({name:type,version:1,settings:{},parts:[
     record('ground_slab','floor',0,0,1),record('start','start',-3,1,1),record(type,'test',0,1,scale,{motionSpeed:0,persist:false})
   ]});
   const e=w.byId.get('test');assert.ok(e,type);
   if(type.startsWith('mv_')){
     assert.ok(e.Q,type);
     w.player.pos.set(10,1,0);e.step(1/60);assert.ok(!e.taken,type);
     w.player.pos.x=(e.kind==='ability'?1:.4)*scale+.4;
     e.step(1/60);assert.ok(e.taken,type+' '+scale);
   }else{
     assert.ok(e.mountable && e.seatOffset[2]>.55*scale,type);
     assert.ok(e.colliders.length,type);
   }
   w.dispose();checks++;
 }
}
console.log(checks,'reward and cabinet scale checks');
