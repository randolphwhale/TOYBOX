// W3-01 class 11: Walker Mech. Twin-stick: the legs walk where the stick points (camera-relative, like the hero) and turn toward it
// at the mech's turn rate; the TORSO follows the camera. It steps over tall obstacles (step stat), never slides on slopes, shakes
// the ground with every footfall and stomps whatever it lands on. Jump = jump jets on a heat gauge (or a hop without jets).
// Attack = the arms: a punch that knocks enemies flying and breaks breakables. The cockpit protects the hero until the hull fails.
// Traits: fist (rocket fist: the punch flies), forklift (arms carry a crate / prop; attack picks up and drops), giant (wades deep
// water, combo punches, stomps), sideways (crab: fast only sideways, walks the sea floor when sunk with Special), sprinter (chicken
// walker: sprint; trick = long jump; chin gun on attack), spider (six legs: climbs 80 degree slopes and 2 m steps).
import * as THREE from 'three';
import { clamp, damp, approach, mx, mz, held, pressed, accelOf, wrapAngle, groundTilt } from '../common.js';
const _w = new THREE.Vector3();

export default {
  id: 'mech', label: 'Walker Mech', camera: { dist: 9, fov: 62 }, water: 'ford', crashSpeed: 40, soak: 30, degrade: 'turn',
  body: { radius: 1.2, height: 2.6, step: 1.2, slope: 62 }, riderPose: 'sit', protects: true,
  defaults: { top: 8, acc: 1.4, turn: 2.2, mass: 8, hull: 10, jets: 1.5, step: 1.2 },
  init(v) { v.torso = v.yaw; v.heat = 0; v.gaitPh = 0; v.gaitAmp = 0; v.stepCd = 0; v.carry = null; v.combo = 0; v.comboT = 0; v.punchT = 0; v.sinkFloor = false; v.fireCd = 0; },
  reset(v) { v.torso = v.yaw; v.carry = null; },
  step(v, inp, env, dt, live) {
    const S = v.S, b = v.body, x = mx(inp), z = mz(inp), A = accelOf(S);
    if (S.step) b.stepHeight = S.step;
    // camera-relative wish (the hero's convention)
    const cy = env.camYaw, fx = Math.sin(cy), fz = Math.cos(cy), wx = -fz * x + fx * z, wz = fx * x + fz * z, mag = Math.min(1, Math.hypot(wx, wz));
    let vx = b.vel.x, vz = b.vel.z;
    if (v.has('sideways')) {
      // crab: the body faces the camera slowly; motion is fast across, slow along the body axis
      v.yaw += clamp(wrapAngle(cy - v.yaw), -S.turn * 0.6 * dt, S.turn * 0.6 * dt);
      const lx = Math.cos(v.yaw), lz = -Math.sin(v.yaw), side = wx * lx + wz * lz, fwd = wx * Math.sin(v.yaw) + wz * Math.cos(v.yaw);
      const tx = (lx * side + Math.sin(v.yaw) * fwd * 0.35) * S.top, tz = (lz * side + Math.cos(v.yaw) * fwd * 0.35) * S.top;
      vx = approach(vx, tx, A * dt * 1.5); vz = approach(vz, tz, A * dt * 1.5);
    } else {
      if (mag > 0.1) v.yaw += clamp(wrapAngle(Math.atan2(wx, wz) - v.yaw), -S.turn * dt, S.turn * dt);
      const face = mag > 0.1 ? Math.max(0, Math.cos(wrapAngle(Math.atan2(wx, wz) - v.yaw))) : 0; // walk only where the legs face
      const sp = S.top * mag * (0.25 + 0.75 * face) * (v.boostT > 0 ? 1.4 : 1);
      vx = approach(vx, Math.sin(v.yaw) * sp, A * dt * (b.grounded ? 1 : 0.3)); vz = approach(vz, Math.cos(v.yaw) * sp, A * dt * (b.grounded ? 1 : 0.3));
    }
    b.vel.x = vx; b.vel.z = vz;
    // jump jets / hop
    const jets = S.jets ?? 0;
    v.heat = Math.max(0, v.heat - dt * (b.grounded ? 0.6 : 0.12));
    if (live && jets > 0 && held(inp, 'jump') && v.heat < 1) { b.vel.y = approach(b.vel.y, 7, 30 * dt); v.heat += dt / jets; if (Math.random() < dt * 30) v.fx('fire', v.pt(0, 0.4, -0.6), { count: 1, speed: 2 }); v.throttle = 1; }
    else { if (live && jets <= 0 && pressed(inp, 'jump') && b.grounded) { b.vel.y = 6.5; v.sfx('jump', { pitch: 0.5 }); } b.vel.y -= env.g * dt; v.throttle = 0; }
    // sink to the floor (crab) with Special while in water
    v.sinkFloor = v.has('sideways') && held(inp, 'crouch');
    v.waterMode = v.has('sideways') ? (v.sinkFloor ? 'ford' : 'dive') : v.rec.water || 'ford';
    if (v.sinkFloor && v.wet) { b.vel.y = Math.min(b.vel.y, -3); }
    // torso follows the camera; gait
    const hs = Math.hypot(b.vel.x, b.vel.z); v.speed = hs; v.steer = x;
    v.torso += clamp(wrapAngle((live ? cy : v.yaw) - v.torso), -3 * dt, 3 * dt);
    if (v.nodes.turret) v.nodes.turret.rotation.y = wrapAngle(v.torso - v.yaw);
    const prev = v.gaitPh; v.gaitPh += hs * dt * (v.has('sideways') || v.has('spider') ? 2.4 : 1.4) / Math.max(0.6, b.height * 0.35);
    v.gaitAmp = damp(v.gaitAmp, b.grounded ? clamp(hs / Math.max(1, S.top), 0, 1) * 0.55 : 0.15, 0.1, dt);
    if (b.grounded && hs > 0.5 && Math.floor(prev / Math.PI) !== Math.floor(v.gaitPh / Math.PI)) { v.sfx('stomp', { pitch: 1.4 - S.mass * 0.08, volume: 0.35 + S.mass * 0.04 }); v.fx('dust', v.pt((Math.floor(v.gaitPh / Math.PI) % 2 ? 1 : -1) * b.radius * 0.5, 0.05, 0), { count: 2 }); if (v.ridden && S.mass >= 8) env.ctx.camera?.shake?.(0.05 + (S.mass - 8) * 0.03, 90); }
    v.visLift = b.grounded ? Math.abs(Math.sin(v.gaitPh)) * 0.08 * v.gaitAmp : 0;
    groundTilt(v, dt, 0.2, 0, Math.sin(v.gaitPh) * 0.03 * v.gaitAmp);
    // carried prop
    if (v.carry) { const c = v.carry; if (!c.alive || c.dead) v.carry = null; else { c.pos.copy(v.pt(0, b.height * 0.55, b.radius + 0.7)); if (c.body?.vel) c.body.vel.set(0, 0, 0); } }
    if (v.punchT > 0) v.punchT -= dt; if (v.comboT > 0) v.comboT -= dt; else v.combo = 0;
    if (v.fireCd > 0) v.fireCd -= dt;
    if (live && v.has('sprinter') && held(inp, 'attack') && v.fireCd <= 0) { v.fireCd = 0.18; const d = new THREE.Vector3(Math.sin(v.torso), 0, Math.cos(v.torso)); v.shoot('vh_pea', [0, b.height * 0.6, 1], d, { converge: false }); v.sfx('shoot', { pitch: 1.5, volume: 0.35 }); }
    v.engine(dt, 0.35 + hs / Math.max(1, S.top) * 0.3, 0.25);
  },
  onLand(v, ls) {
    if (ls < 7) return; const ctx = v.ctx, r = v.has('giant') ? 4 : 2.6;
    for (const e of ctx.world?.entitiesInRadius?.(v.pos, r, (e) => e.isEnemy && !e.dead && !e.dying) || []) { try { e.onHit?.({ kind: 'stomp', damage: 2, knock: 10, from: ctx.player }, ctx); } catch (er) {} }
    v.fx('ring', v.pt(0, 0.1, 0), { size: r + 1 }); v.sfx('stomp', { pitch: 0.6 }); ctx.camera?.shake?.(0.35, 220);
  },
  trick(v) { if (v.has('sprinter') && v.body.grounded) { v.body.vel.y = 12; v.body.vel.x += Math.sin(v.yaw) * 8; v.body.vel.z += Math.cos(v.yaw) * 8; v.sfx('jump', { pitch: 0.8 }); } },
  verb(v, ctx) {
    const b = v.body;
    if (v.has('sprinter')) return; // chin gun is held (step)
    if (v.has('forklift') || (v.has('sideways') && false)) {
      if (v.carry) { const c = v.carry; v.carry = null; c.carriedBy = null; if (c.body?.vel) c.body.vel.set(Math.sin(v.torso) * 4, 2, Math.cos(v.torso) * 4); v.sfx('clang', { pitch: 1.1 }); return; }
      const at = v.pt(0, 0.5, b.radius + 1); let best = null, bd = 2.4;
      for (const e of ctx.world?.entitiesInRadius?.(at, 2.4, (e) => e.isProp && !e.carriedBy) || []) { const d = e.pos.distanceTo(at); if (d < bd) { bd = d; best = e; } }
      if (best) { v.carry = best; best.carriedBy = v; v.sfx('clang', { pitch: 1.4 }); return; }
    }
    if (v.punchT > 0) return;
    v.punchT = v.has('giant') ? 0.35 : 0.5;
    const dir = new THREE.Vector3(Math.sin(v.torso), 0, Math.cos(v.torso));
    if (v.has('fist')) { v.shoot('vh_fist', [0.6, b.height * 0.6, 1.2], dir, { converge: false }); v.sfx('thrust', { pitch: 0.8 }); return; }
    v.combo = v.comboT > 0 ? (v.combo + 1) % 3 : 0; v.comboT = 0.8;
    const big = v.has('giant') && v.combo === 2;
    const from = v.pos.clone().addScaledVector(dir, b.radius * 0.6).setY(v.pos.y + b.height * 0.45);
    const hit = { kind: 'blunt', damage: big ? 3 : 2, knock: big ? 18 : 12, from: ctx.player, dir };
    try { if (ctx.combat?.meleeArc) ctx.combat.meleeArc(from, v.torso, { range: b.radius + (big ? 2.6 : 1.8), arcDeg: big ? 140 : 80, height: b.height, hit, owner: v }); } catch (e) {}
    for (const e of ctx.world?.entitiesInRadius?.(from, b.radius + 2, (e) => (e.isBreakable || e.breakable || e.def?.breakable) && !e.dead) || []) { try { e.onHit?.({ ...hit, kind: 'blunt', damage: 5 }, ctx); } catch (er) {} }
    v.sfx('kick', { pitch: 0.6 }); v.fx('star', from.clone().addScaledVector(dir, 1.4), { count: 5 }); if (v.ridden) ctx.camera?.shake?.(0.15, 120);
  },
  gauge(v) { if ((v.S.jets ?? 0) > 0) return { label: v.heat >= 1 ? 'Jets hot!' : 'Jets', value: 1 - v.heat, color: v.heat > 0.8 ? 0xff6a3a : 0x8ff6ff, warn: v.heat >= 1 }; if (v.carry) return { label: 'Carrying', value: 1, color: 0xffd23f }; return null; },
  hints(v) { return [['up', 'Walk (camera-relative)'], ['jump', (v.S.jets ?? 0) > 0 ? 'Hold: jump jets' : 'Hop'], ['attack', v.has('forklift') ? 'Lift / drop' : v.has('sprinter') ? 'Chin gun' : v.has('fist') ? 'Rocket fist' : 'Punch'], ...(v.has('sideways') ? [['crouch', 'Sink to the floor']] : v.has('sprinter') ? [['trick', 'Long jump']] : []), ['action', 'Climb out']]; },
};
