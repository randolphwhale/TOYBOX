import { M, THREE, V3, TAU, rng, mix, clamp, sstep, paint, tint, css } from '../worldkit.js';
// A little pier of plain brickwork: every course is a pinwheel of four terracotta bricks round a square one, and each course turns the other
// way. So each side shows one long and one short brick per course, corners turn as a bricklayer turns them, and the block tiles in all directions.
// Bricks are one flat colour with a gentle shade and whole: no cracks, chips or marks (w). Joints are really 4 cm deep.
// One small painted atlas, one material, one draw call.
const COL = 3, H = 1 / COL, J = 0.05, IN = 0.04, THIRD = 1 / 6; // courses, course height, joint width, how far the mortar lies back
const BODY = 0xc96939, MORTAR = 0x6f3b2f;
export const LOOKS = 8, SEEDS = LOOKS * 4; // 8 different blocks, each in 4 turns
// Which seed belongs at a place in the level: the same place always gives the same one. A scrambled hash, so no rows or diagonals.
// Three courses are an odd number, so looks 4 to 7 start with the other turn: they go on every second level, and the bond runs on upwards.
// Blocks side by side get an even and an odd turn by turns, so that they never match. A lone block is seed 0.
const hash = (a, b, c) => { let h = Math.imul(a, 0x27d4eb2d) ^ Math.imul(b, 0x165667b1) ^ Math.imul(c, 0x5bd1e995) ^ 0x3c6ef372; h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return (h ^ (h >>> 16)) >>> 0; };
export const seedAt = (x, y, z = 0) => { const a = Math.round(x), b = Math.round(y), c = Math.round(z), h = hash(a, b, c), up = (b & 1) * 4; return up + h % 4 + LOOKS * (((h >>> 3) & 1) * 2 + ((a + c) & 1)); };

