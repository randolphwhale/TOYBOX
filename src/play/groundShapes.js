// Ground of a set shape: the Slope, the Hill and the Ring. (Any other outline: outlineShape.js.) Each is told once, here: how high it is (which its hitbox and its model are made from), and
// where the nearest spot of its surface is (which its pull is made from), so that they agree at every size and setting.
//   curve  Slope, 0..1: 0 rises evenly, 1 starts and ends level
//   dome   Hill, 0..1: 0 is a soft mound that runs out into the ground, 1 is half a ball
//   band   Ring, metres: how wide its land is, from the hole to the outline. round: 0..1: 0 a flat top with straight sides, 1 round like a donut
import { Vector3 as V } from 'three';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), Q = Math.PI / 2, NUDGE = 1e-3;
// The settings themselves, for the pieces and for a pull of the same shape (parts/gravityShape.js)
export const GROUND_SETTINGS = {
  slope: { curve: { type: 'number', label: 'Curve (%)', default: 0, min: 0, max: 100, step: 5, tip: '0 rises evenly. At 100 it starts and ends level, with the steep part in the middle.' } },
  hill: { dome: { type: 'number', label: 'Dome (%)', default: 0, min: 0, max: 100, step: 5, tip: '0 is a soft mound that runs out into the ground. 100 is a round dome.' } },
  ring: { band: { type: 'number', label: 'Land width (m)', default: 4.5, min: 0.5, max: 64, soft: [0.5, 16], hard: [0.5, 64], step: 0.5, unit: 'm', tip: 'How wide the land is, from the hole to the outer edge. It stays the same when you change the other sizes, as long as there is room for a hole.' },
    round: { type: 'number', label: 'Roundness (%)', default: 0, min: 0, max: 100, step: 5, tip: '0 has a flat top and straight sides. 100 is as round as a donut.' } },
  // any outline (outlineShape.js). poly and spine belong to a pull that was taken out of drawn land or Path Land
  drawn: { cornerR: { type: 'number', label: 'Corner rounding (m)', default: 1, min: 0, max: 6, step: 0.25, tip: 'How round its corners are. 0 is sharp.' }, poly: { type: 'poly', hidden: true }, spine: { type: 'poly', hidden: true } },
};
export const GROUND_PROPS = Object.values(GROUND_SETTINGS).flatMap(Object.keys);
export const GROUNDS = Object.keys(GROUND_SETTINGS);
export const groundSet = (p) => ({ curve: clamp((+p?.curve || 0) / 100, 0, 1), dome: clamp((+p?.dome || 0) / 100, 0, 1), band: +p?.band > 0 ? +p.band : 4.5, round: clamp((+p?.round || 0) / 100, 0, 1) });

// ---- how high they are. Slope: t = 0 at its low front .. 1 at its back -> 0..1
export const riseOf = (k) => (k ? (t) => t + k * (t * t * (3 - 2 * t) - t) : (t) => t);
// Hill: told by s = 0 at the top .. 1 at the rim: how far out it is there, and how high. fall(q) is its height at q, how far out
export const domeOut = (k, s) => (1 - k) * s + k * Math.sin(s * Q);
const domeUp = (k, s) => (1 - k) * (0.5 + 0.5 * Math.cos(Math.PI * s)) + k * Math.cos(s * Q);
const outBy = (k, s) => 1 - k + k * Q * Math.cos(s * Q), upBy = (k, s) => -(1 - k) * Q * Math.sin(Math.PI * s) - k * Q * Math.sin(s * Q);
export function fallOf(k) {
  if (!k) return (q) => (q >= 1 ? 0 : 0.5 + 0.5 * Math.cos(Math.PI * q)); if (k === 1) return (q) => (q >= 1 ? 0 : Math.sqrt(1 - q * q));
  return (q) => { if (q >= 1) return 0; let lo = 0, hi = 1, s = q; for (let i = 0; i < 12; i++) { const e = domeOut(k, s) - q; if (Math.abs(e) < 1e-9) break; if (e > 0) hi = s; else lo = s; const to = s - e / outBy(k, s); s = to > lo && to < hi ? to : (lo + hi) / 2; } return domeUp(k, s); };
}

