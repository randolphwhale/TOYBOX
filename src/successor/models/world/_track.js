// Shared family file for the kart track road tiles (kt_grid, kt_straight, kt_curve_30, kt_bank_45, kt_ramp_up).
// The road is traced exactly like the old generator (src/parts/kit_kart_track.js: trace + bakeSeg), so sockets, widths, heights, bank and
// kerb lines are the same to the millimetre. The ORIGIN is the entry socket's foot, as before: the road enters at [0, 0.35, 0] heading +Z.
// Everything is swept with normals taken from the road frame, and nothing is baked from neighbours, so two tiles meet without a line.
//
// options (same names as the old props): width, surface, edgeL, edgeR, verge, theme, dir, length, angle, radius, bank, rise, gridSlots, stagger,
//   pitchIn, rollIn, supports ('auto' | 'none'), raise (metres from the origin down to the ground; legs reach it), trestle (open ramp), wear
import { THREE, Model, M, C, V3, clamp, rng, sstep, paint, picture, softBlobs, roundPath, lathe, ball, tint, css, extrude, arrowPts, starPts } from '../worldkit.js';

export const DECK_Y = 0.35, DECK_T = 0.6;
const DEG = Math.PI / 180, SLAB = 0.18;
const smooth = (q) => q * q * (3 - 2 * q);
export const SURFACES = [['tarmac', 'Tarmac'], ['cobble', 'Cobbles'], ['grass', 'Grass'], ['sand', 'Sand'], ['mud', 'Mud'], ['ice', 'Ice'], ['rubber', 'Rubber'], ['tar', 'Tar'], ['glass', 'Glass'], ['cloud', 'Cloud'], ['rainbow', 'Rainbow'], ['conveyor', 'Conveyor'], ['mag', 'Mag rail'], ['snow', 'Snow']];
export const EDGES = [['kerb', 'Kerb'], ['rail', 'Guard rail'], ['bumper', 'Tyre and tube bumper'], ['wall', 'Wall'], ['verge', 'Grass verge'], ['open', 'Open edge'], ['ghost', 'Ghost edge']];
export const THEMES = [['wood', 'Wood'], ['asphalt', 'Asphalt'], ['stone', 'Stone'], ['castle', 'Castle'], ['candy', 'Candy'], ['ice', 'Ice'], ['neon', 'Neon'], ['metal', 'Metal'], ['sand', 'Sandstone'], ['cloud', 'Cloud'], ['crystal', 'Crystal'], ['paper', 'Paper'], ['brick', 'Brick'], ['jungle', 'Jungle']];

// ------------------------------------------------------------------ the centre line
// kind 'line' {length, rise} or 'turn' {angle, radius, dir}; both take bank. Same half metre samples and same frames as the old game.
export function trace(o) {
  const turn = o.kind === 'turn', sg = o.dir === 'right' ? -1 : 1, a = turn ? sg * o.angle * DEG : 0, R = o.radius, rise = o.rise || 0;
  const p0 = V3(0, DECK_Y, 0), t0 = V3(0, 0, 1), u0 = V3(0, 1, 0), X = V3(-1, 0, 0), Z = V3(0, 0, 1);
  for (const v of [t0, u0]) { if (o.rollIn) v.applyAxisAngle(Z, o.rollIn * DEG); if (o.pitchIn) v.applyAxisAngle(X, o.pitchIn * DEG); }
  const l0 = u0.clone().cross(t0), rough = turn ? Math.abs(a) * R : o.length, n = Math.max(2, Math.ceil(rough / 0.5)) + 1, bk = sg * (o.bank || 0);
  const pos = (q) => (turn ? (() => { const c = p0.clone().addScaledVector(l0, R * sg); return p0.clone().sub(c).applyAxisAngle(u0, a * q).add(c); })() : p0.clone().addScaledVector(t0, o.length * q)).addScaledVector(u0, rise * smooth(q));
  const P = [], T = [], U = [], L = [], S = [0], e = 1e-4;
  for (let i = 0; i < n; i++) P.push(pos(i / (n - 1)));
  for (let i = 0; i < n; i++) {
    const q = i / (n - 1), end = i === 0 || i === n - 1, t = (end ? pos(Math.min(1, q + e)).sub(pos(Math.max(0, q - e))) : P[i + 1].clone().sub(P[i - 1])).normalize();
    const u = u0.clone().addScaledVector(t, -u0.dot(t)).normalize(), l = u.clone().cross(t).normalize(), b = bk * Math.min(smooth(clamp(q / 0.25)), smooth(clamp((1 - q) / 0.25))) * DEG;
    const c = Math.cos(b), s = Math.sin(b); T.push(t); U.push(u.clone().multiplyScalar(c).addScaledVector(l, s).normalize()); L.push(l.clone().multiplyScalar(c).addScaledVector(u, -s).normalize());
    if (i) S.push(S[i - 1] + P[i].distanceTo(P[i - 1]));
  }
  const len = S[n - 1], W = o.width, h = W / 2, k = turn ? sg / R : 0;
  const at = (s) => { s = clamp(s, 0, len); let j = Math.min(n - 2, Math.floor(s / len * (n - 1))); while (j > 0 && S[j] > s) j--; while (j < n - 2 && S[j + 1] < s) j++; const t = clamp((s - S[j]) / (S[j + 1] - S[j])), m = (A) => A[j].clone().lerp(A[j + 1], t);
    return { P: m(P), T: m(T).normalize(), U: m(U).normalize(), L: m(L).normalize(), s }; };
  const pt = (s, l, y = 0) => { const f = at(s); return f.P.addScaledVector(f.L, l).addScaledVector(f.U, y); };
  const flat = !turn && !rise && !o.bank;
  const cuts = (step) => { const m = Math.max(1, Math.round((n - 1) / Math.max(1, step / 0.5))); return Array.from({ length: m + 1 }, (_, i) => S[Math.round(i / m * (n - 1))]); };
  const edge = (e, v) => ({ kerb: 0.57, rail: 0.36, wall: 0.45, bumper: 0.7, verge: v, open: -0.05, ghost: 0.14 }[e] ?? 0.57);
  return { P, T, U, L, S, n, len, W, h, k, at, pt, flat, cuts, turn, rise, bank: o.bank || 0, eL: edge(o.edgeL, o.verge), eR: edge(o.edgeR, o.verge) };
}