// ------------------------------------------------------------------ the atlas
// three fired colours, each a brick face and a plain top; the square brick in the middle of the top; mortar; the underside
const SHADES = [[0, 0, 0], [0.026, 0.01, 0.004], [-0.03, 0, -0.002]]; // lightness, saturation, hue
const shadesOf = (body) => SHADES.map(([l, s, h]) => tint(body, l, s, h));
const S = 128, W = 256, cell = { face: (i) => [i * 24, 0, 24, 64], bed: (i) => [i * 24, 68, 24, 16], mortar: [0, 88, 16, 40], heart: [80, 68, 56, 56], under: [160, 68, 60, 60] };
function atlas(body, mortar) {
  return paint(`brick4:${body}:${mortar}`, W, S, 0, (g) => {
    const tone = shadesOf(body); g.fillStyle = css(body); g.fillRect(0, 0, W, S);
    const clip = ([x, y, w, h], fn) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); fn(w, h); g.restore(); };
    const face = (r, c) => clip(r, (w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, css(tint(c, 0.012))); q.addColorStop(1, css(tint(c, -0.03, 0, -0.004))); g.fillStyle = q; g.fillRect(0, 0, w, h); });
    tone.forEach((c, i) => { face(cell.face(i), c); clip(cell.bed(i), (w, h) => { g.fillStyle = css(tint(c, 0.015)); g.fillRect(0, 0, w, h); }); });
    clip(cell.heart, (w, h) => { g.fillStyle = css(mortar); g.fillRect(0, 0, w, h); g.fillStyle = css(tint(tone[1], 0.015)); g.fillRect(7, 7, w - 14, h - 14); });
    // underside: the same pinwheel, pointed flush
    clip(cell.under, (w) => { g.fillStyle = css(mortar); g.fillRect(0, 0, w, w); const p = w / 0.92, j = J * p, o = w / 2, a = THIRD * p; for (let q = 0; q < 4; q++) { g.save(); g.translate(o, o); g.rotate(q * Math.PI / 2); const X = -o - 1, Y = a + j / 2; g.fillStyle = css(tone[[0, 2, 1, 2][q]]); g.fillRect(X, Y, a - j / 2 - X, o + 1 - Y); g.restore(); } g.fillStyle = css(tone[1]); g.fillRect(o - a + j / 2, o - a + j / 2, a * 2 - j, a * 2 - j); });
    clip(cell.mortar, (w, h) => { g.fillStyle = css(mortar); g.fillRect(0, 0, w, h); });
  }, { repeat: false });
}
const mat = (o = {}) => M(0xffffff, { tex: atlas(o.color ?? BODY, o.mortar ?? MORTAR), glow: 0.14 });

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
const DARK = [0.66, 0.55, 0.56], EDGE = [0.7, 0.6, 0.6], FULL = [[0, 0], [1, 0], [1, 1], [0, 1]];
const RIM = 0.5005; // bricks reach half a millimetre past the block, so that two blocks side by side leave no slit of sky
// The twelve bricks of one look: colours, uneven beds. Everything the whole block and its pieces have in common.
function plan(look) {
  const R = rng(look * 977 + 41), out = []; let last = [];
  for (let j = 0; j < COL; j++) { const row = [];
    for (let q = 0; q < 4; q++) { const ok = [0, 1, 2].filter((t) => t !== row[q - 1] && t !== last[q] && (q < 3 || t !== row[0])), t = ok.length ? ok[(R() * ok.length) | 0] : [0, 1, 2].find((k) => k !== row[q - 1]); row.push(t);
      const top = j === COL - 1, jy = () => R() * 0.008, bev = () => 0.027 + R() * 0.006;
      out.push({ j, q, t, mir: (j + (look >> 2)) % 2 ? -1 : 1, end: (R() - 0.5) * 0.012, lean: (R() - 0.5) * 0.01, back: (R() - 0.5) * 0.01,
        y0: [jy(), jy()], y1: top ? [R() * 0.004, R() * 0.004] : [jy(), jy()], ct: bev(), cb: bev(), tint: 0.98 + R() * 0.03 }); }
    last = row; }
  return out;
}
// One brick.
function brick(s, b, id, { at = V3(), turn = 0 } = {}) {
  const mir = b.mir, a = mir * b.q * Math.PI / 2 + turn * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a), y0 = b.j * H + J, y1 = (b.j + 1) * H, xa = -RIM, xe = THIRD - J / 2 + b.end, zf = RIM, zb = THIRD + J / 2 + b.back;
  const P = (x, y, z) => V3((x * ca) * mir + z * sa + at.x, y + at.y, -x * mir * sa + z * ca + at.z), D = (x, z) => V3(x * mir * ca + z * sa, 0, -x * mir * sa + z * ca);
  const yb = (x) => y0 + mix(b.y0[0], b.y0[1], (x + 0.5) / 0.65), yt = (x) => y1 - mix(b.y1[0], b.y1[1], (x + 0.5) / 0.65), pt = (x, y, z) => ({ x, z, y, v: P(x, y, z) });
  const ring = (up) => { // f corner back, e corner side, c corner front, b far front, a far back
    const c = up ? b.ct : b.cb, y = up ? yt : yb, L = b.lean * (up ? 1 : -1), at = (x, z) => pt(x, y(x), z);
    return { f: at(xa, zb), e: at(xa, zf - c), c: at(xa + c, zf), b: at(xe + L, zf), a: at(xe + L, zb) }; };
  const T = ring(true), B = ring(false), col = [b.tint, b.tint, b.tint], u = (p) => (p.x - xa) / (xe - xa), w = (p) => (p.z - zb) / (zf - zb), v = (p) => (p.y - y0) / (y1 - y0), skin = cell.face(b.t);
  const side = (pts, out, c = col, cel = skin, f = w) => s.face(pts.map((p) => p.v), out, cel, pts.map((p) => [f(p), v(p)]), c, id);
  const front = [B.c, B.b, T.b, T.c], left = [B.f, B.e, T.e, T.f], edge = col.map((c, i) => c * EDGE[i]);
  side([B.e, B.c, T.c, T.e], D(-1, 1), edge);
  side(front, D(0, 1), col, skin, u); side(left, D(-1, 0));
  side([B.b, B.a, T.a, T.b], D(1, 0), DARK); side([B.a, B.f, T.f, T.a], D(0, -1), DARK, skin, u);
  const loop = [...'fecba'], bed = (q, y, c) => s.face(loop.map((k) => q[k].v), V3(0, y, 0), cell.bed(b.t), loop.map((k) => [u(q[k]), w(q[k])]), c, id);
  bed(T, 1, col); bed(B, -1, b.j ? [0.5, 0.4, 0.4] : [0.8, 0.7, 0.76]);
}
function box(s, h, y0, y1, at, sides, top, bottom, id) { // square column: heart brick, mortar core
  const p = (x, y, z) => V3(at.x + x * h, at.y + y, at.z + z * h);
  for (const [x, z] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) s.face([p(x - z, y0, z + x), p(x + z, y0, z - x), p(x + z, y1, z - x), p(x - z, y1, z + x)], V3(x, 0, z), sides, sides === cell.mortar ? [[0, y0], [1, y0], [1, y1], [0, y1]] : FULL, sides === cell.mortar ? undefined : [0.86, 0.74, 0.76], id);
  s.face([p(-1, y1, 1), p(1, y1, 1), p(1, y1, -1), p(-1, y1, -1)], V3(0, 1, 0), top, top === cell.heart ? HEARTUV : FULL, top === cell.mortar ? [0.8, 0.74, 0.74] : undefined, id); if (bottom) s.face([p(-1, y0, 1), p(1, y0, 1), p(1, y0, -1), p(-1, y0, -1)], V3(0, -1, 0), bottom, bottom === cell.under ? FULL : HEARTUV, undefined, id);
}
const HEARTUV = [[0.13, 0.13], [0.87, 0.13], [0.87, 0.87], [0.13, 0.87]];
const HR = THIRD - J / 2, MF = 0.455, LAP = 0.5003;
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]]; // +x, -x, +z, -z
// next: is there a block of the same piece right beside this one, in the order of SIDES
function whole(s, seed, at, next = []) { const k = ((seed % SEEDS) + SEEDS) % SEEDS; box(s, 0.5 - IN, 0, 1 - 0.035, at, cell.mortar, cell.mortar, cell.under, 0); for (const b of plan(k % LOOKS)) brick(s, b, 0, { at, turn: Math.floor(k / LOOKS) });
  const h = HR + J + 0.004, p = (x, z) => V3(at.x + x * h, at.y + 0.984, at.z + z * h); s.face([p(-1, 1), p(1, 1), p(1, -1), p(-1, -1)], V3(0, 1, 0), cell.heart, FULL); // the heart brick, pointed
  // where no block of the same piece follows, a finger of mortar in the middle of each joint reaches out to the edge. It is as dark as the joint and
  // hardly shows, but it keeps the sky from gleaming through between two Bricks that stand side by side.
  SIDES.forEach(([x, z], n) => { if (next[n]) return; const T = 0.04, r0 = 0.45, r1 = 0.4985, f = (r, a, y) => V3(at.x + x * r + z * a, at.y + y, at.z + z * r - x * a);
    for (let j = 0; j < COL; j++) { const a = j ? j * H - 0.012 : 0.002, b = j * H + J + 0.012, uv = [[0, a], [1, a], [1, b], [0, b]]; s.face([f(r1, -T, a), f(r1, T, a), f(r1, T, b), f(r1, -T, b)], V3(x, 0, z), cell.mortar, uv); for (const e of [-1, 1]) s.face([f(r0, T * e, a), f(r1, T * e, a), f(r1, T * e, b), f(r0, T * e, b)], V3(z * e, 0, -x * e), cell.mortar, uv); s.face([f(r0, -T, a), f(r1, -T, a), f(r1, T, a), f(r0, T, a)], V3(0, -1, 0), cell.mortar, [[0, a], [1, a], [1, a], [0, a]]); } });
  // beside another block of the same piece the mortar of each bed joint carries on to the edge, 4.5 cm behind the brick faces, so the joints run through without a
  // gleam of sky. Only on those sides: at a free corner the ends would stick out. The lowest one has a back too, seen from below.
  SIDES.forEach(([x, z], n) => { for (const e of [-1, 1]) { if (!next[n] === !next[SIDES.findIndex(([i, k]) => i === z * e && k === -x * e)] || next[n]) continue;
    for (let j = 0; j < COL; j++) for (const o of j ? [1] : [1, -1]) { const r = o > 0 ? MF : MF - 0.004, f = (a, y) => V3(at.x + x * r + z * a * e, at.y + y, at.z + z * r - x * a * e), a = j ? j * H - 0.012 : 0.002, b = j * H + J + 0.012; s.face([f(0.44, a), f(LAP, a), f(LAP, b), f(0.44, b)], V3(x * o, 0, z * o), cell.mortar, [[0, a], [1, a], [1, b], [0, b]]); } } });
}

