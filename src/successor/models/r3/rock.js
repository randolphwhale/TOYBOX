import { Model, THREE, V3, rng, clamp, mix, sstep, M, tint, css, paint, wrapDraw, TAU } from '../worldkit.js';
// A field boulder at rest: broad and low, widest near the ground, one high point off centre and one long slope down to a side stone in the grass.
// A dozen or so big flat planes in one stone colour, lit at the top and cooler at the foot, with a few large soft patches of tone and a thin
// light edge on a few main ridges. Tall sizes are a leaning crag with a low stone at its foot, large sizes climb in steps. Rebuilt at every size, never stretched.
const STONE = 0xb7b3a7; // the one main colour; every other shade is worked out from it
const D2R = Math.PI / 180, DROP = 0.06, UP = V3(0, 1, 0), rgb = (c) => { const q = new THREE.Color(c); return [q.r, q.g, q.b]; }, BASE = rgb(STONE), rel = (c) => rgb(c).map((v, i) => v / BASE[i]);
const kLIT = rel(tint(STONE, 0.09, 0.12, -0.01)), kFOOT = rel(tint(STONE, -0.17, 0.14, 0.5)), kEDGE = rel(tint(STONE, 0.24, 0.2, -0.01));
const dims = ({ size: s } = {}) => (Array.isArray(s) ? s : [2, 1.2, 2]).map((v) => Math.max(0.4, v)); // the gallery passes a word for size

// The stone surface, 2.4 m a tile: a handful of large soft patches, a little lighter or cooler than the rest, all leaning one way. White-based
const TILE = 2.4, stoneTex = () => paint('rock_stone_calm', 128, 128, TILE, (g, w, h) => {
  g.fillStyle = '#f3f3f3'; g.fillRect(0, 0, w, h); const R = rng(23); g.filter = 'blur(1.6px)';
  for (let i = 0; i < 6; i++) { const x = R() * w, y = R() * h, rx = 26 + R() * 16, ry = rx * (0.42 + 0.2 * R()), P = Array.from({ length: 6 }, (_, k) => { const a = (k + R() * 0.7) / 6 * TAU; return [Math.cos(a) * rx, Math.sin(a) * ry]; }); g.fillStyle = css(i % 2 ? 0xffffff : 0xc4c2d2, i % 2 ? 0.5 : 0.27);
    wrapDraw(g, w, h, () => { g.translate(x, y); g.rotate(-0.42); g.beginPath(); P.forEach(([a, b], k) => (k ? g.lineTo(a, b) : g.moveTo(a, b))); g.fill(); }); }
  g.filter = 'none';
});

// ---------------------------------------------------------------- stone cutting
const dir = (t, e) => V3(Math.sin(t) * Math.cos(e), Math.sin(e), Math.cos(t) * Math.cos(e));
// Hand-set planes: [direction round the stone, lean of the face (+ faces up, - faces the ground), how far out 0..1, through this share of the height]
// The planes at the ground sit under a side plane, turned a little from it, so they meet in a slanting edge and not in points.
const LOAF = [ // high at the left end, one wide plane falling away to the front right
  [-82, 18, 1, 0.34], [-24, 12, 1, 0.3], [40, 10, 0.94, 0.24], [98, 10, 1, 0.26], [156, 12, 1, 0.28], [214, 18, 1, 0.32],
  [-6, -38, 1, 0.18], [80, -36, 1, 0.16], [184, -36, 1, 0.18],
  [42, 61, 1, 0.37], [-40, 44, 0.94, 0.6], [152, 50, 0.96, 0.5]];
const WEDGE = [ // high at the back left, one long slope down to the right
  [-86, 16, 1, 0.34], [-28, 12, 1, 0.3], [36, 10, 0.92, 0.24], [94, 8, 1, 0.24], [150, 12, 1, 0.28], [208, 16, 1, 0.32],
  [-30, -38, 1, 0.18], [60, -36, 1, 0.16], [170, -36, 1, 0.18],
  [74, 61, 1, 0.37], [-12, 50, 0.96, 0.48], [168, 48, 0.94, 0.56]];
