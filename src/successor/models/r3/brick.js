import { M, THREE, V3, TAU, rng, mix, clamp, sstep, paint, tint, css } from '../worldkit.js';
// Third round. A little pier of real brickwork: every course is a pinwheel of four fired bricks round a square heart, and each
// course turns the other way. So each side shows one long and one short brick per course, corners turn as a bricklayer turns them,
// and the block tiles in all directions. Two of the eight looks hold a cracked pale stone on every side and a heart of the same stone: the
// mark that says breakable. The other six are terracotta throughout, so that a wall stays calm. One painted atlas, one material, one draw call.
//
// GEOMETRY: the outline of every brick, joints 4 cm deep, uneven beds, bevelled corners (half a joint wide, so that two blocks side by side make one more joint).
// PAINT: calm. Three close terracottas, a thin light above, a shade below.
const COL = 4, H = 1 / COL, J = 0.046, IN = 0.04, THIRD = 1 / 6; // courses, course height, joint width, how far the mortar lies back
const BODY = 0xc96939, MORTAR = 0x824a35, HEART = 0xd9a268;
export const LOOKS = 8, SEEDS = LOOKS * 4; // 8 different blocks, each in 4 turns
const PALE = { 0: 2, 4: 1 }, PLAIN = [[1, 2, 3], [5, 6, 7]]; // look: the course of its pale stones
// Which seed belongs at a place in the level: the same place always gives the same one. A scrambled hash, so no rows or diagonals.
// Pale looks go where the hash is lower than at all six neighbours: scattered, about one block in seven, never side by side.
// Terracotta looks come from two sets by turns, like a chessboard, so that touching blocks never match. A lone block is seed 0.
const hash = (a, b, c) => { let h = Math.imul(a, 0x27d4eb2d) ^ Math.imul(b, 0x165667b1) ^ Math.imul(c, 0x5bd1e995) ^ 0x3c6ef372; h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return (h ^ (h >>> 16)) >>> 0; };
const AROUND = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
export const seedAt = (x, y, z = 0) => { const a = Math.round(x), b = Math.round(y), c = Math.round(z), h = hash(a, b, c), k = h >>> 8, pale = AROUND.every(([i, j, l]) => hash(a + i, b + j, c + l) > h); return (pale ? (k & 1) * 4 : PLAIN[(a + b + c) & 1][k % 3]) + LOOKS * ((h >>> 3) & 3); };

