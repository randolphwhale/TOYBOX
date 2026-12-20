// Resource and hit controls, deliberately separate from full fight outcomes.
import {engine} from '../lib.mjs';
import assert from 'node:assert/strict';
const {THREE:T}=await engine();
const {pulseMesh,startPulse,drawPulse}=await import('../../../src/play/pulseMesh.js');
const {disposeTree}=await import('../../../src/parts/enemies_base.js');
const owner={pos:new T.Vector3()},hero={pos:new T.Vector3(0,0,1)};
for(const kind of ['private','shared','existing-private','existing-shared']){
 const own=kind.endsWith('private'),existing=kind.startsWith('existing');
 const mat=new T.MeshBasicMaterial({opacity:.6}),geo=new T.RingGeometry(.7,1,16);
 let materialDisposed=0,meshMatDisposed=0,geometryDisposed=0,meshGeoDisposed=0;
 mat.addEventListener('dispose',()=>materialDisposed++);
 geo.addEventListener('dispose',()=>geometryDisposed++);
 geo.userData.shared=!own;
 const mesh=existing?new T.Mesh(geo,mat):pulseMesh(mat,own);
 if(own)mesh.userData.ownMat=true;
 const w=startPulse(owner,0);
 assert(!drawPulse(owner,w,mesh,{pos:new T.Vector3(0,1,1)},1),'jump');
 assert(drawPulse(owner,w,mesh,hero,1),'first crossing');
 assert(!drawPulse(owner,w,mesh,hero,1),'duplicate');
 assert(mesh.userData.ownMat&&mesh.material.side===T.DoubleSide);
 assert.equal(mesh.material===mat,own);
 if(!own){
  assert.equal(mat.side,T.FrontSide);
  mesh.material.opacity=.2;
  assert.equal(mat.opacity,.6);
 }
 const g=mesh.geometry,m=mesh.material;
 g.addEventListener('dispose',()=>meshGeoDisposed++);
 m.addEventListener('dispose',()=>meshMatDisposed++);
 for(let n=1;n<60;n++){
  assert(!drawPulse(owner,w,mesh,hero,n/20),'second hit');
  assert.equal(mesh.geometry,g);assert.equal(mesh.material,m);
 }
 const w2=startPulse(owner,0);
 assert(drawPulse(owner,w2,mesh,hero,1),'pooled crossing');
 disposeTree(mesh);
 assert.equal(meshGeoDisposed,1);assert.equal(meshMatDisposed,1);
 assert.equal(materialDisposed,own?1:0);
 assert.equal(geometryDisposed,existing&&own?1:0);
 console.log(JSON.stringify({kind,meshGeoDisposed,meshMatDisposed,materialDisposed,geometryDisposed,issues:[]}));
 if(!materialDisposed)mat.dispose();
 if(!geometryDisposed)geo.dispose();
}
