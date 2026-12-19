// W3-01 class 5: Boat / jet-ski. Buoyancy sampled at four hull points (bow, stern, port, starboard) on ANY water shape (pools, blobs,
// tubes, moving bodies, currents): the hull heaves, pitches and rolls with the surface. Rudder authority grows with speed (a slow
// boat barely turns); above 60 % speed the hull planes (drag falls, bow lifts). The hull skids sideways in turns. Currents and
// moving water carry it; the wake shoves floating props. Beached it can only shuffle (1.5 m/s) back to the water.
// Traits: tow (motorboat), wakejump (jet-ski: hop off the water with jump, trick spins, hold Special to porpoise under low
// obstacles), oars (rowboat: auto strokes while throttling; press jump on the beat for a power stroke; silent), sail (sloop: wind
// and trim, cannot sail into the wind; attack = broadside cannons), shallows (airboat: crosses mud, shallows and short land
// strips at 60 %), steamer (paddle steamer: huge inertia).
import { clamp, damp, approach, mx, mz, held, pressed, accelOf, localVel, setLocalVel } from '../common.js';
import * as THREE from 'three';
const _p = new THREE.Vector3();

export default {
  id: 'boat', label: 'Boat', camera: { dist: 8, fov: 62 }, water: 'float', crashSpeed: 18, soak: 14, degrade: 'top', keepVy: true,
  body: { radius: 1.0, height: 0.9, step: 0.15, slope: 30 }, riderPose: 'sit',
  defaults: { top: 12, acc: 3, turn: 1.2, mass: 5, hull: 5, draft: 0.25 },
  init(v) { v.vl = 0; v.planing = false; v.strokeT = 0; v.beat = 0; v.porpT = 0; v.spinT = 0; v.cannonCd = 0; v.surf = [0, 0, 0, 0]; v.onWater = false; },
  step(v, inp, env, dt, live) {
    v.waterHandled = true;
    const S = v.S, b = v.body, x = mx(inp), z = mz(inp), A = accelOf(S), L = v.body.radius * 1.1, Wd = v.body.radius * 0.6;
    // sample the four hull points
    const c = Math.cos(v.yaw), s = Math.sin(v.yaw), pts = [[0, L], [0, -L], [Wd, 0], [-Wd, 0]];
    let n = 0, sum = 0, wHere = null;
    for (let i = 0; i < 4; i++) {
      _p.set(v.pos.x + pts[i][0] * c + pts[i][1] * s, v.pos.y + 0.3, v.pos.z - pts[i][0] * s + pts[i][1] * c);
      const w = env.water(_p, 1.2); v.surf[i] = w ? w.surfaceY : NaN; if (w) { n++; sum += w.surfaceY; if (!wHere) wHere = w; }
    }
    const centre = env.water(_p.set(v.pos.x, v.pos.y + 0.3, v.pos.z), 1.4) || wHere;
    v.onWater = !!centre; v.wet = v.onWater;
    let [vf, vl] = localVel(b.vel, v.yaw);
    if (v.onWater) {
      const surfY = n ? sum / n : centre.surfaceY;
      // thrust: oars (strokes), sail (wind) or engine
      let thrust = 0;
      if (v.has('oars')) {
        v.strokeT -= dt; v.beat = Math.max(0, v.beat - dt);
        if (z > 0.1 && v.strokeT <= 0) { v.strokeT = 0.9; v.beat = 0.22; vf += 2.2; v.sfx('splash', { volume: 0.3, pitch: 1.3 }); v.fx('splash', v.pt(Wd + 0.3, 0, 0), { count: 3 }); v.fx('splash', v.pt(-Wd - 0.3, 0, 0), { count: 3 }); }
        if (live && pressed(inp, 'jump')) { if (v.beat > 0) { vf += 2.6; v.sfx('coin', { pitch: 1.5, volume: 0.4 }); v._stunt('stroke', 1); } else v.strokeT += 0.25; }
        if (z < -0.1) vf = approach(vf, -2, 3 * dt);
      } else if (v.has('sail')) {
        const wd = env.wind(v.pos.y), ws = Math.hypot(wd.x, wd.z) || 1, cosA = (wd.x * s + wd.z * c) / ws; // 1 = wind from behind
        v.sailPow = cosA < -0.75 ? 0 : clamp(0.35 + cosA * 0.45 + (1 - Math.abs(cosA)) * 0.35, 0, 1); // in irons when beating straight upwind
        thrust = live ? A * v.sailPow * clamp((z + 1) / 2 + 0.2, 0.2, 1) * clamp(ws / 4, 0.5, 1.6) : 0; // sails furled at anchor
      } else thrust = z > 0 ? A * z : z < 0 ? A * 0.45 * z : 0;
      v.planing = vf > S.top * 0.6 && !v.has('steamer') && !v.has('oars');
      const kd = A / Math.max(2, S.top) * (v.planing ? 0.8 : 1.15) * (v.has('oars') ? 1.6 : 1);
      vf += (thrust - kd * vf) * dt;
      // rudder: authority grows with speed
      const auth = clamp(Math.abs(vf) / Math.max(2, S.top * 0.4), v.has('oars') ? 0.5 : 0.12, 1);
      v.yawRate = damp(v.yawRate, -x * S.turn * auth * Math.sign(vf || 1), v.has('steamer') ? 0.6 : 0.15, dt);
      // sideways skid
      vl *= Math.exp(-(v.has('shallows') ? 0.9 : 2.4) * dt);
      setLocalVel(b.vel, v.yaw, vf, vl);
      // currents / moving water carry the hull
      const cur = centre.current || centre.vel; if (cur) { b.vel.x += (cur.x || 0) * dt * 1.5; b.vel.z += (cur.z || 0) * dt * 1.5; }
      // heave toward the waterline (planing lifts, porpoise dives)
      if (v.porpT > 0) v.porpT -= dt;
      const draft = (S.draft ?? 0.25) + (v.porpT > 0 ? 1.1 : 0) - (v.planing ? 0.12 : 0);
      const target = surfY - draft;
      if (v.pos.y < target + 0.35 || v.porpT > 0) b.vel.y += ((target - v.pos.y) * 34 - b.vel.y * 7) * dt;
      else b.vel.y -= env.g * dt;
      if (live && pressed(inp, 'jump') && v.has('wakejump') && v.pos.y < target + 0.4) { b.vel.y = 9; v.sfx('splash'); v.fx('splash', v.pos.clone(), { count: 10 }); }
      if (live && held(inp, 'crouch') && v.has('wakejump') && v.porpT <= 0 && (v.porpCd ?? 0) <= v.t) { v.porpT = 1.1; v.porpCd = v.t + 2.2; v.sfx('splash', { pitch: 0.7 }); }
      // hull attitude from the surface samples
      const bow = isNaN(v.surf[0]) ? surfY : v.surf[0], stern = isNaN(v.surf[1]) ? surfY : v.surf[1], port = isNaN(v.surf[2]) ? surfY : v.surf[2], stb = isNaN(v.surf[3]) ? surfY : v.surf[3];
      const pitchT = Math.atan2(stern - bow, 2 * L) - (v.planing ? 0.14 : 0) - clamp(vf / Math.max(1, S.top), 0, 1) * 0.06 + Math.sin(v.t * 1.7) * 0.025;
      const rollT = Math.atan2(port - stb, 2 * Wd) * -1 + clamp(-v.yawRate * vf * 0.02, -0.25, 0.25) + Math.sin(v.t * 1.3) * 0.03;
      v.pitch = damp(v.pitch, pitchT, 0.2, dt); v.roll = damp(v.roll, rollT, 0.2, dt);
      // wake: shove floating props behind
      if (Math.abs(vf) > 4) for (const e of env.near(4, (e) => e.isProp && e.body?.vel)) { const dx = e.pos.x - v.pos.x, dz = e.pos.z - v.pos.z, d = Math.hypot(dx, dz) || 1; e.body.vel.x += dx / d * 3 * dt * Math.abs(vf); e.body.vel.z += dz / d * 3 * dt * Math.abs(vf); }
      if (Math.abs(vf) > 2 && Math.random() < dt * 12) v.fx('splash', v.pt((Math.random() - 0.5) * Wd * 2, 0, -L - 0.2), { count: 2, speed: 2 });
      v.throttle = v.has('oars') ? (v.beat > 0 ? 1 : 0) : z;
    } else {
      // beached / in the air: shuffle at walking pace (airboat skims short land strips)
      const landTop = v.has('shallows') ? S.top * 0.6 : 1.5, grounded = b.grounded;
      if (grounded) { vf = approach(vf, landTop * z, (v.has('shallows') ? A : 6) * dt); vl *= Math.exp(-(v.has('shallows') ? 0.8 : 6) * dt); v.yawRate = damp(v.yawRate, -x * S.turn * 0.8, 0.15, dt); setLocalVel(b.vel, v.yaw, vf, vl); }
      b.vel.y -= env.g * dt;
      v.pitch = damp(v.pitch, 0, 0.3, dt); v.roll = damp(v.roll, 0, 0.3, dt);
      if (grounded && Math.abs(vf) > 0.5 && Math.random() < dt * 6) v.fx('dust', null, { count: 1 });
      v.throttle = z * 0.5;
    }
    v.yaw += v.yawRate * dt; v.speed = vf; v.steer = x;
    if (v.spinT > 0) { v.spinT -= dt; v.visYaw = -(1 - v.spinT / 0.5) * Math.PI * 2; } else v.visYaw = 0;
    if (!v.has('oars') && !v.has('sail')) v.engine(dt, 0.5 + Math.abs(vf) / Math.max(1, S.top) * 0.6, 0.28);
    if (v.cannonCd > 0) v.cannonCd -= dt;
  },
  trick(v) { if (v.has('wakejump') && !v.body.grounded && !v.onWater && v.spinT <= 0) { v.spinT = 0.5; v._stunt('spin', 8); v.sfx('whoosh', { pitch: 1.2 }); } },
  verb(v, ctx) {
    if (v.has('sail')) { // broadside: both sides, alternate muzzles
      if (v.cannonCd > 0) return; v.cannonCd = 1.4;
      const c = Math.cos(v.yaw), s = Math.sin(v.yaw);
      for (const side of [1, -1]) { const d = new THREE.Vector3(side * c, 0.12, -side * s); v.shoot('vh_cannonball', [side * 1.1, 1.0, 0.3], d, { converge: false }); v.shoot('vh_cannonball', [side * 1.1, 1.0, -0.6], d, { converge: false }); }
      v.sfx('explode', { volume: 0.6, pitch: 1.3 }); ctx.camera?.shake?.(0.25, 180); return;
    }
    v.horn();
  },
  gauge(v) { if (v.has('oars')) return { label: v.beat > 0 ? 'Stroke!' : 'Rhythm', value: v.beat > 0 ? 1 : clamp(1 - v.strokeT / 0.9, 0, 1), color: v.beat > 0 ? 0x52d06a : 0x8fb8ff }; if (v.has('sail')) return { label: (v.sailPow ?? 0) < 0.05 ? 'In irons!' : 'Sail', value: v.sailPow ?? 0, color: 0x8fd8ff, warn: (v.sailPow ?? 1) < 0.05 }; if (v.planing) return { label: 'Planing', value: 1, color: 0x52d06a }; return null; },
  hints(v) { return v.has('oars') ? [['up', 'Row'], ['jump', 'On the beat: power stroke'], ['action', 'Get out']] : v.has('sail') ? [['up', 'Trim the sail'], ['attack', 'Broadside'], ['action', 'Get out']] : v.has('wakejump') ? [['jump', 'Wave hop'], ['crouch', 'Porpoise under'], ['trick', 'Spin in the air'], ['action', 'Get off']] : [['up', 'Throttle'], ['attack', 'Horn'], ['action', 'Get out']]; },
};
