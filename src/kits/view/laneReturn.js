// Destination queries shared by depth changes and Layer Doors. All inputs are
// in scene space. No speculative teleport, signal, contact or live frame edit.
import {inKart} from '../../play/kartOnly.js';
import { Quaternion, Vector3 } from 'three';
import { carryBob, carryOffset, handCarried, seatOffset, riddenHeight } from '../../play/player/sockets.js';

const Y = new Vector3(0,1,0), ID = new Quaternion();
const WORLD = {q: ID};
const SNAP = .18;
const rotation = owner => {
  const q = new Quaternion().setFromAxisAngle(Y, owner.yaw || 0);
  return owner._colTilt ? q.multiply(new Quaternion().fromArray(owner._colTilt)) : q;
};
const active = e => e && e.alive !== false && !e.inactive;
const bodyOf = p => p.mounted?.body || p.body;
const baseOf = p => p.mounted || p;
export const depthAt = (L, layer) => -(layer || 0) * (L?.spacing || 6);

// A fixed side camera sees its authored axes through the gravity frame. Use
// that same plane for control, preview and commit, even on side walls.
export function laneBasis(L, frame) {
  const q = frame?.q || ID;
  const across = new Vector3(L.cx,0,L.cz).applyQuaternion(q);
  const along = new Vector3(L.ax,0,L.az).applyQuaternion(q);
  const origin = new Vector3(L.ox, L.oy || 0, L.oz);
  return { across, along, origin };
}
export function laneError(pos, basis, depth) {
  return pos.dot(basis.across) - basis.origin.dot(basis.across) - depth;
}
// A landing must still be on its authored plane after gravity selection.
// Otherwise the very next lane correction will drag it out of the preview.
export function onLane(at,L,frame,depth) {
  return Math.abs(laneError(at,laneBasis(L,frame),depth))<.055;
}
function project(at, basis, depth) {
  return at.clone().addScaledVector(basis.across, -laneError(at,basis,depth));
}
export function rememberOrigin(p) {
  const at = baseOf(p).pos.clone(), body = bodyOf(p);
  const c = body?.groundCollider?.original || body?.groundCollider;
  const owner = c?.owner;
  if (!body?.grounded || !owner?.pos || c.flags?.noCarry) return {at};
  // Preserve the material point under the feet. A rotating platform changes
  // both the offset and the height. Do not rescue to a vanished platform.
  const local = at.clone().sub(owner.pos).applyQuaternion(rotation(owner).invert());
  if (owner.scale) local.divide(owner.scale);
  return {at,local,owner,c};
}
export function currentOrigin(anchor) {
  const {at,local,owner,c} = anchor;
  if (!owner) return at.clone();
  if (!active(owner) || c.removed || !c.enabled || !c.solid) return null;
  const out = local.clone();
  if (owner.scale) out.multiply(owner.scale);
  return out.applyQuaternion(rotation(owner)).add(owner.pos);
}

function groupAt(p, at, L, q, facing) {
  const ride=p.mounted;
  const v = ride?.body?.vel || p.vel;
  const local = v.clone().applyQuaternion(q.clone().invert());
  const speed = local.x*L.ax + local.z*L.az;
  const sign = Math.abs(speed)>.02 ? speed : Math.cos((ride?.yaw ?? p.yaw)-L.a);
  const yaw = facing ?? (L.a + (sign<0 ? Math.PI : 0));
  const feet = ride ? seatOffset(ride,yaw,new Vector3()).applyQuaternion(q).add(at) : at;
  const velocity = local.set(speed*L.ax, local.y, speed*L.az).applyQuaternion(q);
  return {at,feet,yaw,velocity,speed};
}

