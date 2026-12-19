// W3-01 class 7: Plane. A full 3D attitude (quaternion), so loops, rolls and inverted flight are real:
//   throttle axis = pitch (forward = nose down), steer = ROLL (bank to turn: the lift vector pulls the nose round), Aim + steer = rudder,
//   jump = throttle up (afterburner if fitted), Special = throttle off + air-brake. Energy is traded: climbing bleeds airspeed,
//   diving builds it. Below stall speed the nose drops and the controls go soft until speed returns (stall buzzer).
//   Trick = barrel roll (0.4 s dodge: bolts pass through). On the ground it taxis and rotates off at take-off speed.
// Traits: stol (short take-off), afterburner, missiles (Aim tap = seeker missile at the locked / nearest target), floats (lands and
// taxis on water; skimming scoops water, attack drops it), smoke (hold Aim: smoke trail; stunt scoring), dropbay (attack drops a
// parachute crate).
import * as THREE from 'three';
import { clamp, damp, approach, mx, mz, held, pressed } from '../common.js';

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _n = new THREE.Vector3(), _l = new THREE.Vector3(), _u = new THREE.Vector3(), _a = new THREE.Vector3();
const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1);
export default {
  id: 'plane', label: 'Plane', air: true, camera: {}, water: 'float', crashSpeed: 13, soak: 12, degrade: 'turn', keepVy: true, noBump: false,
  body: { radius: 1.2, height: 1.1, step: 0.35, slope: 30 }, riderPose: 'pilot',
  defaults: { top: 22, acc: 3, turn: 1.8, mass: 3, hull: 5, stall: 7, roll: 2.6, pitch: 1.6 },
  init(v) { v.q = new THREE.Quaternion().setFromAxisAngle(AY, v.yaw); v.V = 0; v.thr = 0; v.stalled = false; v.rollT = 0; v.fireCd = 0; v.missileCd = 0; v.loopAcc = 0; v.tank = 0; v.buzzT = 0; v.visQuat = new THREE.Quaternion(); },
  reset(v) { v.q.setFromAxisAngle(AY, v.homeYaw); v.V = 0; v.thr = 0; v.stalled = false; v.visQuat = new THREE.Quaternion(); },
  step(v, inp, env, dt, live) {
    const S = v.S, b = v.body, x = mx(inp), g = env.g, q = v.q;
    let z = mz(inp);
    const ground = b.grounded || v.wet;
    // throttle
    const ab = v.has('afterburner') && held(inp, 'jump') && live;
    const tgt = !live ? 0 : held(inp, 'crouch') ? 0 : held(inp, 'jump') ? 1 : ground && Math.abs(z) < 0.1 && v.V < 1 && Math.abs(x) < 0.1 ? 0 : 0.62;
    v.thr = approach(v.thr, tgt, dt * 1.2); v.throttle = v.thr;
    const fwd = _n.copy(AZ).applyQuaternion(q), left = _l.copy(AX).applyQuaternion(q), up = _u.copy(AY).applyQuaternion(q);
    // energy: thrust - drag - gravity along the nose
    const T = (S.top / Math.max(1, S.acc)) * 2.2 * (ab ? 1.5 * S.boost : 1), kD = T / Math.max(25, S.top * S.top * (ab ? 1.4 : 1));
    const brake = held(inp, 'crouch') && live ? 1.5 : 0;
    v.V += (T * v.thr - kD * v.V * v.V - brake * v.V * 0.12 - g * (ground ? Math.min(0, fwd.y) : fwd.y) * 0.9) * dt; // wheels carry the weight while rotating
    if (ground) v.V *= Math.exp(-(!live ? 6 : held(inp, 'crouch') ? 1.6 : 0.25) * dt);
    v.V = Math.max(0, v.V); if (v.wet && !b.grounded && !v.has('floats')) v.V = Math.min(v.V, 3); // only floatplanes take off from water
    const stallV = S.stall * (v.has('stol') ? 0.75 : 1);
    v.stalled = !ground && v.V < stallV;
    const auth = ground ? 0.6 : clamp((v.V - stallV * 0.5) / stallV, v.stalled ? 0.2 : 0.3, 1);
    // Clear the runway even when the player holds forward to accelerate.
    // Releasing and pressing forward again restores pitch immediately.
    const rotate = ground && v.V > stallV * 1.05 && live && !brake;
    if (rotate && z > 0.2 && v.ridden && !v.aiControl) v.launchT = 0.85;
    if (z <= 0.2 || brake || !live) v.launchT = 0;
    if (v.launchT > 0) { v.launchT -= dt; z = 0; }
    if (ground) {
      // taxi: level the wings, steer like a car, rotate off at take-off speed
      const head = Math.atan2(fwd.x, fwd.z), pitchNow = -Math.asin(clamp(fwd.y, -1, 1));
      let newHead = head - x * S.turn * 0.9 * clamp(v.V / 4, 0.3, 1) * dt;
      let p = pitchNow;
      if (rotate && z <= 0.2) p = Math.min(-0.16, approach(p, -0.28 + Math.min(0, z) * 0.2, dt * 1.2)); else p = approach(p, Math.max(0, z * 0.05), dt * 2);
      q.setFromAxisAngle(AY, newHead); _q.setFromAxisAngle(AX, p); q.multiply(_q);
    } else {
      // pitch about the wing axis, roll about the nose, rudder (Aim + steer), then the bank pulls the heading round
      const rud = held(inp, 'aim') && live;
      _q.setFromAxisAngle(AX, z * S.pitch * auth * dt); q.multiply(_q);
      if (!rud) { _q.setFromAxisAngle(AZ, x * S.roll * auth * dt); q.multiply(_q); }
      else { _q.setFromAxisAngle(AY, -x * 0.8 * auth * dt); q.multiply(_q); }
      fwd.copy(AZ).applyQuaternion(q); left.copy(AX).applyQuaternion(q); up.copy(AY).applyQuaternion(q);
      const bank = left.y; // > 0: banked right
      const yawRate = -g * bank / Math.max(v.V, 6) * 0.9 * S.turn / 1.8 * (1 - Math.abs(fwd.y) * 0.6);
      _q2.setFromAxisAngle(AY, yawRate * dt); q.premultiply(_q2);
      // lift keeps the nose up a little when level (auto-trim); stall drops it
      if (v.stalled) { _a.crossVectors(fwd, AY); if (_a.lengthSq() > 1e-4) { _a.normalize(); _q2.setFromAxisAngle(_a, -1.3 * dt); q.premultiply(_q2); } if ((v.buzzT -= dt) <= 0 && v.ridden) { v.buzzT = 0.45; v.sfx('empty', { pitch: 0.5 }); } }
      // barrel roll
      if (v.rollT > 0) { v.rollT -= dt; _q.setFromAxisAngle(AZ, (v.rollDir || 1) * Math.PI * 2 / 0.42 * dt); q.multiply(_q); }
      // loop counter (stunts)
      v.loopAcc += z * S.pitch * auth * dt * (z < 0 ? 1 : 0);
      if (Math.abs(v.loopAcc) > Math.PI * 1.9) { v.loopAcc = 0; v._stunt('loop', 20); v.sfx('coin', { pitch: 1.4 }); }
      if (Math.abs(z) < 0.1) v.loopAcc *= Math.exp(-0.5 * dt);
    }
    q.normalize();
    fwd.copy(AZ).applyQuaternion(q);
    // velocity: along the nose, plus sink when slow
    const sink = ground ? 0 : v.stalled ? g * 0.45 * (1 - v.V / stallV) + 2 : Math.max(0, stallV * 1.3 - v.V) * 0.35;
    b.vel.set(fwd.x * v.V, fwd.y * v.V - sink, fwd.z * v.V);
    if (ground && fwd.y <= 0.02) b.vel.y = Math.min(b.vel.y, -1);
    // attitude out: heading = entity yaw, the rest goes to the visual quaternion
    const head = Math.abs(fwd.y) < 0.98 ? Math.atan2(fwd.x, fwd.z) : v.yaw;
    v.yaw = head; _q2.setFromAxisAngle(AY, -head); v.visQuat.copy(_q2).multiply(q);
    v.pitch = -Math.asin(clamp(fwd.y, -1, 1)); // flight camera reads it (+ = nose down)
    v.speed = v.V; v.steer = x;
    // weapons
    if (v.fireCd > 0) v.fireCd -= dt; if (v.missileCd > 0) v.missileCd -= dt;
    const W = v.rec.weapons;
    if (live && W?.length && held(inp, 'attack') && v.fireCd <= 0 && !v.has('dropbay') && !v.has('floats')) {
      const w = W[0]; v.fireCd = 1 / Math.max(0.5, w.rate ?? 6); v._mz = (v._mz ?? 0) + 1;
      const m = w.mounts[v._mz % w.mounts.length]; v.shoot(w.projectile, m, fwd.clone()); v.sfx(w.sound || 'laser', { volume: 0.45 });
    }
    if (v.has('missiles') && live && pressed(inp, 'aim') && v.missileCd <= 0) { v.missileCd = 2.5; const e = v.shoot('vh_missile', [0, 0.2, 1.4], fwd.clone()); if (e) e.homingTarget = v.lockTarget || null; v.sfx('thrust', { pitch: 1.4 }); }
    // scoop (seaplane skimming the water)
    if (v.has('floats') && v.wet && v.V > 6) { v.tank = Math.min(1, v.tank + dt * 0.5); if (Math.random() < dt * 20) v.fx('splash', v.pt(0, 0, -1), { count: 2 }); }
    if (v.has('smoke') && live && held(inp, 'aim') && Math.random() < dt * 40) v.fx('smoke', v.pt(0, 0.4, -1.6), { count: 1, size: 0.9, color: 0xffffff, speed: 0.2 });
    if (v.V > 2 && !ground && Math.random() < dt * 4 && v.V > S.top * 0.9) v.fx('trail', v.pt(1.8, 0.4, -0.6), { count: 1, color: 0xffffff });
    v.engine(dt, 0.6 + v.thr * 0.7 + v.V / Math.max(1, S.top) * 0.3, 0.3);
  },
  trick(v) { if (!v.body.grounded && v.rollT <= 0) { v.rollT = 0.42; v.rollDir = (v.ctx.input?.move?.x ?? 0) < 0 ? -1 : 1; v.sfx('whoosh', { pitch: 1.1 }); v._stunt('roll', 4); } },
  verb(v, ctx) {
    if (v.has('dropbay')) { if ((v._dropCd ?? 0) > v.t) return; v._dropCd = v.t + 1.5; const p = v.pt(0, -0.5, -0.4); try { ctx.spawn?.('vh_supply_crate', { pos: [p.x, p.y, p.z] }); } catch (e) {} v.sfx('door', { pitch: 1.2 }); return; }
    if (v.has('floats')) { if (v.tank < 0.2) { v.sfx('empty'); ctx.game?.toast?.('Skim the water to fill the tank'); return; } const p = v.pt(0, -0.6, 0); v.fx('splash', p, { count: 30, size: 1.4 }); v.tank = 0; for (const e of ctx.world?.entitiesInRadius?.(p.clone().setY(p.y - 6), 7, (e) => e.isEnemy && !e.dead) || []) { try { e.onHit?.({ kind: 'water', element: 'water', damage: 1, from: ctx.player }, ctx); } catch (er) {} } try { ctx.events?.emit('vehicleDouse', { entity: v, pos: p }); } catch (e) {} return; }
    if (!v.rec.weapons?.length) v.horn();
  },
  gauge(v) { if (v.stalled) return { label: 'STALL', value: clamp(v.V / v.S.stall, 0, 1), color: 0xff4a3a, warn: true }; if (v.has('floats')) return { label: 'Water tank', value: v.tank, color: 0x4dc3ff }; return { label: 'Throttle', value: v.thr, color: v.thr > 0.9 ? 0xff9a3a : 0x8fb8ff }; },
  hints(v) { return [['up', 'Nose down / up'], ['left', 'Roll (bank to turn)'], ['jump', 'Throttle up'], ['crouch', 'Throttle off / brake'], ['trick', 'Barrel roll'], ...(v.rec.weapons?.length ? [['attack', 'Fire']] : v.has('dropbay') ? [['attack', 'Drop a crate']] : v.has('floats') ? [['attack', 'Drop water']] : []), ['action', 'Get out']]; },
};
