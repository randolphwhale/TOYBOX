import { Model, THREE, V3, TAU, mix, ball, lathe, tube, extrude, M, paint, css } from '../worldkit.js';
import { crisp, lay, hue } from './_gates_craft.js';
import { BOX, TOY, SUN_V, spot, boxSheet, toySheet, soup, block, archLine, moulding, cloudCut, arcBar } from './_gates_hub_portal.js';
// Third round, second pass. A real old painted toy chest at house scale: corner posts, rails, inset boards, a mitred rim and a coffered lid lined
// with painted paper. The front is cut by one framed arch; inside is a small evening world with round clouds and a low sun that draws stars in.
const COLOR = 0x4fd36a, OPEN = -1.18, CYCLE = 5;
const X = 1.6, Z = 1.3, POST = 0.3, RIM0 = 3.1, H = 3.3, FACE = 0.07; // half sizes, post width, rim underside, top, how far boards sit behind the posts
const DW = 1.1, SPRING = 1.36, TOP = 2.38, CASE = 0.17, SILL = 0.23, TRAY = 2.86; // doorway half width, arch, casing width, threshold, floor of the open top
const HZ = -1.38, LX = 1.68, LZ = 2.76, LH = 0.24, LT = 0.46, WOOD = 0.27, STAY = 0.92; // lid: hinge z, half width, depth, side board height, full height, frame width; stay radius round the hinge
const SUN = 1.08, BACK = -0.86, EX = 1.34, EY = 2.7; // the little world: sun height, back wall, half width, ceiling
const reddish = (c) => { const h = new THREE.Color(c).getHSL({}).h; return h < 0.1 || h > 0.93; };
export const trimFor = (color) => (reddish(color) ? 0xffdc84 : 0xffc22e); // red and orange boxes need a paler trim to stand off the paint

// boards: length along axis `ax`, the picture runs along the length and across the widest side
const run = (g, S, region, ax, off = 0, span = 3.3) => { g.computeBoundingBox(); const b = g.boundingBox, lo = b.min.toArray(), hi = b.max.toArray(); return lay(g, (p, n) => { const q = p.toArray(), N = n.toArray().map(Math.abs), k = N.indexOf(Math.max(...N)); if (k === ax) return spot(S, region, off + 0.3, 0.55 + 0.3 * (q[(ax + 1) % 3] - lo[(ax + 1) % 3])); const o = 3 - k - ax; let v = (hi[o] - q[o]) / (hi[o] - lo[o]); if (o === 0) v = 1 - v; return spot(S, region, off + (q[ax] - lo[ax]) / span, v); }); };
const brass = (g) => { g.computeBoundingBox(); const b = g.boundingBox; return lay(g, (p, n) => (Math.abs(n.y) > 0.8 ? spot(BOX, 'brassTop', (p.x - b.min.x) / (b.max.x - b.min.x), (p.z - b.min.z) / (b.max.z - b.min.z)) : spot(BOX, 'brass', 0.5, (b.max.y - p.y) / (b.max.y - b.min.y)))); };
const sheet = (pts, uv) => soup([pts[0], pts[1], pts[2], pts[0], pts[2], pts[3]].map((p) => V3(...p)), [uv[0], uv[1], uv[2], uv[0], uv[2], uv[3]]); // one flat four-sided face, counter-clockwise
// keep only the triangles a player can see: fn(normal, middle)
const only = (g, fn) => { if (g.index) g = g.toNonIndexed(); const p = g.attributes.position, o = { position: [], normal: [], uv: [] }, l = [V3(), V3(), V3()]; for (let i = 0; i < p.count; i += 3) { l.forEach((q, j) => q.fromBufferAttribute(p, i + j)); const n = l[1].clone().sub(l[0]).cross(l[2].clone().sub(l[0])); if (n.lengthSq() < 1e-14 || !fn(n.normalize(), l[0].clone().add(l[1]).add(l[2]).divideScalar(3))) continue; for (const [k, a] of Object.entries(o)) a.push(...g.attributes[k].array.slice(i * g.attributes[k].itemSize, (i + 3) * g.attributes[k].itemSize)); } const r = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(o)) r.setAttribute(k, new THREE.Float32BufferAttribute(a, k === 'uv' ? 2 : 3)); return r; };
// one side of a mitred frame lying flat: along x, outer edge at +z
const mitre = (half, w, h, b = 0.03) => { const g = extrude([[-half, -w, 0], [half, -w, 0], [half - w, 0, 0], [-half + w, 0, 0]], h, { bevel: b, bseg: 1, steps: 1 }); g.rotateX(-Math.PI / 2); g.translate(0, 0, -w); return crisp(only(g, (n) => Math.abs(n.x) < 0.7 || Math.abs(n.y) > 0.1)); }; // the cut ends are never seen