// ------------------------------------------------------------------ geometry
const lin = (c) => { const q = new THREE.Color(c); return [q.r, q.g, q.b]; };
class Soup { // plain triangles with position, normal, uv, colour
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; }
  v(p, n, u, v, c) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.u.push(u, v); this.c.push(...c); }
  geo() { const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2], ['color', this.c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); return g; }
}
// Outline [[l, y], ...] with soft normals across gentle corners. Counter-clockwise seen from the road's far end (outside on the right hand).
function outline(pts, closed, crease = 0.55) {
  const m = pts.length, segs = closed ? m : m - 1, N = [], out = []; let d = 0;
  for (let i = 0; i < segs; i++) { const a = pts[i], b = pts[(i + 1) % m], x = b[1] - a[1], y = a[0] - b[0], q = Math.hypot(x, y) || 1; N.push([x / q, y / q, q]); }
  const nrm = (i, j) => { const a = N[i], b = N[j]; if (!b || a[0] * b[0] + a[1] * b[1] < crease) return [a[0], a[1]]; const x = a[0] + b[0], y = a[1] + b[1], q = Math.hypot(x, y); return [x / q, y / q]; };
  for (let i = 0; i < segs; i++) { const pr = closed ? (i - 1 + segs) % segs : i - 1, nx = closed ? (i + 1) % segs : i + 1; out.push({ a: pts[i], b: pts[(i + 1) % m], na: nrm(i, pr), nb: nrm(i, nx), da: d, db: (d += N[i][2]) }); }
  return out;
}
const mirror = (pts, sg) => (sg > 0 ? pts : pts.map(([l, y]) => [-l, y]).reverse());
// Sweep an outline along frames [{P,T,U,L,s}]. tone(l, y, s) or hex; grow(j) = [scale about `mid`, slope of the skin along the road]; uv 'grain' (v along) or 'wall' (u along)
export function sweep(frames, pts, { closed = true, caps = closed, tone = 0xffffff, grow = null, mid = [0, 0], crease = 0.55, uv = 'grain', uoff = 0, inTo = new Soup() } = {}) {
  const S = inTo, seg = outline(pts, closed, crease), col = typeof tone === 'function' ? tone : (() => { const c = lin(tone); return () => c; })(), q = V3(), nn = V3();
  const place = (f, l, y) => q.clone().copy(f.P).addScaledVector(f.L, l).addScaledVector(f.U, y), norm = (f, n, sl) => nn.clone().set(0, 0, 0).addScaledVector(f.L, n[0]).addScaledVector(f.U, n[1]).addScaledVector(f.T, -sl).normalize();
  for (const e of seg) {
    const mk = (pt, n, d) => { let run = uoff, prev = null; return frames.map((f, j) => { const g = grow ? grow(j) : null, l = g ? mid[0] + (pt[0] - mid[0]) * g[0] : pt[0], y = g ? mid[1] + (pt[1] - mid[1]) * g[0] : pt[1], p = place(f, l, y); if (prev) run += p.distanceTo(prev); prev = p; return { p, n: norm(f, n, g ? g[1] : 0), d, run, c: col(pt[0], pt[1], f.s, j) }; }); };
    const A = mk(e.a, e.na, e.da), B = mk(e.b, e.nb, e.db);
    for (let j = 0; j < frames.length - 1; j++) for (const w of [A[j], B[j], B[j + 1], A[j], B[j + 1], A[j + 1]]) uv === 'grain' ? S.v(w.p, w.n, w.d, w.run, w.c) : S.v(w.p, w.n, w.run, w.p.y, w.c);
  }
  if (caps) for (const e of [0, frames.length - 1]) { const f = frames[e], g = grow ? grow(e)[0] : 1, n = f.T.clone().multiplyScalar(e ? 1 : -1), tri = THREE.ShapeUtils.triangulateShape(pts.map((p) => new THREE.Vector2(p[0], p[1])), []);
    for (const t of tri) for (const i of e ? t : [t[0], t[2], t[1]]) { const l = mid[0] + (pts[i][0] - mid[0]) * g, y = mid[1] + (pts[i][1] - mid[1]) * g; S.v(place(f, l, y), n, l * 0.6, y, col(pts[i][0], pts[i][1], f.s, e)); } }
  return S;
}
// Timber: a bevelled bar from a to b (w across, h along `up`). ends: closed ends.
export function bar(S, a, b, w, h, { up = V3(0, 1, 0), tone = 0xffffff, ends = true, ch = 0.05, seed = 0, taper = 1 } = {}) {
  const T = b.clone().sub(a).normalize(), U = up.clone().addScaledVector(T, -up.dot(T)); if (U.lengthSq() < 1e-4) U.set(0, 0, 1).addScaledVector(T, -T.z); U.normalize(); const L = U.clone().cross(T), x = w / 2, y = h / 2; ch = Math.min(ch, x * 0.8, y * 0.8);
  const o = [[x - ch, -y], [x, -y + ch], [x, y - ch], [x - ch, y], [-x + ch, y], [-x, y - ch], [-x, -y + ch], [-x + ch, -y]];
  return sweep([{ P: a, T, U, L, s: 0 }, { P: b, T, U, L, s: 1 }], o, { caps: ends, tone, inTo: S, crease: 2, uoff: seed * 1.37, grow: taper === 1 ? null : (j) => [j ? taper : 1, 0] });
}
// Paint lying on the road: f(a, b) -> [s, l]
function decal(S, tr, na, nb, f, tone, y = 0.012) {
  const c = lin(tone), G = []; for (let i = 0; i <= na; i++) { G.push([]); for (let j = 0; j <= nb; j++) { const [s, l] = f(i / na, j / nb), F = tr.at(s); G[i].push({ p: F.P.clone().addScaledVector(F.L, l).addScaledVector(F.U, y), n: F.U, u: l, v: s }); } }
  for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) { const a = G[i][j], b = G[i + 1][j], d = G[i][j + 1], e = G[i + 1][j + 1]; for (let t of [[a, b, e], [a, e, d]]) { const n = t[1].p.clone().sub(t[0].p).cross(t[2].p.clone().sub(t[0].p)); if (n.lengthSq() < 1e-12) continue; if (n.dot(t[0].n) < 0) t = [t[0], t[2], t[1]]; for (const w of t) S.v(w.p, w.n, w.u, w.v, c); } }
}
// a painted bar with round ends, s0..s1 at lateral l (number or function of 0..1)
const stroke = (S, tr, s0, s1, l, hw, tone, y) => { const L = s1 - s0, r = Math.min(hw, L / 2), ends = [0, 0.13, 0.5, 1].map((x) => x * r), m = Math.max(1, Math.round((L - 2 * r) / 0.8)), rows = [...ends, ...Array.from({ length: m - 1 }, (_, i) => r + (L - 2 * r) * (i + 1) / m), ...ends.map((x) => L - x).reverse()], n = rows.length - 1;
  decal(S, tr, 1, n, (a, b) => { const d = rows[Math.round(b * n)], e = Math.min(d, L - d), w = e >= r ? hw : hw * Math.sqrt(Math.max(0, 1 - ((r - e) / r) ** 2)); return [s0 + d, (typeof l === 'function' ? l(d / L) : l) + (a - 0.5) * 2 * w]; }, tone, y); };

