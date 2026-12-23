import { Model, THREE, V3, TAU, rng, clamp, mix, sstep, M, paint, picture, tint, css, wrapDraw } from '../worldkit.js';
// A field boulder: low and broad, widest a third of the way up, tucked in at the ground. A few big planes of clearly different size (one large face in
// front, a leaning plane beside a level one on top), edges worn unevenly, a lower shoulder grown onto one side and a small stone beside it.
// Tall sizes are a leaning crag with a shorter one at its foot, large sizes an outcrop of several boulders in steps. Rebuilt at every size, never stretched.
const STONE = 0xaaa498; // the one main colour; every other shade is worked out from it
const LIT = tint(STONE, 0.155, 0.16, 0.0), COOL = tint(STONE, -0.12, 0.17, 0.51), WORN = tint(STONE, 0.29, 0.3, 0.015), CRACK = tint(STONE, -0.25, 0.05, 0.56), FOOT = tint(STONE, -0.27, 0.07, 0.12);
const D2R = Math.PI / 180, TILE = 2.4, DROP = 0.06, rgb = (c) => { const q = new THREE.Color(c); return [q.r, q.g, q.b]; }, BASE = rgb(STONE), rel = (c) => rgb(c).map((v, i) => v / BASE[i]);
const kLIT = rel(LIT), kCOOL = rel(COOL), kWORN = rel(WORN), kFOOT = rel(FOOT), UP = V3(0, 1, 0);
const dims = ({ size: s = [2, 1.2, 2] } = {}) => s.map((v) => Math.max(0.4, v));

// ---------------------------------------------------------------- paint
// Stone, 2.4 m a tile: broad flat dabs like chisel marks in close tones
const stoneTex = () => paint('rock_stone', 256, 256, TILE, (g, w, h) => {
  g.fillStyle = css(STONE); g.fillRect(0, 0, w, h); const R = rng(17), cols = [tint(STONE, 0.08, 0.05, 0.01), tint(STONE, -0.07, 0.03, 0.55), tint(STONE, 0.04, 0.02), tint(STONE, -0.05, 0.05, 0.02)];
  for (let i = 0; i < 46; i++) { const x = R() * w, y = R() * h, r = 14 + R() * 34, n = 4 + (R() * 3 | 0), a0 = R() * 6, P = Array.from({ length: n }, (_, k) => { const a = a0 + (k + R() * 0.5) / n * TAU; return [Math.cos(a) * r * 1.35, Math.sin(a) * r * 0.75]; }); g.fillStyle = css(cols[i % 4], i % 4 === 1 ? 0.3 : 0.42); wrapDraw(g, w, h, () => { g.beginPath(); P.forEach(([a, b], k) => (k ? g.lineTo(x + a, y + b) : g.moveTo(x + a, y + b))); g.fill(); }); }
});
// Two cracks: a wedge that opens at the left and runs out in a few straight breaks, its lower lip lit
const crackTex = () => picture('rock_crack', 256, 128, (g) => {
  [[30, [[2, 5, 5.6], [22, -4, 5], [44, -15, 3], [60, -8, 9], [104, -15, -3], [122, -4, 7], [176, -9, -1], [192, -2, 4], [250, 3, 3.6]]], [94, [[2, -9, -8.4], [26, -6, 2], [50, -2, 13], [70, -10, 3], [128, 2, 11], [146, -5, 2], [210, 4, 7], [244, 1, 1.6]]]].forEach(([y0, P]) => {
    const poly = (dy, c) => { g.fillStyle = css(c); g.beginPath(); P.forEach(([x, a], i) => (i ? g.lineTo(x, y0 + a + dy) : g.moveTo(x, y0 + a + dy))); [...P].reverse().forEach(([x, , b]) => g.lineTo(x, y0 + b + dy)); g.fill(); }; poly(4.2, tint(STONE, 0.18, 0.14, 0.01)); poly(0, CRACK); });
});