// Ring: told by ovals that lie between its hole (k = 0) and its outline (k = 1). ringBand: the land's width, with room left for a hole
export const ringBand = (w, d, band) => clamp(band, Math.min(0.5, Math.min(w, d) * 0.2), Math.max(Math.min(w, d) * 0.2, Math.min(w, d) / 2 - Math.min(0.5, Math.min(w, d) * 0.1)));
// -> k at a place: below 0 in the hole, above 1 outside
export function ringShare(w, d, b, x, z) {
  if (w === d) return (Math.hypot(x, z) - w / 2) / b + 1; // (round: no search)
  const A = w / 2 - b, B = d / 2 - b; let lo = -Math.min(A, B) / b, hi = Math.max(2, Math.hypot(x, z) / b + 1), k = 0.5; x = Math.abs(x); z = Math.abs(z);
  for (let i = 0; i < 40; i++) { const a = A + b * k, c = B + b * k, e = (x / a) ** 2 + (z / c) ** 2 - 1; if (Math.abs(e) < 1e-10) break; if (e > 0) lo = k; else hi = k; const to = k + e / (2 * b * (x * x / a ** 3 + z * z / c ** 3) || 1e-9); k = to > lo && to < hi ? to : (lo + hi) / 2; } return k;
}
export const ringUp = (round, k) => 1 - round + round * Math.sqrt(Math.max(0, 1 - (2 * k - 1) ** 2));

// Where a function of one number that falls and then rises has its lowest place between a and b. slope: its derivative
function lowest(a, b, slope) {
  let fa = slope(a), fb = slope(b); if (fa >= 0) return a; if (fb <= 0) return b;
  let was = 0, m = a;
  for (let i = 0; i < 24 && b - a > 1e-8; i++) { const old = m; m = a - fa * (b - a) / (fb - fa); if (!(m > a && m < b)) m = (a + b) / 2; if (i && Math.abs(m - old) < 1e-8) return m; const f = slope(m); if (!f) return m; if (f < 0) { a = m; fa = f; if (was < 0) fb /= 2; was = -1; } else { b = m; fb = f; if (was > 0) fa /= 2; was = 1; } }
  return m;
}
// The nearest spot of an ellipse's line, in its own plane
function onOval(A, B, x, z, turns) {
  if (Math.abs(A - B) < 1e-6 * (A + B) || A < 1e-9 || B < 1e-9) { const l = Math.hypot(x, z); return l < 1e-9 ? [A, 0] : [A * x / l, B * z / l]; }
  const px = Math.abs(x), pz = Math.abs(z); let c = Math.SQRT1_2, s = Math.SQRT1_2;
  for (let i = 0; i < turns; i++) { const ex = (A * A - B * B) * c ** 3 / A, ez = (B * B - A * A) * s ** 3 / B, rx = A * c - ex, rz = B * s - ez, qx = px - ex, qz = pz - ez, r = Math.hypot(rx, rz), q = Math.hypot(qx, qz) || 1e-12;
    c = clamp((qx * r / q + ex) / A, 0, 1); s = clamp((qz * r / q + ez) / B, 0, 1); const l = Math.hypot(c, s) || 1; c /= l; s /= l; }
  return [A * c * (x < 0 ? -1 : 1), B * s * (z < 0 ? -1 : 1)];
}

// How far a place is from an oval's line, seen from above
export const ovalGap = (A, B, x, z) => { const p = onOval(A, B, x, z, 8); return Math.hypot(p[0] - x, p[1] - z); };