// ------------------------------------------------------------------ road paint: 4 x 4 m tiles whose rows at 0 m and 2 m are plain (or periodic), so any two tiles meet
const quiet = (g, w, h, seed, n, r0, r1, cols, a, soft = true) => { const R = rng(seed), hh = h / 2; for (let i = 0; i < n; i++) { const r = r0 + R() * (r1 - r0), x = R() * w, y = (i % 2) * hh + r + R() * (hh - 2 * r), c = cols[(R() * cols.length) | 0]; for (const X of [x - w, x, x + w]) { if (X < -r || X > w + r) continue; if (soft) { const q = g.createRadialGradient(X, y, 0, X, y, r); q.addColorStop(0, css(c, a)); q.addColorStop(1, css(c, 0)); g.fillStyle = q; g.fillRect(X - r, y - r, r * 2, r * 2); } else { g.fillStyle = css(c, a); g.beginPath(); g.ellipse(X, y, r, r * 0.72, i, 0, 7); g.fill(); } } } };
const base = (g, w, h, c) => { g.fillStyle = css(c); g.fillRect(0, 0, w, h); };
const road = (key, c, fn, px = 512) => () => paint('kt_' + key, px, px, 4, (g, w, h) => { base(g, w, h, c); fn(g, w, h); });
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
const ROAD = {
  tarmac: road('tarmac', 0xa399a8, (g, w, h) => { quiet(g, w, h, 3, 26, 50, 120, [0xbfb2ba, 0x8a7f95, 0xb8a6a8], 0.34); quiet(g, w, h, 9, 64, 3.5, 7, [0xc3b8c0, 0x8d8296], 0.55, false); quiet(g, w, h, 12, 60, 2, 3.4, [0xcabfc6, 0x877c92], 0.6, false); }),
  cobble: road('cobble', 0x8d8478, (g, w, h) => { const R = rng(5), n = 8, c = h / n; for (let j = 0; j < n; j++) for (let i = 0; i < 6; i++) { const cw = w / 6, x = i * cw + (j % 2) * cw / 2, col = [0xd6cbb6, 0xc7bba9, 0xe0d6c2, 0xbdb3ab][(R() * 4) | 0]; for (const X of [x - w, x]) { g.fillStyle = css(tint(col, -0.12)); rr(g, X + 4, j * c + 5, cw - 8, c - 7, 18); g.fillStyle = css(col); rr(g, X + 4, j * c + 3, cw - 8, c - 12, 18); g.fillStyle = 'rgba(255,255,255,0.28)'; rr(g, X + 14, j * c + 8, cw - 40, 9, 5); } } }),
  grass: road('grass', 0x5cc542, (g, w, h) => { quiet(g, w, h, 3, 30, 40, 100, [0x86dc55, 0x3fae3c], 0.35); const R = rng(8); g.lineCap = 'round'; for (let i = 0; i < 420; i++) { const x = R() * w, y = (i % 2) * h / 2 + 10 + R() * (h / 2 - 30), d = (R() - 0.5) * 8; g.strokeStyle = R() < 0.5 ? 'rgba(150,232,96,0.55)' : 'rgba(38,140,58,0.38)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y + 12); g.lineTo(x + d, y); g.stroke(); } }),
  sand: road('sand', 0xf3d48c, (g, w, h) => { quiet(g, w, h, 3, 24, 40, 100, [0xffe9b4, 0xdfb566], 0.4); g.lineCap = 'round'; const R = rng(4); for (let i = 0; i < 22; i++) { const x = R() * w, y = (i % 2) * h / 2 + 30 + R() * (h / 2 - 60), L = 60 + R() * 90; for (const [c, o] of [['rgba(200,150,80,0.45)', 0], ['rgba(255,246,214,0.75)', 6]]) for (const X of [x - w, x]) { g.strokeStyle = c; g.lineWidth = 5; g.beginPath(); g.moveTo(X, y + o); g.quadraticCurveTo(X + L / 4, y - 12 + o, X + L / 2, y + o); g.quadraticCurveTo(X + L * 0.75, y + 12 + o, X + L, y + o); g.stroke(); } } }),
  mud: road('mud', 0x9a6a42, (g, w, h) => { quiet(g, w, h, 3, 30, 40, 100, [0xb98654, 0x7a4e30], 0.5); quiet(g, w, h, 6, 12, 22, 46, [0x7f5233], 0.9, false); quiet(g, w, h, 6, 12, 14, 30, [0xb88a62], 0.7, false); }),
  ice: road('ice', 0xb4e6fa, (g, w, h) => { quiet(g, w, h, 3, 24, 50, 120, [0xe6fbff, 0x86cdf0], 0.5); g.lineCap = 'round'; const R = rng(4); for (let i = 0; i < 14; i++) { const x = R() * w, y = (i % 2) * h / 2 + 40 + R() * (h / 2 - 80); g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 5; for (const o of [0, 16]) { g.beginPath(); g.moveTo(x + o, y + 24 - o * 0.4); g.lineTo(x + 34 + o * 0.6, y - 16 + o * 0.3); g.stroke(); } } }),
  rubber: road('rubber', 0xff9ab8, (g, w, h) => { for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const x = (i + (j % 2) / 2 + 0.25) * w / 8, y = (j + 0.5) * h / 8; g.fillStyle = '#e8708f'; g.beginPath(); g.arc(x, y + 3, 15, 0, 7); g.fill(); g.fillStyle = '#ffc4d6'; g.beginPath(); g.arc(x, y - 1, 14, 0, 7); g.fill(); } }),
  tar: road('tar', 0x5b5270, (g, w, h) => { quiet(g, w, h, 3, 26, 50, 110, [0x7a6f94, 0x453d5c], 0.6); quiet(g, w, h, 7, 14, 16, 34, [0x443b5a], 0.9, false); quiet(g, w, h, 7, 14, 8, 16, [0x9a90b8], 0.55, false); }),
  glass: road('glass', 0xd8f4ff, (g, w, h) => { g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 12; for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) g.strokeRect(i * w / 2, j * h / 2, w / 2, h / 2); g.lineWidth = 9; g.lineCap = 'round'; for (const [x, y] of [[60, 60], [320, 310]]) for (const o of [0, 26]) { g.beginPath(); g.moveTo(x + o, y + 60); g.lineTo(x + 60 + o, y); g.stroke(); } }),
  cloud: road('cloud', 0xf1f6ff, (g, w, h) => { quiet(g, w, h, 3, 20, 50, 100, [0xcfe2fb, 0xffffff], 0.7); quiet(g, w, h, 5, 18, 26, 50, [0xdbe9ff], 0.6, false); quiet(g, w, h, 5, 18, 22, 44, [0xffffff], 0.7, false); }),
  conveyor: road('conveyor', 0x8f9cbc, (g, w, h) => { for (let j = 0; j < 8; j++) { const y = j * h / 8; g.fillStyle = '#6f7ba0'; g.fillRect(0, y + h / 8 - 9, w, 9); g.fillStyle = '#b3bfd9'; g.fillRect(0, y, w, 8); } g.strokeStyle = '#ffd24a'; g.lineWidth = 16; g.lineCap = g.lineJoin = 'round'; for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) { const x = (i + 0.5) * w / 2, y = (j + 0.5) * h / 4; g.beginPath(); g.moveTo(x - 38, y + 18); g.lineTo(x, y - 18); g.lineTo(x + 38, y + 18); g.stroke(); } }),
  mag: road('mag', 0x9f92dc, (g, w, h) => { for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const x = i * w / 2, y = j * h / 2; g.fillStyle = '#7f71c4'; rr(g, x + 5, y + 5, w / 2 - 10, h / 2 - 10, 26); g.fillStyle = '#b3a8ea'; rr(g, x + 12, y + 12, w / 2 - 24, h / 2 - 30, 22); g.fillStyle = '#93f0ff'; rr(g, x + w / 4 - 58, y + h / 4 - 14, 116, 28, 14); g.fillStyle = '#e8fdff'; rr(g, x + w / 4 - 46, y + h / 4 - 7, 92, 10, 5); } }),
  snow: road('snow', 0xf2f8ff, (g, w, h) => { quiet(g, w, h, 3, 24, 50, 110, [0xffffff, 0xc3dbf4], 0.6); quiet(g, w, h, 9, 60, 4, 9, [0xffffff, 0xb9d5f2], 0.8, false); }),
  rainbow: () => paint('kt_rainbow', 256, 64, [1, 2], (g, w, h) => { const c = ['#ff8fa8', '#ffb37a', '#ffe27a', '#a6e88a', '#86dcf5', '#a5a8f8', '#dc9cf0']; c.forEach((q, i) => { g.fillStyle = q; g.fillRect(i * w / 7, 0, w / 7 + 1, h); g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillRect(i * w / 7, 0, 3, h); }); for (let i = 0; i < 7; i++) { g.fillStyle = 'rgba(255,255,255,0.7)'; g.beginPath(); g.arc((i + 0.5) * w / 7, 16 + (i * 23) % 34, 3, 0, 7); g.fill(); } }),
};
const roadMat = (s) => (s === 'glass' ? M(0xffffff, { tex: ROAD.glass(), kind: 'glass', opacity: 0.62, depthWrite: true, reflect: 0.2 }) : M(0xffffff, { tex: (ROAD[s] || ROAD.tarmac)(), kind: s === 'ice' || s === 'tar' ? 'gloss' : 'matte', rim: 0.06 }));

