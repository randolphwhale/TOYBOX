import * as THREE from 'three';
import assert from 'node:assert/strict';
import {spinProxy} from '../../src/gfx/instancing.js';
const scene=new THREE.Scene(),ctx={root:scene};
const create=i=>{
 const v=spinProxy(ctx,'spin-test',()=>new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial()));
 scene.add(v.object3D);v.object3D.position.x=i;return v;
};
const slots=Array.from({length:1200},(_,i)=>create(i));
const set=slots[0].set,m=new THREE.Matrix4();
for(let frame=0;frame<60;frame++){
 if(frame===15){for(let i=0;i<80;i++){slots[i].dispose();slots[i]=create(2000+i)}}
 if(frame===30)for(let i=0;i<350;i++)slots.push(create(i+5000));
 const shown=slots.filter((s,i)=>s.object3D.visible=frame===59||frame>0&&(frame+i)%7===0).sort((a,b)=>a.id-b.id);
 scene.updateMatrixWorld();set._sync();set.flush();
 for(const {mesh} of set.parts){
  assert.equal(mesh.count,shown.length);
  for(let i=0;i<mesh.count;i++){
   mesh.getMatrixAt(i,m);assert.equal(m.elements[12],shown[i].object3D.position.x);assert.equal(set.idOf(i),shown[i].id);
  }
 }
}
console.log('PASS 60 visibility changes, slot reuse, capacity growth and stable draw IDs');for(const s of slots)s.dispose()
