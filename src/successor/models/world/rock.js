import { Model, THREE, V3, TAU, rng, clamp, mix, sstep, M, paint, tint, css, wrapDraw } from '../worldkit.js';
// Third round: a weathered stone that split along its own bedding. A few big unequal planes with narrow worn edges, one tilted crack that runs through
// everything, a flat top, a little moss over one rim. Bigger sizes are an outcrop of a few masses at different heights that share the same bedding tilt.
const STONE = 0xaaa498, MOSS = 0x5f9e2c; // the two main colours; every other shade is worked out from them
const LIT = tint(STONE, 0.155, 0.16, 0.0), COOL = tint(STONE, -0.12, 0.17, 0.51), WORN = tint(STONE, 0.29, 0.3, 0.015), CRACK = tint(STONE, -0.33, 0.08, 0.56), FOOT = tint(STONE, -0.27, 0.07, 0.12);
const D2R = Math.PI / 180, TILE = 2.4, DROP = 0.06, rgb = (c) => { const q = new THREE.Color(c); return [q.r, q.g, q.b]; }, BASE = rgb(STONE), rel = (c) => rgb(c).map((v, i) => v / BASE[i]);
const kLIT = rel(LIT), kCOOL = rel(COOL), kWORN = rel(WORN), kCRACK = rel(CRACK), kFOOT = rel(FOOT), UP = V3(0, 1, 0);
const dims = ({ size: s = [2, 1.2, 2] } = {}) => s.map((v) => Math.max(0.4, v));

// ---------------------------------------------------------------- paint
// Stone, 2.4 m a tile: broad flat dabs like chisel marks in close tones, a few hairline cracks with a lit lower lip
const stoneTex = () => paint('rock_stone', 256, 256, TILE, (g, w, h) => {
  g.fillStyle = css(STONE); g.fillRect(0, 0, w, h); const R = rng(17), cols = [tint(STONE, 0.08, 0.05, 0.01), tint(STONE, -0.07, 0.03, 0.55), tint(STONE, 0.04, 0.02), tint(STONE, -0.05, 0.05, 0.02)];
  for (let i = 0; i < 46; i++) { const x = R() * w, y = R() * h, r = 14 + R() * 34, n = 4 + (R() * 3 | 0), a0 = R() * 6, P = Array.from({ length: n }, (_, k) => { const a = a0 + (k + R() * 0.5) / n * TAU; return [Math.cos(a) * r * 1.35, Math.sin(a) * r * 0.75]; }); g.fillStyle = css(cols[i % 4], i % 4 === 1 ? 0.24 : 0.36); wrapDraw(g, w, h, () => { g.beginPath(); P.forEach(([a, b], k) => (k ? g.lineTo(x + a, y + b) : g.moveTo(x + a, y + b))); g.fill(); }); }
  for (const [x, y, a, l] of [[60, 70, 0.28, 62], [180, 170, -1.15, 26]]) { const c = Math.cos(a), s = Math.sin(a), at = (t, o) => [x + c * t * l - s * o, y + s * t * l + c * o]; // one long fine split and one short one, with a lit lower lip
    for (const [dy, col, k] of [[1.8, css(tint(STONE, 0.17, 0.1, 0.01), 0.45), 1], [0, css(CRACK, 0.42), 1]]) wrapDraw(g, w, h, () => { g.fillStyle = col; g.beginPath(); [[0, 0], [0.35, -3.2], [0.6, -0.6], [1, -3], [0.62, 1.2], [0.36, -1]].forEach(([t, o], i) => { const [p, q] = at(t, o * k); i ? g.lineTo(p, q + dy) : g.moveTo(p, q + dy); }); g.fill(); }); }
});
// Moss: a ragged strip of small round clumps, see-through round them. u = 1.6 m along the rim, v from the top (1) down the side (0)
const mossTex = () => paint('rock_moss', 256, 128, 0, (g, w, h) => {
  const R = rng(8), el = (x, y, rx, ry, c, a = 1) => { g.fillStyle = css(c, a); for (const ox of [-w, 0, w]) { g.beginPath(); g.ellipse(x + ox, y, rx, ry, 0, 0, 7); g.fill(); } }, S = Math.sin, k = TAU / w;
  const hi = (x) => h * (0.27 + 0.09 * S(x * k * 2 + 1) + 0.05 * S(x * k * 5)), lo = (x) => h * (0.72 + 0.11 * S(x * k * 3) + 0.06 * S(x * k * 7 + 2)); // the two wandering edges
  const body = (dy, c) => { g.fillStyle = css(c); for (let x = 0; x < w; x++) g.fillRect(x, hi(x) + dy, 1, lo(x) - hi(x)); for (let i = 0; i < 26; i++) { const x = (i + 0.5) * w / 26, r = 5 + ((i * 7) % 5) * 0.9; el(x, hi(x) + dy, r * 1.25, r, c); el(x, lo(x) + dy, r * 1.15, r * 1.1, c); } };
  body(4, tint(MOSS, -0.13, 0.05, 0.05)); body(0, MOSS);
  g.save(); g.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 90; i++) { const y = R() * h, t = 1 - y / h, r = 5 + R() * 7; el(R() * w, y, r * 1.3, r, R() < 0.4 + t * 0.35 ? tint(MOSS, 0.055, 0.04, -0.015) : tint(MOSS, -0.045, 0.02, 0.025), 0.4); } g.restore();
}, { repeat: true });