// Many blocks in one mesh. cells: [{ at: [x, y, z] bottom centre, size: [w, h, d], seed, next }]. Every kind of cell is worked out once and then only
// copied, so a long wall is rebuilt in a moment when one of its bricks breaks.
const kinds = new Map();
function kind(seed, next) {
  const key = seed + ':' + SIDES.map((_, i) => +!!next[i]).join(''); let k = kinds.get(key);
  if (!k) { const s = new Soup(); whole(s, seed, V3(), next); kinds.set(key, k = Object.fromEntries(['p', 'n', 'u', 'c'].map((n) => [n, Float32Array.from(s[n])]))); } return k;
}
export function blocks(cells, opts = {}) {
  const from = cells.map((c) => kind(c.seed, c.next || [])), n = from.reduce((a, k) => a + k.p.length, 0), s = { p: new Float32Array(n), n: new Float32Array(n), u: new Float32Array(n / 3 * 2), c: new Float32Array(n) }; let o = 0;
  from.forEach((k, i) => { const { at, size: z = [1, 1, 1] } = cells[i], same = z.every((v) => v === 1); s.n.set(k.n, o); s.c.set(k.c, o); s.u.set(k.u, o / 3 * 2);
    for (let v = 0; v < k.p.length; v += 3) { for (let a = 0; a < 3; a++) s.p[o + v + a] = k.p[v + a] * z[a] + at[a];
      if (!same) { const x = k.n[v] / z[0], y = k.n[v + 1] / z[1], w = k.n[v + 2] / z[2], l = Math.hypot(x, y, w) || 1; s.n[o + v] = x / l; s.n[o + v + 1] = y / l; s.n[o + v + 2] = w / l; } }
    o += k.p.length; });
  return Soup.prototype.mesh.call(s, mat(opts));
}

