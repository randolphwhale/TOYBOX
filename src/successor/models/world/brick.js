import { M, THREE, V3, TAU, rng, mix, clamp, sstep, paint, tint, css } from '../worldkit.js';
// Third round. A little pier of real brickwork: every course is a pinwheel of four fired bricks round a square heart, and each
// course turns the other way. So each side shows one long and one short brick per course, corners turn as a bricklayer turns them,
// and the block tiles in all directions. One painted atlas, one material, one draw call.
//
// GEOMETRY: the outline of every brick, joints 4 cm deep, uneven beds, corners that are worn or chipped.  PAINT: everything else.
const COL = 4, H = 1 / COL, J = 0.046, IN = 0.04, THIRD = 1 / 6; // courses, course height, joint width, how far the mortar lies back
const BODY = 0xe8683a, MORTAR = 0xe9c59a, HEART = 0xffd98a;
export const LOOKS = 8, SEEDS = LOOKS * 4; // 8 different blocks, each in 4 turns
// Which seed belongs at a place in the level. Neighbours never match; the same place always gives the same look.
export const seedAt = (x, y, z = 0) => { const a = Math.round(x), b = Math.round(y), c = Math.round(z), l = (a * 3 + b * 5 + c * 2 + Math.floor(b / 4) * 3 + Math.floor(a / 8)) % LOOKS, t = (a + b * 2 + c * 3 + Math.floor(a / 3)) % 4; return ((l + LOOKS) % LOOKS) + LOOKS * ((t + 4) % 4); };