// ---------------------------------------------------------------- stone cutting
const dir = (t, e) => V3(Math.sin(t) * Math.cos(e), Math.sin(e), Math.cos(t) * Math.cos(e));
// Hand-set planes: [direction round the stone, lean of the face (+ faces up, - faces the ground), how far out 0..1, through this share of the height]
const LOAF = [ // long and low like a loaf, the big face in front, steep on one side and falling away on the other
  [-14, 27, 1, 0.32], [64, 15, 0.99, 0.35], [124, 33, 0.99, 0.28], [184, 19, 1, 0.33], [244, 26, 0.99, 0.29], [302, 10, 1, 0.37],
  [22, -30, 0.99, 0.23], [98, -26, 1, 0.25], [172, -34, 0.99, 0.22], [262, -32, 1, 0.25], [330, -24, 0.985, 0.2],
  [70, 47, 0.72, 0.76], [218, 52, 0.76, 0.84], [326, 58, 0.74, 0.88], [100, 74, 0.3, 1.0]];
const WEDGE = [ // high at the back left, one long plane leaning down to the right
  [-28, 26, 1, 0.31], [38, 40, 0.98, 0.28], [100, 28, 1, 0.27], [168, 18, 0.99, 0.34], [230, 30, 0.98, 0.31], [288, 10, 1, 0.38],
  [8, -28, 1, 0.23], [76, -34, 0.99, 0.2], [150, -26, 1, 0.25], [222, -30, 0.99, 0.25], [305, -26, 1, 0.27],
  [78, 61, 0.42, 0.8], [202, 52, 0.72, 0.84]];
const SHELL = [ // a tortoise shell: broad, two big planes in front, up to a small crown
  [-34, 34, 1, 0.29], [36, 25, 0.99, 0.32], [98, 40, 0.99, 0.27], [160, 22, 1, 0.31], [222, 37, 0.98, 0.28], [280, 20, 1, 0.33],
  [6, -28, 1, 0.23], [110, -30, 0.99, 0.23], [186, -26, 0.99, 0.2], [270, -30, 1, 0.25],
  [14, 60, 0.6, 0.88], [146, 52, 0.62, 0.8]];
const SHAPES = [WEDGE, LOAF, SHELL];
const CRAG = [ // a standing stone: broad at the foot, tapering, broken off on a slant. Its sides taper with the height, its tuck and its breaks keep their angle
  [-26, 19, 1, 0.12], [58, 26, 1, 0.1], [118, 14, 0.99, 0.2], [186, 24, 0.99, 0.12], [264, 17, 1, 0.14],
  [20, -32, 1, 0.08], [140, -30, 1, 0.08], [262, -32, 1, 0.07],
  [70, 44, 0.9, 0.82], [345, 62, 0.8, 0.95]];
