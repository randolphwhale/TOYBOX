import {makeWorld,stubInput,setInput} from './lib.mjs';
import {sampleLevel} from '../../src/sampleLevel.js';
const p=(type,x,y,z,props={})=>({type,id:type,scale:[1,1,1],pos:[x,y,z],rot:0,yaw:0,props});
let w=await makeWorld({version:1,settings:{},parts:[p('start',0,2,0),p('block',0,0,0),p('meadow_cw_leafcutters',0,1,0),p('kart',3,1,0),p('kart_racer',6,1,0)]});setInput(w,stubInput());w.update(1/60)
for(const e of w.entities)console.log(e.id,e.pos.toArray(),e.colliders?.length,e.body?.radius,e.body?.height,e.isKart,e.vehicleId,e.yaw);
w.dispose();w=await makeWorld(structuredClone(sampleLevel),{noBatch:true});let n=0,ts={};for(const e of w.entities){e.object3D?.traverse(o=>{if(!o.isMesh)return;let k=(o.geometry.index?.count||o.geometry.attributes.position.count)/3;n+=k;ts[e.part.type]=(ts[e.part.type]||0)+k})}console.log(sampleLevel.parts.length,n,Object.entries(ts).sort((a,b)=>b[1]-a[1]).slice(0,6))