function build({ color = COLOR, accent = trimFor(color), shut = false } = {}) {
  const m = new Model(), P = M(0xffffff, { tex: boxSheet(color, accent), glow: 0.22 }), T = M(0xffffff, { tex: toySheet(), glow: 0.2 }), LIT = M(0xffffff, { kind: 'glow', tex: toySheet(), side: THREE.DoubleSide }), flat = { ao: false };
  const B = (g, o = {}) => m.add(g, P, o), Y = (g, o = {}) => m.add(g, T, o), G = (g, o = {}) => m.add(g, LIT, { ...flat, shadow: false, ...o });
  const quad = (pts, S, r, a0 = 0, b0 = 0, a1 = 1, b1 = 1) => sheet(pts, [spot(S, r, a0, b1), spot(S, r, a1, b1), spot(S, r, a1, b0), spot(S, r, a0, b0)]); // bottom left, bottom right, top right, top left
  // ---- body: posts, rails, inset boards
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    B(run(block(POST, RIM0, POST, 0.035, ['y-', 'y+']), BOX, sz > 0 ? 'frame' : 'frame2', 1, sx > 0 ? 0.04 : 0), { p: [sx * (X - POST / 2), RIM0 / 2, sz * (Z - POST / 2)] });
    B(brass(block(POST + 0.07, 0.34, POST + 0.07, 0.035, ['y-'])), { p: [sx * (X - POST / 2), 0.17, sz * (Z - POST / 2)] });
  }
  const sideLen = 2 * (Z - POST) + 0.04, backLen = 2 * (X - POST) + 0.04;
  for (const s of [-1, 1]) {
    const x = s * (X - 0.03 - FACE), z = s * (Z - POST + 0.02), inner = s > 0 ? 'x-' : 'x+';
    B(run(block(0.22, 0.32, sideLen, 0.03, ['z-', 'z+', 'y-', inner]), BOX, 'frame', 2, 0.1), { p: [s * (X - 0.13), 0.16, 0] });
    B(run(block(0.2, 0.22, sideLen, 0.03, ['z-', 'z+', 'y+', inner]), BOX, 'frame2', 2, 0.2), { p: [s * (X - 0.13), RIM0 - 0.11, 0] });
    B(quad([[x, 0.3, z], [x, 0.3, -z], [x, RIM0 - 0.2, -z], [x, RIM0 - 0.2, z]], BOX, 'boards', 0, 0, 5 / 6), flat);
    // rope handle between two wooden cleats
    for (const q of [-1, 1]) Y(run(block(0.16, 0.34, 0.2, 0.035, [inner]), TOY, 'plank', 1, 0.3, 1.2), { p: [s * (X - 0.05), 2.02, q * 0.5] });
    const rope = tube([[0, 0.02, -0.5], [0.09, -0.16, -0.36], [0.12, -0.27, 0], [0.09, -0.16, 0.36], [0, 0.02, 0.5]], 0.07, 0.07, { seg: 5, rings: 6, caps: false }).toNonIndexed(), uu = []; for (let i = 0; i < 30; i++) for (const [c, d] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) uu.push(...spot(TOY, 'rope', (i % 5 + c) / 5, 0.2 + 15 / 57 * d)); // each length of the tube takes one twist
    rope.setAttribute('uv', new THREE.Float32BufferAttribute(uu, 2)); Y(rope, { p: [s * (X + 0.05), 2, 0], s: [s, 1, 1], ...flat });
  }
  B(run(block(backLen, 0.32, 0.22, 0.03, ['x-', 'x+', 'y-', 'z+']), BOX, 'frame2', 0, 0.1), { p: [0, 0.16, -Z + 0.13] });
  B(run(block(backLen, 0.22, 0.2, 0.03, ['x-', 'x+', 'y+', 'z+']), BOX, 'frame', 0, 0.05), { p: [0, RIM0 - 0.11, -Z + 0.13] });
  { const x = X - POST + 0.02, z = -Z + 0.03 + FACE; B(quad([[x, 0.3, z], [-x, 0.3, z], [-x, RIM0 - 0.2, z], [x, RIM0 - 0.2, z]], BOX, 'boards'), flat); }
  // ---- front: boards cut by the arch, its casing, and the plaque over the crown
  const line = archLine(DW, SPRING, TOP), fx = X - POST + 0.02, fz = Z - 0.03 - FACE;
  const front = new THREE.ShapeGeometry(new THREE.Shape([[fx, 0], [fx, RIM0], [-fx, RIM0], [-fx, 0], ...archLine(DW + 0.06, SPRING, TOP + 0.06).reverse()].map((p) => new THREE.Vector2(...p))));
  B(lay(front, (p) => spot(BOX, 'boards', (p.x + fx) / (2 * fx), (RIM0 - p.y) / RIM0)), { ...flat, p: [0, 0, fz] });
  const c = 0.03, out = Z + 0.05; B(moulding(line, [[0, fz - 0.24], [0, out - c], [c, out], [CASE - c, out], [CASE, out - c], [CASE, fz - 0.01]], (s, a, l, j) => spot(BOX, 'trim', l / 6.2, j === 0 ? 0.9 : mix(0.98, 0, a))));
  const pl = extrude([[-0.66, -0.27, 0.07], [0.66, -0.27, 0.07], [0.66, 0.27, 0.07], [-0.66, 0.27, 0.07]], 0.16, { bevel: 0.03, bseg: 1, steps: 1 }); B(lay(crisp(pl), (p) => spot(BOX, 'trim2', (p.x + 0.7) / 3, (0.27 - p.y) / 0.54)), { p: [0, 2.8, Z + 0.02] });
  B(lay(new THREE.PlaneGeometry(1.12, 0.44), (p) => spot(BOX, 'plate', p.x / 1.12 + 0.5, 0.5 - p.y / 0.44)), { ...flat, p: [0, 2.8, Z + 0.104] });
  // ---- rim: four mitred boards, brass on the two front corners
  for (let i = 0; i < 4; i++) { const long = i % 2 === 0, half = long ? X + 0.09 : Z + 0.09, off = long ? Z + 0.09 : X + 0.09; B(run(mitre(half, 0.4, H - RIM0), BOX, i % 3 ? 'trim' : 'trim2', 0, 0), { p: [Math.sin(i * Math.PI / 2) * off, (H + RIM0) / 2, Math.cos(i * Math.PI / 2) * off], r: [0, i * Math.PI / 2, 0] }); }
  if (!shut) for (const s of [-1, 1]) B(brass(block(0.34, 0.28, 0.34, 0.04)), { p: [s * (X - 0.03), H - 0.1, Z - 0.03] });
  // ---- lid: a mitred frame, four sloping boards up to a flat field, all in the box colour
  const lid = m.node('lid', [0, H, HZ], m.root, [shut ? 0 : OPEN, 0, 0]), L = { in: lid };
  for (let i = 0; i < 4; i++) { const long = i % 2 === 0, half = long ? LX : LZ / 2, off = long ? LZ / 2 : LX; B(run(mitre(half, WOOD, LH, 0.03), BOX, 'frame', 0, 0.02 * i), { ...L, p: [Math.sin(i * Math.PI / 2) * off, LH / 2 + 0.005, LZ / 2 + Math.cos(i * Math.PI / 2) * off], r: [0, i * Math.PI / 2, 0] }); }
  { const a = LX - 0.07, b0 = 0.07, b1 = LZ - 0.07, y0 = LH - 0.01, w = 0.3, y1 = LT, q = [[-a, y0, b1], [a, y0, b1], [a, y0, b0], [-a, y0, b0]], t = [[-a + w, y1, b1 - w], [a - w, y1, b1 - w], [a - w, y1, b0 + w], [-a + w, y1, b0 + w]];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, e = 0.1; B(sheet([q[i], q[j], t[j], t[i]], [spot(BOX, 'frame2', 0, 1), spot(BOX, 'frame2', 1, 1), spot(BOX, 'frame2', 1 - e, 0), spot(BOX, 'frame2', e, 0)]), { ...L, ...flat }); }
    B(quad(t, BOX, 'lidtop'), { ...L, ...flat });
    const x = LX - WOOD + 0.02, z0 = WOOD - 0.02, z1 = LZ - WOOD + 0.02, y = 0.16; if (!shut) G(quad([[-x, y, z0], [x, y, z0], [x, y, z1], [-x, y, z1]], TOY, 'lining'), L); // paper lining, set back inside the frame
  }
  for (const s of [-1, 1]) {
    B(brass(block(0.36, LH + 0.05, 0.36, 0.04)), { ...L, p: [s * (LX - 0.14), LH / 2 + 0.005, LZ - 0.14] }); // corners of the lid
    B(lay(cylX(0.085, 0.46), (p) => spot(BOX, 'brass', 0.5, 0.5 - p.y / 0.17)), { p: [s * 0.9, H, HZ - 0.03] });
    B(brass(block(0.34, 0.66, 0.06, 0.02, ['z+'])), { p: [s * 0.9, H - 0.36, HZ - 0.03] }); B(brass(block(0.34, LH + 0.02, 0.06, 0.02, ['z+'])), { ...L, p: [s * 0.9, LH / 2, -0.03] });
    // stay: a brass quadrant bent round the hinge. It is fixed to the lid and slides through its socket on the rim along its own curve, so nothing slips when the lid moves.
    if (!shut) { const x = s * (LX - WOOD / 2 - 0.02); B(arcBar(STAY, -0.02, -OPEN + 0.1, 0.075, 0.13), { ...L, ...flat, p: [x, 0, 0] });
      B(brass(block(0.2, 0.07, 0.34, 0.025, ['y+', s > 0 ? 'x+' : 'x-'])), { ...L, p: [x, -0.02, STAY] }); B(brass(block(0.22, 0.1, 0.32, 0.03, ['y-'])), { p: [x, H + 0.04, HZ + STAY] }); }
  }
  if (shut) { boardedDoor(B, Y); return finish(m.done({ ao: 0.28 })); }
  // ---- open top: a tray of warm light that the toys sit in
  const white = (g, fn, o) => G(hue(lay(g, () => spot(TOY, 'white', 0.5, 0.5)), fn), o), none = [[0, 0], [0, 0], [0, 0], [0, 0]];
  { const a = X - 0.305, b = Z - 0.305, q = [[-a, b], [a, b], [a, -b], [-a, -b]], C0 = V3(0, TRAY, 0); q.forEach((e, i) => { const f = q[(i + 1) % 4]; white(soup([V3(e[0], TRAY, e[1]), V3(f[0], TRAY, f[1]), C0]), (p) => (p.x || p.z ? 0xffc95e : 0xfff6c4)); white(sheet([[e[0], TRAY, e[1]], [e[0], H - 0.03, e[1]], [f[0], H - 0.03, f[1]], [f[0], TRAY, f[1]]], none), (p) => (p.y > TRAY + 0.1 ? 0xe58a32 : 0xffcf66)); }); }
  // ---- the little world behind the doorway: evening sky and sun, a path of light, and two banks of round cloud on each side
  const vy = (y) => (y - SUN) / 1.9 + (1 - SUN_V), dusk = 0xb79ae0, k = (EX * 2) / 1.9 / 2; // the sky picture is 1.9 m to a side
  G(sheet([[-EX, SILL, BACK], [EX, SILL, BACK], [EX, EY, BACK], [-EX, EY, BACK]], [[-1, SILL], [1, SILL], [1, EY], [-1, EY]].map(([x, y]) => spot(TOY, 'sky', 0.5 + x * Math.min(0.5, k), 1 - vy(y)))));
  for (const s of [-1, 1]) G(hue(sheet([[s * EX, SILL, 0.97], [s * EX, SILL, BACK], [s * EX, EY, BACK], [s * EX, EY, 0.97]], [[0, SILL], [0, SILL], [0, EY], [0, EY]].map(([x, y]) => spot(TOY, 'sky', x, 1 - vy(y)))), (p) => (p.z > 0 ? dusk : 0xffffff)));
  G(hue(sheet([[-EX, EY, 0.97], [EX, EY, 0.97], [EX, EY, BACK], [-EX, EY, BACK]], new Array(4).fill(spot(TOY, 'sky', 0, 0))), (p) => (p.z > 0 ? dusk : 0xffffff)));
  G(quad([[-EX, SILL, 0.97], [EX, SILL, 0.97], [EX, SILL, BACK], [-EX, SILL, BACK]], TOY, 'floor'));
  for (const s of [-1, 1]) for (const [x, z, k, turn, tone] of [[0.88, 0.22, 0.8, 0.45, 0xfaf0ff], [0.72, -0.55, 0.5, 0.25, 0xffffff]]) G(cloudCut(s, x, z, k * (s > 0 ? 1 : 0.92), turn, EX - 0.005, SILL, tone));
  Y(run(block(2 * DW + 0.14, SILL + 0.012, 0.4, 0.03, ['y-', 'x-', 'x+', 'z-']), TOY, 'plank', 0), { p: [0, (SILL + 0.012) / 2, Z - 0.18] }); // threshold
  // ---- what moves: a soft light round the sun, and two sets of stars that drift from the doorway into it
  const glow = m.node('sun_glow', [0, SUN, BACK + 0.03]), light = paint('hub_portal:glow', 64, 64, 0, (g, w) => { const q = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); for (const [t, a] of [[0, 1], [0.42, 0.95], [0.5, 0.6], [0.75, 0.2], [1, 0]]) q.addColorStop(t, css(0xfffae0, a)); g.fillStyle = q; g.fillRect(0, 0, w, w); }, { repeat: false });
  m.add(new THREE.CircleGeometry(0.62, 16), M(0xffffff, { kind: 'glow', opacity: 0.79, tex: light }), { ...flat, in: glow, shadow: false });
  [['stars_a', [35, 80, 118, 150]], ['stars_b', [52, 97, 136, 26]]].forEach(([name, dirs], n) => { const node = m.node(name, [0, SUN, 0]);
    dirs.forEach((deg, i) => { const a = deg / 360 * TAU, k = [0.2, 0.145, 0.18, 0.13][(i + n) % 4], t = [], q = (u) => V3(Math.sin(u / 8 * TAU) * (u % 2 ? k * 0.42 : k), Math.cos(u / 8 * TAU) * (u % 2 ? k * 0.42 : k), 0), out = (r, w) => V3(Math.cos(a) * r - Math.sin(a) * w, Math.sin(a) * r + Math.cos(a) * w, -0.01); for (let j = 0; j < 8; j++) t.push(V3(), q(j + 1), q(j));
      t.push(out(0, k * 0.3), out(0, -k * 0.3), out(k * 2.4, 0)); // a short tail pointing back the way it came
      white(soup(t), (p) => (p.z < 0 && p.length() > k * 1.5 ? 0xf6b0c8 : 0xfffbe0), { in: node, p: [Math.cos(a) * 1.2, Math.sin(a) * 1.2, 0] }); }); });
  m.node('beam', [0, H - 0.06, 0]); // empty: the old light pillar is gone, the name stays for the game
  toys(Y);
  // ---- half-round rug; its straight side runs under the threshold
  const edge = [[1.12, -0.12], ...Array.from({ length: 17 }, (_, i) => { const a = i / 16 * Math.PI; return [Math.cos(a) * 1.12, Math.sin(a) * 0.95]; }), [-1.12, -0.12]], rt = [], ry = 0.045; edge.forEach((a, i) => { const b = edge[i + 1]; if (!b) return; const p = (q, y) => V3(q[0], y, q[1]); rt.push(V3(0, ry, -0.12), p(b, ry), p(a, ry), p(a, 0), p(a, ry), p(b, ry), p(a, 0), p(b, ry), p(b, 0)); });
  const rg = soup(rt);
  B(lay(rg, (p) => spot(BOX, 'rug', p.x / 2.24 + 0.5, p.z / 0.95)), { ...flat, p: [0, 0, Z + 0.055] });
  return finish(m.done({ ao: 0.28 }));
}
// The chest stands a little narrower at the foot than at the rim. Yellow in shade turns olive, so trim and brass that face away from the front lean to orange.
const GOLD = ['trim', 'trim2', 'brass', 'brassTop'].map((k) => BOX[k]);
function finish(root) {
  root.updateMatrixWorld(true); const box = root.children.find((c) => c.isMesh).material, n = V3();
  root.traverse((c) => { if (!c.isMesh) return; const { position: p, uv, normal, color } = c.geometry.attributes;
    if (c.material === box) for (let i = 0; i < p.count; i++) { const u = uv.getX(i) * BOX.W, v = (1 - uv.getY(i)) * BOX.H; if (!GOLD.some((r) => u > r[0] && u < r[0] + r[2] && v > r[1] && v < r[1] + r[3])) continue;
      n.fromBufferAttribute(normal, i).transformDirection(c.matrixWorld); const k = Math.min(1, Math.max(0, 0.75 - n.z * 0.75 - Math.max(0, n.y) * 0.9)); color.setXYZ(i, color.getX(i) * mix(1, 1.12, k), color.getY(i) * mix(1, 0.86, k), color.getZ(i) * mix(1, 0.6, k)); }
    if (c.parent === root) for (let i = 0; i < p.count; i++) { const y = p.getY(i), z = p.getZ(i), k = y < 0.06 && z > Z + 0.05 ? 1 : mix(0.935, 1, Math.min(1, Math.max(0, y) / RIM0)); p.setX(i, p.getX(i) * k); p.setZ(i, z * (k < 1 ? mix(k, 1, 0.3) : 1)); }
  }); return root; }
