import {engine} from './lib.mjs';
import assert from 'node:assert/strict';
const {registry,kit,THREE}=await engine();
await registry.ensureAll();
const defs=registry.allDefs().filter(d=>d.props?.sectionCount && d.props.sectionLayout);
let tested=0;
for(const d of defs){
 const base={type:d.id,id:d.id,props:{},pos:[0,0,0],yaw:0,rot:0,scale:[1.5,2,1.5]};
 const bs=d.sizeFor(base),cs=d.colliders(base)?.filter(Boolean)||[];
 for(const sectionLayout of ['across','forward','zigzag','staggered']){
   const p={...base,props:{sectionCount:3,sectionLayout,sectionGap:.5,sectionRise:.3}};
   const size=d.sizeFor(p),model=d.buildMesh(p,kit),cols=d.colliders(p)||[];
   assert.equal(model.children.length,3,d.id);
   assert.equal(cols.length,3*cs.length,d.id);
   assert.ok(size.every(Number.isFinite)&&Math.abs(size[1]-bs[1]-.6)<.001,d.id);
   for(const [i,obj] of model.children.entries()){
     assert.equal(obj.children.length,1,d.id);
     const offset=obj.position.toArray();
     for(let j=0;j<cs.length;j++){
       const c=cols[i*cs.length+j];
       assert.deepEqual(c.offset,offset.map((v,k)=>v+(cs[j].offset?.[k]||0)),d.id);
     }
   }
   assert.ok(Number.isFinite(new THREE.Box3().setFromObject(model).max.x),d.id);
   tested++;
 }
}
console.log(defs.length,'definitions',tested,'layouts');
