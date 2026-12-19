import relief from './relief22.json' with {type:'json'};
import details from './detailLayers.json' with {type:'json'};
import {layered} from './materials.js';
// Authoring-time surface_scan records the few decorative leaves that share
// a plane with a differently coloured mesh. Keep offsets local to the leaf,
// before placement, scaling, instancing or batching. Never edit shared geometry.
import offsets from './trimOffsets.json' with {type:'json'};
const done=new WeakSet();
export function registerTrim(def){
 const shells=relief[def.id],decals=details[def.id],rows=offsets[def.id]||[],build=def.buildMesh;
 if(globalThis.__rawTrimScan||(!rows.length&&!decals&&!shells)||!build||done.has(def))return;
 done.add(def);
 const byIndex=new Map(rows.map(r=>[r[0],r]));
 def.buildMesh=function(...args){
   const root=build.apply(this,args);
   if(!root?.traverseVisible||done.has(root))return root;
   done.add(root);
   let serial=0;
   root.traverseVisible(m=>{
     if(!m.isMesh||m.isInstancedMesh||!m.material?.color||m.material.transparent||m.material.polygonOffset)return;
     const row=byIndex.get(++serial);
     if(!row||!!m.children.length!==!!row[6]||m.isSkinnedMesh||m.material.color.getHex()!==row[1]||
        m.geometry.attributes.position?.count!==row[2]||done.has(m))return;
     // Keep joints and attached children at their authored pivots.
     if(row[6]){
       m.geometry=m.geometry.clone().translate(row[3],row[4],row[5]);
       done.add(m);return;
     }
     m.position.x+=row[3];m.position.y+=row[4];m.position.z+=row[5];
     m.updateMatrix();done.add(m);
   });
   if(decals&&!globalThis.__rawDetailScan){
     const meshes=[];
     root.traverseVisible(m=>{if(m.isMesh&&m.geometry?.attributes?.position)meshes.push(m)});
     for(const [i,color,count,n]of decals){
       const m=meshes[i];
       if(m?.material?.color?.getHex()===color&&m.geometry.attributes.position.count===count&&!m.material.transparent&&!m.material.polygonOffset)m.material=layered(m.material,n);
     }
   }
   if(shells&&!globalThis.__scanRelief){
     const meshes=[];
     root.traverseVisible(m=>{if(m.isMesh&&m.geometry?.attributes?.position)meshes.push(m)});
     for(const [i,color,count,n,total,type]of shells){
       if(total!==meshes.length)continue;
       const m=meshes[i];
       if(m?.geometry.type===type&&m.material?.color?.getHex()===color&&m.geometry.attributes.position.count===count&&!m.material.transparent&&!m.material.polygonOffset)m.material=layered(m.material,n);
     }
   }
   return root;
 };
}
