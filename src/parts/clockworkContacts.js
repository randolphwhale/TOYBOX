// Blade tips, orbiting balls, flakes and other round hazards are evaluated
// in the actor's temporary frame. Tilt the rider AND test the low chassis.
import {Vector3} from 'three';
import {makePath} from '../motion/Path.js';
import {markOnPlanet} from '../play/orbits.js';
import {hazardTouches,kartOf} from '../play/contactShape.js';

export function roundContact(ctx,p,at,r){
 if(!p?.pos||p.dead)return false;
 const g=ctx.worldRef?.gravity;
 if(!g?.shotTouches)return hazardTouches(p,at.x,at.y,at.z,r);
 return g.shotTouches(at,r,p);
}

// Distance from the centre of a shaft (or tapered jet) to a capped
// cylinder is convex along the shaft. Subtract its linearly varying
// thickness, then test the minimum. This handles a tilted gate passing
// over a crouching hero and the low, wide edge of a chassis.
const rel=new Vector3(),step=new Vector3();
function shaftBody(frame,a,from,to,r0,r1){
 const body=a.body||a,h=body.height??1.6,r=body.radius??.4,m=Math.max(r0,r1);
 rel.subVectors(from,a.pos);step.subVectors(to,from);
 if(frame){rel.applyQuaternion(frame.q);step.applyQuaternion(frame.q)}
 const inv=a.gravityFrame?.inv;
 if(inv){rel.applyQuaternion(inv);step.applyQuaternion(inv)}
 const {x,y,z}=rel,{x:dx,y:dy,z:dz}=step;
 if(Math.min(y,y+dy)>h+m||Math.max(y,y+dy)<-m)return false;
 const t=Math.max(0,Math.min(1,-(x*dx+z*dz)/(dx*dx+dz*dz||1)));
 if((x+dx*t)**2+(z+dz*t)**2>(r+m)**2)return false;
 function gap(u){
  const height=y+dy*u;
  const side=Math.max(0,Math.hypot(x+dx*u,z+dz*u)-r);
  return Math.hypot(side,Math.max(-height,height-h,0))-r0-(r1-r0)*u;
 }
 if(gap(t)<0)return true;
 if(Math.abs(dy)<1e-8&&r0===r1)return false;
 if(gap(0)<0||gap(1)<0)return true;
 let lo=0,hi=1;
 for(let i=0;i<26;i++){
  const third=(hi-lo)/3,left=lo+third,right=hi-third;
  const a=gap(left),b=gap(right);
  if(a<0||b<0)return true;
  if(a<b)hi=right;else lo=left;
 }
 return gap((lo+hi)/2)<0;
}
export function shaftContact(ctx,p,from,to,r0,r1=r0){
 if(!p?.pos||p.dead)return false;
 const frame=ctx.worldRef?.gravity?.inFrame,kart=kartOf(p);
 return shaftBody(frame,p,from,to,r0,r1)||!!kart&&shaftBody(frame,kart,from,to,r0,r1);
}

// Detached guides stay fixed until their authored home, support or
// orientation changes. Home is expressed in the active frame here.
export function stationChanged(owner){
 const f=owner.gravityFrame,s=owner._stationPose,at=owner.home;
 if(s&&s.field===f?.field&&s.at.distanceToSquared(at)<1e-10&&
    s.yaw===owner.homeYaw&&(!f||Math.abs(s.q.dot(f.q))>1-1e-10))return false;
 owner._stationPose={field:f?.field,q:f?.q.clone(),at:at.clone(),yaw:owner.homeYaw};
 return true;
}

// Keep straight routes in their authored plane, just like a full route.
// Clockwork.think binds owner.path after init, before the first sample.
export function groundLane(owner,lo,hi){
 const f=Math.sin(owner.homeYaw),g=Math.cos(owner.homeYaw),home=owner.home;
 const end=s=>[home.x+f*s,home.y,home.z+g*s];
 return makePath({pts:[end(lo),end(hi)],curve:'line'});
}

// End rings are detached scene children. Sample the bound route instead of
// following the travelling body or leaving temporary tangent coordinates.
const Y=new Vector3(0,1,0);
export function markLane(owner){
 const marks=owner.laneMarks;
 if(!marks?.length)return;
 const f=owner.gravityFrame;
 for(let i=0;i<marks.length;i++){
  const o=marks[i];owner.path.at(i*owner.path.length,o.position);
  if(f?.orbit){
   const hit=markOnPlanet(f,o.position);
   o.position.copy(hit.pos).addScaledVector(hit.axis,.03);
   o.quaternion.setFromUnitVectors(Y,hit.axis);
  }else{
   o.position.y+=.03;
   if(f){o.position.applyQuaternion(f.q);o.quaternion.copy(f.q)}
   else o.quaternion.identity();
  }
 }
}
