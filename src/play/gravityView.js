// How a change of gravity looks. The pull itself changes at once (gravity.js). What is drawn follows at two slower speeds:
// the body turns over about its middle, and the camera comes after it from exactly where it was.
//   BodyTurn: an offset on the drawn body that starts at the old pose and eases away. While Pip only walks round a planet the
//             offset is zero, so the shoes stay exactly on the ground.
//   turnView: the camera's own "up" follows gravity at a capped speed that builds up gently.
//   ViewBlend: carries the last picture over a change of camera (the ordinary rig <-> the gravity camera).
import {Vector3 as V,Quaternion as Q} from 'three';
const id=new Q(),up=new V(0,1,0);
const smooth=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t)};
// speed: top turning speed (rad/s), gain: how closely small turns are followed, build: rad/s gained per second
export const TURNS={slow:{speed:1.6,gain:5,build:4,blend:1.3},normal:{speed:3,gain:7,build:9,blend:.8},fast:{speed:6,gain:9,build:30,blend:.4},instant:null};
export const turnOf=k=>Object.hasOwn(TURNS,k)?TURNS[k]:TURNS.normal;

export class BodyTurn{
 constructor(){this.off=new Q();this.from=new Q();this.t=0;this.time=0}
 // the body's frame jumped from a to b (world orientations)
 flip(a,b){
  const shown=this.off.clone().multiply(a);
  this.from.copy(shown).multiply(b.clone().invert()).normalize();
  if(this.from.w<0)this.from.set(-this.from.x,-this.from.y,-this.from.z,-this.from.w);
  this.off.copy(this.from);this.t=0;
  this.time=.16+.2*Math.min(1,this.from.angleTo(id)/Math.PI);
 }
 clear(){this.off.identity();this.time=0}
 get active(){return this.time>0}
 step(dt){
  if(!this.time)return;
  this.t+=dt;
  if(this.t>=this.time)return this.clear();
  this.off.copy(this.from).slerp(id,smooth(this.t/this.time));
 }
}

// Turn the view orientation toward the target; returns the new speed
export function turnView(view,target,speed,dt,turn){
 const angle=view.angleTo(target);
 if(!turn||angle<1e-7){view.copy(target);return 0}
 speed=Math.min(turn.speed,angle*turn.gain,speed+turn.build*dt);
 view.rotateTowards(target,speed*dt);
 return speed;
}

const fwd=new V(),back=new V(),look=new V();
export class ViewBlend{
 constructor(){this.last=null;this.from=null;this.t=0;this.source=null}
 reset(){this.last=this.from=null;this.source=null}
 // camera: final pose of this frame's source. focus: the hero's middle. Eases from the last drawn picture when the source changed.
 apply(camera,focus,source,dt,turn){
  if(this.last&&(this.last.focus.distanceToSquared(focus)>36||!turn))this.reset(); // a respawn, a teleport: a clean cut
  if(this.source&&this.source!==source&&this.last){this.from=this.last;this.t=0}
  this.source=source;
  if(this.from){
   this.t+=dt;
   const k=1-smooth(this.t/turn.blend);
   if(k<=0)this.from=null;
   else{
    const now=this.pose(camera,focus),f=this.from;
    camera.quaternion.slerp(f.q,k);
    const dist=now.dist+(f.dist-now.dist)*k;
    look.copy(now.look).lerp(f.look,k).add(focus);
    camera.position.copy(look).addScaledVector(back.set(0,0,1).applyQuaternion(camera.quaternion),dist);
    camera.updateMatrixWorld(true);
   }
  }
  this.last=this.pose(camera,focus);this.last.focus=focus.clone();
 }
 get blending(){return !!this.from}
 pose(camera,focus){
  fwd.set(0,0,-1).applyQuaternion(camera.quaternion);
  const dist=Math.max(.8,focus.clone().sub(camera.position).dot(fwd));
  return {q:camera.quaternion.clone(),dist,look:camera.position.clone().addScaledVector(fwd,dist).sub(focus)};
 }
}
export const middle=(p,q,out=new V())=>out.copy(up).applyQuaternion(q||id).multiplyScalar((p.height||1.6)*.5).add(p.pos);
