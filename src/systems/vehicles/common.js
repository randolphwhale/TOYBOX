// W3-01 Vehicles: shared maths for the class controllers (pure helpers, no entity state).
import * as THREE from 'three';
import { clamp, damp, approach, wrapAngle } from '../../core/math.js';
export { clamp, damp, approach, wrapAngle };

export const UP = new THREE.Vector3(0, 1, 0);
export const fwdX = (yaw) => Math.sin(yaw), fwdZ = (yaw) => Math.cos(yaw);
// velocity split into the vehicle frame: f = along the nose, s = to the LEFT (+x local), returns [f, s]
export function localVel(v, yaw) { const c = Math.cos(yaw), s = Math.sin(yaw); return [v.x * s + v.z * c, v.x * c - v.z * s]; }
// write a horizontal velocity from local (forward, left) components
export function setLocalVel(vel, yaw, f, s) { const c = Math.cos(yaw), sn = Math.sin(yaw); vel.x = sn * f + c * s; vel.z = c * f - sn * s; }
// seconds-to-top -> acceleration (m/s^2)
export const accelOf = (S) => S.top / Math.max(0.3, S.acc || 2);
// input helpers (input may be the neutral record)
export const mx = (inp) => clamp(inp?.move?.x || 0, -1, 1);
export const mz = (inp) => clamp(inp?.move?.z || 0, -1, 1);
export const held = (inp, k) => !!inp?.[k]?.held;
export const pressed = (inp, k) => !!inp?.[k]?.pressed;
export const released = (inp, k) => !!inp?.[k]?.released;
// slope of the ground under the body: returns {sin (along heading, + = uphill), side, n}
export function slopeOf(n, yaw) {
  if (!n) return { along: 0, side: 0 };
  const f = n.x * Math.sin(yaw) + n.z * Math.cos(yaw), l = n.x * Math.cos(yaw) - n.z * Math.sin(yaw);
  return { along: -f, side: -l, tilt: Math.acos(clamp(n.y, -1, 1)) };
}
// steer toward a target heading: returns move.x in -1..1 (right = +, which turns yaw down)
export function steerTo(yaw, target, gain = 2) { return clamp(-wrapAngle(target - yaw) * gain, -1, 1); }
// neutral input (unridden / AI base)
export function neutralInput() {
  const b = () => ({ pressed: false, held: false, released: false });
  return { move: { x: 0, z: 0 }, jump: b(), crouch: b(), attack: b(), aim: b(), trick: b(), whistle: b(), lookBack: b(), action: b() };
}
// rotate a local offset by (pitch, roll) then yaw (Euler YXZ like the visuals), into out (Vector3)
const _e = new THREE.Euler(), _q = new THREE.Quaternion();
export function rotOffset(o, yaw, pitch, roll, out, quat = null) {
  out.set(o[0], o[1], o[2]);
  if (quat) out.applyQuaternion(quat);
  else if (pitch || roll) { _e.set(pitch, 0, roll, 'YXZ'); out.applyEuler(_e); }
  _q.setFromAxisAngle(UP, yaw); out.applyQuaternion(_q);
  return out;
}
// visual tilt to the ground under the body (pitch + = nose down, roll + = bank right); airborne eases back to level
export function groundTilt(v, dt, k = 0.08, extraPitch = 0, extraRoll = 0) {
  const b = v.body, n = b.grounded && b.groundNormal ? b.groundNormal : null;
  let p = 0, r = 0;
  if (n) { const s = slopeOf(n, v.yaw); p = Math.atan2(-s.along, Math.max(0.2, n.y)); r = Math.atan2(s.side, Math.max(0.2, n.y)); }
  v.pitch = damp(v.pitch, p + extraPitch, k, dt); v.roll = damp(v.roll, r + extraRoll, k, dt);
}
// ground-plane gravity: horizontal accel (m/s^2) a body slides with on a slope (n = ground normal)
export function slopeAccel(n, g) { if (!n) return [0, 0]; return [n.x * n.y * g, n.z * n.y * g]; }