const SHELL = [ // high at the right, a long slope down the left, broad behind
  [-94, 8, 1, 0.24], [-36, 10, 1, 0.26], [26, 12, 0.95, 0.3], [84, 16, 1, 0.34], [142, 14, 1, 0.3], [206, 10, 1, 0.26],
  [-52, -36, 1, 0.16], [36, -38, 1, 0.18], [164, -36, 1, 0.18],
  [-64, 58, 1, 0.3], [24, 50, 1, 0.42], [172, 52, 0.96, 0.5]];
const SHAPES = [WEDGE, LOAF, SHELL];
const CRAG = [ // a standing stone: five tapering sides, tucked at the foot, broken off on a slant
  [-26, 20, 1, 0.12], [52, 27, 1, 0.1], [122, 15, 0.99, 0.18], [190, 22, 0.99, 0.12], [264, 22, 1, 0.14],
  [20, -32, 1, 0.08], [140, -30, 1, 0.08], [262, -32, 1, 0.07],
  [66, 46, 0.84, 0.8]];
const area = (Q) => { const s = V3(); for (let i = 1; i < Q.length - 1; i++) s.add(Q[i].p.clone().sub(Q[0].p).cross(Q[i + 1].p.clone().sub(Q[0].p))); return s.length() / 2; };
// Planes of one mass, w x d in plan round (x, z), h high; the top is level, for standing on. lean = how far the top moves off its foot, in metres
function mass({ k, shape, w, h, d, x = 0, z = 0, turn = 0, flip = 1, lean = [0, 0] }) {
  const a = w / 2, b = d / 2, U = Math.min(a, b, h * 1.15), R = rng(k * 131 + 11), sy = 1.2 / h, L = [{ n: UP.clone(), d: h, top: true }, { n: V3(0, -1, 0), d: DROP }];
  for (const [t0, e, f, y] of shape) {
    const t = (flip * t0 + turn + (R() - 0.5) * 6) * D2R, q = dir(t, (e + (R() - 0.5) * 3) * D2R), l = Math.hypot(q.x, q.z), ux = q.x / l, uz = q.z / l, n = V3(q.x / U, q.y * (shape === CRAG && (e < 0 || e > 38) ? 1 / U : sy), q.z / U).normalize();
    const reach = mix(Math.hypot(ux * a, uz * b), Math.abs(ux) * a + Math.abs(uz) * b, 0.2) - (1 - f) * U, p = V3(x + ux * reach, y * h, z + uz * reach); // shear by the lean
    const s = V3(n.x, n.y - (n.x * lean[0] + n.z * lean[1]) / h, n.z), dd = n.dot(p), m = s.length(); L.push({ n: s.divideScalar(m), d: dd / m });
  }
  for (let i = 0; i < 40; i++) { const T = faces(L)[0]; if (T.length && area(T) > 0.24 * a * b) break; for (const p of L) if (p.n.y > 0.4 && !p.top) p.d += 0.12 * U; } // very thin or tall: lift the breaks until there is a level top
  return L;
}
// Faces of the convex solid behind these planes: for every plane its outline, each corner with the plane met along the edge that starts there
function faces(P) {
  return P.map((pl, i) => { const { n, d } = pl, u = V3(n.y, n.z, n.x).cross(n).normalize(), v = n.clone().cross(u), c = n.clone().multiplyScalar(d), B = 60; let Q = [[-B, -B], [B, -B], [B, B], [-B, B]].map(([a, b]) => ({ p: c.clone().addScaledVector(u, a).addScaledVector(v, b), f: -1 }));
    for (let j = 0; j < P.length && Q.length; j++) { if (j === i) continue; const o = P[j], S = (q) => o.n.dot(q.p) - o.d, s = Q.map(S); if (s.every((x) => x <= 1e-7)) continue; const N = []; Q.forEach((a, q) => { const w = (q + 1) % Q.length, A = s[q], C = s[w]; if (A <= 1e-7) N.push(a); if ((A <= 1e-7) !== (C <= 1e-7)) { const p = a.p.clone().lerp(Q[w].p, A / (A - C)); N.push({ p, f: A <= 1e-7 ? j : a.f }); } }); Q = N; }
    const out = Q.filter((a, q) => a.p.distanceTo(Q[(q + 1) % Q.length].p) > 1e-4); return out.length > 2 ? out : []; });
}
// A thin worn edge on a few main ridges: the longest, sharpest ones in the upper part. Every other edge stays a plain crisp crease.
function wear(planes, seed, k, h, n) {
  const R = rng(seed * 57 + 3), F = faces(planes), E = [];
  F.forEach((Q, i) => Q.forEach((a, q) => { const b = Q[(q + 1) % Q.length], j = a.f; if (j < i) return; const N = planes[i].n, m = planes[j].n, L = a.p.distanceTo(b.p); if (N.y < -0.1 || m.y < -0.1 || (a.p.y + b.p.y) / 2 < h * 0.3 || L < k * 7) return; E.push({ a: a.p, b: b.p, N, m, L, w: L * (1 - N.dot(m)) * (0.3 + 2 * Math.abs(N.y - m.y)) }); }));
  const out = planes.slice(), back = (e) => e.N.z + e.m.z < 0; E.sort((a, b) => b.w - a.w); [...E.filter((e) => !back(e)).slice(0, n), ...E.filter(back).slice(0, n)].forEach(({ a, b, N, m, L }) => {
    const t = 0.38 + 0.24 * R(), cut = k * Math.tan(Math.acos(clamp(N.dot(m), -1, 1)) / 2) * (0.8 + 0.4 * R()), v = N.clone().multiplyScalar(1 - t).addScaledVector(m, t).normalize(), c = a.clone().add(b).multiplyScalar(0.5).addScaledVector(v, -cut); v.addScaledVector(b.clone().sub(a).normalize(), (R() < 0.5 ? -1 : 1) * cut * 1.1 / L).normalize(); out.push({ n: v, d: v.dot(c), edge: true }); });
  return out;
}

