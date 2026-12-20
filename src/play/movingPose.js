// Movers tilt after applying the part scale and before the root yaw.
// Read the physical rotation, including the quaternion retained on a
// non-uniformly scaled tilt node. Its render matrix includes inverse scale.
import {Vector3 as V,Quaternion as Q} from 'three';
const Y=new V(0,1,0),tilt=new Q(),orientation=new Q();
export function materialRotation(e,out=new Q()){
 out.setFromAxisAngle(Y,e.yaw||0);
 if(e._colTilt)out.multiply(tilt.fromArray(e._colTilt));
 else if(e._motionTilt)out.multiply(e._motionTilt.quaternion);
 return out.normalize();
}
// A controller temporarily rotated into its simulation frame already has
// local axes. Do not apply its world tilt a second time.
export const tiltedMover=e=>!!e._motionTilt&&!e.ctx?.worldRef?.gravity?.localVectors?.has(e.pos);
export function moverPoint(e,x,y,z,out=new V()){
 const s=e.scale;
 return out.set(x*(s?.x||1),y*(s?.y||1),z*(s?.z||1))
  .applyQuaternion(materialRotation(e,orientation)).add(e.pos);
}
export function moverLocal(e,point,out=new V()){
 const g=e.ctx?.worldRef?.gravity,s=e.scale;
 out.copy(point);
 if(g?.inFrame&&g.localVectors?.has(point))out.applyQuaternion(g.inFrame.q);
 out.sub(e.pos).applyQuaternion(materialRotation(e,orientation).invert());
 return out.set(out.x/(s?.x||1),out.y/(s?.y||1),out.z/(s?.z||1));
}
