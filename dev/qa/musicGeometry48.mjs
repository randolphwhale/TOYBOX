// Compare each dashed contour to the same listener functions that drive
// level and speaker gain. Sample actual points from the editor meshes.
import assert from 'node:assert/strict';
import logic from '../../src/parts/logic_parts.js';
import {zoneFromPart,edgeOf,speakerAt} from '../../src/audio/zoneMix.js';

const definition=logic.find(d=>d.id==='trigger_zone');
const close=(a,b,msg)=>assert.ok(Math.abs(a-b)<1e-5,msg+' '+a+' vs '+b);
let samples=0;
for(const shape of ['round','box']){
 for(const scale of [[3,1,.75],[.6,2,4],[2,1,2]]){
  for(const spatial of [false,true]){
   const part={type:'trigger_zone',id:'studio',rot:1,yaw:17,pos:[3,.1,-4],scale,
     props:{shape,musicCue:'meadow',speakerGain:.8,musicFeather:.45,musicMargin:.65,musicSpatial:spatial}};
   const zone=zoneFromPart(part);
   const group=definition.buildMesh(part,{}),c=Math.cos(zone.yaw),s=Math.sin(zone.yaw);
   const sample=(name,check)=>{
     const line=group.getObjectByName(name);
     assert(line,name+' outline is missing');
     const p=line.geometry.attributes.position;
     for(let i=0;i<p.count;i++){
       const x=p.getX(i)*scale[0],z=p.getZ(i)*scale[2];
       const world={x:part.pos[0]+c*x+s*z,y:.3,z:part.pos[2]-s*x+c*z};
       check(world,x,z);samples++;
     }
   };
   if(spatial){
     sample('Half speaker gain',p=>close(speakerAt(zone,p).gain,.4,'speaker halfway'));
     assert(!group.getObjectByName('Music exit'));
   }else{
     sample('Full music layer',p=>close(edgeOf(zone,p),.45,shape+' feather'));
     sample('Music exit',(p,x,z)=>{
       const a=Math.abs(x)/(2*scale[0]+.65),b=Math.abs(z)/(2*scale[2]+.65);
       close(shape==='round'?Math.hypot(a,b):Math.max(a,b),1,'outer boundary');
     });
   }
   group.traverse(m=>{m.geometry?.dispose();m.material?.dispose()});
  }
 }
}
console.log('PASS',samples,'rotated and stretched mesh samples, layer feather, exit and half-volume speaker');
