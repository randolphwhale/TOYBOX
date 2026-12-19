// W3-01 class 1: Drift Kart (mech_vehicles.md section 3, model from kart.md section 3). Open-world kart; the kart kit reuses step()
// through vehicles/index.js makeClassState('kart', stats) (pure: reads v.S / v.body / v.yaw / v.speed, writes velocity + visuals).
// Hop (jump) and hold jump while steering = drift; drift charge fills three mini-turbo tiers (blue 0.7 s, orange 1.4 s, purple
// "Blaze" 2.3 s; steering into the drift charges faster); releasing jump fires the boost. Slipstream behind another vehicle
// for 1.2 s = a free boost. Trick in the air, then land = landing boost. Ice and mud change grip / drag (surface table).
// Traits: blaze (tiers charge 15 % faster), kite (unfolds a kite on any jump: hold jump to float down), bumper (no drift, elastic
// 2x bumps, spins on the spot), floats (bathtub: rides water at 60 %, longest mini-turbos), treats (attack drops a treat for followers).
import { clamp, damp, approach, mx, mz, held, pressed, accelOf, setLocalVel, localVel, groundTilt } from '../common.js';

const TIERS = [0.7, 1.4, 2.3], BOOST = [0, 0.55, 0.95, 1.45], TIER_COL = [0xffffff, 0x4d8dff, 0xff7a2e, 0xc85bff];
export default {
  id: 'kart', label: 'Drift Kart', camera: { dist: 6.5, fov: 66 }, water: 'sink', crashSpeed: 30, soak: 20, degrade: 'top',
  body: { radius: 0.85, height: 1.0, step: 0.45, slope: 46 }, riderPose: 'sit', wheelR: 0.3,
  defaults: { top: 20, acc: 3.2, turn: 1.9, mass: 5, hull: 4 },
  surfaces: { ice: { grip: 1.2 }, mud: { speed: 0.7 }, sand: { speed: 0.8 } },
  init(v) { v.drift = 0; v.charge = 0; v.slip = 0; v.hopT = 0; v.draft = 0; v.trickT = 0; v.trickLand = false; v.treats = 0; },
  reset(v) { v.drift = 0; v.charge = 0; v.slip = 0; },
  step(v, inp, env, dt, live) {
    const S = v.S, b = v.body, g = b.grounded || v.wet, x = mx(inp), z = mz(inp), bumper = v.has('bumper');
    const sid = env.surface(), surf = env.grip(sid);
    v.steer = damp(v.steer, x, 0.06, dt);
    const boosting = v.boostT > 0, top = S.top * surf.speed * (v.wet ? 0.6 : 1) * (boosting ? 1.3 * S.boost : 1), A = accelOf(S);
    if (z > 0.1) v.speed = approach(v.speed, top * z, (v.speed < 0 ? A * 2.5 : A) * dt);
    else if (z < -0.1) v.speed = approach(v.speed, -top * 0.35, (v.speed > 0 ? A * 2.4 : A * 0.8) * dt);
    else v.speed = approach(v.speed, 0, A * 0.35 * surf.drag * dt);
    if (boosting && z >= 0) v.speed = Math.max(v.speed, top * 0.98);
    v.throttle = z;
    // hop + drift
    if (v.hopT > 0) v.hopT -= dt;
    if (live && pressed(inp, 'jump') && g && !bumper) { b.vel.y = 5.5; b.grounded = false; v.hopT = 0.35; v.sfx('jump', { pitch: 0.7, volume: 0.45 }); }
    const wantDrift = !bumper && held(inp, 'jump') && Math.abs(x) > 0.3 && v.speed > S.top * 0.4;
    if (wantDrift && !v.drift && (b.grounded || v.hopT > 0)) { v.drift = Math.sign(x); v.charge = 0; }
    if (v.drift && (!held(inp, 'jump') || v.speed < S.top * 0.28)) {
      const k = v.has('blaze') ? 0.85 : 1, tier = v.charge >= TIERS[2] * k ? 3 : v.charge >= TIERS[1] * k ? 2 : v.charge >= TIERS[0] * k ? 1 : 0;
      if (tier) { v.boostT = Math.max(v.boostT, BOOST[tier] * (v.has('floats') ? 1.25 : 1)); v.sfx('whoosh', { pitch: 1 + tier * 0.15 }); v.fx('fire', v.pt(0, 0.4, -1.3), { count: 6 + tier * 4, color: TIER_COL[tier] }); if (v.ridden) env.ctx.camera?.shake?.(0.1 + tier * 0.05, 140); v._stunt?.('drift', tier * 5); }
      v.drift = 0; v.charge = 0;
    }
    let turn;
    if (v.drift) {
      const into = x * v.drift; // +1 = steering into the drift
      v.charge += dt * (b.grounded ? 1 : 0.4) * (1 + Math.max(0, into) * 0.6);
      turn = v.drift * S.turn * (0.78 + 0.5 * into);
      v.slip = damp(v.slip, v.drift * v.speed * 0.3, 0.15, dt);
      const tier = v.charge >= TIERS[2] ? 3 : v.charge >= TIERS[1] ? 2 : v.charge >= TIERS[0] ? 1 : 0;
      if (Math.random() < dt * 30) for (const sx of [-1, 1]) v.fx('sparkle', v.pt(sx * 0.8, 0.1, -0.85), { count: 1, color: TIER_COL[tier], speed: 3 });
    } else {
      turn = x * S.turn * clamp(Math.abs(v.speed) / 5, 0, 1) * Math.sign(v.speed || 1);
      if (bumper && Math.abs(v.speed) < 2.5) turn = x * S.turn * 1.6; // dodgem: spin on the spot
      // lateral grip: on ice the slide lingers (low grip = long time constant)
      v.slip = damp(v.slip, 0, 0.08 / Math.max(0.1, surf.grip), dt);
    }
    v.yaw -= turn * dt * (b.grounded ? 1 : 0.55);
    setLocalVel(b.vel, v.yaw, v.speed, v.slip);
    // gravity (kite: hold jump while falling = float)
    const kite = v.has('kite') && !b.grounded && held(inp, 'jump') && b.vel.y < 0 && !v.drift;
    b.vel.y -= env.g * (kite ? 0.18 : 1) * dt; if (kite) b.vel.y = Math.max(b.vel.y, -2.6);
    v.kiteOpen = kite;
    // slipstream: tucked behind another moving vehicle
    if (live && v.speed > S.top * 0.5) {
      let behind = false;
      for (const o of env.near(9, (e) => e !== v && e.isClassVehicle && Math.abs(e.speed) > 6)) {
        const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z, d = Math.hypot(dx, dz); if (d < 1.5) continue;
        if ((dx * Math.sin(v.yaw) + dz * Math.cos(v.yaw)) / d > 0.94) { behind = true; break; }
      }
      v.draft = behind ? v.draft + dt : Math.max(0, v.draft - dt * 2);
      if (v.draft > 1.2) { v.draft = 0; v.boostT = Math.max(v.boostT, 0.7); v.sfx('whoosh', { pitch: 1.4 }); }
    }
    // tricks
    if (v.trickT > 0) v.trickT -= dt;
    // wet (bathtub floats, others sink through the base water phase)
    groundTilt(v, dt, 0.08, 0, v.drift ? v.drift * 0.12 : x * 0.05 * Math.abs(v.speed) / Math.max(1, S.top));
    v.visYaw = damp(v.visYaw, v.drift ? -v.drift * 0.38 : 0, 0.1, dt);
    if (v.trickT > 0) v.visYaw = -(1 - v.trickT / 0.45) * Math.PI * 2;
    if (b.grounded && Math.abs(v.speed) > 10 && Math.random() < dt * 8) v.fx('dust', v.pt(0, 0.05, -1.1), { count: 1 });
    v.engine(dt, 0.6 + Math.abs(v.speed) / Math.max(1, S.top) * 0.8);
  },
  trick(v) { if (!v.body.grounded && v.trickT <= 0 && v.airT > 0.12) { v.trickT = 0.45; v.trickLand = true; v.sfx('whoosh', { pitch: 1.3 }); v._stunt('trick', 5); } },
  onLand(v, ls) { if (v.trickLand) { v.trickLand = false; if (v.trickT <= 0.05) { v.boostT = Math.max(v.boostT, 0.6); v.sfx('whoosh', { pitch: 1.2 }); } } },
  onWall(v, wn, impact) { if (impact > 4) { v.speed = -v.speed * (v.has('bumper') ? 0.85 : 0.3); v.drift = 0; } else v.speed *= 0.97; },
  verb(v, ctx) {
    if (v.has('treats')) { // the van's rear door: a treat for whoever follows (coins; 12 per ride)
      if ((v._treatCd ?? 0) > v.t || v.treats >= 12) { v.sfx('empty'); return; } v._treatCd = v.t + 1.2; v.treats++;
      const p = v.pt(0, 0.6, -1.8); try { ctx.spawn?.('coin', { pos: [p.x, p.y, p.z] }); } catch (e) {}
      v.sfx('coin', { pitch: 1.3 }); v.horn(); return;
    }
    if (!v.body.grounded) { this.trick(v); return; }
    // bumper bash: a short shove in front
    try { ctx.combat?.meleeArc?.(v.pt(0, 0.4, 0.8), v.yaw, { range: v.body.radius + 1.4, arcDeg: 90, height: 1.4, hit: { kind: 'blunt', damage: 1, knock: 10, from: ctx.player }, owner: v }); } catch (e) {}
    v.sfx('bounce', { pitch: 0.8 }); v.fx('star', v.pt(0, 0.6, 1.3), { count: 5 });
  },
  gauge(v) { const t = v.charge, tier = t >= TIERS[2] ? 3 : t >= TIERS[1] ? 2 : t >= TIERS[0] ? 1 : 0; return v.drift ? { label: ['Drift', 'Spark', 'Flare', 'Blaze'][tier], value: Math.min(1, t / TIERS[2]), color: TIER_COL[tier], tier } : v.boostT > 0 ? { label: 'Turbo', value: Math.min(1, v.boostT / 1.45), color: 0xff7a2e } : null; },
  hints(v) { return v.has('bumper') ? [['up', 'Go'], ['attack', 'Bash'], ['action', 'Get out']] : [['jump', 'Hop / hold + steer to drift'], ['trick', 'Trick in the air'], ['attack', v.has('treats') ? 'Drop a treat' : 'Bash'], ['action', 'Get out']]; },
};