// ------------------------------------------------------------------ sides and supports. frame = beams, legs, trims; fill = boarded walls; all in metres
const wall = (key, fn, c = 0xfbf8f2, m = 2) => () => paint('ktw_' + key, 256, 256, m, (g, w, h) => { base(g, w, h, c); fn(g, w, h); });
const courses = (nx, ny, gap, r) => (g, w, h) => { const R = rng(7); base(g, w, h, 0xc9bfba); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = i * w / nx + (j % 2) * w / nx / 2, l = [255, 243, 230][(R() * 3) | 0]; for (const X of [x - w, x]) { g.fillStyle = `rgb(${l - 34},${l - 38},${l - 36})`; rr(g, X + gap / 2, j * h / ny + gap / 2, w / nx - gap, h / ny - gap, r); g.fillStyle = `rgb(${l},${l - 3},${l - 6})`; rr(g, X + gap / 2, j * h / ny + gap / 2, w / nx - gap, h / ny - gap - 4, r); } } };
const WALL = {
  boards: wall('boards', (g, w, h) => { const R = rng(3); for (let j = 0; j < 8; j++) { const l = R(); g.fillStyle = l < 0.4 ? '#f0e2cc' : l < 0.7 ? '#fffaf0' : '#f7ecd9'; g.fillRect(0, j * 32, w, 32); g.strokeStyle = 'rgba(160,100,50,0.2)'; g.lineWidth = 2.5; for (let q = 0; q < 2; q++) { const y = j * 32 + 9 + q * 12, a = R() * 6; g.beginPath(); for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x / w * 6.283 + a) * 2); g.stroke(); } g.fillStyle = 'rgba(120,72,40,0.5)'; g.fillRect(0, j * 32 + 29, w, 3); } }),
  blocks: wall('blocks', courses(2, 4, 6, 12)), bricks: wall('bricks', courses(4, 8, 5, 5)),
  stripes: wall('stripes', (g, w, h) => { g.fillStyle = 'rgba(255,120,160,0.55)'; g.save(); g.beginPath(); g.rect(0, 0, w, h); g.clip(); for (let i = -4; i < 5; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64 + 32, 0); g.lineTo(i * 64 + 32 + h, h); g.lineTo(i * 64 + h, h); g.fill(); } g.restore(); }),
  shine: wall('shine', (g, w, h) => { softBlobs(g, w, h, 4, 14, 30, 70, ['#9fc6ea', '#ffffff'], 0.35); g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 7; g.lineCap = 'round'; for (const [x, y] of [[40, 60], [170, 180]]) for (const o of [0, 20]) { g.beginPath(); g.moveTo(x + o, y + 30); g.lineTo(x + 34 + o, y - 10); g.stroke(); } }),
  facets: wall('facets', (g, w, h) => { for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const x = i * 128, y = j * 128; for (const [c, p] of [['#ffffff', [[0, 0], [128, 0], [64, 64]]], ['#d9cdf4', [[128, 0], [128, 128], [64, 64]]], ['#c2b2ea', [[128, 128], [0, 128], [64, 64]]], ['#efe6ff', [[0, 128], [0, 0], [64, 64]]]]) { g.fillStyle = c; g.beginPath(); p.forEach((q) => g.lineTo(x + q[0], y + q[1])); g.fill(); } } }),
  plates: wall('plates', (g, w, h) => { for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { g.fillStyle = 'rgba(60,72,110,0.4)'; g.fillRect(i * 128, j * 128, 128, 4); g.fillRect(i * 128, j * 128, 4, 128); for (const x of [18, 114]) for (const y of [18, 114]) { g.fillStyle = 'rgba(60,72,110,0.45)'; g.beginPath(); g.arc(i * 128 + x, j * 128 + y, 6, 0, 7); g.fill(); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(i * 128 + x - 1, j * 128 + y - 2, 4, 0, 7); g.fill(); } } }),
  bands: wall('bands', (g, w, h) => { [['#ff7fd0', 40], ['#7fe9ff', 120], ['#ffe07a', 200]].forEach(([c, y]) => { g.fillStyle = c; g.fillRect(0, y, w, 18); g.fillStyle = 'rgba(255,255,255,0.7)'; g.fillRect(0, y + 3, w, 4); }); }, 0x9f86ea),
  puffs: wall('puffs', (g, w, h) => softBlobs(g, w, h, 4, 26, 26, 54, ['#bcd6f7', '#ffffff'], 0.5)),
  craft: wall('craft', (g, w, h) => { g.strokeStyle = 'rgba(224,120,120,0.75)'; g.lineWidth = 6; for (const y of [50, 178]) { g.beginPath(); for (let x = 0; x <= w; x += 32) g.lineTo(x, y + ((x / 32) % 2 ? 22 : 0)); g.stroke(); } g.setLineDash([14, 10]); g.strokeStyle = 'rgba(110,130,190,0.6)'; g.lineWidth = 4; for (const y of [110, 238]) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } g.setLineDash([]); }),
  strata: wall('strata', (g, w, h) => { [['#f3dcb4', 0, 90], ['#ffffff', 90, 40], ['#ead0a0', 130, 70], ['#fbeccb', 200, 56]].forEach(([c, y, k]) => { g.fillStyle = c; g.fillRect(0, y, w, k + 1); }); softBlobs(g, w, h, 5, 20, 14, 34, ['#c89a5a', '#ffffff'], 0.2); }),
};
const GRAIN = () => paint('kt_grain', 128, 256, [1, 2], (g, w, h) => { base(g, w, h, 0xfffaf2); const R = rng(6); g.lineCap = 'round'; for (let i = 0; i < 9; i++) { const x = (i + 0.3 + R() * 0.4) * w / 9, a = R() * 6, amp = 2 + R() * 4; g.strokeStyle = i % 3 ? 'rgba(214,140,74,0.26)' : 'rgba(255,255,255,0.8)'; g.lineWidth = 3 + R() * 4; for (const X of [x - w, x, x + w]) { g.beginPath(); for (let y = 0; y <= h; y += 16) g.lineTo(X + Math.sin(y / h * 6.283 + a) * amp, y); g.stroke(); } } });
const wood = (c) => () => M(c, { tex: GRAIN(), rim: 0.12, glow: 0.13 }), HON = 0xffc177;
const TH = { // [frame, fill, trim tone (pegs, feet), leg tone]
  wood: [wood(HON), () => M(0xffe3b4, { tex: WALL.boards(), glow: 0.13 }), 0xff6f7d], asphalt: [() => M(0xc3bbd0, { tex: 'stone', glow: 0.14 }), () => M(0xbdb5cf, { tex: WALL.blocks(), glow: 0.14 }), 0xfff0cf], stone: [() => M(C.stoneLight, { tex: 'stone', glow: 0.14 }), () => M(0xd8d0c0, { tex: WALL.blocks(), glow: 0.14 }), 0x9a92a8],
  castle: [() => M(0xe8dcc0, { tex: 'stone', glow: 0.14 }), () => M(0xbecae6, { tex: WALL.blocks(), glow: 0.14 }), 0x6f86c8], candy: [() => M(0xff8fb4, { tex: 'paint', kind: 'gloss' }), () => M(0xfff4ec, { tex: WALL.stripes(), glow: 0.14 }), 0x8fe3c0], ice: [() => M(0xe4f7ff, { tex: 'paint', kind: 'gloss' }), () => M(0x9ddcf8, { tex: WALL.shine(), glow: 0.14 }), 0x6fc0ee],
  neon: [() => M(0x5d4bb8, { tex: 'paint', kind: 'gloss' }), () => M(0xffffff, { tex: WALL.bands(), glow: 0.14 }), 0x7ff0ff], metal: [() => M(0xd3dbe8, { tex: 'metal', kind: 'gloss' }), () => M(0x9fb0cf, { tex: WALL.plates(), glow: 0.14 }), 0xffc648], sand: [() => M(0xf7dfae, { tex: 'stone', glow: 0.14 }), () => M(0xffdb9e, { tex: WALL.strata(), glow: 0.14 }), 0xd9824a],
  cloud: [() => M(0xffffff, { tex: WALL.puffs(), glow: 0.14 }), () => M(0xd6e8ff, { tex: WALL.puffs(), glow: 0.14 }), 0xffd76a], crystal: [() => M(0xe4d2ff, { tex: 'paint', kind: 'gloss' }), () => M(0xd8bcff, { tex: WALL.facets(), glow: 0.14 }), 0x86e4ff], paper: [() => M(0xe6bd86, { tex: 'paper', glow: 0.14 }), () => M(0xfff6e2, { tex: WALL.craft(), glow: 0.14 }), 0x7f9ee8],
  brick: [() => M(0xfff0d8, { tex: 'stone', glow: 0.14 }), () => M(0xf58d6c, { tex: WALL.bricks(), glow: 0.14 }), 0x9a5a48], jungle: [() => M(0xd8a066, { tex: 'bark', glow: 0.14 }), () => M(0x7ade62, { tex: 'leaves', glow: 0.14 }), 0xff8fc0], dirt: [wood(0xd99a58), () => M(0xc4844e, { tex: 'stone', glow: 0.14 }), 0x7ed04e], rock: [() => M(0x9a90b0, { tex: 'stone', glow: 0.14 }), () => M(0x9a90b8, { tex: WALL.blocks(), glow: 0.14 }), 0xffb14a], snow: [wood(0xe8c08a), () => M(0xf4faff, { tex: WALL.puffs(), glow: 0.14 }), 0x86c4f0],
};
const AUTO = { tarmac: 'wood', cobble: 'castle', grass: 'dirt', sand: 'sand', mud: 'dirt', ice: 'ice', rubber: 'candy', tar: 'rock', glass: 'crystal', cloud: 'cloud', rainbow: 'neon', conveyor: 'metal', mag: 'metal', snow: 'snow' };
const themeOf = (o) => TH[o.theme] || TH[AUTO[o.surface]] || TH.wood;

const CANDY = 0xf8384e, CREAM = 0xfff6de, POST = 0x7d8cf0, TYRE = 0x5a5478, NAVY = 0x3c3760;
const PAINTM = () => M(0xffffff, { tex: 'paint', offset: 2, rim: 0.05 }), GLOSS = () => M(0xffffff, { tex: 'paint', kind: 'gloss' });