// ------------------------------------------------------------------ the atlas
// rows 0..6: one fired colour each: a long face, two short faces. 5 and 6 are cracked through. Then beds, heart, raw clay, underside, mortar.
const SHADES = [[0, 0, 0], [0.055, 0.02, 0.018], [-0.065, 0, -0.012], [0.095, 0.03, 0.02], [-0.125, -0.12, -0.02], [0.02, 0, 0.006], [-0.035, 0, -0.006]]; // lightness, saturation, hue
const shadesOf = (body) => SHADES.map(([l, s, h]) => tint(body, l, s, h));
const S = 512, W = 256, ROW = 40, cell = {
  long: (i) => [0, i * ROW, 128, ROW], short: (i, k) => [128 + k * 64, i * ROW, 64, ROW], bed: (i) => (i < 6 ? [(i % 2) * 96, 280 + (i >> 1) * 48, 96, 48] : [96, 424, 96, 48]),
  heart: [192, 280, 64, 64], raw: [192, 346, 64, 30], under: [0, 424, 88, 88], mortar: [192, 378, 64, 128],
};
function atlas(body, mortar, heart) {
  return paint(`brick3:${body}:${mortar}:${heart}`, W, S, 0, (g) => {
    const tone = shadesOf(body); g.fillStyle = css(body); g.fillRect(0, 0, W, S);
    const poly = (c, pts) => { g.fillStyle = c; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
    const clip = ([x, y, w, h], fn) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); fn(w, h); g.restore(); };
    const crack = (pts, k) => { for (const [dx, dy, c, w] of [[1.5, 1.5, 'rgba(255,214,160,0.75)', k], [0, 0, '#5a1f33', k]]) { g.strokeStyle = c; g.lineWidth = w; g.lineJoin = 'miter'; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x + dx, y + dy) : g.moveTo(x + dx, y + dy))); g.stroke(); } };
    const brick = (r, c, seed, { cracked, chips = 1 } = {}) => clip(r, (w, h) => {
      const R = rng(seed * 91 + 7), lite = tint(c, 0.1, 0.05, 0.022), deep = tint(c, -0.13, -0.04, -0.03);
      const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, css(tint(c, 0.03, 0, 0.006))); q.addColorStop(0.55, css(c)); q.addColorStop(1, css(tint(c, -0.045, 0, -0.012))); g.fillStyle = q; g.fillRect(0, 0, w, h);
      // where the flame licked it: one broad soft darker patch towards one end
      const fx = R() < 0.5 ? w * 0.12 : w * 0.88, f = g.createRadialGradient(fx, h * 0.6, 0, fx, h * 0.6, w * 0.42); f.addColorStop(0, css(deep, 0.55)); f.addColorStop(0.5, css(deep, 0.3)); f.addColorStop(1, css(deep, 0)); g.fillStyle = f; g.fillRect(0, 0, w, h);
      // a flake split off one end long ago: a shallow angular patch with a lit lower rim
      if (seed < 20 && seed % 3 !== 1) { const L = R() < 0.5, X = (a) => (L ? a : w - a), k = Math.min(w * 0.34, 34) * (0.8 + R() * 0.4), y = h * (0.45 + R() * 0.2), pts = [[X(0), h * 0.12], [X(k * 0.75), h * 0.12], [X(k), y * 0.8], [X(k * 0.55), y], [X(k * 0.35), y + 5], [X(0), y + 3]]; poly(css(lite, 0.55), pts.map(([a, b], i) => [a, i > 1 ? b + 2 : b])); poly(css(tint(c, -0.055, 0, -0.014)), pts); }
      // edges: light above, shade below, both a little uneven
      const n = 6, edge = (c2, y0, dir, k) => poly(c2, [[0, y0], [w, y0], ...Array.from({ length: n + 1 }, (_, i) => [w - i / n * w, y0 + dir * (k * (0.65 + R() * 0.6))])]);
      edge(css(deep), h, -1, 5.5); edge(css(lite), 0, 1, 5); g.fillStyle = css(lite, 0.6); g.fillRect(0, 0, 2.5, h - 5); g.fillStyle = css(deep, 0.55); g.fillRect(w - 3, 4, 3, h);
      // a corner knocked off shows the paler clay inside
      for (let i = 0; i < chips; i++) { const right = R() < 0.5, top = R() < 0.6, s = 9 + R() * 6, X = (a) => (right ? w - a : a), Y = (a) => (top ? a : h - a); poly(css(deep), [[X(0), Y(0)], [X(s * 1.5), Y(0)], [X(s * 0.8), Y(s * 0.55)], [X(0), Y(s * 1.05)]]); poly(css(tint(c, 0.17, 0, 0.035)), [[X(0), Y(0)], [X(s * 1.2), Y(0)], [X(s * 0.6), Y(s * 0.35)], [X(0), Y(s * 0.78)]]); }
      if (cracked) { const m = w * (0.45 + R() * 0.14), f = seed % 2 ? 1 : -1; crack([[m + 5 * f, -2], [m - 3 * f, h * 0.24], [m + 5 * f, h * 0.42], [m - 5 * f, h * 0.66], [m + f, h + 2]], 3.6); crack([[m - 5 * f, h * (seed % 2 ? 0.66 : 0.24)], [m - 15 * f, h * 0.55], [m - 21 * f, h * (seed % 2 ? 0.7 : 0.4)]], 2.4); }
    });
    for (let i = 0; i < 7; i++) { brick(cell.long(i), tone[i], i, { cracked: i > 4 }); for (const k of [0, 1]) brick(cell.short(i, k), tone[i], 20 + i * 2 + k, { chips: k }); }
    // beds: the top of a brick, lit, with a worn rim; it shows whole on top of the block and as a bright line at every joint
    const bed = (r, c) => clip(r, (w, h) => { const lite = tint(c, 0.09, 0.05, 0.02), deep = tint(c, -0.11, -0.03, -0.025); g.fillStyle = css(lite); g.fillRect(0, 0, w, h); poly(css(tint(c, 0.02, 0, 0.004)), [[5, 6], [w * 0.5, 4], [w - 4, 5], [w - 5, h - 4], [w * 0.4, h - 5], [4, h - 4]]);
      const f = g.createRadialGradient(w * 0.75, h * 0.6, 0, w * 0.75, h * 0.6, w * 0.4); f.addColorStop(0, css(deep, 0.4)); f.addColorStop(1, css(deep, 0)); g.fillStyle = f; g.fillRect(5, 5, w - 10, h - 9); });
    for (let i = 0; i < 7; i++) bed(cell.bed(i), tone[i]);
    const heartFace = (w, h) => { const d = tint(heart, -0.18, -0.1, -0.03); g.fillStyle = css(tint(heart, 0.07)); g.fillRect(0, 0, w, h); poly(css(heart), [[w * 0.1, h * 0.12], [w * 0.9, h * 0.1], [w * 0.92, h * 0.9], [w * 0.09, h * 0.91]]); g.fillStyle = css(d, 0.6); g.fillRect(0, h * 0.93, w, h * 0.07); const k = w / 64; for (const [l, t] of [[[[27, 35], [35, 25], [33, 15], [42, -1]], 4], [[[27, 35], [41, 41], [48, 38], [65, 47]], 4], [[[27, 35], [16, 41], [17, 52], [8, 65]], 4], [[[27, 35], [14, 28], [-1, 25]], 2.8], [[[41, 41], [43, 52], [39, 65]], 2.8]]) crack(l.map(([x, y]) => [x * k, y * k]), t * k); };
    clip(cell.heart, (w, h) => { g.fillStyle = css(tint(mortar, -0.24, -0.1, -0.05)); g.fillRect(0, 0, w, h); g.fillStyle = css(mortar); g.fillRect(3, h - 5, w - 6, 5); g.fillRect(3, 3, 5, h - 6); g.beginPath(); g.rect(8, 7, w - 15, h - 13); g.clip(); heartFace(w, h); });
    clip(cell.raw, (w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, css(tint(body, 0.15, 0, 0.026))); q.addColorStop(1, css(tint(body, 0.03, 0, 0.01))); g.fillStyle = q; g.fillRect(0, 0, w, h); });
    const mDeep = tint(mortar, -0.4, -0.18, -0.07), mMid = tint(mortar, -0.1, -0.05, -0.03);
    // underside: the same pinwheel, pointed flush
    clip(cell.under, (w) => { g.fillStyle = css(mMid); g.fillRect(0, 0, w, w); const p = w / 0.92, j = 3.6, o = w / 2, a = THIRD * p; for (let q = 0; q < 4; q++) { g.save(); g.translate(o, o); g.rotate(q * Math.PI / 2); const X = -o - 1, Y = a + j / 2, ww = a - j / 2 - X, hh = o + 1 - Y; g.fillStyle = css(tint(tone[[0, 2, 1, 6][q]], -0.02)); g.fillRect(X, Y, ww, hh); g.fillStyle = css(tint(tone[[0, 2, 1, 6][q]], -0.1, 0, -0.02)); g.fillRect(X, Y, ww, 2.4); g.restore(); } g.save(); g.translate(o - a + j / 2, o - a + j / 2); heartFace(a * 2 - j, a * 2 - j); g.restore(); });
    // mortar, one metre of it: under every course a joint, dark where the brick above throws its shadow, light where it catches the sky
    clip(cell.mortar, (w, h) => { g.fillStyle = css(mMid); g.fillRect(0, 0, w, h); for (let j = 0; j < COL; j++) { const y = h - (j * H + J) * h, k = J * h; const q = g.createLinearGradient(0, y - 2, 0, y + k); q.addColorStop(0, css(mDeep)); q.addColorStop(0.35, css(mDeep)); q.addColorStop(0.7, css(mMid)); q.addColorStop(1, css(mortar)); g.fillStyle = q; g.fillRect(0, y - 2, w, k + 2); } });
  }, { repeat: false });
}
const mat = (o = {}) => M(0xffffff, { tex: atlas(o.color ?? BODY, o.mortar ?? MORTAR, o.heart ?? HEART), glow: 0.14 });

