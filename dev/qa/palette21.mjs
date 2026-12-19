// All selectable definitions in isolation. Geometry/material contract only.
// Does not simulate state changes, attachments or texture pixels.
import {engine,silence} from './lib.mjs';
import fs from 'node:fs';
import {palette,dress} from '../../src/gfx/appearance.js';
const {registry,kit}=await engine();
const rows=['ID,Category,Swatches,Materials,Result'];
const totals={};const problems=[];
for(const d of registry.allDefs()){
 if(d.hidden)continue;
 const part={id:'preview',type:d.id,pos:[0,0,0],scale:[1,1,1],yaw:0,rot:0,props:Object.fromEntries(Object.entries(d.props||{}).map(([k,v])=>[k,v.default]))};
 const q=silence();let status='passed',keys=[],n=0;
 try{
   const root=d.buildMesh?.(part,kit);
   keys=palette(root);
   if(!root)status='no preview';
   else{
     const before=new Map();
     const each=fn=>root.traverse(o=>{if(o.material)for(const m of [o.material].flat())if(m)fn(m,o)});
     each(m=>before.set(m,[m.colorWrite,m.depthWrite,m.color?.getHexString()]));
     const reveal=dress(root,{channel:'A',invisible:true,shadow:'on',colors:Object.fromEntries(keys.map(k=>[k,'#dd7829']))},true);
     for(const [m,[c,z,h]] of before)if(m.colorWrite!==c||m.depthWrite!==z||m.color?.getHexString()!==h)throw Error('mutated shared material');
     each((m,o)=>{n++;if(m.colorWrite||m.depthWrite||o.isMesh&&!o.castShadow)throw Error('mask');if(m.color&&m.color.getHexString()!=='dd7829')throw Error('swatch')});
     reveal(true);
     if(!keys.length)status=n?'no material colour':'no drawable';
   }
 }catch(e){status='failed';problems.push([d.id,String(e)])}
 finally{q.restore()}
 totals[status]=(totals[status]||0)+1;rows.push([d.id,d.category,keys.length,n,status].join(','));
}
fs.writeFileSync('docs/qa/release/appearance21/preview.csv',rows.join('\n')+'\n');
console.log(totals,problems.slice(0,12));if(problems.length)process.exitCode=1;