// ------------------------------------------------------------------ building a tile
export const DEF = { width: 12, surface: 'tarmac', edgeL: 'kerb', edgeR: null, verge: 2.5, theme: 'auto', dir: 'left', pitchIn: 0, rollIn: 0, supports: 'auto', wear: true };
export const full = (d, o = {}) => { const q = { ...DEF, ...d }; for (const k in o) if (o[k] != null) q[k] = o[k]; q.edgeR = q.edgeR || q.edgeL; return q; };
const lowest = (tr) => { let y = 0; for (let i = 0; i < tr.n; i++) for (const [e, sg] of [[tr.eL, 1], [tr.eR, -1]]) y = Math.min(y, tr.P[i].y + tr.L[i].y * sg * (tr.h + e) - tr.U[i].y * DECK_T); return y; };
const upright = (tr) => tr.U.every((u) => u.y > 0.7);
// a solid, boarded ramp (as before) unless it is asked to be open, climbs very high or leans over
export const isFilled = (tr, o) => !!tr.rise && !o.trestle && Math.abs(tr.rise) <= 6 && !tr.turn && !o.rollIn && !o.pitchIn;
export function legsOf(tr, o) {
  if (o.supports === 'none' || !upright(tr)) return []; const base = lowest(tr), fill = isFilled(tr, o), gy = -(o.raise ?? -base), out = [], n = Math.max(1, Math.round(tr.len / (tr.rise ? 4.5 : 8)));
  for (let i = 0; i < n; i++) { const f = tr.at(tr.len * (i + 0.5) / n), y = fill ? base : f.P.y - DECK_T; if (y - gy < (fill ? 0.3 : 0.55)) continue; const H = Math.hypot(f.T.x, f.T.z) || 1, T = V3(f.T.x / H, 0, f.T.z / H), S = V3(T.z, 0, -T.x);
    const legs = [-1, 1].map((sg) => { const l = sg * tr.h * 0.62, top = fill ? f.P.clone().addScaledVector(f.L, l).setY(base) : f.P.clone().addScaledVector(f.L, l).addScaledVector(f.U, -DECK_T - 0.16); const foot = top.clone().addScaledVector(S, sg * Math.min(0.9, 0.12 * Math.max(0, top.y - gy))); foot.y = gy; return { top, foot }; });
    out.push({ f, T, S, legs, gy, fill }); }
  return out;
}
export function buildTrack(m, o) {
  const tr = trace(o), { h, len } = tr, th = themeOf(o), road = roadMat(o.surface), frame = th[0](), soft = th === TH.wood || th === TH.dirt || th === TH.snow ? 0xe9cfae : 0xdedbe6, fillM = th[1](), hard = o.surface === 'tarmac' || o.surface === 'cobble';
  const D = new Soup(), P = new Soup(), G = new Soup(), F = new Soup(), B = new Soup(); // deck, paint, gloss candy, frame timber, boards
  const step = tr.flat ? 2 : tr.rise || tr.bank ? 0.5 : 1, fr = (ss) => ss.map((s) => tr.at(s)), cuts = fr(tr.cuts(step)), coarse = fr(tr.cuts(Math.max(1, step)));
  // --- the riding surface: columns follow the road, so wheel wear and lines flow with it. UVs are conformal on bends (never sheared or squeezed)
  const cols = [...new Set([-h, -h + 0.3, -h + 0.52, ...[-0.8, -0.62, -0.5, -0.38, -0.2, 0, 0.2, 0.38, 0.5, 0.62, 0.8].map((x) => x * (h - 0.7)), h - 0.52, h - 0.3, h])], vEnd = Math.max(1, Math.round(len / 2)) * 2, rainbow = o.surface === 'rainbow';
  const U = (l) => { if (rainbow) return l / tr.W + 0.5; const k = tr.k; return Math.abs(k) < 1e-6 ? l : -Math.log(Math.max(0.08, 1 - k * l)) / k; };
  const wear = (l) => { const x = Math.abs(l) / (h - 0.7), track = Math.exp(-(((x - 0.5) / 0.13) ** 2)), side = sstep(h - 0.75, h, Math.abs(l)), k = (hard && o.wear ? 1.05 - 0.17 * track : 1) - 0.1 * side; return [k * (1 + 0.01 * track), k, k * (1 + 0.015 * track)]; };
  const put = (f, l) => { const c = wear(l); D.v(f.P.clone().addScaledVector(f.L, l), f.U, U(l), f.s / len * vEnd, c); };
  for (let j = 0; j < cuts.length - 1; j++) for (let i = 0; i < cols.length - 1; i++) { const a = cuts[j], b = cuts[j + 1], l = cols[i], r = cols[i + 1]; put(a, l); put(b, l); put(b, r); put(a, l); put(b, r); put(a, r); }
  sweep(coarse, [[h, -SLAB], [h, 0]], { closed: false, inTo: D, tone: 0xc8c8d0 }); sweep(coarse, [[-h, 0], [-h, -SLAB]], { closed: false, inTo: D, tone: 0xc8c8d0 });
  for (const e of [0, 1]) { const f = tr.at(e * len), n = f.T.clone().multiplyScalar(e ? 1 : -1), q = [[-h, -SLAB], [h, -SLAB], [h, -0.02], [-h, -0.02]]; for (const i of e ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) D.v(f.P.clone().addScaledVector(n, -0.004).addScaledVector(f.L, q[i][0]).addScaledVector(f.U, q[i][1]), n, U(q[i][0]), 0.02 + q[i][1] * 0.1, [0.82, 0.82, 0.86]); } // set back and lowered a hair, so it never shows as a line at a joint
  // a hair of road colour just under each joint, so no pinhole of light can show between two tiles
  for (const e of [0, 1]) { const f = tr.at(e * len), q = (l, d) => f.P.clone().addScaledVector(f.L, l).addScaledVector(f.T, d).addScaledVector(f.U, -0.001), z = e ? 0.03 : -0.03, put2 = (l, d) => D.v(q(l, d), f.U, U(l), e * vEnd, wear(l)); for (let i = 0; i < cols.length - 1; i++) { const l = cols[i], r = cols[i + 1]; for (const [a, b] of e ? [[l, 0], [l, z], [r, z], [l, 0], [r, z], [r, 0]] : [[l, z], [l, 0], [r, 0], [l, z], [r, 0], [r, z]]) put2(a, b); } }
  // --- painted lines
  if (!['grass', 'sand', 'mud', 'tar', 'cloud', 'rainbow', 'glass'].includes(o.surface)) for (const sg of [-1, 1]) decal(P, tr, 1, cuts.length - 1, (a, b) => [cuts[Math.round(b * (cuts.length - 1))].s, sg * (h - 0.52 + a * 0.22)], CREAM, 0.008);
  if (o.surface === 'tarmac' && tr.W >= 7 && !o.chevrons) { const n = Math.max(1, Math.round(len / 5)); for (let i = 0; i < n; i++) { const c = len * (i + 0.5) / n; if (o.grid && Math.abs(c - (len - 4)) < 1.8) continue; stroke(P, tr, Math.max(0.1, c - 0.95), Math.min(len - 0.1, c + 0.95), 0, 0.14, CREAM); } }
  if (o.chevrons) { const n = Math.max(1, Math.round(len / 3.6)), a = Math.min(2.3, h * 0.38), cc = hard || o.surface === 'ice' || o.surface === 'glass' ? [0xffd35c, 0xffb14f, 0xff8c5c] : [CREAM, CREAM, CREAM];
    for (let i = 0; i < n; i++) { const c = len * (i + 0.5) / n; const V = [-1, -0.97, -0.9, -0.5, -0.12, 0, 0.12, 0.5, 0.9, 0.97, 1]; decal(P, tr, 10, 3, (x, y) => { const v = V[Math.round(x * 10)], av = Math.abs(v), l = v * a, d = av > 0.99 ? 0.13 : av > 0.96 ? 0.05 : 0; return [clamp(c + 0.7 - Math.sqrt(l * l + 0.05) * 0.62 + (y - 0.5) * (0.95 - d * 2), 0.05, len - 0.05), l]; }, cc[Math.min(2, Math.floor(i / n * 3))]); } }
  // --- the edges
  for (const sg of [1, -1]) edge(sg > 0 ? o.edgeL : o.edgeR, sg);
  function edge(kind, sg) {
    const e = sg > 0 ? tr.eL : tr.eR, out = h + e, inn = Math.min(h - 0.02, out - 0.2), top = kind === 'kerb' || kind === 'open' ? -SLAB + 0.05 : kind === 'verge' ? -0.14 : -0.012, dn = -DECK_T;
    const M1 = (p) => mirror(p, sg), edgeLen = (() => { let q = 0; for (let i = 1; i < tr.n; i++) q += tr.pt(tr.S[i], sg * (h + 0.3)).distanceTo(tr.pt(tr.S[i - 1], sg * (h + 0.3))); return q; })();
    // side beam: one rounded timber, with a shelf for whatever stands on the edge
    const prof = out - 0.22 > h + 0.05 ? [[out - 0.24, dn, 0.05], [out, dn, 0.06], [out, top, 0.05], [inn, top, 0], [inn, -SLAB - 0.03, 0], [out - 0.24, -SLAB - 0.03, 0]] : [[out - 0.24, dn, 0.05], [out, dn, 0.06], [out, top, 0.05], [out - 0.24, top, 0]];
    sweep(coarse, M1(roundPath(prof, 0, 2)), { inTo: F, tone: 0xffffff });
    // round pegs hold the truss: candy dots down the side
    const np = Math.max(1, Math.round(len / 2)); for (let i = 0; i < np; i++) disc(G, tr.at(len * (i + 0.5) / np), sg * out, -0.38, sg, 0.1, th[2]);
    if (kind === 'kerb') { const pairs = Math.max(1, Math.round(edgeLen / 2.4)), n = pairs * 2, prof2 = M1(roundPath([[h + 0.64, -0.17, 0], [h + 0.66, 0.1, 0.13], [h + 0.02, 0.1, 0.14], [h - 0.015, -0.03, 0]], 0.1, 3)); blocks(n, 0.09, 0.94, prof2, [sg * (h + 0.3), -0.1], (i) => (i % 2 ? CREAM : CANDY)); }
    // sausage links with constant length: every link swells between two soft creases
    function blocks(n, bev, sc, pr, mid, tone, slope = 0.55) { const L = len / n; for (let i = 0; i < n; i++) { const a = i * L, ss = [a, a + bev, ...(L > 1.5 ? [a + L / 2] : []), a + L - bev, a + L]; const c = lin(tone(i)), dk = c.map((x) => x * 0.8), m1 = ss.length - 1; sweep(fr(ss), pr, { closed: false, inTo: G, mid, tone: (l, y, s, j) => (j === 0 || j === m1 ? dk : c), grow: (j) => (j === 0 ? [sc, slope] : j === m1 ? [sc, -slope] : [1, 0]) }); }
      for (const q of [0, 1]) { const f = tr.at(q * len), nn = f.T.clone().multiplyScalar(q ? 1 : -1), c = lin(tone(q ? n - 1 : 0)), tri = THREE.ShapeUtils.triangulateShape(pr.map((p) => new THREE.Vector2(p[0], p[1])), []); for (const t of tri) for (const k of (q ? t : [t[0], t[2], t[1]])) G.v(f.P.clone().addScaledVector(f.L, mid[0] + (pr[k][0] - mid[0]) * sc).addScaledVector(f.U, mid[1] + (pr[k][1] - mid[1]) * sc), nn, 0, 0, c); } }
    if (kind === 'rail') {
      sweep(coarse, M1(roundPath([[h + 0.11, 0.44], [h + 0.29, 0.44], [h + 0.29, 0.77], [h + 0.11, 0.77]], 0.075, 2)), { inTo: G, tone: CREAM });
      const n = Math.max(1, Math.round(edgeLen / 2.5)), post = lathe([[0.17, 0], [0.15, 0.1], [0.105, 0.2], [0.105, 0.8], [0.16, 0.86], [0.15, 0.99], [0, 1.06]], { seg: 8, fillet: 0.03, steps: 1 }).toNonIndexed(); for (let i = 0; i < n; i++) stamp(G, tr.at(len * (i + 0.5) / n), sg * (h + 0.2), -0.02, post, (y) => (y > 0.83 ? CANDY : POST));
    }
    if (kind === 'bumper') {
      const n = Math.max(1, Math.round(edgeLen / 1.0)), tyre = lathe([[0.17, 0.3], [0.2, 0.36], [0.31, 0.33], [0.35, 0.18], [0.31, 0.0]].reverse(), { seg: 9, fillet: 0, steps: 1 }).toNonIndexed();
      for (let i = 0; i < n; i++) stamp(G, tr.at(len * (i + 0.5) / n), sg * (h + 0.35), -0.01, tyre, (y) => (y > 0.32 ? 0x716b92 : TYRE));
      const k = Math.max(1, Math.round(edgeLen / 3.6)) * 2, c = [sg * (h + 0.35), 0.5]; blocks(k, 0.2, 0.72, circle(c[0], c[1], 0.27, 0.22, 10), c, (i) => (i % 2 ? CREAM : CANDY), 0.5);
    }
    if (kind === 'wall') { sweep(coarse, M1([[h, -0.02], [h + 0.45, -0.02], [h + 0.42, 0.96], [h + 0.03, 0.96]]), { inTo: B, uv: 'wall' }); sweep(coarse, M1(roundPath([[h - 0.03, 0.9], [h + 0.48, 0.9], [h + 0.48, 1.1], [h - 0.03, 1.1]], 0.07, 2)), { inTo: F });
      const n = Math.max(1, Math.round(edgeLen / 4)); for (let i = 0; i < n; i++) { const f = tr.at(len * (i + 0.5) / n), a = f.P.clone().addScaledVector(f.L, sg * (h + 0.225)); bar(F, a.clone().addScaledVector(f.U, -0.02), a.clone().addScaledVector(f.U, 1.18), 0.55, 0.6, { up: f.T, ch: 0.08, seed: i }); disc(G, f, sg * (h - 0.05), 0.55, -sg, 0.13, th[2]); } }
    if (kind === 'verge') {
      const v = e, S2 = new Soup(); sweep(cuts, M1(roundPath([[h + v + 0.05, -0.2, 0], [h + v + 0.06, -0.02, 0.09], [h - 0.002, -0.003, 0], [h - 0.002, -0.16, 0]], 0, 3)), { inTo: S2, uv: 'grain' }); m.add(S2.geo(), roadMat('grass'), { ao: false });
      const R = rng(sg + 5), n = Math.round(edgeLen / 2.2); for (let i = 0; i < n; i++) { const s = len * (i + 0.2 + R() * 0.6) / n, l = sg * (h + 0.35 + R() * (v - 0.6)), f = tr.at(s), a = f.P.clone().addScaledVector(f.L, l).addScaledVector(f.U, -0.03); if (i % 3 === 1) { daisy(G, f, l, -0.01); daisy(G, tr.at(clamp(s + 0.45, 0, len)), l + 0.2, -0.01); } else { const n0 = G.n.length; for (const [x, z] of [[-0.12, 0.05], [0.02, -0.06], [0.14, 0.05]]) bar(G, a.clone().addScaledVector(f.L, x * 0.5), a.clone().addScaledVector(f.L, x * 1.4).addScaledVector(f.U, 0.24 + z).addScaledVector(f.T, z), 0.13, 0.08, { up: f.T, tone: 0x74cf48, taper: 0.15, ends: false }); for (let q = n0; q < G.n.length; q += 3) { G.n[q] = f.U.x; G.n[q + 1] = f.U.y; G.n[q + 2] = f.U.z; } } }
    }
    if (kind === 'ghost') { sweep(coarse, M1(roundPath([[h - 0.02, -0.02, 0], [h + 0.13, -0.02, 0], [h + 0.13, 0.05], [h - 0.02, 0.05]], 0.03, 2)), { inTo: G, tone: 0xa6ecff }); const n = Math.max(1, Math.round(edgeLen / 1.25)); const bead = ball(0.1, 8, 5).toNonIndexed(); for (let i = 0; i < n; i++) stamp(G, tr.at(len * (i + 0.5) / n), sg * (h + 0.06), 0.09, bead, () => 0xe6fbff); }
  }
  // --- underside: a planked belly, cross beams and an X truss between the two side beams
  const lo = -h - tr.eR + 0.2, hi = h + tr.eL - 0.2, yB = -SLAB - 0.03, filled = isFilled(tr, o), yT = yB - 0.17;
  if (o.surface !== 'glass') sweep(coarse, Array.from({ length: tr.bank ? 9 : 2 }, (_, i, k = tr.bank ? 8 : 1) => [lo + (hi - lo) * i / k, yB]), { closed: false, inTo: B, uv: 'grain' });
  if (!filled || (o.raise ?? 0) > 0) {
    const nb = Math.max(1, Math.round(len / 4)), nd = nb * 2, X = (s, l, y) => tr.pt(s, l, y);
    for (let i = 1; i < nd; i++) bar(F, X(len * i / nd, lo, yT), X(len * i / nd, hi, yT), 0.22, 0.3, { up: tr.at(len * i / nd).U, ends: false, seed: i, tone: i % 2 ? 0xf6e6d2 : 0xffffff });
    if (!filled) for (let i = 0; i < nb; i++) { const a = len * i / nb + 0.15, b = len * (i + 1) / nb - 0.15; for (const [p, q, y] of [[lo, hi, -0.47], [hi, lo, -0.53]]) { const parts = tr.bank ? 4 : tr.turn || tr.rise ? 2 : 1; for (let k = 0; k < parts; k++) { const t0 = k / parts, t1 = (k + 1) / parts; bar(F, X(a + (b - a) * t0, p + (q - p) * t0, y), X(a + (b - a) * t1, p + (q - p) * t1, y), 0.2, 0.1, { up: tr.at((a + b) / 2).U, ends: false, seed: i + 3, ch: 0.03, tone: soft }); } } disc2(G, tr.at((a + b) / 2), (lo + hi) / 2, -0.55, 0.2, th[2]); }
  }
  // end beams, flush with the joint; the way out carries a round toy-railway tongue, the way in its socket
  for (const e of [0, 1]) { const f = tr.at(e * len), d = e ? -0.11 : 0.11, a = f.P.clone().addScaledVector(f.T, d); bar(F, a.clone().addScaledVector(f.L, lo).addScaledVector(f.U, -0.41), a.clone().addScaledVector(f.L, hi).addScaledVector(f.U, -0.41), 0.22, 0.38, { up: f.U, ends: false, ch: 0.045, seed: 4 }); }
  { const f = tr.at(len), a = f.P.clone().addScaledVector(f.U, -0.4), key = [...arc(0, 0.15, 0.15, 10)].map((p) => [p[0], p[1]]); const K = extrude([[-0.09, -0.02, 0], [0.09, -0.02, 0], ...key.slice(1, -1), ], 0.2, { bevel: 0.03, round: 0, steps: 1, bseg: 1 }); const mt = new THREE.Matrix4().makeBasis(f.L, f.T, f.U.clone().negate()).setPosition(a); if (mt.determinant() !== 0) solidStamp(F, K, mt, 0xffe0b0); // tongue lies flat under the deck
    const g = tr.at(0); flatDisc(G, g.P.clone().addScaledVector(g.U, -0.4).addScaledVector(g.T, -0.003), g.T.clone().negate(), g.U, 0.24, 0.115, 0x8a5a3c); }
  if (filled) boardedRamp(tr, F, B, G, th);
  // --- legs: splayed toy trestles that reach the ground however the road leans
  for (const g of legsOf(tr, o)) { const { f, legs, gy } = g, up = f.T; const ext = (p, q, d) => p.clone().add(p.clone().sub(q).normalize().multiplyScalar(d));
    if (!g.fill) { bar(F, ext(legs[0].top, legs[1].top, 0.75), ext(legs[1].top, legs[0].top, 0.75), 0.42, 0.34, { up: f.U, ch: 0.07, seed: 2 }); }
    for (const l of legs) { bar(F, l.foot.clone().add(V3(0, 0.14, 0)), l.top, 0.4, 0.4, { up, ch: 0.08, ends: false, taper: 0.82, seed: 1 }); bar(G, l.foot, l.foot.clone().add(V3(0, 0.2, 0)), 0.62, 0.62, { up, ch: 0.09, tone: th[2] }); }
    const hh = Math.min(...legs.map((l) => l.top.y - gy)); const lerp = (l, y) => l.foot.clone().lerp(l.top, clamp((y - gy) / (l.top.y - gy)));
    if (hh > 1.5) { const bays = Math.max(1, Math.round((hh - 0.3) / 3)); for (let i = 0; i < bays; i++) { const y0 = gy + 0.4 + (hh - 0.55) * i / bays, y1 = gy + 0.4 + (hh - 0.55) * (i + 1) / bays; for (const [a, b, z] of [[0, 1, 0.12], [1, 0, -0.12]]) bar(F, lerp(legs[a], y0).addScaledVector(f.T, z), lerp(legs[b], y1).addScaledVector(f.T, z), 0.12, 0.2, { up: f.T.clone().cross(V3(0, 1, 0)), ends: false, ch: 0.03, tone: soft, seed: i }); if (i) bar(F, lerp(legs[0], y0), lerp(legs[1], y0), 0.24, 0.26, { up, ends: false }); } } }
  if (o.wear && o.surface === 'tarmac' && o.skids) for (const k of o.skids) for (const q of [-0.62, 0.62]) stroke(P, tr, k.s0, k.s1, (t) => k.l + q + (k.bend || 0) * smooth(t), 0.13, 0x82788c, 0.006);
  if (o.extra) o.extra({ m, tr, o, D, P, G, F, B, th });
  for (const [s, mat] of [[D, road], [P, PAINTM()], [G, GLOSS()], [F, frame], [B, fillM]]) if (s.p.length) m.add(s.geo(), mat, { ao: false, shadow: s !== P });
  return tr;
}
const arc = (cx, cy, r, n) => Array.from({ length: n + 1 }, (_, i) => { const a = -Math.PI * 0.3 + i / n * Math.PI * 1.6; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0]; });
const circle = (x, y, rx, ry, n) => Array.from({ length: n + 1 }, (_, i) => { const a = i / n * Math.PI * 2 - Math.PI / 2; return [x + Math.cos(a) * rx, y + Math.sin(a) * ry]; });
// drop a ready geometry standing on the road at lateral l
export function solidStamp(S, g, mt, tone) { const p = V3(), n = V3(), nm = new THREE.Matrix3().getNormalMatrix(mt), P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, flip = mt.determinant() < 0, f = typeof tone === 'function' ? tone : null, c0 = f ? null : lin(tone);
  for (let i = 0; i < P.count; i += 3) { const c = f ? lin(f((P.getY(i) + P.getY(i + 1) + P.getY(i + 2)) / 3)) : c0; for (const k of flip ? [0, 2, 1] : [0, 1, 2]) { p.fromBufferAttribute(P, i + k).applyMatrix4(mt); n.fromBufferAttribute(N, i + k).applyMatrix3(nm).normalize(); S.v(p, n, U ? U.getX(i + k) : 0, U ? U.getY(i + k) : 0, c); } } }
