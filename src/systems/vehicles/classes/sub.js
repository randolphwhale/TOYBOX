// W3-01 class 6: Submarine. Full 3D under water with neutral buoyancy: jump floods / blows the ballast up, Special dives; let go
// and it holds its depth. Slow yaw, the nose pitches with the climb. A depth gauge counts toward the hull's crush depth (beyond it
// the hull creaks and takes damage). Headlamp in the water; attack = sonar ping (reveals enemies and hidden parts as rings for 4 s).
// On the surface it is a slow boat; it cannot leave the water (beached: it shuffles). Floats at the surface until you dive.
// Traits: deep (deepest crush depth, big lamp), pipes (tiny: fits 1.5 m pipes, shallow only), claw (grab arm: carry props, pull
// things), exposed (tow scooter: the hero hangs on in the water and needs air, fastest), moonpool (carries passengers; attack
// under water lets the hero out), pulse (pulse jet: moves in timed jet pulses; attack = ink cloud that blinds enemies).
import * as THREE from 'three';
import { clamp, damp, approach, mx, mz, held, pressed, accelOf, localVel, setLocalVel } from '../common.js';
const _p = new THREE.Vector3();

export default {
  id: 'sub', label: 'Submarine', camera: { dist: 7.5, fov: 64 }, water: 'dive', crashSpeed: 12, soak: 12, degrade: 'top', keepVy: true,
  body: { radius: 1.0, height: 1.4, step: 0.2, slope: 30 }, riderPose: 'sit',
  defaults: { top: 9, acc: 3, turn: 1.4, mass: 5, hull: 6, climb: 3.5, crush: 24 },
  init(v) { v.ballast = 0; v.depth = 0; v.under = false; v.pingT = 0; v.creakT = 0; v.grab = null; v.pulseT = 0; v.airHurtT = 0; },
  step(v, inp, env, dt, live) {
    v.waterHandled = true;
    const S = v.S, b = v.body, x = mx(inp), z = mz(inp), A = accelOf(S);
    const w = env.water(_p.set(v.pos.x, v.pos.y + 0.4, v.pos.z), 1.0);
    let [vf, vl] = localVel(b.vel, v.yaw);
    v.wet = !!w;
    if (w) {
      const top = w.surfaceY - (S.draft ?? 0.55), bottom = w.bottomY ?? -Infinity;
      v.depth = Math.max(0, w.surfaceY - (v.pos.y + b.height * 0.5)); v.under = v.pos.y < top - 0.4;
      // ballast: up / down / hold (neutral)
      const want = held(inp, 'jump') ? 1 : held(inp, 'crouch') ? -1 : 0;
      v.ballast = approach(v.ballast, want, dt * 1.6);
      const maxDepthOK = v.has('pipes') ? 6 : Infinity;
      let vy = v.ballast * S.climb;
      if (v.depth > maxDepthOK && vy < 0) vy = 0.5;
      b.vel.y = approach(b.vel.y, vy, 4 * dt);
      if (v.pos.y > top && b.vel.y > 0) b.vel.y = Math.min(b.vel.y, (top - v.pos.y) * 4); // the surface caps the rise
      if (v.pos.y > top + 0.05 && want >= 0) b.vel.y += ((top - v.pos.y) * 20 - b.vel.y * 5) * dt; // surfaced: bob at the waterline
      if (want === 0 && !v.under) b.vel.y += ((top - v.pos.y) * 10 - b.vel.y * 4) * dt;
      if (v.pos.y < bottom + 0.1 && b.vel.y < 0) b.vel.y = 0;
      // propulsion: steady screw or jet pulses
      if (v.has('pulse')) {
        v.pulseT -= dt;
        if (z > 0.1 && v.pulseT <= 0) { v.pulseT = 0.8; vf += 6.5; v.sfx('whoosh', { pitch: 0.7 }); v.fx('bubble', v.pt(0, 0.4, -1.2), { count: 8 }); }
        vf *= Math.exp(-1.6 * dt);
      } else { const thr = z > 0 ? A * z : A * 0.5 * z; vf += (thr - A / Math.max(2, S.top) * vf) * dt; }
      vl *= Math.exp(-3 * dt);
      v.yawRate = damp(v.yawRate, -x * S.turn * clamp(0.45 + Math.abs(vf) / Math.max(2, S.top), 0.45, 1), 0.25, dt);
      const cur = w.current || w.vel; if (cur) { b.vel.x += (cur.x || 0) * dt; b.vel.z += (cur.z || 0) * dt; }
      // crush depth
      if (v.depth > S.crush && live) { v.creakT -= dt; if (v.creakT <= 0) { v.creakT = 1.5; v.damage(1); v.sfx('clang', { pitch: 0.5 }); env.ctx.camera?.shake?.(0.25, 300); env.ctx.game?.toast?.('Crush depth! Go up!'); } } else v.creakT = 0.6;
      // exposed rider (tow scooter): the hero needs air
      if (v.has('exposed') && v.under && v.ridden) {
        const p = env.ctx.player; if (p && Number.isFinite(p.airLeft)) { p.airLeft = Math.max(0, p.airLeft - dt); if (p.airLeft <= 0) { v.airHurtT -= dt; if (v.airHurtT <= 0) { v.airHurtT = 2; try { p.hurt?.(1, { from: v, kind: 'drown' }); } catch (e) {} } } }
      } else if (v.has('exposed') && v.ridden) { const p = env.ctx.player; if (p && Number.isFinite(p.airMax)) p.airLeft = Math.min(p.airMax, (p.airLeft ?? 0) + dt * 3); }
      if (v.under && Math.random() < dt * (2 + Math.abs(vf))) v.fx('bubble', v.pt((Math.random() - 0.5) * 0.4, 0.3, -b.radius - 0.3), { count: 1 });
    } else {
      v.under = false; v.depth = 0;
      if (b.grounded) { vf = approach(vf, 1.5 * z, 6 * dt); vl *= Math.exp(-6 * dt); v.yawRate = damp(v.yawRate, -x * S.turn * 0.6, 0.2, dt); }
      b.vel.y -= env.g * dt;
    }
    setLocalVel(b.vel, v.yaw, vf, vl);
    v.yaw += v.yawRate * dt; v.speed = vf; v.throttle = z; v.steer = x;
    // attitude: nose follows the climb, rolls a little into turns
    v.pitch = damp(v.pitch, v.wet ? clamp(-Math.atan2(b.vel.y, Math.max(2, Math.abs(vf))) * 0.8, -0.6, 0.6) + (v.under ? 0 : Math.sin(v.t * 1.5) * 0.03) : 0, 0.3, dt);
    v.roll = damp(v.roll, clamp(-v.yawRate * 0.15, -0.3, 0.3), 0.3, dt);
    if (v.nodes.lamp) v.nodes.lamp.visible = v.under || v.depth > 0.5;
    if (v.pingT > 0) v.pingT -= dt;
    // carried prop (claw)
    if (v.grab) { const g = v.grab; if (!g.alive || g.dead) v.grab = null; else { const at = v.pt(0, -0.2, b.radius + 0.6); g.pos.copy(at); if (g.body?.vel) g.body.vel.set(0, 0, 0); } }
    v.engine(dt, 0.4 + Math.abs(vf) / Math.max(1, S.top) * 0.4, 0.2);
  },
  verb(v, ctx) {
    if (v.has('claw')) {
      if (v.grab) { const g = v.grab; v.grab = null; if (g.body?.vel) g.body.vel.set(Math.sin(v.yaw) * 3, 1, Math.cos(v.yaw) * 3); g.carriedBy = null; v.sfx('clang', { pitch: 1.3 }); return; }
      const at = v.pt(0, 0, v.body.radius + 0.8); let best = null, bd = 2.6;
      for (const e of ctx.world?.entitiesInRadius?.(at, 2.6, (e) => e.isProp && !e.carriedBy) || []) { const d = e.pos.distanceTo(at); if (d < bd) { bd = d; best = e; } }
      if (best) { v.grab = best; best.carriedBy = v; v.sfx('clang', { pitch: 1.6 }); } else { v.sfx('empty'); try { ctx.combat?.meleeArc?.(at, v.yaw, { range: 1.8, arcDeg: 70, height: 1.4, hit: { kind: 'blunt', damage: 1, knock: 6, from: ctx.player }, owner: v }); } catch (e) {} }
      return;
    }
    if (v.has('moonpool') && v.under && v.ridden) { const p = ctx.player; try { p.dismount(true); p.pos.copy(v.pt(0, -1.2, 0)); p.vel?.set(0, -1, 0); } catch (e) {} v.sfx('splash'); return; }
    if (v.has('pulse')) { if (v.pingT > 0) return; v.pingT = 3; v.fx('smoke', v.pt(0, 0.4, -1.2), { count: 20, color: 0x202030, size: 1.6 }); for (const e of ctx.world?.entitiesInRadius?.(v.pos, 8, (e) => e.isEnemy && !e.dead) || []) { if ('knockT' in e) e.knockT = 2; e.blindT = 3; } v.sfx('whoosh', { pitch: 0.5 }); return; }
    // sonar ping
    if (v.pingT > 0) { v.sfx('empty'); return; } v.pingT = 3;
    v.sfx('laser', { pitch: 0.5 }); v.fx('ring', v.pt(0, 0.6, 0), { size: 14, color: 0x66ffd8 });
    for (const e of ctx.world?.entitiesInRadius?.(v.pos, 30, (e) => (e.isEnemy && !e.dead) || e.inactive || e.part?.props?.$hidden) || []) { v.fx('ring', e.pos.clone().setY(e.pos.y + 0.8), { size: 2.2, color: e.isEnemy ? 0xff6a5a : 0x66ffd8 }); try { e.hitFlash?.(0.8); } catch (er) {} }
    try { ctx.events?.emit('sonarPing', { entity: v, pos: v.pos.clone(), radius: 30 }); } catch (e) {}
  },
  gauge(v) { const S = v.S; return { label: v.depth > S.crush ? 'CRUSH DEPTH' : `Depth ${v.depth.toFixed(0)} m`, value: clamp(v.depth / S.crush, 0, 1), color: v.depth > S.crush * 0.85 ? 0xff4a3a : 0x66ffd8, warn: v.depth > S.crush }; },
  hints(v) { return [['jump', 'Rise'], ['crouch', 'Dive'], ['attack', v.has('claw') ? 'Claw grab' : v.has('pulse') ? 'Ink cloud' : v.has('moonpool') ? 'Moon pool: swim out' : 'Sonar ping'], ['action', 'Get out']]; },
};
