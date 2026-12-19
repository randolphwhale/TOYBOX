// W3-01 class 3: Buggy and Truck. A real two-axle grip model (bicycle model: slip angles, saturating tyre forces, yaw inertia),
// so the car understeers when pushed, oversteers on the handbrake (Special) and drifts on loose surfaces. Four ray-cast wheels
// read the ground under each corner: the body pitches / rolls with the terrain and with weight transfer (squats on throttle,
// dives on brakes, leans out in corners); landings compress the springs (long travel soaks bigger drops). Tip it past its roll
// limit and it flips: it rights itself after 1.5 s (or press Trick). Clearance (stepHeight) and climb angle are real stats.
// Traits: soak (long travel, off-road penalty halved), crush (landing crushes small enemies; Trick toggles rear-wheel steer),
// rally (handbrake drifts on any surface), rocker (6 wheels: 1 m steps, 50 degree slopes), boiler (stoke with attack: speed comes
// from boiler pressure; horn whistle stuns), sweeper (rink buffer: polishes the ground behind it, brush sweeps props aside).
import { clamp, damp, approach, mx, mz, held, pressed, accelOf, setLocalVel, localVel, slopeOf } from '../common.js';

export default {
  id: 'buggy', label: 'Buggy / Truck', camera: { dist: 7.5, fov: 64 }, water: 'sink', crashSpeed: 26, soak: 18, degrade: 'top',
  body: { radius: 1.0, height: 1.3, step: 0.6, slope: 46 }, riderPose: 'sit', wheelR: 0.42,
  defaults: { top: 18, acc: 2.8, turn: 1.8, mass: 4, hull: 4 },
  surfaces: { sand: { speed: 0.85, grip: 1.2 }, mud: { speed: 0.75, grip: 1.3 }, grass: { speed: 0.95 } },
  // springs: each corner group (suspFL / FR / BL / BR, models.js) drops or tucks by its own ground offset relative to the body plane
  visual(v) {
    const N = (v._suspN ||= ['FL', 'FR', 'BL', 'BR'].map((k) => v.object3D.getObjectByName('susp' + k)));
    if (!N[0]) return; const avg = (v.susp[0] + v.susp[1] + v.susp[2] + v.susp[3]) / 4;
    for (let i = 0; i < 4; i++) if (N[i]) N[i].position.y = clamp(v.susp[i] - avg, -0.45, 0.45) - (v.comp || 0) * 0.5;
  },
  init(v) { v.vl = 0; v.r = 0; v.susp = [0, 0, 0, 0]; v.squat = 0; v.sway = 0; v.flipT = 0; v.flipped = false; v.rws = false; v.pressure = v.has('boiler') ? 0.4 : 1; v.handbrake = false; v.comp = 0; },
  reset(v) { v.vl = 0; v.r = 0; v.flipped = false; v.flipT = 0; },
  step(v, inp, env, dt, live) {
    const S = v.S, b = v.body, x = mx(inp), z = mz(inp), sid = env.surface(), surf = env.grip(sid), A = accelOf(S);
    const offK = v.has('soak') && sid !== 'road' ? 0.5 : 1, loose = sid === 'sand' || sid === 'mud' || sid === 'grass' || sid === 'snow';
    const top = S.top * (1 - (1 - surf.speed) * offK) * (v.boostT > 0 ? 1.25 : 1) * (v.has('boiler') ? 0.35 + 0.65 * v.pressure : 1);
    v.steer = damp(v.steer, x, 0.08, dt);
    let [vf, vl] = localVel(b.vel, v.yaw); vl = v.vl;
    v.handbrake = held(inp, 'crouch');
    if (v.flipped) { // upside down: wheels spin in the air
      v.flipT += dt; vf *= Math.exp(-3 * dt); v.r *= Math.exp(-4 * dt); v.vl *= Math.exp(-4 * dt);
      if (v.flipT > 1.5 || (live && pressed(inp, 'trick'))) { v.flipped = false; v.flipT = 0; b.vel.y = 6; v.sfx('spring'); v.fx('dust', null, { count: 8 }); }
    } else if (b.grounded) {
      // drive / brake / reverse
      if (z > 0.1) vf = vf < -0.5 ? approach(vf, 0, A * 2.6 * dt) : approach(vf, top * z, A * (1 - Math.max(0, vf) / Math.max(1, top) * 0.4) * dt);
      else if (z < -0.1) vf = vf > 0.5 ? approach(vf, 0, A * 2.8 * dt) : approach(vf, -top * 0.4, A * 0.7 * dt);
      else vf = approach(vf, 0, A * 0.3 * surf.drag * dt);
      if (v.handbrake) vf = approach(vf, 0, A * 0.6 * dt);
      const sp = Math.abs(vf), L = v.body.radius * 1.6, a = L * 0.5, bb = L * 0.5;
      const dMax = 0.55 * clamp(S.turn / 1.8, 0.4, 1.5) / (1 + sp / 22);
      const dL = -x * dMax, dR = v.rws ? x * dMax * 0.8 : 0; // left-positive steering angles (rear-wheel steer counter-steers)
      if (sp < 2.5 || vf < 0) { v.vl = damp(v.vl, 0, 0.1, dt); v.r = vf * Math.tan(dL - dR) / L; }
      else {
        const mu = env.g * surf.grip * (v.has('rally') ? 0.82 : 1) * (loose && !v.has('rally') ? 0.9 : 1), Nf = 0.5 * mu, Nr = 0.5 * mu * (v.handbrake ? (v.has('rally') ? 0.22 : 0.32) : 1);
        const C = 14 * mu, vv = Math.max(sp, 4) * Math.sign(vf || 1);
        // substeps for the stiff lateral dynamics
        const n = 3, h = dt / n;
        for (let i = 0; i < n; i++) {
          const af = Math.atan2(v.vl + a * v.r, Math.abs(vv)) * Math.sign(vv) - dL, ar = Math.atan2(v.vl - bb * v.r, Math.abs(vv)) * Math.sign(vv) - dR;
          const Ff = clamp(-C * af, -Nf, Nf), Fr = clamp(-C * ar, -Nr, Nr);
          const dvl = Ff * Math.cos(dL) + Fr - vf * v.r, dr = (a * Ff * Math.cos(dL) - bb * Fr) / ((a * a + bb * bb) * 0.55);
          v.vl += dvl * h; v.r += dr * h;
        }
        v.r = clamp(v.r, -4, 4); v.vl = clamp(v.vl, -top, top);
        if (v.handbrake && Math.abs(v.vl) > 3 && Math.random() < dt * 20) v.fx('dust', v.pt((Math.random() < 0.5 ? -1 : 1) * 0.8, 0.05, -0.9), { count: 1 });
        if (Math.abs(v.vl) > 4 && v.ridden && (v._skidT = (v._skidT ?? 0) - dt) <= 0) { v._skidT = 0.25; v.sfx('kick', { pitch: 0.4, volume: 0.25 }); }
      }
      // rollover: steep side slope or a violent slide tips it
      const sl = slopeOf(b.groundNormal, v.yaw);
      if (Math.abs(sl.side) > (v.has('rocker') ? 0.82 : 0.72)) { v.flipped = true; v.flipT = 0; v.sfx('break', { volume: 0.5 }); b.vel.y = 5; }
    } else { v.r *= Math.exp(-0.6 * dt); }
    v.yaw += v.r * dt;
    setLocalVel(b.vel, v.yaw, vf, v.vl);
    b.vel.y -= env.g * dt;
    const dvf = (vf - v.speed) / Math.max(dt, 1e-3); v.speed = vf; v.throttle = z;
    // boiler pressure decays; stoke with attack
    if (v.has('boiler')) v.pressure = Math.max(0.15, v.pressure - dt * 0.035);
    // suspension visuals: each corner's ground height -> wheel drop, body pitch / roll (+ weight transfer)
    const W = v.body.radius * 0.75, Lh = v.body.radius * 0.8, travel = v.has('soak') ? 0.6 : 0.3;
    let fy = 0, ry = 0, ly = 0, rgt = 0;
    const corners = [[W, Lh], [-W, Lh], [W, -Lh], [-W, -Lh]];
    for (let i = 0; i < 4; i++) {
      const [cx, cz] = corners[i]; const c = Math.cos(v.yaw), s = Math.sin(v.yaw);
      const wx = v.pos.x + cx * c + cz * s, wz = v.pos.z - cx * s + cz * c;
      const gr = b.grounded ? env.ground(wx, wz, v.pos.y + travel + 0.4, travel * 2 + 0.6) : null;
      const drop = gr ? clamp(gr.y - v.pos.y, -travel, travel) : -travel;
      v.susp[i] = damp(v.susp[i], drop, 0.05, dt);
      if (i < 2) fy += v.susp[i]; else ry += v.susp[i]; if (i % 2 === 0) ly += v.susp[i]; else rgt += v.susp[i];
    }
    v.comp = damp(v.comp, 0, 0.12, dt);
    v.squat = damp(v.squat, clamp(-dvf * 0.006, -0.12, 0.12), 0.12, dt);
    v.sway = damp(v.sway, clamp(-vf * v.r * 0.012, -0.18, 0.18), 0.12, dt);
    const pitchT = b.grounded ? Math.atan2((ry - fy) / 2, Lh * 2) + v.squat : damp(v.pitch, 0.08, 0.5, dt) - 0;
    const rollT = v.flipped ? Math.PI : b.grounded ? Math.atan2((ly - rgt) / 2, W * 2) * -1 + v.sway : v.roll * 0.98;
    v.pitch = damp(v.pitch, pitchT, 0.07, dt); v.roll = damp(v.roll, rollT, v.flipped ? 0.15 : 0.07, dt);
    v.visLift = v.comp;
    v.engine(dt, (v.has('boiler') ? 0.45 : 0.55) + Math.abs(vf) / Math.max(1, S.top) * 0.7, 0.3);
    if (v.has('sweeper') && Math.abs(vf) > 1 && Math.random() < dt * 14) v.fx('sparkle', v.pt((Math.random() - 0.5) * 1.6, 0.05, -1.2), { count: 1, color: 0xdff6ff });
  },
  onLand(v, ls) {
    v.comp = -clamp(ls * 0.02, 0, v.has('soak') ? 0.45 : 0.25);
    if (v.has('crush') && ls > 7) { // monster truck landing crush
      const ctx = v.ctx; for (const e of ctx.world?.entitiesInRadius?.(v.pos, 3.2, (e) => e.isEnemy && !e.dead && !e.dying && !e.isBoss) || []) { try { e.onHit?.({ kind: 'crush', damage: 3, from: ctx.player }, ctx); } catch (er) {} }
      v.fx('ring', v.pt(0, 0.2, 0), { size: 4 }); ctx.camera?.shake?.(0.4, 220); v._stunt('crush', 5);
    }
  },
  onWall(v, wn, impact) { if (impact > 4) { v.speed *= -0.25; v.r *= 0.3; v.vl *= 0.3; } },
  trick(v) { if (v.has('crush') && v.body.grounded && !v.flipped) { v.rws = !v.rws; v.ctx.game?.toast?.(v.rws ? 'Rear-wheel steer ON' : 'Rear-wheel steer off'); v.sfx('switch'); } },
  verb(v, ctx) {
    if (v.has('boiler')) { v.pressure = Math.min(1, v.pressure + 0.16); v.sfx('fire', { pitch: 0.7, volume: 0.5 }); v.fx('smoke', v.pt(0, v.body.height + 0.4, 0.4), { count: 4, size: 0.8 }); return; }
    if (v.has('sweeper')) {
      try { ctx.combat?.meleeArc?.(v.pt(0, 0.3, 0), v.yaw, { range: v.body.radius + 1.8, arcDeg: 360, height: 1.5, hit: { kind: 'blunt', damage: 1, knock: 12, from: ctx.player }, owner: v }); } catch (e) {}
      for (const e of ctx.world?.entitiesInRadius?.(v.pos, 3.2, (e) => e.isProp && !e.carriedBy) || []) { const dx = e.pos.x - v.pos.x, dz = e.pos.z - v.pos.z, d = Math.hypot(dx, dz) || 1; if (e.body?.vel) { e.body.vel.x += dx / d * 9; e.body.vel.z += dz / d * 9; e.body.vel.y += 3; } }
      v.sfx('whoosh', { pitch: 0.8 }); v.fx('sparkle', v.pt(0, 0.3, 0), { count: 16, color: 0xdff6ff }); return;
    }
    v.horn();
  },
  gauge(v) { if (v.has('boiler')) return { label: 'Boiler', value: v.pressure, color: v.pressure > 0.8 ? 0xff7a2e : 0xffd23f }; if (v.flipped) return { label: 'Flipped!', value: Math.min(1, v.flipT / 1.5), color: 0xff6a5a, warn: true }; if (v.rws) return { label: 'Rear steer', value: 1, color: 0x8fb8ff }; return null; },
  hints(v) { return [['crouch', 'Handbrake'], ['attack', v.has('boiler') ? 'Stoke the boiler' : v.has('sweeper') ? 'Brush sweep' : 'Horn'], ...(v.has('crush') ? [['trick', 'Rear-wheel steer']] : [['trick', 'Flip back over']]), ['action', 'Get out']]; },
};