// ------------------------------------------------------------------ breaking
// The block is gone at once, and a few plain lumps of brick pop out of it, tumble in an arc and shrink away (w: quick and simple, no block that falls
// apart brick by brick). They land on nothing and leave nothing behind.
// breakPose(g, u, o): poses a block built with { state: 'broken' }. u = seconds since the hit. o.dir = way of the blow ([0, 1, 0] a bonk from below,
// [0, -1, 0] a ground pound, [1, 0, 0] a shell). All over after BREAK_TIME: remove the model.
export const BREAK_TIME = 0.7, LUMPS = 6;
const GRAV = 24, X = V3(), A = V3();
// a lump: an uneven six-sided stub, a little narrower at one end. Three sit high and three low, turned half a step, so some fly to every side
function lumps(s, look) {
  const R = rng(look * 31 + 9), list = [];
  for (let i = 0; i < LUMPS; i++) {
    const high = i % 2, a = i / LUMPS * TAU + (R() - 0.5) * 0.4, c = V3(Math.sin(a) * 0.27, high ? 0.7 : 0.3, Math.cos(a) * 0.27), size = 0.27 + R() * 0.05, tall = 0.19 + R() * 0.03, tone = i % 3, lean = R() * TAU;
    const ring = (y, k) => Array.from({ length: 6 }, (_, n) => { const b = n / 6 * TAU + lean, d = size * k * (n % 2 ? 0.86 : 1.06); return V3(Math.cos(b) * d * 1.15, y + (n % 3 - 1) * 0.02, Math.sin(b) * d * 0.9).add(c); }), lo = ring(-tall, 1), hi = ring(tall, 0.8);
    for (let n = 0; n < 6; n++) { const m = (n + 1) % 6, q = [lo[n], lo[m], hi[m], hi[n]], out = V3().add(q[0]).add(q[1]).sub(c).sub(c).setY(0); s.face(q, out, cell.face(tone), FULL, undefined, i); }
    for (const [pts, y] of [[lo, -1], [hi, 1]]) s.face(pts, V3(0, y, 0), cell.bed(tone), pts.map(() => [0.5, 0.5]), undefined, i);
    list.push({ c, way: V3(Math.sin(a), 0, Math.cos(a)), out: 2.6 + R() * 0.9, up: (high ? 7.4 : 5.2) + R() * 0.9, axis: V3(Math.cos(a), (R() - 0.5) * 0.7, -Math.sin(a)).normalize(), spin: 9 + R() * 5, late: R() * 0.06 });
  }
  return list;
}
const bursts = []; // worked out once for each look; `burst(look)` early, and nothing has to be worked out while Lad plays
export const burst = (look) => { if (!bursts[look]) { const s = new Soup(), list = lumps(s, look); bursts[look] = { list, soup: s, id: s.id, p0: Float32Array.from(s.p), n0: Float32Array.from(s.n) }; } return bursts[look]; };
export function breakPose(g, u, { dir = [0, 1, 0] } = {}) {
  const mesh = g.getObjectByName('pieces'), D = mesh?.userData.pieces; if (!D) return; const { list, id, p0, n0 } = D, P = mesh.geometry.attributes.position, N = mesh.geometry.attributes.normal, d = V3(...dir).normalize().applyAxisAngle(V3(0, 1, 0), -mesh.parent.rotation.y), t = Math.max(0, u);
  const wide = d.y < -0.5 ? 1.35 : 1, T = list.map((q) => { const gone = BREAK_TIME - 0.3 + q.late;
    return { s: 1 - sstep(gone, gone + 0.24, u), q: new THREE.Quaternion().setFromAxisAngle(q.axis, q.spin * t), o: V3(q.c.x + (q.way.x * q.out * wide + d.x * 3.2) * t, q.c.y + (q.up + d.y * 0.9) * t - GRAV / 2 * t * t, q.c.z + (q.way.z * q.out * wide + d.z * 3.2) * t) }; });
  for (let i = 0; i < id.length; i++) { const k = T[id[i]]; A.fromArray(p0, i * 3).sub(list[id[i]].c).multiplyScalar(k.s).applyQuaternion(k.q).add(k.o); P.setXYZ(i, A.x, A.y, A.z); X.fromArray(n0, i * 3).applyQuaternion(k.q); N.setXYZ(i, X.x, X.y, X.z); }
  P.needsUpdate = N.needsUpdate = true; mesh.geometry.boundingBox = mesh.geometry.boundingSphere = null; // the lumps roam: measured again when asked
}
// A bonk by a small Lad: the block hops and drops back. u = seconds since the bonk, 0.24 s long.
export function bumpPose(g, u) { const b = g.getObjectByName('body'), k = clamp(u / 0.24); b.position.y = Math.sin(k * Math.PI) * 0.26; b.scale.set(1 + Math.sin(k * TAU) * 0.03, 1 - Math.sin(k * TAU) * 0.05, 1 + Math.sin(k * TAU) * 0.03); }