// ---------------------------------------------------------------- which masses, where (metres)
const SMALL = 3.2;
function compose(opts = {}) {
  const [w, h, d] = dims(opts), seed = opts.seed ?? 3, R = rng(seed * 31 + 7), s0 = seed % 2 ? 1 : -1, L = [], shape = (i) => SHAPES[((seed + i) % 3 + 3) % 3];
  const put = (o) => { L.push({ k: seed * 5 + L.length, flip: s0, turn: (R() - 0.5) * 14, shape: shape(L.length), ...o }); };
  const wide = Math.max(w, d), slim = h / Math.min(w, d);
  if (slim > 1.25 && wide <= SMALL * 1.6) {
    put({ main: true, shape: CRAG, x: -s0 * w * 0.05, z: -d * 0.05, w: w * 0.88, h, d: d * 0.88, lean: [-s0 * w * 0.12, -d * 0.04] });
    put({ x: s0 * w * 0.24, z: d * 0.24, w: w * 0.56, h: Math.min(h * 0.3, w * 0.42), d: d * 0.52, shape: LOAF });
  } else if (wide <= SMALL) {
    const s = clamp(wide * 0.31, 0.2, 0.8);
    put({ main: true, x: -s0 * w * 0.02, z: -d * 0.06, w: w * 0.96, h, d: d * 0.88 });
    put({ small: true, x: s0 * (w / 2 - s / 2), z: d / 2 - s * 0.45, w: s, h: Math.min(h * 0.32, s * 0.5), d: s * 0.86, shape: LOAF });
  } else {
    const nx = clamp(Math.round(w / Math.max(5.2, Math.min(d * 1.5, 9))), 1, 4), nz = clamp(Math.round(d / Math.max(5.2, Math.min(w * 1.5, 9))), 1, 4), cw = w / nx, cd = d / nz, hi = Math.floor(R() * nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = -w / 2 + (i + 0.5) * cw, z = -d / 2 + (j + 0.5) * cd, id = j * nx + i, f = id === hi ? 1 : 0.62 + 0.26 * R(), sx = (i + j) % 2 ? -s0 : s0, ox = nx > 1 ? 1.12 : 1, oz = nz > 1 ? 1.12 : 1, sh = (H, W, D) => (H > 1.25 * Math.min(W, D) ? { shape: CRAG } : {});
      const a = [cw * 0.74 * ox, h * f, cd * 0.84 * oz], b = [cw * 0.56 * ox, h * f * 0.52, cd * 0.72 * oz];
      put({ main: true, x: x - sx * cw * 0.13, z: z - cd * 0.07, w: a[0], h: a[1], d: a[2], shape: shape(L.length + 2), lean: [0, -a[2] * 0.05], ...sh(a[1], a[0], a[2]) });
      put({ x: x + sx * cw * 0.22, z: z + cd * 0.1, w: b[0], h: b[1], d: b[2], ...sh(b[1], b[0], b[2]) });
    }
  }
  for (const o of L) o.planes = mass(o);
  // fit the whole thing exactly to the asked footprint
  const lo = [1e9, 1e9], hi = [-1e9, -1e9]; for (const o of L) for (const Q of faces(o.planes)) for (const c of Q) [c.p.x, c.p.z].forEach((v, i) => { lo[i] = Math.min(lo[i], v); hi[i] = Math.max(hi[i], v); });
  const S = [w / (hi[0] - lo[0]), d / (hi[1] - lo[1])], O = [-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2];
  for (const o of L) { o.x = (o.x + O[0]) * S[0]; o.z = (o.z + O[1]) * S[1]; for (const p of o.planes) { const n = p.n, dd = p.d + n.x * O[0] + n.z * O[1]; n.x /= S[0]; n.z /= S[1]; const l = n.length(); n.divideScalar(l); p.d = dd / l; } }
  return { list: L, w, h, d, seed, s0 };
}

