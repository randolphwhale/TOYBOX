// The Room: an open doll's house you furnish. Sized in metres by props (never scaled): boards, paper, windows and stones repeat.
// opts: size [w, h, d] (h = inside wall height above the floor), door 'front|back|left|right|none', cutaway, wall, floor (finish ids),
// windows (default true), outside (clapboard colour name), curtain (cloth colour). The wallpaper and floor meshes carry
// userData.fin = 'wall' | 'floor': set their .material = finish(id) to redecorate without rebuilding.
import { THREE, Model, M, mats, TAU, V3, ball, tube, extrude, heartPts, roundPath, smooth, spread, rng, tint, clamp, mix, metreUV, paint as painted } from '../worldkit.js';
import { finish, finishInfo } from './_home_finishes.js';

const T = 0.2, FLOOR = 0.2, LOW = 0.7, DOOR_W = 1.4, DOOR_H = 2.2, WIN_W = 1.3, WIN_Y = 0.92, WIN_H = 1.12, WIN_RISE = 0.24;
const OUT = { rose: [0xffab9c, 0x5f8fe6], butter: [0xffdf8e, 0xe8705c], sky: [0xa9cbff, 0xffc04a], mint: [0xb4e6bc, 0xe8788a], lilac: [0xcdb9f2, 0x5a9be0] };
const CREAM = 0xfff6e2, HONEY = 0xf4bb72, SIDES = ['back', 'left', 'right', 'front'];
const num = (v, d, a, b) => (Number.isFinite(+v) && v != null ? clamp(+v, a, b) : d);
function read(o = {}) {
  const s = o.size || [], W = num(o.w ?? s[0], 8, 4, 24), H = num(o.h ?? s[1], 3, 2.4, 8), D = num(o.d ?? s[2], 6, 4, 24), wall = o.wall || 'wall_clover';
  return { W, H, D, door: o.door || 'front', cut: o.cutaway !== false, wall, floor: o.floor || 'floor_pine', windows: o.windows !== false, outside: OUT[o.outside] || OUT.rose, cloth: o.curtain ?? finishInfo(wall).curtain };
}
// One wall seen from INSIDE: s runs left to right, +n points into the room. low = the cut-away front.
function wallOf(c, side) {
  const x = side === 'back' || side === 'front', len = x ? c.W : c.D, low = side === 'front' && c.cut, h = low ? LOW : c.H;
  const place = { back: [[0, 0, -c.D / 2 + T / 2], 0], front: [[0, 0, c.D / 2 - T / 2], Math.PI], left: [[-c.W / 2 + T / 2, 0, 0], Math.PI / 2], right: [[c.W / 2 - T / 2, 0, 0], -Math.PI / 2] }[side];
  // side walls swoop down to the low front in one round shoulder, so the camera and the sun get in
  const swoop = c.cut && !x ? { at: side === 'left' ? -1 : 1, rx: Math.min(1, c.D * 0.2), ry: Math.min(1.25, (c.H - LOW) * 0.62) } : null;
  const top = (s) => { if (!swoop) return h; const e = len / 2 - T * 0.5, q = clamp((s * swoop.at - (e - swoop.rx)) / swoop.rx); return h - swoop.ry * (1 - Math.sqrt(Math.max(0, 1 - q * q))); };
  const winW = x && len >= 7 ? 1.75 : WIN_W, holes = [], door = c.door === side;
  if (door) { const rise = low ? 0 : clamp(c.H - DOOR_H - 0.3, 0, 0.3); holes.push({ door: 1, x: 0, w: DOOR_W, y: -0.01, h: DOOR_H, rise }); }
  if (c.windows && !low) {
    const rows = Math.max(1, Math.floor((c.H + 0.1) / 2.9)), xs = [];
    if (door) { const l = len / 2 - DOOR_W / 2 - T; if (l > 2.05) for (const { x: q } of spread(l, 4.4)) for (const k of [-1, 1]) xs.push(k * (DOOR_W / 2 + 0.08 + l / 2 + q)); }
    else for (const { x: q } of spread(len - 2 * T, len < 9 ? len : 5)) xs.push(q);
    for (let r = 0; r < rows; r++) for (const q of xs) holes.push({ x: swoop && len < 5 ? q - swoop.at * 0.25 : q, w: winW, y: WIN_Y + r * 2.8, h: Math.min(WIN_H, c.H - WIN_Y - 0.52), rise: WIN_RISE, up: r });
  }
  return { side, x, len, low, h, place, swoop, top, holes, door };
}
const arch = (o, s) => o.y + o.h + o.rise * Math.sqrt(Math.max(0, 1 - ((s - o.x) / (o.w / 2)) ** 2));
const archPath = (o, n = 7) => Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI * (1 - i / n), x = o.x + Math.cos(a) * o.w / 2; return [x, o.rise ? o.y + o.h + Math.sin(a) * o.rise : o.y + o.h]; });

