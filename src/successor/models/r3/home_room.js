// Third round, second pass: a plain open dolls' house room, the quiet backdrop for furniture. Wooden corner posts, one top rail and one sill make the frame.
// Inside: wallpaper above, one painted band below, a wooden rail between them exactly as high as the low front wall, one skirting. Outside: broad lapped boards.
// opts: w, h, d, or size [w, h, d] (a size that is not a list, like the gallery's 'm', is ignored; h = wall height above the floor), door 'front|back|left|right|none', cutaway, wall, floor (finish ids), windows, outside (colour name or hex), curtain (colour of the door mat), colors.
// The wallpaper and floor meshes carry userData.fin = 'wall' | 'floor': set their .material = finish(id) to redecorate without rebuilding.
import { THREE, M, paint, rng, clamp } from '../worldkit.js';
import { WOOD } from './_furniture_paint.js';
import { finish, finishInfo } from './_furniture_finishes.js';
// ------------------------------------------------------------------ measurements (metres). Walls 0.2 thick, floor at 0.2, doorway 1.4 x 2.2, low front 0.7: the game's collision relies on them
const T = 0.2, FL = 0.2, LOW = 0.7, DW = 1.4, DH = 2.2, PW = 0.24, PLATE = 0.12, RAIL = 0.075, CAS = 0.14, WIN = 1.16;
const OUT = { rose: 0xd0605a, butter: 0xf8d272, sky: 0x5f9cc8, mint: 0x74b98e, lilac: 0x9d86c6 }, DOOR = 0x7d4526;
const num = (v, d, a, b) => (Number.isFinite(+v) && v != null ? clamp(+v, a, b) : d), hex = (v, d) => (v == null ? d : new THREE.Color(v).getHex());
function read(o = {}) {
  const s = Array.isArray(o.size) ? o.size : [], W = num(o.w ?? s[0], 8, 4, 24), H = num(o.h ?? s[1], 3, 2.4, 8), D = num(o.d ?? s[2], 6, 4, 24), wall = o.wall || 'wall_clover', k = o.colors || {};
  return { W, H, D, door: o.door || 'front', cut: o.cutaway !== false, wall, floor: o.floor || 'floor_pine', windows: o.windows !== false, boards: hex(k.boards, OUT[o.outside] ?? hex(o.outside && /^(#|0x|\d)/.test(o.outside) ? o.outside : null, OUT.sky)), trim: hex(k.trim, 0xf8ebcf), wood: k.wood == null ? null : hex(k.wood), cloth: hex(k.cloth, hex(o.curtain, finishInfo(wall).curtain)), top: FL + H };
}
// the four sides from above: middle of the outer face, the way along it (outward is to its right hand), length
const sides = (c) => [['front', 0, c.D / 2, 1, 0, c.W], ['right', c.W / 2, 0, 0, -1, c.D], ['back', 0, -c.D / 2, -1, 0, c.W], ['left', -c.W / 2, 0, 0, 1, c.D]].map(([side, x, z, dx, dz, len]) => ({ side, x, z, dx, dz, nx: -dz, nz: dx, len, e: len / 2 - PW, low: side === 'front' && c.cut, door: c.door === side }));
// window places on one side: [centre, sill, head], one or more rows on tall walls
function windowsOf(c, s) {
  if (!c.windows || s.low) return []; const out = [], base = FL + 0.98, head = Math.min(FL + 2.28, c.top - PLATE - 0.23);
  const gaps = s.door ? [[-s.e, -DW / 2 - CAS], [DW / 2 + CAS, s.e]] : [[-s.e, s.e]];
  const row = (a, b, lo, hi) => { const L = b - a, n = L < 1.95 ? 0 : Math.max(1, Math.round(L / 3.7)); for (let i = 0; i < n; i++) out.push([a + (i + 0.5) * L / n, lo, hi]); };
  for (const [a, b] of gaps) row(a, b, base, head); for (let y = base + 2.5; y + 1.9 < c.top; y += 2.5) row(-s.e, s.e, y, y + 1.3); return out;
}
// ------------------------------------------------------------------ one 256 px trim sheet at 128 px a metre. Every strip runs its whole width and repeats every 2 m
const A = 256, PPM = 128, STRIP = {}; { let y = 3; for (const [k, h] of [['clap', 46], ['wood', 32], ['door', 30], ['trim', 26], ['band', 66], ['mat', 14]]) { STRIP[k] = [y, h]; y += h + 6; } }
const hx = (n) => [n >> 16 & 255, n >> 8 & 255, n & 255], mx = (a, b, t) => { const p = hx(a), q = hx(b); return p.reduce((s, v, i) => s * 256 + Math.round(v + (q[i] - v) * t), 0); };
const css = (n) => `rgb(${hx(n)})`, dark = (c, t) => mx(c, hx(c).reduce((s, v, i) => s * 256 + Math.round(v * [0.5, 0.3, 0.36][i]), 0), t), lite = (c, t) => mx(c, 0xfff0c8, t);
function sheet(g, c) {
  const F = c.wood ?? parseInt(WOOD.frame.base.slice(1), 16), Dr = c.wood == null ? DOOR : dark(c.wood, 0.55);
  const flat = (k, col) => { g.fillStyle = css(col); g.fillRect(0, STRIP[k][0] - 3, A, STRIP[k][1] + 6); };
  const grain = (k, col, L) => { const [y, h] = STRIP[k]; for (const [x, v, l, t] of L) for (const d of [-A, 0, A]) { g.fillStyle = css(t < 0 ? dark(col, -t) : lite(col, t)); g.beginPath(); g.moveTo(x + d - l / 2, y + h * v); g.quadraticCurveTo(x + d, y + h * v - 5, x + d + l / 2, y + h * v); g.quadraticCurveTo(x + d, y + h * v + 5, x + d - l / 2, y + h * v); g.fill(); } }; // a few long, broad strokes
  flat('clap', c.boards); { const [y, h] = STRIP.clap; g.fillStyle = css(dark(c.boards, 0.32)); g.fillRect(0, y - 3, A, 7); g.fillStyle = css(lite(c.boards, 0.22)); g.fillRect(0, y + h - 4, A, 7); } // the lap above shades the top of each board
  flat('wood', F); grain('wood', F, [[60, 0.3, 170, -0.2], [180, 0.7, 200, -0.16], [205, 0.22, 110, 0.16]]); flat('door', Dr); grain('door', Dr, [[70, 0.3, 180, -0.28], [190, 0.72, 180, 0.12]]);
  flat('trim', c.trim); flat('mat', c.cloth); flat('band', mx(c.trim, dark(c.trim, 1), 0.05)); g.fillStyle = css(mx(c.trim, dark(c.trim, 1), 0.17)); for (let i = 0; i < 4; i++) g.fillRect(i * 64 - 1, STRIP.band[0] - 3, 2, STRIP.band[1] + 6); g.fillRect(A - 1, STRIP.band[0] - 3, 1, STRIP.band[1] + 6); // four broad upright boards
}
// ------------------------------------------------------------------ building: flat-faced joinery written straight into a buffer
class Skin {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; }
  // four corners in order round the face, their uvs and shades; `out` tells which way it faces. Shade goes to red-brown, not grey
  quad(P, U, S, out) { const a = P[0], b = P[1], d = P[3], e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]; let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const l = Math.hypot(...n) || 1, flip = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0; n = n.map((v) => v / l * (flip ? -1 : 1)); for (const i of flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) this.v(P[i], U[i], S[i], n); }
  v(p, u, s, n) { this.p.push(...p); this.n.push(...n); this.u.push(...u); this.c.push(s ** 0.85, s ** 1.2, s ** 1.12); }
  mesh(mat, shadow = true) { const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2], ['color', this.c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); g.userData.worldUV = true; const m = new THREE.Mesh(g, mat); m.castShadow = shadow; m.receiveShadow = shadow; return m; }
}
const all = (s) => [s, s, s, s], one = all(1);
const cutUp = (a, b, cuts) => [a, ...[...new Set(cuts)].filter((k) => k > a + 0.01 && k < b - 0.01).sort((p, q) => p - q), b];
function build(opts = {}) {
  const c = read(opts), { W, D, top } = c, wall = new Skin(), floor = new Skin(), trim = new Skin(), glass = new Skin(), q = rng(17), plate = top - 0.03;
  for (const s of sides(c)) {
    const at = (k, y, n) => [s.x + s.dx * k + s.nx * n, y, s.z + s.dz * k + s.nz * n], way = (k, y, n) => [s.dx * k + s.nx * n, y, s.dz * k + s.nz * n], { e } = s, holes = windowsOf(c, s), HW = WIN / 2, TUCK = 0.04, BW = HW + TUCK, DB = DW / 2 + CAS - TUCK;
    // a moulding: a profile of [a, b, shade, strip] points swept along the wall ('k': a = out, b = up) or upright ('y': a = out, b = along)
    const sweep = (axis, from, to, prof, { strip = 'trim', caps = '', closed = false } = {}) => {
      const o = q() * 2, pt = (t, p) => (axis === 'k' ? at(t, p[1], p[0]) : at(p[1], t, p[0])), L = closed ? [...prof, prof[0]] : prof; let area = 0; for (let i = 0; i < prof.length; i++) { const a = prof[i], b = prof[(i + 1) % prof.length]; area += a[0] * b[1] - b[0] * a[1]; } const w = Math.sign(area) || 1;
      for (let i = 0; i < L.length - 1; i++) { const a = L[i], b = L[i + 1], dn = b[0] - a[0], dq = b[1] - a[1], [y, h] = STRIP[a[3] || strip], len = Math.min(h, Math.hypot(dn, dq) * PPM), k = a[2] ?? 1, u0 = o + from / 2, u1 = o + to / 2, v0 = 1 - (y + h / 2 + len / 2) / A, v1 = 1 - (y + h / 2 - len / 2) / A, out = axis === 'k' ? way(0, -dn * w, dq * w) : way(-dn * w, 0, dq * w); trim.quad([pt(from, a), pt(to, a), pt(to, b), pt(from, b)], [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], all(k), out); }
      const [y, h] = STRIP[strip]; for (const [mark, t, d] of [['a', from, -1], ['b', to, 1]]) if (caps.includes(mark)) { const c0 = prof[0], out = axis === 'k' ? way(d, 0, 0) : [0, d, 0], uv = (p) => [(p[0] - c0[0]) / 2 + o, 1 - (y + h / 2 + clamp((p[1] - c0[1]) * PPM, -h / 2, h / 2)) / A]; for (let i = 1; i < prof.length - 1; i++) { const P = [c0, prof[i], prof[i + 1]], [A0, B0, C0] = P.map((p) => pt(t, p)), e1 = B0.map((x, j) => x - A0[j]), e2 = C0.map((x, j) => x - A0[j]), f = (e1[1] * e2[2] - e1[2] * e2[1]) * out[0] + (e1[2] * e2[0] - e1[0] * e2[2]) * out[1] + (e1[0] * e2[1] - e1[1] * e2[0]) * out[2] < 0; for (const j of f ? [0, 2, 1] : [0, 1, 2]) trim.v(pt(t, P[j]), uv(P[j]), 1, out); } }
    };
    // a squared timber. bev: width of a narrow lit bevel, 0 = none. open: which side is against the wall and needs no face ('in', 'out' or '')
    const bar = (axis, from, to, n0, n1, b0, b1, { open = '', bev = 0, ...o } = {}) => { const r = bev, L = 1.13; let P = bev ? [[n0 + r, b0], [n1 - r, b0, L], [n1, b0 + r], [n1, b1 - r, L], [n1 - r, b1], [n0 + r, b1, L], [n0, b1 - r], [n0, b0 + r, L]] : [[n0, b0], [n1, b0], [n1, b1], [n0, b1]]; if (open === 'in') P = bev ? [[n0, b0], ...P.slice(1, 5), [n0, b1]] : P; if (open === 'out') P = bev ? [[n1, b1], ...P.slice(5), [n0 + r, b0], [n1, b0]] : [P[2], P[3], P[0], P[1]]; sweep(axis, from, to, P, { closed: !open, ...o }); };
    const runs = s.door ? [[-e, -DW / 2 - CAS], [DW / 2 + CAS, e]] : [[-e, e]], yTop = s.low ? FL + LOW : plate, yFace = yTop - (s.low ? RAIL : PLATE), doorTop = FL + DH, over = s.door && !s.low; // over: the wall goes on above the doorway
    // ---- outside: a plain sill beam (its ends run 1 cm into the threshold) and broad lapped boards
    for (const [a, b] of s.door ? [[-e, -DW / 2 + 0.01], [DW / 2 - 0.01, e]] : [[-e, e]]) sweep('k', a, b, [[-0.004, 0], [-0.004, 0.186, 1.13], [-0.018, 0.2, 1.05], [-0.05, 0.2]], { strip: 'wood' });
    { const y0 = 0.196, h = yFace - y0, n = Math.max(1, Math.round(h / 0.32)), t = h / n, [sy, sh] = STRIP.clap;
      for (let j = 0; j < n; j++) { const lo = y0 + j * t, hi = lo + t; const cut = s.door ? [[-e, -DB], [DB, e]] : runs; let segs = over && lo > doorTop - 0.02 ? [[-e, e]] : over && hi > doorTop + 0.1 ? [cut[0], [-DB, DB, doorTop + 0.08], cut[1]] : cut; // over the door the board is notched round the frame. Every cut end is tucked 4 cm behind a casing
        for (const [x, a, b] of holes) if (hi > a - TUCK + 0.01 && lo < b + TUCK - 0.01) segs = segs.flatMap((r) => (x - BW > r[0] && x + BW < r[1] ? [[r[0], x - BW], [x + BW, r[1]], ...(hi > b + TUCK + 0.01 ? [[x - BW, x + BW, Math.max(lo, b + TUCK)]] : []), ...(lo < a - TUCK - 0.01 ? [[x - BW, x + BW, lo, Math.min(hi, a - TUCK)]] : [])] : [r])); // and round a window
        for (const [a, b, cl = lo, ch = hi] of segs) { const N = (y) => -0.014 - 0.028 * (y - lo) / t, V = (y) => 1 - (sy + sh * (1 - (y - lo) / t)) / A; trim.quad([at(a, cl, N(cl)), at(b, cl, N(cl)), at(b, ch, N(ch)), at(a, ch, N(ch))], [[a / 2, V(cl)], [b / 2, V(cl)], [b / 2, V(ch)], [a / 2, V(ch)]], one, way(0, 0, 1)); if (j && cl === lo) trim.quad([at(a, lo, -0.042), at(b, lo, -0.042), at(b, lo, -0.014), at(a, lo, -0.014)], [[a / 2, V(lo + 0.1)], [b / 2, V(lo + 0.1)], [b / 2, V(lo + 0.12)], [a / 2, V(lo + 0.12)]], all(0.62), [0, -1, 0]); } } }
    // ---- inside: wallpaper down to the rail, a little darker right in the corners
    const yb = FL + LOW - 0.03; if (!s.low) { const ks = cutUp(-e, e, [-e + 0.5, e - 0.5, ...(s.door ? [-DW / 2, DW / 2] : []), ...holes.flatMap(([x]) => [x - HW, x + HW])]), ys = cutUp(yb, yFace, [...(s.door ? [doorTop] : []), ...holes.flatMap(([, a, b]) => [a, b])]), sh = (k) => (Math.abs(k) > e - 0.02 ? 0.88 : 1);
      for (let i = 0; i < ks.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) { const a = ks[i], b = ks[i + 1], lo = ys[j], hi = ys[j + 1], mk = (a + b) / 2, my = (lo + hi) / 2; if ((s.door && Math.abs(mk) < DW / 2 && my < doorTop) || holes.some(([x, p, r]) => Math.abs(mk - x) < HW && my > p && my < r)) continue; const P = [[a, lo], [b, lo], [b, hi], [a, hi]]; wall.quad(P.map(([k, y]) => at(k, y, -T)), P.map(([k, y]) => [-k, y - FL]), P.map(([k]) => sh(k)), way(0, 0, -1)); } }
    // ---- painted band of whole boards about 0.8 m wide, one skirting, and the wooden rail: on the low front wall it is the coping
    for (const [a, b] of runs) { const F = -T - 0.014, n = Math.max(1, Math.round((b - a) / 0.8)), [y, h] = STRIP.band, sk = FL + 0.15, hi = FL + LOW - RAIL + 0.01, U = [n / 4, 0]; trim.quad([[a, FL], [b, FL], [b, hi], [a, hi]].map(([k, v]) => at(k, v, F)), [[U[0], 1 - (y + h) / A], [U[1], 1 - (y + h) / A], [U[1], 1 - y / A], [U[0], 1 - y / A]], one, way(0, 0, -1));
      const caps = s.door ? 'ab' : ''; sweep('k', a, b, [[-T, sk], [F - 0.026, sk], [F - 0.026, FL]], { caps });
      if (s.low) bar('k', a, b, -PW, 0, yFace, yTop, { strip: 'wood', bev: 0.014 }); else bar('k', a, b, -T - 0.05, -T, FL + LOW - RAIL, FL + LOW, { strip: 'wood', open: 'out', bev: 0.012, caps }); }
    if (!s.low) bar('k', -e, e, -PW, 0, yFace, yTop, { strip: 'wood', bev: 0.014 });
    // ---- corner post at the start of this side, one bevel on its outer edge and round the top
    { const x0 = -s.len / 2, x1 = x0 + PW, r = 0.018, yt = top - 0.018; sweep('y', 0, yt, [[0, x0 + r], [0, x1], [-PW, x1], [-PW, x0], [-r, x0, 1.14]], { strip: 'wood', closed: true }); const o = [[0, x0], [0, x1], [-PW, x1], [-PW, x0]], i = [[-r, x0 + r], [-r, x1 - r], [-PW + r, x1 - r], [-PW + r, x0 + r]], [wy, wh] = STRIP.wood, uv = [[0, wy + wh], [0.1, wy + wh], [0.1, wy], [0, wy]].map(([u, v]) => [u, 1 - v / A]); for (let j = 0; j < 4; j++) { const k = (j + 1) % 4; trim.quad([at(o[j][1], yt, o[j][0]), at(o[k][1], yt, o[k][0]), at(i[k][1], top, i[k][0]), at(i[j][1], top, i[j][0])], uv, all(1.12), [0, 1, 0]); } trim.quad(i.map(([n, k]) => at(k, top, n)), uv, one, [0, 1, 0]); }
    // ---- windows: a plain casing on both sides, one sash, one cross bar, one pane
    for (const [x, lo, hi] of holes) { const a = x - HW, b = x + HW, g = 0.1, S0 = -0.14, S1 = -0.09, f = 0.05, mid = (lo + hi) / 2 + 0.06;
      for (const [k, o] of [[a, a - g], [b, b + g]]) { sweep('y', lo, hi, [[-0.05, k], [0.03, k], [0.03, o], [-0.01, o, 0.8, 'clap'], [-0.05, o]], {}); bar('y', lo, hi, -T - 0.03, -T, Math.min(k, o), Math.max(k, o), { open: 'out' }); } // the root of the outer casing takes the boards' own shade, so the laps do not saw into it
      bar('k', a - g, b + g, -0.05, 0.03, hi, hi + g, { open: 'in', caps: 'ab' }); bar('k', a - g, b + g, -T - 0.03, -T, hi, hi + g, { open: 'out', caps: 'ab' }); bar('k', a - g - 0.03, b + g + 0.03, -0.05, 0.055, lo - 0.07, lo, { open: 'in', caps: 'ab' }); bar('k', a - g - 0.03, b + g + 0.03, -T - 0.06, -T, lo - 0.07, lo, { open: 'out', caps: 'ab' });
      const uv = [[0, 0.1], [0.6, 0.1], [0.6, 0], [0, 0]].map(([u, v]) => [u, 1 - (STRIP.trim[0] + 4) / A - v * 0.5]); for (const [k0, y0, k1, y1, o, z] of [[a, lo, a, hi, [1, 0], 0.92], [b, lo, b, hi, [-1, 0], 0.92], [a, hi, b, hi, [0, -1], 0.78], [a, lo, b, lo, [0, 1], 1]]) trim.quad([at(k0, y0, -0.05), at(k1, y1, -0.05), at(k1, y1, -T), at(k0, y0, -T)], uv, all(z), way(o[0], o[1], 0)); // lining
      for (const [k, o] of [[a, a + f], [b, b - f]]) sweep('y', lo, hi, [[S0, k], [S0, o], [S1, o], [S1, k]]); for (const [u, v] of [[lo, lo + f], [hi, hi - f]]) sweep('k', a + f, b - f, [[S0, u], [S0, v], [S1, v], [S1, u]]); bar('k', a + f, b - f, S0, S1, mid - 0.025, mid + 0.025);
      for (const [n, d] of [[-0.113, 1], [-0.117, -1]]) glass.quad([at(a + 0.03, lo + 0.03, n), at(b - 0.03, lo + 0.03, n), at(b - 0.03, hi - 0.03, n), at(a + 0.03, hi - 0.03, n)], [[0, 0], [1, 0], [1, 1], [0, 1]], one, way(0, 0, d)); }
    // ---- doorway: threshold, plain mat, and two square posts (low front) or a plain frame
    if (!s.door) continue; const h = DW / 2;
    bar('k', -h, h, -T - 0.03, 0.02, 0, FL + 0.018, { strip: 'door', bev: 0.012, caps: 'ab' });
    { const y = FL + 0.03, k = 0.56, r = 0.022, P = [[-k, -0.38], [k, -0.38], [k, -1.02], [-k, -1.02]], I = [[-k + r, -0.38 - r], [k - r, -0.38 - r], [k - r, -1.02 + r], [-k + r, -1.02 + r]], v = 1 - (STRIP.mat[0] + 7) / A, uv = [[0, v], [0.5, v], [0.5, v], [0, v]]; trim.quad(I.map(([a, n]) => at(a, y, n)), uv, one, [0, 1, 0]); P.forEach((p, i) => { const j = (i + 1) % 4; trim.quad([at(p[0], FL, p[1]), at(P[j][0], FL, P[j][1]), at(I[j][0], y, I[j][1]), at(I[i][0], y, I[i][1])], uv, all(0.8), way(p[0] + P[j][0], 0.01, p[1] + P[j][1] + 1.4)); }); }
    if (s.low) for (const d of [-1, 1]) { const x = d * (h + CAS / 2 + 0.025), r = 0.095, m = 0.02, [dy] = STRIP.door, n0 = -PW - 0.02, n1 = 0.02, yt = 1.1, o = [[n1, x - r], [n1, x + r], [n0, x + r], [n0, x - r]], i = [[n1 - m, x - r + m], [n1 - m, x + r - m], [n0 + m, x + r - m], [n0 + m, x - r + m]], uv = [[0, 24], [0.1, 24], [0.1, 4], [0, 4]].map(([u, v]) => [u, 1 - (dy + v) / A]); bar('y', 0, yt, n0, n1, x - r, x + r, { strip: 'door' });
      for (let j = 0; j < 4; j++) { const k = (j + 1) % 4; trim.quad([at(o[j][1], yt, o[j][0]), at(o[k][1], yt, o[k][0]), at(i[k][1], yt + m, i[k][0]), at(i[j][1], yt + m, i[j][0])], uv, all(1.25), [0, 1, 0]); } trim.quad(i.map(([n, k]) => at(k, yt + m, n)), uv, all(1.12), [0, 1, 0]); }
    else { const hh = Math.min(doorTop + CAS, yFace + 0.002), [dy] = STRIP.door;
      for (const [k, y0, k1, y1, o, z] of [[-h, FL, -h, doorTop, [1, 0], 0.95], [h, FL, h, doorTop, [-1, 0], 0.95], [-h, doorTop, h, doorTop, [0, -1], 0.75]]) { const l = Math.hypot(k1 - k, y1 - y0) / 2; trim.quad([at(k, y0, -0.05), at(k1, y1, -0.05), at(k1, y1, -T), at(k, y0, -T)], [[0, 1 - (dy + 2) / A], [l, 1 - (dy + 2) / A], [l, 1 - (dy + 24) / A], [0, 1 - (dy + 24) / A]], all(z), way(o[0], o[1], 0)); }
      for (const [n0, n1, open] of [[-0.05, 0.036, 'in'], [-T - 0.06, -T, 'out']]) { for (const d of [-1, 1]) bar('y', open === 'in' ? 0.15 : FL, doorTop, n0, n1, ...(d < 0 ? [-h - CAS, -h] : [h, h + CAS]), { open, strip: 'door' }); bar('k', -h - CAS, h + CAS, n0, n1, doorTop, hh, { open, strip: 'door', caps: 'ab' }); } }
  }
  // ---- floor: one plane, a little darker along the walls; and an underside
  { const x = W / 2 - T, z = D / 2 - T, xs = [-x, -x + 0.5, x - 0.5, x], zs = [-z, -z + 0.5, z - 0.5, z], sh = (i, j) => (i % 3 && j % 3 ? 1 : 0.86); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const I = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]], tw = (i === 0) === (j === 0) && i !== 1 && j !== 1, L = tw ? [I[1], I[2], I[3], I[0]] : I; floor.quad(L.map(([a, b]) => [xs[a], FL, zs[b]]), L.map(([a, b]) => [xs[a], -zs[b]]), L.map(([a, b]) => sh(a, b)), [0, 1, 0]); }
    const v = 1 - (STRIP.door[0] + 15) / A, a = W / 2 - 0.012, b = D / 2 - 0.012; trim.quad([[-a, 0.004, -b], [a, 0.004, -b], [a, 0.004, b], [-a, 0.004, b]], [[0, v], [W / 2, v], [W / 2, v], [0, v]], all(0.7), [0, -1, 0]); }
  const tex = paint(['room', c.boards, c.trim, c.wood, c.cloth].join('_'), A, A, 0, (g) => sheet(g, c)); if (tex) { tex.wrapS = THREE.RepeatWrapping; tex.needsUpdate = true; }
  const root = new THREE.Group(), add = (skin, mat, fin, sh) => { if (!skin.p.length) return; const m = skin.mesh(mat, sh); if (fin) m.userData.fin = fin; m.name = fin || ''; root.add(m); };
  add(wall, finish(c.wall), 'wall'); add(floor, finish(c.floor), 'floor'); add(trim, M(0xffffff, { tex, glow: 0.11 })); add(glass, M(0xc8e8f6, { kind: 'glass', opacity: 0.42, reflect: 0.12 }), null, false);
  root.userData.node = true; root.userData.roomInner = { W: W - 2 * T, D: D - 2 * T, H: c.H, floorY: FL }; return root;
}
export default {
  id: 'home_room', label: 'Room', family: 'Furniture', size: [8, 3, 6], build,
  palette: [{ key: 'wood', label: 'Wooden frame', design: WOOD.frame.base }, { key: 'trim', label: 'Painted trim', design: '#f8ebcf' }, { key: 'boards', label: 'Outside boards', design: '#5f9cc8' }, { key: 'cloth', label: 'Door mat', design: '#e2645c' }],
  variants: [
    { label: 'Daisy paper and pine', opts: {} },
    { label: 'Velvet damask and parquet', opts: { wall: 'wall_manor', floor: 'floor_brass', outside: 'rose' } },
    { label: 'Starry night and blue carpet', opts: { wall: 'wall_star', floor: 'floor_carpet_blue', outside: 'butter' } },
    { label: 'Small, 4 x 4 m, four full walls, door at the side', opts: { w: 4, h: 2.6, d: 4, door: 'right', cutaway: false, wall: 'wall_stripe', floor: 'floor_checker', outside: 'mint' } },
    { label: 'Big hall, 14 x 9 m', opts: { w: 14, h: 3.6, d: 9, wall: 'wall_cream', floor: 'floor_oak', outside: 'rose' } },
  ],
  hitbox(opts = {}) {
    const c = read(opts), out = [{ type: 'box', size: [c.W, FL, c.D], pos: [0, 0, 0], note: 'floor, stand on it' }];
    for (const s of sides(c)) { const h = s.low ? LOW : c.H, half = s.len / 2, add = (a, b, y0, y1, note = 'wall') => out.push({ type: 'box', size: s.dx ? [b - a, y1 - y0, T] : [T, y1 - y0, b - a], pos: [s.x - s.nx * T / 2 + s.dx * (a + b) / 2, y0, s.z - s.nz * T / 2 + s.dz * (a + b) / 2], note });
      if (!s.door) add(-half, half, FL, FL + h, s.low ? 'low front wall' : 'wall'); else { add(-half, -DW / 2, FL, FL + h); add(DW / 2, half, FL, FL + h); if (h > DH + 0.05) add(-DW / 2, DW / 2, FL + DH, FL + h, 'above the door'); } }
    return out;
  },
  blurb: 'A plain, open dolls\' house room: wooden posts and rails, wallpaper over a painted band, and real light through simple windows. Curtains, flower boxes, hinges, panels and mouldings are gone, and all 60 wallpapers and floors are now flat, quiet patterns, so furniture and Pip stand out.',
  notes: 'A quiet backdrop for furniture. The wooden rail inside is exactly as high as the low front wall, so it runs round the room in one line. All 30 wallpapers and 30 floors are flat patterns in a few close colours; boards and windows repeat as the room grows and never stretch. The curtain option now only colours the door mat. Court Floor, Sawdust Ring and Snowy Rug Boards have one figure in the middle of the room, so a small swatch of them shows only a corner.',
};