export const stamp = (S, f, l, y, g, tone) => solidStamp(S, g, new THREE.Matrix4().makeBasis(f.L, f.U, f.T).setPosition(f.P.clone().addScaledVector(f.L, l).addScaledVector(f.U, y)), tone);
function dome(S, c, n, u, r, d, tone, k = 8) { const v = n.clone().cross(u).normalize(), w = u.clone().addScaledVector(n, -u.dot(n)).normalize(), col = lin(tone), P = (a, q, z) => c.clone().addScaledVector(v, Math.cos(a) * q).addScaledVector(w, Math.sin(a) * q).addScaledVector(n, z), N = (a, z) => n.clone().multiplyScalar(z).addScaledVector(v, Math.cos(a)).addScaledVector(w, Math.sin(a)).normalize();
  for (let i = 0; i < k; i++) { const a = -i / k * Math.PI * 2, b = -(i + 1) / k * Math.PI * 2; const A = [P(a, r, 0), N(a, 0.2)], B = [P(b, r, 0), N(b, 0.2)], E = [P(a, r * 0.72, d), N(a, 1.6)], F = [P(b, r * 0.72, d), N(b, 1.6)], O = [c.clone().addScaledVector(n, d * 1.15), n]; for (const [p, q] of [A, B, E, B, F, E, E, F, O]) S.v(p, q, 0, 0, col); } }
