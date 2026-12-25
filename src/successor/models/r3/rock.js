import { Model, THREE, V3, rng, clamp, mix, sstep, M, tint } from '../worldkit.js';
// A field boulder at rest: broad and low, widest near the ground, one high point off centre and one long slope down to a side stone in the grass.
// A dozen or so big flat planes in one stone colour, lit at the top and cooler at the foot, each plane one quiet tone, with a thin
// light edge on a few main ridges. Tall sizes are a leaning crag with a low stone at its foot, large sizes climb in steps. Rebuilt at every size, never stretched.
const STONE = 0xb7b3a7; // the one main colour; every other shade is worked out from it
const D2R = Math.PI / 180, DROP = 0.06, UP = V3(0, 1, 0), rgb = (c) => { const q = new THREE.Color(c); return [q.r, q.g, q.b]; }, BASE = rgb(STONE), rel = (c) => rgb(c).map((v, i) => v / BASE[i]);
const kLIT = rel(tint(STONE, 0.09, 0.12, -0.01)), kFOOT = rel(tint(STONE, -0.17, 0.14, 0.5)), kEDGE = rel(tint(STONE, 0.24, 0.2, -0.01));
const dims = ({ size: s } = {}) => (Array.isArray(s) ? s : [2, 1.2, 2]).map((v) => Math.max(0.4, v)); // the gallery passes a word for size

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
  const R = rng(seed * 57 + 3), F = faces(planes), E = [], near = (p) => planes.some((q) => q.seam && q.d - q.n.dot(p) < k * 2); // none that runs into a seam
  F.forEach((Q, i) => Q.forEach((a, q) => { const b = Q[(q + 1) % Q.length], j = a.f; if (j < i) return; const N = planes[i].n, m = planes[j].n, L = a.p.distanceTo(b.p); if (N.y < -0.1 || m.y < -0.1 || (a.p.y + b.p.y) / 2 < h * 0.3 || L < k * 7 || planes[i].seam || planes[j].seam || near(a.p) || near(b.p)) return; E.push({ a: a.p, b: b.p, N, m, L, w: L * (1 - N.dot(m)) * (0.3 + 2 * Math.abs(N.y - m.y)) }); }));
  const out = planes.slice(), back = (e) => e.N.z + e.m.z < 0; E.sort((a, b) => b.w - a.w); [...E.filter((e) => !back(e)).slice(0, n), ...E.filter(back).slice(0, n)].forEach(({ a, b, N, m, L }) => {
    const t = 0.38 + 0.24 * R(), cut = k * Math.tan(Math.acos(clamp(N.dot(m), -1, 1)) / 2) * (0.8 + 0.4 * R()), v = N.clone().multiplyScalar(1 - t).addScaledVector(m, t).normalize(), c = a.clone().add(b).multiplyScalar(0.5).addScaledVector(v, -cut); v.addScaledVector(b.clone().sub(a).normalize(), (R() < 0.5 ? -1 : 1) * cut * 0.5 / L).normalize(); out.push({ n: v, d: v.dot(c), edge: true }); });
  return out;
}