// Check the real standing cylinders including the complete bob range of the
// carried object. A prop held out in front can hit a wall beside the avatar.
export function checkDestination(world, p, at, L, accepts, onlySupported = false, seed = p.gravityFrame, facing = null) {
  const ride = p.mounted, item = p.loadout?.carry?.item, gravity = world.gravity;
  let frame = seed || WORLD;
  let group = groupAt(p,at,L,frame.q,facing);
  if (gravity) {
    const probe = {pathSpot:L.pathSpot, pos:group.feet, height:p.height, gravityFrame:p.gravityFrame, inKart:inKart(p),
      mounted:ride ? {pos:at,body:ride.body} : null};
    frame = gravity.sample(probe);
    group = groupAt(p,at,L,frame.q,facing);
    // Field membership uses the centre of the body. Rotating around
    // the feet can move that centre back outside, including on foot.
    // Recheck the frame that the next substep would actually sample.
    if (group.feet.distanceToSquared(probe.pos)>1e-6 ||
        (probe.gravityFrame?.q || ID).angleTo(frame.q)>1e-5) {
      probe.pos=group.feet;
      probe.gravityFrame=frame;
      if (gravity.sample(probe).q.angleTo(frame.q)>.01) return null;
    }
  }
  if (accepts && !accepts(group.feet,frame)) return null;
  const ignore = new Set([p]);
  if (ride) ignore.add(ride);
  if (item) ignore.add(item);
  const opts = {ignore,stepClear:.035,skin:.01};
  const tilted = frame.orbit || Math.abs(frame.q.w)<.999999;
  const blocked = (pos,r,h) => tilted
    ? gravity.standBlocker(frame,pos,r,h,opts)
    : world.col.standBlocker(pos,r,h,opts);
  if (ride && blocked(at, ride.body.radius, riddenHeight(ride,p))) return null;
  if (blocked(group.feet, p.radius || .4, p.height || 1.6)) return null;
  if (item) {
    const r = item.body?.radius ?? item.rec?.radius ?? .4;
    const h = (item.body?.height ?? 2*r) + carryBob;
    const parcel = up => carryOffset(p,item,group.yaw + (ride?.seatYaw || 0),0,new Vector3(),up)
      .applyQuaternion(frame.q).add(group.feet);
    // Hugged in front, or lifted onto his hat when only that fits.
    const spots = handCarried(item) ? [0] : ride ? [1] : [0,1];
    if (spots.every(up => blocked(parcel(up),r,h))) return null;
  }
  const ground = tilted ? gravity.groundAt(frame,at,SNAP,opts)
    : world.col.groundAt(at.x,at.z,at.y,SNAP,opts);
  if (onlySupported && !ground) return null;
  group.frame = frame;
  group.airborne = !ground;
  group.up = Y.clone().applyQuaternion(frame.q);
  return group;
}

export function findReturn(world,p,f,L,accepts) {
  const depth = f.key === 'side' ? depthAt(L,f.layer) : 0;
  const basis = laneBasis(L,f.frame), target = project(baseOf(p).pos,basis,depth);
  const blocked = {status:'blocked',at:target,up:Y.clone().applyQuaternion(f.frame.q)};
  function test(at, requireGround) {
    // Keep the original plane. A newly inverted field is fine, but if a new
    // sideways field would drag us to a different depth, try a neighbour.
    return checkDestination(world,p,at,L,(feet,frame) =>
      (!world.gravity || onLane(at,L,frame,depth)) &&
      accepts(feet),requireGround,f.frame);
  }
  const exact = test(target);
  if (exact) return {...exact,status:'direct'};
  // Quarter-metre steps up to three metres, left first in a tie. A genuine
  // gap under the exact projection remains a gap. Avoid creating a new fall
  // when two alternate points are available on opposite sides of a wall.
  let open = null;
  for (let i=1;i<=12;i++) {
    for (const sign of [-1,1]) {
      const at = target.clone().addScaledVector(basis.along,i*.25*sign);
      const alternative = test(at);
      if (!alternative) continue;
      if (!alternative.airborne) return {...alternative,status:'nearby'};
      open ||= alternative;
    }
  }
  if (open) return {...open,status:'nearby'};
  const start = currentOrigin(f.origin);
  if (!start) return blocked;
  const home = test(project(start,basis,depth),!!f.origin.owner);
  return home ? {...home,status:'origin'} : blocked;
}

export function placeGroup(world, p, landing, keepCamera) {
  const {at,feet,yaw,speed,velocity} = landing, ride = p.mounted;
  if (ride) {
    ride.pos.copy(at);
    ride.body.vel.copy(velocity);
    ride.yaw = yaw;
    ride.speed = Math.abs(speed);
    ride.body.grounded = false;
    ride.body.groundCollider = null;
  }
  p.teleport(feet,yaw + (ride?.seatYaw || 0),keepCamera,{withRide:false});
  p.vel.copy(velocity);
  world.gravity?.select(p,false,{keepFeet:true});
  if (ride) {
    ride.gravityFrame=p.gravityFrame;
    p.setState('mounted');
  }
  p.loadout?.carry?.place?.(p.gravityFrame);
}
