// Shared by sport_hoop and the team goals: one painted toy material, fat cord nets that really bend, and the springy timing after a score.
import { M, C, V3, V2, THREE, tube, clamp, sstep, smooth, metreUV, skinGrid, TAU } from '../worldkit.js';

// Every painted part shares one glossy white paint; its colour is baked in with `tone`, so a whole toy is one draw call per moving node.
export const toy = () => M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.035, rim: 0.16 });
export const cord = () => M(0xfff6de, { tex: 'cloth', glow: 0.26, emissive: 0xfff0d0 });
export const wave = (s, f, d) => Math.sin(s * f) * Math.exp(-s * d);  // damped spring, s = seconds since the score

// Parts of the infinite lines (direction angle `ang`, `gap` metres apart, centred on c) that lie inside a convex outline.
export function hatch(poly, gap, ang, c = [0, 0]) {
  const d = V2(Math.cos(ang), Math.sin(ang)), n = V2(-d.y, d.x), out = [], q = poly.map((p) => (p[0] - c[0]) * n.x + (p[1] - c[1]) * n.y), lo = Math.min(...q), hi = Math.max(...q);
  for (let k = Math.ceil(lo / gap - 0.5); (k + 0.5) * gap < hi; k++) {
    const o = (k + 0.5) * gap; if (o < lo + 0.05 || o > hi - 0.05) continue; const hit = [];
    for (let i = 0; i < poly.length; i++) { const j = (i + 1) % poly.length, a = q[i] - o, b = q[j] - o; if (a * b < 0 || (a === 0 && b !== 0)) { const t = a / (a - b); hit.push([poly[i][0] + (poly[j][0] - poly[i][0]) * t, poly[i][1] + (poly[j][1] - poly[i][1]) * t]); } }
    if (hit.length >= 2) { const s = (p) => p[0] * d.x + p[1] * d.y; hit.sort((x, y) => s(x) - s(y)); const a = hit[0], b = hit[hit.length - 1]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.12) out.push([a, b]); }
  }
  return out;
}
// Hang cords over a surface: at(a, b) -> Vector3. Rings follow the length, so the sag is smooth and short cords stay cheap.
export function net(m, node, lines, at, r = 0.024, step = 0.3, mat = cord()) {
  for (const [a, b] of lines) { const n = Math.max(2, Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]) / step)), pts = Array.from({ length: n + 1 }, (_, i) => at(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n)); m.add(tube(pts, r, r, { seg: 4, rings: n, caps: false, up: V3(0.31, 0.2, 0.93) }), mat, { in: node }); }
}
// Bend every mesh under a node: fn(v) moves the resting point in place. Only call it while something is moving.
export function bend(node, fn) {
  const v = V3(); node?.traverse((o) => { if (!o.isMesh) return; const p = o.geometry.attributes.position, u = o.geometry.userData; u.rest = u.rest || p.array.slice(); for (let i = 0; i < p.count; i++) { v.fromArray(u.rest, i * 3); fn(v); p.setXYZ(i, v.x, v.y, v.z); } p.needsUpdate = true; });
}
// Filled patch that lies on a curved face: outline [[x, y]...] seen from its middle, z = face(x, y) + lift, thinning to nothing at the rim.
export function patch(outline, face, lift = 0.012, { rings = 3, c = [0, 0], dome = 0 } = {}) {
  const n = outline.length, pos = [], P = (i, k) => { const q = k / rings, [x, y] = outline[(i + n) % n], X = c[0] + (x - c[0]) * q, Y = c[1] + (y - c[1]) * q; return [X, Y, face(X, Y) + lift + dome * (1 - q * q)]; };
  for (let i = 0; i < n; i++) for (let k = 0; k < rings; k++) { const a = P(i, k), b = P(i, k + 1), d = P(i + 1, k + 1), e = P(i + 1, k); pos.push(...a, ...b, ...d); if (k) pos.push(...a, ...d, ...e); }
  let area = 0; for (let i = 0; i < n; i++) { const a = outline[i], b = outline[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  if (area < 0) for (let i = 0; i < pos.length; i += 9) for (let j = 0; j < 3; j++) { const t = pos[i + 3 + j]; pos[i + 3 + j] = pos[i + 6 + j]; pos[i + 6 + j] = t; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); metreUV(g); return smooth(g, -1);
}
// One plump skin from left to right: at(x) -> [low edge, high edge, half thickness, z]. Whale flukes, fins, petals.
export const fin = (x0, x1, at, { seg = 10, rings = 16 } = {}) => skinGrid(seg, rings, (u, v) => { const x = x0 + (x1 - x0) * v, [lo, hi, t, z = 0] = at(x), a = u * TAU; return V3(x, (lo + hi) / 2 + Math.cos(a) * (hi - lo) / 2, z + Math.sin(a) * t); }, { capA: true, capB: true });
export const pop = (s, len = 0.9) => sstep(0, 0.16, s) * (1 - sstep(len * 0.55, len, s));
export { clamp, C };

// ------------------------------------------------------------------ team goals
// The frame, net and mat both goals share; each team adds its own animal, foot shape and net pattern.
export const G = { X: 2.13, Z: 0.5, Y: 2.25, T: 0.145, BACK: -0.82, SPACE: 0.42 };   // post centre, front plane, bar centre, post radius, back foot, cord spacing
// side profile of the net, from the bar over the top and down to the ground: [z, y]
const PROF = (() => { const c = new THREE.CatmullRomCurve3([V3(0, G.Y, G.Z - 0.05), V3(0, G.Y - 0.05, 0.05), V3(0, 1.94, -0.36), V3(0, 1.2, -0.63), V3(0, 0.1, G.BACK)], false, 'centripetal'); return { c, len: c.getLength() }; })();
export const profile = PROF;
export function goalNet(m, node, diamond, mat) {
  const { c, len } = PROF, W = G.X * 2, angs = diamond ? [Math.PI / 4, -Math.PI / 4] : [0, Math.PI / 2], gap = diamond ? 0.4 : 0.36, half = W / 2;
  const sag = (q) => Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, q))));
  const back = (a, b) => { const v = Math.min(1, Math.max(0, b / len)), p = c.getPointAt(v), s = sag(v) * sag((a + half) / W); return V3(a, p.y - 0.13 * s * (1 - v) - 0.02 * s, p.z - 0.05 * s * v * 2); };
  for (const g of angs) net(m, node, hatch([[-half, 0], [half, 0], [half, len], [-half, len]], gap, g, [0, diamond ? 0.2 : gap / 2]), back, 0.027, 0.55, mat);
  const poly = [[G.Z, 0.08], [G.Z, G.Y - 0.02], ...Array.from({ length: 7 }, (_, i) => { const p = c.getPointAt((i + 0.6) / 6.6 > 1 ? 1 : (i + 0.6) / 6.6); return [p.z, p.y]; })];
  for (const s of [-1, 1]) for (const g of angs) net(m, node, hatch(poly, gap, g, [G.Z, 0.08 + (diamond ? 0 : gap / 2)]), (z, y) => V3(s * (G.X + 0.05 * sag((z - G.BACK) / 1.3) * sag(y / 2.2)), y, z), 0.027, 0.7, mat);
}
// main = post colour, soft = the pale second colour
export function goalFrame(m, node, main, dark, { band = null } = {}) {
  const t = toy(), { X, Y, Z, T, BACK } = G, r = 0.3, path = []; // [x, y, angle of the outward side]: one skin, with its rings where the bends are
  for (const y of [0.01, 0.3, 0.65, 1.0, 1.35, 1.7, Y - r]) path.push([-X, y, Math.PI]);
  for (const k of [0.25, 0.5, 0.75, 1]) { const a = Math.PI - k * Math.PI / 2; path.push([-X + r + Math.cos(a) * r, Y - r + Math.sin(a) * r, a]); }
  path.push(...[1.2, 0.7, 0].map((x) => [-x, Y, Math.PI / 2])); for (const [x, y, a] of path.slice(0, -1).reverse()) path.push([-x, y, Math.PI - a]);
  m.add(skinGrid(10, path.length - 1, (u, v) => { const [x, y, a] = path[Math.round(v * (path.length - 1))], c = Math.cos(u * TAU) * T; return V3(x + Math.cos(a) * c, y + Math.sin(a) * c, Z + Math.sin(u * TAU) * T); }), t, { in: node, tone: main });
  // slimmer back frame: a hoop on each side that carries the net, and a rail on the ground
  for (const s of [-1, 1]) {
    m.add(tube([V3(s * X, Y - 0.02, Z), ...[0.18, 0.36, 0.54, 0.77].map((v) => PROF.c.getPointAt(v).setX(s * X)), V3(s * X, 0.09, BACK)], 0.075, undefined, { seg: 7, rings: 10, up: V3(1, 0, 0) }), t, { in: node, tone: dark });
    m.add(tube([V3(s * X, 0.085, Z), V3(s * X, 0.085, BACK)], 0.07, undefined, { seg: 7, rings: 2 }), t, { in: node, tone: dark });
    m.add(new THREE.SphereGeometry(0.13, 10, 7), t, { in: node, p: [s * X, 0.11, BACK], tone: main });
  }
  m.add(tube([V3(-X, 0.085, BACK), V3(X, 0.085, BACK)], 0.075, undefined, { seg: 7, rings: 5 }), t, { in: node, tone: dark });
  if (band) band(m, node, t);
}
// how the net takes a ball: a deep dent in the middle that springs back and shivers
export function dent(node, s) {
  const k = s < 0.12 ? sstep(0, 0.12, s) : Math.cos((s - 0.12) * 7.5) * Math.exp(-(s - 0.12) * 2.2);
  bend(node, (v) => { const w = Math.max(0, 1 - (v.x / G.X) ** 2), h = Math.max(0, Math.sin(Math.PI * Math.min(1, v.y / 2.15))), d = Math.max(0, Math.min(1, (0.35 - v.z) / 0.7)); const e = Math.exp(-((v.x - 0.25) ** 2) / 0.9 - ((v.y - 0.95) ** 2) / 0.6);
    v.z -= k * w * h * d * (0.1 + 0.42 * e); v.y += k * 0.05 * w * d * h * Math.sin(v.x * 4); v.x += k * 0.06 * Math.sign(v.x) * (1 - w) * h; });
}
export const goalHitbox = (crest = []) => [
  ...[-1, 1].map((s) => ({ type: 'box', size: [0.29, 2.38, 0.29], pos: [s * G.X, 0, G.Z], note: 'post' })),
  { type: 'box', size: [4.1, 0.29, 0.29], pos: [0, 2.105, G.Z], note: 'crossbar' }, ...crest,
  { type: 'box', size: [4.2, 0.1, 0.8], pos: [0, 2.03, 0.03], rot: [-0.3, 0, 0], bouncy: true, note: 'net roof, springy' },
  { type: 'box', size: [4.2, 2.0, 0.1], pos: [0, 0, -0.82], rot: [0.22, 0, 0], bouncy: true, note: 'net back, springy' },
  ...[-1, 1].flatMap((s) => [[2.08, 0.72, 0], [1.3, 0.3, -0.5]].map(([h, d, z]) => ({ type: 'box', size: [0.1, h, d], pos: [s * (G.X + 0.02), 0, z], bouncy: true, note: 'net side, springy' }))),
];
