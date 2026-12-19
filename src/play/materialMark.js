// An effect is born at a scene point in the support's *current* pose.
// Keep its position and basis relative to that pose so a pitched hinge,
// a yawing platform and a translating moon use the same update.
import {Vector3 as V,Quaternion as Q} from 'three';
import {markOnPlanet} from './orbits.js';
const Y=new V(0,1,0),delta=new Q(),tilt=new Q();
export function materialRotation(e,out=new Q()){
 out.setFromAxisAngle(Y,e.yaw||0);
 if(e._colTilt)out.multiply(tilt.fromArray(e._colTilt));
 else if(e._motionTilt)out.multiply(e._motionTilt.quaternion);
 return out.normalize();
}
export function materialMark(pos,rotation,field=null){
 const m={pos:pos.clone(),rotation:rotation.clone(),field,turn:0};
 if(field){
  m.offset=pos.clone().sub(field.pos);
  m.base=rotation.clone();m.inverse=materialRotation(field).invert();
  m.spin=new Q();
 }
 return m;
}
export function updateMark(m){
 const f=m.field;
 if(!f)return m;
 materialRotation(f,delta).multiply(m.inverse);
 // turn is a revision for consumers that invalidate their collision
 // proxy only when orientation changes, independent of translation.
 if(1-Math.abs(m.spin.dot(delta))>1e-14){
  m.turn++;m.spin.copy(delta);
  m.rotation.copy(delta).multiply(m.base).normalize();
 }
 m.pos.copy(m.offset).applyQuaternion(m.spin).add(f.pos);
 return m;
}
export function arenaMark(owner,point){
 const frame=owner.gravityFrame,field=frame?.orbit?.field;
 const rotation=frame?.q.clone()||new Q();
 if(!field)return materialMark(point.clone().applyQuaternion(rotation),rotation);
 const {pos,axis}=markOnPlanet(frame,point);
 rotation.premultiply(new Q().setFromUnitVectors(Y.clone().applyQuaternion(rotation),axis));
 return materialMark(pos,rotation,field);
}