const cylX = (r, l) => { const g = lathe([[0, -l / 2], [r, -l / 2], [r, l / 2], [0, l / 2]], { seg: 6, fillet: 0 }); g.rotateZ(Math.PI / 2); return g; };

// Two toys look over the rim: a panelled ball and a ring stacker on its peg.
function toys(Y) {
  const R = 0.6; Y(lay(only(ball(R, 18, 9), (n, q) => q.y > -0.26), (p) => spot(TOY, 'ball', Math.atan2(p.x, p.z) / TAU + 0.5, 0.5 - Math.asin(Math.max(-1, Math.min(1, p.y / R))) / Math.PI)), { p: [-0.6, TRAY + R - 0.06, 0.1], r: [0.35, 0.5, -0.4], ao: false });
  const st = { p: [0.7, TRAY, 0], r: [0.06, 0, -0.1], ao: false }, h = 0.25, up = (y) => [st.p[0] + 0.1 * y, st.p[1] + y, st.p[2] + 0.06 * y];
  [0.52, 0.43, 0.34].forEach((r, i) => { const w = 0.15, prof = [[r - w * 0.12, 0], [r, h * 0.5], [r - w * 0.35, h * 0.93], [r - w * 1.2, h]]; if (i === 2) prof[3] = [0.08, h * 0.9]; Y(lay(lathe(prof, { seg: i ? 18 : 16, fillet: 0, cos: -1 }), (p) => spot(TOY, 'ring', (i + 0.5) / 4, 1 - p.y / h)), { ...st, p: up(i * h) }); });
  Y(lay(lathe([[0.09, 0], [0.09, 0.25]], { seg: 8, fillet: 0 }), () => spot(TOY, 'plank', 0.5, 0.45)), { ...st, p: up(3 * h - 0.06) });
  Y(lay(ball(0.18, 11, 6), (p) => spot(TOY, 'ring', 3.5 / 4, 0.5 - p.y / 0.36)), { ...st, p: up(3 * h + 0.24) });
}
// No level inside yet: the doorway is filled with plain boards and two planks are nailed across the casing.
function boardedDoor(B, Y) {
  const line = archLine(DW + 0.02, SPRING, TOP + 0.02), g = new THREE.ShapeGeometry(new THREE.Shape(line.map((p) => new THREE.Vector2(...p))));
  Y(lay(g, (p) => spot(TOY, 'honey', p.x / 2.24 + 0.5, (TOP - p.y) / TOP)), { ao: false, p: [0, 0, Z - 0.12] });
  for (const [y, r, k] of [[0.82, 0.07, 'plank'], [1.62, -0.09, 'plank2']]) { Y(run(block(2.62, 0.34, 0.12, 0.03), TOY, k, 0, 0, 2.7), { p: [0, y, Z + 0.1], r: [0, 0, r] });
    for (const s of [-1, 1]) B(lay(ball(0.055, 8, 5, 1, 1, 0.6), (p) => spot(BOX, 'brass', 0.5, 0.4 - p.y * 5)), { p: [s * 1.17 * Math.cos(r), y + s * 1.17 * Math.sin(r), Z + 0.165], ao: false }); }
}

