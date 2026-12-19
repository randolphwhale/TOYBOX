import {engine} from './lib.mjs';
import {Collider} from '../../src/collision/Collider.js';
import {shellProbe} from '../../src/play/terrainGravity.js';
import {Vector3} from 'three';
import fs from 'node:fs';
const {registry:r,kit}=await engine();await r.ensureAll();
const none=[],failed=[],ok=[];let tests=0;
for(const d of r.allDefs().filter(d=>d.props?.wrapGravity)){
 try{
  const props=Object.fromEntries(Object.entries(d.props).map(([key,s])=>[key,s.default]));
  props.wrapGravity=true;
  const p={id:d.id,type:d.id,pos:[0,0,0],props,rot:0,yaw:0,scale:[1,1,1]};
  const f={part:p,scale:new Vector3(1,1,1),pos:new Vector3(),yaw:0};
  f.colliders=(d.colliders(p,kit)||[]).filter(Boolean).map(c=>new Collider(c,f)).filter(c=>c.flags.solid&&!c.flags.oneWay&&!c.flags.sensor&&!c.flags.water);
  if(!f.colliders.length){none.push(d.id);continue}
  const g={members:[f]},c=f.colliders[0],center=new Vector3(c.cx,(c.minY+c.maxY)/2,c.cz);
  for(const k of ['x','y','z'])for(const dir of [-1,1]){
   const point=center.clone();point[k]=c[(dir<0?'min':'max')+k.toUpperCase()]+dir*.25;
   const a=shellProbe(g,point);
   if(!a||!Number.isFinite(point.distanceTo(a.center)))throw Error('Bad sample '+k);
   tests++;
  }
  ok.push(d.id);
 }catch(e){failed.push([d.id,e.message])}
}
const result={fields:ok.length+none.length+failed.length,ok:ok.length,tests,none,failed};
fs.writeFileSync('../pass26/audit.json',JSON.stringify(result,null,1));
console.log(result.fields,ok.length,tests,none.length,failed.length,failed.slice(0,4));