// ---------------------------------------------------------------- stone cutting
const dir = (t, e) => V3(Math.sin(t) * Math.cos(e), Math.sin(e), Math.cos(t) * Math.cos(e));
// Hand-set cuts: [direction round the stone, lean of the face (+ = faces up), how far out 0..1, at this share of the height]
const CUTS = [
  [[8, 9, 0.98, 0.25], [68, 15, 0.97, 0.25], [128, -4, 0.96, 0.4], [186, 8, 0.98, 0.3], [243, -5, 0.95, 0.45], [303, 17, 0.98, 0.25], [38, 43, 0.86, 0.78], [332, 38, 0.86, 0.64], [205, 48, 0.88, 0.82], [98, 60, 0.9, 0.86]],
  [[342, 9, 0.97, 0.32], [45, -5, 0.98, 0.45], [102, 13, 0.96, 0.28], [160, 14, 0.97, 0.3], [222, 5, 0.97, 0.35], [281, 6, 0.98, 0.36], [12, 50, 0.88, 0.8], [75, 40, 0.9, 0.74], [252, 44, 0.88, 0.78], [190, 58, 0.92, 0.86]],
  [[20, 12, 0.98, 0.3], [83, -6, 0.97, 0.42], [150, 8, 0.95, 0.34], [204, -5, 0.98, 0.42], [262, 10, 0.97, 0.3], [322, -8, 0.96, 0.44], [355, 42, 0.9, 0.74], [112, 47, 0.88, 0.8], [232, 38, 0.92, 0.76], [55, 58, 0.92, 0.86]],
];
// Planes of one mass, w x d in plan round (x, z), h high; q = quarter turns, top slopes nowhere: it is for standing on
function mass(k, w, h, d, x = 0, z = 0, { turn = 0, keep = 10 } = {}) {
  const slim = Math.min(1, 1.15 * Math.min(w, d) / h); // a tall stone keeps its shoulders near the top and leans no more than it can afford
  const a = w / 2, b = d / 2; return [{ n: UP.clone(), d: h, top: true }, { n: V3(0, -1, 0), d: DROP }, ...CUTS[((k % 3) + 3) % 3].slice(0, keep).map(([t, e0, f, y0]) => { const e = e0 > 30 ? e0 : e0 * slim * mix(0.5, 1, slim), y = e0 > 30 ? 1 - (1 - y0) * slim : y0, n = dir((t + turn) * D2R, e * D2R), l = Math.hypot(n.x, n.z), nx = n.x / l, nz = n.z / l, reach = mix(Math.hypot(nx * a, nz * b), Math.abs(nx) * a + Math.abs(nz) * b, 0.3) * (e0 > 30 ? f + 0.05 : f); return { n, d: (nx * (x + nx * reach) + nz * (z + nz * reach)) * l + n.y * y * h }; })];
}
// Corners of a convex solid given as planes; r pulls every plane in, to be grown back as a narrow chamfer
function solve(planes, r) {
  const n = planes.map((p) => p.n), d = planes.map((p) => p.d - r), F = planes.map(() => []), corners = [];
  for (let i = 0; i < n.length; i++) for (let j = i + 1; j < n.length; j++) for (let k = j + 1; k < n.length; k++) {
    const jk = n[j].clone().cross(n[k]), D = n[i].dot(jk); if (Math.abs(D) < 1e-4) continue;
    const p = jk.multiplyScalar(d[i]).addScaledVector(n[k].clone().cross(n[i]), d[j]).addScaledVector(n[i].clone().cross(n[j]), d[k]).divideScalar(D);
    if (n.some((q, a) => q.dot(p) > d[a] + 1e-5) || corners.some((q) => q.p.distanceTo(p) < 1e-4)) continue;
    const on = n.map((_, a) => a).filter((a) => Math.abs(n[a].dot(p) - d[a]) < 1e-4), c = { p, on }; corners.push(c); on.forEach((a) => F[a].push(c));
  }
  return { n, F, corners };
}
const around = (list, axis) => { const c = list.reduce((s, x) => s.add(x.q), V3()).divideScalar(list.length), u = V3(axis.y, axis.z, axis.x).cross(axis).normalize(), v = axis.clone().cross(u); return list.map((x) => { const q = x.q.clone().sub(c); return [x, Math.atan2(q.dot(v), q.dot(u))]; }).sort((a, b) => a[1] - b[1]).map((x) => x[0]); };

