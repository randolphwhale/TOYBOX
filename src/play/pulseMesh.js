// Detached wave meshes live in scene space. Each pair of vertices spans
// the advancing front, using the same surface samples as contact.
import {BufferGeometry,BufferAttribute,Vector3,DoubleSide} from 'three';
import {beginWave,wavePose} from './orbits.js';
import {kartOf} from './contactShape.js';
const n=64;
export function startPulse(owner,r,origin=owner.pos){
 const w={r,at:origin.clone(),basis:owner.gravityFrame?.q.clone()};
 beginWave(owner,w,origin);return w;
}
export function drawPulse(owner,w,m,p,r){
 w.r=r;
 let hit=false;
 const kart=kartOf(p),extra=kart?Math.max(0,(kart.body.radius??.96)-.4):0;
 if(kart)p=kart;
 const front=w.orbit?wavePose(owner,w,p,extra):null;
 if(!m.userData.pulse){
  m.userData.pulse=true;
  const g=new BufferGeometry(),idx=[];
  g.setAttribute('position',new BufferAttribute(new Float32Array(n*6),3));
  for(let j=0;j<n;j++){const i=j*2,b=(i+2)%(2*n);idx.push(i,i+1,b,b,i+1,b+1)}
  g.setIndex(idx);m.geometry=g;m.material=m.material.clone();m.material.side=DoubleSide;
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
 attr.needsUpdate=true;m.geometry.computeBoundingSphere();m.visible=!front?.done;
 if(front)hit=front.hits&&!front.done;
 else if(p){
  v.copy(p.pos);if(owner.gravityFrame)v.applyQuaternion(owner.gravityFrame.q);
  if(w.basis)v.applyQuaternion(w.basis.clone().invert());
  v.sub(w.at);hit=Math.abs(v.y)<.55&&Math.abs(Math.hypot(v.x,v.z)-r)<.52+extra;
 }
 if(!hit||w.hit)return false;
 w.hit=true;return true;
}
