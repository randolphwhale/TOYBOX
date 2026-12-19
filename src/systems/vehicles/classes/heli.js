// W3-01 class 8: Helicopter. Collective (jump up / Special down) is separate from the cyclic: the throttle axis TILTS the rotor
// and the tilt gives horizontal ACCELERATION, so you counter-tilt to stop. Steer = tail-rotor yaw; Aim + steer = sideways cyclic.
// Ground effect cushions the last 2 m; the rotor wash pushes light props and small enemies and kicks up dust or spray.
// Hover-hold assist (trait assist, on for the trainer): with no cyclic input it counter-tilts to a stop by itself.
// Traits: assist, winch (attack: lower a winch, hook a prop / vehicle below, swinging load; attack again drops it), standon (hero
// rides standing on top), chingun (hold attack: chin gun fires where the camera aims), dart (no inertia: instant stops; trick =
// dash), pedal (lift only from tapping jump in rhythm, on a stamina bar), autogyro (needs forward speed to lift).
import * as THREE from 'three';
import { clamp, damp, approach, mx, mz, held, pressed, localVel, setLocalVel } from '../common.js';
const _v = new THREE.Vector3();

export default {
  id: 'heli', label: 'Helicopter', air: true, camera: {}, water: 'float', crashSpeed: 11, soak: 10, degrade: 'turn', keepVy: true,
  body: { radius: 1.1, height: 1.5, step: 0.35, slope: 30 }, riderPose: 'pilot',
  defaults: { top: 14, acc: 2.5, turn: 2.2, mass: 3, hull: 5, climb: 7 },
  init(v) { v.tF = 0; v.tS = 0; v.load = null; v.stam = 1; v.fireCd = 0; v.rope = null; },
  step(v, inp, env, dt, live) {
    const S = v.S, b = v.body, x = mx(inp), z = mz(inp), g = env.g, aim = held(inp, 'aim');
    const assist = v.has('assist') || v.part.props?.assist === true;
    let [vf, vl] = localVel(b.vel, v.yaw);
    // yaw (pedals) unless Aim makes steer the sideways cyclic
    v.yawRate = damp(v.yawRate, live && !aim ? -x * S.turn : 0, 0.12, dt); v.yaw += v.yawRate * dt;
    // cyclic tilt targets (forward + = nose down; side + = bank right)
    const maxT = 0.42;
    let tfT = live ? z * maxT : 0, tsT = live && aim ? x * maxT : 0;
    if ((assist || !live) && Math.abs(z) < 0.1) tfT = clamp(-vf * 0.06, -maxT, maxT);
    if ((assist || !live) && !(aim && Math.abs(x) > 0.1)) tsT = clamp(vl * 0.06, -maxT, maxT);
    if (v.has('dart')) { tfT = live ? z * maxT : 0; tsT = live && aim ? x * maxT : 0; }
    v.tF = damp(v.tF, tfT, 0.22, dt); v.tS = damp(v.tS, tsT, 0.22, dt);
    // horizontal: acceleration from tilt, drag to a top speed
    const aMax = g * Math.tan(maxT) * 0.55, k = aMax / Math.max(4, S.top);
    if (v.has('dart')) { vf = approach(vf, S.top * (live ? z : 0), 60 * dt); vl = approach(vl, live && aim ? -x * S.top * 0.7 : 0, 60 * dt); }
    else { vf += (g * Math.tan(v.tF) * 0.55 - k * vf) * dt; vl += (-g * Math.tan(v.tS) * 0.55 - k * vl) * dt; }
    if (b.grounded) { vf *= Math.exp(-4 * dt); vl *= Math.exp(-4 * dt); }
    setLocalVel(b.vel, v.yaw, vf, vl);
    // collective
    let climb = S.climb * (v.has('autogyro') ? clamp(Math.abs(vf) / (S.top * 0.5), 0.15, 1) : 1);
    const gr = env.ground(v.pos.x, v.pos.z, v.pos.y + 0.2, 3), hAbove = gr ? v.pos.y - gr.y : 99, cushion = hAbove < 2 ? (1 - hAbove / 2) : 0;
    let vyT;
    if (v.has('pedal')) {
      v.stam = Math.min(1, v.stam + dt * (b.grounded ? 0.5 : 0.04));
      if (live && pressed(inp, 'jump') && v.stam > 0.08) { b.vel.y = Math.min(S.climb, b.vel.y + 3.2); v.stam -= 0.09; v.sfx('step', { pitch: 1.6, volume: 0.4 }); }
      vyT = -2.2 + cushion * 1.5;
      b.vel.y = approach(b.vel.y, vyT, 3 * dt);
    } else {
      vyT = !live ? -3 : held(inp, 'jump') ? climb : held(inp, 'crouch') ? -climb : 0;
      if (vyT < 0) vyT *= 1 - cushion * 0.7;
      b.vel.y = approach(b.vel.y, vyT, (vyT > b.vel.y ? 14 : 18) * dt);
    }
    v.throttle = live ? clamp(0.55 + (b.vel.y / Math.max(1, S.climb)) * 0.35 + Math.hypot(vf, vl) / Math.max(1, S.top) * 0.2, 0.2, 1) : b.grounded ? 0 : 0.5;
    v.pitch = v.tF + clamp(-v.yawRate * 0, 0, 0); v.roll = v.tS - v.yawRate * 0.05;
    v.speed = vf; v.steer = x;
    // rotor wash: shove light things below, dust / spray
    if (live && hAbove < 6) {
      if (Math.random() < dt * 14) v.fx(env.water(_v.set(v.pos.x, v.pos.y - hAbove, v.pos.z), 0.5) ? 'splash' : 'dust', _v.set(v.pos.x + (Math.random() - 0.5) * 4, (gr?.y ?? v.pos.y - 3) + 0.1, v.pos.z + (Math.random() - 0.5) * 4).clone(), { count: 1, speed: 3 });
      for (const e of env.near(4.5, (e) => e !== v && e.body?.vel && (e.isProp || (e.isEnemy && !e.heavy && !e.isBoss && !e.dead)) && e.pos.y < v.pos.y && e !== v.load)) {
        const dx = e.pos.x - v.pos.x, dz = e.pos.z - v.pos.z, d = Math.hypot(dx, dz) || 1; e.body.vel.x += dx / d * 18 * dt; e.body.vel.z += dz / d * 18 * dt;
      }
    }
    // winch load: damped pendulum under the airframe; the load tugs back
    if (v.load) {
      const L = v.load.e; if (!L || L.alive === false || L.dead) v.load = null;
      else {
        const hook = _v.set(v.pos.x, v.pos.y - 0.2, v.pos.z), len = v.load.len;
        const lv = L.body?.vel || (L.body = { vel: new THREE.Vector3() }).vel;
        lv.y -= g * dt; L.pos.addScaledVector(lv, dt);
        const dx = L.pos.x - hook.x, dy = L.pos.y - hook.y, dz = L.pos.z - hook.z, d = Math.hypot(dx, dy, dz) || 1;
        if (d > len) { const nx = dx / d, ny = dy / d, nz = dz / d; L.pos.set(hook.x + nx * len, hook.y + ny * len, hook.z + nz * len); const vr = lv.x * nx + lv.y * ny + lv.z * nz; if (vr > 0) { lv.x -= nx * vr; lv.y -= ny * vr; lv.z -= nz * vr; b.vel.x += nx * vr * 0.08 * (L.mass ?? 2); b.vel.z += nz * vr * 0.08 * (L.mass ?? 2); } }
        lv.multiplyScalar(Math.exp(-0.4 * dt));
        if (L.body) L.body.grounded = false; try { L.setPose?.(L.pos, L.yaw); } catch (e) {}
        if (L.isClassVehicle) L.body.vel.copy(lv);
      }
    }
    this._rope(v);
    // chin gun
    if (v.fireCd > 0) v.fireCd -= dt;
    if (live && v.has('chingun') && held(inp, 'attack') && v.fireCd <= 0) { v.fireCd = 0.12; const ray = env.ctx.aim?.trace?.() || null; const from = v.pt(0, 0.1, 1.2); const to = ray?.point || v.pt(0, -2, 30); v.shoot('vh_bolt', [0, 0.1, 1.2], to.clone().sub(from), { converge: false }); v.sfx('laser', { volume: 0.35, pitch: 1.3 }); }
    if (live && v.has('dart') && pressed(inp, 'trick')) { const d = 14; b.vel.x += Math.sin(v.yaw) * d; b.vel.z += Math.cos(v.yaw) * d; v.sfx('whoosh', { pitch: 1.5 }); }
    v.engine(dt, 0.7 + v.throttle * 0.6, 0.28);
  },
  _rope(v) { // a stretched cylinder from the skid to the load (in the vehicle's local frame)
    const L = v.load?.e;
    if (!L) { if (v.rope) v.rope.visible = false; return; }
    if (!v.rope) { const k = v.ctx.kit; v.rope = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 5), k?.mat ? k.mat(0x30343c) : new THREE.MeshLambertMaterial({ color: 0x30343c })); v.rope.castShadow = false; v.object3D.add(v.rope); }
    const c = Math.cos(-v.yaw), s = Math.sin(-v.yaw), dx = L.pos.x - v.pos.x, dy = L.pos.y + 0.3 - (v.pos.y - 0.2), dz = L.pos.z - v.pos.z;
    const lx = dx * c + dz * s, lz = -dx * s + dz * c, len = Math.hypot(lx, dy, lz) || 0.01;
    v.rope.visible = true; v.rope.position.set(lx / 2, -0.2 + dy / 2, lz / 2); v.rope.scale.set(1, len, 1);
    v.rope.quaternion.setFromUnitVectors(_v.set(0, 1, 0), new THREE.Vector3(lx, dy, lz).normalize());
  },
  verb(v, ctx) {
    if (v.has('winch')) {
      if (v.load) { const L = v.load.e; v.load = null; if (L) L.carriedBy = null; v.sfx('clang', { pitch: 1.2 }); return; }
      let best = null, bd = 1e9;
      for (const e of ctx.world?.entitiesInRadius?.(v.pos, 8, (e) => e !== v && (e.isProp || (e.isClassVehicle && !e.ridden && e.mass <= (v.has('standon') ? 2 : 6))) && e.pos.y < v.pos.y - 0.5) || []) { const d = Math.hypot(e.pos.x - v.pos.x, e.pos.z - v.pos.z); if (d < 3.5 && d < bd) { bd = d; best = e; } }
      if (!best) { v.sfx('empty'); ctx.game?.toast?.('Hover right over something to hook it'); return; }
      v.load = { e: best, len: Math.max(2.5, Math.min(6, v.pos.y - best.pos.y)) }; best.carriedBy = v; v.sfx('clang', { pitch: 1.6 }); v.fx('ring', best.pos.clone().setY(best.pos.y + 0.5), { size: 1.5 }); return;
    }
    if (!v.has('chingun')) v.horn();
  },
  gauge(v) { if (v.has('pedal')) return { label: 'Stamina', value: v.stam, color: v.stam < 0.2 ? 0xff6a5a : 0x52d06a }; if (v.load) return { label: 'Load', value: 1, color: 0xffd23f }; return { label: 'Rotor', value: v.throttle, color: 0x8fb8ff }; },
  hints(v) { return [['jump', v.has('pedal') ? 'Tap to pedal up' : 'Rise'], ['crouch', 'Descend'], ['up', 'Tilt forward / back'], ['aim', 'Hold + steer: sideways'], ...(v.has('winch') ? [['attack', 'Winch hook / drop']] : v.has('chingun') ? [['attack', 'Chin gun']] : []), ['action', 'Get out']]; },
};
