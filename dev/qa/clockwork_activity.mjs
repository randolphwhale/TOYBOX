// A stationary launcher, a patrol and a timed trap need different evidence.
// Probe live pieces and descendants with a nearby hero, including motion in
// child joints, contact changes, pattern emissions and visible warnings.
import {engine, makeWorld} from './lib.mjs';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const part=(type,x,y,z,id)=>({type,pos:[x,y,z],scale:[1,1,1],yaw:0,rot:0,id,props:{}});
export async function nearbyActivity(d){
 const w=await makeWorld({version:1,name:'Pattern test',settings:{},parts:[
 {...part('ground_slab',0,0,0,'ground'),scale:[6,1,6]},part('start',0,1,-5,'start'),part(d.id,0,1,0,'subject')
 ]},{noBatch:true});
 const subject=w.byId.get('subject'); assert.ok(subject,d.id);
 const initial=new Map();let why='';
 for(let f=0;f<360&&!why;f++){
   const p=w.player;p.iframes=1;
   if(f%60===0){p.pos.set(f%120?1:0,1,f%120?.35:-3);p.vel.set(0,0,0);}
   w.update(1/30);
   if(f%3)continue;
   const root=subject.object3D;
   if(f>0&&w.entities.some(e=>e.isProjectile && e.alive!==false)){why='projectile';break}
   for(const e of w.entities){
     if(e!==subject && !e.spawned)continue;
     const signature=[...e.pos.toArray(),e.yaw,e.noContact,e.stompable,e.body?.height,e.contactDamage].join(',');
     if(initial.has(e)&&initial.get(e)!==signature){why='body or contact';break}
     initial.set(e,signature);
   }
   for(const group of [root,...(Array.isArray(subject.meshes)?subject.meshes:[])]) if(!why)group?.traverse(n=>{
     if(why)return;
     const s=[n.visible,n.position.x,n.position.y,n.position.z,...n.quaternion.toArray(),...n.scale.toArray(),n.material?.color?.getHex?.(),n.material?.emissive?.getHex?.(),n.material?.opacity].join(',');
     if(initial.has(n)&&initial.get(n)!==s)why='visual motion';
     initial.set(n,s);
   });
 }
 w.dispose();return why;
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
 const {registry}=await engine();
 const parts=registry.allDefs().filter(d=>d.clockwork&&!d.hidden);
 const counts={},missing=[];
 for(const d of parts){
   const why=await nearbyActivity(d);
   if(!why)missing.push(d.id);else counts[why]=(counts[why]||0)+1;
 }
 console.log(JSON.stringify({parts:parts.length,counts,missing}));assert(!missing.length);
}