function flatDisc(S, c, n, u, rx, ry, tone) { const v = n.clone().cross(u).normalize(), col = lin(tone); for (let i = 0; i < 14; i++) { const q = (j) => c.clone().addScaledVector(v, Math.cos(j / 14 * Math.PI * 2) * rx).addScaledVector(u, Math.sin(j / 14 * Math.PI * 2) * ry); for (const p of [c, q(i + 1), q(i)]) S.v(p, n, 0, 0, col); } }
const disc = (S, f, l, y, sg, r, tone) => dome(S, f.P.clone().addScaledVector(f.L, l).addScaledVector(f.U, y), f.L.clone().multiplyScalar(sg), f.U, r, 0.05, tone);
const disc2 = (S, f, l, y, r, tone) => dome(S, f.P.clone().addScaledVector(f.L, l).addScaledVector(f.U, y), f.U.clone().negate(), f.T, r, 0.05, tone);
const daisy = (S, f, l, y) => { const c = f.P.clone().addScaledVector(f.L, l).addScaledVector(f.U, y); dome(S, c, f.U, f.T, 0.17, 0.07, 0xfffaf0, 7); dome(S, c.clone().addScaledVector(f.U, 0.07), f.U, f.T, 0.075, 0.05, C.yellow, 6); };

// Solid ramp: boarded walls set back behind a chunky painted-wood truss, flat base, tall end framed like a toy bridge
function boardedRamp(tr, F, B, G, th) {
  const brace = th === TH.wood || th === TH.dirt || th === TH.snow ? 0xf3dcc0 : 0xe9e6ee, y0 = lowest(tr), n = Math.max(2, Math.round(tr.len / 2.6)), at = (s, l) => { const f = tr.at(s); return { x: f.P.clone().addScaledVector(f.L, l), top: f.P.y - DECK_T / Math.max(0.5, f.U.y) }; };
  const quad = (a, b, c, d, nn, col = [1, 1, 1], uv = null) => { const V = [a, b, c, a, c, d]; for (const p of V) { const [u, v] = uv ? uv(p) : [Math.abs(nn.x) > 0.5 ? p.z : p.x, p.y]; B.v(p, nn, u, v, col); } }, S = tr.cuts(1);
  for (const [sg, e] of [[1, tr.eL], [-1, tr.eR]]) { const out = sg * (tr.h + e - 0.1), fx = sg * (tr.h + e - 0.075), nn = V3(sg, 0, 0), P = (s, l, y) => at(s, l).x.setY(y);
    for (let i = 0; i < S.length - 1; i++) { const a = S[i], b = S[i + 1], A = P(a, out, y0 + 0.02), D = P(b, out, y0 + 0.02), E = P(a, out, at(a, out).top + 0.1), H = P(b, out, at(b, out).top + 0.1); const sh = [0.96, 0.96, 0.98]; sg > 0 ? quad(D, A, E, H, nn, sh) : quad(A, D, H, E, nn, sh); }
    const hy = (s) => at(s, fx).top - y0; // truss: sill, posts, one brace per bay leaning with the climb
    const s0 = (() => { for (let i = 0; i < 60; i++) { const s = tr.len * (tr.rise > 0 ? i : 60 - i) / 60; if (hy(s) > 0.24) return s; } return tr.len / 2; })(), a0 = tr.rise > 0 ? s0 : 0, a1 = tr.rise > 0 ? tr.len : s0; bar(F, P(a0, fx, y0 + 0.13), P(a1, fx, y0 + 0.13), 0.15, 0.26, { ch: 0.05, ends: true });
    for (let i = 0; i <= n; i++) { const s = clamp(tr.len * i / n, 0.13, tr.len - 0.13), H = hy(s); if (H < 0.55) continue; bar(F, P(s, fx, y0 + 0.2), P(s, fx, y0 + H + 0.05), 0.26, 0.15, { up: V3(sg, 0, 0), ends: false, seed: i }); disc(G, { P: P(s, 0, y0 + 0.13), L: V3(1, 0, 0), U: V3(0, 1, 0), T: V3(0, 0, 1) }, sg * (Math.abs(fx) + 0.075), 0, sg, 0.09, th[2]);
      const t = clamp(tr.len * (i + (tr.rise > 0 ? -1 : 1)) / n, 0.13, tr.len - 0.13), H2 = hy(t); if (H2 < 0.42 || t === s) continue; const dz = Math.sign(s - t) * 0.12; bar(F, P(t + dz, fx - sg * 0.02, y0 + 0.24), P(s - dz, fx - sg * 0.02, y0 + H - 0.04), 0.2, 0.11, { up: V3(sg, 0, 0), ends: false, seed: i + 5, tone: brace }); } }
  const lo = -(tr.h + tr.eR - 0.1), hi = tr.h + tr.eL - 0.1; quad(V3(hi, y0 + 0.02, tr.P[0].z), V3(lo, y0 + 0.02, tr.P[0].z), V3(lo, y0 + 0.02, tr.P[tr.n - 1].z), V3(hi, y0 + 0.02, tr.P[tr.n - 1].z), V3(0, -1, 0), [0.92, 0.9, 0.9], (p) => [p.z, p.x]);
  for (const e of [0, 1]) { const f = tr.at(e * tr.len), top = f.P.y - DECK_T, H = top - y0; if (H < 0.3) continue; const s = e ? 1 : -1, zz = f.P.z - s * 0.12, zf = f.P.z - s * 0.08, nn = V3(0, 0, s), p = (x, y, z = zf) => V3(x, y, z), a = p(lo, y0, zz), b = p(hi, y0, zz), c = p(hi, top + 0.2, zz), d = p(lo, top + 0.2, zz); e ? quad(a, b, c, d, nn) : quad(b, a, d, c, nn);
    bar(F, p(lo, y0 + 0.14), p(hi, y0 + 0.14), 0.16, 0.28, {}); const k = Math.max(2, Math.round((hi - lo) / 4.2)); for (let i = 0; i <= k; i++) { const x = clamp(lo + (hi - lo) * i / k, lo + 0.1, hi - 0.1); bar(F, p(x, y0 + 0.24), p(x, top + 0.06), 0.28, 0.16, { up: nn, ends: false, seed: i }); }
    if (H > 1.2) for (let i = 0; i < k; i++) { const x0 = lo + (hi - lo) * i / k + 0.2, x1 = lo + (hi - lo) * (i + 1) / k - 0.2, z = zf - s * 0.02; bar(F, p(x0, y0 + 0.3, z), p(x1, top - 0.03, z), 0.22, 0.11, { up: nn, ends: false, tone: brace, seed: i }); bar(F, p(x1, y0 + 0.3, z - s * 0.015), p(x0, top - 0.03, z - s * 0.015), 0.22, 0.11, { up: nn, ends: false, tone: brace, seed: i + 2 }); dome(G, p((x0 + x1) / 2, (y0 + top + 0.27) / 2, f.P.z - s * 0.05), nn, V3(0, 1, 0), 0.3, 0.05, th[2], 14); } }
}

