// W3-01 class 10: Tank. Differential tracks: steer brakes one side, so it pivots on the spot; throttle drives both. The turret aims
// with the CAMERA, independently of the hull (both control modes: mouse look or the orbit keys), at its own traverse speed.
// Attack fires the main gun: a ballistic shell with recoil that shoves the hull. Heavy: crushes small enemies, never knocked about;
// crawls up slopes over 35 degrees.
// Traits: beam (hold attack: sustained beam that heats up), scout (rapid pea shots; jump hops), mortar (high arc with a landing
// marker while Aim is held; must stand still to brace before firing), douser (water cannon: pushes, douses, no damage), dozer
// (no turret: a blade pushes props and piles; attack raises / drops the blade), fort (no turret: attack while stopped makes it a
// mobile checkpoint; 4 gunner seats in the design).
import * as THREE from 'three';
import { clamp, damp, approach, mx, mz, held, pressed, accelOf, localVel, setLocalVel, slopeOf, wrapAngle, groundTilt } from '../common.js';
const _d = new THREE.Vector3();

export default {
  id: 'tank', label: 'Tank', camera: { dist: 8.5, fov: 62 }, water: 'sink', crashSpeed: 40, soak: 22, degrade: 'turret', keepVy: false,
  body: { radius: 1.3, height: 1.4, step: 0.6, slope: 50 }, riderPose: 'sit', hidePlayer: true, protects: true, wheelR: 0.3,
  defaults: { top: 9, acc: 3, turn: 1.2, mass: 8, hull: 10, turret: 2.0 },
  init(v) { v.turY = v.yaw; v.reload = 0; v.heat = 0; v.over = false; v.still = 0; v.blade = true; v.trackL = 0; v.trackR = 0; v.marker = 0; },
  reset(v) { v.turY = v.yaw; },
  step(v, inp, env, dt, live) {
    const S = v.S, b = v.body, x = mx(inp), z = mz(inp), A = accelOf(S);
    let [vf, vl] = localVel(b.vel, v.yaw);
    const sl = b.grounded ? slopeOf(b.groundNormal, v.yaw) : { along: 0 };
    const steep = sl.along > Math.sin(35 * Math.PI / 180) ? 0.4 : 1;
    // tracks: left / right belt speeds (for the visuals) from throttle + steer
    const top = S.top * steep;
    vf = approach(vf, top * z * (1 - Math.abs(x) * 0.25), (Math.sign(z) !== Math.sign(vf) && Math.abs(vf) > 0.3 ? A * 2.5 : A) * dt);
    if (Math.abs(z) < 0.1) vf = approach(vf, 0, A * 1.8 * dt);
    vl *= Math.exp(-10 * dt);
    v.yawRate = damp(v.yawRate, -x * S.turn * (b.grounded ? 1 : 0.2), 0.12, dt); v.yaw += v.yawRate * dt;
    v.trackL = vf - v.yawRate * 0.9; v.trackR = vf + v.yawRate * 0.9;
    setLocalVel(b.vel, v.yaw, vf, vl); b.vel.y -= env.g * dt;
    if (live && v.has('scout') && pressed(inp, 'jump') && b.grounded) { b.vel.y = 9; v.sfx('jump', { pitch: 0.7 }); }
    v.speed = vf; v.throttle = Math.max(Math.abs(z), Math.abs(x) * 0.6); v.steer = x;
    v.still = Math.abs(vf) < 0.4 && Math.abs(v.yawRate) < 0.1 ? v.still + dt : 0;
    // turret follows the camera
    if (!v.has('dozer') && !v.has('fort')) { const tgt = live ? env.camYaw : v.yaw; v.turY += clamp(wrapAngle(tgt - v.turY), -S.turret * dt, S.turret * dt); if (!live) v.turY = v.yaw + wrapAngle(v.turY - v.yaw); }
    if (v.nodes.turret) v.nodes.turret.rotation.y = wrapAngle(v.turY - v.yaw);
    const camP = env.ctx.camera?.pitch ?? 0.2, elev = clamp(0.2 - camP * 0.8, -0.1, 0.6);
    v.elev = v.has('mortar') ? 0.95 : elev;
    if (v.nodes.barrel) v.nodes.barrel.rotation.x = -v.elev;
    if (v.reload > 0) v.reload -= dt;
    v.heat = Math.max(0, v.heat - dt * 0.25); if (v.over && v.heat < 0.3) v.over = false;
    // held weapons
    if (live && held(inp, 'attack')) {
      if (v.has('beam') && !v.over) this._beam(v, env, dt);
      else if (v.has('scout') && v.reload <= 0) { v.reload = 0.16; v.shoot('vh_pea', this._muzzle(v, 1.6), this._dir(v), { converge: false }); v.sfx('shoot', { pitch: 1.6, volume: 0.35 }); }
      else if (v.has('douser') && v.reload <= 0) { v.reload = 0.06; v.shoot('vh_water', this._muzzle(v, 1.6), this._dir(v), { converge: false, color: 0x7fd4ff }); }
    }
    // mortar marker
    if (v.has('mortar') && live && held(inp, 'aim')) { v.marker -= dt; if (v.marker <= 0) { v.marker = 0.12; const P = this._impact(v, env); if (P) v.fx('ring', P, { size: 1.6, color: v.still > 0.5 ? 0x52d06a : 0xff6a5a }); } }
    // dozer blade pushes props in front
    if (v.has('dozer') && v.blade && Math.abs(vf) > 0.5) for (const e of env.near(b.radius + 1.6, (e) => e.isProp && e.body?.vel && !e.carriedBy)) { const fx = e.pos.x - v.pos.x, fz = e.pos.z - v.pos.z; if (fx * Math.sin(v.yaw) + fz * Math.cos(v.yaw) > 0.5) { e.body.vel.x = Math.sin(v.yaw) * Math.max(vf + 1, 2); e.body.vel.z = Math.cos(v.yaw) * Math.max(vf + 1, 2); } }
    groundTilt(v, dt, 0.12, clamp(-(vf - (v._pvf ?? vf)) / Math.max(dt, 1e-3) * 0.004, -0.06, 0.06), 0); v._pvf = vf;
    v.engine(dt, 0.4 + Math.abs(vf) / Math.max(1, S.top) * 0.4, 0.35);
    if (b.grounded && Math.abs(vf) > 2 && Math.random() < dt * 10) v.fx('dust', v.pt((Math.random() < 0.5 ? -1 : 1) * b.radius * 0.8, 0.05, -b.radius), { count: 1 });
  },
  _dir(v) { const c = Math.cos(v.elev); return _d.set(Math.sin(v.turY) * c, Math.sin(v.elev), Math.cos(v.turY) * c).clone(); },
  _muzzle(v, len) { const dy = wrapAngle(v.turY - v.yaw), c = Math.cos(v.elev); return [Math.sin(dy) * len * c, v.body.height * 0.8 + Math.sin(v.elev) * len, Math.cos(dy) * len * c]; },
  _impact(v, env) { // simulate the mortar arc to the ground
    const pj = 22, g = 22, d = this._dir(v), p = v.pt(...this._muzzle(v, 1.6)), vel = d.multiplyScalar(pj);
    for (let i = 0; i < 120; i++) { vel.y -= g * 0.05; p.addScaledVector(vel, 0.05); const gr = env.ground(p.x, p.z, p.y + 0.5, 1); if (gr && p.y <= gr.y + 0.1) return p.setY(gr.y + 0.1); if (p.y < v.pos.y - 40) break; }
    return null;
  },
  _beam(v, env, dt) {
    v.heat += dt * 0.45; if (v.heat >= 1) { v.over = true; v.heat = 1; env.ctx.game?.toast?.('Beam overheated!'); v.sfx('break', { volume: 0.4 }); return; }
    const from = v.pt(...this._muzzle(v, 1.8)), dir = this._dir(v); let hitD = 24;
    try { const h = env.ctx.world?.raycast?.(from, dir, 24, undefined, { ignore: v }); if (h) hitD = h.dist; } catch (e) {}
    for (let s = 0; s < hitD; s += 1.5) if (Math.random() < 0.35) v.fx('sparkle', from.clone().addScaledVector(dir, s), { count: 1, color: 0xff5ad8, speed: 0.5 });
    if ((v._beamT = (v._beamT ?? 0) - dt) <= 0) {
      v._beamT = 0.2;
      for (const e of env.ctx.world?.entitiesInRadius?.(from.clone().addScaledVector(dir, hitD / 2), hitD / 2 + 1, (e) => (e.isEnemy || e.isBreakable || e.breakable) && !e.dead) || []) {
        const rel = e.pos.clone().setY(e.pos.y + 0.6).sub(from), t = rel.dot(dir); if (t < 0 || t > hitD) continue;
        if (rel.addScaledVector(dir, -t).length() < 1.2) { try { e.onHit?.({ kind: 'fire', element: 'fire', damage: 1, from: env.ctx.player, dir }, env.ctx); } catch (er) {} }
      }
      v.sfx('laser', { pitch: 0.6, volume: 0.35 });
    }
  },
  verb(v, ctx) {
    if (v.has('beam') || v.has('scout') || v.has('douser')) return; // held weapons run in step
    if (v.has('dozer')) { v.blade = !v.blade; v.sfx('clang', { pitch: v.blade ? 0.8 : 1.1 }); return; }
    if (v.has('fort')) {
      if (v.still < 0.3) { ctx.game?.toast?.('Stop to set up camp'); return; }
      try { ctx.game?.setCheckpoint?.(v.pos.clone().setY(v.pos.y + v.body.height + 0.2), v.yaw); ctx.events?.emit('checkpoint', { pos: v.pos.clone(), yaw: v.yaw }); } catch (e) {}
      ctx.game?.toast?.('Mobile camp: checkpoint set'); v.fx('sparkle', v.pt(0, v.body.height + 1, 0), { count: 16 }); v.sfx('unlock'); return;
    }
    if (v.reload > 0) { v.sfx('empty'); return; }
    if (v.has('mortar') && v.still < 0.5) { ctx.game?.toast?.('Brace first: stand still'); v.sfx('empty'); return; }
    v.reload = v.has('mortar') ? 2 : 1.2;
    const d = this._dir(v); v.shoot(v.has('mortar') ? 'vh_mortar' : 'vh_shell', this._muzzle(v, 2), d, { converge: false });
    v.body.vel.x -= d.x * (v.has('mortar') ? 1 : 2.5); v.body.vel.z -= d.z * (v.has('mortar') ? 1 : 2.5);
    v.sfx('explode', { volume: 0.55, pitch: 1.4 }); v.fx('smoke', v.pt(...this._muzzle(v, 2.2)), { count: 6 }); ctx.camera?.shake?.(0.25, 160);
  },
  gauge(v) { if (v.has('beam')) return { label: v.over ? 'Overheat!' : 'Beam heat', value: v.heat, color: v.over ? 0xff4a3a : 0xff5ad8, warn: v.over }; if (v.has('mortar')) return { label: v.still > 0.5 ? 'Braced' : 'Moving', value: Math.min(1, v.still / 0.5), color: v.still > 0.5 ? 0x52d06a : 0xffb020 }; if (v.has('dozer')) return { label: v.blade ? 'Blade down' : 'Blade up', value: v.blade ? 1 : 0.2, color: 0xffd23f }; if (v.has('fort')) return null; return { label: v.reload > 0 ? 'Reloading' : 'Ready', value: clamp(1 - v.reload / 1.2, 0, 1), color: v.reload > 0 ? 0xffb020 : 0x52d06a }; },
  hints(v) { const w = v.has('dozer') ? 'Raise / drop blade' : v.has('fort') ? 'Set camp (stopped)' : v.has('beam') ? 'Hold: beam' : v.has('douser') ? 'Hold: water cannon' : v.has('scout') ? 'Hold: pea shots' : 'Fire'; return [['up', 'Drive'], ['left', 'Pivot'], ['attack', w], ...(v.has('mortar') ? [['aim', 'Hold: landing marker']] : []), ['action', 'Get out']]; },
};
