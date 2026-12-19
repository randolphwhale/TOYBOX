// Sample live encounters. Bounds are diagnostics, never automatically fitted
// to wings, weapons, particle effects, floating labels or inactive poses.
import {engine,makeWorld,stubInput,setInput,silence} from './lib.mjs';
import * as THREE from 'three';
import fs from 'node:fs';
const {registry}=await engine();await registry.ensureAll();
const all=registry.allDefs().filter(d=>d.category==='enemies'&&!d.hidden);
const part=(type,x,y,z,scale=1)=>({id:type,type,pos:[x,y,z],scale:[scale,scale,scale],rot:0,yaw:0,props:{}});
const out=[],box=new THREE.Box3(),sub=new THREE.Box3();
const start=Number(process.argv[3]||0),end=Number(process.argv[4]||all.length);
for(const d of all.slice(start,end)){
 const row={id:d.id,states:[],problems:[],probes:0};out.push(row);
 const muted=silence();let w;
 try{
  const kart='kart_racer';
  w=await makeWorld({version:1,settings:{noBatch:true},parts:[part('start',0,1,4),{...part('block',0,0,0),scale:[80,1,80]},part(d.id,0,1,0),part(kart,12,1,0)]},{noBatch:true});
  const e=w.byId.get(d.id),p=w.player,k=w.byId.get(kart);setInput(w,stubInput());
  if(!e)throw Error('no entity');
  row.kind=e.isActor?'actor':e.colliders?.length?'colliders':'custom';
  const seen=new Set();
  for(let i=0;i<360;i++){
   if(i===(process.env.KART_FIRST?0:180)&&k){k.pos.copy(p.pos);p.mount(k);row.mounted=p.mounted===k}
   if(i%45===0&&e.pos){
    const rider=p.mounted||p;rider.pos.copy(e.pos);
    rider.pos.z+=[3,1.35,4,1][(i/45)%4]+(e.body?.radius||0);
    rider.pos.y=Math.max(1,rider.pos.y);
   }
   p.invuln=1;
   w.update(1/60);
   if(e.dead||e.alive===false||e.dying)break;
   if(i%6)continue;
   const b=e.body;
   const phase=[p.mounted?'kart':'foot',e.state||'idle',e.T?.phase||e.phase||'',e.noContact?'off':'on',e.charging?'charge':'',e.awake?'awake':''].filter(Boolean).join('/');
   if(!seen.has(phase)){seen.add(phase);row.states.push(phase)}
   if(!b||!e.pos)continue;
   if(![b.radius,b.height,e.pos.x,e.pos.y,e.pos.z].every(Number.isFinite)||b.radius<=0||b.height<=0){row.problems.push('invalid body');break}
   row.probes++;
   if(i%30||!e.object3D?.visible)continue;
   e.object3D.updateWorldMatrix(true,true);box.makeEmpty();
   e.object3D.traverseVisible(m=>{
    if(!m.isMesh||(m.material?.transparent&&m.material.opacity<.25)||m.isInstancedMesh||!m.geometry?.attributes.position)return;
    const g=m.geometry;if(!g.boundingBox)g.computeBoundingBox();box.union(sub.copy(g.boundingBox).applyMatrix4(m.matrixWorld))
   });
   if(box.isEmpty())continue;
   if(![box.min.x,box.min.y,box.min.z,box.max.x,box.max.y,box.max.z].every(Number.isFinite)){row.problems.push('invalid visual bounds');break}
   const gap=Math.max(e.pos.y-box.max.y,box.min.y-e.pos.y-b.height,box.min.x-e.pos.x-b.radius,e.pos.x-b.radius-box.max.x,box.min.z-e.pos.z-b.radius,e.pos.z-b.radius-box.max.z);
   row.gap=Math.max(row.gap||0,+gap.toFixed(3));
   row.maxHeightRatio=Math.max(row.maxHeightRatio||0,+((box.max.y-e.pos.y)/b.height).toFixed(2));
   row.maxWidthRatio=Math.max(row.maxWidthRatio||0,+(Math.min(box.max.x-box.min.x,box.max.z-box.min.z)/2/b.radius).toFixed(2));
  }
 }catch(err){row.problems.push(String(err))}finally{w?.dispose();muted.restore();row.problems.push(...new Set(muted.errs.slice(0,3)))}
 if(out.length%50===0)console.log(out.length,all.length);
}
fs.writeFileSync(process.argv[2]||'states.json',JSON.stringify(out,null,1));
console.log({n:out.length,probes:out.reduce((s,r)=>s+r.probes,0),problems:out.filter(r=>r.problems.length).length,gaps:out.filter(r=>r.gap>.03).length,mounted:out.filter(r=>r.mounted).length})
