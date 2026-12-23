import { Model, M, THREE, V3, clamp } from '../worldkit.js';
import { shine, plain, steel, boardMat, stoneMat, RED, WHITE, YELLOW, SKY } from './_plain.js';
// Kart track of the second round (kt_grid, kt_straight, kt_curve_30, kt_bank_45, kt_ramp_up): a plain road, fat red and white kerbs, one clean side.
// The centre line is the old game's own (src/parts/kit_kart_track.js), so sockets, widths, heights and banks are unchanged. ORIGIN: the foot of
// the entry socket. The road comes in at [0, 0.35, 0] heading +Z. All parts share one set of cross rows, so nothing gapes on a bend.
// options: width, surface, edgeL, edgeR, verge, theme, dir, length, angle, radius, bank, rise, gridSlots, stagger, pitchIn, rollIn,
//   supports ('auto' | 'none'), raise (metres from the origin down to the ground: the legs reach it), trestle (open ramp)
export const DECK_Y = 0.35, DECK_T = 0.6;
const DEG = Math.PI / 180, smooth = (q) => q * q * (3 - 2 * q);
export const SURFACES = [['tarmac', 'Tarmac'], ['cobble', 'Cobbles'], ['grass', 'Grass'], ['sand', 'Sand'], ['mud', 'Mud'], ['ice', 'Ice'], ['rubber', 'Rubber'], ['tar', 'Tar'], ['glass', 'Glass'], ['cloud', 'Cloud'], ['rainbow', 'Rainbow'], ['conveyor', 'Conveyor'], ['mag', 'Mag rail'], ['snow', 'Snow']];
export const EDGES = [['kerb', 'Kerb'], ['rail', 'Guard rail'], ['bumper', 'Tyre and tube bumper'], ['wall', 'Wall'], ['verge', 'Grass verge'], ['open', 'Open edge'], ['ghost', 'Ghost edge']];
export const THEMES = [['wood', 'Wood'], ['asphalt', 'Asphalt'], ['stone', 'Stone'], ['castle', 'Castle'], ['candy', 'Candy'], ['ice', 'Ice'], ['neon', 'Neon'], ['metal', 'Metal'], ['sand', 'Sandstone'], ['cloud', 'Cloud'], ['crystal', 'Crystal'], ['paper', 'Paper'], ['brick', 'Brick'], ['jungle', 'Jungle']];


// ------------------------------------------------------------------ the centre line
// kind 'line' {length, rise} or 'turn' {angle, radius, dir}; both take bank. Same half metre samples and frames as the old game.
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

// ------------------------------------------------------------------ colours: every road and side style is one plain colour or material
const ROAD = {
  tarmac: () => plain(0x9298ae), cobble: () => stoneMat(0xd2c7b4), grass: () => plain(0x6fd44c), sand: () => plain(0xffdf94), mud: () => plain(0xb9804f), ice: () => shine(0x9fe2fb), rubber: () => shine(0xff8fb0),
  tar: () => shine(0x6d6290), glass: () => M(0xd8f4ff, { kind: 'glass', opacity: 0.6, depthWrite: true, reflect: 0.2 }), cloud: () => plain(0xf4f8ff), rainbow: () => M(WHITE), conveyor: () => plain(0x8b97c4), mag: () => shine(0x8f7fe0), snow: () => plain(0xf1f8ff),
};
const RAINBOW = [0xff6f86, 0xff9d55, 0xffd94f, 0x7ddb63, 0x5cc8f5, 0x7f8cf5, 0xc77df0];
const SIDE = {
  wood: () => boardMat(), asphalt: () => plain(0xb4b2cc), stone: () => stoneMat(), castle: () => stoneMat(0xa9bdec), candy: () => shine(0xff86b0), ice: () => shine(0x8fdcfa), neon: () => shine(0x9a63e0), metal: () => steel(), sand: () => stoneMat(0xf6d391),
  cloud: () => plain(0xf4f8ff), crystal: () => shine(0xcba4ff), paper: () => plain(0xfff0cf), brick: () => plain(0xf07f5e), jungle: () => plain(0x55c24a), dirt: () => plain(0xd2935a), rock: () => stoneMat(0x9d92c4), snow: () => plain(0xe6f2ff),
};
const AUTO = { tarmac: 'wood', cobble: 'castle', grass: 'dirt', sand: 'sand', mud: 'dirt', ice: 'ice', rubber: 'candy', tar: 'rock', glass: 'crystal', cloud: 'cloud', rainbow: 'neon', conveyor: 'metal', mag: 'metal', snow: 'snow' };
const sideMat = (o) => (SIDE[o.theme] || SIDE[AUTO[o.surface]] || SIDE.wood)();