const centre = (Q) => Q.reduce((s, q) => s.add(q.p), V3()).divideScalar(Q.length), area = (Q) => { const s = V3(); for (let i = 1; i < Q.length - 1; i++) s.add(Q[i].p.clone().sub(Q[0].p).cross(Q[i + 1].p.clone().sub(Q[0].p))); return s.length() / 2; };
// Planes of one mass, w x d in plan round (x, z), h high; the top is level, for standing on. lean = how far the top moves off its foot, in metres
function mass({ k, shape, w, h, d, x = 0, z = 0, turn = 0, flip = 1, lean = [0, 0] }) {
  const a = w / 2, b = d / 2, U = Math.min(a, b, h * 1.15), R = rng(k * 131 + 11), sy = 1.2 / h, L = [{ n: UP.clone(), d: h, top: true }, { n: V3(0, -1, 0), d: DROP }];
  for (const [t0, e, f, y] of shape) {
    const t = (flip * t0 + turn + (R() - 0.5) * 12) * D2R, q = dir(t, (e + (R() - 0.5) * 5) * D2R), l = Math.hypot(q.x, q.z), ux = q.x / l, uz = q.z / l, n = V3(q.x / U, q.y * (shape === CRAG && (e < 0 || e > 38) ? 1 / U : sy), q.z / U).normalize();
    const reach = mix(Math.hypot(ux * a, uz * b), Math.abs(ux) * a + Math.abs(uz) * b, 0.32) - (1 - f) * U, p = V3(x + ux * reach, y * h, z + uz * reach); // shear by the lean
    const s = V3(n.x, n.y - (n.x * lean[0] + n.z * lean[1]) / h, n.z), dd = n.dot(p), m = s.length(); L.push({ n: s.divideScalar(m), d: dd / m });
  }
  for (let i = 0; i < 40; i++) { const T = faces(L)[0]; if (T.length && area(T) > 0.12 * a * b) break; for (const p of L) if (p.n.y > 0.4 && !p.top) p.d += 0.12 * U; } // very thin or tall: lift the breaks until there is a level top
  return L;
}
// Faces of the convex solid behind these planes: for every plane its outline, each corner with the plane met along the edge that starts there
function faces(P) {
  return P.map((pl, i) => { const { n, d } = pl, u = V3(n.y, n.z, n.x).cross(n).normalize(), v = n.clone().cross(u), c = n.clone().multiplyScalar(d), B = 60; let Q = [[-B, -B], [B, -B], [B, B], [-B, B]].map(([a, b]) => ({ p: c.clone().addScaledVector(u, a).addScaledVector(v, b), f: -1 }));
    for (let j = 0; j < P.length && Q.length; j++) { if (j === i) continue; const o = P[j], S = (q) => o.n.dot(q.p) - o.d, s = Q.map(S); if (s.every((x) => x <= 1e-7)) continue; const N = []; Q.forEach((a, q) => { const w = (q + 1) % Q.length, A = s[q], C = s[w]; if (A <= 1e-7) N.push(a); if ((A <= 1e-7) !== (C <= 1e-7)) { const p = a.p.clone().lerp(Q[w].p, A / (A - C)); N.push({ p, f: A <= 1e-7 ? j : a.f }); } }); Q = N; }
    const out = Q.filter((a, q) => a.p.distanceTo(Q[(q + 1) % Q.length].p) > 1e-4); return out.length > 2 ? out : []; });
}
// Weather one mass: every edge is worn back by its own amount, more at one end than the other, and a few corners are knocked off
function wear(planes, seed, k) {
  const R = rng(seed * 57 + 3), F = faces(planes), out = planes.slice(), at = new Map();
  F.forEach((Q, i) => Q.forEach((a, q) => { const b = Q[(q + 1) % Q.length], key = [a.p.x, a.p.y, a.p.z].map((v) => Math.round(v * 500)).join(); (at.get(key) || at.set(key, { p: a.p, on: [] }).get(key)).on.push(i); const j = a.f; if (j < i) return; const n = planes[i].n, m = planes[j].n, sharp = 1 - n.dot(m); const L = a.p.distanceTo(b.p); if (sharp < 0.03 || L < k * 5 || a.p.y < 0 && b.p.y < 0) return;
    const cut = k * Math.min(1, 0.35 + sharp) * (0.35 + 1.3 * R() * R()), along = b.p.clone().sub(a.p).normalize(), c = a.p.clone().add(b.p).multiplyScalar(0.5), t = 0.32 + 0.36 * R(), N = n.clone().multiplyScalar(1 - t).addScaledVector(m, t).normalize(), s = clamp((R() * 2 - 1) * 1.5, -0.85, 0.85), base = N.clone();
    c.addScaledVector(N, -Math.min(cut, L * 0.2)); N.addScaledVector(along, s * Math.min(cut, L * 0.2) / (L / 2)).normalize(); out.push({ n: N, d: N.dot(c), worn: 0.3 + 0.7 * R(), base }); }));
  const V = [...at.values()].filter((v) => v.p.y > 0.08 && v.p.y < planes[0].d + 1); V.sort((a, b) => a.p.x * 7.1 % 1 - b.p.x * 7.1 % 1);
  for (let i = 0; i < Math.min(3, V.length); i++) { const v = V[Math.abs(i * 5 + seed) % V.length], N = v.on.reduce((s, a) => s.addScaledVector(planes[a].n, 0.4 + R()), V3()).normalize(); out.push({ n: N, d: N.dot(v.p) - k * (1.6 + 2.6 * R()), chip: true }); }
  return out;
}

