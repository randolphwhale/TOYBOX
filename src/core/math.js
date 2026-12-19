export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
// frame-rate independent exponential smoothing; smoothTime ~ time to close ~63%
export const damp = (a, b, smoothTime, dt) => lerp(a, b, 1 - Math.exp(-dt / Math.max(1e-5, smoothTime)));
export const approach = (v, target, delta) => (v < target ? Math.min(v + delta, target) : Math.max(v - delta, target));
export const wrapAngle = (a) => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
export const angleLerp = (a, b, t) => a + wrapAngle(b - a) * t;
export const angleApproach = (a, b, delta) => { const d = wrapAngle(b - a); return Math.abs(d) <= delta ? b : a + Math.sign(d) * delta; };
export const DEG = Math.PI / 180;
// part rotation -> radians: rot is quarter turns (0..3), yaw is extra degrees
export const partYaw = (part) => ((part.rot || 0) * Math.PI) / 2 + ((part.yaw || 0) * Math.PI) / 180;
// rotate [x,z] by yaw (three.js Y rotation convention: x' = x cos + z sin, z' = -x sin + z cos)
export const rotY = (x, z, yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw); return [x * c + z * s, -x * s + z * c]; };
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
