// W3-01 class 15: Rocket. Thrust along the nose (jump), enormous acceleration, a FINITE burn (the level-design lever), weak
// aerodynamic steering (throttle axis pitches, steer yaws), and when the tank is dry it coasts ballistically under the level's
// gravity (works with star gravity / low-gravity settings). The burn refills on the ground.
// Traits: petals (pod: Special opens air-brake petals), jetpack (worn: the hero stays visible and steers camera-relative; short burst
// hover that recharges), lander (pogo lander: thrust along its tilted up axis; a soft upright landing scores, double on a pad),
// firework (one-shot: launches itself, steer slightly, bail before the bang or get flung skyward), sledge (rocket sled: ground
// only, straight-line monster, Special = parachute brake), hopper (star hopper: hold jump to charge, release to leap where the camera
// looks; 5 charges).
import * as THREE from 'three';
import { clamp, damp, approach, mx, mz, held, pressed, released, localVel, setLocalVel, groundTilt } from '../common.js';

export default {
  id: 'rocket', label: 'Rocket', air: true, camera: { dist: 9, fov: 66 }, water: 'float', crashSpeed: 16, soak: 14, degrade: 'top', keepVy: true,
  body: { radius: 0.9, height: 2.0, step: 0.35, slope: 40 }, riderPose: 'sit',
  defaults: { top: 40, acc: 1, turn: 1.0, mass: 4, hull: 6, thrust: 40, burn: 6 },
  init(v) { v.burn = v.S.burn ?? 6; v.pt0 = 0; v.charge = 0; v.charges = 5; v.lit = false; v.fuse = 0; v.chT = 0; v.ang = 0; },
  reset(v) { v.burn = v.S.burn ?? 6; v.charges = 5; v.lit = false; v.fuse = 0; v.ang = 0; v.pt0 = 0; },
  step(v, inp, env, dt, live) {
    const S = v.S, b = v.body, x = mx(inp), z = mz(inp), g = env.g, maxBurn = S.burn ?? 6;
    if (b.grounded && !v.has('firework') && !(held(inp, 'jump') && live)) v.burn = Math.min(maxBurn, v.burn + dt * (v.has('jetpack') ? 1 : maxBurn / 3));
    let thrusting = false;
    if (v.has('jetpack')) {
      const c = Math.cos(env.camYaw), s = Math.sin(env.camYaw), wx = -x * c + z * s, wz = x * s + z * c;
      if (live && held(inp, 'jump') && v.burn > 0) { thrusting = true; v.burn = Math.max(0, v.burn - dt); b.vel.y = approach(b.vel.y, 6, (S.thrust ?? 22) * dt); }
      else b.vel.y -= g * dt;
      b.vel.x = approach(b.vel.x, wx * 8, 18 * dt); b.vel.z = approach(b.vel.z, wz * 8, 18 * dt);
      if (Math.hypot(wx, wz) > 0.1) v.yaw = Math.atan2(wx, wz);
      v.pitch = damp(v.pitch, z * 0.2, 0.2, dt); v.roll = damp(v.roll, x * 0.2, 0.2, dt);
    } else if (v.has('hopper')) {
      if (live && held(inp, 'jump') && v.charges > 0 && b.grounded) v.charge = Math.min(1, v.charge + dt);
      if (live && released(inp, 'jump') && v.charge > 0.05) {
        const cp = env.ctx.camera?.pitch ?? 0.3, el = clamp(0.9 - cp, 0.3, 1.3), sp = 10 + 18 * v.charge;
        b.vel.set(Math.sin(env.camYaw) * Math.cos(el) * sp, Math.sin(el) * sp, Math.cos(env.camYaw) * Math.cos(el) * sp); b.grounded = false;
        v.charges--; v.charge = 0; v.yaw = env.camYaw; v.sfx('spring', { pitch: 0.8 }); v.fx('ring', v.pt(0, 0.2, 0), { size: 2, color: 0xffe066 }); thrusting = true;
      }
      if (b.grounded) { v.chT += dt; if (v.chT > 2 && v.charges < 5) { v.chT = 0; v.charges++; } const [vf, vl] = localVel(b.vel, v.yaw); setLocalVel(b.vel, v.yaw, approach(vf, live ? z * 3 : 0, 10 * dt), vl * Math.exp(-8 * dt)); v.yaw -= x * 2 * dt; }
      b.vel.y -= g * dt;
      v.pitch = damp(v.pitch, -v.charge * 0.3, 0.1, dt);
    } else if (v.has('sledge')) {
      let [vf, vl] = localVel(b.vel, v.yaw);
      if (live && held(inp, 'jump') && v.burn > 0) { thrusting = true; v.burn = Math.max(0, v.burn - dt); vf += (S.thrust ?? 50) * dt; }
      vf = approach(vf, 0, (held(inp, 'crouch') && live ? 12 + vf * 0.3 : 0.6) * dt); vf = clamp(vf, -4, S.top);
      if (live && z > 0.1 && !thrusting && vf < 3) vf = approach(vf, 3, 4 * dt);
      v.yaw -= x * S.turn * dt; vl *= Math.exp(-6 * dt);
      setLocalVel(b.vel, v.yaw, vf, vl); b.vel.y -= g * dt;
      groundTilt(v, dt, 0.06, 0, 0);
      v.chute = live && held(inp, 'crouch') && vf > 6;
    } else {
      // free rocket (pod / lander / firework): nose attitude from pitch (ang) and yaw
      const lander = v.has('lander');
      if (v.has('firework') && !v.lit && live && pressed(inp, 'jump') && v.burn > 0) { v.lit = true; v.fuse = 0.6; v.sfx('fire', { pitch: 1.6 }); }
      if (v.lit) { v.fuse -= dt; if (v.fuse <= 0 && v.burn > 0) thrusting = true; }
      else if (live && held(inp, 'jump') && v.burn > 0 && !v.has('firework')) thrusting = true;
      if (thrusting && !(v.has('firework') && v.fuse > 0)) v.burn = Math.max(0, v.burn - dt);
      else if (v.has('firework') && v.lit && v.fuse > 0) thrusting = false;
      // steering: weak in thin air, stronger while thrusting
      const auth = (thrusting ? 1 : 0.35) * (v.has('firework') ? 0.4 : 1);
      if (lander) { v.ang = clamp(v.ang + z * 1.4 * dt, -0.8, 0.8); v.roll = clamp(v.roll + x * 1.4 * dt, -0.8, 0.8); if (Math.abs(z) < 0.1) v.ang *= Math.exp(-1.2 * dt); if (Math.abs(x) < 0.1) v.roll *= Math.exp(-1.2 * dt); }
      else { v.ang = clamp(v.ang + z * S.turn * auth * dt, -1.45, 1.45); v.yaw -= x * S.turn * auth * dt; }
      if (b.grounded && !thrusting) { v.ang = damp(v.ang, lander ? 0 : 0, 0.3, dt); }
      // nose direction: ang 0 = straight up (pods sit on their tails); + tips the nose forward
      const up = lander ? new THREE.Vector3(Math.sin(v.yaw) * Math.sin(v.ang) - Math.cos(v.yaw) * Math.sin(v.roll), Math.cos(v.ang) * Math.cos(v.roll), Math.cos(v.yaw) * Math.sin(v.ang) + Math.sin(v.yaw) * Math.sin(v.roll)).normalize()
        : new THREE.Vector3(Math.sin(v.yaw) * Math.sin(v.ang), Math.cos(v.ang), Math.cos(v.yaw) * Math.sin(v.ang));
      if (thrusting) b.vel.addScaledVector(up, this.thrustOf(v, g) * (v.boostT > 0 ? 1.2 : 1) * dt);
      b.vel.y -= g * dt;
      const drag = live && held(inp, 'crouch') && v.has('petals') ? 1.6 : 0.05; b.vel.multiplyScalar(Math.exp(-drag * dt));
      if (b.grounded && !thrusting) { // landing legs: waddle into position before launch
        const wv = live ? z * 1.8 : 0; b.vel.x = approach(b.vel.x, Math.sin(v.yaw) * wv, 8 * dt); b.vel.z = approach(b.vel.z, Math.cos(v.yaw) * wv, 8 * dt); if (live) v.yaw -= x * 1.5 * dt; if (Math.abs(wv) > 0.3) v.visLift = Math.abs(Math.sin(v.t * 9)) * 0.06; }
      const sp = b.vel.length(); if (sp > S.top) b.vel.multiplyScalar(S.top / sp);
      v.pitch = lander ? v.ang : v.ang - 0; // visuals: the model is built nose-up
      if (!lander) v.roll = damp(v.roll, 0, 0.3, dt);
      v.petals = drag > 1;
      // firework: bang at burnout
      if (v.has('firework') && v.lit && v.burn <= 0) this._bang(v, env);
    }
    v.throttle = thrusting ? 1 : 0; const [vf] = localVel(b.vel, v.yaw); v.speed = Math.hypot(b.vel.x, b.vel.z, b.vel.y) * Math.sign(vf || 1); v.steer = x;
    if (thrusting) { if (Math.random() < dt * 40) v.fx('fire', v.pt(0, v.has('jetpack') ? 0.6 : -0.2, v.has('sledge') ? -1.6 : v.has('jetpack') ? -0.4 : 0), { count: 2, speed: 2 }); v.engine(dt, 1.2, 0.4); }
  },
  onLand(v, ls) {
    if (v.has('lander')) {
      const upright = Math.abs(v.ang) < 0.2 && Math.abs(v.roll) < 0.2;
      if (ls < 3.5 && upright) { const pad = (v.env.near(4, (e) => /pad/.test(e.part?.type || ''))[0]); v._stunt('softLanding', pad ? 30 : 15); v.ctx.game?.toast?.(pad ? 'Perfect pad landing!' : 'Soft landing!'); v.sfx('coin', { pitch: 1.3 }); }
      else if (ls > 7 || !upright) { v.damage(1); }
    }
  },
  // the design's thrust figures (m/s2) are for a real-gravity world; the game runs at g = 40, so scale to a thrust-to-weight ratio:
  // 14 (lander) hovers just above 1 g, 40 (pod) is ~2.2 g, 60 (firework) ~3 g
  thrustOf(v, g) { return g * (0.6 + (v.S.thrust ?? 40) / 25); },
  _bang(v, env) {
    v.lit = false; const p = env.ctx.player, ctx = env.ctx;
    ctx.particles?.burst?.('confetti', v.pt(0, 1, 0), { count: 40 }); ctx.particles?.burst?.('ring', v.pt(0, 1, 0), { size: 6, color: 0xff7ab8 }); v.sfx('explode', { pitch: 1.5 }); ctx.camera?.shake?.(0.5, 300);
    if (p && p.mounted === v) { try { p.dismount(true); p.vel.set(v.body.vel.x * 0.5, 22, v.body.vel.z * 0.5); } catch (e) {} v._stunt('firework', 20); }
    v.downT = 1; v.object3D.visible = false; v.setCollidersEnabled(false); // a fresh firework appears at home a second later
  },
  verb(v) { v.horn(); },
  gauge(v) { if (v.has('hopper')) return { label: `Hops ${v.charges}`, value: v.charge > 0 ? v.charge : v.charges / 5, color: 0xffe066 }; if (v.lit && v.fuse > 0) return { label: 'Lit!', value: 1, color: 0xff4a3a, warn: true }; return { label: 'Burn', value: v.burn / Math.max(0.1, v.S.burn ?? 6), color: v.burn < 1 ? 0xff6a5a : 0xffb020, warn: v.burn <= 0 }; },
  hints(v) { return v.has('hopper') ? [['jump', 'Hold: charge, release: leap'], ['action', 'Get out']] : v.has('jetpack') ? [['jump', 'Hold: thrust'], ['up', 'Fly (camera-relative)'], ['action', 'Take it off']] : v.has('sledge') ? [['jump', 'Hold: rocket'], ['crouch', 'Parachute'], ['action', 'Get out']] : [['jump', v.has('firework') ? 'Light the fuse (then hold on!)' : 'Hold: thrust'], ['up', 'Tip the nose'], ['left', v.has('lander') ? 'Tilt' : 'Turn'], ...(v.has('petals') ? [['crouch', 'Air-brake petals']] : []), ['action', v.has('firework') ? 'Bail out!' : 'Get out']]; },
};
