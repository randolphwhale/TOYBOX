import {engine,makeWorld,silence} from './lib.mjs';
import fs from 'node:fs';
const {registry}=await engine();await registry.ensureAll();
const defs=registry.allDefs().filter(d=>!d.hidden&&['contraptions','enemies','logic','sports','land'].includes(d.category));
const results={};
for(let i=0;i<defs.length;i+=30){
 const batch=defs.slice(i,i+30);
 const parts=[{type:'start',id:'p',pos:[0,500,0]},...batch.flatMap((d,j)=>[1,2].map(s=>({id:d.id+'-'+s,type:d.id,pos:[(2*j+s)*50,0,0],scale:[s,s,s],props:{}})))];
 const q=silence();let w;
 try{
  w=await makeWorld({version:1,parts,settings:{killY:-500,noBatch:true}},{scene:false,noBatch:true});
  w.update(1/60);
  for(const d of batch){
   const info=results[d.id]={};
   for(const s of [1,2]){
    const e=w.byId.get(d.id+'-'+s);if(!e)continue;
    const o=e.object3D, lines=[];o.traverseVisible(m=>{if(m.isLineSegments||m.isLine)lines.push(m.name||m.type)});
    const methods=[];let c=Object.getPrototypeOf(e);
    while(c&&!['Entity','Actor','Mech','Object'].includes(c.constructor.name)){for(const k of Object.getOwnPropertyNames(c)){const f=Object.getOwnPropertyDescriptor(c,k)?.value;if(typeof f==='function')methods.push(f.toString())}c=Object.getPrototypeOf(c)}
    info[s]={class:e.constructor.name,scale:e.scale.toArray(),body:e.body?[e.body.radius,e.body.height]:null,vis:o.visible,lines,guide:e._makerGuides?.length,cols:e.colliders.map(c=>[c.kind,c.solid,c.sensor,c.hazard,c.half?.x,c.half?.y,c.radius]),risks:[...new Set(methods.join(' ').match(/distanceTo\w*|\.pos\b|\.body\b|\.scale\b|\.spawn\w*|\.shoot\w*|\.hurt\w*|\.teleport\w*|\.colliders\b|\.height\b|\.radius\b/g))]};
   }
  }
 }finally{w?.dispose();q.restore()}
}
fs.writeFileSync('docs/qa/release/guides22/placements.json',JSON.stringify(results));console.log(defs.length)
