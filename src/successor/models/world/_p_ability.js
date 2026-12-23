import { THREE, extrude, circlePts, starPts, rectPts, mergeGeos, TAU } from '../worldkit.js';
// Shared by the Ability Gate and the Ability Shrine: one plump white picture and one colour for every ability, so the picture on a gate
// is exactly the picture on the shrine that opens it. Pictures are drawn about 2 units across, centred.
export const ABILITY = {
  double_jump: ['Cloudstep Boots', 0x2f9bf5], spring: ['Spring Heels', 0x5cc83a], dash: ['Comet Dash', 0xff8420], wall_kick: ['Gripclaw Gloves', 0x17b89c], ground_pound: ['Anvil Drop', 0xf0464f],
  swim: ['Tidefins', 0x3f74ee], glide: ['Wisp Cape', 0xa77bf0], grapple: ['Snaplash', 0x35b34c], phase: ['Veilstep', 0xcf58e6], shrink: ['Pocket Charm', 0xff6aa8], reveal: ['Truesight Lantern', 0xffa81f],
  key: ['Key', 0xffa81f], boss: ['Boss', 0xf0464f], shard: ['Shards', 0x2fb4e6], flag: ['Flag', 0xff8420], star: ['Anything else', 0x9a63e0],
};
export const colorOf = (id) => (ABILITY[id] || ABILITY.star)[1];
// a fat line of even or changing width: w is half the width, or [start, end]
function line(p, w) {
  const [a, b] = Array.isArray(w) ? w : [w, w], n = p.length - 1, L = [], R = [];
  p.forEach(([x, y], i) => { const u = p[Math.max(0, i - 1)], v = p[Math.min(n, i + 1)], d = (q, s) => { const l = Math.hypot(s[0] - q[0], s[1] - q[1]) || 1; return [(s[0] - q[0]) / l, (s[1] - q[1]) / l]; };
    const e = i ? d(u, p[i]) : d(p[0], p[1]), f = i < n ? d(p[i], v) : e, k = 1 / Math.max(0.55, Math.sqrt((1 + e[0] * f[0] + e[1] * f[1]) / 2)), m = [e[0] + f[0], e[1] + f[1]], l = Math.hypot(...m) || 1, h = (a + (b - a) * i / n) * k;
    L.push([x - m[1] / l * h, y + m[0] / l * h]); R.push([x + m[1] / l * h, y - m[0] / l * h]); });
  return [...R, ...L.reverse()];
}
const move = (o, x, y, a = 0) => o.map(([p, q, r]) => [x + p * Math.cos(a) - q * Math.sin(a), y + p * Math.sin(a) + q * Math.cos(a), r]);
const chev = (y) => move([[0.72, -0.42], [0.72, -0.04], [0, 0.5], [-0.72, -0.04], [-0.72, -0.42], [0, 0.1]], 0, y);
const DRAW = { // each picture is a few closed outlines; { o, holes } when one has a hole
  double_jump: () => [chev(-0.4), chev(0.34)],
  spring: () => [[[0.6, 0.32], [0, 0.92], [-0.6, 0.32]], line([[-0.42, 0.08], [0.42, -0.14], [-0.42, -0.38], [0.42, -0.62], [-0.42, -0.86]], 0.11)],
  dash: () => [move(starPts(0.56, 0.31), 0.36, 0.34, 0.25), line([[-0.16, 0.6], [-0.8, 0.02]], [0.12, 0.05]), line([[-0.08, 0.1], [-0.84, -0.6]], [0.15, 0.05]), line([[0.3, -0.16], [-0.3, -0.76]], [0.12, 0.05])],
  wall_kick: () => [-0.52, 0, 0.52].map((x) => line([[x + 0.24, 0.8 - Math.abs(x) * 0.4], [x + 0.08, 0.1], [x - 0.24, -0.8 + Math.abs(x) * 0.4]], [0.17, 0.05])),
  ground_pound: () => [[[-0.88, 0.5], [-0.44, 0.02], [-0.18, -0.06], [-0.22, -0.3], [-0.5, -0.42], [-0.5, -0.66], [0.6, -0.66], [0.6, -0.42], [0.32, -0.3], [0.28, -0.06], [0.74, 0.12], [0.74, 0.6], [-0.4, 0.6], [-0.4, 0.5]]],
  swim: () => [[[-0.14, -0.84], [0.14, -0.84], [0.2, -0.24], [0.62, 0.0], [0.92, 0.64], [0.4, 0.66], [0, 0.36], [-0.4, 0.66], [-0.92, 0.64], [-0.62, 0.0], [-0.2, -0.24]]],
  glide: () => [[[-0.26, 0.8], [-0.88, -0.5], [-0.52, -0.42], [-0.32, -0.76], [0, -0.52], [0.32, -0.76], [0.52, -0.42], [0.88, -0.5], [0.26, 0.8], [0, 0.62]]],
  grapple: () => [line([[-0.12, 0.88], [-0.12, -0.24], [0.02, -0.56], [0.34, -0.62], [0.58, -0.38], [0.6, -0.02]], 0.14), [[0.24, -0.06], [0.96, -0.06], [0.6, 0.42]]],
  phase: () => [[...Array.from({ length: 9 }, (_, i) => { const a = Math.PI / 2 + i / 8 * Math.PI; return [Math.cos(a) * 0.82 - 0.06, Math.sin(a) * 0.82, i % 8 ? 0 : 0.05]; })], rectPts(0.2, 1.4, 0.2, 0), rectPts(0.2, 0.96, 0.58, 0)],
  shrink: () => [circlePts(0.2, 10), ...[0, 1, 2, 3].map((i) => move([[-0.3, 0.28], [0, -0.14], [0.3, 0.28]], -Math.sin(Math.PI / 4 + i * TAU / 4) * 0.62, Math.cos(Math.PI / 4 + i * TAU / 4) * 0.62, Math.PI / 4 + i * TAU / 4))],
  reveal: () => [line([[-0.26, 0.6], [-0.18, 0.9], [0.18, 0.9], [0.26, 0.6]], 0.07), [[-0.52, 0.32], [0.52, 0.32], [0.28, 0.64], [-0.28, 0.64]], [[-0.34, -0.5], [0.34, -0.5], [0.46, 0.2], [-0.46, 0.2]], rectPts(1.0, 0.24, 0, -0.74)],
  key: () => [{ o: move([...circlePts(0.4, 12)], 0, 0.46), holes: [move([...circlePts(0.17, 8)], 0, 0.46).reverse()] }, [[-0.12, 0.12], [-0.12, -0.9], [0.44, -0.9], [0.44, -0.66], [0.12, -0.66], [0.12, -0.5], [0.36, -0.5], [0.36, -0.26], [0.12, -0.26], [0.12, 0.12]]],
  boss: () => [[[-0.62, -0.62], [0.62, -0.62], [0.84, 0.44], [0.36, 0.08], [0, 0.72], [-0.36, 0.08], [-0.84, 0.44]]],
  shard: () => [[[0, -0.88], [0.52, -0.16], [0.36, 0.5], [0, 0.88], [-0.36, 0.5], [-0.52, -0.16]]],
  flag: () => [rectPts(0.2, 1.7, -0.46, 0), [[-0.3, -0.06], [0.72, 0.36], [-0.3, 0.8]]],
  star: () => [starPts(0.88, 0.5)],
};
// Big front and back faces are lit as calm planes, so no streaks run in from the rounded edge.
export function calm(g) { const p = g.attributes.position, n = g.attributes.normal; let hi = -9; for (let i = 0; i < p.count; i++) hi = Math.max(hi, p.getZ(i)); for (let i = 0; i < p.count; i += 3) for (const s of [1, -1]) if ([0, 1, 2].every((k) => s * p.getZ(i + k) > hi - 1e-4)) for (let k = 0; k < 3; k++) n.setXYZ(i + k, 0, 0, s); return g; }
// The picture as one solid `depth` thick, centred on z = 0, so it can go right through a slab and show on both faces.
export function picture(id, R, depth) {
  return calm(mergeGeos((DRAW[id] || DRAW.star)().map((e) => { const o = e.o || e, s = (l) => l.map(([x, y, r]) => [x * R, y * R, (r ?? 0.07) * R]); return extrude(s(o), depth, { bevel: 0.035, round: 0.05, steps: 1, bseg: 1, holes: (e.holes || []).map(s) }); })));
}
