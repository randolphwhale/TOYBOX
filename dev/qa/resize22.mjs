import {engine,makeWorld,silence} from './lib.mjs';
import ids from '../../src/parts/scalable22.json' with {type:'json'};
import fs from 'node:fs';
const {registry}=await engine();await registry.ensureAll();
const report={},sizes=[1,.5,2,4];
for(let i=0;i<ids.length;i+=12){
 const batch=ids.slice(i,i+12);
 const parts=[{type:'start',id:'p',pos:[0,500,0]},...batch.flatMap((d,j)=>sizes.map((s,k)=>({id:d+'-'+s,type:d,pos:[(4*j+k)*110,0,0],scale:[s,s,s],props:{},yaw:.45})))];
 const q=silence();let w;
 try{
  w=await makeWorld({version:1,parts,settings:{killY:-500,noBatch:true}},{scene:false,noBatch:true});
  // Compare equal animation phases, independent of the far-distance update stagger.
  for(const e of w.entities)e.noSlow=true;
  for(let j=0;j<90;j++){
   w.update(1/60);
   if(j!==0&&j!==30&&j!==89)continue;
   for(const id of batch){
    const info=report[id]??={samples:0,error:0};
    const shapes=sizes.map(s=>{
     const e=w.byId.get(id+'-'+s);
     if(!e||!e.colliders.length||Math.abs(e.scale.x-s)>1e-5){info.invalid=true;return []}
     return e.colliders.flatMap(c=>['X','Y','Z'].flatMap(a=>['min','max'].map(k=>(c[k+a]-e.pos[a.toLowerCase()])/s)));
    });
    for(const shape of shapes.slice(1)){
     info.samples++;
     if(shape.length!==shapes[0].length)info.invalid=true;
     shape.forEach((n,index)=>{if(!Number.isFinite(n))info.invalid=true;else info.error=Math.max(info.error,Math.abs(n-shapes[0][index]))})
    }
   }
  }
 }finally{w?.dispose();q.restore()}
}
fs.writeFileSync('docs/qa/release/guides22/dimensions.json',JSON.stringify(report));
const bad=Object.entries(report).filter(([k,v])=>v.invalid||v.error>.02);
console.log(ids.length,bad.length,bad.map(x=>x[0]).join(' '));if(bad.length)process.exitCode=1;