export default {
  id: 'hub_portal', label: 'Toy Box Portal', family: 'Level flow', size: [3.2, H, 2.6], build,
  blurb: 'A giant painted toy chest that you walk into to visit another level. The old one was a plain box with a spinning swirl; this one is built like real furniture, and through its arch you see a small evening sky with a sun that draws stars in.',
  animate(g, t, opts = {}) {
    if (opts.shut) return; const n = (k) => g.getObjectByName(k), l = n('lid'), glow = n('sun_glow'), at = (o) => (((t / CYCLE + o) % 1) + 1) % 1;
    if (l) l.rotation.x = OPEN + Math.sin(t * TAU / CYCLE) * 0.03;
    // each set starts out of sight behind the casing, is drawn into the sun and starts again; the sun swells softly as a set arrives
    [['stars_a', 0], ['stars_b', 0.5]].forEach(([k, o]) => { const s = n(k), p = at(o); if (!s) return; const q = Math.max(0.001, 1.12 * (1 - Math.pow(p, 1.4))); s.scale.setScalar(q); s.position.z = mix(BACK + 0.015, 0.84, Math.min(1, q)); });
    if (glow) { const p = (at(0) * 2) % 1; glow.scale.setScalar(1 + 0.32 * Math.pow(Math.cos(p * Math.PI), 2)); }
  },
  variants: [{ label: 'Green', opts: {} }, { label: 'Sky', opts: { color: 0x3f9bf0 } }, { label: 'Red-orange', opts: { color: 0xfb5a2c } }, { label: 'Shut (no level inside yet)', opts: { shut: true } }],
  palette: [{ key: 'color', label: 'Box', design: '#4fd36a' }, { key: 'accent', label: 'Trim', design: '#ffc22e' }],
  hitbox: (opts = {}) => opts.shut ? [
    { type: 'box', size: [3.24, H, 2.7], pos: [0, 0, 0.02], note: 'box with its shut door' }, { type: 'box', size: [2 * LX, LT, LZ], pos: [0, H, 0], note: 'shut lid, stand on it' },
  ] : [
    { type: 'box', size: [2.08, SILL + 0.01, 2.6], pos: [0, 0, 0], note: 'floor' },
    ...[-1, 1].map((s) => ({ type: 'box', size: [0.6, H, 2.68], pos: [s * 1.34, 0, 0], note: 'side wall' })),
    { type: 'box', size: [2.08, TOP, 0.64], pos: [0, 0, -0.98], note: 'back wall; the painted world stands in front of it' },
    { type: 'box', size: [2.08, TRAY - TOP, 2.68], pos: [0, TOP, 0], note: 'over the doorway, floor of the open top' },
    { type: 'box', size: [2.08, H - TRAY, 0.4], pos: [0, TRAY, Z - 0.14], note: 'front of the rim, stand on it' },
    { type: 'box', size: [2.1, 0.95, 1.15], pos: [-0.05, TRAY, 0.05], note: 'toys' },
    { type: 'box', size: [2 * LX, LT, LZ], pos: [0, H - Math.sin(OPEN) * LZ / 2, HZ + Math.cos(OPEN) * LZ / 2], rot: [OPEN, 0, 0], note: 'open lid' },
  ],
  notes: 'A big old painted toy chest: boards between corner posts, brass corners, rope handles, and a lid held up by two curved brass stays. Through the arch you see a little evening world with round clouds and a low sun, and stars drift from the doorway into the sun to say walk in. The box takes the colour of the level inside it, and a box with no level yet is shut with two planks nailed across its door.',
};