// ------------------------------------------------------------------ geometry
class Soup { // plain triangles with a colour and a part number, so that broken pieces can fly inside one mesh
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.id = []; }
  // convex polygon; `out` = the way it faces; uv = list of [u, v] in 0..1 of the cell (v up)
  face(pts, out, [x, y, w, h], uv, col = [1, 1, 1], id = 0) {
    const n = V3().subVectors(pts[1], pts[0]).cross(V3().subVectors(pts[2], pts[0])); if (n.lengthSq() < 1e-10 && pts[3]) n.subVectors(pts[2], pts[0]).cross(V3().subVectors(pts[3], pts[0])); n.normalize(); const flip = n.dot(out) < 0; if (flip) n.negate();
    const T = (i) => { const q = pts[i], e = 1.2; this.p.push(q.x, q.y, q.z); this.n.push(n.x, n.y, n.z); this.u.push((x + e + clamp(uv[i][0]) * (w - 2 * e)) / W, 1 - (y + e + (1 - clamp(uv[i][1])) * (h - 2 * e)) / S); this.c.push(...col); this.id.push(id); };
    for (let i = 1; i < pts.length - 1; i++) { T(0); T(flip ? i + 1 : i); T(flip ? i : i + 1); }
  }
  mesh(m) { const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2], ['color', this.c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); g.userData.worldUV = true; const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; }
}
const DARK = [0.62, 0.46, 0.56], FULL = [[0, 0], [1, 0], [1, 1], [0, 1]];
// The sixteen bricks of one look: colours, uneven beds, chips. Everything the whole block and its pieces have in common.
function plan(look) {
  const R = rng(look * 977 + 41), out = [], cr = [0, 1, 2, 3].sort(() => R() - 0.5); let last = [];
  for (let j = 0; j < COL; j++) { const bag = [0, 1, 2, 0, 1, 2, 3, 4].map((t) => [R(), t]).sort((a, b) => a[0] - b[0]).map((a) => a[1]), row = [];
    for (let q = 0; q < 4; q++) { const cracked = q < 2 && cr[q] === j; let k = bag.findIndex((t) => t !== last[q] && t !== row[q - 1]); if (k < 0) k = 0; const t = cracked ? 5 + ((look + q) % 2) : bag.splice(k, 1)[0]; row.push(t);
      const top = j === COL - 1, jy = () => R() * 0.011, chip = () => (R() < 0.3 ? 0.05 + R() * 0.03 : 0.016 + R() * 0.012);
      out.push({ j, q, t, cracked, k: (R() * 2) | 0, dz: R() * 0.001, dx: R() * 0.001, end: (R() - 0.5) * 0.014, lean: (R() - 0.5) * 0.012, back: (R() - 0.5) * 0.01,
        y0: [jy(), jy()], y1: top ? [R() * 0.004, R() * 0.004] : [jy(), jy()], ct: chip(), cb: chip(), tint: 0.95 + R() * 0.08, cut: -0.17 + (R() - 0.5) * 0.06 }); }
    last = row; }
  return out;
}
// One brick (or half of one: part 1 the corner half, part 2 the far half). closed: with the faces that the whole block hides.
function brick(s, b, id, { closed = false, part = 0, at = V3(), turn = 0 } = {}) {
  const mir = b.j % 2 ? -1 : 1, a = mir * b.q * Math.PI / 2 + turn * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a), y0 = b.j * H + J, y1 = (b.j + 1) * H, xa = -0.5 + b.dx, xe = THIRD - J / 2 + b.end, zf = 0.5 - b.dz, zb = THIRD + J / 2 + b.back;
  const P = (x, y, z) => V3((x * ca) * mir + z * sa + at.x, y + at.y, -x * mir * sa + z * ca + at.z), D = (x, z) => V3(x * mir * ca + z * sa, 0, -x * mir * sa + z * ca);
  const yb = (x) => y0 + mix(b.y0[0], b.y0[1], (x + 0.5) / 0.65), yt = (x) => y1 - mix(b.y1[0], b.y1[1], (x + 0.5) / 0.65), ring = (up) => { // f corner back, e corner side, c corner front, (cut), b far front, a far back
    const c = up ? b.ct : b.cb, y = up ? yt : yb, L = b.lean * (up ? 1 : -1), pt = (x, z) => ({ x, z, v: P(x, y(x), z) }), k = b.cut + (up ? 0.03 : -0.025);
    return { f: pt(xa, zb), e: pt(xa, zf - c), c: pt(xa + c, zf), m: pt(k, zf), n: pt(k + 0.03, zb), b: pt(xe + L, zf), a: pt(xe + L, zb) }; };
  const T = ring(true), B = ring(false), col = [b.tint, b.tint, b.tint], u = (x) => (x - xa) / (xe - xa), w = (z) => (zf - z) / (zf - zb), v = (p) => (p.v.y - at.y - y0) / (y1 - y0);
  const side = (i, k, out, cel, f, c = col) => s.face([B[i].v, B[k].v, T[k].v, T[i].v], out, cel, [[f(B[i]), v(B[i])], [f(B[k]), v(B[k])], [f(T[k]), v(T[k])], [f(T[i]), v(T[i])]], c, id);
  const long = cell.long(b.t), short = cell.short(b.t, b.k), F = (p) => u(p.x), Z = (p) => w(p.z), one = part !== 2, two = part !== 1;
  if (part) { if (one) side('c', 'm', D(0, 1), long, F); if (two) side('m', 'b', D(0, 1), long, F); side('m', 'n', D(part === 1 ? 1 : -1, 0), cell.raw, Z); } else side('c', 'b', D(0, 1), long, F);
  if (one) { side('e', 'c', D(-1, 1), cell.raw, () => 0.5, [b.tint, b.tint * 0.94, b.tint * 0.94]); side('f', 'e', D(-1, 0), short, (p) => 1 - Z(p)); }
  if (two) side('b', 'a', D(1, 0), short, Z, closed ? col : DARK);
  const back = part === 1 ? ['n', 'f'] : part === 2 ? ['a', 'n'] : ['a', 'f']; side(...back, D(0, -1), long, F, closed ? col : DARK);
  const loop = part === 1 ? 'fecmn' : part === 2 ? 'nmba' : 'fecba', bed = cell.bed(b.t), uvb = (q) => [...loop].map((k) => [F(q[k]), 1 - Z(q[k])]);
  s.face([...loop].map((k) => T[k].v), V3(0, 1, 0), bed, uvb(T), col, id);
  if (closed || b.j === 0) s.face([...loop].map((k) => B[k].v), V3(0, -1, 0), bed, uvb(B), closed ? col : [0.8, 0.7, 0.76], id);
}
function box(s, h, y0, y1, at, sides, top, bottom, id) { // square column: heart brick, mortar core
  const p = (x, y, z) => V3(at.x + x * h, at.y + y, at.z + z * h);
  for (const [x, z] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) s.face([p(x - z, y0, z + x), p(x + z, y0, z - x), p(x + z, y1, z - x), p(x - z, y1, z + x)], V3(x, 0, z), sides, sides === cell.mortar ? [[0, y0], [1, y0], [1, y1], [0, y1]] : FULL, sides === cell.mortar ? undefined : [0.86, 0.74, 0.76], id);
  s.face([p(-1, y1, 1), p(1, y1, 1), p(1, y1, -1), p(-1, y1, -1)], V3(0, 1, 0), top, top === cell.mortar ? [[0, 0.1], [1, 0.1], [1, 0.12], [0, 0.12]] : HEARTUV, undefined, id); if (bottom) s.face([p(-1, y0, 1), p(1, y0, 1), p(1, y0, -1), p(-1, y0, -1)], V3(0, -1, 0), bottom, bottom === cell.under ? FULL : HEARTUV, undefined, id);
}
const HEARTUV = [[0.13, 0.13], [0.87, 0.13], [0.87, 0.87], [0.13, 0.87]];
const HR = THIRD - J / 2;
function whole(s, seed, at) { const k = ((seed % SEEDS) + SEEDS) % SEEDS; box(s, 0.5 - IN, 0, 1 - 0.035, at, cell.mortar, cell.mortar, cell.under, 0); for (const b of plan(k % LOOKS)) brick(s, b, 0, { at, turn: Math.floor(k / LOOKS) });
  const h = HR + J + 0.004, p = (x, z) => V3(at.x + x * h, at.y + 0.984, at.z + z * h); s.face([p(-1, 1), p(1, 1), p(1, -1), p(-1, -1)], V3(0, 1, 0), cell.heart, FULL); // the heart brick, pointed
  // inner cross: no light through the joint between two blocks. Its normals are those of the mortar beside it, so it does not show.
  for (const [x, z] of [[0.493, 0], [0, 0.493]]) for (const o of [1, -1]) { const from = s.p.length; s.face([V3(at.x - x, at.y, at.z - z), V3(at.x + x, at.y, at.z + z), V3(at.x + x, at.y + 0.965, at.z + z), V3(at.x - x, at.y + 0.965, at.z - z)], V3(z * o, 0, x * o), cell.mortar, [[0, 0], [1, 0], [1, 0.965], [0, 0.965]]); for (let i = from; i < s.p.length; i += 3) { s.n[i] = Math.sign(s.p[i] - at.x) * (x ? 1 : 0); s.n[i + 1] = 0; s.n[i + 2] = Math.sign(s.p[i + 2] - at.z) * (z ? 1 : 0); } }
}