// ------------------------------------------------------------------ the atlas
// rows 0..2: one fired colour each: a long face, a short face. Beside them the pale header, plain and cracked. Below: beds, hearts, mortar, undersides.
const SHADES = [[0, 0, 0], [0.03, 0.01, 0.005], [-0.034, 0, 0]]; // lightness, saturation, hue
const shadesOf = (body) => SHADES.map(([l, s, h]) => tint(body, l, s, h));
const S = 256, W = 256, ROW = 40, cell = {
  long: (i) => [0, i * ROW, 128, ROW], short: (i) => [128, i * ROW, 64, ROW], head: (k) => [192, k * ROW, 64, ROW], bed: (i) => [i * 40, 120, 40, 36],
  heart: (k) => [124 + k * 60, 120, 56, 56], mortar: [0, 160, 16, 96], under: (k) => [20 + k * 84, 176, 80, 80], // 0 pale and cracked, 1 terracotta
};
function atlas(body, mortar, heart) {
  return paint(`brick3c:${body}:${mortar}:${heart}`, W, S, 0, (g) => {
    const tone = shadesOf(body); g.fillStyle = css(body); g.fillRect(0, 0, W, S);
    const clip = ([x, y, w, h], fn) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); fn(w, h); g.restore(); };
    const fall = (h, list) => { const q = g.createLinearGradient(0, 0, 0, h); list.forEach(([k, c]) => q.addColorStop(k, css(c))); return q; };
    // three arms from one point, broad at the middle and pointed at the ends: one bold shape with a light lower lip
    const crack = (w, h) => { const c = [w * 0.47, h * 0.5], arms = [[[0.6, 0.26], [0.55, -0.03]], [[0.72, 0.6], [1.02, 0.72]], [[0.3, 0.68], [0.24, 1.03]]].map((a) => a.map(([x, y]) => [x * w, y * h])), k = h * 0.062;
      for (const [d, col] of [[1.6, css(tint(heart, 0.1))], [0, css(tint(body, -0.24, -0.06, -0.04))]]) { g.fillStyle = col; for (const [a, b] of arms) { const n = (p, q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [-(q[1] - p[1]) / l, (q[0] - p[0]) / l]; }, u = n(c, a), v = n(a, b); g.beginPath(); [[c, u, 1.15], [a, u, 0.95], [b, v, 0.5], [b, v, -0.5], [a, u, -0.95], [c, u, -1.15]].forEach(([p, m, t], i) => { const X = p[0] + m[0] * k * t + d * 0.6, Y = p[1] + m[1] * k * t + d; i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.closePath(); g.fill(); } g.beginPath(); g.arc(c[0] + d * 0.6, c[1] + d, k * 1.2, 0, TAU); g.fill(); } };
    // a brick face: a gentle fall of light, a thin lit edge above, a shade below
    const face = (r, c, cracked) => clip(r, (w, h) => { g.fillStyle = fall(h, [[0, tint(c, 0.018, 0, 0.004)], [1, tint(c, -0.024, 0, 0)]]); g.fillRect(0, 0, w, h); if (cracked) crack(w, h); g.fillStyle = css(tint(c, 0.075, 0.02, 0.014)); g.fillRect(0, 0, w, 3.4); g.fillStyle = css(tint(c, -0.075, 0, 0.002)); g.fillRect(0, h - 4.4, w, 5); });
    tone.forEach((c, i) => { face(cell.long(i), c); face(cell.short(i), c); }); face(cell.head(0), heart); face(cell.head(1), heart, true);
    // beds: the top of a brick, plain, with a lit rim
    tone.forEach((c, i) => clip(cell.bed(i), (w, h) => { g.fillStyle = css(tint(c, 0.065, 0.02, 0.012)); g.fillRect(0, 0, w, h); g.fillStyle = css(tint(c, 0.012, 0, 0.003)); g.fillRect(2.4, 3.5, w - 4.8, h - 7); }));
    const heartFace = (w, h, k) => { const c = k ? tone[1] : heart; g.fillStyle = css(tint(c, 0.05)); g.fillRect(0, 0, w, h); g.fillStyle = css(k ? tint(c, 0.012) : c); g.fillRect(w * 0.06, h * 0.06, w * 0.88, h * 0.88); if (!k) crack(w, h); };
    const mDeep = tint(mortar, -0.09, 0, -0.02), mLite = tint(mortar, 0.03, 0, 0.006);
    for (const k of [0, 1]) clip(cell.heart(k), (w, h) => { g.fillStyle = css(mortar); g.fillRect(0, 0, w, h); g.translate(6, 6); g.beginPath(); g.rect(0, 0, w - 12, h - 12); g.clip(); heartFace(w - 12, h - 12, k); });
    // underside: the same pinwheel, pointed flush
    for (const k of [0, 1]) clip(cell.under(k), (w) => { g.fillStyle = css(mortar); g.fillRect(0, 0, w, w); const p = w / 0.92, j = J * p, o = w / 2, a = THIRD * p; for (let q = 0; q < 4; q++) { g.save(); g.translate(o, o); g.rotate(q * Math.PI / 2); const X = -o - 1, Y = a + j / 2; g.fillStyle = css(tone[[0, 2, 1, 2][q]]); g.fillRect(X, Y, a - j / 2 - X, o + 1 - Y); g.restore(); } g.translate(o - a + j / 2, o - a + j / 2); g.beginPath(); g.rect(0, 0, a * 2 - j, a * 2 - j); g.clip(); heartFace(a * 2 - j, a * 2 - j, k); });
    // mortar, one metre of it: a little darker right under each course
    clip(cell.mortar, (w, h) => { g.fillStyle = css(mortar); g.fillRect(0, 0, w, h); for (let j = 0; j < COL; j++) { const y = h - (j * H + J) * h, k = J * h; g.save(); g.translate(0, y); g.fillStyle = fall(k, [[0, mDeep], [1, mLite]]); g.fillRect(0, 0, w, k); g.restore(); } });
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
const DARK = [0.66, 0.55, 0.56], EDGE = [0.82, 0.76, 0.75], FULL = [[0, 0], [1, 0], [1, 1], [0, 1]];
const RIM = 0.5005; // bricks reach half a millimetre past the block, so that two blocks side by side leave no slit of sky
// The sixteen bricks of one look: colours, uneven beds. Everything the whole block and its pieces have in common.
function plan(look) {
  const R = rng(look * 977 + 41), out = [], pale = PALE[look] ?? -1; let last = []; // pale: the course that is split into a corner half and a pale stone (-1: none)
  for (let j = 0; j < COL; j++) { const row = [];
    for (let q = 0; q < 4; q++) { const ok = [0, 1, 2].filter((t) => t !== row[q - 1] && t !== last[q] && (q < 3 || t !== row[0])), t = ok.length ? ok[(R() * ok.length) | 0] : [0, 1, 2].find((k) => k !== row[q - 1]); row.push(t);
      const top = j === COL - 1, jy = () => R() * 0.008, bev = () => J / 2 - 0.003 + R() * 0.006;
      out.push({ j, q, t, split: j === pale,  end: (R() - 0.5) * 0.012, lean: (R() - 0.5) * 0.01, back: (R() - 0.5) * 0.01,
        y0: [jy(), jy()], y1: top ? [R() * 0.004, R() * 0.004] : [jy(), jy()], ct: bev(), cb: bev(), tint: 0.97 + R() * 0.05, cut: -0.17 + (R() - 0.5) * 0.012 }); }
    last = row; }
  return out;
}
// One brick (in the pale course: part 1 the corner half, part 2 the pale header beside it). closed: with the faces that the whole block hides.
function brick(s, b, id, { closed = false, part = 0, at = V3(), turn = 0 } = {}) {
  const mir = b.j % 2 ? -1 : 1, a = mir * b.q * Math.PI / 2 + turn * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a), y0 = b.j * H + J, y1 = (b.j + 1) * H, xa = -RIM, xe = THIRD - J / 2 + b.end, zf = RIM, zb = THIRD + J / 2 + b.back;
  const P = (x, y, z) => V3((x * ca) * mir + z * sa + at.x, y + at.y, -x * mir * sa + z * ca + at.z), D = (x, z) => V3(x * mir * ca + z * sa, 0, -x * mir * sa + z * ca);
  const yb = (x) => y0 + mix(b.y0[0], b.y0[1], (x + 0.5) / 0.65), yt = (x) => y1 - mix(b.y1[0], b.y1[1], (x + 0.5) / 0.65), ring = (up) => { // f corner back, e corner side, c corner front, (cut), b far front, a far back
    const c = up ? b.ct : b.cb, y = up ? yt : yb, L = b.lean * (up ? 1 : -1), pt = (x, z) => ({ x, z, v: P(x, y(x), z) }), k = b.cut + (part === 1 ? -J / 2 : J / 2);
    return { f: pt(xa, zb), e: pt(xa, zf - c), c: pt(xa + c, zf), m: pt(k, zf), n: pt(k, zb), b: pt(xe + L, zf), a: pt(xe + L, zb) }; };
  const T = ring(true), B = ring(false), col = [b.tint, b.tint, b.tint], u = (x) => (x - xa) / (xe - xa), w = (z) => (zf - z) / (zf - zb), v = (p) => (p.v.y - at.y - y0) / (y1 - y0);
  const side = (i, k, out, cel, f, c = col) => s.face([B[i].v, B[k].v, T[k].v, T[i].v], out, cel, [[f(B[i]), v(B[i])], [f(B[k]), v(B[k])], [f(T[k]), v(T[k])], [f(T[i]), v(T[i])]], c, id);
  const pale = part === 2, long = pale ? cell.head(1) : cell.long(b.t), short = pale ? cell.head(0) : cell.short(b.t), kx = b.cut + J / 2, F = pale ? (p) => (b.q % 2 ? xe - p.x : p.x - kx) / (xe - kx) : (p) => u(p.x), Z = (p) => w(p.z), one = part !== 2, two = part !== 1;
  side(part === 2 ? 'm' : 'c', part === 1 ? 'm' : 'b', D(0, 1), long, F); if (part) side('m', 'n', D(part === 1 ? 1 : -1, 0), short, Z, closed ? col : DARK);
  if (one) { side('e', 'c', D(-1, 1), short, () => 0.5, col.map((c, i) => c * EDGE[i])); side('f', 'e', D(-1, 0), short, (p) => 1 - Z(p)); }
  if (two) side('b', 'a', D(1, 0), short, Z, closed ? col : DARK);
  const back = part === 1 ? ['n', 'f'] : part === 2 ? ['a', 'n'] : ['a', 'f']; if (closed || b.j === COL - 1 || part !== 2) side(...back, D(0, -1), pale ? cell.head(0) : cell.long(b.t), F, closed ? col : DARK);
  const loop = part === 1 ? 'fecmn' : part === 2 ? 'nmba' : 'fecba', bed = pale ? cell.head(0) : cell.bed(b.t), uvb = (q) => [...loop].map((k) => [F(q[k]), 1 - Z(q[k])]);
  s.face([...loop].map((k) => T[k].v), V3(0, 1, 0), bed, uvb(T), col, id);
  if (closed || b.j === 0) s.face([...loop].map((k) => B[k].v), V3(0, -1, 0), bed, uvb(B), closed ? col : [0.8, 0.7, 0.76], id);
}
function box(s, h, y0, y1, at, sides, top, bottom, id) { // square column: heart brick, mortar core
  const p = (x, y, z) => V3(at.x + x * h, at.y + y, at.z + z * h);
  for (const [x, z] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) s.face([p(x - z, y0, z + x), p(x + z, y0, z - x), p(x + z, y1, z - x), p(x - z, y1, z + x)], V3(x, 0, z), sides, sides === cell.mortar ? [[0, y0], [1, y0], [1, y1], [0, y1]] : FULL, sides === cell.mortar ? undefined : [0.86, 0.74, 0.76], id);
  s.face([p(-1, y1, 1), p(1, y1, 1), p(1, y1, -1), p(-1, y1, -1)], V3(0, 1, 0), top, top === cell.mortar ? [[0, 0.1], [1, 0.1], [1, 0.12], [0, 0.12]] : HEARTUV, undefined, id); if (bottom) s.face([p(-1, y0, 1), p(1, y0, 1), p(1, y0, -1), p(-1, y0, -1)], V3(0, -1, 0), bottom, bottom[1] === cell.under(0)[1] ? FULL : HEARTUV, undefined, id);
}
const HEARTUV = [[0.13, 0.13], [0.87, 0.13], [0.87, 0.87], [0.13, 0.87]];
const HR = THIRD - J / 2, MF = 0.455, LAP = 0.5003;
function whole(s, seed, at) { const k = ((seed % SEEDS) + SEEDS) % SEEDS; const plain = +!((k % LOOKS) in PALE); box(s, 0.5 - IN, 0, 1 - 0.035, at, cell.mortar, cell.mortar, cell.under(plain), 0); for (const b of plan(k % LOOKS)) for (const part of b.split ? [1, 2] : [0]) brick(s, b, 0, { at, part, turn: Math.floor(k / LOOKS) });
  const h = HR + J + 0.004, p = (x, z) => V3(at.x + x * h, at.y + 0.984, at.z + z * h); s.face([p(-1, 1), p(1, 1), p(1, -1), p(-1, -1)], V3(0, 1, 0), cell.heart(plain), FULL); // the heart brick, pointed
  // the mortar of each bed joint carries on to the edge of the block, 4.5 cm behind the brick faces and seen only from outside: beside
  // another block the joints run through without a gap or a gleam of sky. Only at the height of a joint: an edge right behind a brick face
  // would flicker through it. The lowest one has a back too, seen from below through the groove between two blocks.
  for (const [x, z] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) for (let j = 0; j < COL; j++) for (const o of j ? [1] : [1, -1]) { const f = (a, y) => V3(at.x + x * MF + z * a, at.y + y, at.z + z * MF - x * a), a = j ? j * H - 0.012 : 0.002, b = j * H + J + 0.012; s.face([f(-LAP, a), f(LAP, a), f(LAP, b), f(-LAP, b)], V3(x * o, 0, z * o), cell.mortar, [[0, a], [1, a], [1, b], [0, b]]); }
  // the undersides of the upper courses, one strip a side: from below, joints end in brick and not in sky
  for (const [x, z] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) for (let j = 1; j < COL; j++) { const f = (a, r) => V3(at.x + x * r + z * a, at.y + j * H + J + 0.0085, at.z + z * r - x * a); s.face([f(-RIM, RIM), f(RIM, RIM), f(0.45, 0.45), f(-0.45, 0.45)], V3(0, -1, 0), cell.bed(0), [[0.2, 0.4], [0.8, 0.4], [0.8, 0.6], [0.2, 0.6]], [0.5, 0.4, 0.4]); }
}

// ------------------------------------------------------------------ breaking
// breakPose(g, u, o): poses a block built with { state: 'broken' }. u = seconds since the hit. Until SWELL the block squashes and its joints
// open; then all bricks fly at once. o.dir = way of the blow ([0, 1, 0] a bonk from below, [0, -1, 0] a ground pound, [1, 0, 0] a shell);
// o.floor = height of the ground below the block's foot (0 on the ground, null = fall away). All over after BREAK_TIME: remove the model.
export const SWELL = 0.13, BREAK_TIME = 1.5;
const GRAV = 20, X = V3(), A = V3(), Q = new THREE.Quaternion(), SLIDE = 0.12, AXES = Array.from({ length: 12 }, (_, k) => [Math.cos(k * Math.PI / 12), Math.sin(k * Math.PI / 12)]);
function pieces(s, look) {
  const plain = +!(look in PALE), list = [{ mortar: true, c: V3(0, 0.48, 0) }], R = rng(look * 31 + 9), centre = (id) => { const c = V3(); let n = 0; s.id.forEach((k, i) => { if (k === id) { c.add(X.fromArray(s.p, i * 3)); n++; } }); return c.divideScalar(n); };
  box(s, 0.5 - IN, 0, 0.965, V3(), cell.mortar, cell.mortar, cell.under(plain), 0);
  for (const b of plan(look)) for (const part of b.split ? [1, 2] : [0]) { brick(s, b, list.length, { closed: true, part }); list.push({ r: 0.1 }); }
  box(s, HR, 0.76, 0.994, V3(), plain ? cell.short(1) : cell.head(0), cell.heart(plain), cell.heart(plain), list.length); list.push({ r: 0.115, heart: true });
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + R(), r = 0.05 + R() * 0.035, c = V3(Math.cos(a) * 0.36, 0.12 + R() * 0.8, Math.sin(a) * 0.36), v = [[0, 1.2, 0], [1, -0.6, 0.3], [-0.7, -0.6, 0.8], [-0.4, -0.7, -1]].map((q) => V3(...q).multiplyScalar(r).add(c)); for (const f of [[0, 1, 2], [0, 2, 3], [0, 3, 1], [1, 2, 3]]) { const t = f.map((k) => v[k]), m = V3().add(t[0]).add(t[1]).add(t[2]).divideScalar(3).sub(c); s.face(t, m, cell.mortar, [[0.2, 0.01], [0.8, 0.01], [0.5, 0.02]], [1.45, 1.4, 1.35], list.length); } list.push({ r: 0.03, crumb: true }); }
  list.forEach((p, i) => { p.c = p.c || centre(i); const w = R(); p.w = w; p.axis = V3(p.c.z + (R() - 0.5) * 0.3, 0, -p.c.x + (R() - 0.5) * 0.3).normalize(); p.turns = p.heart ? 4 : (1 + ((R() * 2.4) | 0)) * (p.crumb ? 2 : 1); p.yaw = (R() - 0.5) * 2.4; });
  settle(s, list, R); return list;
}
// Where every piece comes to rest: thrown roughly the way it sat, near or far as chance has it, then nudged apart until no two outlines overlap.
function settle(s, list, R) {
  const P = list.slice(1); P.forEach((p, i) => {
    p.end = new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), p.yaw).multiply(new THREE.Quaternion().setFromAxisAngle(p.axis, p.turns * Math.PI)); p.pts = []; s.id.forEach((k, v) => { if (k === i + 1) { X.fromArray(s.p, v * 3).sub(p.c).applyQuaternion(p.end); p.pts.push([X.x, X.z]); } });
    p.far = Math.max(...p.pts.map(([x, z]) => Math.hypot(x, z)));
    const a = p.heart ? R() * TAU : Math.atan2(p.c.x, p.c.z) + (R() - 0.5) * 2.2, r = p.heart ? 0.75 : 0.25 + 1.75 * Math.pow(R(), 0.8); p.to = [Math.sin(a) * r, Math.cos(a) * r]; });
  const reach = (p, [x, z]) => { let a = 1e9, b = -1e9; for (const q of p.pts) { const d = q[0] * x + q[1] * z; a = Math.min(a, d); b = Math.max(b, d); } return [a, b]; };
  for (const p of P) p.span = AXES.map((a) => reach(p, a));
  for (let n = 0, busy = true; busy && n < 160; n++) { busy = false; for (let i = 0; i < P.length; i++) for (let j = 0; j < i; j++) { const p = P[i], q = P[j], dx = p.to[0] - q.to[0], dz = p.to[1] - q.to[1]; if (Math.hypot(dx, dz) > p.far + q.far + 0.05) continue; let best = 1e9, bx = 0, bz = 0;
    for (let k = 0; k < AXES.length; k++) { const [x, z] = AXES[k], d = dx * x + dz * z, up = q.span[k][1] - p.span[k][0] - d + 0.05, dn = d + p.span[k][1] - q.span[k][0] + 0.05; if (up < best) { best = up; bx = x; bz = z; } if (dn < best) { best = dn; bx = -x; bz = -z; } }
    if (best > 0) { busy = true; const m = best * 0.52; p.to[0] += bx * m; p.to[1] += bz * m; q.to[0] -= bx * m; q.to[1] -= bz * m; } } }
  for (const p of P) { delete p.pts; delete p.span; }
}
export function breakPose(g, u, { dir = [0, 1, 0], floor = 0 } = {}) {
  const mesh = g.getObjectByName('pieces'), D = mesh?.userData.pieces; if (!D) return; const { list, id, p0, n0 } = D, P = mesh.geometry.attributes.position, N = mesh.geometry.attributes.normal, d = V3(...dir).normalize().applyAxisAngle(V3(0, 1, 0), -mesh.parent.rotation.y), t = Math.max(0, u - SWELL);
  const hit = clamp(u / SWELL), sq = Math.sin(clamp(hit / 0.55) * Math.PI) * 0.17, open = sstep(0.45, 1, hit), T = list.map((q) => {
    if (q.mortar) return { s: t > 0 ? 0 : 1, q: new THREE.Quaternion(), o: V3(q.c.x, q.c.y * (1 - sq), q.c.z), fx: 1 + sq * 0.5, fy: 1 - sq };
    const up = 2.5 + (q.c.y + q.w) * 1.9 + d.y * 1.5 + (q.heart ? 1.6 : 0);
    const y0 = q.c.y + 0.07 * (q.c.y + 0.4), rest = floor == null ? -1e9 : floor + q.r; let y = y0 + up * t - GRAV / 2 * t * t, land = floor == null ? 9 : (up + Math.sqrt(up * up + 2 * GRAV * Math.max(0, y0 - rest))) / GRAV, run = t;
    const fly = (floor == null ? 0.6 : land) + SLIDE, vx = (q.to[0] + d.x * 1.6 - q.c.x * 1.14) / fly, vz = (q.to[1] + d.z * 1.6 - q.c.z * 1.14) / fly; // everything lands in the same pattern, shifted the way of the blow
    if (t > land) { const v = (GRAV * land - up) * 0.3, k = t - land, back = 2 * v / GRAV; y = rest + (k < back ? v * k - GRAV / 2 * k * k : 0); run = land + SLIDE * (1 - (1 - clamp(k / 0.2)) ** 2); }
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
  notes: 'A block of real brickwork: four courses of long and short bricks in three close terracottas, with dark mortar set back between them as in Build 42. A block on its own shows a cracked sandstone on every side, on top and below: the sign that it can be broken. There are eight looks and only two carry that stone, so a wall reads as calm brickwork with a cracked stone here and there, and when it breaks its own bricks burst out and scatter.',
};
