// Resolve close contacts between differently coloured surfaces with one
// depth layer for smaller decorative shells. Do this offline, never in play.
import {E,ENV,scalesFor,collectTris,findCrossing,findCoplanar} from './scale.sweep.mjs';
import ids from './scale22.json' with {type:'json'};
import fs from 'node:fs';
globalThis.__scanRelief=true;
const {registry,kit}=E;await registry.ensureAll();
const out={};
const extra=JSON.parse(fs.readFileSync('src/parts/scalable22.json'));
for(const id of ids.concat(extra)){
 const d=registry.getDef(id),entries=new Map();
 for(const {v} of scalesFor(d,true)){
  const root=d.buildMesh?.({id,type:id,pos:[0,0,0],scale:v,rot:0,yaw:0,props:{}},kit);
  if(!root)continue;
  root.scale.fromArray(v);
  const list=[];root.traverseVisible(o=>{if(o.isMesh&&o.geometry?.attributes?.position)list.push(o)});
  if(list.some(o=>o.isInstancedMesh))continue;
  const t=collectTris(root),area=new Float64Array(t.meshes);
  for(let i=0;i<t.n;i++)area[t.meta[4*i]]+=t.f[16*i+13];
  const diag=Math.max(.05,t.box.min.distanceTo(t.box.max)),z=Math.max(4,diag*1.6);
  const depth=4*ENV.depthResolution(z,ENV.depthPolicy({camDist:z}).near),tol=Math.max(depth,1e-5*diag);
  const pairs=new Map();
  function record(i,j,amount){
   let a=t.meta[4*i],b=t.meta[4*j];if(a===b)return;
   if(area[a]>area[b]||area[a]===area[b]&&a<b)[a,b]=[b,a];
   const m=list[a],base=list[b];
   if([m,base].some(x=>!x?.material?.color||x.material.transparent||x.material.polygonOffset||x.isSkinnedMesh))return;
   if(m.material.color.equals(base.material.color))return;
   const k=a+' '+b;pairs.set(k,(pairs.get(k)||0)+amount)
  }
  findCrossing(t,{band:Math.max(depth,.006*diag),tol,cell:Math.max(.05,diag/16),onPair:record});
  for(const p of findCoplanar(t,{tol}).all)record(p.a,p.b,p.area);
  const used=new Set();
  for(const [key,amount]of [...pairs].sort((a,b)=>b[1]-a[1])){
   const [a,b]=key.split(' ').map(Number);
   if(amount<t.area*.00003||used.has(b))continue;
   const m=list[a],r=[a,m.material.color.getHex(),m.geometry.attributes.position.count,1,list.length,m.geometry.type];
   entries.set(r.join(),r);used.add(a);
  }
 }
 if(entries.size)out[id]=[...entries.values()];
}
fs.writeFileSync('src/gfx/relief22.json',JSON.stringify(out));console.log(Object.keys(out).length);