// ------------------------------------------------------------------ breaking
// breakPose(g, u, o): poses a block built with { state: 'broken' }. u = seconds since the hit. Until SWELL the block squashes and its joints
// open; then all bricks fly at once. o.dir = way of the blow ([0, 1, 0] a bonk from below, [0, -1, 0] a ground pound, [1, 0, 0] a shell);
// o.floor = height of the ground below the block's foot (0 on the ground, null = fall away). All over after BREAK_TIME: remove the model.
export const SWELL = 0.13, BREAK_TIME = 1.5;
const GRAV = 20, X = V3(), A = V3(), Q = new THREE.Quaternion();
function pieces(s, look) {
  const list = [{ mortar: true, c: V3(0, 0.48, 0) }], R = rng(look * 31 + 9), centre = (id) => { const c = V3(); let n = 0; s.id.forEach((k, i) => { if (k === id) { c.add(X.fromArray(s.p, i * 3)); n++; } }); return c.divideScalar(n); };
  box(s, 0.5 - IN, 0, 0.965, V3(), cell.mortar, cell.mortar, cell.under, 0);
  for (const b of plan(look)) for (const part of b.cracked ? [1, 2] : [0]) { brick(s, b, list.length, { closed: true, part }); list.push({ r: 0.1 }); }
  box(s, HR, 0.76, 0.994, V3(), cell.heart, cell.heart, cell.heart, list.length); list.push({ r: 0.115, heart: true });
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + R(), r = 0.05 + R() * 0.035, c = V3(Math.cos(a) * 0.36, 0.12 + R() * 0.8, Math.sin(a) * 0.36), v = [[0, 1.2, 0], [1, -0.6, 0.3], [-0.7, -0.6, 0.8], [-0.4, -0.7, -1]].map((q) => V3(...q).multiplyScalar(r).add(c)); for (const f of [[0, 1, 2], [0, 2, 3], [0, 3, 1], [1, 2, 3]]) { const t = f.map((k) => v[k]), m = V3().add(t[0]).add(t[1]).add(t[2]).divideScalar(3).sub(c); s.face(t, m, cell.mortar, [[0.2, 0.01], [0.8, 0.01], [0.5, 0.02]], [1, 0.97, 0.94], list.length); } list.push({ r: 0.03, crumb: true }); }
  list.forEach((p, i) => { p.c = p.c || centre(i); const w = R(); p.w = w; p.a = R() * TAU; p.axis = V3(p.c.z + (R() - 0.5) * 0.3, 0, -p.c.x + (R() - 0.5) * 0.3).normalize(); p.turns = p.heart ? 4 : (1 + ((R() * 2.4) | 0)) * (p.crumb ? 2 : 1); p.yaw = (R() - 0.5) * 2.4; p.fan = p.mortar ? 0 : Math.atan2(p.c.x, p.c.z) + ((i % 5) - 2) * 0.34; }); return list;
}
export function breakPose(g, u, { dir = [0, 1, 0], floor = 0 } = {}) {
  const mesh = g.getObjectByName('pieces'), D = mesh?.userData.pieces; if (!D) return; const { list, id, p0, n0 } = D, P = mesh.geometry.attributes.position, N = mesh.geometry.attributes.normal, d = V3(...dir).normalize().applyAxisAngle(V3(0, 1, 0), -mesh.parent.rotation.y), t = Math.max(0, u - SWELL);
  const hit = clamp(u / SWELL), sq = Math.sin(clamp(hit / 0.55) * Math.PI) * 0.17, open = sstep(0.45, 1, hit), T = list.map((q) => {
    if (q.mortar) return { s: t > 0 ? 0 : 1, q: new THREE.Quaternion(), o: V3(q.c.x, q.c.y * (1 - sq), q.c.z), fx: 1 + sq * 0.5, fy: 1 - sq };
    const fx = Math.sin(q.fan), fz = Math.cos(q.fan), sp = (q.crumb ? 1.9 : 1.05) + q.w * 1.1, up = 2.5 + (q.c.y + q.w) * 1.9 + d.y * 1.5 + (q.heart ? 2.3 : 0), vx = fx * (q.heart ? 0.3 : sp) + d.x * 3, vz = fz * (q.heart ? 0.3 : sp) + d.z * 3;
    const y0 = q.c.y + 0.07 * (q.c.y + 0.4), rest = floor == null ? -1e9 : floor + q.r; let y = y0 + up * t - GRAV / 2 * t * t, land = floor == null ? 9 : (up + Math.sqrt(up * up + 2 * GRAV * Math.max(0, y0 - rest))) / GRAV, run = t;
    if (t > land) { const v = (GRAV * land - up) * 0.3, k = t - land, back = 2 * v / GRAV; y = rest + (k < back ? v * k - GRAV / 2 * k * k : 0); run = land + (1 - Math.exp(-4 * k)) / 4 * 0.8; }
    const spin = floor == null ? t * 1.3 : clamp(t / (land + 0.12)), th = q.turns * Math.PI * (floor == null ? spin : spin * (1.25 - 0.25 * spin)), gone = BREAK_TIME - 0.34 + q.w * 0.1, s = (q.crumb && t <= 0 ? 0 : 1) * (1 - sstep(gone, gone + 0.22, u));
    const o = t > 0 ? V3(q.c.x * 1.14 + vx * run, y, q.c.z * 1.14 + vz * run) : V3(q.c.x * (1 + open * 0.14 + sq * 0.5), (q.c.y) * (1 - sq) + open * 0.07 * (q.c.y + 0.4), q.c.z * (1 + open * 0.14 + sq * 0.5));
    return { s, o, q: new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), q.yaw * spin * (t > 0 ? 1 : 0)).multiply(Q.setFromAxisAngle(q.axis, t > 0 ? th : 0)), fx: 1, fy: 1 };
  });
  for (let i = 0; i < id.length; i++) { const k = T[id[i]], c = list[id[i]].c; A.fromArray(p0, i * 3).sub(c); A.x *= k.fx; A.z *= k.fx; A.y *= k.fy; A.multiplyScalar(k.s).applyQuaternion(k.q).add(k.o); P.setXYZ(i, A.x, A.y, A.z); X.fromArray(n0, i * 3).applyQuaternion(k.q); N.setXYZ(i, X.x, X.y, X.z); }
  P.needsUpdate = N.needsUpdate = true; mesh.geometry.boundingBox = mesh.geometry.boundingSphere = null; // the pieces roam: measured again when asked
}
// A bonk by a small Pip: the block hops and drops back. u = seconds since the bonk, 0.24 s long.
export function bumpPose(g, u) { const b = g.getObjectByName('body'), k = clamp(u / 0.24); b.position.y = Math.sin(k * Math.PI) * 0.26; b.scale.set(1 + Math.sin(k * TAU) * 0.03, 1 - Math.sin(k * TAU) * 0.05, 1 + Math.sin(k * TAU) * 0.03); }

