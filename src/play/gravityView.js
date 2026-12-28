// How a change of gravity looks. The pull itself changes at once (gravity.js). What is drawn follows at two slower speeds:
// the body turns over about its middle, and the camera comes after it from exactly where it was.
//   BodyTurn: an offset on the drawn body that starts at the old pose and eases away. While Lad only walks round a planet the
//             offset is zero, so the shoes stay exactly on the ground.
//   turnView: the camera's own "up" follows gravity at a capped speed that builds up gently.
//   heading:  which way to look once gravity has turned. "Forward" is free to be any way along the new ground.
//   ViewBlend: carries the last picture over a change of camera (the ordinary rig <-> the gravity camera).
import {Vector3 as V,Quaternion as Q} from 'three';
const id=new Q(),up=new V(0,1,0);
const TAU=Math.PI*2,lean=new Q(),wrap=a=>a-TAU*Math.round(a/TAU);
const smooth=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t)};
// speed: top turning speed (rad/s), gain: how closely small turns are followed, build: rad/s gained per second
export const TURNS={slow:{speed:1.6,gain:5,build:4,blend:1.3},normal:{speed:3,gain:7,build:9,blend:.8},fast:{speed:6,gain:9,build:30,blend:.4},instant:null};
export const turnOf=k=>Object.hasOwn(TURNS,k)?TURNS[k]:TURNS.normal;

export class BodyTurn{
 constructor(){this.roll=this.spin=0;this.sight=null;this.off=new Q();this.from=new Q();this.t=0;this.time=0}
 // the body's frame jumped from a to b (world orientations)
 flip(a,b){
  this.sight=null;this.roll=this.spin=0;
  const shown=this.off.clone().multiply(a);
  this.from.copy(shown).multiply(b.clone().invert()).normalize();
  if(this.from.w<0)this.from.set(-this.from.x,-this.from.y,-this.from.z,-this.from.w);
  this.off.copy(this.from);this.t=0;
  this.time=.16+.2*Math.min(1,this.from.angleTo(id)/Math.PI);
 }
 // The same on a 2D path (kits/view/bandPlay.js, rolled): one roll in the picture, over the whole turn. Turned right over, he also has
 // to face about to go on the same way, and he does that in the same movement, by way of the lens, so his face is seen all along.
 // up: his new up. forward: does he go to the right of the picture? yaw: how he faced, in his own frame. Returns how he faces from now on.
 tumble({by,sight,lens,about:right},up,yaw,forward){
  let roll=by+(this.time?this.roll:0);roll-=TAU*Math.round(roll/TAU);
  if(Math.abs(Math.abs(roll)-Math.PI)<.2)roll=(forward?1:-1)*(roll*(forward?1:-1)>0?Math.abs(roll):TAU-Math.abs(roll)); // head first, the way he goes
  let spin=this.time&&this.spin||0;const to=right?yaw+Math.PI:yaw;
  if(right){ // the shorter way about, or if there is none, the one that brings his face past the lens
   const far=a=>Math.abs(spin)>.2?Math.abs(a):Math.abs(wrap(to-a/2-lens)),a=spin+Math.PI,b=spin-Math.PI;
   spin=far(a)<far(b)?a:b;
  }
  this.sight=sight.clone();this.up=up.clone();this.roll=this.roll0=roll;this.spin=this.spin0=spin;this.t=0;
  this.time=.34+.32*Math.min(1,Math.abs(roll)/Math.PI);this.pose();return to;
 }
 pose(){this.off.setFromAxisAngle(this.sight,-this.roll).multiply(lean.setFromAxisAngle(this.up,-this.spin))}
 clear(){this.off.identity();this.time=this.roll=this.spin=0;this.sight=null}
 get active(){return this.time>0}
 // left: seconds until he lands, where that is known. A roll in the picture is over by then, or soon after.
 step(dt,left){
  if(!this.time)return;
  this.t+=dt*(this.sight&&left<1?Math.min(3,Math.max(1,(this.time-this.t)/Math.max(left,.06))):1);
  if(this.t>=this.time)return this.clear();
  if(this.sight){const k=1-smooth(this.t/this.time);this.roll=this.roll0*k;this.spin=this.spin0*k;this.pose();return}
  this.off.copy(this.from).slerp(id,smooth(this.t/this.time));
 }
}

// Turn the view orientation toward the target; returns the new speed
export function turnView(view,target,speed,dt,turn){
 const angle=view.angleTo(target);
 if(!turn||angle<1e-7){view.copy(target);return 0}
 const top=turn.speed*(1+.4*Math.max(0,angle/Math.PI*2-1)); // turning right over takes hardly longer than a corner
 speed=Math.min(top,angle*turn.gain,speed+turn.build*dt);
 view.rotateTowards(target,speed*dt);
 return speed;
}

// A turn of gravity settles only which way is up. How the picture gets there is a choice, and the shortest turn from the old
// up to the new one is a poor choice when gravity turns right over: every way round is then equally short, and most of them
// carry the camera over Lad's head, through the ground and round to the far side, where forward leads back.
// So look at two ways, and take the one that turns the picture least and carries the camera the shortest way round him:
//   along: the shortest turn from up to up. Right for a corner or a planet's horizon: the view tips over it with him.
//   level: keep looking the same way in the world, as nearly as the new ground allows. The picture rolls, the camera stays behind him.
// view: how the camera's upright frame lies now. q: the new frame.
// Returns {by: how far to turn "yaw" so that the choice comes out, over: is he upside down now, still looking the same way}, or null for a small turn.
const turning=new Q(),was=new V(),now=new V(),n=new V(),dir=new V(),boom=new V(),spin=new Q();
const about=(a,b,axis)=>Math.atan2(axis.dot(back.crossVectors(a,b)),a.dot(b));
const AWAY=1; // rad: a smaller turn than this is always followed along
const OVER=2.35; // rad: from here on he is as good as upside down
const KEEP=.3; // rad: what the way he is already looking may cost more, so that one long turn is not chosen twice
export function heading(view,q,yaw,pitch){
 was.copy(up).applyQuaternion(view);n.copy(up).applyQuaternion(q);
 const far=was.angleTo(n);
 now.set(Math.sin(yaw),0,Math.cos(yaw)).applyQuaternion(q); // where forward leads if nothing is done
 fwd.set(Math.sin(yaw),0,Math.cos(yaw)).applyQuaternion(view);
 turning.setFromUnitVectors(was,n);
 const along=fwd.clone().applyQuaternion(turning),level=fwd.clone().addScaledVector(n,-fwd.dot(n));
 if(far<AWAY)return null;
 boom.copy(fwd).multiplyScalar(-Math.cos(pitch)).addScaledVector(was,Math.sin(pitch));
 const cost=to=>{
  spin.setFromAxisAngle(n,about(along,to,n)).multiply(turning);
  return 2*Math.acos(Math.min(1,Math.abs(spin.w)))+boom.angleTo(dir.copy(boom).applyQuaternion(spin));
 };
 const pick=level.lengthSq()>.01&&cost(level.normalize())<cost(along)?level:along;
 const by=cost(pick)<cost(now)-KEEP?about(now,pick,n):0;
 return {by,over:far>OVER&&(by?pick:now).dot(level)>.7};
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
