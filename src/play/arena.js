// Boss logic runs in its gravity frame. Scene effects use world coordinates.
// Return both the world transform and the local point used for contact.
import {Vector3 as V,Quaternion as Q,InstancedMesh,Matrix4,CylinderGeometry,DynamicDrawUsage} from 'three';
import {markOnPlanet,beamPath} from './orbits.js';
const Y=new V(0,1,0),identity=new Q();
export function groundMark(e,local){
 const f=e.gravityFrame,q=f?.q||identity,inv=f?.inv||identity;
 const {pos,axis}=f?.orbit?markOnPlanet(f,local):{pos:local.clone().applyQuaternion(q),axis:Y.clone().applyQuaternion(q)};
 const up=axis.clone().applyQuaternion(inv);
 return {pos,axis,local:pos.clone().applyQuaternion(inv),up,tilt:new Q().setFromUnitVectors(Y,up)};
}
export function arenaPath(e,angle,h,length){
 const f=e.gravityFrame;
 if(f?.orbit)return beamPath(e,angle,h,length);
 const d=new V(Math.sin(angle),0,Math.cos(angle));
 return [e.pos.clone().addScaledVector(Y,h),e.pos.clone().addScaledVector(Y,h).addScaledVector(d,length)];
}
export function pathHit(path,feet,width,skip=0){
 const delta=new V(),edge=new V();
 for(let j=1;j<path.length;j++){
  const a=path[j-1],b=path[j];
  edge.subVectors(b,a);const len=edge.length();
  if(len<=skip){skip-=len;continue}
  delta.subVectors(feet,a);edge.divideScalar(len);
  delta.addScaledVector(edge,-Math.min(len,Math.max(skip,delta.dot(edge))));
  if(delta.lengthSq()<width*width)return true;
  skip=0;
 }
 return false;
}
// Reuse a single draw and one set of matrices for an entire curved sweep.
export function stroke(e,key,path,mat,radius,frame,skip=0){
 let mesh=e[key];
 if(!mesh){
  mesh=e[key]=e.addFx(new InstancedMesh(new CylinderGeometry(1,1,1,8),mat,72));
  mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(DynamicDrawUsage);
 }
 mesh.visible=true;
 const mid=new V(),edge=new V(),rot=new Q(),scale=new V(),m=new Matrix4();
 let n=0;
 for(let j=1;j<path.length;j++){
  const a=path[j-1],b=path[j];edge.subVectors(b,a);
  const len=edge.length();if(len<=skip){skip-=len;continue}
  edge.divideScalar(len);mid.copy(a).addScaledVector(edge,(skip+len)/2);
  if(frame){edge.applyQuaternion(frame.q);mid.applyQuaternion(frame.q)}
  rot.setFromUnitVectors(Y,edge);scale.set(radius,len-skip+.018,radius);
  mesh.setMatrixAt(n++,m.compose(mid,rot,scale));skip=0;
 }
 mesh.count=n;mesh.instanceMatrix.needsUpdate=true;
}