// ------------------------------------------------------------------ the piece
const LOOP = 2.8, HIT = 0.8;
const places = ({ wall = [1, 1], seed }) => { const [nx, ny] = wall, o = []; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) o.push([V3(i - (nx - 1) / 2, j, 0), nx * ny > 1 ? seedAt(i, j) + (seed || 0) : seed || 0]); return o; };
function build(opts = {}) {
  const g = new THREE.Group(), body = new THREE.Group(), s = new Soup(); body.name = 'body'; g.add(body); body.position.y = opts.lift || 0;
  if (opts.state === 'broken') { const list = pieces(s, (opts.seed || 0) % LOOKS), m = s.mesh(mat(opts)); m.name = 'pieces'; m.frustumCulled = false; m.userData.pieces = { list, id: s.id, p0: Float32Array.from(s.p), n0: Float32Array.from(s.n) }; body.rotation.y = Math.floor((opts.seed || 0) / LOOKS) * Math.PI / 2; body.add(m); breakPose(g, 0.42, opts); return g; }
  for (const [at, seed] of places(opts)) whole(s, seed, at); body.add(s.mesh(mat(opts))); return g;
}
const SH = shadesOf(BODY);
export default {
  id: 'brick', label: 'Brick', family: 'Contraptions', size: [1, 1, 1], build,
  animate(g, t, opts = {}) { if (opts.state === 'broken') breakPose(g, (((t % LOOP) + LOOP) % LOOP) - HIT, opts); },
  variants: [{ label: 'Whole', opts: {} }, { label: 'Wall, 6 x 4', opts: { wall: [6, 4] } }, { label: 'Floating row of 5', opts: { wall: [5, 1], lift: 3 } }, { label: 'Broken', opts: { state: 'broken' } }],
  hitbox: (opts = {}) => (opts.state === 'broken' ? [] : [{ type: 'box', size: [...(opts.wall || [1, 1]), 1], pos: [0, opts.lift || 0, 0], note: 'solid until it breaks' }]),
  palette: [{ key: 'color', label: 'Bricks', design: '#' + BODY.toString(16), shades: SH.slice(1).map((c) => '#' + c.toString(16).padStart(6, '0')) }, { key: 'heart', label: 'Heart brick', design: '#' + HEART.toString(16), shades: [] }, { key: 'mortar', label: 'Mortar', design: '#' + MORTAR.toString(16), shades: [] }],
  notes: 'A block of real brickwork: four courses of long and short bricks in warm orange-red, with worn corners and pale mortar set back between them. Each course goes round a pale cracked heart brick that shows on top and below, and that heart marks it as breakable. There are eight looks, so walls do not repeat, and when it breaks its own bricks burst out and fall.',
};