// ---- the nearest spot of the surface to v, for a solid that stands on y = 0: fills out with it, and returns whether v is inside
function slopeSolid(w, h, d, k) {
  const W = w / 2, D = d / 2, f = riseOf(k), fd = (t) => 1 + k * (6 * t * (1 - t) - 1);
  const curve = (q, y) => { // -> t of the nearest spot on the top
    if (!k) return clamp(((q + D) * d + y * h) / (d * d + h * h), 0, 1);
    let best = Infinity, at = 0; const n = 12; for (let i = 0; i <= n; i++) { const t = i / n, e = (t * d - D - q) ** 2 + (h * f(t) - y) ** 2; if (e < best) { best = e; at = i; } }
    return lowest(Math.max(0, at - 1) / n, Math.min(n, at + 1) / n, (t) => (t * d - D - q) * d + (h * f(t) - y) * h * fd(t)); };
  return (v, out) => {
    const q = -v.z, y = v.y, x = clamp(v.x, -W, W), within = q > -D && q < D && y > 0 && y < h * f((q + D) / d), t = curve(q, y), tq = t * d - D, ty = h * f(t);
    const gaps = [[Math.hypot(tq - q, ty - y), tq, ty], [Math.hypot(clamp(q, -D, D) - q, y), clamp(q, -D, D), 0], [Math.hypot(D - q, clamp(y, 0, h) - y), D, clamp(y, 0, h)]].reduce((a, b) => (b[0] < a[0] ? b : a));
    if (!within) { out.set(x, gaps[2], -gaps[1]); return false; }
    if (Math.abs(v.x) >= W) { out.set(x, y, v.z); return false; }
    if (W - Math.abs(v.x) < gaps[0]) out.set(v.x < 0 ? -W : W, y, v.z); else out.set(v.x, gaps[2], -gaps[1]); return true;
  };
}
function hillSolid(w, h, d, k) {
  const A = w / 2, B = d / 2, fall = fallOf(k), n = 12, spot = [0, 0];
  const ring = (s, v, turns = 5) => { const o = Math.max(1e-6, domeOut(k, s)), p = onOval(A * o, B * o, v.x, v.z, turns); spot[0] = p[0]; spot[1] = p[1]; return h * domeUp(k, s); };
  return (v, out) => {
    const off = Math.hypot(v.x / A, v.z / B), inside = off < 1 && v.y > 0 && v.y < h * fall(off); let best = Infinity, at = 0;
    for (let i = 0; i <= n; i++) { const y = ring(i / n, v, 2), e = (spot[0] - v.x) ** 2 + (spot[1] - v.z) ** 2 + (y - v.y) ** 2; if (e < best) { best = e; at = i; } }
    const s = lowest(Math.max(0, at - 1) / n, Math.min(n, at + 1) / n, (t) => { const y = ring(t, v), o = Math.max(1e-6, domeOut(k, t)); return ((spot[0] - v.x) * spot[0] + (spot[1] - v.z) * spot[1]) / o * outBy(k, t) + (y - v.y) * h * upBy(k, t); });
    const y = ring(s, v); out.set(spot[0], y, spot[1]); const gap = out.distanceTo(v);
    if (off < 1 && Math.abs(v.y) < gap) out.set(v.x, 0, v.z); return inside;
  };
}