// ------------------------------------------------------------------ hitbox: boxes that follow bends, slope and bank. `swept` holds the exact corners of the
// same slice (start and end quads: outer left, outer right, then underneath), ready for the game's sweptSection collider.
const euler = (L, U, T) => { const e = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(L, U, T)); return [e.x, e.y, e.z].map((v) => +v.toFixed(5)); };
export function trackHitbox(o) {
  const tr = trace(o), out = [], { h, len } = tr, r = (v) => [v.x, v.y, v.z].map((x) => +x.toFixed(4)), filled = isFilled(tr, o), y0 = lowest(tr), ln = (e, v) => ({ kerb: 0.6, verge: v, rail: 0.36, wall: 0.45, bumper: 0.7 }[e] ?? 0);
  const slice = (n, l0, l1, b, t, extra) => { for (let i = 0; i < n; i++) { const s0 = len * i / n, s1 = len * (i + 1) / n, f = tr.at((s0 + s1) / 2), L = Math.max(...[l0, l1].map((l) => tr.pt(s0, l).distanceTo(tr.pt(s1, l)))), mid = tr.pt(s0, 0).add(tr.pt(s1, 0)).multiplyScalar(0.5); // chord middle, so slopes sit on the road
    const Lc = Math.abs(l0 + l1) > 1 ? tr.pt(s0, (l0 + l1) / 2).distanceTo(tr.pt(s1, (l0 + l1) / 2)) + 0.02 : L; const p = mid.addScaledVector(f.L, (l0 + l1) / 2).addScaledVector(f.U, b); const q = (s) => [[l0, t], [l1, t], [l1, b], [l0, b]].map(([l, y]) => r(tr.pt(s, l, y))); out.push({ type: 'box', size: [+Math.abs(l1 - l0).toFixed(3), +(t - b).toFixed(3), +Lc.toFixed(3)], pos: r(p), rot: euler(f.L, f.U, f.T), ...(tr.flat ? {} : { swept: { start: q(s0), end: q(s1) } }), ...extra }); } };
  const n = tr.flat ? 1 : tr.turn ? Math.max(2, Math.ceil(tr.bank ? len / 1 : o.angle / 5)) : Math.ceil(len / 1.5), wL = h + ln(o.edgeL, o.verge), wR = h + ln(o.edgeR, o.verge);
  slice(n, -wR, wL, -DECK_T, 0, { note: 'road' });
  for (const [e, sg] of [[o.edgeL, 1], [o.edgeR, -1]]) { const spec = { rail: [0.08, 0.32, 0, 0.8], wall: [0, 0.45, 0, 1.1], bumper: [0, 0.7, 0, 0.72] }[e]; if (spec) slice(tr.flat ? 1 : n, ...(sg > 0 ? [h + spec[0], h + spec[1]] : [-h - spec[1], -h - spec[0]]), spec[2], spec[3], { note: e, ...(e === 'bumper' ? { bouncy: true } : {}) }); }
  if (filled) { const m = 8; for (let i = 0; i < m; i++) { const a = tr.pt(len * i / m, 0), b = tr.pt(len * (i + 1) / m, 0), H = Math.min(a.y, b.y) - DECK_T * 1.05 - y0; if (H > 0.15) out.push({ type: 'box', size: [+(wL + wR - 0.06).toFixed(3), +H.toFixed(3), +Math.abs(b.z - a.z).toFixed(3)], pos: [+((wL - wR) / 2).toFixed(3), y0, +((a.z + b.z) / 2).toFixed(3)], note: 'solid under the ramp' }); } }
  for (const g of legsOf(tr, o)) for (const l of g.legs) { const T = l.top.clone().sub(l.foot), H = T.length(); T.normalize(); const Z = g.f.T.clone().addScaledVector(T, -g.f.T.dot(T)).normalize(), X = T.clone().cross(Z); out.push({ type: 'box', size: [0.46, +H.toFixed(3), 0.46], pos: r(l.foot), rot: euler(X, T, Z), note: 'trestle leg' }); }
  return out;
}
// sockets, for the game and for the joint test: where the next tile starts
export const exitOf = (o) => { const tr = trace(o), f = tr.at(tr.len); return { pos: f.P.clone().sub(V3(0, DECK_Y, 0)), yaw: Math.atan2(f.T.x, f.T.z), T: f.T, U: f.U, w: tr.W }; };

// One tile. d = its defaults, prep(o) may add chevrons / skids / extra
export const tile = (d, prep = (o) => o) => ({ opts: (o) => prep(full(d, o)), build: (o) => { const m = new Model(); buildTrack(m, prep(full(d, o))); return m.done({ ao: 0 }); }, hitbox: (o) => { const q = prep(full(d, o)); return [...trackHitbox(q), ...(q.solids ? q.solids(q) : [])]; } });
export { Soup, stroke, decal, dome, disc, lin, CANDY, CREAM, POST, TYRE, NAVY, starPts, arrowPts, picture };
