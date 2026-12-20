// World renders in scene space. Gravity.run temporarily expresses a subset
// of positions in the active simulation frame. Directions have no translation
// and do not participate in the position set. Never rotate a stored vector here.
import {Vector3} from 'three';
const worldPoint=new Vector3();

// The fall limit is always measured in scene Y. During a controller step
// only registered vectors use that controller's local coordinates. Pass
// the actual position (or home anchor), not a copy or a new offset.
export function sceneHeight(ctx,pos){
  const g=ctx.worldRef?.gravity;
  if(g?.inFrame&&g.localVectors?.has(pos))return worldPoint.copy(pos).applyQuaternion(g.inFrame.q).y;
  return pos.y;
}

export function bodyPoint(ctx,actor,height,out) {
  const g=ctx.worldRef?.gravity;
  if (g && (g.inFrame || actor.gravityFrame)) return g.aimPoint(actor,height,out);
  const {x,y,z}=actor.pos;
  return out.set(x,y+height,z);
}

// Transform an offset (or a direction) from an actor's own axes into the
// coordinates currently used by the world API.
export function fromBody(ctx,actor,v) {
  const active=ctx.worldRef?.gravity?.inFrame;
  const frame=actor?.gravityFrame;
  if (active===frame) return v;
  if (frame) v.applyQuaternion(frame.q);
  if (active) v.applyQuaternion(active.inv);
  return v;
}
export function intoBody(ctx,actor,v) {
  const active=ctx.worldRef?.gravity?.inFrame;
  const frame=actor?.gravityFrame;
  if (active===frame) return v;
  if (active) v.applyQuaternion(active.q);
  if (frame) v.applyQuaternion(frame.inv);
  return v;
}
export function sceneToActive(ctx,v) {
  const active=ctx.worldRef?.gravity?.inFrame;
  return active ? v.applyQuaternion(active.inv) : v;
}

// Rendering can lag by one frame at a transition, or draw the group easing
// back from a lane change. Keep the socket offset, never the old scene origin.
// The legacy upright path uses the unmodified animated tip.
export function modelPoint(ctx,actor,v) {
  const model=actor.model;
  if ((actor.gravityFrame || actor._laneOffset) && model?.root?.position) {
    const root=model.root;
    v.sub(root.position);
    v.applyQuaternion(root.quaternion.clone().invert());
    // body yaw is measured about the actor's local +Y
    const c=Math.cos(actor.yaw),s=Math.sin(actor.yaw),x=v.x,z=v.z;
    v.set(c*x+s*z,v.y+(model.visOffY||0),c*z-s*x);
    return fromBody(ctx,actor,v).add(actor.pos);
  }
  return sceneToActive(ctx,v);
}
