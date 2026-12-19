// W3-01 class 14: Airship and Balloon. Buoyant with huge inertia: jump fires the burner (lift builds over seconds), Special vents.
// The wind blows differently at each height band (level settings.wind, rotated every 8 m), so a balloon steers by CHANGING ALTITUDE;
// engined ships also push along their heading. Big ships hold course when you let go.
// Traits: sandbags (attack drops a sandbag: an instant hop of lift, bonks what is below), bubble (soap bubble: bounces off walls,
// pops on spikes / enemies / hard knocks; steer by blowing: camera-relative push), engines (blimp: real steering), galleon (broadside
// cannons on attack), solar (only lifts in daylight: shade and night make it sink), chair (lawn chair: attack pops a balloon to
// descend, jump ties on a spare from the bundle to rise).
import * as THREE from 'three';
import { clamp, damp, approach, mx, mz, held, pressed, localVel, setLocalVel } from '../common.js';

export default {
  id: 'airship', label: 'Airship / Balloon', air: true, camera: { dist: 11, fov: 60 }, water: 'float', crashSpeed: 9, soak: 9, degrade: 'turn', keepVy: true,
  body: { radius: 1.3, height: 3.6, step: 0.3, slope: 30 }, riderPose: 'stand',
  defaults: { top: 8, acc: 6, turn: 0.6, mass: 4, hull: 5, climb: 3.5 },
  init(v) { v.heat = 0.3; v.bags = 3; v.balloons = 6; v.spare = 4; v.cannonCd = 0; },
  reset(v) { v.heat = 0.3; v.bags = 3; v.balloons = 6; v.spare = 4; },
  step(v, inp, env, dt, live) {
    const S = v.S, b = v.body, x = mx(inp), z = mz(inp);
    // lift: burner heat with lag
    let heatT = live ? (held(inp, 'jump') && !v.has('chair') ? 1 : held(inp, 'crouch') ? 0 : v.heat) : 0.2;
    v.heat = approach(v.heat, heatT, dt * (heatT > v.heat ? 0.55 : 0.8));
    let lift = v.heat;
    if (v.has('chair')) lift = live ? v.balloons / 10 : 0.3; // parked: pegged to the lawn
    if (v.has('solar')) { const day = env.ctx.clock?.daylight ?? env.ctx.daylight ?? 1; lift *= clamp(day, 0, 1); }
    const vyT = (lift - 0.45) * S.climb * 2.2;
    b.vel.y = approach(b.vel.y, vyT, 0.9 * dt);
    if (b.grounded && b.vel.y < 0) b.vel.y = 0;
    // horizontal: wind at this altitude + engines / blowing
    const wd = env.wind(v.pos.y), k = 1 / 3;
    let ex = 0, ez = 0;
    if (v.has('bubble')) { const c = Math.cos(env.camYaw), s = Math.sin(env.camYaw); ex = (-x * c + z * s) * 3; ez = (x * s + z * c) * 3; }
    else if (v.has('engines') || v.has('galleon') || v.has('solar')) { v.yawRate = damp(v.yawRate, -x * S.turn, 0.8, dt); v.yaw += v.yawRate * dt; ex = Math.sin(v.yaw) * z * S.top; ez = Math.cos(v.yaw) * z * S.top; }
    else { v.yawRate = damp(v.yawRate, -x * S.turn, 0.5, dt); v.yaw += v.yawRate * dt; ex = Math.sin(v.yaw) * z * 1.5; ez = Math.cos(v.yaw) * z * 1.5; } // paddle a little
    const air = !b.grounded, wk = air ? 1 : 0;
    const tx = wd.x * wk * 0.9 + ex, tz = wd.z * wk * 0.9 + ez;
    if (b.grounded) { b.vel.x = approach(b.vel.x, ex * 0.8, 4 * dt); b.vel.z = approach(b.vel.z, ez * 0.8, 4 * dt); } // the basket scrapes along
    else { b.vel.x += (tx - b.vel.x) * k * dt * (v.has('bubble') ? 2 : 1); b.vel.z += (tz - b.vel.z) * k * dt * (v.has('bubble') ? 2 : 1); }
    const [vf] = localVel(b.vel, v.yaw); v.speed = vf; v.steer = x; v.throttle = v.heat > 0.6 && live ? 1 : 0.2;
    v.windBand = wd.band;
    // sway
    v.roll = damp(v.roll, Math.sin(v.t * 0.8) * 0.04 - v.yawRate * 0.15, 0.6, dt); v.pitch = damp(v.pitch, -z * 0.05 + Math.sin(v.t * 0.6) * 0.03, 0.6, dt);
    if (v.throttle > 0.5 && (v._burnT = (v._burnT ?? 0) - dt) <= 0) { v._burnT = 0.25; v.sfx('fire', { volume: 0.25, pitch: 0.6 }); }
    if (v.cannonCd > 0) v.cannonCd -= dt;
    // soap bubble pops on enemies
    if (v.has('bubble') && live) for (const e of env.near(b.radius + 0.8, (e) => e.isEnemy && !e.dead)) { this._pop(v); break; }
  },
  onWall(v, wn, impact) { if (v.has('bubble')) { const b = v.body, d = b.vel.x * wn.x + b.vel.z * wn.z; if (d < 0) { b.vel.x -= 1.8 * d * wn.x; b.vel.z -= 1.8 * d * wn.z; } v.sfx('bounce', { pitch: 1.6 }); if (impact > 6) this._pop(v); } },
  onLand(v, ls) { if (v.has('bubble') && ls > 5) this._pop(v); },
  onHurt(v) { if (v.has('bubble')) this._pop(v); },
  _pop(v) { if (v.downT > 0) return; v.fx('splash', v.pt(0, 1.5, 0), { count: 20, color: 0xdff6ff }); v.sfx('pop'); v.damage(99); },
  verb(v, ctx) {
    if (v.has('chair')) { if (v.balloons <= 0) return; v.balloons--; v.sfx('pop', { pitch: 1.4 }); v.fx('confetti', v.pt(0, 3, 0), { count: 6 }); return; }
    if (v.has('galleon')) {
      if (v.cannonCd > 0) return; v.cannonCd = 1.6; const c = Math.cos(v.yaw), s = Math.sin(v.yaw);
      for (const side of [1, -1]) for (const zz of [-1, 0.5]) v.shoot('vh_cannonball', [side * 1.5, 1.2, zz], new THREE.Vector3(side * c, -0.05, -side * s), { converge: false });
      v.sfx('explode', { volume: 0.6, pitch: 1.2 }); ctx.camera?.shake?.(0.3, 200); return;
    }
    if (v.has('sandbags')) {
      if (v.bags <= 0) { v.sfx('empty'); return; } v.bags--; v.body.vel.y += 2.5; v.sfx('whoosh', { pitch: 0.6 });
      const below = v.pos.clone(); for (const e of ctx.world?.entitiesInRadius?.(below.setY(below.y - 6), 6, (e) => e.isEnemy && !e.dead && e.pos.y < v.pos.y) || []) { if (Math.hypot(e.pos.x - v.pos.x, e.pos.z - v.pos.z) < 2) { try { e.onHit?.({ kind: 'crush', damage: 2, from: ctx.player }, ctx); } catch (er) {} } }
      v.fx('dust', v.pt(0, -0.2, 0), { count: 6 }); return;
    }
    v.horn();
  },
  trick(v) { if (v.has('chair') && v.spare > 0 && v.balloons < 10) { v.spare--; v.balloons++; v.sfx('spring', { pitch: 1.4 }); } },
  gauge(v) { if (v.has('chair')) return { label: `Balloons ${v.balloons}`, value: v.balloons / 10, color: 0xff7ab8 }; return { label: `Burner · wind band ${(v.windBand ?? 0) + 1}`, value: v.heat, color: v.heat > 0.7 ? 0xff9a3a : 0xffd23f }; },
  hints(v) { return v.has('chair') ? [['attack', 'Pop a balloon (down)'], ['trick', 'Tie on a balloon (up)'], ['up', 'Paddle'], ['action', 'Hop off']] : v.has('bubble') ? [['up', 'Blow (camera-relative)'], ['jump', 'Warm up (rise)'], ['crouch', 'Cool (sink)'], ['action', 'Pop out']] : [['jump', 'Burner (rise)'], ['crouch', 'Vent (sink)'], ['up', v.has('engines') || v.has('galleon') ? 'Engines' : 'Paddle'], ['attack', v.has('galleon') ? 'Broadside' : v.has('sandbags') ? 'Drop a sandbag' : 'Horn'], ['action', 'Hop off']]; },
};