// ---------------------------------------------------------------- which masses, where (metres)
const SMALL = 3.2;
function compose(opts = {}) {
  const [w, h, d] = dims(opts), seed = opts.seed ?? 3, R = rng(seed * 31 + 7), s0 = seed % 2 ? 1 : -1, L = [], shape = (i) => SHAPES[((seed + i) % 3 + 3) % 3];
  const put = (o) => { L.push({ k: seed * 5 + L.length, flip: s0, turn: (R() - 0.5) * 26, shape: shape(L.length), ...o }); };
  const wide = Math.max(w, d), slim = h / Math.min(w, d);
  if (slim > 1.25 && wide <= SMALL * 1.6) {
    const s = Math.min(0.85, wide * 0.36);
    put({ main: true, shape: CRAG, x: -s0 * w * 0.03, z: -d * 0.07, w: w * 0.72, h, d: d * 0.84, lean: [-s0 * w * 0.27, -d * 0.05] });
    put({ shape: WEDGE, x: s0 * w * 0.18, z: d * 0.1, w: w * 0.64, h: Math.min(h * 0.42, w * 1.05), d: d * 0.72, turn: 15, lean: [-s0 * w * 0.06, 0] });
    put({ small: true, x: -s0 * (w * 0.3), z: d / 2 - s * 0.42, w: s, h: s * 0.55, d: s * 0.86 });
  } else if (wide <= SMALL) {
    const s = clamp(wide * 0.38, 0.2, 0.85);
    put({ main: true, turn: (R() - 0.5) * 14, x: -s0 * w * 0.03, z: -d * 0.03, w: w * 0.95, h, d: d * 0.94 });
    put({ x: s0 * w * 0.16, z: -d * 0.17, w: w * 0.68, h: h * 0.56, d: d * 0.66, turn: 40 });
    put({ small: true, x: s0 * (w / 2 - s / 2), z: d / 2 - s * 0.45, w: s, h: Math.min(h * 0.42, s * 0.56), d: s * 0.86 });
  } else {
    const nx = clamp(Math.round(w / Math.max(5.2, Math.min(d * 1.5, 9))), 1, 4), nz = clamp(Math.round(d / Math.max(5.2, Math.min(w * 1.5, 9))), 1, 4), cw = w / nx, cd = d / nz, hi = Math.floor(R() * nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = -w / 2 + (i + 0.5) * cw, z = -d / 2 + (j + 0.5) * cd, id = j * nx + i, f = id === hi ? 1 : 0.62 + 0.26 * R(), sx = (i + j) % 2 ? -s0 : s0, ox = nx > 1 ? 1.12 : 1, oz = nz > 1 ? 1.12 : 1, sh = (H, W, D) => (H > 1.25 * Math.min(W, D) ? { shape: CRAG } : {});
      const a = [cw * 0.72 * ox, h * f, cd * 0.7 * oz], b = [cw * 0.56 * ox, h * f * 0.64, cd * 0.74 * oz], c = [cw * 0.62, h * f * 0.33, cd * 0.54];
      put({ main: true, x: x - sx * cw * 0.13, z: z - cd * 0.14, w: a[0], h: a[1], d: a[2], ...sh(a[1], a[0], a[2]) });
      put({ x: x + sx * cw * 0.22, z: z + cd * 0.03, w: b[0], h: b[1], d: b[2], ...sh(b[1], b[0], b[2]) });
      put({ x: x - sx * cw * 0.1, z: z + cd * 0.23, w: c[0], h: c[1], d: c[2] });
      if (!id) { const s = Math.min(1, cw * 0.2); put({ small: true, x: x + sx * (cw / 2 - s / 2), z: z + cd / 2 - s * 0.45, w: s, h: Math.min(h * 0.3, s * 0.6), d: s * 0.9 }); } }
  }
  for (const o of L) o.planes = mass(o);
  // fit the whole thing exactly to the asked footprint
  const lo = [1e9, 1e9], hi = [-1e9, -1e9]; for (const o of L) for (const Q of faces(o.planes)) for (const c of Q) [c.p.x, c.p.z].forEach((v, i) => { lo[i] = Math.min(lo[i], v); hi[i] = Math.max(hi[i], v); });
  const S = [w / (hi[0] - lo[0]), d / (hi[1] - lo[1])], O = [-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2];
  for (const o of L) { o.x = (o.x + O[0]) * S[0]; o.z = (o.z + O[1]) * S[1]; for (const p of o.planes) { const n = p.n, dd = p.d + n.x * O[0] + n.z * O[1]; n.x /= S[0]; n.z /= S[1]; const l = n.length(); n.divideScalar(l); p.d = dd / l; } }
  return { list: L, w, h, d, seed, s0 };
}