// ------------------------------------------------------------------ the piece
const LOOP = 1.8, HIT = 0.4;
const places = (opts) => { const { wall = [1, 1], seed } = opts, [nx, ny] = wall, o = []; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) o.push([V3(i - (nx - 1) / 2, j, 0), nx * ny > 1 ? seedAt(i, j) + (seed || 0) : seed || 0, opts.next || []]); return o; };
function build(opts = {}) {
  const g = new THREE.Group(), body = new THREE.Group(), s = new Soup(); body.name = 'body'; g.add(body); body.position.y = opts.lift || 0;
  if (opts.state === 'broken') { const D = burst((opts.seed || 0) % LOOKS), m = Soup.prototype.mesh.call(D.soup, mat(opts)); m.name = 'pieces'; m.frustumCulled = false; m.userData.pieces = D; body.rotation.y = Math.floor((opts.seed || 0) / LOOKS) * Math.PI / 2; body.add(m); breakPose(g, 0.18, opts); return g; }
  for (const [at, seed, next] of places(opts)) whole(s, seed, at, next); body.add(s.mesh(mat(opts))); return g;
}
const SH = shadesOf(BODY);
export default {
  id: 'brick_block', label: 'Brick', family: 'Contraptions', size: [1, 1, 1], build,
  animate(g, t, opts = {}) { if (opts.state === 'broken') breakPose(g, (((t % LOOP) + LOOP) % LOOP) - HIT, opts); },
  variants: [{ label: 'Whole', opts: {} }, { label: 'Wall, 6 x 4', opts: { wall: [6, 4] } }, { label: 'Floating row of 5', opts: { wall: [5, 1], lift: 3 } }, { label: 'Broken', opts: { state: 'broken' } }],
  hitbox: (opts = {}) => (opts.state === 'broken' ? [] : [{ type: 'box', size: [...(opts.wall || [1, 1]), 1], pos: [0, opts.lift || 0, 0], note: 'solid until it breaks' }]),
  palette: [{ key: 'color', label: 'Bricks', design: '#' + BODY.toString(16), shades: SH.slice(1).map((c) => '#' + c.toString(16).padStart(6, '0')) }, { key: 'mortar', label: 'Mortar', design: '#' + MORTAR.toString(16), shades: [] }],
  blurb: 'One metre of brick wall. Each is a block of its own, and pops into a few lumps when it breaks.',
  notes: 'A plain brick block: three courses of long and short terracotta bricks in three close tones, with dark mortar set back between them as in Build 42. Every brick is whole and plain. When it breaks, a few plain lumps pop out and are gone in under a second.',
};
