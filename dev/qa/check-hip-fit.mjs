import assert from 'node:assert/strict';
import * as THREE from 'three';
import {engine,makeWorld} from './lib.mjs';
const {registry}=await engine();
await registry.ensureAll();
const {Input}=await import('../../src/play/Input.js');
const {createBindings}=await import('../../src/input/Bindings.js');
const part=(type,pos,props={},scale=[1,1,1])=>({type,id:type,pos,props,scale,yaw:0,rot:0});
const w=await makeWorld({version:1,name:'Landing',settings:{killY:-30},parts:[
  part('start',[0,0.1,0],{who:'lass'}),part('block',[0,-1,0],{},[60,1,60])
]});
const input=new Input(null,{bindings:createBindings({v:3,binds:{}})});
input.testPointerLock=true;
w.input=w.ctx.input=input;
const p=input.player=w.player, model=p.model;
const base=model.wearParts.under.find(o=>o.geometry.attributes.position.count===37*11);
assert.ok(base,'Default detail uses 36 segments with an extra row for the rim');
const seat=model.wearParts.under.find(o=>o!==base && o.parent===base.parent);
assert.ok(seat,'The base layer and seat share the hip joint');
const pos=base.geometry.attributes.position, vertex=i=>new THREE.Vector3().fromBufferAttribute(pos,i);
const ray=new THREE.Raycaster(), testSeat=new THREE.Mesh(seat.geometry,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));
testSeat.updateMatrixWorld(true);
const inset=new THREE.Matrix4().copy(seat.matrix).invert().multiply(base.matrix);
let inside=0, offset=Infinity;
for(let i=0;i<36;i++){
  const v=vertex(37*10+i).applyMatrix4(inset);
  const direction=new THREE.Vector3(v.x,0,v.z);
  if(direction.length()<1e-7) direction.set(1,0,0);
  ray.set(v,direction.normalize());
  const hit=ray.intersectObject(testSeat,false)[0];
  if(hit){inside++;offset=Math.min(offset,hit.distance);}
}
console.log('Rim vertices with hip surface outside them',inside,'of 36, minimum inset',offset);
let charged=false,kicked=false,landed=false,maxY=0,gap=0,frames=0;
const startMatrix=new THREE.Matrix4(), relative=new THREE.Matrix4();
function step(n){
  for(let i=0;i<n;i++){
    w.update(1/60);
    model.root.updateMatrixWorld(true);
    relative.copy(seat.matrixWorld).invert().multiply(base.matrixWorld);
    if(!frames) startMatrix.copy(relative);
    assert.ok(relative.elements.every((x,j)=>Number.isFinite(x)&&Math.abs(x-startMatrix.elements[j])<1e-6));
    for(const j of [0,1,35]){
      const k=(18-j+36)%36;
      for(const row of [9,10]){
        const a=vertex(row*37+j).applyMatrix4(base.matrixWorld);
        const b=vertex(row*37+k).applyMatrix4(base.matrixWorld);
        gap=Math.max(gap,a.distanceTo(b));
      }
    }
    if(p._charge?.kind==='skykick')charged=true;
    if(charged && p.pos.y>1.5)kicked=true;
    if(kicked && p.grounded)landed=true;
    maxY=Math.max(maxY,p.pos.y);
    frames++;
  }
}
step(30);input.simulateKey('ShiftLeft',true);step(4);
input.simulateMouse(2,true);step(95);
input.simulateMouse(2,false);input.simulateKey('ShiftLeft',false);step(145);
console.log('Kick cycle',JSON.stringify({frames,charged,kicked,maxY,landed,gap}));
assert.ok(charged && kicked && landed);
assert.ok(gap<1e-6);
assert.equal(inside,36);
w.dispose();
process.exit(0);
