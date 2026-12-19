// W3-01 class 4: Hover. Four hover springs over ground AND water; almost no friction, so the velocity keeps drifting after the nose
// turns (you aim the thrust, not the motion). Strafe: hold Aim and steer for sideways thrust. Special = twin air-brakes (hard stop,
// pivot turns). No grip on slopes: it slides downhill. Trick = boost on a heat gauge (overheat locks it until it cools).
// Traits: hopper (2.5 m hop, carves), airbrake (hoverbike: air-brake drift keeps speed), skis (full grip on snow and ice, drags on
// rock), sail (no engine: thrust from the wind angle, throttle trims the sail), maglev (grips like glue, never slides on slopes),
// saucer (jump / Special raise and lower the hover height up to 6 m; attack = tractor beam lifts props and small enemies).
import { clamp, damp, approach, mx, mz, held, pressed, accelOf, localVel, setLocalVel, slopeOf } from '../common.js';

export default {
  id: 'hover', label: 'Hover', camera: { dist: 7, fov: 66 }, water: 'float', crashSpeed: 26, soak: 22, degrade: 'turn', keepVy: true,
  body: { radius: 0.8, height: 0.8, step: 0.55, slope: 60 }, riderPose: 'stand',
  defaults: { top: 18, acc: 2.2, turn: 2.4, mass: 3, hull: 4, hover: 0.55, hop: 1.4 },
  init(v) { v.hv = v.S.hover ?? 0.55; v.heat = 0; v.overheat = false; v.support = false; v.beam = null; },
  step(v, inp, env, dt, live) {
    v.waterHandled = true;
    const S = v.S, b = v.body, x = mx(inp), z = mz(inp), A = accelOf(S);
    const strafe = held(inp, 'aim'), brake = held(inp, 'crouch') && !v.has('saucer');
    // support: highest of ground / water within reach
    const gr = env.ground(v.pos.x, v.pos.z, v.pos.y + 0.6, 4.5 + v.hv), w = env.water(v.pos, 1.2);
    let sy = gr ? gr.y : -Infinity, onWater = false; if (w && w.surfaceY > sy) { sy = w.surfaceY; onWater = true; }
    const gap = v.pos.y - sy; v.support = Number.isFinite(sy) && gap < v.hv + 1.4 && gap > -1.5; v.wet = onWater && v.support;
    const sid = onWater ? 'water' : gr ? env.surface({ grounded: true, groundCollider: gr.collider }) : 'air';
    // heat
    v.heat = Math.max(0, v.heat - dt * 0.22); if (v.overheat && v.heat < 0.35) v.overheat = false;
    // yaw / strafe
    const yr = strafe ? 0 : -x * S.turn * (brake ? 1.7 : 1) * clamp(0.5 + Math.abs(v.speed) / 10, 0.5, 1.2);
    v.yawRate = damp(v.yawRate, yr, 0.07, dt); v.yaw += v.yawRate * dt;
    const c = Math.cos(v.yaw), s = Math.sin(v.yaw);
    // thrust
    let thrust = z > 0 ? A * z : z < 0 ? A * 0.6 * z : 0;
    if (v.has('sail')) { const wd = env.wind(v.pos.y), ws = Math.hypot(wd.x, wd.z) || 1, cosA = (wd.x * s + wd.z * c) / ws; thrust = (Math.max(0, cosA) * 0.8 + Math.max(0, 1 - Math.abs(cosA)) * 0.9) * ws * 0.9 * (live ? Math.max(0.15, (z + 1) / 2) : 0); }
    const top = S.top * (v.boostT > 0 ? 1.4 * S.boost : 1);
    b.vel.x += (s * thrust + (strafe ? -x * c * A * 0.85 : 0)) * dt; b.vel.z += (c * thrust - (strafe ? -x * s * A * 0.85 : 0)) * dt;
    if (v.boostT > 0) { b.vel.x += s * A * 1.2 * dt; b.vel.z += c * A * 1.2 * dt; }
    // drag: low (terminal = top at full thrust); air-brakes bite hard; surface grip for skis / maglev
    let k = A / Math.max(4, top);
    if (brake) k += v.has('airbrake') ? 1.1 : 3.2;
    b.vel.x *= Math.exp(-k * dt); b.vel.z *= Math.exp(-k * dt);
    let [vf, vl] = localVel(b.vel, v.yaw);
    const skiGrip = v.has('skis') ? (sid === 'snow' || sid === 'ice' ? 6 : 0) : 0, glue = v.has('maglev') ? 5 : 0;
    const latK = (v.has('airbrake') && brake ? 0.2 : 0.45) + skiGrip + glue;
    vl *= Math.exp(-latK * dt);
    if (v.has('skis') && (sid === 'road' || sid === 'grass' || sid === 'wood' || sid === 'metal')) vf *= Math.exp(-1.2 * dt);
    setLocalVel(b.vel, v.yaw, vf, vl); v.speed = vf; v.throttle = z;
    // slopes: slide downhill (maglev sticks)
    if (gr && v.support && !onWater && !v.has('maglev') && (live || Math.hypot(b.vel.x, b.vel.z) > 1.5)) { const n = gr.normal; b.vel.x += n.x * env.g * 0.55 * dt; b.vel.z += n.z * env.g * 0.55 * dt; }
    // height (saucer: adjustable)
    if (v.has('saucer') && live) { if (held(inp, 'jump')) v.hv = Math.min(6, v.hv + dt * 3); if (held(inp, 'crouch')) v.hv = Math.max(0.5, v.hv - dt * 3); }
    b.vel.y -= env.g * dt;
    if (v.support && !(v.hopT > 0)) {
      const target = sy + v.hv + Math.sin(v.t * 3) * 0.04;
      b.vel.y += ((target - v.pos.y) * 120 - b.vel.y * 15) * dt + env.g * dt * 0.92;
      if (v.pos.y < sy + 0.12) { v.pos.y = sy + 0.12; if (b.vel.y < 0) b.vel.y = 0; }
      if (live && pressed(inp, 'jump') && !v.has('saucer')) { b.vel.y = Math.sqrt(2 * env.g * (S.hop ?? 1.4)); v.hopT = 0.35; v.sfx('jump', { pitch: 1.2 }); v.fx(onWater ? 'splash' : 'dust', v.pos.clone(), { count: 8 }); }
      if (onWater && Math.abs(vf) > 3 && Math.random() < dt * 14) v.fx('splash', v.pt(0, -0.3, -0.9), { count: 2, speed: 2 });
      if (!onWater && Math.random() < dt * 8) v.fx('sparkle', v.pt((Math.random() - 0.5) * 0.6, -v.hv * 0.5, (Math.random() - 0.5) * 1.2), { count: 1, color: 0x66e0ff, speed: 1 });
    }
    if (v.hopT > 0) v.hopT -= dt;
    // visuals: bank into yaw, pitch with thrust, lean with strafe
    v.roll = damp(v.roll, clamp(-v.yawRate * 0.18 + (strafe ? x * 0.25 : 0), -0.5, 0.5), 0.12, dt);
    v.pitch = damp(v.pitch, (gr && v.support && !onWater ? Math.atan2(-slopeOf(gr.normal, v.yaw).along, gr.normal.y) : 0) - z * 0.08, 0.1, dt);
    v.engine(dt, 1.1 + Math.abs(vf) / Math.max(1, S.top) * 0.8, 0.22);
    // tractor beam (saucer): hold attack
    if (v.has('saucer') && held(inp, 'attack') && live) {
      for (const e of env.near(Math.max(4, v.hv + 3), (e) => (e.isProp || (e.isEnemy && !e.isBoss && !e.heavy && !e.dead)) && e.body?.vel && e.pos.y < v.pos.y)) {
        const dx = v.pos.x - e.pos.x, dz = v.pos.z - e.pos.z; if (Math.hypot(dx, dz) > 2.6) continue;
        e.body.vel.x = dx * 3; e.body.vel.z = dz * 3; e.body.vel.y = Math.max(e.body.vel.y, (v.pos.y - 1 - e.pos.y) * 3); e.body.grounded = false; if ('knockT' in e) e.knockT = 0.3;
      }
      if (Math.random() < dt * 20) v.fx('sparkle', v.pt((Math.random() - 0.5) * 1.6, -Math.random() * v.hv, (Math.random() - 0.5) * 1.6), { count: 1, color: 0x9dff7a });
    }
  },
  trick(v) {
    if (v.has('saucer') || v.has('sail')) return;
    if (v.overheat) { v.sfx('empty'); return; }
    v.boostT = 0.8; v.heat += 0.42; v.sfx('thrust', { pitch: 1.2 }); v.fx('ring', v.pt(0, 0.3, -1), { size: 1.4, color: 0x8ff6ff });
    if (v.heat >= 1) { v.overheat = true; v.heat = 1; v.ctx.game?.toast?.('Overheated! Let it cool'); v.sfx('break', { volume: 0.4 }); }
  },
  verb(v) { v.horn(); },
  gauge(v) { if (v.has('saucer')) return { label: 'Height', value: v.hv / 6, color: 0x9dff7a }; if (v.has('sail')) return { label: 'Wind', value: 0.5, color: 0x8fd8ff }; return { label: v.overheat ? 'Overheat!' : 'Heat', value: v.heat, color: v.overheat ? 0xff4a3a : v.heat > 0.6 ? 0xff9a3a : 0x8ff6ff, warn: v.overheat }; },
  hints(v) { return v.has('saucer') ? [['jump', 'Rise'], ['crouch', 'Sink'], ['attack', 'Hold: tractor beam'], ['aim', 'Hold + steer: strafe'], ['action', 'Get off']] : [['jump', 'Hop'], ['aim', 'Hold + steer: strafe'], ['crouch', 'Air-brake'], ['trick', 'Boost'], ['action', 'Get off']]; },
};
