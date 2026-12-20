// Verify the physical shoe meshes before merging, then allow the six campaign
// actors to pick their own paths with normal play batching and the game camera.
import {engine,makeWorld,seedRandom} from './lib.mjs';
import {world} from '../../src/games/unboxing/w1/index.js';
import {allNPCs} from '../../src/systems/npc.js';
import {Vector3, Matrix4} from 'three';
import assert from 'node:assert/strict';
const {registry}=await engine();await registry.ensureAll();
const npcs=allNPCs(),vec=new Vector3(),m=new Matrix4(),restore=seedRandom(7040);
const part=(type,id,pos,s=1,yaw=0)=>({type,id,pos,scale:[s,s,s],props:{},rot:0,yaw});
function sole(n,leg){
 const mesh=leg.children.find(c=>c.geometry?.type==='SphereGeometry');
 assert(mesh,n.part.type+' shoe missing');
 mesh.updateWorldMatrix(true,false);
 const a=mesh.geometry.attributes.position;
 m.copy(n.object3D.matrixWorld).invert().multiply(mesh.matrixWorld);
 let y=Infinity;
 for(let i=0;i<a.count;i++)y=Math.min(y,vec.fromBufferAttribute(a,i).applyMatrix4(m).y);
 return y;
}
const field={version:1,name:'Rig sample',settings:{},parts:[
 part('start','s',[0,1,1]),part('ground_slab','g',[0,0,0]),
 ...npcs.map(({id},i)=>part(id,'n'+i,[i%11*5,1,8+Math.floor(i/11)*5],[.5,1,2][i%3],i*17%360))]};
const w=await makeWorld(field,{noBatch:true});
try{
 const actors=w.entities.filter(e=>e.isNPC);
 assert.equal(actors.length,npcs.length);assert(actors.length>=110);
 let grounded=0,ghost=0,maxGap=0,minLift=Infinity,maxTurn=0,total=0;
 const modes={};
 for(const n of actors){
  const id=n.part.type,r=n.refs;
  modes[n.rec.idle]=(modes[n.rec.idle]||0)+1;
  n.t=1800.73;
  const dt=1/60;
  let liftL=0,liftR=0,walkArc=0,rest=0;
  const turn=(spd,i)=>{
    n.body.vel.set(spd*Math.sin(i*.04),0,spd*Math.cos(i*.04));const before=r.legL?.rotation.x||0;
    n.puppetStep(dt);
    assert(Number.isFinite(r.bod.position.y+r.armR.rotation.x+r.head.rotation.y),id);
    if(!r.legL)return;
    const change=Math.abs(r.legL.rotation.x-before);
    maxTurn=Math.max(maxTurn,change);
    if(i>46&&i<136){
     const l=sole(n,r.legL),rgt=sole(n,r.legR);
     maxGap=Math.max(maxGap,Math.abs(Math.min(l,rgt)));
     assert(Math.abs(Math.min(l,rgt))<.0015,id+' support gap '+[l,rgt]);
     liftL=Math.max(liftL,l);liftR=Math.max(liftR,rgt);
     walkArc=Math.max(walkArc,Math.abs(r.legL.rotation.x));total++;
    }
    if(i>218)rest=Math.max(rest,Math.abs(r.legL.rotation.x));
  };
  for(let i=0;i<230;i++)turn(i<15?0:i<136?1.6:i<155?7.5:i<161?80:0,i);
  if(r.legL){
   assert(walkArc>.535&&walkArc<.566&&rest<.001,id+' motion');
   assert(liftL>.08&&liftR>.08,id+' return foot');minLift=Math.min(minLift,liftL,liftR);grounded++;
  }else ghost++;
  assert(r.bod.position.y<=.181&&r.bod.position.y>=-.062,id);
 }
 console.log('rigs',JSON.stringify({grounded,ghost,modes,total,maxGap,minLift,maxTurn}));
 assert(maxTurn<.31);
}finally{w.dispose()}
const hub=await makeWorld(world.levels['w1-hub']);
try{
 const cast=hub.entities.filter(e=>e.isNPC);assert.equal(cast.length,6);
 const count=new Map(cast.map(e=>[e,0]));let limit=0,maxSlide=0,largest=0,previous=hub.camera.camera.position.clone();
 const poses=cast.map(n=>({hip:0,pos:n.pos.clone()}));
 for(let i=0;i<30*36;i++){
  hub.update(1/30);
  if(i>120)maxSlide=Math.max(maxSlide,previous.distanceTo(hub.camera.camera.position));
  previous.copy(hub.camera.camera.position);
  for(let j=0;j<cast.length;j++){
   const n=cast[j],r=n.refs,prev=poses[j];
   if(n.state==='walk'&&!prev.walk)count.set(n,count.get(n)+1);
   if(i)limit=Math.max(limit,Math.abs(prev.hip-r.legL.rotation.x));
   largest=Math.max(largest,prev.pos.distanceTo(n.pos));
   prev.pos.copy(n.pos);prev.hip=r.legL.rotation.x;prev.walk=n.state==='walk';
   assert(!n._errd&&!hub._pErr);
  }
 }
 console.log('36 seconds of natural wandering',JSON.stringify({walks:Object.fromEntries([...count].map(([n,v])=>[n.part.type,v])),limit,largest,maxSlide}));
 assert([...count.values()].every(v=>v>=2));assert(limit<.22&&largest<.055);
 const grubb=cast.find(n=>n.part.type==='npc_meadow_mole');
 grubb.interact();assert(grubb.talking);
 for(let i=0;i<60;i++)hub.update(1/60);
 assert(Math.abs(grubb.refs.legL.rotation.x)<.004);
 grubb.hub.closePanel();assert(!grubb.talking);
 grubb.rpgEscort={};for(let i=0;i<55;i++)hub.update(1/60);
 assert(grubb.escorting);assert(grubb.pos.distanceTo(hub.player.pos)<8);
 grubb.rpgEscort=null;
 grubb.onHit({kind:'punch',from:hub.player});assert(grubb.fleeT>0);
 for(let i=0;i<190;i++)hub.update(1/60);
 assert(grubb.fleeT<=0&&!grubb._errd&&!hub._pErr);
 console.log('PASS talk, follow, alarm and settle');
}finally{hub.dispose();restore()}
