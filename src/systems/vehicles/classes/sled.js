// W3-01 class 13: Sled and Board. Gravity-driven: it accelerates down slopes and bleeds speed on the flat (throttle kicks / pushes
// it along slowly). Edge carving: steering is free while the carve is clean (steady input), but jerky steering skids and costs speed.
// Special = tuck (less drag, wider turns); back = snowplough brake. Each machine glides on its own surfaces (snow, ice, grass, sand,
// hard ground, water) and drags on the rest. In the air trick spins and holding Special grabs; land straight for a boost.
// Traits: crew (toboggan: carries 3, brakes badly), banked (bobsled: rides banked walls; tap jump in the first 2 s to push-start),
// carve (snowboard: clean carves boost), skate (skateboard: strong push on hard ground, ollie, manual), surf (rides water and
// wakes), huskies (dog team pulls on the flat; jump = "mush" burst on stamina, morale drops when you crash).
import { clamp, damp, approach, mx, mz, held, pressed, accelOf, localVel, setLocalVel, slopeOf, groundTilt, wrapAngle } from '../common.js';
import * as THREE from 'three';
const _p = new THREE.Vector3();

export default {
  id: 'sled', label: 'Sled / Board', camera: { dist: 6.5, fov: 68 }, water: 'sink', crashSpeed: 26, soak: 18, degrade: 'turn',
  body: { radius: 0.7, height: 0.9, step: 0.35, slope: 55 }, riderPose: 'sit',
  defaults: { top: 24, acc: 3, turn: 1.6, mass: 3, hull: 3 },
  init(v) { v.vl = 0; v.kickT = 0; v.lastX = 0; v.steadyT = 0; v.spinT = 0; v.grabT = 0; v.push = 0; v.pushN = 0; v.stam = 1; v.morale = 1; v.mountT = 0; },
  onMount(v) { v.mountT = 0; v.pushN = 0; },
  step(v, inp, env, dt, live) {
    const S = v.S, b = v.body, x = mx(inp), z = mz(inp), A = accelOf(S), g = env.g;
    const surf = v.has('surf') ? this._surf(v, env, dt) : null;
    if (surf === 'handled') return;
    const sid = env.surface(), glide = (v.rec.glide || ['snow', 'ice']).includes(sid);
    let [vf, vl] = localVel(b.vel, v.yaw);
    v.mountT += dt;
    if (b.grounded) {
      const n = b.groundNormal, sl = slopeOf(n, v.yaw);
      // gravity along the slope (downhill = along < 0)
      vf += -g * sl.along * 0.9 * dt;
      // surface friction: glide surfaces barely slow; others bleed hard
      const mu = glide ? (sid === 'ice' ? 0.01 : 0.03) : 0.08, tuck = held(inp, 'crouch') && !v.has('skate');
      vf = approach(vf, 0, (mu * g + 0.0035 * vf * vf * (tuck ? 0.4 : 1)) * dt);
      // push / kick on the flat
      v.kickT -= dt;
      const pushTop = v.has('skate') ? 9 : v.has('huskies') ? S.top * (0.6 + 0.4 * v.morale) : 5;
      if (v.has('huskies') && z > 0.1) vf = approach(vf, pushTop * z, A * dt * 0.8);
      else if (z > 0.1 && vf < pushTop && v.kickT <= 0) { v.kickT = v.has('skate') ? 0.45 : 0.6; vf = Math.min(pushTop, vf + (v.has('skate') ? 2.6 : 2.2)); v.push = 0.2; v.sfx('step', { pitch: 1.3, volume: 0.35 }); }
      if (v.push > 0) v.push -= dt;
      // brake: snowplough (toboggans are bad at it)
      if (z < -0.1) vf = approach(vf, 0, (v.has('crew') ? 4 : 12) * dt);
      // bobsled push start: taps in the first 2 s
      if (v.has('banked') && live && v.mountT < 2 && pressed(inp, 'jump') && v.pushN < 6) { v.pushN++; vf += 2; v.sfx('step', { pitch: 1 + v.pushN * 0.1 }); }
      // carving: steady steering keeps speed; jerky input (sign flips / big slide) skids
      const steady = Math.sign(x) === Math.sign(v.lastX) && Math.abs(x) > 0.2; v.steadyT = steady ? v.steadyT + dt : 0;
      if (Math.abs(x) < 0.2 && v.steadyT > 0.5 && v.has('carve')) { vf += 1.5; v.sfx('whoosh', { pitch: 1.5, volume: 0.3 }); v._stunt('carve', 2); }
      if (Math.abs(x) < 0.2) v.steadyT = 0;
      v.lastX = x;
      const turnK = tuck ? 0.6 : 1, yr = -x * S.turn * clamp(Math.abs(vf) / 6, 0.3, 1.1) * turnK;
      v.yawRate = damp(v.yawRate, yr, 0.1, dt); v.yaw += v.yawRate * dt;
      // the old velocity lags the new heading: a slide; grip pulls it in and costs speed by the slip angle
      const slipA = Math.atan2(Math.abs(vl), Math.max(1, Math.abs(vf)));
      const grip = glide ? 5 : 8; vl *= Math.exp(-grip * dt);
      vf -= Math.sign(vf) * slipA * Math.abs(vf) * (steady ? 0.3 : 1.4) * dt;
      if (slipA > 0.25 && Math.random() < dt * 30) v.fx(sid === 'snow' ? 'snow' : 'dust', v.pt((Math.random() - 0.5), 0.05, -0.5), { count: 1 });
      v.grabT = 0;
      if (v.has('skate') && live && pressed(inp, 'jump')) { b.vel.y = 9; b.grounded = false; v.sfx('jump', { pitch: 1.2, volume: 0.5 }); }
      else if (!v.has('crew') && !v.has('huskies') && live && pressed(inp, 'jump') && !(v.has('banked') && v.mountT < 2)) { b.vel.y = 7; b.grounded = false; v.sfx('jump', { pitch: 1.1, volume: 0.45 }); }
      groundTilt(v, dt, 0.06, tuck ? 0.05 : 0, -v.yawRate * vf * 0.012);
    } else {
      v.yaw += -x * S.turn * 0.25 * dt;
      if (held(inp, 'crouch')) { v.grabT += dt; if (v.grabT > 0.5) { v.grabT = 0; v._stunt('grab', 3); } }
      v.pitch = damp(v.pitch, held(inp, 'crouch') ? 0.25 : 0, 0.15, dt); v.roll = damp(v.roll, 0, 0.2, dt);
    }
    vf = clamp(vf, -6, S.top * (held(inp, 'crouch') ? 1.25 : 1) * (v.boostT > 0 ? 1.2 : 1));
    setLocalVel(b.vel, v.yaw, vf, vl); b.vel.y -= g * dt;
    v.speed = vf; v.throttle = Math.max(0, z); v.steer = x;
    if (v.spinT > 0) { v.spinT -= dt; v.visYaw = -(1 - v.spinT / 0.6) * Math.PI * 2; } else v.visYaw = damp(v.visYaw, 0, 0.1, dt);
    // husky team stamina
    if (v.has('huskies')) { v.stam = Math.min(1, v.stam + dt * 0.08); }
    if (Math.abs(vf) > 8 && b.grounded && glide && Math.random() < dt * 12) v.fx(sid === 'snow' ? 'snow' : 'sparkle', v.pt(0, 0.05, -0.7), { count: 1, color: 0xffffff });
    if ((v._windT = (v._windT ?? 0) - dt) <= 0 && Math.abs(vf) > 12 && v.ridden) { v._windT = 0.5; v.sfx('whoosh', { volume: 0.15, pitch: 0.6 + vf / 40 }); }
  },
  _surf(v, env, dt) { // wave board: rides the surface of any water; paddles; boat wakes push it
    const b = v.body, w = env.water(_p.set(v.pos.x, v.pos.y + 0.3, v.pos.z), 1.2);
    if (!w) return null;
    v.waterHandled = true; v.wet = true;
    const inp = v.ridden ? v.ctx.input : v._neutral, x = mx(inp), z = mz(inp), S = v.S;
    let [vf, vl] = localVel(b.vel, v.yaw);
    vf += (z > 0.1 ? 4 * z : 0) * dt; vf *= Math.exp(-0.25 * dt);
    for (const o of env.near(10, (e) => e.isClassVehicle && e !== v && Math.abs(e.speed) > 5)) { const dx = v.pos.x - o.pos.x, dz = v.pos.z - o.pos.z, d = Math.hypot(dx, dz); if (d > 2 && d < 9 && (dx * Math.sin(o.yaw) + dz * Math.cos(o.yaw)) < 0) { vf += 6 * dt; if (Math.random() < dt * 6) v._stunt('wake', 1); } }
    const cur = w.current || w.vel; if (cur) { b.vel.x += (cur.x || 0) * dt * 2; b.vel.z += (cur.z || 0) * dt * 2; }
    vl *= Math.exp(-3 * dt); v.yawRate = damp(v.yawRate, -x * S.turn * clamp(0.4 + Math.abs(vf) / 8, 0.4, 1), 0.1, dt); v.yaw += v.yawRate * dt;
    vf = clamp(vf, -2, S.top);
    setLocalVel(b.vel, v.yaw, vf, vl);
    const target = w.surfaceY - 0.05;
    if (v.pos.y < target + 0.3) b.vel.y += ((target - v.pos.y) * 30 - b.vel.y * 6) * dt; else b.vel.y -= env.g * dt;
    if (v.ridden && pressed(inp, 'jump') && v.pos.y < target + 0.35) { b.vel.y = 8; v.sfx('splash'); }
    v.pitch = damp(v.pitch, -clamp(vf / Math.max(1, S.top), 0, 1) * 0.12, 0.2, dt); v.roll = damp(v.roll, -v.yawRate * 0.2, 0.15, dt);
    v.speed = vf; v.steer = x;
    if (Math.abs(vf) > 3 && Math.random() < dt * 14) v.fx('splash', v.pt(0, 0, -0.7), { count: 1 });
    return 'handled';
  },
  onLand(v, ls) {
    const [vf, vl] = localVel(v.body.vel, v.yaw), off = Math.abs(Math.atan2(vl, Math.max(0.5, Math.abs(vf))));
    if (v.spinT > 0.12 || off > 0.6) { v.speed *= 0.4; v.body.vel.multiplyScalar(0.4); v.sfx('kick', { pitch: 0.6 }); if (v.has('huskies')) v.morale = Math.max(0.3, v.morale - 0.2); }
    else if (v.airT > 0.5) { v.boostT = Math.max(v.boostT, 0.5); }
  },
  onWall(v, wn, impact) { if (impact > 5 && v.has('huskies')) v.morale = Math.max(0.3, v.morale - 0.15); },
  trick(v) { if (!v.body.grounded && v.spinT <= 0 && v.airT > 0.1) { v.spinT = 0.6; v._stunt('spin', 8); v.sfx('whoosh', { pitch: 1.2 }); } },
  verb(v, ctx) {
    if (v.has('huskies')) { if (v.stam > 0.3) { v.stam -= 0.3; v.boostT = 1.2; v.morale = Math.min(1, v.morale + 0.1); v.body.vel.x += Math.sin(v.yaw) * 4; v.body.vel.z += Math.cos(v.yaw) * 4; v.sfx('roar', { pitch: 1.6, volume: 0.5 }); ctx.game?.toast?.('Mush!'); } else v.sfx('empty'); return; }
    if (!v.body.grounded) { this.trick(v); return; } v.horn();
  },
  gauge(v) { if (v.has('huskies')) return { label: `Team ${Math.round(v.morale * 100)}%`, value: v.stam, color: v.stam > 0.3 ? 0x52d06a : 0xff6a5a }; if (v.has('banked') && v.mountT < 2) return { label: 'Push start!', value: v.pushN / 6, color: 0xffd23f }; return { label: 'Speed', value: clamp(Math.abs(v.speed) / Math.max(1, v.S.top), 0, 1), color: 0x8fd8ff }; },
  hints(v) { return v.has('huskies') ? [['up', 'Run, dogs!'], ['attack', 'Mush (burst)'], ['down', 'Whoa'], ['action', 'Get off']] : [['up', 'Push'], ['crouch', 'Tuck / grab in the air'], ['down', 'Brake'], ['jump', v.has('banked') ? 'Tap at the start: push' : v.has('skate') ? 'Ollie' : 'Hop'], ['trick', 'Spin'], ['action', 'Get off']]; },
};
