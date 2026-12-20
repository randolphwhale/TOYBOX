// Timed memories survive a change of simulation axes. Keep the historical
// scene point and basis, but the speed components in the hero's own axes.
import {Vector3 as V, Quaternion as Q} from 'three';
const Y=new V(0,1,0),identity=new Q();
export function remember(p,speed=false){
 const frame=p.ctx?.worldRef?.gravity?.inFrame;
 const pos=p.pos.clone(),q=p.gravityFrame?.q||identity;
 if(frame)pos.applyQuaternion(frame.q);
 const sample={pos,q,yaw:p.yaw};
 if(speed){
  sample.vel=p.vel.clone();
  if(frame)sample.vel.applyQuaternion(frame.q);
  sample.vel.applyQuaternion(q.clone().invert());
 }
 return sample;
}
export function returnTo(p,sample,{minDistance=0,leaving}={}){
 if(!sample||p.mounted)return false;
 const w=p.ctx?.worldRef,g=w?.gravity,active=g?.inFrame;
 const local=v=>active?v.applyQuaternion(active.inv):v;
 const pos=sample.pos.clone(),q=sample.q||identity;
 if(minDistance&&local(pos.clone()).distanceTo(p.pos)<minDistance)return false;
 // Sample from the historical frame so returning to a moon also restores
 // the original transported tangent, regardless of the departure planet.
 const frame=g?.sample({pos,height:p.height,gravityFrame:{q}});
 if(frame&&!frame.orbit&&frame.q.angleTo(q)>.01){
  // The room itself turned. Keep the old body centre clear of its floor.
  const delta=Y.clone().applyQuaternion(q).sub(Y.clone().applyQuaternion(frame.q));
  pos.addScaledVector(delta,p.height*.5);
 }
 const opts={ignore:p,skin:.01,stepClear:.035};
 const blocked=g?g.standBlocker(frame,pos,p.radius,p.height,opts):w?.col?.standBlocker(pos,p.radius,p.height,opts);
 if(blocked)return false;
 leaving?.();
 local(pos);
 if(p.teleport)p.teleport(pos,sample.yaw,!!sample.vel);
 else {p.pos.copy(pos);p.yaw=sample.yaw}
 if(sample.vel)p.vel.copy(local(sample.vel.clone().applyQuaternion(frame?.q||identity)));
 else p.vel?.set(0,0,0);
 g?.arrive(p,frame);
 return true;
}
