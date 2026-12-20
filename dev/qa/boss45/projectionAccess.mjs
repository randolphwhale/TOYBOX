// Targeted first-query order and moving-deck controls. This script moves
// a deck inside a query frame, then restores it. It never counts a win.
import assert from 'node:assert/strict';
import {engine,makeWorld,setInput,stubInput,seedRandom} from '../lib.mjs';
import {mission} from './levels.mjs';
import {num} from './drive.mjs';
const {registry,THREE:T}=await engine();await registry.ensureAll();
const V=T.Vector3,up=new V(0,1,0),down=new V(0,-1,0),id='cloud_captain_petrel';
for(const shape of ['moon','column']){
 const restore=seedRandom(45);let w;
 try{
  const {level}=mission(id,shape,{gear:'gallery_six'});
  w=await makeWorld(level);setInput(w,stubInput());
  const actor=w.entities.find(x=>x.part.type===id);
  for(let i=0;i<63;i++)w.update(1/60);
  const ship=actor.sloops[0],f=ship.gravityFrame,s=f.space;
  assert(s.pending,'expected no deck physics');
  assert(!w.player.gravityFrame.space.pending,'deferred the player');
  assert(!actor.gravityFrame.space.pending,'deferred a mover');
  for(const test of ['world','collision','direct','move','after','support']){
   const saved=ship.pos.clone(),yaw=ship.yaw;
   const origin=new V(.12,6.8,-1.55).applyAxisAngle(up,yaw).add(saved.clone().applyQuaternion(f.inv));
   const reference=new s.constructor(w);
   reference.prepare(saved,f.q,f.orbit);
   const expected=reference.col.raycast(origin,down,4);
   assert(expected?.collider.owner===ship,'reference missed moving solid');
   const point=expected.point;
   const travel=expected.collider.pointDelta(point.x,point.y,point.z,1/120,[]);
   const before=s.mark||0;
   let result,diff=0;
   s.tick=null;
   const read=col=>col.raycast(origin,down,4);
   if(test==='support')ship.groundCollider=expected.collider;
   w.gravity.run(ship,()=>{
    const api=w.ctx.world;
    if(test==='support'){
     assert(!s.pending);
     assert(ship.groundCollider!==expected.collider&&ship.groundCollider.original===expected.collider.original);
     result=read(api);
    }else{
     assert(s.pending);
     // Query a point on the entry pose after a local animation advances.
     // The deck itself must be projected from its original world pose.
     const at=ship.pos.clone();
     ship.pos.add(new V(.8,-.25,.8));ship.yaw+=.89;
     if(test==='world')result=read(api);
     if(test==='collision')result=read(api.collision);
     if(test==='direct')result=read(f.space.col);
     if(test==='move'){
      const b={pos:point.clone().addScaledVector(up,.02),vel:new V(0,-4,0),radius:.05,height:.4};
      api.moveBody(b,1/60);
      assert(b.grounded&&b.groundCollider?.owner===ship,'missed real step');
      result=read(api);
     }
     ship.pos.copy(at);ship.yaw=yaw;
     if(test==='after'){assert(s.pending);return}
    }
    const {groundAt}=api;
    const contact=groundAt(origin.x,origin.z,origin.y,4);
    assert(contact?.collider===result.collider,'two queries, different hull');
    const displacement=result.collider.pointDelta(point.x,point.y,point.z,1/120,[]);
    diff=new V().fromArray(travel).distanceTo(new V().fromArray(displacement));
    assert(diff<1e-8,'lost support transport');
   });
   if(test==='support')delete ship.groundCollider;
   if(test==='after')result=read(s.col);
   assert(result&&result.collider.original===expected.collider.original);
   assert(result.point.distanceTo(point)<1e-9,'late owner reprojection');
   assert(s.mark===before+1&&!s.pending,'built projection again in one step');
   assert(saved.distanceTo(ship.pos)<1e-9&&ship.yaw===yaw);
   console.log(JSON.stringify({shape,test,travel:travel.map(num),diff:num(diff),read:num(result.dist),issues:[]}));
  }
  assert(s.entries.size>10);
  for(let i=0;i<122;i++)s.defer(ship.pos,f.q,f.orbit);
  assert(!s.entries.size&&!s._col.all.size&&s.pending);
  assert(s.col.all.size>10&&!s.pending);
  console.log(JSON.stringify({shape,test:'eviction',issues:[]}));
 }finally{w?.dispose();restore()}
}
