// Round 3: the joiner's own bench. The back legs run on up as posts and carry a milk-painted matchboard under an arched crest;
// the maker's satchel stands on the top with its strap over a peg. One 512 px atlas (_f_satchel_paint.js).
// Nodes: benchBody (all of it), benchHammer (pivot = end of the handle; it RESTS at rotation.z = -0.3 and more negative lifts the head), benchLamp (flame glass).
import { Model, M, V3, lathe, extrude, tube, loft, clamp, mix, turnUV, THREE } from '../worldkit.js';
import { lay } from './_furniture_paint.js';
import { S, R, COLORS, picture, wrap, beam, hide, keep, front } from './_furniture_satchel.js';
const TOP = 1.06, PX = 1.08, ZB = -0.58, FACE = -0.56, SIDE = 0.36, REST = -0.3, Q = [S, S];
const HUB = [0.8, TOP + 0.031, 0.2]; // hammer pivot
const flat = (g, r, f) => wrap(g, (cx, cy, cz, nx, ny, nz) => [r, f || (Math.abs(nz) > 0.5 ? (x, y) => [x + 0.5, y + 0.5] : (x, y, z) => [x + z + 0.5, y + 0.5])]);
const rock = (r, sx, sy, sz) => { const g = new THREE.IcosahedronGeometry(r, 0); g.scale(sx, sy, sz); g.computeVertexNormals(); return g; };


