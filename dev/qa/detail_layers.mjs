globalThis.__rawDetailScan=true;
// Generate a short list of decorative faces to separate at draw time.
// Match both material and topology, so a variant or an edited count cannot
// transfer a decal treatment to a different mesh by index alone.
import {collectTris,findCoplanar} from './scale.sweep.mjs';
import {engine} from './lib.mjs';
import fs from 'node:fs';
import ids from './review18.json' with {type:'json'};
const {registry,kit}=await engine();await registry.ensureAll();
const result={};
for(const id of ids){
 const d=registry.getDef(id);
 const part={id,type:id,pos:[0,0,0],scale:[1,1,1],yaw:0,rot:0,props:{}};
 const model=d.buildMesh?.(part,kit);if(!model)continue;
 const all=[];model.traverseVisible(o=>{if(o.isMesh&&o.geometry?.attributes?.position)all.push(o)});
 if(all.some(o=>o.isInstancedMesh))continue;
 const t=collectTris(model),info=new Map(),area=new Float64Array(t.meshes);
 for(let i=0;i<t.n;i++)area[t.meta[4*i]]+=t.f[i*16+13];
 const diag=t.box.min.distanceTo(t.box.max);
 const co=findCoplanar(t,{tol:Math.min(.001,diag*.00008)});
 for(const pair of co.all){
   let a=t.meta[4*pair.a],b=t.meta[4*pair.b];if(a===b)continue;
   if(area[a]>area[b]) [a,b]=[b,a];
   const m=all[a],base=all[b];
   if(!m?.material.color||!base?.material.color||m.material.transparent||base.material.transparent||
      m.material.polygonOffset||base.material.polygonOffset||m.isSkinnedMesh||base.isSkinnedMesh||
      m.material.color.equals(base.material.color))continue;
   if(!info.has(a))info.set(a,new Set());info.get(a).add(b);
 }
 const layers=new Map();
 for(const [i,under]of [...info].sort((a,b)=>area[b[0]]-area[a[0]])){
   const m=all[i],layer=1+Math.max(...[...under].map(j=>layers.get(j)||0));
   if(layer>3)continue;
   layers.set(i,layer);
   (result[id]||=[]).push([i,m.material.color.getHex(),m.geometry.attributes.position.count,layer]);
 }
}
console.log(Object.keys(result).length,Object.keys(result).join(' '));fs.writeFileSync(process.argv[2],JSON.stringify(result,null,1));