// ---------------------------------------------------------------- mesh
// Each plane keeps one flat tone of the stone colour; the only gradient runs evenly from the lit top to the cooler foot.
function skinOf({ list, h: H, w, d, seed }) {
  const pos = [], nor = [], uv = [], col = [], k = 0.034 * clamp(Math.min(w, H * 1.4, d) * 0.5, 0.45, 1.5);
  list.forEach((o, oi) => {
    const P = wear(o.planes, seed + oi * 7, o.small ? k * 0.7 : k, o.h, o.small ? 1 : 3), R = rng((seed + oi * 7) * 91 + 3);
    faces(P).forEach((Q, f) => { const glint = P[f].edge ? 1.05 + 0.13 * sstep(0.2, -0.4, P[f].n.z) : 1; const n = P[f].n, tone = 1 + (R() - 0.5) * 0.07, up = clamp(n.y * 0.5 + 0.5), ou = R() * TILE, ov = R() * TILE, X = (Math.abs(n.y) > 0.75 ? V3(1, 0, 0) : V3(n.z, 0, -n.x)), U = X.addScaledVector(n, -X.dot(n)).normalize(), W = n.clone().cross(U); if (Q.length < 3) return;
      const put = (p) => { const l = clamp(0.5 * sstep(0.45, 1, up) + 0.6 * p.y / Math.max(H * 0.6, o.h)); pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push(p.dot(U) + ou, p.dot(W) + ov); for (let j = 0; j < 3; j++) col.push((P[f].edge ? mix(kFOOT[j], kEDGE[j], 0.75 + 0.25 * l) : mix(kFOOT[j], kLIT[j], l)) * tone * glint); };
      for (let i = 1; i < Q.length - 1; i++) for (const q of [Q[0], Q[i], Q[i + 1]]) put(q.p); });
  });
  const g = new THREE.BufferGeometry(), A = (k, a, s) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); A('position', pos, 3); A('normal', nor, 3); A('uv', uv, 2); A('color', col, 3); return g;
}