// ---------------------------------------------------------------- which masses, where (metres)
const SMALL = 3.2;
function compose(opts = {}) {
  const [w, h, d] = dims(opts), seed = opts.seed ?? 3, R = rng(seed * 31 + 7), s0 = seed % 2 ? 1 : -1, L = [], put = (o) => L.push({ k: seed, keep: 10, ...o });
  const wide = Math.max(w, d), tall = h >= 1.6 * Math.min(w, d);
  if (wide <= SMALL) {
    const s = Math.min(0.85, wide * 0.4); // the big stone, and the small one that fell off it
    if (tall) { put({ main: true, pin: true, x: -s0 * w * 0.12, z: -d * 0.08, w: w * 0.76, h, d: d * 0.84 }); put({ k: seed + 1, x: s0 * w * 0.2, z: d * 0.08, w: w * 0.6, h: h * 0.57, d: d * 0.8, turn: 180 }); } // a pinnacle that split lengthwise: one half stands lower
    else put({ main: true, x: -s0 * w * 0.04, z: -d * 0.04, w: w * 0.92, h, d: d * 0.92 });
    put({ k: seed + 2, small: true, x: s0 * (w / 2 - s / 2), z: d / 2 - s * 0.45, w: s, h: Math.min(h * 0.45, s * 0.62), d: s * 0.9, turn: 25, keep: 8 });
  } else {
    const nx = clamp(Math.round(w / Math.max(5.2, Math.min(d * 1.5, 9))), 1, 4), nz = clamp(Math.round(d / Math.max(5.2, Math.min(w * 1.5, 9))), 1, 4), cw = w / nx, cd = d / nz, hi = Math.floor(R() * nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = -w / 2 + (i + 0.5) * cw, z = -d / 2 + (j + 0.5) * cd, id = j * nx + i, f = id === hi ? 1 : 0.62 + 0.26 * R(), sx = (i + j) % 2 ? -s0 : s0, k = seed + id, ox = nx > 1 ? 1.12 : 1, oz = nz > 1 ? 1.12 : 1;
      put({ k, main: true, x: x - sx * cw * 0.15, z: z - cd * 0.16, w: cw * 0.7 * ox, h: h * f, d: cd * 0.68 * oz });
      put({ k: k + 1, x: x + sx * cw * 0.24, z: z + cd * 0.03, w: cw * 0.52 * ox, h: h * f * 0.66, d: cd * 0.72 * oz, turn: 12 });
      put({ k: k + 2, x: x - sx * cw * 0.12, z: z + cd * 0.24, w: cw * 0.6, h: h * f * 0.34, d: cd * 0.52, turn: 172, keep: 9 });
      if (!id) { const s = Math.min(1, cw * 0.2); put({ k: k + 3, small: true, x: x + sx * (cw / 2 - s / 2), z: z + cd / 2 - s * 0.45, w: s, h: Math.min(h * 0.3, s * 0.62), d: s * 0.9, turn: 25, keep: 8 }); } }
  }
  for (const o of L) o.planes = mass(o.k, o.w, o.h, o.d, o.x, o.z, o);
  // fit the whole thing exactly to the asked footprint
  const lo = [1e9, 1e9], hi = [-1e9, -1e9]; for (const o of L) for (const c of solve(o.planes, 0).corners) [c.p.x, c.p.z].forEach((v, i) => { lo[i] = Math.min(lo[i], v); hi[i] = Math.max(hi[i], v); });
  const S = [w / (hi[0] - lo[0]), d / (hi[1] - lo[1])], O = [-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2];
  for (const o of L) for (const p of o.planes) { const n = p.n, dd = p.d + n.x * O[0] + n.z * O[1]; n.x /= S[0]; n.z /= S[1]; const l = n.length(); n.divideScalar(l); p.d = dd / l; }
  return { list: L, w, h, d, seed };
}
// Beds: one tilted set of cracks through every mass. Each bed is weathered back or out by a few centimetres.
function beds({ list, h, w, d, seed }) {
  const R = rng(seed * 57 + 3), s = seed % 2 ? 1 : -1, dip = h < 2 ? 1.9 : 1, bed = V3(0.12 * s * dip, 1, 0.07 * s * dip).normalize(), at = [], out = [];
  let y = h < 0.95 ? 99 : h < 2 ? h * 0.6 : 0.9 + R() * 0.3; for (let i = 0; y < h; i++) { at.push(y); y += (i % 2 ? 0.7 + R() * 0.3 : 1.35 + R() * 0.7) * clamp(h / 4, 1, 2.2); } // thick and thin beds by turns
  const tall = list.some((o) => o.pin); // the halves of a pinnacle crack at different heights
  list.forEach((o, i) => {
    if (o.small) { out.push({ planes: o.planes, mass: o, seed: seed + i * 7, top: true, foot: true }); return; }
    const mid = V3(o.x, 0, o.z), lean = (Math.hypot(bed.x, bed.z) * Math.max(o.w, o.d)) / 2, Y = tall ? (o.main ? (h > 6 ? [h * 0.42, h * 0.8] : [h * 0.63]) : [o.h * 0.42]) : at.filter((v) => v < o.h - 0.24 - lean * 0.5 && v > 0.3), n = Y.length;
    const gone = o.planes.map(() => 0), k = Math.min(1, Math.min(w, d) / 2); for (let b = 0; b <= n; b++) { if (b) o.planes.forEach((p, j) => { gone[j] += Math.abs(p.n.y) > 0.4 ? 0 : ((j * 5 + b + i + seed) % 3 ? 0.012 : 0.11) * k * (n > 2 ? 0.6 : 1); }); const planes = o.planes.map((p, j) => (gone[j] ? { ...p, d: p.d - gone[j] } : p)); // most faces run through a crack; some have broken back to a ledge
      const plane = (N, v) => ({ n: N, d: N.dot(V3(0, v, 0)), joint: true }); if (b < n) planes.push(plane(bed.clone(), Y[b])); if (b > 0) planes.push(plane(bed.clone().negate(), Y[b - 1]));
      out.push({ planes, mass: o, seed: seed + i * 7 + b * 3, top: b === n, foot: b === 0, tone: [1, 1.05, 0.965][(b + i) % 3] }); }
  });
  return out;
}
// The outline of the stone at one height, as corners [x, z] each with the plane `f` of the side that starts there
function outline(planes, y) {
  let P = [[-99, -99], [99, -99], [99, 99], [-99, 99]].map((p) => ({ p, f: 0 }));
  planes.forEach(({ n, d }, f) => { if (Math.abs(n.y) > 0.999) return; const c = d - n.y * y, o = [], S = (q) => n.x * q.p[0] + n.z * q.p[1] - c; P.forEach((a, i) => { const b = P[(i + 1) % P.length], u = S(a), v = S(b); if (u <= 0) o.push(a); if (u * v < 0) { const t = u / (u - v), p = [mix(a.p[0], b.p[0], t), mix(a.p[1], b.p[1], t)]; o.push({ p, f: u <= 0 ? f : a.f }); } }); P = o; });
  return P;
}
// ---------------------------------------------------------------- mesh
function skinOf(blocks, H, r) {
  const pos = [], nor = [], uv = [], col = [];
  blocks.forEach((b) => {
    const { n, F, corners } = solve(b.planes, r), jt = b.planes.map((p) => !!p.joint), R = rng(b.seed * 91 + 3);
    const fr = n.map((N) => { const flat = Math.abs(N.y) > 0.75, a = b.seed * 1.7, s = flat ? V3(Math.cos(a), 0, Math.sin(a)) : V3(N.z, 0, -N.x).normalize(), u = s.addScaledVector(N, -s.dot(N)).normalize(); return { u, v: N.clone().cross(u), a: R() * TILE, b: R() * TILE, t: 1 + (R() - 0.5) * 0.13 }; });
    const put = ({ p, m, e = 0, j = 0 }, f) => { const q = fr[f], up = m.y * 0.5 + 0.5, w = clamp(sstep(0.4, 0.95, up) * 0.85 + 0.25 * p.y / H), k = clamp(0.62 * (1 - sstep(0, Math.min(H * 0.6, 1.2), p.y)) + 0.35 * (1 - up)), edge = e * (0.3 + 0.7 * sstep(-0.3, 0.6, m.y)) * 0.8, ft = 0.75 * (1 - sstep(-0.05, 0.1, p.y));
      pos.push(p.x, p.y, p.z); nor.push(m.x, m.y, m.z); uv.push(p.dot(q.u) + q.a, p.dot(q.v) + q.b);
      for (let c = 0; c < 3; c++) { let x = mix(mix(1, kLIT[c], w), kCOOL[c], k) * q.t * (b.tone ?? 1); x = mix(x, kWORN[c] * (0.72 + 0.28 * up), edge); x = mix(x, kFOOT[c], ft); col.push(mix(x, kCRACK[c], j)); } };
    const tri = (f, a, c, d) => { const flip = c.p.clone().sub(a.p).cross(d.p.clone().sub(a.p)).dot(V3().add(a.m).add(c.m).add(d.m)) < 0; for (const v of flip ? [a, d, c] : [a, c, d]) put(v, f); };
    // an edge against a crack is dark, except the lip that looks up; every other edge is worn pale
    const mark = (a, q) => (jt[a] || jt[q] ? ((jt[a] ? n[a].y : n[q].y) > 0.5 ? { e: 0.9 } : { j: 0.85 }) : { e: 1 });
    F.forEach((l, a) => { if (l.length < 3) return; const o = around(l.map((c) => ({ q: c.p, c })), n[a]), N = o.length, c0 = o.reduce((s, x) => s.add(x.q), V3()).divideScalar(N).addScaledVector(n[a], r), pair = (i) => { const x = o[i].c, y = o[(i + 1) % N].c; return x.on.find((e) => e !== a && y.on.includes(e)); };
      const E = o.map((_, i) => { const q = pair(i); return q == null ? { e: 0 } : mark(a, q); }), out = o.map((x) => x.q.clone().addScaledVector(n[a], r)), inn = out.map((p) => { const D = p.distanceTo(c0); return { p: p.clone().lerp(c0, Math.min(0.14, D * 0.42) / D), m: n[a] }; });
      for (let i = 0; i < N; i++) { const k = (i + 1) % N, s = { m: n[a], e: (E[i].e || 0) * 0.5, j: (E[i].j || 0) * 0.45 }, A = { ...s, p: out[i] }, B = { ...s, p: out[k] }; tri(a, A, B, inn[k]); tri(a, A, inn[k], inn[i]); if (i && i < N - 1) tri(a, inn[0], inn[i], inn[i + 1]);
        const q = pair(i); if (q != null && q > a) { const mid = n[a].clone().add(n[q]).normalize(), V = (z, f) => ({ p: z.q.clone().addScaledVector(n[f], r), m: n[f].clone().lerp(mid, 0.35).normalize(), ...E[i] }); tri(a, V(o[i], a), V(o[k], a), V(o[k], q)); tri(a, V(o[i], a), V(o[k], q), V(o[i], q)); } } });
    for (const c of corners) { const dark = c.on.some((a) => jt[a] && n[a].y < 0.5), L = around(c.on.map((a) => ({ q: n[a].clone(), a })), c.on.reduce((s, a) => s.add(n[a]), V3()).normalize()), V = L.map((x) => ({ p: c.p.clone().addScaledVector(n[x.a], r), m: n[x.a], ...(dark ? { j: 0.85 } : { e: 1 }) })); for (let i = 1; i < V.length - 1; i++) tri(L[0].a, V[0], V[i], V[i + 1]); }
  });
  return geo(pos, nor, uv, col);
}
function geo(pos, nor, uv, col) { const g = new THREE.BufferGeometry(), A = (k, a, s) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); A('position', pos, 3); A('normal', nor, 3); A('uv', uv, 2); if (col) A('color', col, 3); return g; }
// Moss: a strip that follows an outline of the stone for `len` metres round the direction `at`. On the rim it lies on the top and hangs down the faces;
// at the foot it climbs a hand's width up from the ground. It never reaches past the face it lies on.
function moss(b, at, len, { foot = false, reach = 0.3 } = {}) {
  const { planes } = b, t = foot ? -1 : planes.findIndex((p) => p.top), y = foot ? -0.02 : planes[t].d, P = outline(planes, y), N = P.length; if (N < 3) return null; const lift = 0.016, v3 = (p) => V3(p[0], y, p[1]), c0 = P.reduce((s, q) => s.add(v3(q.p)), V3()).divideScalar(N);
  const run = (p, v, skip) => { let m = 9; planes.forEach((q, i) => { const k = q.n.dot(v); if (!skip.includes(i) && i !== t && k > 1e-3) m = Math.min(m, (q.d - q.n.dot(p)) / k); }); return Math.max(0, m - 0.02); };
  const seg = P.map((q, i) => v3(q.p).distanceTo(v3(P[(i + 1) % N].p))), per = seg.reduce((a, c) => a + c, 0); len = Math.min(len, per * 0.6);
  let best = 9, mid = 0, acc = 0; P.forEach((q, i) => { for (let k = 0; k < 12; k++) { const p = v3(q.p).lerp(v3(P[(i + 1) % N].p), k / 12).sub(c0), da = Math.abs(Math.atan2(Math.sin(Math.atan2(p.x, p.z) - at), Math.cos(Math.atan2(p.x, p.z) - at))); if (da < best) { best = da; mid = acc + seg[i] * k / 12; } } acc += seg[i]; });
  const s0 = ((mid - len / 2) % per + per) % per, s1 = s0 + len, stops = [], sg = foot ? 1 : -1, along = (n) => V3(0, sg, 0).addScaledVector(n, -sg * n.y).normalize(); acc = 0;
  for (let i = 0; i < 2 * N; i++) { const q = P[i % N], q2 = P[(i + 1) % N], L = seg[i % N], a = acc, e = acc + L; acc = e; if (e <= s0 || a >= s1 || L < 1e-3) continue; const n = planes[q.f].n, prev = P[(i + N - 1) % N].f, A = v3(q.p), B = v3(q2.p);
    if (a > s0) { const m = planes[prev].n, v = m.clone().cross(n).normalize(); if (v.y * sg < 0) v.negate(); stops.push({ s: a, p: A, v, m: m.clone().add(n).normalize(), skip: [q.f, prev] }); }
    const n1 = Math.max(1, Math.round(L / 0.35)); for (let k = 0; k <= n1; k++) { const s = a + L * k / n1; if ((k === 0 || k === n1) || s <= s0 || s >= s1) continue; stops.push({ s, p: A.clone().lerp(B, k / n1), v: along(n), m: n, skip: [q.f] }); }
    for (const s of [s0, s1]) if (s > a && s < e) stops.push({ s, p: A.clone().lerp(B, (s - a) / L), v: along(n), m: n, skip: [q.f] }); }
  stops.sort((a, b) => a.s - b.s); const pos = [], nor = [], uv = [], rows = stops.map((s) => { const tp = sstep(-0.12, 0.3, Math.min(s.s - s0, s1 - s.s)), u = s.s / 1.6, W = Math.min(reach * tp / Math.max(0.7, Math.abs(s.v.y)), run(s.p, s.v, s.skip));
    if (foot) { const up = s.m.clone().addScaledVector(UP, 0.8).normalize(); return [[s.p.clone().addScaledVector(s.m, lift), up, 0.5, u], [s.p.clone().addScaledVector(s.v, W).addScaledVector(s.m, lift), up, 0.99, u]]; }
    const D = s.p.distanceTo(c0), a = Math.min(reach * 1.15 * tp, D * 0.6), half = s.m.clone().add(UP).normalize(); return [[s.p.clone().lerp(c0, a / D).addScaledVector(UP, lift), UP, 0.99, u], [s.p.clone().addScaledVector(half, 0.012), half, 0.5, u], [s.p.clone().addScaledVector(s.v, W).addScaledVector(s.m, lift), s.m, 0.01, u]]; });
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < rows[0].length - 1; j++) { const A = rows[i][j], B = rows[i + 1][j], C = rows[i + 1][j + 1], E = rows[i][j + 1]; for (const T of [[A, B, C], [A, C, E]]) { const flip = T[1][0].clone().sub(T[0][0]).cross(T[2][0].clone().sub(T[0][0])).dot(T[0][1].clone().add(T[1][1]).add(T[2][1])) < 0; for (const [p, m, v, u] of flip ? [T[0], T[2], T[1]] : T) { pos.push(p.x, p.y, p.z); nor.push(m.x, m.y, m.z); uv.push(u, v); } } }
  return pos.length ? geo(pos, nor, uv) : null;
}
// ---------------------------------------------------------------- solid shapes: boxes with the same area and centre as the stone at that height
const section = (planes, y) => { // [area, centre x, z, extents] of the cut at this height
  const P = outline(planes, y).map((q) => q.p); if (P.length < 3) return null; let A = 0, x = 0, z = 0; P.forEach((a, i) => { const b = P[(i + 1) % P.length], k = a[0] * b[1] - b[0] * a[1]; A += k; x += (a[0] + b[0]) * k; z += (a[1] + b[1]) * k; });
  const X = P.map((p) => p[0]), Z = P.map((p) => p[1]); return { a: Math.abs(A) / 2, x: x / 3 / A, z: z / 3 / A, w: Math.max(...X) - Math.min(...X), d: Math.max(...Z) - Math.min(...Z) }; };
