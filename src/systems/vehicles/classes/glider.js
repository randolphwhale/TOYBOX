// W3-01 class 9: Glider. No engine: airspeed comes from height. The glide ratio sets how far each metre of height carries you;
// the throttle axis dives (faster, steeper) or flares (slower, flatter, until it stalls and mushes). Bank to turn (steer).
// Lift is level design: thermals (vh_thermal), fans, updraft volumes, ridge lift where the ground rises ahead into the wind.
// A variometer beeps faster the harder you climb. On the ground: run (throttle) and jump to launch.
// Traits: paper (any hit folds it), skim (ground effect over water), wingsuit (fast, steep; flying close to the ground scores;
// Special pops a parachute), brolly (a parasol: vertical glide, jump opens / closes it, drifts on updrafts), tether (a kite anchored
// to its post: swings in arcs, jump reels in, Special lets out line).
import * as THREE from 'three';
import { clamp, damp, approach, mx, mz, held, pressed, localVel, setLocalVel } from '../common.js';
const _v = new THREE.Vector3();

export default {
  id: 'glider', label: 'Glider', air: true, camera: {}, water: 'float', crashSpeed: 15, soak: 14, degrade: 'turn', keepVy: true,
  body: { radius: 0.6, height: 1.6, step: 0.35, slope: 46 }, riderPose: 'hang',
  defaults: { top: 16, acc: 2, turn: 1.5, mass: 1, hull: 2, ratio: 5, stall: 5 },
  init(v) { v.V = 0; v.bank = 0; v.gam = 0.2; v.open = true; v.chute = false; v.L = 10; v.varioT = 0; v.proxT = 0; v.anchor = v.home.clone(); },
  reset(v) { v.V = 0; v.chute = false; v.open = true; v.L = 10; },
  step(v, inp, env, dt, live) {
    const S = v.S, b = v.body, x = mx(inp), z = mz(inp), g = env.g;
    let [vf, vl] = localVel(b.vel, v.yaw);
    v.steer = x;
    if (b.grounded || !live) {
      // on foot: run and jump to launch (tether kite: walk the anchor line)
      v.V = Math.max(0, vf); v.chute = false;
      vf = approach(vf, live ? (z > 0.1 ? 6.5 * z : z < -0.1 ? -2.5 : 0) : 0, 10 * dt); vl *= Math.exp(-8 * dt);
      if (live) v.yaw -= x * 2.4 * dt;
      if (live && pressed(inp, 'jump') && b.grounded) { b.vel.y = 9.5; vf = Math.max(vf, 7); v.V = vf; v.sfx('jump', { pitch: 0.9 }); v.fx('dust', null, { count: 6 }); v.open = true; }
      setLocalVel(b.vel, v.yaw, vf, vl); b.vel.y -= g * (b.grounded ? 1 : v.has('brolly') && live ? 0.1 : 1) * dt;
      if (!b.grounded && !live) b.vel.y = Math.max(b.vel.y, -6);
      v.pitch = damp(v.pitch, 0, 0.2, dt); v.roll = damp(v.roll, 0, 0.2, dt); v.speed = vf; v.throttle = 0;
      return;
    }
    // ---- airborne
    let up = env.lift(v.pos);
    // ridge lift: ground rising ahead within 8 m
    const ah = env.ground(v.pos.x + Math.sin(v.yaw) * 7, v.pos.z + Math.cos(v.yaw) * 7, v.pos.y + 2, 30), here = env.ground(v.pos.x, v.pos.z, v.pos.y, 60);
    if (ah && here && ah.y - here.y > 2.5 && v.pos.y - ah.y < 12) up += 2.4;
    const hAbove = here ? v.pos.y - here.y : 99;
    let wv = null; if (v.has('skim') && hAbove > 2) { wv = env.water(_v.set(v.pos.x, v.pos.y - 1.5, v.pos.z), 0.2); if (wv && v.pos.y - wv.surfaceY < 1.8) up += 1.2; }
    if (v.has('brolly')) {
      if (pressed(inp, 'jump')) { v.open = !v.open; v.sfx(v.open ? 'whoosh' : 'pop', { pitch: 1.2 }); }
      const fall = v.open ? -2 : -22; b.vel.y = approach(b.vel.y, fall + up * (v.open ? 1.4 : 0.2), (v.open ? 14 : 30) * dt);
      const c = Math.cos(env.camYaw), s = Math.sin(env.camYaw), wx = -x * c + z * s, wz = x * s + z * c; // camera-relative drift
      b.vel.x = approach(b.vel.x, wx * S.top, 8 * dt); b.vel.z = approach(b.vel.z, wz * S.top, 8 * dt);
      if (Math.hypot(wx, wz) > 0.1) v.yaw = Math.atan2(wx, wz);
      v.roll = damp(v.roll, -x * 0.2, 0.2, dt); v.pitch = damp(v.pitch, z * 0.15, 0.2, dt); v.speed = Math.hypot(b.vel.x, b.vel.z); v.throttle = v.open ? 0.3 : 0;
      return;
    }
    // glide path angle from the throttle axis: forward dives, back flares
    const best = Math.atan(1 / Math.max(1.5, S.ratio)), chute = v.has('wingsuit') && v.chute;
    const gamT = chute ? 0.6 : z > 0.1 ? best + z * 0.55 : z < -0.1 ? best + z * best * 1.4 : best;
    v.gam = damp(v.gam, gamT, 0.25, dt);
    const Vb = S.top * 0.62, kD = g * Math.sin(best) / (Vb * Vb);
    v.V += (g * Math.sin(v.gam) - kD * v.V * v.V * (chute ? 12 : 1)) * dt; v.V = clamp(v.V, 0, S.top * 1.4);
    const stalled = v.V < S.stall && !chute;
    v.bank = damp(v.bank, x * 0.6, 0.2, dt);
    v.yaw -= g * Math.tan(v.bank) / Math.max(v.V, 5) * 0.75 * (S.turn / 1.5) * dt;
    const sink = stalled ? 4 + (S.stall - v.V) : 0;
    vf = v.V * Math.cos(v.gam); vl *= Math.exp(-3 * dt);
    let vy = -v.V * Math.sin(v.gam) - sink + up;
    if (chute) vy = Math.max(vy, -3);
    // tether kite: stay on a sphere around the anchor; wind keeps it up
    if (v.has('tether')) {
      if (held(inp, 'jump')) v.L = Math.max(3, v.L - 4 * dt); if (held(inp, 'crouch')) v.L = Math.min(22, v.L + 4 * dt);
      const wd = env.wind(v.pos.y); vy += 3.2; vf += 2; b.vel.x += wd.x * dt; b.vel.z += wd.z * dt;
    }
    setLocalVel(b.vel, v.yaw, vf, vl); b.vel.y = approach(b.vel.y, vy, 20 * dt);
    if (v.has('tether')) {
      const A = v.anchor, dx = v.pos.x - A.x, dy = v.pos.y - A.y, dz = v.pos.z - A.z, d = Math.hypot(dx, dy, dz) || 1;
      if (d > v.L) { const nx = dx / d, ny = dy / d, nz = dz / d, vr = b.vel.x * nx + b.vel.y * ny + b.vel.z * nz; if (vr > 0) { b.vel.x -= nx * vr; b.vel.y -= ny * vr; b.vel.z -= nz * vr; } v.pos.set(A.x + nx * v.L, A.y + ny * v.L, A.z + nz * v.L); }
      this._line(v);
    }
    // wingsuit proximity score
    if (v.has('wingsuit') && hAbove < 4 && v.V > 18 && !chute) { v.proxT += dt; if (v.proxT > 0.5) { v.proxT = 0; v._stunt('proximity', 4); v.fx('trail', v.pt(0, 0.5, -0.8), { count: 2, color: 0xffffff }); } }
    // variometer
    if (b.vel.y > 0.6 && live) { v.varioT -= dt; if (v.varioT <= 0) { v.varioT = clamp(0.5 - b.vel.y * 0.06, 0.1, 0.5); v.sfx('ui', { pitch: 1 + b.vel.y * 0.08, volume: 0.25 }); } }
    v.pitch = damp(v.pitch, v.gam * 0.6 - 0.05, 0.2, dt); v.roll = v.bank; v.speed = v.V; v.throttle = up > 0.5 ? 1 : 0.2; v.stalled = stalled;
    if (Math.random() < dt * 6) v.fx('sparkle', v.pt((Math.random() < 0.5 ? -1 : 1) * 2.4, 2.3, -0.8), { count: 1, color: 0xffffff, speed: 1 });
  },
  _line(v) {
    const A = v.anchor; if (!v.line) { const k = v.ctx.kit; v.line = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1, 4), k?.mat ? k.mat(0xf6f3ea) : new THREE.MeshLambertMaterial({ color: 0xf6f3ea })); v.line.castShadow = false; v.object3D.add(v.line); }
    const c = Math.cos(-v.yaw), s = Math.sin(-v.yaw), dx = A.x - v.pos.x, dy = A.y - v.pos.y, dz = A.z - v.pos.z, lx = dx * c + dz * s, lz = -dx * s + dz * c, len = Math.hypot(lx, dy, lz) || 0.01;
    v.line.position.set(lx / 2, dy / 2 + 0.8, lz / 2); v.line.scale.set(1, len, 1); v.line.quaternion.setFromUnitVectors(_v.set(0, 1, 0), new THREE.Vector3(lx, dy, lz).normalize());
  },
  onHurt(v) { if (v.has('paper')) { v.ctx.game?.toast?.('Folded!'); v.damage(99); } },
  onWall(v, wn, impact) { if (impact > 4) { v.V *= 0.3; v.fx('star', v.pt(0, 2, 0.5), { count: 4 }); } },
  verb(v) { if (v.has('wingsuit') && !v.body.grounded) { v.chute = !v.chute; v.sfx(v.chute ? 'whoosh' : 'pop'); return; } v.horn(); },
  gauge(v) { const vy = v.body.vel.y; if (v.stalled) return { label: 'Too slow!', value: 0.1, color: 0xff6a5a, warn: true }; if (v.has('tether')) return { label: 'Line', value: v.L / 22, color: 0xf6f3ea }; return { label: vy > 0.3 ? 'Lift +' + vy.toFixed(1) : 'Sink ' + vy.toFixed(1), value: clamp(0.5 + vy / 8, 0, 1), color: vy > 0.3 ? 0x52d06a : 0x8fb8ff }; },
  hints(v) { return v.has('brolly') ? [['jump', 'Open / close'], ['up', 'Drift'], ['action', 'Let go']] : v.has('tether') ? [['jump', 'Reel in'], ['crouch', 'Let out line'], ['left', 'Swing'], ['action', 'Let go']] : [['jump', 'Run + jump to launch'], ['up', 'Dive / flare'], ['left', 'Bank'], ...(v.has('wingsuit') ? [['attack', 'Parachute']] : []), ['action', 'Let go']]; },
};
