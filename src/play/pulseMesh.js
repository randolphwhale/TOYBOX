// Detached wave meshes live in scene space. Each pair of vertices spans
// the advancing front, using the same surface samples as contact.
import {BufferGeometry,BufferAttribute,Vector3,DoubleSide,Mesh} from 'three';
import {beginWave,wavePose} from './orbits.js';
import {kartOf} from './contactShape.js';
const n=64;
export function startPulse(owner,r,origin=owner.pos){
 const w={r,at:origin.clone(),basis:owner.gravityFrame?.q.clone()};
 beginWave(owner,w,origin);return w;
}
// Cache-backed kit materials belong to the kit. A pulse changes opacity
// and sidedness on its own copy, disposed by EnemyBase.removeFx. A caller
// with a private material can transfer ownership without another clone.
function ownMaterial(mesh){
 if(!mesh.userData.ownMat){
  mesh.material=mesh.material.clone();mesh.userData.ownMat=true;
 }
 mesh.material.side=DoubleSide;
}
export function pulseMesh(material,owned=false){
 const mesh=new Mesh(new BufferGeometry(),material);
 mesh.userData.ownMat=owned;ownMaterial(mesh);mesh.visible=false;
 return mesh;
}
export function drawPulse(owner,w,m,p,r){
 w.r=r;
 let hit=false;
 const kart=kartOf(p),extra=kart?Math.max(0,(kart.body.radius??.96)-.4):0;
 if(kart)p=kart;
 const front=w.orbit?wavePose(owner,w,p,extra):null;
 if(!m.userData.pulse){
  m.userData.pulse=true;
  // A reused placeholder can come from an existing part. Never dispose
  // shared geometry, and release an actor's private placeholder exactly once.
  if(m.geometry.userData.shared||m.geometry.attributes.position){
   if(!m.geometry.userData.shared)m.geometry.dispose();
   m.geometry=new BufferGeometry();
  }
  const g=m.geometry,idx=[];
  g.setAttribute('position',new BufferAttribute(new Float32Array(n*6),3));
  for(let j=0;j<n;j++){const i=j*2,b=(i+2)%(2*n);idx.push(i,i+1,b,b,i+1,b+1)}
  g.setIndex(idx);ownMaterial(m);
 }
 const attr=m.geometry.attributes.position,v=new Vector3(),d=new Vector3();
 m.position.set(0,0,0);m.scale.setScalar(1);m.quaternion.identity();
 for(let j=0;j<n;j++){
  if(front?.points){
   v.copy(front.points[j]);d.copy(w.orbit.rays[j].dir);
  }else{
   const a=j*Math.PI*2/n;
   d.set(Math.sin(a),0,Math.cos(a));
   if(front){d.applyQuaternion(front.q);v.copy(front.pos).addScaledVector(d,front.radius)}
   else{
    v.copy(w.at);v.y+=.08;v.addScaledVector(d,r);
    if(w.basis){v.applyQuaternion(w.basis);d.applyQuaternion(w.basis)}
   }
  }
  v.addScaledVector(d,-.09);attr.setXYZ(j*2,v.x,v.y,v.z);
  v.addScaledVector(d,.18);attr.setXYZ(j*2+1,v.x,v.y,v.z);
 }
 attr.needsUpdate=true;
 if(!m.material.isMeshBasicMaterial)m.geometry.computeVertexNormals();
 m.geometry.computeBoundingSphere();m.visible=!front?.done;
 if(front)hit=front.hits&&!front.done;
 else if(p){
  v.copy(p.pos);if(owner.gravityFrame)v.applyQuaternion(owner.gravityFrame.q);
  if(w.basis)v.applyQuaternion(w.basis.clone().invert());
  v.sub(w.at);hit=Math.abs(v.y)<.55&&Math.abs(Math.hypot(v.x,v.z)-r)<.52+extra;
 }
 if(!hit||w.hit)return false;
 w.hit=true;return true;
}