// ---------------------------------------------------------------- mesh
function skinOf({ list, h: H, w, d, seed }) {
  const pos = [], nor = [], uv = [], col = [], unit = clamp(Math.min(w, H * 1.4, d) * 0.5, 0.35, 1.5), k = 0.03 * unit, step = clamp(Math.max(w, H, d) / 4, 0.24, 0.9);
  list.forEach((o, oi) => {
    const P = wear(o.planes, seed + oi * 7, o.small ? k * 0.55 : k), F = faces(P), R = rng((seed + oi * 7) * 91 + 3);
    F.forEach((Q, f) => { const n = P[f].n, r = [R(), R(), R(), R()]; if (Q.length < 3) return; const flat = Math.abs(n.y) > 0.75, a0 = seed + r[3] * 6, s = flat ? V3(Math.cos(a0), 0, Math.sin(a0)) : V3(n.z, 0, -n.x).normalize(), U = s.addScaledVector(n, -s.dot(n)).normalize(), W = n.clone().cross(U), tone = 1 + (r[2] - 0.5) * 0.13, ys = Q.map((q) => q.p.y), y0 = Math.min(...ys), yh = Math.max(0.05, Math.max(...ys) - y0), worn = P[f].worn, big = !worn && !P[f].chip && n.y > -0.9;
      const put = (p, e) => { const up = n.y * 0.5 + 0.5, l = clamp(sstep(0.4, 0.95, up) * 0.85 + 0.25 * p.y / H), c = clamp(0.62 * (1 - sstep(0, Math.min(H * 0.6, 1.2), p.y)) + 0.35 * (1 - up)), ft = 0.75 * (1 - sstep(-0.05, 0.1, p.y));
        pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push(p.dot(U) + r[0] * TILE, p.dot(W) + r[1] * TILE); for (let j = 0; j < 3; j++) { let x = mix(mix(1, kLIT[j], l), kCOOL[j], c) * tone * (big && !flat ? mix(0.9 + j * 0.025, 1.07, (p.y - y0) / yh) : 1); x = mix(x, kWORN[j] * (0.72 + 0.28 * up), e * (0.25 + 0.75 * sstep(-0.35, 0.55, n.y))); col.push(mix(x, kFOOT[j], ft)); } };
      const tri = (a, b, c) => { for (const v of [a, b, c]) put(v.p, v.e); };
      // the outline, cut into short steps so that the worn light along it can be uneven
      const O = []; Q.forEach((a, q) => { const b = Q[(q + 1) % Q.length], L = a.p.distanceTo(b.p), m = Math.max(1, Math.round(L / step)), other = a.f >= 0 ? P[a.f] : null, e = big ? 0.34 * (other?.worn ?? 0.2) : worn ? 0.9 * worn : 0.35; for (let i = 0; i < m; i++) O.push({ p: a.p.clone().lerp(b.p, i / m), e }); });
      const c0 = O.reduce((q, x) => q.add(x.p), V3()).divideScalar(O.length), N = O.length, mid = { p: c0, e: big ? 0 : O[0].e * 0.85 };
      const rad = Math.min(...O.map((q) => q.p.distanceTo(c0)));
      if (!big || rad < 0.16) { for (let i = 0; i < N; i++) tri(mid, O[i], O[(i + 1) % N]); return; }
      const ring = (g) => O.map((q, i) => { const D = q.p.distanceTo(c0); return { p: q.p.clone().lerp(c0, clamp(g(i, D), 0, 0.8)), e: 0 }; }), I = ring((i, D) => Math.min(0.4, unit * (0.035 + 0.11 * R() * R()) / D)), J = rad > 0.35 ? ring(() => 0.5) : null;
      const band = (A, B) => { for (let i = 0; i < N; i++) { const j = (i + 1) % N; tri(A[i], A[j], B[j]); tri(A[i], B[j], B[i]); } }; band(O, I); if (J) band(I, J); const T = J || I; for (let i = 0; i < N; i++) tri(mid, T[i], T[(i + 1) % N]); });
  });
  return geo(pos, nor, uv, col);
}
function geo(pos, nor, uv, col) { const g = new THREE.BufferGeometry(), A = (k, a, s) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); A('position', pos, 3); A('normal', nor, 3); A('uv', uv, 2); if (col) A('color', col, 3); return g; }
// Lay a painted mark on the stone: the stone's own triangles, seen along -`out`, cut to the size of the mark. It bends over every edge exactly as the stone does.
function mark(skin, at, out, right, sw, sh, [u0, v0, u1, v1], deep = 0.5) {
  const Z = out.clone().normalize(), X = right.clone().addScaledVector(Z, -right.dot(Z)).normalize(), Y = Z.clone().cross(X), P = skin.attributes.position, Nn = skin.attributes.normal, pos = [], nor = [], uv = [], n = V3();
  for (let i = 0; i < P.count; i += 3) { n.fromBufferAttribute(Nn, i); if (n.dot(Z) < 0.12) continue; let Q = [0, 1, 2].map((j) => { const q = V3().fromBufferAttribute(P, i + j).sub(at); return [q.dot(X) / sw, q.dot(Y) / sh, q.dot(Z) / deep]; });
    for (const ax of [0, 1, 2]) for (const s of [1, -1]) { const N = []; Q.forEach((a, k) => { const b = Q[(k + 1) % Q.length], A = 0.5 - a[ax] * s, B = 0.5 - b[ax] * s; if (A >= 0) N.push(a); if (A * B < 0) { const t = A / (A - B); N.push(a.map((v, m) => mix(v, b[m], t))); } }); Q = N; }
    for (let k = 1; k < Q.length - 1; k++) for (const q of [Q[0], Q[k], Q[k + 1]]) { const p = at.clone().addScaledVector(X, q[0] * sw).addScaledVector(Y, q[1] * sh).addScaledVector(Z, q[2] * deep + 0.007); pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push(mix(u0, u1, q[0] + 0.5), mix(v0, v1, q[1] + 0.5)); } }
  return pos.length ? geo(pos, nor, uv) : null;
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
  const C = compose(opts), out = []; for (const o of C.list) { const crag = o.shape === CRAG, cut = o.small ? [0, 1] : !o.main ? (o.h > 1.7 ? [0, 0.55, 1] : [0, 1]) : crag ? [0, 0.42, 0.8, 1] : [0, 0.5, 0.8, 1];
    for (let i = 0; i < cut.length - 1; i++) { const y0 = cut[i] * o.h, y1 = cut[i + 1] * o.h, last = i === cut.length - 2, s = section(o.planes, mix(y0, y1, cut.length === 2 ? 0.82 : last ? 0.72 : i ? 0.72 : 0.68)); if (!s) continue; const round = Math.min(s.w, s.d) / Math.max(s.w, s.d) > 0.8, k = 0.92 * Math.sqrt(s.a / (s.w * s.d));
      out.push(round ? { type: 'cylinder', size: [0.96 * Math.sqrt(s.a / Math.PI), y1 - y0], pos: [s.x, y0, s.z] } : { type: 'box', size: [s.w * k, y1 - y0, s.d * k], pos: [s.x, y0, s.z], rot: [0, s.t, 0] }); } }
  return out;
}

