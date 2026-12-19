import {engine,makeWorld,silence} from './lib.mjs';
import fs from 'node:fs';
const {registry}=await engine();await registry.ensureAll();
const defs=registry.allDefs().filter(d=>d.category==='enemies'&&!d.hidden);
const part=(type,i)=>({id:type,type,props:{},pos:[i*40,1,0],scale:[1,1,1],yaw:0,rot:0});
const missing={},direct=[],errors=[];
for(let i=0;i<defs.length;i+=15){
 const muted=silence();let w;
 try{
  const parts=[part('start',-1),...defs.slice(i,i+15).map((d,k)=>part(d.id,k))];
  w=await makeWorld({version:1,parts,settings:{noBatch:true}});
  for(const e of w.entities){
   if(!e.isActor&&!e.isEnemy)continue;
   if(e.def?.clockwork&&e.isEnemy&&typeof e.hurtPlayer==='function'&&typeof e.onHit==='function'&&!e.def.hidden)direct.push(e.part.type);
   for(let proto=Object.getPrototypeOf(e);proto&&proto!==Object.prototype;proto=Object.getPrototypeOf(proto)){
    for(const {value}of Object.values(Object.getOwnPropertyDescriptors(proto))){
     if(typeof value!=='function'||/^class/.test(String(value)))continue;
     for(const m of String(value).matchAll(/\bthis\.(\w+)\(/g)){
      if(!(m[1] in e))(missing[m[1]]||=new Set()).add(e.part.type);
     }
    }
   }
  }
 }finally{w?.dispose();muted.restore();errors.push(...muted.errs)}
}
console.log('direct',new Set(direct).size,'errors',errors.length);
for(const [k,v]of Object.entries(missing))console.log(k,v.size,[...v].slice(0,5));
fs.writeFileSync(process.argv[2]||'clockActors.json',JSON.stringify([...new Set(direct)],null,1))