// Where two stones meet they rest flat against each other along one leaning plane, so the seam is one clean line and no faces cut through each other.
// The plane goes through the middle of the overlap; of a few turns and leans it takes the one that leaves the broadest faces and spares the tops.
const slim = (Q) => { let l = 0; for (const a of Q) for (const b of Q) l = Math.max(l, a.p.distanceTo(b.p)); return area(Q) / l; };
const tidy = (o) => { for (let go = true; go;) { go = false; const F = faces(o.planes), i = o.planes.findIndex((p, j) => !p.top && !p.seam && p.n.y > -0.9 && slim(F[j]) < (F[j].length ? 0.09 : 1) * o.size); if (i >= 0) { o.planes.splice(i, 1); go = true; } } }; // slivers of faces go
function rest(A, B) {
  const F = faces([...A.planes, ...B.planes]).flat(); if (F.length < 4) return; const [H, L] = A.h >= B.h ? [A, B] : [B, A], c = V3(), lo = V3(1e9, 1e9, 1e9), hi = V3(-1e9, -1e9, -1e9); F.forEach((q) => { c.add(q.p); lo.min(q.p); hi.max(q.p); }); c.divideScalar(F.length); hi.sub(lo); if (Math.min(hi.x, hi.y, hi.z) < 0.02) return;
  const t0 = Math.atan2(L.x - H.x, L.z - H.z), tops = (o, P) => { const Q = faces(P)[0]; return Q.length ? area(Q) : 0; }, was = [tops(H, H.planes), tops(L, L.planes)]; let best = null;
  for (const dt of [0, -14, 14, -28, 28]) for (const e of [10, 20]) { const n = dir(t0 + dt * D2R, e * D2R), d = n.dot(c), flat = (o, k) => o.planes.filter((p) => p.top || p.seam || p.n.y < -0.1 || p.n.dot(n) * k < 0.92), P = [[...flat(H, 1), { n, d, seam: true }], [...flat(L, -1), { n: n.clone().negate(), d: 0.004 - d, seam: true }]]; let s = Math.abs(dt) * 0.004;
    P.forEach((q, i) => { const o = i ? L : H, G = faces(q); s += 1.5 * (1 - (G[0].length ? area(G[0]) : 0) / Math.max(was[i], 1e-6)); G.forEach((Q) => { if (Q.length) s += Math.max(0, 0.16 - slim(Q) / o.size) * 2; }); }); if (!best || s < best.s) best = { s, P }; }
  H.planes = best.P[0]; L.planes = best.P[1]; const g = best.P[0].at(-1).n; for (const [o, k] of [[H, 1], [L, -1]]) o.planes = o.planes.filter((p) => p.seam || p.n.y > -0.1 || p.n.y < -0.9 || k * (p.n.x * g.x + p.n.z * g.z) < 0.3 * Math.hypot(p.n.x, p.n.z)); // and no hollow under the seam
}

