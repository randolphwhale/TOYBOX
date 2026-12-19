import { wrap, lerp } from './springs.js';

// Blend sight lines about their focus. A straight chord through opposite shots
// passes through the subject and flips the view at the midpoint.
export function blendView(pos,look,end,aim,w,shot){
  if(w<=0)return;
  if(w>=1){shot.arc=null;pos.copy(end);look.copy(aim);return}
  const ax=pos.x-look.x,ay=pos.y-look.y,az=pos.z-look.z;
  const bx=end.x-aim.x,by=end.y-aim.y,bz=end.z-aim.z;
  const a=Math.hypot(ax,az),b=Math.hypot(bx,bz);
  const y0=a<1e-5?Math.atan2(bx,bz):Math.atan2(ax,az);
  // A moving subject can cross the 180 degree seam during this very
  // blend. Continue around the current arc instead of reversing direction.
  let delta=b<1e-5?0:wrap(Math.atan2(bx,bz)-y0);
  if(shot.arc!=null)delta=shot.arc+wrap(delta-shot.arc);
  shot.arc=delta;
  const yaw=y0+delta*w;
  const pitch=lerp(Math.atan2(ay,a),Math.atan2(by,b),w);
  const d=lerp(Math.hypot(a,ay),Math.hypot(b,by),w);
  look.lerp(aim,w);
  pos.set(look.x+d*Math.cos(pitch)*Math.sin(yaw),look.y+d*Math.sin(pitch),look.z+d*Math.cos(pitch)*Math.cos(yaw));
}
