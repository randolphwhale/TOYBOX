// W3-01 class 2: Bike. Lean-to-steer: the lean lags the stick by 0.15 s and the turn rate is lean x speed (slow bikes still
// steer by the bars). Wheelie (hold Special + throttle): +8 % speed, no steering, drops after 3 s. Hop (jump); hard braking at
// speed tips into a stoppie. In the air the throttle axis pitches the bike (flips): land level or wobble and lose half the speed;
// a full flip scores and boosts. A wall hit above 13 m/s throws the rider off. Narrow: fits gaps cars cannot.
// Traits: hopper (BMX: 2.2 m hop, trick spins), kick (scooter: speed comes in kick-pushes), preload (motocross: hold jump to preload
// a bigger hop), cruiser (chopper: wheelie never drops), spin (mono-wheel: spins in place, rides banks over 60 degrees), tall
// (penny-farthing: rolls over 1 m, but braking hard above 8 m/s pitches the rider over the bars).
import { clamp, damp, approach, mx, mz, held, pressed, released, accelOf, setLocalVel, localVel, groundTilt, wrapAngle } from '../common.js';

export default {
  id: 'bike', label: 'Bike', camera: { dist: 6, fov: 64 }, water: 'sink', crashSpeed: 24, soak: 18, degrade: 'turn',
  body: { radius: 0.5, height: 1.2, step: 0.4, slope: 48 }, riderPose: 'stand', wheelR: 0.34, seatFollowsVisYaw: true,
  defaults: { top: 16, acc: 2.2, turn: 2.4, mass: 2, hull: 3, hop: 1.2 },
  surfaces: { mud: { speed: 0.7, grip: 0.8 }, sand: { speed: 0.75 }, ice: { grip: 1.5 } },
  init(v) { v.leanA = 0; v.wheelie = false; v.wheelieT = 0; v.airPitch = 0; v.flipAcc = 0; v.preload = 0; v.kickT = 0; v.endo = 0; v.slip = 0; v.spinT = 0; },
  reset(v) { v.leanA = 0; v.wheelie = false; v.airPitch = 0; },
  step(v, inp, env, dt, live) {
    const S = v.S, b = v.body, g = b.grounded, x = mx(inp), z = mz(inp), surf = env.grip(env.surface()), A = accelOf(S);
    const top = S.top * surf.speed * (v.wheelie ? 1.08 : 1) * (v.boostT > 0 ? 1.25 : 1);
    v.steer = damp(v.steer, x, 0.1, dt);
    // throttle (scooter: kick-pushes)
    if (v.has('kick')) {
      v.kickT -= dt;
      if (z > 0.1 && g && v.kickT <= 0 && v.speed < top * 0.95) { v.kickT = 0.55; v.speed = Math.min(top, v.speed + 3.2); v.kick = 0.25; v.sfx('step', { pitch: 1.4, volume: 0.4 }); }
      if (z < -0.1) v.speed = approach(v.speed, 0, A * 2 * dt); else v.speed = approach(v.speed, 0, 1.6 * surf.drag * dt);
    } else if (z > 0.1) v.speed = approach(v.speed, top * z, (v.speed < 0 ? A * 2 : A) * dt);
    else if (z < -0.1) v.speed = approach(v.speed, -3, (v.speed > 0 ? A * 2.6 : A * 0.6) * dt);
    else v.speed = approach(v.speed, 0, A * 0.25 * surf.drag * dt);
    if (v.kick > 0) v.kick -= dt;
    v.throttle = z;
    // stoppie / endo
    const braking = z < -0.5 && v.speed > 8 && g;
    v.endo = damp(v.endo, braking ? (v.has('tall') ? 0.55 : 0.28) : 0, 0.12, dt);
    if (braking && v.has('tall') && live) { v.endoT = (v.endoT || 0) + dt; if (v.endoT > 0.4 && v.ridden) { v.endoT = 0; this._throw(v, env, 'Over the bars!'); return; } } else v.endoT = 0;
    // wheelie
    if (g && held(inp, 'crouch') && z > 0.1 && v.speed > 3) { if (!v.wheelie) { v.wheelie = true; v.wheelieT = 0; v.sfx('engine', { pitch: 1.4 }); } }
    else if (v.wheelie && (!held(inp, 'crouch') || z <= 0.1)) v.wheelie = false;
    if (v.wheelie) { v.wheelieT += dt; if (v.wheelieT > 1 && Math.floor(v.wheelieT) !== Math.floor(v.wheelieT - dt)) v._stunt('wheelie', 3); if (v.wheelieT > 3 && !v.has('cruiser')) { v.wheelie = false; v.speed *= 0.85; v.sfx('land', { volume: 0.6 }); } }
    // lean lags the stick 0.15 s; yaw rate = lean x speed
    const leanMax = 0.7, sp = Math.abs(v.speed);
    v.leanA = damp(v.leanA, v.wheelie ? 0 : x * leanMax * clamp(sp / 5, 0.25, 1), 0.15, dt);
    let yr = -(v.leanA / leanMax) * S.turn * clamp(sp / 6, 0.35, 1.3) * Math.sign(v.speed || 1);
    if (v.wheelie) yr *= 0.12;
    if (v.has('spin') && sp < 2.5) yr = -x * S.turn * 1.5; // mono-wheel pirouette
    if (g) v.yaw += yr * dt; else v.yaw += yr * dt * 0.3;
    // grip: very little slide (except on ice)
    v.slip = damp(v.slip, 0, 0.05 / Math.max(0.15, surf.grip), dt);
    setLocalVel(b.vel, v.yaw, v.speed, v.slip);
    // hop (preload: hold to crouch the springs, release for up to +60 %)
    const hopV = Math.sqrt(2 * env.g * (S.hop ?? 1.2));
    if (v.has('preload')) {
      if (held(inp, 'jump') && g) v.preload = Math.min(1, v.preload + dt * 1.6);
      if (live && released(inp, 'jump') && g) { b.vel.y = hopV * (1 + v.preload * 0.6); b.grounded = false; v.preload = 0; v.sfx('jump', { pitch: 0.8 }); }
      if (!g) v.preload = 0;
    } else if (live && pressed(inp, 'jump') && g) { b.vel.y = hopV; b.grounded = false; v.sfx('jump', { pitch: 0.95, volume: 0.5 }); v.fx('dust', null, { count: 4 }); }
    b.vel.y -= env.g * dt;
    // air: pitch the bike (flips), trick = spin
    if (!g) { v.airPitch += z * 4.2 * dt; v.flipAcc += z * 4.2 * dt; } else { v.airPitch = 0; v.flipAcc = 0; }
    if (v.spinT > 0) v.spinT -= dt;
    const extraPitch = v.wheelie ? -0.5 : v.endo + (v.preload ? 0.06 : 0) + (v.kick > 0 ? 0.04 : 0);
    if (g) groundTilt(v, dt, 0.06, extraPitch, v.leanA); else { v.pitch = v.airPitch; v.roll = damp(v.roll, v.leanA * 0.5, 0.2, dt); }
    v.visYaw = v.spinT > 0 ? -(1 - v.spinT / 0.5) * Math.PI * 2 : damp(v.visYaw, 0, 0.1, dt);
    v.engine(dt, 0.8 + sp / Math.max(1, S.top) * 0.9, 0.25);
    if (v.wheelie && Math.random() < dt * 10) v.fx('dust', v.pt(0, 0.05, -0.6), { count: 1 });
  },
  onLand(v, ls) {
    const a = wrapAngle(v.airPitch), flips = Math.round(Math.abs(v.flipAcc) / (Math.PI * 2));
    if (Math.abs(a) > 0.65) { v.speed *= 0.5; v.sfx('kick', { pitch: 0.6 }); v.fx('dust', null, { count: 10 }); if (v.ridden) v.ctx.camera?.shake?.(0.3, 200); }
    else if (flips >= 1) { v._stunt(v.flipAcc < 0 ? 'backflip' : 'frontflip', 15 * flips); v.boostT = Math.max(v.boostT, 0.8); v.sfx('whoosh', { pitch: 1.3 }); }
    v.airPitch = 0; v.flipAcc = 0;
  },
  onWall(v, wn, impact) { if (impact > 13 && v.ridden) this._throw(v, v.env, 'Wipeout!'); else if (impact > 3) v.speed = -v.speed * 0.25; },
  _throw(v, env, msg) {
    const p = env.ctx.player; if (!p || p.mounted !== v) return;
    const f = v.speed; v.speed = 0; v.body.vel.set(0, v.body.vel.y, 0); v.wheelie = false;
    try { p.dismount(true); p.vel.set(Math.sin(v.yaw) * f * 0.6, 9, Math.cos(v.yaw) * f * 0.6); env.ctx.game?.toast?.(msg); } catch (e) {}
    v.sfx('kick'); v.fx('star', v.pt(0, 1, 0.6), { count: 6 });
  },
  trick(v) { if (!v.body.grounded && v.spinT <= 0 && v.airT > 0.1) { v.spinT = 0.5; v._stunt('spin', v.has('hopper') ? 10 : 6); v.sfx('whoosh', { pitch: 1.2 }); } },
  verb(v, ctx) { if (!v.body.grounded) { this.trick(v); return; } v.horn(); },
  gauge(v) { if (v.wheelie) return { label: 'Wheelie', value: v.has('cruiser') ? 1 : clamp(1 - v.wheelieT / 3, 0, 1), color: 0x52d06a }; if (v.preload > 0) return { label: 'Preload', value: v.preload, color: 0xffd23f }; if (v.has('tall') && v.endo > 0.2) return { label: 'Careful!', value: v.endo / 0.55, color: 0xff6a5a, warn: true }; return null; },
  hints(v) { return [['jump', v.has('preload') ? 'Hold to preload, release to hop' : 'Hop'], ['crouch', 'Hold + throttle: wheelie'], ['trick', 'Spin in the air'], ['action', 'Get off']]; },
};
