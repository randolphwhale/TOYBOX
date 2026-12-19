import {engine,makeWorld} from './lib.mjs';
import assert from 'node:assert/strict';
import {hazardRange} from '../../src/systems/hazards.js';
const {registry:r,kit,THREE}=await engine();
const {SPECIES_LIST}=await import('../../src/kits/battle/data/species.js');
const part=(type,props={},scale=[1,1,1])=>({id:type,type,pos:[0,0,0],scale,props,rot:0,yaw:0});
const world=(p)=>makeWorld({version:1,name:'custom',settings:{},parts:[{...part('start'),pos:[0,4,-18]},p]},{noBatch:true});
for(const sp of SPECIES_LIST){
 const root=r.getDef('bt_world_pet').buildMesh(part('bt_world_pet',{species:sp.name}),kit);
 assert.ok(root.userData.refs.pet.userData.pet);
 assert.ok(!new THREE.Box3().setFromObject(root).isEmpty());
}
console.log('Species',SPECIES_LIST.length);
for(const cracks of ['none','visible','subtle']){
 const m=r.getDef('mv_secret_wall').buildMesh(part('mv_secret_wall',{cracks,width:16,height:.5,depth:3}),kit);
 assert.equal(m.userData.refs.cracks.children.length,cracks==='none'?0:2)
}
const gate=r.byCategory().find(c=>c.id==='obstacles').defs.find(d=>d.label==='Beam Gate');
let contacts=0;
for(const {value} of gate.props.pattern.options)for(const height of [1.5,3.74,14,32]){
 const w=await world(part(gate.id,{pattern:value,height,...gate.props.pattern.presets[value]},[16,1,2]));
 const e=w.byId.get(gate.id);
 assert.equal(e.colliderDescs[0].h,height);
 assert.ok(hazardRange(e)>51);
 let hits=0;
 for(let frame=0;frame<130;frame++){
  w.ctx.time=frame*.05;e.update(.05,w.ctx);
  for(const a of e.refs.parts)if(a.live){
   const {x,y,z}=a.node.position;
   assert.ok(y>=0&&y<=height);
   const probe={x:x*16,y:y+.44,z:z*2};
   assert.ok(e.kartHit(probe,{}),value);
   assert.ok(!e.kartHit({...probe,y:height+4},{}));
   contacts++;hits++;
  }
 }
 assert.ok(hits);w.dispose()
}
console.log('Beam contacts',contacts);
for(const id of ['ph_page','ph_stair','ph_shy','ph_zipper'])for(const layout of ['original','straight','wave','diagonal','zigzag'])for(const platforms of [2,11,32]){
 const w=await world(part(id,{platforms,layout,reverse:true,rise:.35,openPages:3},id==='ph_shy'?[2,1,2]:[2,1,1.5]));
 const e=w.byId.get(id);
 assert.equal(e.colliders.length,platforms);
 for(let i=0;i<24;i++)w.update(1/60);
 assert.ok(!e._errd);
 for(const [i,n] of e.refs.nodes.entries())assert.deepEqual(n.position.toArray(),e.colliderDescs[i].offset);
 if(id==='ph_page')assert.equal(e.refs.nodes.filter(n=>n.visible).length,Math.min(platforms,3));
 w.dispose();
}
console.log('60 custom paths');
for(const poundBreak of [false,true]){
 const w=await world(part('ph_egg',{landings:5,poundBreak,repair:false},[3,1,3]));
 const e=w.byId.get('ph_egg');
 Object.defineProperty(e,'player',{value:{pos:new THREE.Vector3(),grounded:true,state:'poundLand',groundCollider:e.colliders[0]}});
 e.update(.01,w.ctx);
 assert.equal(e.count,poundBreak?5:1);
 for(let i=0;i<260;i++)e.update(1/60,w.ctx);
 assert.equal(e.refs.nodes[0].visible,!poundBreak);
 w.dispose();
}
console.log('PASS fracture settings and custom paths');
for(const shape of ['bar','cross','disc'])for(const speed of [-90,90]){
 const w=await world(part('rotating_platform',{speed,shape,turnDegrees:45,stepPause:.4,deck:'teal',stripe:'white'},[8,1,2]));
 const e=w.byId.get('rotating_platform');
 for(let i=0;i<54;i++)e.update(1/60,w.ctx);
 assert.ok(Math.abs(e.ang-Math.sign(speed)*Math.PI/4)<.0001);
 assert.ok(!e._errd);
 if(shape==='disc'){
   assert.equal(e.colliderDescs[0].top(.9,.9),0);
   assert.equal(e.colliderDescs[0].top(.9,0),1);
 }
 w.dispose();
}
console.log('PASS six pause turns and stretched disc');