function build(opts = {}) {
  const m = new Model(), C = compose(opts), skin = skinOf(C);
  m.add(skin, M(0xffffff, { tex: stoneTex(), emissive: COOL, glow: 0.07, rim: 0.12 }));
    C.list.filter((o) => !o.small).forEach((o, i) => { if (i % 3 || C.seed % 4 === 0) return; // one cut in four is whole; the biggest stone of a group is cracked: from the middle of its highest front edge down into the largest plane
      const F = faces(o.planes), edge = (j) => { const Q = F[j]; let best = null, y = o.h * 0.72; Q.forEach((q, k) => { const p = Q[(k + 1) % Q.length].p, v = (q.p.y + p.y) / 2; if (q.f >= 0 && v > y && Math.abs(q.p.y - p.y) < 0.4 * q.p.distanceTo(p) && q.p.distanceTo(p) > 0.25 * Math.sqrt(area(Q)) && o.planes[j].n.dot(o.planes[q.f].n) < 0.82) { y = v; best = [q.p, p]; } }); return best; }, side = (j) => { const n = o.planes[j].n; return j < 2 || n.y > 0.85 || n.y < -0.05 || !edge(j) ? 0 : area(F[j]) * Math.max(0, n.z); }, f = F.reduce((b, _, j) => (side(j) > side(b) ? j : b), 2), Q = F[f]; if (!side(f) || o.w < 1.1) return;
      const n = o.planes[f].n, c = centre(Q), [a, b] = edge(f), flip = (b.x - a.x) * C.s0 > 0 ? 1 : -1, hi = a.clone().lerp(b, 0.5 + 0.16 * flip), r = c.clone().sub(hi).addScaledVector(b.clone().sub(a), 0.12 * flip), s = clamp(r.length() * 1.2, 0.3, 1.5);
      const g = mark(skin, hi.clone().addScaledVector(r.normalize(), s * 0.36), n.clone().addScaledVector(UP, 0.35), r, s, s * 0.3, C.seed % 2 ? [0, 0.5, 1, 1] : [0, 0, 1, 0.5], 0.4); if (g) m.add(g, M(0xffffff, { tex: crackTex(), alphaTest: 0.5, glow: 0.04, rim: 0.1, offset: 2 }), { shadow: false, ao: false }); });
  return m.done({ ao: 0.4 });
}
export default {
  id: 'rock', label: 'Boulder', family: 'Scenery', size: [2, 1.2, 2], palette: [{ key: 'stone', label: 'Stone', design: '#aaa498' }],
  build, hitbox,
  variants: [
    { label: 'Default 2 x 1.2 x 2 m', opts: {} }, { label: 'Another cut', opts: { seed: 2 } }, { label: 'Small 0.9 m', opts: { size: [0.9, 0.6, 0.9] } },
    { label: 'Large 5 x 3 x 4 m', opts: { size: [5, 3, 4], seed: 1 } }, { label: 'Tall 1.8 x 4 x 1.8 m', opts: { size: [1.8, 4, 1.8] } },
  ],
  blurb: 'A low, broad boulder with one big face in front, a level top to stand on and a small stone beside it. It is a new shape: the old one looked like a cut block with a lid, and its moss is gone because bare painted stone looked better.',
  notes: 'A low, broad field stone, widest near the ground and tucked in where it meets the grass. It has a few big planes of different size, unevenly worn edges, one short crack that dies out, a level top to stand on and a small stone beside it. Resized, it is rebuilt and never stretched: tall ones become a leaning standing stone with a shorter one at its foot, large ones an outcrop with a high top, a shelf and a low step to climb, and the seed option gives another cut. All of the stone is solid.',
};