// ---------------------------------------------------------------- which masses, where (metres)
const SMALL = 3.2;
function compose(opts = {}) {
  const [w, h, d] = dims(opts), seed = opts.seed ?? 3, R = rng(seed * 31 + 7), s0 = seed % 2 ? 1 : -1, L = [], shape = (i) => SHAPES[((seed + i) % 3 + 3) % 3];
  const put = (o) => { L.push({ k: seed * 5 + L.length, flip: s0, turn: (R() - 0.5) * 14, shape: shape(L.length), ...o }); };
  const wide = Math.max(w, d), thin = h / Math.min(w, d);
  if (thin > 1.25 && wide <= SMALL * 1.6) {
    put({ main: true, shape: CRAG, x: -s0 * w * 0.05, z: -d * 0.05, w: w * 0.88, h, d: d * 0.88, lean: [-s0 * w * 0.12, -d * 0.04] });
    put({ x: s0 * w * 0.24, z: d * 0.24, w: w * 0.56, h: Math.min(h * 0.3, w * 0.42), d: d * 0.52, shape: LOAF, foot: true });
  } else if (wide <= SMALL) {
    const s = clamp(wide * 0.31, 0.2, 0.8);
    put({ main: true, x: -s0 * w * 0.02, z: -d * 0.06, w: w * 0.96, h, d: d * 0.88 });
    put({ small: true, x: s0 * (w / 2 - s / 2), z: d / 2 - s * 0.45, w: s, h: Math.min(h * 0.32, s * 0.5), d: s * 0.86, shape: LOAF });
  } else {
    const nx = clamp(Math.round(w / Math.max(5.2, Math.min(d * 1.5, 9))), 1, 4), nz = clamp(Math.round(d / Math.max(5.2, Math.min(w * 1.5, 9))), 1, 4), cw = w / nx, cd = d / nz, hi = Math.floor(R() * nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = -w / 2 + (i + 0.5) * cw, z = -d / 2 + (j + 0.5) * cd, id = j * nx + i, f = id === hi ? 1 : 0.62 + 0.26 * R(), sx = (i + j) % 2 ? -s0 : s0, ox = nx > 1 ? 1.12 : 1, oz = nz > 1 ? 1.12 : 1, sh = (H, W, D) => (H > 1.25 * Math.min(W, D) ? { shape: CRAG } : {});
      const a = [cw * 0.74 * ox, h * f, cd * 0.84 * oz], b = [cw * 0.56 * ox, h * f * 0.52, cd * 0.72 * oz];
      put({ main: true, x: x - sx * cw * 0.13, z: z - cd * 0.07, w: a[0], h: a[1], d: a[2], shape: shape(L.length + 2), lean: [0, -a[2] * 0.05], ...sh(a[1], a[0], a[2]) });
      put({ x: x + sx * cw * 0.19, z: z + cd * 0.1, w: b[0], h: b[1], d: b[2], ...sh(b[1], b[0], b[2]) });
    }
    for (let j = 1; j < nz; j++) for (let i = 1; i < nx; i++) put({ x: -w / 2 + i * cw, z: -d / 2 + j * cd, w: cw * 0.76, h: h * 0.36, d: cd * 0.76 }); // no pit in the middle of a heap
  }
  for (const o of L) { o.planes = mass(o); o.size = Math.min(o.w, o.d, o.h * 1.5); tidy(o); if (o.small || o.foot) o.planes = o.planes.filter((p) => p.n.y > -0.1 || p.n.y < -0.9); }
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) if (!L[i].small && !L[j].small) rest(L[i], L[j]);
  for (const o of L) o.h = Math.max(...faces(o.planes).flat().map((q) => q.p.y)); // a seam may have taken the top off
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
    const P = wear(o.planes, seed + oi * 7, o.small ? k * 0.7 : k, o.h, o.small ? 1 : o.main ? 3 : 2), R = rng((seed + oi * 7) * 91 + 3);
    faces(P).forEach((Q, f) => { const glint = P[f].edge ? 0.99 + 0.12 * sstep(0.2, -0.4, P[f].n.z) : 1; const n = P[f].n, tone = 1 + (R() - 0.5) * 0.07, up = clamp(n.y * 0.5 + 0.5), X = (Math.abs(n.y) > 0.75 ? V3(1, 0, 0) : V3(n.z, 0, -n.x)), U = X.addScaledVector(n, -X.dot(n)).normalize(), W = n.clone().cross(U); if (Q.length < 3) return;
      const put = (p) => { const l = clamp(0.5 * sstep(0.45, 1, up) + 0.6 * p.y / Math.max(H * 0.6, o.h)); pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push(p.dot(U), p.dot(W)); for (let j = 0; j < 3; j++) col.push((P[f].edge ? mix(kFOOT[j], kEDGE[j], 0.75 + 0.25 * l) : mix(kFOOT[j], kLIT[j], l)) * tone * glint); };
      for (let i = 1; i < Q.length - 1; i++) for (const q of [Q[0], Q[i], Q[i + 1]]) put(q.p); });
  });
  const g = new THREE.BufferGeometry(), A = (k, a, s) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); A('position', pos, 3); A('normal', nor, 3); A('uv', uv, 2); A('color', col, 3); return g;
}

