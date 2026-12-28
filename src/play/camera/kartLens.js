// The view from behind a kart with the new driving: always ahead of it, never turned by hand (w, 25 December 2026). It follows the way
// the kart travels, leans a little into a drift so the corner shows, falls back and widens with speed, and turns over with a loop or a
// wall. The look-behind button cuts straight to the view back, and straight ahead again.
// CameraRig calls kartLens() just before it places the camera. Inside a gravity field Gravity.camera still places it; it takes the
// heading (rig.yaw) and the look behind (rig.kartBehind) from here.
import * as THREE from 'three';
import { MASK } from '../../core/constants.js';
import { FEEL } from '../kartFeel.js';

const Y = new THREE.Vector3(0, 1, 0), DEG = Math.PI / 180, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const U = new THREE.Vector3(), F = new THREE.Vector3(), R = new THREE.Vector3(), P = new THREE.Vector3(), D = new THREE.Vector3(), m = new THREE.Matrix4(), q = new THREE.Quaternion();
export function kartLens(rig, dt, p, snap, pos, look) {
  const e = p.mounted, k = e?.kb; if (!k?.drive) { rig._lens = null; rig.kartBehind = false; return null; }
  let L = rig._lens; const first = snap || !L || L.k !== k; if (first) L = rig._lens = { k, q: new THREE.Quaternion(), lift: 0, dist: FEEL.camDistance, fov: FEEL.camFov, free: 99, at: k.pos.clone() };
  const jumped = L.at.distanceTo(k.pos) > 6; L.at.copy(k.pos);
  L.wall = k.mode === 'wall' ? 1 : (L.wall || 0) * Math.exp(-dt * 1.6); // a wall is touched for a moment: the picture leans less than halfway, also while it leaps off
  // which way is up for the picture: the world's on ordinary hills, the road's where it stands on its side
  const tilt = 1 - k.upV.y, w = clamp((tilt - 0.06) / 0.2, 0, 1), s = w * w * (3 - 2 * w) * (1 - 0.62 * L.wall) * (1 - 0.82 * (k.piped || 0)); U.copy(Y).lerp(k.upV, s).normalize();
  // the way it travels, and a part of the way its nose has turned into a drift
  const speed = Math.abs(k.speed), top = Math.max(1, k.topBase()), moving = clamp((speed - 1) / 4, 0, 1) * (k.speed < 0 ? 0 : 1);
  F.copy(k.fwd); const turn = k.airborne ? 0 : -k.slip * moving * (1 - (k.driftDir ? FEEL.camDrift : 0)); F.applyAxisAngle(k.up, turn - (k.gliding ? 0 : 0.3) * clamp(k.aim || 0, -0.8, 0.8) * moving); // and it looks where the mouse points; on wings it only follows
  if (k.piped > 0.01 && k.along) F.normalize().addScaledVector(k.along, 1.6 * k.piped).normalize(); // in a half-pipe it looks along the pipe, while the kart goes up and down its walls
  if (k.gliding) U.applyAxisAngle(F, (k.bank || 0) * 0.05).normalize(); // the horizon stays nearly level
  const along = F.dot(U); F.addScaledVector(U, -along * (s > 0 ? 1 : k.gliding ? 0.75 : 0.45)).normalize();
  R.crossVectors(U, F).normalize(); D.crossVectors(F, R).normalize(); q.setFromRotationMatrix(m.makeBasis(R, D, F));
  if (first || jumped && k.mode !== 'crane') L.q.copy(q); else if (dt > 0) L.q.slerp(q, 1 - Math.exp(-dt * FEEL.camLag * (k.gliding ? 0.75 : k.airborne && k.mode === 'free' ? 0.6 : 1) * (1 - 0.15 * (k.piped || 0))));
  F.set(0, 0, 1).applyQuaternion(L.q); D.set(0, 1, 0).applyQuaternion(L.q);
  const pull = clamp(speed / top, 0, 1.4), boost = k.boostT > 0, ease = (from, to, t) => (first ? to : from + (to - from) * (1 - Math.exp(-dt / t)));
  L.dist = ease(L.dist, FEEL.camDistance + 0.9 * Math.min(1, pull) + (boost ? 0.8 : 0) + (k.gliding ? 1.6 : 0), boost ? 0.12 : 0.3);
  L.fov = ease(L.fov, FEEL.camFov + FEEL.camFovSpeed * Math.min(1, pull) + (boost ? 9 : 0) + (k.gliding ? 5 : k.mode === 'rail' ? 3 : 0), boost ? 0.09 : 0.3); L.lift = ease(L.lift, k.off, 0.05);
  const back = !!rig.ctx.input?.lookBack?.held, way = back ? -1 : 1; rig.kartBehind = back;
  P.copy(k.pos).addScaledVector(k.upV, L.lift + 1.05);
  look.copy(P).addScaledVector(F, way * 4.2).addScaledVector(D, 0.15);
  pos.copy(P).addScaledVector(F, -way * L.dist).addScaledVector(D, FEEL.camHeight - 1.05); if (L.wall > 0.01 && k.wallN) pos.addScaledVector(k.wallN, 1.3 * L.wall); // clear of the wall he runs on
  // a wall or a hill behind it: come in at once, go out again slowly
  R.copy(pos).sub(P); const far = R.length(); R.multiplyScalar(1 / far); const world = rig.ctx.world; let free = far, most = 99;
  try { const h = world?.raycast?.(P, R, far + 1, MASK.SOLID, { ignore: e, filter: (c) => !c.owner?.isKart && !c.owner?.isRival && !c.flags?.camIgnore }); if (h) most = Math.max(0.9, h.dist - 0.3), free = Math.max(0.9, h.dist - 0.55 / Math.max(0.35, Math.abs(R.dot(h.normal)))); /* half a metre off it, however slantwise it meets it: a small loop curls up close behind */ } catch (err) { /* */ }
  L.free = first ? free : Math.min(most, free < L.free ? Math.max(free, L.free - dt * 14) : Math.min(free, L.free + dt * 9)); if (L.free < far) pos.copy(P).addScaledVector(R, L.free);
  rig.yaw = Math.atan2(F.x, F.z); rig.pitch = 16 * DEG;
  return { up: D, fov: L.fov };
}
export function turnLens(rig, by) { if (rig._lens) rig._lens.q.premultiply(q.setFromAxisAngle(Y, by)); }
