// Wave 1 Camera stream. Frame-rate independent smoothing helpers for the camera rig (camera.md section 4).
// Every eased camera quantity uses a critically damped spring (smoothDamp), never a per-frame lerp, so the
// behaviour is identical at 30 / 60 / 144 Hz. A spring with smooth time T is ~95 % settled after 2.37 T:
// settle(t) converts a "95 % settled in t seconds" spec into a smooth time.
//
// smoothDamp(cur, target, st, smoothTime, dt, maxSpeed?) -> new value; st = { v } holds the velocity.
// smoothDampAngle(...)  same on angles (shortest way round).
// smoothSpring(cur, target, st, smoothTime, dt) -> smoothDamp without the overshoot clamp (no velocity steps)
// approachRate(cur, target, maxAccel, dt) -> rate limited value (used for yaw rates).
// SeededNoise(seed): deterministic smooth 1D value noise (camera shake; no Math.random in rig state).

export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
export const easeOutCubic = (t) => { t = clamp01(t); return 1 - (1 - t) ** 3; };
export function wrap(a) { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; }
export const lerpAngle = (a, b, t) => a + wrap(b - a) * t;
export const settle = (t) => t / 2.37;

export function smoothDamp(cur, target, st, smoothTime, dt, maxSpeed = Infinity) {
  if (!(dt > 0)) return cur;
  if (!(smoothTime > 1e-4)) { st.v = 0; return target; }
  const omega = 2 / smoothTime, x = omega * dt;
  const ex = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  let change = cur - target; const orig = target;
  const maxChange = maxSpeed * smoothTime;
  if (change > maxChange) change = maxChange; else if (change < -maxChange) change = -maxChange;
  target = cur - change;
  const temp = ((st.v || 0) + omega * change) * dt;
  st.v = ((st.v || 0) - omega * temp) * ex;
  let out = target + (change + temp) * ex;
  if ((orig - cur > 0) === (out > orig)) { out = orig; st.v = dt > 0 ? (out - orig) / dt : 0; }
  if (!Number.isFinite(out)) { st.v = 0; return orig; }
  return out;
}
// smoothSpring: the same critically damped spring WITHOUT smoothDamp's overshoot clamp. The clamp stops the value dead
// (velocity -> 0 in one frame) whenever it reaches a target that moved toward it -- a visible jerk when the target is
// itself moving (two-stage assists). Use it where a tiny overshoot is harmless and a velocity step is not (p1_camera).
export function smoothSpring(cur, target, st, smoothTime, dt) {
  if (!(dt > 0)) return cur;
  if (!(smoothTime > 1e-4)) { st.v = 0; return target; }
  const omega = 2 / smoothTime, x = omega * dt;
  const ex = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = cur - target, temp = ((st.v || 0) + omega * change) * dt;
  st.v = ((st.v || 0) - omega * temp) * ex;
  const out = target + (change + temp) * ex;
  if (!Number.isFinite(out)) { st.v = 0; return target; }
  return out;
}
export function smoothDampAngle(cur, target, st, smoothTime, dt, maxSpeed = Infinity) {
  const t = cur + wrap(target - cur);
  return wrap(smoothDamp(cur, t, st, smoothTime, dt, maxSpeed));
}
export function approachRate(cur, target, maxAccel, dt) {
  const d = target - cur, m = maxAccel * dt;
  return d > m ? cur + m : d < -m ? cur - m : target;
}

// deterministic smooth noise: value noise with smoothstep interpolation, own LCG (seeded)
export class SeededNoise {
  constructor(seed = 1) {
    let s = (seed >>> 0) || 1; this.v = new Float32Array(256);
    for (let i = 0; i < 256; i++) { s = (s * 1664525 + 1013904223) >>> 0; this.v[i] = (s / 4294967296) * 2 - 1; }
  }
  at(t) { const i = Math.floor(t), f = t - i, a = this.v[i & 255], b = this.v[(i + 1) & 255]; return a + (b - a) * smoothstep(f); }
}