// ------------------------------------------------------------------ geometry
const lin = (c) => { const q = new THREE.Color(c); return [q.r, q.g, q.b]; }, ONE = [1, 1, 1];
class Soup { // plain triangles; every quad is turned so that it faces its normal
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; }
  tri(a, b, c) { const n = b.p.clone().sub(a.p).cross(c.p.clone().sub(a.p)); if (n.lengthSq() < 1e-12) return; for (const v of n.dot(a.n) < 0 ? [a, c, b] : [a, b, c]) { this.p.push(v.p.x, v.p.y, v.p.z); this.n.push(v.n.x, v.n.y, v.n.z); this.u.push(v.u || 0, v.v || 0); this.c.push(...(v.c || ONE)); } }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  geo() { const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2], ['color', this.c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); return g; }
}
const on = (f, l, y) => f.P.clone().addScaledVector(f.L, l).addScaledVector(f.U, y), dir = (f, x, y) => V3().addScaledVector(f.L, x).addScaledVector(f.U, y);
// Pull a profile [[l, y], ...] along the rows. Listed from the outside over the top to the inside; `sg` mirrors it to the right-hand edge.
// soup(j): which soup row j goes to. round: soft normals along the profile. ends: close both ends.
function sweep(rows, prof, sg, soup, { round = true, closed = false, ends = false } = {}) {
  const N = prof.length, m = closed ? N : N - 1, seg = Array.from({ length: m }, (_, i) => { const a = prof[i], b = prof[(i + 1) % N], x = b[1] - a[1], y = a[0] - b[0], q = Math.hypot(x, y) || 1; return [x / q, y / q, q]; });
  const nr = (i, j) => { const a = seg[i], b = round ? seg[j] : null; return b ? [a[0] + b[0], a[1] + b[1]] : a; }; let d = 0;
  for (let i = 0; i < m; i++) {
    const a = prof[i], b = prof[(i + 1) % N], na = nr(i, closed ? (i - 1 + m) % m : i - 1), nb = nr(i, closed ? (i + 1) % m : i + 1), d1 = d + seg[i][2], v = (f, p, n, u) => ({ p: on(f, sg * p[0], p[1]), n: dir(f, sg * n[0], n[1]).normalize(), u, v: f.s });
    for (let j = 0; j < rows.length - 1; j++) soup(j).quad(v(rows[j], a, na, d), v(rows[j], b, nb, d1), v(rows[j + 1], b, nb, d1), v(rows[j + 1], a, na, d)); d = d1;
  }
  if (ends) for (const e of [0, rows.length - 1]) { const f = rows[e], n = f.T.clone().multiplyScalar(e ? 1 : -1), P = prof.map((p) => ({ p: on(f, sg * p[0], p[1]), n, u: p[1], v: p[0] })); for (let i = 1; i < N - 1; i++) soup(e ? e - 1 : 0).tri(P[0], P[i], P[i + 1]); }
}
// Paint on the road: a convex shape [[s, l], ...] cut at every row, so it lies flat on the road's own facets.
function decal(S, rows, poly, tone, y = 0.015) {
  const c = lin(tone), clip = (P, s, keep) => { const o = []; P.forEach((a, i) => { const b = P[(i + 1) % P.length], x = (a[0] - s) * keep, z = (b[0] - s) * keep; if (x >= 0) o.push(a); if (x * z < 0) o.push([s, a[1] + (b[1] - a[1]) * x / (x - z)]); }); return o; };
  for (let j = 0; j < rows.length - 1; j++) { const a = rows[j], b = rows[j + 1], Q = clip(clip(poly, a.s, 1), b.s, -1); if (Q.length < 3) continue;
    const V = Q.map(([s, l]) => { const t = (s - a.s) / (b.s - a.s); return { p: on(a, l, y).lerp(on(b, l, y), t), n: a.U.clone().lerp(b.U, t).normalize(), c }; }); for (let i = 1; i < V.length - 1; i++) S.tri(V[0], V[i], V[i + 1]); }
}
const box = (s0, s1, l0, l1) => [[s0, l0], [s1, l0], [s1, l1], [s0, l1]];

