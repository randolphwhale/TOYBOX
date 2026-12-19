import { Quaternion, Vector3 } from 'three';
import { carryBob, carryOffset } from '../player/sockets.js';

const upright = new Quaternion();

// The original 1.6 m hero rides .78 m below the centreline. A Grow pickup
// moves the feet down while keeping the passenger's centre at the same seat.
export const seat = p => (p.height || 1.6) * .5 - .02;

function facing(p, axis, q) {
  const dir = axis.clone().applyQuaternion(q.clone().invert());
  return Math.hypot(dir.x,dir.z) > .08 ? Math.atan2(dir.x,dir.z) : p.yaw;
}

function blocked(w, p, frame, feet, yaw) {
  const item = p.loadout?.carry?.item;
  const ignore = item ? new Set([p,item]) : p;
  const opts = {ignore,skin:.015,stepClear:.035};
  const check = frame.orbit || Math.abs(frame.q.w) < .999999
    ? (at,r,h) => w.gravity.standBlocker(frame,at,r,h,opts)
    : (at,r,h) => w.col.standBlocker(at,r,h,opts);
  if (check(feet,p.radius || .4,p.height || 1.6)) return true;
  if (!item) return false;
  // The front socket points out of the outlet in the landing frame. Overhead
  // parcels also need the complete bob range when the passenger touches down.
  const at = carryOffset(p,item,yaw,0,new Vector3()).applyQuaternion(frame.q).add(feet);
  const radius = item.body?.radius ?? item.rec?.radius ?? .4;
  const height = (item.body?.height ?? 2 * radius) + (item.rec?.carry === 'hand' ? 0 : carryBob);
  return !!check(at,radius,height);
}

// No pose, signal or live collision changes until the whole group fits.
// A field edge can lie in the final half metre. Preview the gravity pivot
// about the body centre. Committing the new feet with the old up axis would
// sample a different centre, sometimes on the wrong side of that seam.
export function landing(w, p, end, up, dock = false) {
  const height = p.height || 1.6;
  const at = end.at.clone().addScaledVector(end.axis,.52).addScaledVector(up,-seat(p));
  const frame = w.gravity?.sample({pos:at,height,gravityFrame:p.gravityFrame}) || {q:upright};
  let pivot = null;
  if (!frame.orbit && (p.gravityFrame?.q || upright).angleTo(frame.q) > .01) {
    pivot = at.clone();
    const nextUp = new Vector3(0,1,0).applyQuaternion(frame.q);
    at.addScaledVector(up,height / 2).addScaledVector(nextUp,-height / 2);
  }
  const yaw = facing(p,end.axis,frame.q);
  if (blocked(w,p,frame,at,yaw)) return null;
  if (w.gravity) {
    const next = w.gravity.sample({pos:at,height,gravityFrame:frame});
    // Orbit normals can change gradually on landing. The next orientation
    // must fit too, even when a planet is spinning under the pipe.
    if (next.q.angleTo(frame.q) > .01 && (!next.orbit || blocked(w,p,next,at,yaw))) return null;
  }
  // A mouth can deliver to another side-view layer. The standard lane
  // correction moves the body up to 1.6 m after release. Test intermediate
  // stations too: a thin wall can lie between two clear endpoints.
  const lane = dock && w.ctx.kits?.view?.pipeDestination?.(at,frame);
  if (lane) {
    const steps = Math.ceil(lane.shift.length() / .10);
    const check = new Vector3();
    for (let j = 1; j <= steps; j++) {
      check.copy(at).addScaledVector(lane.shift,j/steps);
      const f = w.gravity?.sample({pos:check,height,gravityFrame:frame}) || frame;
      if (f.q.angleTo(frame.q) > .01 || blocked(w,p,f,check,yaw)) return null;
    }
  }
  return {at,pivot,yaw};
}
