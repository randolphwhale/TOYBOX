// Look for overlapping front faces of different colours on the same plane.
// A candidate may be hidden inside a solid. This is a review queue.
import {writeFileSync} from 'node:fs';
if(process.env.WRITE_TRIM)globalThis.__rawTrimScan=true;
import {engine} from './lib.mjs';
const {kit,registry,THREE}=await engine(),v=new THREE.Vector3(),ab=new THREE.Vector3(),ac=new THREE.Vector3();
const dot=(p,x,y)=>p[0]*x+p[1]*y;
function apart(a,b){
 for(let i=0;i<3;i++){
  const u=a[i],t=a[(i+1)%3],x=t[1]-u[1],y=u[0]-t[0],q=dot(u,x,y);
  if(b.every(w=>dot(w,x,y)>=q-1e-6))return true;
 }
 return false;
}
const fixes={};
function scan(g,id,pass=0){
 const meshes=[];
 const planes=new Map(),bad=new Map();let serial=0;
 g.updateMatrixWorld(true);
 g.traverseVisible(m=>{
  if(!m.isMesh||m.isInstancedMesh||!m.material?.color||m.material.transparent||m.material.polygonOffset)return;
  const a=m.geometry.attributes.position,ix=m.geometry.index,tag=++serial,col=m.material.color.getHexString();
  meshes[tag]=m;if(!a)return;
  const verts=Array.from({length:a.count},(_,i)=>new THREE.Vector3().fromBufferAttribute(a,i).applyMatrix4(m.matrixWorld));
  if(verts.some(p=>!Number.isFinite(p.x+p.y+p.z)))throw Error('invalid vertex');
  for(let k=0;k<(ix?ix.count:a.count);k+=3){
   const p=verts[ix?ix.getX(k):k],q=verts[ix?ix.getX(k+1):k+1],r=verts[ix?ix.getX(k+2):k+2];
   v.crossVectors(ab.subVectors(q,p),ac.subVectors(r,p));
   const area=v.length()/2;if(area<.00005)continue;
   v.normalize();const axis=Math.abs(v.x)>.999999?0:Math.abs(v.y)>.999999?1:Math.abs(v.z)>.999999?2:-1;if(axis<0)continue;
   const sign=Math.sign(v.getComponent(axis)),key=axis+':'+sign+':'+Math.round(p.getComponent(axis)*10000)/10000;
   const t=[p,q,r].map(o=>[o.getComponent((axis+1)%3),sign*o.getComponent((axis+2)%3)]);
   let group=planes.get(key);if(!group)planes.set(key,group=[]);
   for(const f of group){
    if(f.tag===tag||f.col===col||apart(t,f.t)||apart(f.t,t))continue;
    const id=f.tag+'-'+tag+' '+key+' '+f.col+' '+col;
    bad.set(id,(bad.get(id)||0)+Math.min(f.area,area));
   }
   group.push({tag,t,col,area});
  }
 });
 // Pick an outward offset for the later detail on each layer. Convert it
 // to parent space so there is no world transform work in the render loop.
 if(process.env.WRITE_TRIM && bad.size && pass<4){
   const offsets=new Map(),conflicts=new Map();
   for(const key of bad.keys()){
     const [pair,plane]=key.split(' '),[a,b]=pair.split('-').map(Number),[axis,sign]=plane.split(':').map(Number);
     const k=b+'@'+axis;
     if(!conflicts.has(k))conflicts.set(k,{tag:b,axis,sign,others:[]});
     conflicts.get(k).others.push(a);
   }
   for(const {tag,axis,sign,others} of [...conflicts.values()].sort((a,b)=>a.tag-b.tag)){
     const m=meshes[tag];if(!m.parent||m.isSkinnedMesh)continue;
     const used=new Set(others.map(t=>offsets.get(t)?.getComponent(axis)||0));
     const offset=offsets.get(tag)||new THREE.Vector3();
     let layer=0;
     while(used.has(layer*sign*.0037))layer++;
     if(layer>5)continue;
     offset.setComponent(axis,sign*layer*.0037);offsets.set(tag,offset);
   }
   const rows=fixes[id]||[];
   for(const [tag,delta] of offsets){
     const m=meshes[tag];
     delta.applyMatrix3(new THREE.Matrix3().setFromMatrix4(m.children.length?m.matrixWorld:m.parent.matrixWorld).invert());
     if(delta.length()>.03||delta.lengthSq()===0)continue;
     if(m.children.length)m.geometry=m.geometry.clone().translate(delta.x,delta.y,delta.z);
     else m.position.add(delta);
     m.updateMatrix();
     let row=rows.find(r=>r[0]===tag);
     if(!row){row=[tag,m.material.color.getHex(),m.geometry.attributes.position.count,0,0,0,...(m.children.length?[1]:[])];rows.push(row)}
     for(let j=0;j<3;j++)row[j+3]=+(row[j+3]+delta.getComponent(j)).toFixed(6);
   }
   if(rows.length){fixes[id]=rows; scan(g,id,pass+1);}
 }
 return [...bad].sort((a,b)=>b[1]-a[1]);
}
const issues=[],errors=[];let tested=0;
for(const d of registry.allDefs()){
 if(process.argv[2]&&!new RegExp(process.argv[2]).test(d.id))continue;
 try{
  const props=Object.fromEntries(Object.entries(d.props||{}).map(([k,s])=>[k,s.default]));
  const g=d.buildMesh({type:d.id,id:'p',rot:0,yaw:0,pos:[0,0,0],scale:[1,1,1],props},kit);
  const bad=scan(g,d.id);tested++;
  if(bad.length)issues.push([d.id,bad.length,...bad[0]]);
 }catch(e){errors.push([d.id,e.message]);}
}
issues.sort((a,b)=>b[3]-a[3]);console.log(JSON.stringify({tested,errors,issues}));

if(process.env.WRITE_TRIM)writeFileSync('src/gfx/trimOffsets.json',JSON.stringify(fixes));
