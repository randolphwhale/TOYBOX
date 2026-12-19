import assert from 'node:assert/strict';
import {makeWorld} from './lib.mjs';
for(const scale of [[1,1,1],[64,1,64],[16,1,2],[1,1,48]]){
 const w=await makeWorld({version:1,name:'Zap',settings:{},parts:[
  {id:'s',type:'start',pos:[120,5,0],props:{}},
  {id:'zap',type:'electric_floor',pos:[0,1,0],scale,props:{}},
 ]},{noBatch:true});
 const e=w.byId.get('zap'),{bolts,plate}=e.refs;
 let pulses=0,was=false;
 for(let i=0;i<240;i++){
   w.ctx.time=(i+1)/60;e.update(1/60,w.ctx);
   assert.ok(!e._errd);
   assert.ok(plate.material.polygonOffset);
   if(i<88||i>212)assert.ok(bolts.visible);
   if(i>=91&&i<170)assert.ok(!bolts.visible);
   if(bolts.visible&&!was)pulses++;
   was=bolts.visible;
   if(!was)continue;
   e.object3D.updateWorldMatrix(true,true);
   for(const bolt of bolts.children){
     const m=bolt.matrixWorld.elements;
     assert.ok(Math.abs(Math.hypot(m[0],m[1],m[2])-1)<.001);
     assert.ok(m[13]>1.36);
   }
 }
 assert.ok(pulses>=3&&pulses<=5);
 console.log('PASS',scale,pulses);w.dispose();
}