// ---------------------------------------------------------------- solid shapes: stacked boxes and cylinders with the area and the turn of the stone at that height
function outline(planes, y) {
  let P = [[-99, -99], [99, -99], [99, 99], [-99, 99]]; for (const { n, d } of planes) { if (Math.abs(n.y) > 0.999) continue; const c = d - n.y * y, S = (q) => n.x * q[0] + n.z * q[1] - c, o = []; P.forEach((a, i) => { const b = P[(i + 1) % P.length], u = S(a), v = S(b); if (u <= 0) o.push(a); if (u * v < 0) o.push([mix(a[0], b[0], u / (u - v)), mix(a[1], b[1], u / (u - v))]); }); P = o; }
  return P;
}
function section(planes, y) {
  const P = outline(planes, y); if (P.length < 3) return null; let A = 0, x = 0, z = 0; P.forEach((a, i) => { const b = P[(i + 1) % P.length], k = a[0] * b[1] - b[0] * a[1]; A += k; x += (a[0] + b[0]) * k; z += (a[1] + b[1]) * k; }); x /= 3 * A; z /= 3 * A; A = Math.abs(A) / 2; let best = null;
  for (let t = 0; t < 90; t += 7.5) { const c = Math.cos(t * D2R), s = Math.sin(t * D2R), X = P.map((p) => p[0] * c - p[1] * s), Z = P.map((p) => p[0] * s + p[1] * c), w = Math.max(...X) - Math.min(...X), d = Math.max(...Z) - Math.min(...Z); if (!best || w * d < best.w * best.d) best = { w, d, t: t * D2R }; }
  return { a: A, x, z, ...best };
}
function hitbox(opts = {}) {
  const C = compose(opts), out = []; for (const o of C.list) { const crag = o.shape === CRAG, cut = o.small ? [0, 1] : !o.main ? (o.h > 1.7 ? [0, 0.55, 1] : [0, 1]) : crag ? [0, 0.42, 0.8, 1] : [0, 0.42, 0.72, 1];
    for (let i = 0; i < cut.length - 1; i++) { const y0 = cut[i] * o.h, y1 = cut[i + 1] * o.h, last = i === cut.length - 2, s = section(o.planes, mix(y0, y1, cut.length === 2 ? 0.82 : last ? 0.72 : i ? 0.72 : 0.68)); if (!s) continue; const round = Math.min(s.w, s.d) / Math.max(s.w, s.d) > 0.8, k = 0.94 * Math.sqrt(s.a / (s.w * s.d));
      out.push(round ? { type: 'cylinder', size: [Math.sqrt(s.a / Math.PI), y1 - y0], pos: [s.x, y0, s.z] } : { type: 'box', size: [s.w * k, y1 - y0, s.d * k], pos: [s.x, y0, s.z], rot: [0, s.t, 0] }); } }
  return out;
}

function build(opts = {}) {
  const m = new Model(); m.add(skinOf(compose(opts)), M(STONE, { tex: stoneTex(), glow: 0.07, rim: 0.1 }));
  return m.done({ ao: 0.4 });
}
export default {
  id: 'rock', label: 'Boulder', family: 'Scenery', size: [2, 1.2, 2], palette: [{ key: 'stone', label: 'Stone', design: '#b7b3a7' }],
  build, hitbox,
  variants: [
    { label: 'Default 2 x 1.2 x 2 m', opts: {} }, { label: 'Another cut', opts: { seed: 2 } }, { label: 'Small 0.9 m', opts: { size: [0.9, 0.6, 0.9] } },
    { label: 'Large 5 x 3 x 4 m', opts: { size: [5, 3, 4], seed: 1 } }, { label: 'Tall 1.8 x 4 x 1.8 m', opts: { size: [1.8, 4, 1.8] } },
  ],
  blurb: 'A broad boulder resting in the grass, cut in a few big flat faces. It has one high point with a small level top to stand on, a long slope down to a low stone beside it, quiet painted stone and a thin light edge on its main ridges.',
  notes: 'A broad, settled field stone with a few big flat faces, a high point to one side with a small level top, one long slope and a low stone beside it. Resized, it is rebuilt and never stretched: tall ones become a leaning standing stone with a low one at its foot, large ones climb in steps from a low stone to a shelf to the top, and the seed option gives another cut. All of the stone is solid.',
};