// ---------------------------------------------------------------- solid shapes: stacked boxes and cylinders with the area and the turn of the stone at that height
function outline(planes, y) {
  let P = [[-99, -99], [99, -99], [99, 99], [-99, 99]]; for (const { n, d } of planes) { if (Math.abs(n.y) > 0.999) continue; const c = d - n.y * y, S = (q) => n.x * q[0] + n.z * q[1] - c, o = []; P.forEach((a, i) => { const b = P[(i + 1) % P.length], u = S(a), v = S(b); if (u <= 0) o.push(a); if (u * v < 0) o.push([mix(a[0], b[0], u / (u - v)), mix(a[1], b[1], u / (u - v))]); }); P = o; }
  return P;
}
// The largest box that fits inside a level slice of the stone; from = a point it must reach past, to cover the side the first box leaves out
const inside = (P, x, z, slack) => P.every((a, i) => { const b = P[(i + 1) % P.length], u = b[0] - a[0], v = b[1] - a[1]; return (u * (z - a[1]) - v * (x - a[0])) / (Math.hypot(u, v) || 1) >= -slack; });
function boxes(P, slack) {
  let A = 0; P.forEach((a, i) => { const b = P[(i + 1) % P.length]; A += a[0] * b[1] - b[0] * a[1]; }); if (A < 0) P = [...P].reverse(); const X = P.map((p) => p[0]), Z = P.map((p) => p[1]), x0 = Math.min(...X), x1 = Math.max(...X), z0 = Math.min(...Z), z1 = Math.max(...Z), pts = [], out = []; for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) { const p = [mix(x0, x1, (i + 0.5) / 12), mix(z0, z1, (j + 0.5) / 12)]; if (inside(P, ...p, 0)) pts.push(p); }
  const holds = (b, p) => { const c = Math.cos(b.t), s = Math.sin(b.t), x = p[0] - b.x, z = p[1] - b.z; return Math.abs(x * c - z * s) <= b.w / 2 && Math.abs(x * s + z * c) <= b.d / 2; }, all = pts.length; let left = pts;
  while (out.length < 2 && left.length > all * 0.14) { let best = null;
    for (let i = 1; i < 8; i++) for (let j = 1; j < 8; j++) { const x = mix(x0, x1, i / 8), z = mix(z0, z1, j / 8); if (!inside(P, x, z, 0)) continue;
      for (let k = 0; k < 8; k++) for (const q of [0.35, 0.6, 1, 1.6, 2.8]) { const t = k * Math.PI / 16 * (q === 1 ? 1 : 2), c = Math.cos(t), s = Math.sin(t); let m = 1e9; // widest box of this shape that stays in
          for (const [u, v] of [[1, q], [1, -q], [-1, q], [-1, -q]]) { const ex = u * c + v * s, ez = -u * s + v * c; P.forEach((a, e) => { const b = P[(e + 1) % P.length], nx = b[1] - a[1], nz = a[0] - b[0], l = Math.hypot(nx, nz) || 1, g = (nx * ex + nz * ez) / l; if (g > 1e-6) m = Math.min(m, ((nx * (a[0] - x) + nz * (a[1] - z)) / l + slack) / g); }); }
          const b = { x, z, t, w: 2 * m, d: 2 * m * q }, n = left.filter((p) => holds(b, p)).length; if (n && (!best || n > best.n)) best = { ...b, n }; } }
    if (!best || best.n < all * 0.1) break; out.push(best); left = left.filter((p) => !holds(best, p)); }
  return out;
}
// Slabs of boxes, each cut to the stone's own outline near the top of the slab, so no corner stands out in the air
function hitbox(opts = {}) {
  const C = compose(opts), out = []; for (const o of C.list) { const n = o.small ? 1 : clamp(Math.ceil(o.h / 0.9) + 1, 2, 4);
    for (let i = 0; i < n; i++) { const y0 = o.h * i / n, y1 = o.h * (i + 1) / n, P = outline(o.planes, mix(y0, y1, n === 1 ? 0.8 : 0.75)); if (P.length < 3) continue;
      for (const b of boxes(P, 0.01)) out.push({ type: 'box', size: [b.w, y1 - y0, b.d], pos: [b.x, y0, b.z], rot: [0, b.t, 0] }); } }
  return out;
}

function build(opts = {}) {
  const m = new Model(); m.add(skinOf(compose(opts)), M(STONE, { glow: 0.07, rim: 0.1 }));
  return m.done({ ao: 0.4 });
}
export default {
  id: 'rock', label: 'Boulder', family: 'Scenery', size: [2, 1.2, 2], palette: [{ key: 'stone', label: 'Stone', design: '#b7b3a7' }],
  build, hitbox,
  variants: [
    { label: 'Default 2 x 1.2 x 2 m', opts: {} }, { label: 'Another cut', opts: { seed: 2 } }, { label: 'Small 0.9 m', opts: { size: [0.9, 0.6, 0.9] } },
    { label: 'Large 5 x 3 x 4 m', opts: { size: [5, 3, 4], seed: 1 } }, { label: 'Tall 1.8 x 4 x 1.8 m', opts: { size: [1.8, 4, 1.8] } },
  ],
  blurb: 'A broad boulder resting in the grass, cut in a few big flat faces. It has one high point with a small level top to stand on, a long slope down to a low stone beside it, one quiet stone colour and a thin light edge on its main ridges.',
  notes: 'A broad, settled field stone with a few big flat faces, a high point to one side with a small level top, one long slope and a low stone beside it. Resized, it is rebuilt and never stretched: tall ones become a leaning standing stone with a low one at its foot, large ones climb in steps from a low stone to a shelf to the top, the stones resting flat against each other, and the seed option gives another cut. All of the stone is solid.',
};