// ---- small mesh helpers
class Quads { // hand-laid faces with metre UVs
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; }
  tri(a, b, c, tone) { for (const v of [a, b, c]) { const k = v[6] ?? 1; this.p.push(v[0], v[1], v[2]); this.n.push(...v[3]); this.u.push(v[4], v[5]); this.c.push(tone.r * k, tone.g * k, tone.b * k); } } // v = [x, y, z, normal, u, v, brightness?]
  quad(a, b, c, d, tone = WHITE) { this.tri(a, b, c, tone); this.tri(a, c, d, tone); }
  done() { const g = new THREE.BufferGeometry(); for (const [k, l, s] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2], ['color', this.c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(l, s)); return g; }
}
const WHITE = new THREE.Color(1, 1, 1), col = (h) => new THREE.Color(h);
// Moulding: push a closed profile [[a, n]...] (a = to the left of travel, n = depth) along a path [[x, y]...] with mitred corners.
function sweep(path, prof, { closed = false, cos = 0.55 } = {}) {
  const N = path.length, K = prof.length, pos = [], uv = [], idx = [], rows = closed ? N + 1 : N, dir = (i, j) => { const x = path[j][0] - path[i][0], y = path[j][1] - path[i][1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; }; let v = 0;
  const per = [0]; for (let k = 1; k <= K; k++) per.push(per[k - 1] + Math.hypot(prof[k % K][0] - prof[k - 1][0], prof[k % K][1] - prof[k - 1][1]));
  for (let r = 0; r < rows; r++) {
    const i = r % N, a = closed || i > 0 ? dir((i - 1 + N) % N, i) : dir(i, i + 1), b = closed || i < N - 1 ? dir(i, (i + 1) % N) : a; let mx = -a[1] - b[1], my = a[0] + b[0]; const l = Math.hypot(mx, my) || 1; mx /= l; my /= l; const k0 = 1 / Math.max(0.35, mx * -a[1] + my * a[0]);
    if (r) v += Math.hypot(path[i][0] - path[(i - 1 + N) % N][0], path[i][1] - path[(i - 1 + N) % N][1]);
    for (let k = 0; k <= K; k++) { const q = prof[k % K]; pos.push(path[i][0] + mx * q[0] * k0, path[i][1] + my * q[0] * k0, q[1]); uv.push(per[k], v); }
  }
  const w = K + 1; for (let r = 0; r < rows - 1; r++) for (let k = 0; k < K; k++) { const a = r * w + k; idx.push(a, a + w, a + w + 1, a, a + w + 1, a + 1); }
  if (!closed) for (const [r, f] of [[0, 1], [rows - 1, 0]]) { const base = pos.length / 3; for (let k = 0; k < K; k++) { pos.push(...pos.slice((r * w + k) * 3, (r * w + k) * 3 + 3)); uv.push(prof[k][0], prof[k][1]); } for (let k = 1; k < K - 1; k++) f ? idx.push(base, base + k, base + k + 1) : idx.push(base, base + k + 1, base + k); }
  let vol = 0; const A = V3(), B = V3(), E = V3(); for (let i = 0; i < idx.length; i += 3) { A.fromArray(pos, idx[i] * 3); B.fromArray(pos, idx[i + 1] * 3); E.fromArray(pos, idx[i + 2] * 3); vol += A.dot(B.cross(E)); }
  if (vol < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return smooth(g.toNonIndexed(), cos);
}
const rprof = (a0, a1, n0, n1, r = 0.03, steps = 1) => roundPath([[a0, n0], [a1, n0], [a1, n1], [a0, n1]], r, steps); // rounded rectangle section
const run = (a, b, y = 0, step = 1.9) => { const o = [a], l = b - a; if (l > 0.7) { const n = Math.max(1, Math.round((l - 0.5) / step)); for (let i = 0; i <= n; i++) o.push(a + 0.25 + (l - 0.5) * i / n); } o.push(b); return o.map((x) => [x, y]); };
// The wall cut in regions beside, above and below its holes: [{ x0, x1, lo(s), hi(s), xs }]
function regions(w, a, b, y0, dx = 1) {
  const skinTop = (s) => w.top(s) - 0.04, out = [], hs = [...new Set(w.holes.map((o) => o.x))].sort((p, q) => p - q), cuts = (p, q, more = []) => { const o = new Set([p, q, ...more]); const n = Math.ceil((q - p) / dx); for (let i = 1; i < n; i++) o.add(mix(p, q, i / n)); if (w.swoop) { const e = (w.len / 2 - T / 2); for (let i = 0; i <= 8; i++) { const s = w.swoop.at * (e - w.swoop.rx + w.swoop.rx * Math.sin(i / 8 * Math.PI / 2)); if (s > p && s < q) o.add(s); } } return [...o].sort((x, y) => x - y); }; let p = a;
  for (const hx of hs) { const L = w.holes.filter((o) => o.x === hx).sort((i, j) => i.y - j.y), hw = L[0].w; out.push({ xs: cuts(p, hx - hw / 2), lo: () => y0, hi: skinTop }); p = hx + hw / 2;
    const ax = archPath(L[0]).map((q) => q[0]); let lo = () => y0; for (const o of L) { out.push({ xs: ax, lo, hi: () => o.y }); lo = (s) => arch(o, s); } out.push({ xs: ax, lo, hi: skinTop }); }
  out.push({ xs: cuts(p, b), lo: () => y0, hi: skinTop }); return out;
}

// Rounded box in 44 triangles: big flat faces, one soft bevel. Stands on y = 0 like rbox.
function chip(w, h, d, r = 0.03) {
  const q = new Quads(), H = [w / 2, h / 2, d / 2], S = [-1, 1], P = (ax, sx, sy, sz) => { const s = [sx, sy, sz], v = s.map((k, i) => k * (H[i] - (i === ax ? 0 : r))), n = s.map((k, i) => (i === ax ? k : k * 0.12)), l = Math.hypot(...n), u = w > h && w > d ? [ax === 2 ? v[1] : v[2], v[0]] : ax === 0 ? [v[2], v[1]] : ax === 1 ? [v[0], v[2]] : [v[0], v[1]]; return [v[0], v[1] + h / 2, v[2], n.map((k) => k / l), u[0], u[1]]; };
  const face = (l) => { const e = V3(l[1][0] - l[0][0], l[1][1] - l[0][1], l[1][2] - l[0][2]), f = V3(l[2][0] - l[0][0], l[2][1] - l[0][1], l[2][2] - l[0][2]), n = V3(...l[0][3]).add(V3(...l[1][3])).add(V3(...l[2][3])); if (e.cross(f).dot(n) < 0) l.reverse(); l.length === 4 ? q.quad(...l) : q.tri(...l, WHITE); };
  for (const s of S) { face([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => P(0, s, a, b))); face([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => P(1, a, s, b))); face([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => P(2, a, b, s))); }
  for (const a of S) for (const b of S) { face([P(0, a, b, -1), P(0, a, b, 1), P(1, a, b, 1), P(1, a, b, -1)]); face([P(0, a, -1, b), P(0, a, 1, b), P(2, a, 1, b), P(2, a, -1, b)]); face([P(1, -1, a, b), P(1, 1, a, b), P(2, 1, a, b), P(2, -1, a, b)]); for (const e of S) face([P(0, a, b, e), P(1, a, b, e), P(2, a, b, e)]); }
  return q.done();
}
// Puffy heart badge facing +z (F = 1) or -z (F = -1), rim on z = 0
function heart(s, d, F = 1) {
  const q = new Quads(), H = heartPts(s, 18), k = H.length; let area = 0; H.forEach((p, i) => { const e = H[(i + 1) % k]; area += p[0] * e[1] - e[0] * p[1]; }); if (area < 0) H.reverse();
  for (const f of [F]) for (let i = 0; i < k; i++) { const a = H[i], b = H[(i + 1) % k], v = (p, m, z, r) => { const l = Math.hypot(p[0], p[1]) || 1, n = V3(p[0] / l * r, p[1] / l * r, f).normalize().toArray(); return [p[0] * m, p[1] * m, z * f, n, p[0], p[1]]; }, A = v(a, 1, 0, 1.6), B = v(b, 1, 0, 1.6), E = v(b, 0.72, d / 2, 0.35), F = v(a, 0.72, d / 2, 0.35), O = v([0, 0], 1, d / 2, 0); if (f > 0) { q.quad(A, B, E, F); q.tri(F, E, O, WHITE); } else { q.quad(B, A, F, E); q.tri(E, F, O, WHITE); } }
  return q.done();
}
// four painted clapboards, 0.24 m each: a shadow under every lap, a bright lower edge, a few soft strokes. 1.92 x 0.96 m
const clapTex = () => painted('home_clap', 256, 256, [1.92, 0.96], (g, w, h) => { const R = rng(4); for (let i = 0; i < 4; i++) { const y = i * h / 4, H = h / 4, q = g.createLinearGradient(0, y, 0, y + H); const k = [0, 5, -4, 3][i]; for (const [t, v] of [[0, 178], [0.1, 206], [0.2, 236], [0.8, 247], [0.9, 255], [1, 255]]) q.addColorStop(t, `rgb(${v + k},${v - 5 + k},${v - 2 + k})`); g.fillStyle = q; g.fillRect(0, y, w, H); for (let s = 0; s < 5; s++) { g.fillStyle = s % 2 ? 'rgba(255,255,255,0.3)' : 'rgba(150,90,110,0.09)'; g.beginPath(); g.roundRect(R() * w * 0.6, y + 18 + R() * (H - 28), 40 + R() * 60, 3, 1.5); g.fill(); } g.fillStyle = 'rgba(120,64,84,0.5)'; g.fillRect(0, y, w, 3); } });

export default {
  id: 'home_room', label: 'Room', family: 'Furniture', size: [8, 3, 6],
  build(opts = {}) {
    const c = read(opts), { W, D, H } = c, m = new Model(), paint = M(0xffffff, { tex: 'paint', emissive: 0xc8a48e, glow: 0.3 }), siding = M(c.outside[0], { tex: clapTex(), emissive: tint(c.outside[0], -0.2, 0, -0.01), glow: 0.34 }), wood = M(0xffffff, { tex: 'wood', emissive: 0x8a5a3a, glow: 0.2 }), cloth = M(0xffffff, { tex: 'cloth', side: THREE.DoubleSide, emissive: tint(c.cloth, -0.1), glow: 0.2 }), glass = mats.glass(0xcdf1ff, 0.38), paper = finish(c.wall), boards = finish(c.floor);
    const accent = c.outside[1], R = rng(11);
    // ---- floor (one quiet surface, cut finer near the walls so they can shade it) and the plain underside
    { const q = new Quads(), X = run(-W / 2 + T / 2, W / 2 - T / 2).map((p) => p[0]), Z = run(-D / 2 + T / 2, D / 2 - T / 2).map((p) => p[0]), up = [0, 1, 0], f = (x, z) => [x, FLOOR, z, up, x + W / 2, -z];
      for (let i = 0; i < X.length - 1; i++) for (let j = 0; j < Z.length - 1; j++) q.quad(f(X[i], Z[j + 1]), f(X[i + 1], Z[j + 1]), f(X[i + 1], Z[j]), f(X[i], Z[j])); m.add(q.done(), boards);
      const u = new Quads(), dn = [0, -1, 0], e = (x, z) => [x, 0.01, z, dn, x, z]; u.quad(e(-W / 2, -D / 2), e(W / 2, -D / 2), e(W / 2, D / 2), e(-W / 2, D / 2)); m.add(u.done(), paint, { tone: 0xc9a27c, ao: false }); }
    for (const side of SIDES) wall(wallOf(c, side));
    // ---- corner posts
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const low = sz > 0 && c.cut, y1 = low ? FLOOR + LOW + 0.1 : FLOOR + H + 0.02, x = sx * (W / 2 - 0.055), z = sz * (D / 2 - 0.055);
      m.add(chip(0.24, y1, 0.24, 0.045), paint, { p: [x, 0, z], tone: CREAM });
      m.add(chip(0.33, 0.1, 0.33, 0.035), paint, { p: [x, y1 - 0.02, z], tone: accent }); m.add(chip(0.33, 0.3, 0.33, 0.05), paint, { p: [x, 0, z], tone: 0xe9dcc6 });
      if (!low) { m.add(ball(0.13, 10, 7), paint, { p: [x, y1 + 0.17, z], tone: accent }); }
    }
    const g = m.done({ ao: 0.5, reach: 0.4 });
    g.traverse((o) => { if (o.isMesh) o.userData.fin = o.material === paper ? 'wall' : o.material === boards ? 'floor' : undefined; });
    g.userData.roomInner = { W: W - 2 * T, D: D - 2 * T, H, floorY: FLOOR }; return g;

    function side0(w) { return w.side === (c.door === 'back' ? 'right' : 'back'); }
    function wall(w) {
      const { len, low, swoop, holes } = w, put = (geo, mat, x = 0, y = 0, n = 0, o = {}) => { geo.translate(x, y + FLOOR, n); m.add(geo, mat, { ...o, p: w.place[0], r: [0, w.place[1], 0] }); };
      const L = len / 2, door = holes.find((o) => o.door);
      // wallpaper
      { const q = new Quads(), inn = [0, 0, 1]; for (const r of regions(w, -L + T * 0.9, L - T * 0.9, 0)) for (let i = 0; i < r.xs.length - 1; i++) { const a = r.xs[i], b = r.xs[i + 1], la = r.lo(a), lb = r.lo(b), ha = r.hi(a), hb = r.hi(b), Y = [-0.01, 0.3, 0.75, 1.6, 2.4, 3.4, 5, 6.5, 9];
        for (let j = 0; j < Y.length - 1; j++) { const v = (x, y, lo, hi) => { const yy = clamp(y, lo, Math.max(lo, hi)); return [x, yy, T / 2, inn, x, yy]; }, A = v(a, Y[j], la, ha), B = v(b, Y[j], lb, hb), E = v(b, Y[j + 1], lb, hb), F = v(a, Y[j + 1], la, ha); if (E[1] - B[1] > 1e-4 || F[1] - A[1] > 1e-4) q.quad(A, B, E, F); } } put(q.done(), paper); }
      // clapboards: overlapping boards 0.24 m high, painted at that size; the skin itself stays simple
      { const q = new Quads(), n = [0, 0, -1], N = -T / 2 - 0.02; for (const r of regions(w, -L + 0.06, L - 0.06, 0, 1.6)) for (let i = 0; i < r.xs.length - 1; i++) { const a = r.xs[i], b = r.xs[i + 1], v = (x, y) => [x, y, N, n, -x + W, y], cuts = [0.01, 0.6].filter((y) => y > r.lo(a) && y < Math.min(r.hi(a), r.hi(b))); const ys = [null, ...cuts, 'top'];
          for (let j = 0; j < ys.length - 1; j++) { const at = (x, k) => (ys[k] === null ? r.lo(x) : ys[k] === 'top' ? Math.max(r.lo(x), r.hi(x)) : ys[k]), A = v(a, at(a, j)), B = v(b, at(b, j)), E = v(b, at(b, j + 1)), F = v(a, at(a, j + 1)); if (E[1] - B[1] > 1e-4 || F[1] - A[1] > 1e-4) q.quad(B, A, F, E); } } put(q.done(), siding); }
      // foundation: a course of rounded stones
      { const q = new Quads(), tones = [0xeadfce, 0xd6cabd, 0xf3e6cf, 0xdcd2cf]; for (const { i, x, p } of spread(len - 0.2, 0.62)) { const t = col(tones[Math.floor(R() * 4)]), xs = [-p / 2, -p / 2 + 0.06, p / 2 - 0.06, p / 2], ox = [0, 0.062, 0.055 + R() * 0.02, 0], ys = [-0.2, -0.06, 0.02], oy = [0.95, 1, 0.15], pt = (a, b) => V3(x + xs[a], ys[b], -T / 2 - 0.005 - ox[a] * oy[b]);
          for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) { const c4 = [[a + 1, b], [a, b], [a, b + 1], [a + 1, b + 1]].map(([s, u]) => { const z = pt(s, u), dx = pt(Math.min(3, s + 1), u).sub(pt(Math.max(0, s - 1), u)), dy = pt(s, Math.min(2, u + 1)).sub(pt(s, Math.max(0, u - 1))), nn = dy.cross(dx).normalize(); return [z.x, z.y, z.z, nn.toArray(), z.x, z.y]; }); q.quad(...c4, t); } } put(q.done(), paint); }
      const gaps = door ? [[-L + T * 0.9, -DOOR_W / 2 - 0.12], [DOOR_W / 2 + 0.12, L - T * 0.9]] : [[-L + T * 0.9, L - T * 0.9]], n0 = T / 2;
      // skirting and picture rail
      const skirt = roundPath([[-0.01, n0 - 0.02], [-0.01, n0 + 0.05], [0.15, n0 + 0.05], [0.19, n0 + 0.02], [0.215, n0 + 0.02], [0.215, n0 - 0.02]], 0.014, 1);
      for (const [a, b] of gaps) put(sweep(run(a, b), skirt), paint, 0, 0, 0, { tone: CREAM });
      const railY = H - 0.36, rail = roundPath([[0, n0 - 0.02], [0.012, n0 + 0.035], [0.06, n0 + 0.06], [0.1, n0 + 0.03], [0.1, n0 - 0.02]], 0.02, 1);
      if (!low && H >= 2.75) { let b = L - T * 0.9, a = -b; if (swoop) { let s = L; while (w.top(s * swoop.at) < railY + 0.16) s -= 0.02; if (swoop.at < 0) a = -s; else b = s; }
        put(sweep(run(a, b, railY), rail), paint, 0, 0, 0, { tone: CREAM });
        if (swoop) put(ball(0.075, 8, 6), paint, swoop.at < 0 ? a : b, railY + 0.05, n0 + 0.02, { tone: accent }); }
      // somebody else lives here too
      if (side0(w)) { const hole = (r, y) => [[r, 0], ...Array.from({ length: 9 }, (_, i) => { const a = i / 8 * Math.PI; return [Math.cos(a) * r, y + Math.sin(a) * r]; }), [-r, 0]], x = -L + 0.95, q = new Quads(), H = hole(0.085, 0.1), n = [0, 0, 1];
        put(sweep(hole(0.1, 0.1).reverse(), rprof(-0.02, 0.03, n0 - 0.02, n0 + 0.085, 0.014)), wood, x, 0, 0, { tone: HONEY }); const ink = col(0x43305a), v = (p) => [x + p[0], p[1], n0 + 0.056, n, 0, 0]; for (let i = 1; i < H.length - 1; i++) q.tri(v(H[0]), v(H[i]), v(H[i + 1]), ink); put(q.done(), paint, 0, 0, 0, { ao: false }); }
      // wall cap: one fat rounded rail along the top, down the shoulder and onto the front post
      const cap = rprof(-0.1, 0, -0.165, 0.15, 0.045, 1);
      if (low) for (const [a, b] of door ? [[-L + 0.1, -DOOR_W / 2 - 0.1], [DOOR_W / 2 + 0.1, L - 0.1]] : [[-L + 0.1, L - 0.1]]) put(sweep(run(a, b, LOW), cap), paint, 0, 0, 0, { tone: CREAM });
      else if (!swoop) put(sweep(run(-L + 0.1, L - 0.1, H), cap), paint, 0, 0, 0, { tone: CREAM });
      else { const e = L - T / 2 + 0.06, pts = run(-L + 0.1, e - swoop.rx, H).slice(0, -1); for (let i = 0; i <= 9; i++) { const q = i / 9 * Math.PI / 2; pts.push([e - swoop.rx + swoop.rx * Math.sin(q), H - swoop.ry * (1 - Math.cos(q))]); } pts.push([e, LOW + 0.1]); const g2 = sweep(pts, cap); if (swoop.at < 0) g2.rotateY(Math.PI).scale(1, 1, 1); put(g2, paint, 0, 0, swoop.at < 0 ? -0.015 : 0, { tone: CREAM }); }
      for (const o of holes) o.door ? doorway(o) : window(o);

      function doorway(o) {
        const n = 0.2; // half depth
        if (low) for (const s of [-1, 1]) { // sturdy gate posts
          put(chip(0.24, 1.12, 0.34, 0.05), wood, s * 0.82, -0.2, 0, { tone: HONEY }); put(chip(0.32, 0.1, 0.42, 0.04), wood, s * 0.82, 0.9, 0, { tone: tint(HONEY, -0.13) }); put(ball(0.135, 10, 7), paint, s * 0.82, 1.1, 0, { tone: accent });
          for (const f of [-1, 1]) put(heart(0.15, 0.06, f), paint, s * 0.82, 0.6, f * 0.17, { tone: CREAM });
        } else {
          const pts = [[-DOOR_W / 2, -0.02], ...archPath(o, 13), [DOOR_W / 2, -0.02]]; put(sweep(pts, rprof(0, 0.2, -n, n, 0.05, 2)), wood, 0, 0, 0, { tone: HONEY });
          for (const f of [-1, 1]) { const y = Math.min(DOOR_H + o.rise + 0.17, H - 0.05); put(chip(0.3, 0.3, 0.08, 0.035), wood, 0, y - 0.15, f * n, { tone: tint(HONEY, -0.13) }); put(heart(0.2, 0.07, f), paint, 0, y, f * (n + 0.04), { tone: accent }); }
          for (const s of [-1, 1]) put(chip(0.27, 0.26, 0.46, 0.04), wood, s * 0.825, 0, 0, { tone: tint(HONEY, -0.13) });
        }
        // threshold and a striped mat inside
        put(chip(DOOR_W + 0.04, 0.2, 0.36, 0.035), wood, 0, -0.185, 0, { tone: tint(HONEY, -0.06) });
        const mat = (a, b, d, y, t) => put(chip(a, 0.03, d, 0.014), cloth, b, y, 0.62, { tone: t }); mat(1.24, 0, 0.62, 0, c.cloth); mat(1.06, 0, 0.44, 0.006, CREAM); put(heart(0.3, 0.02).rotateZ(Math.PI).rotateX(-Math.PI / 2), cloth, 0, 0.035, 0.64, { tone: c.cloth });
      }
      function window(o) {
        const X = o.x, hw = o.w / 2, loop = [[X - hw, o.y], ...archPath(o, 10), [X + hw, o.y]].filter((p, i, a) => !i || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > 1e-3);
        put(sweep(loop, rprof(-0.03, 0.13, -0.17, 0.14, 0.035, 1), { closed: true }), paint, 0, 0, 0, { tone: CREAM }); // one deep frame lines the hole and laps both faces
        const g3 = metreUV(new THREE.ShapeGeometry(new THREE.Shape(loop.map((p) => new THREE.Vector2(p[0], p[1]))))); put(g3, glass, 0, 0, -0.05, { ao: false });
        for (const mx of o.w > 1.5 ? [-o.w / 6, o.w / 6] : [0]) put(sweep([[X + mx, o.y], [X + mx, arch(o, X + mx)]], [[-0.03, -0.075], [-0.018, -0.09], [0.018, -0.09], [0.03, -0.075], [0.03, -0.015], [-0.03, -0.015]]), paint, 0, 0, 0, { tone: CREAM }); put(sweep([[X - hw, o.y + 0.72], [X + hw, o.y + 0.72]], [[-0.03, -0.075], [-0.018, -0.09], [0.018, -0.09], [0.03, -0.075], [0.03, -0.015], [-0.03, -0.015]]), paint, 0, 0, 0, { tone: CREAM });
        put(chip(o.w + 0.42, 0.09, 0.2, 0.035), wood, X, o.y - 0.09, 0.15, { tone: HONEY }); // sill
        // rod, rings of the curtain, and two tied-back curtains
        const ry = o.y + o.h + o.rise + 0.16; put(tube([[X - hw - 0.28, ry, 0], [X + hw + 0.28, ry, 0]], 0.028, 0.028, { seg: 6, rings: 1 }), wood, 0, 0, 0.2, { tone: tint(HONEY, -0.13) });
        for (const s of [-1, 1]) { put(ball(0.062, 6, 5), wood, X + s * (hw + 0.3), ry, 0.2, { tone: tint(HONEY, -0.13) }); curtain(X, s, hw, ry, o.y - 0.2); }
        // outside: shutters with a heart, and a flower box
        const side = hw + 0.13 + 0.2, sh = o.h + 0.12; for (const s of [-1, 1]) { const sx = X + s * side; if (Math.abs(sx) + 0.2 > L - 0.1 || (swoop && sx * swoop.at + 0.2 > L - swoop.rx * 0.6)) continue; put(chip(0.36, sh, 0.07, 0.03), paint, sx, o.y - 0.04, -0.155, { tone: accent }); put(chip(0.23, sh * 0.36, 0.03, 0.014), paint, sx, o.y + 0.05, -0.19, { tone: tint(accent, 0.08) }); put(heart(0.17, 0.05, -1), paint, sx, o.y + sh * 0.7, -0.19, { tone: CREAM }); }
        const by = o.y - 0.33; put(chip(o.w + 0.16, 0.22, 0.2, 0.045), paint, X, by, -0.21, { tone: CREAM });
        for (const { i, x } of spread(o.w + 0.1, 0.28)) { put(ball(0.15, 6, 4, 1.05, 0.85, 0.9), paint, X + x, by + 0.24, -0.21, { tone: i % 2 ? 0x7ccb4e : 0x5fb845 }); bloom(X + x + (i % 2 ? 0.02 : -0.02), by + 0.33 + (i % 2) * 0.05, -0.25, [0xffffff, 0xffd84a, 0xff7fb0][i % 3]); }
      }
      function bloom(x, y, n, t) { const q = new Quads(), P = 20, a = col(t), y0 = 0.09, ring = (i) => { const an = i / P * TAU, r = [0.1, 0.1, 0.082, 0.062][i % 4] * 1.1; return [Math.sin(an) * r, 0.03 + Math.cos(an) * r * 0.9, Math.cos(an) * r * 0.42 - 0.05, V3(Math.sin(an) * 0.4, 0.55, -0.8).normalize().toArray(), 0, 0]; }, mid = [0, 0.03, -0.075, [0, 0.7, -0.7], 0, 0]; for (let i = 0; i < P; i++) q.tri(mid, ring(i), ring(i + 1), a); put(q.done(), paint, x, y, n, { ao: false }); put(ball(0.04, 5, 3), paint, x, y + 0.035, n - 0.08, { tone: t === 0xffd84a ? 0xf08a3a : 0xffc42e, ao: false }); }
      function curtain(X, s, hw, y1, y0) {
        const q = [], uv = [], idx = [], nx = 12, ny = 5, tie = 0.36, hh = y1 - y0; // u: outer edge to inner edge, v: bottom to top
        for (let j = 0; j <= ny; j++) { const v = j / ny, k = v < tie ? 1 - (v / tie) ** 2 : ((v - tie) / (1 - tie)) ** 1.5, wide = v < tie ? mix(0.15, 0.3, k) : mix(0.15, 0.56, k), off = v < tie ? mix(0.02, 0, k) : mix(0.02, 0, k);
          for (let i = 0; i <= nx; i++) { const u = i / nx, wave = Math.cos(u * TAU * 3); q.push(X + s * (hw + 0.23 - off - u * wide), y0 + v * hh - (v < tie ? 0 : 0.06 * u * k * (1 - v)), 0.2 + wave * mix(0.03, 0.045, k) + (Math.abs(v - tie) < 0.05 ? -0.01 : 0)); uv.push(u * 0.8, v * hh); } }
        const W1 = nx + 1; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * W1 + i, b = a + 1, e = a + W1, f = e + 1; s > 0 ? idx.push(a, f, b, a, e, f) : idx.push(a, b, f, a, f, e); }
        const g4 = new THREE.BufferGeometry(); g4.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); g4.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g4.setIndex(idx); g4.computeVertexNormals();
        put(g4, cloth, 0, 0, 0, { tone: c.cloth, shade: (x, y, z) => 0.8 + clamp((z - 0.155) / 0.09) * 0.25 }); put(chip(0.2, 0.085, 0.13, 0.035), cloth, X + s * (hw + 0.135), y0 + tie * hh - 0.04, 0.2, { tone: CREAM });
      }
    }
  },
  variants: [
    { label: 'Daisy paper and pine', opts: {} },
    { label: 'Candy stripe and whitewash', opts: { wall: 'wall_stripe', floor: 'floor_white', outside: 'mint' } },
    { label: 'Starry night and blue carpet', opts: { wall: 'wall_star', floor: 'floor_carpet_blue', outside: 'butter' } },
    { label: 'Kitchen tile and checker', opts: { wall: 'wall_tile', floor: 'floor_checker', outside: 'sky' } },
    { label: 'Cream and oak, four full walls', opts: { wall: 'wall_cream', floor: 'floor_oak', cutaway: false } },
    { label: 'Small, 4 x 4 m, door at the side', opts: { size: [4, 2.6, 4], door: 'left', wall: 'wall_polka', floor: 'floor_tile', outside: 'butter' } },
    { label: 'Big hall, 14 x 9 m', opts: { size: [14, 3.6, 9], wall: 'wall_sky', floor: 'floor_brass', outside: 'rose' } },
  ],
  hitbox(opts = {}) {
    const c = read(opts), out = [{ type: 'box', size: [c.W, FLOOR, c.D], note: 'floor, stand on it' }];
    for (const side of SIDES) {
      const w = wallOf(c, side), L = w.len / 2, add = (a, b, y0, y1) => { if (b - a < 0.02) return; const s = (a + b) / 2, r = w.place[1], q = w.place[0]; out.push({ type: 'box', size: w.x ? [b - a, y1 - y0, T] : [T, y1 - y0, b - a], pos: [q[0] + s * Math.cos(r), y0, q[2] - s * Math.sin(r)] }); };
      const top = FLOOR + w.h, g = DOOR_W / 2, seg = (a, b) => { if (!w.swoop) return add(a, b, FLOOR, top); const e = w.swoop, cuts = [0, 0.55, 0.85, 1], edge = L - T / 2, A = e.at > 0 ? a : -b, B = e.at > 0 ? b : -a, main = edge - e.rx; const one = (p, q, y) => (e.at > 0 ? add(p, q, FLOOR, y) : add(-q, -p, FLOOR, y)); one(A, Math.min(B, main + 0.35 * e.rx), top); if (B > main + 0.4 * e.rx) for (const [p, q] of [[0.35, 0.75], [0.75, 1.1]]) one(main + p * e.rx, q > 1 ? B : main + q * e.rx, FLOOR + w.top(e.at * (main + (q > 1 ? 0.93 : 0.6) * e.rx))); };
      if (w.door) { seg(-L, -g); seg(g, L); const o = w.holes[0]; if (!w.low && c.H > DOOR_H + 0.05) add(-g, g, FLOOR + DOOR_H + o.rise * 0.8, top); if (w.low) for (const s of [-1, 1]) { const p = w.place; out.push({ type: 'box', size: [0.26, 1.2, 0.34], pos: [s * 0.83, 0, p[0][2]], note: 'gate post' }); } } else seg(-L, L);
    }
    return out;
  },
  notes: "A doll's house room with one side open to the camera: the side walls swoop down to a low front, so you can always see in. All 30 wallpapers and 30 floors are repainted, and windows with curtains, flower boxes, clapboards and foundation stones repeat as the room grows. Every wall is solid and the doorway is a real gap, 1.4 m wide.",
};
