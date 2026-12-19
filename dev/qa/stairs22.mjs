import {engine,makeWorld} from './lib.mjs';
import assert from 'node:assert/strict';
const {registry}=await engine();await registry.ensureAll();
const cases=[
 ['meadow_toadstool_stairs',{capCount:8,reverseCaps:true},16],
 ['cloud_spiral_stair',{stepCount:20,clockwise:true},21],
 ['home_build_steps',{treadCount:12,reverseSteps:true},12],
 ['home_build_fence',{railCount:15},16],
 ['star_blast_doors',{count:8,wave:.25,period:2},32]
];
let checks=0;
for(const s of [1,1.5,3]){
 const parts=cases.map(([id,props],i)=>({type:id,id,pos:[12*i,0,0],yaw:35,scale:[s,s,s],props}));
 const w=await makeWorld({version:1,name:'counts',parts:[{type:'start',id:'p',pos:[-6,3,0]},...parts],settings:{noBatch:true}});
 for(const [id,,n] of cases){
  const e=w.byId.get(id);assert.equal(e.colliders.length,n,id);
  for(const c of e.colliders)assert.ok(Number.isFinite(c.minX+c.maxX+c.minY+c.maxY+c.minZ+c.maxZ),id);
  checks++;
 }
 const e=w.byId.get('star_blast_doors');let moving=0;
 for(let t=0;t<180;t++){
  w.update(1/60);
  for(const [i,door] of e.refs.doors.entries()){
   const c=e.handle(i*4+3);assert.ok(Math.abs(c.minY-door.position.y*s)<.001);assert.ok(Math.abs(c.maxY-s*3.6)<.001);
   if(door.position.y>.01&&door.position.y<3.19)moving++;
   checks++;
  }
 }
 assert.ok(moving>0);w.dispose();
}
console.log('PASS',checks,'counts, bounds and sliding panel positions');
