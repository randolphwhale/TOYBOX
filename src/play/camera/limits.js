// Camera stream F5. Free / photo camera limits: the maker's camera control also binds photo mode, so a player can't fly the
// photo camera through a wall into a secret room or out of a "limits" area.
//   const pl = photoLimits(world)         -> { mode: 'free'|'near'|'off', anchor: Vector3, radius, rig } (call on open)
//   photoMove(pl, from, to, out)          -> out: where the camera may go this step (from -> to). Never through a solid (the
//                                            lens-sized sweep the rig uses; camera blockers and "can't see through" parts
//                                            included), never into a camera blocker, never farther than radius from anchor.
// Modes (level.ext.camera.photo, default 'free'): free = fly within 90 m of the hero; near = within photoRadius (default 6 m)
// of the gameplay camera spot; off = the view stays where the game camera was (zoom / tilt / filters still work). A level or
// cam_volume limit in force (turn / pitch / distance limits, see-through 'never') turns 'free' into 'near'.
import * as THREE from 'three';
import { MASK } from '../../core/constants.js';

const _f = new THREE.Vector3(), _d = new THREE.Vector3(), _r = new THREE.Vector3(), _n = new THREE.Vector3(), _t = new THREE.Vector3();
const RAD = 0.3;

export function photoLimits(world) {
  const rig = world?.camera?.rig || null, lv = rig?.level || {};
  let mode = lv.photo || 'free';
  if (mode === 'free' && rig?.limits) mode = 'near';
  const cam = rig?.camera || world?.camera?.camera || null;
  const hero = world?.ctx?.player?.pos;
  const anchor = mode === 'free' ? (hero ? hero.clone() : cam?.position?.clone() || new THREE.Vector3()) : cam?.position?.clone() || new THREE.Vector3();
  return { mode, anchor, radius: mode === 'free' ? 90 : mode === 'near' ? lv.photoRadius || 6 : 0, rig };
}

// free distance along d (unit) from `from`, up to len: a ray (lens radius kept off the face it hits), the secret solids /
// camera blockers, and never ending inside a solid; the hit normal goes to _n (zero when there is none)
function freeAlong(col, from, d, len) {
  let free = len; _n.set(0, 0, 0);
  const w = col.world; let h = null;
  try { h = w?.raycast?.(from, d, len + RAD, MASK.SOLID, { skipOneWay: true }); } catch (e) { h = null; }
  if (h && !col.ignoredCollider(h.collider) && h.dist - RAD < free) { free = Math.max(0, h.dist - RAD); if (h.normal) _n.copy(h.normal); }
  const s = col.secretHit(from, d, free + RAD);
  if (s != null && s - RAD < free) { free = Math.max(0, s - RAD); _n.set(0, 0, 0); }
  if (free > 0 && col.solidAt(_t.copy(from).addScaledVector(d, free))) free = 0;
  return free;
}

export function photoMove(pl, from, to, out = new THREE.Vector3()) {
  if (!pl || pl.mode === 'off') return out.copy(from);
  const col = pl.rig?.collision;
  from = _f.copy(from); // (out may be from itself)
  out.copy(to);
  if (col && col.world) {
    _d.copy(to).sub(from); const len = _d.length();
    if (len > 1e-5) {
      _d.multiplyScalar(1 / len);
      const f = freeAlong(col, from, _d, len);
      if (f < len - 1e-4) {
        out.copy(from).addScaledVector(_d, f);
        // slide: the rest of the step along the surface it touched (one pass)
        if (_n.lengthSq() > 0.5) {
          _r.copy(_d).multiplyScalar(len - f); _r.addScaledVector(_n, -_r.dot(_n));
          const l2 = _r.length();
          if (l2 > 1e-4) { const dir = _r.clone().multiplyScalar(1 / l2); const f2 = freeAlong(col, out, dir, l2); out.addScaledVector(dir, f2); }
        }
      }
    }
    if (col.inBlocker(out)) out.copy(from);
  }
  // stay within the radius
  _r.copy(out).sub(pl.anchor); const R = pl.radius;
  if (R > 0 && _r.length() > R) out.copy(pl.anchor).addScaledVector(_r.normalize(), R);
  return out;
}