function hitbox(opts = {}) {
  const C = compose(opts), B = beds(C), out = []; for (const o of C.list) { const slim = Math.min(1, 1.15 * Math.min(o.w, o.d) / o.h), cut = !o.main ? [0, 1] : slim < 0.6 ? [0, 0.38, 0.72, 1 - 0.13 * slim, 1] : [0, 1 - 0.36 * slim, 1 - 0.13 * slim, 1];
    const at = (y) => { const b = B.filter((q) => q.mass === o), c = b.find((q) => q.planes.every((p) => !p.joint || p.n.y * y + p.n.x * o.x + p.n.z * o.z <= p.d + 1e-6)) || b[b.length - 1]; return section(c.planes.filter((p) => !p.joint), y); }; // the bed that is really there at this height
    for (let i = 0; i < cut.length - 1; i++) { const y0 = cut[i] * o.h, y1 = cut[i + 1] * o.h, s = at(mix(y0, y1, i === cut.length - 2 && o.main ? 0.8 : !i && o.main ? 0.5 : 0.65)); if (!s) continue; const round = Math.abs(s.w - s.d) < Math.min(0.32, Math.min(s.w, s.d) * 0.3), k = 0.93 * Math.sqrt(s.a / (s.w * s.d));
      out.push(round ? { type: 'cylinder', size: [0.97 * Math.sqrt(s.a / Math.PI), y1 - y0], pos: [s.x, y0, s.z] } : { type: 'box', size: [s.w * k, y1 - y0, s.d * k], pos: [s.x, y0, s.z] }); } }
  return out;
}
export default {
  id: 'rock', label: 'Boulder', family: 'Scenery', size: [2, 1.2, 2], palette: [{ key: 'stone', label: 'Stone', design: '#a9a59f' }, { key: 'moss', label: 'Moss', design: '#5f9e2c' }],
  build(opts = {}) {
    const m = new Model(), C = compose(opts), B = beds(C), r = clamp(Math.min(C.w, C.h, C.d) * 0.026, 0.014, 0.045);
    m.add(skinOf(B, C.h, r), M(0xffffff, { tex: stoneTex(), emissive: COOL, glow: 0.07, rim: 0.12 }));
    const mat = M(0xffffff, { tex: mossTex(), alphaTest: 0.5, glow: 0.06, rim: 0.1 }), size = Math.min(C.w, C.d), s = C.seed % 2 ? 1 : -1, grow = (g) => g && m.add(g, mat, { shadow: false, ao: false });
    B.filter((b) => b.top && !b.mass.small).forEach((b, i) => { if (i % 3 < 2) grow(moss(b, s * (i ? 0.5 : -0.75), i ? 1.2 : clamp(size * 0.75, 0.6, 2.4), { reach: clamp(size * 0.16, 0.13, 0.3) })); });
    B.filter((b) => b.foot).forEach((b, i) => grow(moss(b, s * [0.2, 2.6, -1.1][i % 3] , clamp(size * 0.6, 0.5, 1.7), { foot: true, reach: clamp(size * 0.12, 0.1, 0.24) })));
    return m.done({ ao: 0.4 });
  },
  variants: [
    { label: 'Default 2 x 1.2 x 2 m', opts: {} }, { label: 'Another cut', opts: { seed: 2 } }, { label: 'Small 0.9 m', opts: { size: [0.9, 0.6, 0.9] } },
    { label: 'Large 5 x 3 x 4 m', opts: { size: [5, 3, 4], seed: 1 } }, { label: 'Tall 1.8 x 4 x 1.8 m', opts: { size: [1.8, 4, 1.8] } },
  ],
  hitbox,
  notes: 'A stone that has split along its own grain: a few big flat planes with narrow worn edges, one slanting crack, a flat top to stand on, a small piece fallen off beside it and a little moss over the rim. Resized, it is rebuilt and never stretched: long or wide ones become an outcrop with a high top, a shelf and a low step to climb, tall ones a split pinnacle, and the seed option gives another cut. All the stone is solid; the moss is only painted on.',
};