// ------------------------------------------------------------------ one tile
const DEF = { width: 12, surface: 'tarmac', edgeL: 'kerb', edgeR: null, verge: 2.5, theme: 'auto', dir: 'left', pitchIn: 0, rollIn: 0, supports: 'auto' };
export const full = (d, o = {}) => { const q = { ...DEF, ...d }; for (const k in o) if (o[k] != null) q[k] = o[k]; q.edgeR = q.edgeR || q.edgeL; return q; };
const lowest = (tr) => { let y = 0; for (let i = 0; i < tr.n; i++) for (const [e, sg] of [[tr.eL, 1], [tr.eR, -1]]) y = Math.min(y, tr.P[i].y + tr.L[i].y * sg * (tr.h + e) - tr.U[i].y * DECK_T); return y; };
// a solid ramp unless it is asked to be open, climbs very high or leans over
const isFilled = (tr, o) => !!tr.rise && !o.trestle && Math.abs(tr.rise) <= 6 && !tr.turn && !o.rollIn && !o.pitchIn;
function legsOf(tr, o) {
  if (o.supports === 'none' || !tr.U.every((u) => u.y > 0.7)) return []; const base = lowest(tr), fill = isFilled(tr, o), gy = -(o.raise ?? -base), out = [], n = Math.max(1, Math.round(tr.len / 8));
  for (let i = 0; i < n; i++) { const f = tr.at(tr.len * (i + 0.5) / n), y = fill ? base : f.P.y - DECK_T; if (y - gy < (fill ? 0.3 : 0.55)) continue; const H = Math.hypot(f.T.x, f.T.z) || 1, S = V3(f.T.z / H, 0, -f.T.x / H);
    const legs = [-1, 1].map((sg) => { const l = sg * tr.h * 0.62, top = on(f, l, -DECK_T); if (fill) top.y = base; const foot = top.clone().addScaledVector(S, sg * Math.min(0.9, 0.12 * Math.max(0, top.y - gy))); foot.y = gy; return { top, foot }; }).filter((l) => l.top.y - gy > 0.4);
    out.push({ f, legs }); }
  return out;
}
export function buildTrack(m, o) {
  const tr = trace(o), { h, len } = tr, B = () => new Soup(), D = B(), P = B(), R = B(), W = B(), S = B(), X = B(), filled = isFilled(tr, o), y0 = lowest(tr);
  // rows: an even number of kerb blocks of about 2 m, so every tile starts red and ends white; bends, banks and hills get more rows per block
  const blocks = Math.max(2, Math.round(len / 4.4) * 2), L = len / blocks, per = Math.max(1, Math.ceil(L / (tr.bank || tr.rise ? 1.25 : tr.turn ? Math.sqrt(o.radius * 0.13) : 99))), nr = blocks * per, rows = Array.from({ length: nr + 1 }, (_, i) => tr.at(len * i / nr));
  const stripe = (j) => (Math.floor(j / per) % 2 ? W : R), all = (s) => () => s, out = [0, 0], k2 = filled ? 0.5 : 1; // the tall wall of a ramp gets boards twice as broad: calmer
  // the road
  const cols = o.surface === 'rainbow' ? 7 : tr.bank ? 4 : 1, tone = (i) => (cols === 7 ? lin(RAINBOW[i]) : ONE), v = (f, l, c, y = 0) => ({ p: on(f, l, y), n: f.U, u: l, v: f.s, c }), at = (i) => -h + tr.W * i / cols;
  for (let i = 0; i < cols; i++) for (let j = 0; j < nr; j++) D.quad(v(rows[j], at(i), tone(i)), v(rows[j], at(i + 1), tone(i)), v(rows[j + 1], at(i + 1), tone(i)), v(rows[j + 1], at(i), tone(i)));
  for (const e of [0, nr]) for (let i = 0; i < cols; i++) { const f = rows[e], g = { ...f, P: f.P.clone().addScaledVector(f.T, e ? 0.02 : -0.02) }; D.quad(...[[f, i], [f, i + 1], [g, i + 1], [g, i]].map(([q, k]) => v(q, at(k), tone(i), -0.004))); } // a hair of road under each joint: no light shows through
  // the edges, then one clean side below them
  [[o.edgeL, 1], [o.edgeR, -1]].forEach(([kind, sg], k) => {
    const fat = (pts, soup, q) => sweep(rows, pts.map(([l, y]) => [h + l, y]), sg, soup, q); let e = 0, top = 0;
    if (kind === 'rail') { e = 0.36; fat([[e, 0], [0, 0]], all(S)); fat([[0.27, 0.42], [0.36, 0.61], [0.27, 0.82], [0.11, 0.82], [0.04, 0.61], [0.11, 0.42]], all(W), { closed: true, ends: true }); for (let i = 0, n = Math.max(1, Math.round(len / 3)); i < n; i++) { const f = tr.at(len * (i + 0.5) / n); post(R, on(f, sg * (h + 0.19), -0.02), on(f, sg * (h + 0.19), 0.5), f.T, 0.18, 0.13, 6); } }
    else if (kind === 'bumper') { e = 0.62; fat([[e, 0], [0.7, 0.24], [0.6, 0.55], [0.35, 0.72], [0.1, 0.55], [0, 0.24], [0.06, 0]], stripe, { ends: true }); fat([[0.08, 0], [0, 0]], all(S)); }
    else if (kind === 'wall') { e = 0.45; fat([[e, 0], [e, 0.95], [0.36, 1.1], [0.09, 1.1], [0, 0.95], [0, 0]], all(S), { round: false, ends: true }); }
    else if (kind === 'verge') { e = o.verge; top = -0.12; fat([[e, top], [e + 0.06, -0.04], [e - 0.08, 0.04], [e - 0.35, 0.05], [0, 0]], all(X), { ends: true }); }
    else if (kind === 'ghost') { e = 0.14; fat([[e, 0], [e, 0.08], [0, 0.08], [0, 0]], all(X), { round: false, ends: true }); }
    else if (kind !== 'open') { e = 0.58; top = -0.16; fat([[e, top], [0.67, 0], [0.52, 0.13], [0.13, 0.13], [-0.04, -0.01]], stripe, { ends: true }); }
    const foot = h + e - 0.1; out[k] = foot; // tucks in a little towards the bottom
    for (let j = 0; j < nr; j++) { const q = (f, low) => { const p = on(f, sg * (low ? foot : h + e), low ? -DECK_T : top), deep = f.P.y - DECK_T - y0; if (low && filled) p.y = y0; return { p, n: dir(f, sg, -0.15).normalize(), u: low ? 0.02 : (top + DECK_T - 0.04 + (filled ? deep : 0)) * k2, v: f.s * k2, c: ONE }; }; S.quad(q(rows[j], 0), q(rows[j], 1), q(rows[j + 1], 1), q(rows[j + 1], 0)); }
    for (const z of [0, nr]) { const f = rows[z], n = f.T.clone().multiplyScalar(z ? 1 : -1), c = (l, y, low) => { const p = on(f, sg * l, y); if (low && filled) p.y = y0; return { p, n, u: low ? 0.02 : (y + DECK_T - 0.04 + (filled ? f.P.y - DECK_T - y0 : 0)) * k2, v: sg * l * k2 }; }; if (top < 0) S.tri(c(h + e, top), c(h, top), c(h, 0)); S.quad(c(0, 0), c(0, -DECK_T, 1), c(foot, -DECK_T, 1), c(h + e, top)); if (top < 0) S.tri(c(0, 0), c(h + e, top), c(h, 0)); }
  });
  for (let j = 0; j < nr; j++) { const q = (f, l) => { const p = on(f, l, -DECK_T); if (filled) p.y = y0; return { p, n: f.U.clone().negate(), u: l, v: f.s }; }; S.quad(q(rows[j], -out[1]), q(rows[j], out[0]), q(rows[j + 1], out[0]), q(rows[j + 1], -out[1])); }
  // paint: white dashes, or whatever the tile asks for
  if (o.paint) o.paint({ tr, o, paint: (poly, c, y) => decal(P, rows, poly, c, y) });
  if (o.surface === 'conveyor' || o.chevrons) arrows(tr, (poly) => decal(P, rows, poly, YELLOW));
  else if (o.surface === 'mag') decal(P, rows, box(0, len, -0.6, 0.6), 0x9df2ff);
  else if (o.surface === 'tarmac' && !o.grid && tr.W >= 7) for (let i = 0, n = Math.max(1, Math.round(len / 4)); i < n; i++) { const c = len * (i + 0.5) / n; decal(P, rows, box(c - 0.9, c + 0.9, -0.18, 0.18), WHITE); }
  // legs: plump round posts that widen to the ground
  for (const g of legsOf(tr, o)) for (const l of g.legs) post(S, l.foot, l.top.clone().add(l.top.clone().sub(l.foot).normalize().multiplyScalar(0.25)), g.f.T, 0.42, 0.24);
  const extra = [o.edgeL, o.edgeR].includes('ghost') ? shine(0xa6ecff) : plain(0x6fd44c);
  for (const [s, mat] of [[D, (ROAD[o.surface] || ROAD.tarmac)()], [P, M(WHITE, { offset: 3, rim: 0.05 })], [R, shine(RED)], [W, shine(WHITE)], [S, sideMat(o)], [X, extra]]) if (s.p.length) m.add(s.geo(), mat, { ao: false, shadow: s !== P });
  return tr;
}
function arrows(tr, put) { const n = Math.max(1, Math.round(tr.len / 6)), w = tr.W * 0.24; for (let i = 0; i < n; i++) { const c = tr.len * (i + 0.5) / n; for (const s of [-1, 1]) put([[c + 1.2, 0], [c - 0.3, s * w], [c - 1.8, s * w], [c - 0.3, 0]]); } }
function post(S, a, b, t, ra, rb, k = 8) { const T = b.clone().sub(a).normalize(), X = t.clone().addScaledVector(T, -t.dot(T)).normalize(), Y = T.clone().cross(X), H = a.distanceTo(b), v = (i, p, r, u) => { const q = i / k * Math.PI * 2, n = X.clone().multiplyScalar(Math.cos(q)).addScaledVector(Y, Math.sin(q)); return { p: p.clone().addScaledVector(n, r), n, u: 0.1 + 0.8 * Math.abs(((i / k * 2) % 2) - 1) * 0.5, v: u }; };
  for (let i = 0; i < k; i++) S.quad(v(i, a, ra, 0), v(i + 1, a, ra, 0), v(i + 1, b, rb, H), v(i, b, rb, H)); }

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

// One tile. d = its defaults, more = fixed extras (chevrons, grid, paint)
export const tile = (d, more = {}) => { const opts = (o) => ({ ...full(d, o), ...more }); return { opts, build: (o) => { const m = new Model(); buildTrack(m, opts(o)); return m.done({ ao: 0 }); }, hitbox: (o) => trackHitbox(opts(o)) }; };
export { box };