const post = (w, h, d, rect, r) => keep(beam(w, h + 2 * r, d, rect, { r, skip: '-y+y' }), (n) => Math.abs(n.y) < 0.2).translate(0, -r, 0); // both ends are out of sight
function carcass(m, o) {
  const put = (g, p, e) => m.add(g, o.wood, { ...o.at, p, ...e });
  for (const s of [-1, 1]) {
    put(post(0.2, 0.94, 0.2, R.a, 0.02), [s * PX, 0, SIDE]); put(post(0.18, 2.16, 0.16, R.c, 0.016), [s * PX, 0, ZB]); // the back legs are the posts
    put(beam(0.09, 0.14, 0.76, R.c, { r: 0, skip: '-z+z' }), [s * PX, 0.11, -0.12]); // side stretcher, tenoned right through the front leg:
    put(beam(0.075, 0.1, 0.03, R.b, { r: 0, face: { '+z': R.end }, skip: '-z' }), [s * PX, 0.13, SIDE + 0.1]);
    put(beam(0.17, 0.165, 1.08, R.a, { r: 0.016 }), [s * 1.215, TOP - 0.165, -0.04]); // clamped ends of the top
  }
  put(beam(2.26, 0.16, 1.08, R.b, { r: 0.012, face: { '+y': R.top }, skip: '-x+x' }), [0, TOP - 0.16, -0.04]);
  put(beam(1.98, 0.11, 0.06, R.c, { r: 0, skip: '-x+x+y' }), [0, 0.795, 0.36]); put(beam(1.98, 0.12, 0.07, R.a, { r: 0, skip: '-x+x' }), [0, 0.12, 0.37]); put(beam(1.98, 0.12, 0.07, R.c, { r: 0, skip: '-x+x' }), [0, 0.12, ZB]);
  put(beam(2.02, 0.05, 0.9, R.b, { r: 0, skip: '-x+x' }), [0, 0.225, -0.11]);
  put(beam(0.7, 0.02, 0.4, R.mat, { r: 0, face: { '+y': R.mat }, skip: '-y' }), [-0.06, TOP - 0.006, 0.25]); // work mat: the free place
}
function wall(m, o) {
  m.add(beam(2.0, 1.12, 0.05, R.deep, { r: 0, face: { '+z': R.board, '-z': R.back }, skip: '-x+x+y' }), o.wood, { ...o.at, p: [0, TOP - 0.01, FACE - 0.025] });
  m.add(beam(1.98, 0.09, 0.06, R.a, { r: 0, skip: '-x+x-y-z' }), o.wood, { ...o.at, p: [0, TOP - 0.005, FACE + 0.025] }); m.add(beam(1.98, 0.13, 0.05, R.a, { r: 0, skip: '-x+x+z' }), o.wood, { ...o.at, p: [0, 1.52, FACE - 0.07] });
  const lo = 2.12, hi = (x) => 2.27 + 0.33 * Math.pow(Math.max(0, Math.cos(clamp(x, -1, 1) * Math.PI / 2)), 1.3), pts = [[-1.24, lo], [1.24, lo], [1.24, hi(1.2)]]; for (const x of [0.98, 0.74, 0.5, 0.25, 0, -0.25, -0.5, -0.74, -0.98]) pts.push([x, hi(x)]); pts.push([-1.24, hi(1.2)]);
  m.add(wrap(extrude(pts, 0.2, { bevel: 0.016, round: 0, steps: 0, bseg: 1 }), (cx, cy, cz, nx, ny) => [R.a, Math.abs(ny) > 0.8 ? (x, y, z) => [x / 2.48 + 0.5, z * 2 + 0.5] : (x, y) => [x / 2.48 + 0.5, (y - lo) / (hi(x) - lo)]]), o.wood, { ...o.at, p: [0, 0, ZB] });
  m.add(lay(lathe([[0.2, 0], [0.2, 0.028], [0.16, 0.042]], { seg: 18, fillet: 0 }).rotateX(Math.PI / 2), R.brass, Q, (x, y) => [0.5, y * 2 + 0.5]), o.metal, { ...o.at, p: [0, 2.35, ZB + 0.095], ao: false }); // sign
  m.add(lay(new THREE.CircleGeometry(0.17, 18), R.emblem, Q, (x, y) => [x / 0.34 + 0.5, y / 0.34 + 0.5]), o.wood, { ...o.at, p: [0, 2.35, ZB + 0.135], ao: false });
}
const peg = (m, o, x, y, len = 0.1, r = 0.025) => m.add(lay(lathe([[r, 0], [r, len - r], [r * 1.6, len - r], [r * 1.4, len], [0, len + r * 0.3]], { seg: 7, fillet: 0 }).rotateX(Math.PI / 2), R.brass, Q, (a, b) => [0.5, b * 6 + 0.5]), o.metal, { ...o.at, p: [x, y, FACE], ao: false });
function tools(m, o) {
  const T = { ...o.at, ao: false }, z = FACE + 0.045;
  { const p = [0.06, 1.8, z], teeth = [], n = 7, X = (q) => mix(0.13, 0.07, q), Y = (q) => mix(-0.04, -0.63, q); for (let i = 0; i < n; i++) teeth.push([X(i / n) - 0.026, Y(i / n)], [X((i + 0.9) / n), Y((i + 0.9) / n)]); // hand saw, hung by its handle
    m.add(front(wrap(extrude([[-0.13, 0.08], [-0.085, -0.63], ...teeth.reverse(), [0.12, 0.08]], 0.018, { bevel: 0, round: 0, steps: 0 }), () => [R.steel, (x, y) => [0.5 - y * 0.8, x * 2.8 + 0.5]])), o.metal, { ...T, p });
    m.add(front(wrap(extrude([[-0.135, -0.03, 0], [0.0, -0.075, 0], [0.17, 0.005, 0.02], [0.135, 0.09, 0.03], [0.15, 0.2, 0.05], [0.07, 0.275, 0.05], [-0.13, 0.265, 0.07], [-0.185, 0.12, 0.05]], 0.064, { bevel: 0.014, steps: 1, bseg: 1, holes: [[[-0.105, 0.075, 0], [-0.115, 0.17, 0], [-0.08, 0.205, 0], [0.05, 0.212, 0], [0.085, 0.17, 0], [0.06, 0.09, 0], [0, 0.06, 0]]] }), () => [R.handle, (x, y) => [x * 2 + 0.5, y * 2.4 + 0.3]])), o.metal, { ...T, p }); peg(m, o, p[0] - 0.02, p[1] + 0.186, 0.11, 0.018); }
  { const p = [0.48, 1.86, z], a = [-0.95, -0.35, 0.35, 0.95, 1.2].map((t) => [0.125 * Math.cos(t) , -0.62 - 0.125 * Math.sin(t)]); // spanner, hung by its ring
    const R1 = [[0.05, -0.1], [0.045, -0.5], ...a.slice(0, 4).map(([x, y]) => [x, y]), [0.06, -0.745], [0.052, -0.64], [0, -0.6], [-0.052, -0.64], [-0.06, -0.745], ...a.slice(0, 4).reverse().map(([x, y]) => [-x, y]), [-0.045, -0.5], [-0.05, -0.1], [-0.1, -0.055], [-0.108, 0.02], [-0.06, 0.09], [0.06, 0.09], [0.108, 0.02], [0.1, -0.055]].reverse();
    m.add(front(wrap(extrude(R1, 0.045, { bevel: 0.011, round: 0, steps: 0, bseg: 1, holes: [[[-0.05, -0.028], [-0.05, 0.028], [0, 0.056], [0.05, 0.028], [0.05, -0.028], [0, -0.056]]] }), () => [R.steel, (x, y) => [y + 0.9, x * 3.6 + 0.5]])), o.metal, { ...T, p }); peg(m, o, p[0], p[1] + 0.03, 0.1, 0.02); }
  { const x = 0.82, y = 1.62; m.add(beam(0.22, 0.055, 0.14, R.a, { r: 0, skip: '-z' }), o.wood, { ...o.at, p: [x, y, FACE + 0.07] }); // screwdriver in its little rack
    m.add(lay(lathe([[0.045, 0], [0.072, 0.06], [0.05, 0.16], [0.064, 0.24], [0, 0.275]], { seg: 7, fillet: 0 }), R.handle, Q, (X) => [0.5, X * 6 + 0.5]), o.metal, { ...T, p: [x, y + 0.055, FACE + 0.08] }); m.add(lay(lathe([[0, -0.33], [0.026, -0.27], [0.026, 0]], { seg: 6, fillet: 0 }), R.steel, Q, (X) => [0.4, X * 14 + 0.5]), o.metal, { ...T, p: [x, y, FACE + 0.08] }); }
}
function satchel(m, b, o) {
  const g = m.node('benchSatchel', [-0.6, TOP, -0.3], b, [0, 0.1, 0]), A = { in: g };
  const body = loft([[0, 0.385, 0.135, 0, 8], [0.03, 0.405, 0.15, 0, 8], [0.26, 0.42, 0.165, 0, 7], [0.552, 0.385, 0.115, 0, 7]], { seg: 20, rings: 3, capA: false });
  m.add(wrap(body, (cx, cy, cz, nx, ny) => (Math.abs(ny) > 0.9 ? [R.lining, () => [0.5, 0.5]] : Math.abs(nx) > 0.7 ? [R.gusset, (x, y, z) => [z / 0.34 + 0.5, y / 0.55]] : [R.front, (x, y) => [x / 0.84 + 0.5, y / 0.55]])), o.wood, A);
  const over = [[0.41, -0.152], [0.53, -0.138], [0.578, -0.09], [0.592, 0.01], [0.576, 0.1], [0.516, 0.163], [0.4, 0.195]], W = 0.445;
  m.add(hide([...over.map(([y, z]) => [y, z, W]), [0.19, 0.198, W * 0.975], [0.155, 0.195, W * 0.87], [0.145, 0.193, W * 0.74]], 0.03, R.flap, { cols: 2, puff: 0.012, under: true }), o.wood, A);
  for (const x of [-0.2, 0.2]) { m.add(hide([[0.5, -0.172, 0.05], [0.59, -0.105, 0.05], [0.611, 0.01, 0.05], [0.591, 0.112, 0.05], [0.524, 0.18, 0.05], [0.4, 0.217, 0.05], [0.2, 0.224, 0.05], [0.09, 0.2, 0.05], [0.055, 0.196, 0.012]], 0.028, R.strap, { cols: 1, x0: x }), o.wood, A);
    m.add(front(wrap(extrude([[-0.084, -0.068], [0.084, -0.068], [0.084, 0.068], [-0.084, 0.068]], 0.042, { bevel: 0.013, round: 0, steps: 0, bseg: 1, holes: [[[-0.046, -0.032], [-0.046, 0.032], [0.046, 0.032], [0.046, -0.032]]] }), () => [R.brass, (x, y) => [0.5, y * 7 + 0.5]])), o.metal, { ...A, p: [x, 0.255, 0.243], ao: false });
    m.add(lay(beam(0.02, 0.1, 0.014, R.brass, { r: 0, skip: '-y+y-z' }), R.brass, Q, () => [0.5, 0.8]), o.metal, { ...A, p: [x, 0.205, 0.248], ao: false }); }
  // shoulder strap over the big peg, and the studs that hold it
  const up = 0.98, band = tube([[-0.435, 0.38, -0.01], [-0.472, 0.5, -0.03], [-0.44, 0.63, -0.08], [-0.26, 0.8, -0.15], [-0.075, up - 0.05, -0.18], [0, up, -0.18], [0.075, up - 0.05, -0.18], [0.26, 0.8, -0.15], [0.44, 0.63, -0.08], [0.472, 0.5, -0.03], [0.435, 0.38, -0.01]], 0.044, 0.012, { seg: 4, rings: 10, up: V3(-1, 0.1, 0), square: 8, caps: false });
  m.add(lay(turnUV(band), R.cord, Q), o.wood, { ...A, ao: false });
  for (const s of [-1, 1]) m.add(lay(lathe([[0.05, 0], [0.04, 0.03], [0, 0.036]], { seg: 8, fillet: 0 }).rotateZ(-s * Math.PI / 2), R.brass, Q, (x, y) => [0.5, y * 9 + 0.5]), o.metal, { ...A, p: [s * 0.436, 0.4, -0.01], ao: false });
  peg(m, o, -0.62, TOP + up - 0.052, 0.2, 0.036);
}
function shelf(m, o) {
  const y = 0.275, r = 0.128, log = (x, h, a) => m.add(wrap(lathe([[0, 0], [r, 0], [r, 0.66], [0, 0.66]], { seg: 9, fillet: 0 }).rotateX(Math.PI / 2).rotateZ(a), (cx, cy, cz, nx, ny, nz) => (Math.abs(nz) > 0.7 ? [R.log, (X, Y) => [X / r / 2 + 0.5, Y / r / 2 + 0.5]] : [R.bark, (X, Y, Z) => [Z / 0.66, ((Math.atan2(cy, cx) + 3.15) / 6.3 * 3) % 0.6 + (X * -cy + Y * cx) * 12]])), o.wood, { ...o.at, p: [x, y + h, -0.31] });
  log(0.44, r, 0.3); log(0.7, r, 1.4); log(0.57, r + 0.222, 2.2);
  // open bin of finds: grey stones and one blue crystal
  const bw = 0.98, bd = 0.6, bh = 0.23, t = 0.05, x = -0.42, z = 0;
  m.add(beam(bw, bh, t, R.b, { r: 0.012, skip: '-y' }), o.wood, { ...o.at, p: [x, y, z + (bd - t) / 2] }); m.add(beam(bw, bh, t, R.b, { r: 0, skip: '-y' }), o.wood, { ...o.at, p: [x, y, z - (bd - t) / 2] }); for (const s of [-1, 1]) m.add(beam(t, bh - 0.015, bd - 2 * t, R.b, { r: 0, skip: '-y-z+z' }), o.wood, { ...o.at, p: [x + s * (bw - t) / 2, y, z] });
  m.add(lay(new THREE.PlaneGeometry(0.24, 0.055), R.mortise, Q), o.wood, { ...o.at, p: [x, y + 0.145, z + bd / 2 + 0.003], ao: false });
  for (const [a, h, c, q, sx, sy, sz, ry] of [[-0.27, 0.23, 0.05, 0.19, 1.05, 0.9, 1, 0.4], [0.28, 0.21, 0.04, 0.2, 1, 0.85, 1, 1.5], [-0.02, 0.21, -0.1, 0.17, 1.1, 0.95, 0.85, 2.2]]) m.add(wrap(keep(rock(q, sx, sy, sz), (n) => n.y > -0.4), (cx, cy, cz, nx, ny) => [R.stone, () => [0.5, ny * 0.45 + 0.5]]), o.wood, { ...o.at, p: [x + a, y + h, z + c], r: [0.3, ry, 0.2], ao: false });
  m.add(wrap(lathe([[0.085, -0.1], [0.105, 0.13], [0, 0.25]], { seg: 6, fillet: 0, cos: 0.99 }).toNonIndexed(), (cx, cy, cz, nx, ny) => [R.gem, () => [0.5, clamp(ny * 0.4 + nx * 0.4 + 0.5)]]), o.wood, { ...o.at, p: [x + 0.0, y + 0.21, z + 0.13], r: [0.12, 0.3, -0.22], ao: false });
}
function vice(m, o) { // iron front vice, a hand's breadth open: two guide bars, screw, tommy bar
  const x = 0.68, y = 0.87, add = (g, k, p, r, f) => m.add(lay(g, k, Q, f || ((X, Y) => [0.5, Y * 5 + 0.5])), o.metal, { ...o.at, p, r, ao: false }), rod = (r, l, n = 6) => lathe([[r, 0], [r, l]], { seg: n, fillet: 0 });
  m.add(wrap(extrude([[-0.27, 0.19], [-0.27, 0.06], [-0.13, -0.11], [0.13, -0.11], [0.27, 0.06], [0.27, 0.19]], 0.085, { bevel: 0.016, round: 0, steps: 0, bseg: 1 }), () => [R.iron, (X, Y) => [X + 0.5, Y * 2.6 + 0.42]]), o.metal, { ...o.at, p: [x, y, 0.592], ao: false });
  for (const s of [-0.17, 0.17]) add(rod(0.022, 0.09).rotateX(Math.PI / 2), R.steel, [x + s, y + 0.07, 0.48], undefined, (X, Y) => [0.4, Y * 18 + 0.5]);
  add(lathe([[0.066, 0], [0.056, 0.045], [0, 0.05]], { seg: 9, fillet: 0 }).rotateX(Math.PI / 2), R.steel, [x, y, 0.634], undefined, (X, Y) => [0.4, Y * 7 + 0.5]);
  const t = 1.2, L = 0.24; add(rod(0.021, L * 2).translate(0, -L, 0), R.steel, [x, y, 0.672], [0, 0, t], (X) => [0.4, 0.55 - X * 18]);
  for (const s of [-1, 1]) add(lathe([[0, -0.036], [0.034, -0.02], [0.034, 0.02], [0, 0.036]], { seg: 6, fillet: 0, cos: 0 }), R.brass, [x - s * L * Math.sin(t), y + s * L * Math.cos(t), 0.665], [0, 0, t], (X) => [0.5, 0.5 - X * 12]);
}
function lantern(m, b, o) {
  const X = PX, Z = -0.18, Y = 1.58, iron = (g, k = 4, c = 0) => lay(g, R.iron, Q, (x, y) => [0.5, (y - c) * k + 0.5]), A = { ...o.at, ao: false };
  m.add(lay(turnUV(tube([[X, 1.78, -0.52], [X, 1.97, -0.47], [X, 2.05, -0.36], [X, 2.04, Z]], 0.028, 0.028, { seg: 5, rings: 6, up: V3(1, 0, 0) })), R.iron, Q), o.metal, A);
  m.add(iron(lathe([[0, 0], [0.145, 0], [0.15, 0.035], [0.105, 0.05]], { seg: 9, fillet: 0 }), 8, 0.02), o.metal, { ...A, p: [X, Y - 0.05, Z] });
  m.add(iron(lathe([[0.1, 0], [0.19, 0], [0.185, 0.024], [0.06, 0.125], [0.05, 0.165]], { seg: 9, fillet: 0 }), 5, 0.08), o.metal, { ...A, p: [X, Y + 0.28, Z] });
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.785; m.add(keep(iron(new THREE.BoxGeometry(0.022, 0.3, 0.022), 1), (n) => Math.abs(n.y) < 0.5), o.metal, { ...A, p: [X + Math.sin(a) * 0.142, Y + 0.135, Z + Math.cos(a) * 0.142], r: [0, a, 0] }); }
  const l = m.node('benchLamp', [X, Y + 0.14, Z], b); m.add(lay(lathe([[0.08, -0.142], [0.115, -0.07], [0.115, 0.07], [0.08, 0.14]], { seg: 9, fillet: 0 }), R.glow, Q, (x, y) => [0.5, y / 0.29 + 0.5]), o.glow, { in: l, ao: false, shadow: false, tone: 0x3a3a3a });
}
export default {
  id: 'satchel_bench', label: 'Satchel Bench', family: 'Cards, arcade, stealth and crafting', size: [2.6, 2.6, 1.4],
  palette: [{ key: 'wood', label: 'Wood', design: COLORS.wood }, { key: 'board', label: 'Painted board', design: COLORS.board }, { key: 'leather', label: 'Leather', design: COLORS.leather }, { key: 'handles', label: 'Tool handles', design: COLORS.handles }],
  build(opts = {}) {
    const tex = picture(opts.colors), m = new Model(), b = m.node('benchBody'), o = { at: { in: b }, wood: M(0xffffff, { tex, glow: 0.1 }), metal: M(0xffffff, { tex, kind: 'metal', glow: 0.12, reflect: 0.3 }), glow: M(0xffffff, { tex, glow: 1 }) };
    carcass(m, o); wall(m, o); tools(m, o); satchel(m, b, o); shelf(m, o); vice(m, o); lantern(m, b, o);
    // cross-peen hammer: stands on its face, handle end on the bench
    const h = m.node('benchHammer', HUB, b, [0, -0.35, REST]), tilt = [0, 0, 0.184];
    m.add(lay(lathe([[0.03, 0], [0.042, 0.1], [0.026, 0.28], [0.03, 0.5]], { seg: 6, fillet: 0 }).rotateZ(Math.PI / 2), R.handle, Q, (x, y) => [0.5, y * 11 + 0.5]), o.metal, { in: h, r: tilt, ao: false });
    m.add(lay(lathe([[0, -0.012], [0.03, 0]], { seg: 6, fillet: 0 }).rotateZ(Math.PI / 2 ), R.handle, Q, () => [0.5, 0.4]), o.metal, { in: h, r: tilt, ao: false });
    m.add(wrap(lathe([[0, -0.135], [0.07, -0.135], [0.072, -0.085], [0.052, -0.068], [0.056, 0.06], [0.034, 0.125], [0, 0.13]], { seg: 8, fillet: 0 }), () => [R.steel, (x, y) => [y * 2 + 0.5, z01(x)]]), o.metal, { in: h, r: tilt, p: [-0.5, 0.05, 0], ao: false });
    return m.done({ ao: 0.45 });
  },
  animate(g, t, { state } = {}) {
    const l = g.getObjectByName('benchLamp'); l.scale.setScalar(1 + Math.sin(t * 3) * 0.03); if (state !== 'making') return;
    const h = g.getObjectByName('benchHammer'), b = g.getObjectByName('benchBody'), k = (t * 1.6) % 1, up = Math.sin(Math.min(1, k * 1.15) * Math.PI), hit = Math.exp(-k * 8);
    h.rotation.z = REST - Math.max(0, up) * 0.9; b.scale.set(1 + hit * 0.006, 1 - hit * 0.012, 1 + hit * 0.006);
  },
  variants: [{ label: 'Resting', opts: {} }, { label: 'Making something', opts: { state: 'making' } }],
  hitbox: [{ type: 'box', size: [2.6, TOP, 1.12], pos: [0, 0, -0.06], note: 'bench, stand on it' }, { type: 'box', size: [2.48, 1.24, 0.2], pos: [0, TOP, ZB], note: 'back board' }, { type: 'box', size: [0.9, 0.6, 0.36], pos: [-0.6, TOP, -0.29], note: 'satchel' }],
  notes: "A proper joiner's bench. The back legs run on up and hold a painted tool board under an arched sign, with a saw, a spanner and a screwdriver on it, and the leather satchel hangs there by its strap. There is a vice on the front, a lantern at the side, and a pale mat in the middle where the thing you make appears.",
};
function z01(x) { return x * 5 + 0.5; }