function ringSolid(w, h, d, b, R) {
  const A = w / 2 - b, B = d / 2 - b, brim = h * (1 - R), n = 12, spot = [0, 0], up = new V();
  const at = (s, v, turns = 5) => { const k = 0.5 + 0.5 * Math.sin(s * Q), p = onOval(A + b * k, B + b * k, v.x, v.z, turns); spot[0] = p[0]; spot[1] = p[1]; return k; }, high = (s) => brim + h * R * Math.cos(s * Q);
  return (v, out) => {
    const k0 = ringShare(w, d, b, v.x, v.z), over = k0 > 0 && k0 < 1, inside = over && v.y > 0 && v.y < h * ringUp(R, k0); let best = Infinity, i0 = 0;
    for (let i = 0; i <= n; i++) { const s = i / n * 2 - 1, y = (at(s, v, 2), high(s)), e = (spot[0] - v.x) ** 2 + (spot[1] - v.z) ** 2 + (y - v.y) ** 2; if (e < best) { best = e; i0 = i; } }
    const s = lowest(Math.max(0, i0 - 1) / n * 2 - 1, Math.min(n, i0 + 1) / n * 2 - 1, (t) => { const k = at(t, v), a = A + b * k, c = B + b * k; return ((spot[0] - v.x) * spot[0] / a + (spot[1] - v.z) * spot[1] / c) * b * 0.5 * Q * Math.cos(t * Q) - (high(t) - v.y) * h * R * Q * Math.sin(t * Q); });
    at(s, v); out.set(spot[0], high(s), spot[1]); let gap = out.distanceTo(v);
    const take = (x, y, z) => { up.set(x, y, z); const g = up.distanceTo(v); if (g < gap) { gap = g; out.copy(up); } };
    for (const e of [-1, 1]) { at(e, v); take(spot[0], clamp(v.y, 0, brim), spot[1]); } if (over) take(v.x, 0, v.z); return inside;
  };
}

// Where a straight line down through a grown one meets it, above and below: [top, bottom] in metres, null beside it
export function groundColumn(s, x, z) {
  const c = new V(), v = new V(x, 0, z), gap = (y) => { v.y = y; return s.core(v, c).distanceTo(v) - s.r; }, h = s.size[1], down = (y, way) => { for (let i = 0; i < 80; i++) { const g = gap(y); if (g < 1e-5) return y; y += way * g; if (y < -0.01 || y > h + 0.01) return null; } return y; };
  const top = down(h, -1), low = top === null ? null : down(0, 1); return low === null || low > top ? null : [top, low];
}

// planet: true for one that Lad walks all the way round, with every edge rounded, else the very shape of the piece as ordinary land.
export function groundShape(kind, size, planet, set) {
  const [w, h, d] = size, { curve, dome, round, band: wide } = { curve: 0, dome: 0, round: 0, band: 4.5, ...set }, band = kind === 'ring' ? ringBand(w, d, wide) : 0, short = kind === 'ring' ? Math.min(h, band) : Math.min(w, h, d), base = { kind, size, curve, dome, round, band };
  const solid = (a, b, c, less = 0) => (kind === 'slope' ? slopeSolid(a, b, c, curve) : kind === 'ring' ? ringSolid(a, b, c, band - less, round) : hillSolid(a, b, c, dome));
  if (planet === true) { // a smaller one, grown by r
    const r = Math.min(Math.max(short * 0.25, 1.2), short * 0.3) * (kind === 'ring' ? 1 + round * 0.5 : 1), near = solid(w - 2 * r, h - 2 * r, d - 2 * r, 2 * r), // (a round ring is round underneath as well)
      at = new V(), low = new V();
    return { ...base, r, rad: () => r, core(v, out = new V()) { low.copy(v); low.y -= r; if (near(low, at)) { at.sub(low); const l = at.length() || 1; out.copy(v).addScaledVector(at, -NUDGE / l); } else { out.copy(at); out.y += r; } return out; } };
  }
  const r = Math.min(0.6, short * 0.2), near = solid(w, h, d), at = new V(), to = new V();
  return { ...base, r, rad: () => r, core(v, out = new V()) { // straight in from the nearest spot
    to.copy(v); const inside = near(to, at); let gap = at.distanceTo(to); if (gap < 1e-7) { to.x += 6e-5; to.y += 1e-4; to.z += 4e-5; const into = near(to, at), l = at.distanceTo(to) || 1; at.sub(to).multiplyScalar((into ? 1 : -1) / l); gap = 0; } else at.sub(to).multiplyScalar((inside ? 1 : -1) / gap); // at: now the way out
    return out.copy(v).addScaledVector(at, -Math.max(NUDGE, inside ? r - gap : r + gap)); } };
}
