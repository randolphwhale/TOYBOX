import { Model, THREE, V3, TAU, mix, ball, lathe, tube, extrude, M, paint, skinGrid, css } from '../worldkit.js';
import { crisp, lay, blend, hue } from './_gates_craft.js';
import { BOX, TOY, spot, boxSheet, toySheet, deep, skyColors, soup, block, archLine, moulding, cloudBank } from './_gates_hub_portal.js';
// Third round. A real old painted toy chest at house scale: corner posts, rails, inset boards, a mitred rim and a coffered lid lined with
// painted paper. The front is cut by one framed arch, and inside stands a tunnel of paper clouds that gets brighter the deeper you look.
const COLOR = 0x4fd36a, ACCENT = 0xffc93c, OPEN = -1.18;
const X = 1.6, Z = 1.3, POST = 0.3, RIM0 = 3.1, H = 3.3, FACE = 0.07; // half sizes, post width, rim underside, top, how far boards sit behind the posts
const DW = 1.1, SPRING = 1.5, TOP = 2.36, CASE = 0.17, SILL = 0.08, TRAY = 2.86; // doorway half width, arch, casing width, threshold, floor of the open top
const HZ = -1.38, LX = 1.68, LZ = 2.76, LH = 0.24, LT = 0.46; // lid: hinge z, half width, depth, side board height, full height

// boards: length along axis `ax`, the picture runs along the length and across the widest side
const run = (g, S, region, ax, off = 0, span = 3.3) => { g.computeBoundingBox(); const b = g.boundingBox, lo = b.min.toArray(), hi = b.max.toArray(); return lay(g, (p, n) => { const q = p.toArray(), N = n.toArray().map(Math.abs), k = N.indexOf(Math.max(...N)); if (k === ax) return spot(S, region, off + 0.3, 0.55 + 0.3 * (q[(ax + 1) % 3] - lo[(ax + 1) % 3])); const o = 3 - k - ax; let v = (hi[o] - q[o]) / (hi[o] - lo[o]); if (o === 0) v = 1 - v; return spot(S, region, off + (q[ax] - lo[ax]) / span, v); }); };
const brass = (g) => { g.computeBoundingBox(); const b = g.boundingBox; return lay(g, (p, n) => (Math.abs(n.y) > 0.8 ? spot(BOX, 'brassTop', (p.x - b.min.x) / (b.max.x - b.min.x), (p.z - b.min.z) / (b.max.z - b.min.z)) : spot(BOX, 'brass', 0.5, (b.max.y - p.y) / (b.max.y - b.min.y)))); };
const sheet = (pts, uv) => soup([pts[0], pts[1], pts[2], pts[0], pts[2], pts[3]].map((p) => V3(...p)), [uv[0], uv[1], uv[2], uv[0], uv[2], uv[3]]); // one flat four-sided face, counter-clockwise
// one side of a mitred frame lying flat: along x, outer edge at +z
const mitre = (half, w, h, b = 0.03) => { const g = extrude([[-half, -w, 0], [half, -w, 0], [half - w, 0, 0], [-half + w, 0, 0]], h, { bevel: b, bseg: 1, steps: 1 }); g.rotateX(-Math.PI / 2); g.translate(0, 0, -w); return crisp(g); };

function build({ color = COLOR, accent = ACCENT, shut = false } = {}) {
  const m = new Model(), P = M(0xffffff, { tex: boxSheet(color, accent), glow: 0.2 }), T = M(0xffffff, { tex: toySheet(), glow: 0.16 }), flat = { ao: false };
  const B = (g, o = {}) => m.add(g, o.lit ? M(0xffffff, { kind: 'glow', tex: boxSheet(color, accent), side: THREE.DoubleSide }) : P, o), Y = (g, o = {}) => m.add(g, T, o);
  // ---- body: posts, rails, inset boards
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const p = block(POST, RIM0, POST, 0.035, ['y-', 'y+']); B(run(p, BOX, sz > 0 ? 'frame' : 'frame2', 1, sx > 0 ? 0.03 : 0), { p: [sx * (X - POST / 2), RIM0 / 2, sz * (Z - POST / 2)] });
    B(brass(block(POST + 0.07, 0.34, POST + 0.07, 0.035, ['y-'])), { p: [sx * (X - POST / 2), 0.17, sz * (Z - POST / 2)] });
  }
  const sideLen = 2 * (Z - POST) + 0.04, backLen = 2 * (X - POST) + 0.04;
  for (const s of [-1, 1]) {
    B(run(block(0.22, 0.32, sideLen, 0.03, ['z-', 'z+', 'y-']), BOX, 'frame', 2, 0.2), { p: [s * (X - 0.13), 0.16, 0] });
    B(run(block(0.2, 0.3, sideLen, 0.03, ['z-', 'z+', 'y+']), BOX, 'band', 2, 0, sideLen), { p: [s * (X - 0.13), RIM0 - 0.15, 0] });
    const x = s * (X - 0.03 - FACE), z = s * (Z - POST + 0.02); // boards of the side
    B(sheet([[x, 0.3, z], [x, 0.3, -z], [x, RIM0 - 0.28, -z], [x, RIM0 - 0.28, z]], [spot(BOX, 'boards', 0, 1), spot(BOX, 'boards', 5 / 6, 1), spot(BOX, 'boards', 5 / 6, 0), spot(BOX, 'boards', 0, 0)]), flat);
    // rope handle between two wooden cleats
    for (const q of [-1, 1]) Y(run(block(0.16, 0.34, 0.2, 0.035, [s > 0 ? 'x-' : 'x+']), TOY, 'plank', 1, 0.3, 1.2), { p: [s * (X - 0.05), 2.02, q * 0.5] });
    const rope = tube([[0, 0.02, -0.5], [0.09, -0.16, -0.36], [0.12, -0.27, 0], [0.09, -0.16, 0.36], [0, 0.02, 0.5]], 0.066, 0.066, { seg: 6, rings: 8, caps: false }).toNonIndexed(), uu = []; for (let i = 0; i < 48; i++) for (const [c, d] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) uu.push(...spot(TOY, 'rope', (i % 6 + c) / 6, 0.2 + 0.26 * d)); // each length of the tube takes one twist
    rope.setAttribute('uv', new THREE.Float32BufferAttribute(uu, 2)); Y(rope, { p: [s * (X + 0.05), 2, 0], s: [s, 1, 1], ...flat });
  }
  B(run(block(backLen, 0.32, 0.22, 0.03, ['x-', 'x+', 'y-']), BOX, 'frame2', 0, 0.1), { p: [0, 0.16, -Z + 0.13] });
  B(run(block(backLen, 0.3, 0.2, 0.03, ['x-', 'x+', 'y+']), BOX, 'band', 0, 0, backLen), { p: [0, RIM0 - 0.15, -Z + 0.13] });
  { const x = X - POST + 0.02, z = -Z + 0.03 + FACE; B(sheet([[x, 0.3, z], [-x, 0.3, z], [-x, RIM0 - 0.28, z], [x, RIM0 - 0.28, z]], [spot(BOX, 'boards', 0, 1), spot(BOX, 'boards', 1, 1), spot(BOX, 'boards', 1, 0), spot(BOX, 'boards', 0, 0)]), flat); }
  // ---- front: boards cut by the arch, its casing, and the plaque over the crown
  const line = archLine(DW, SPRING, TOP), fx = X - POST + 0.02, fz = Z - 0.03 - FACE;
  const front = new THREE.ShapeGeometry(new THREE.Shape([[fx, 0], [fx, RIM0], [-fx, RIM0], [-fx, 0], ...archLine(DW + 0.06, SPRING, TOP + 0.06).reverse()].map((p) => new THREE.Vector2(...p))));
  B(lay(front, (p) => spot(BOX, 'boards', (p.x + fx) / (2 * fx), (RIM0 - p.y) / RIM0)), { ...flat, p: [0, 0, fz] });
  const c = 0.03, out = Z + 0.05; B(moulding(line, [[0, fz - 0.24], [0, out - c], [c, out], [CASE - c, out], [CASE, out - c], [CASE, fz - 0.01]], (s, a, l, j) => spot(BOX, 'trim', l / 6.2, j === 0 ? 0.9 : mix(0.98, 0, a))), { p: [0, 0, 0] });
  const pl = extrude([[-0.66, -0.3, 0.07], [0.66, -0.3, 0.07], [0.66, 0.3, 0.07], [-0.66, 0.3, 0.07]], 0.16, { bevel: 0.03, bseg: 1, steps: 1 }); B(lay(crisp(pl), (p) => spot(BOX, 'trim2', (p.x + 0.7) / 3, (0.3 - p.y) / 0.6)), { p: [0, 2.76, Z + 0.02] });
  B(lay(new THREE.PlaneGeometry(1.12, 0.5), (p) => spot(BOX, 'plate', p.x / 1.12 + 0.5, 0.5 - p.y / 0.5)), { ...flat, p: [0, 2.76, Z + 0.104] });
  // ---- rim: four mitred boards and brass corners
  for (let i = 0; i < 4; i++) { const long = i % 2 === 0, half = long ? X + 0.09 : Z + 0.09, off = long ? Z + 0.09 : X + 0.09; B(run(mitre(half, 0.36, H - RIM0), BOX, i % 3 ? 'trim' : 'trim2', 0, 0), { p: [Math.sin(i * Math.PI / 2) * off, (H + RIM0) / 2, Math.cos(i * Math.PI / 2) * off], r: [0, i * Math.PI / 2, 0] }); }
  if (!shut) for (const sx of [-1, 1]) for (const sz of [-1, 1]) if (sz > 0) B(brass(block(0.34, 0.28, 0.34, 0.04)), { p: [sx * (X - 0.03), H - 0.1, sz * (Z - 0.03)] });
  // ---- lid
  const lid = m.node('lid', [0, H, HZ], m.root, [shut ? 0 : OPEN, 0, 0]), L = { in: lid }, wood = 0.2;
  for (let i = 0; i < 4; i++) { const long = i % 2 === 0, half = long ? LX : LZ / 2, off = long ? LZ / 2 : LX; B(run(mitre(half, wood, LH, 0.03), BOX, 'frame', 0, 0.02 * i), { ...L, p: [Math.sin(i * Math.PI / 2) * off, LH / 2 + 0.005, LZ / 2 + Math.cos(i * Math.PI / 2) * off], r: [0, i * Math.PI / 2, 0] }); }
  { // coffered top: four sloping boards up to a flat field
    const a = LX - 0.07, b0 = 0.07, b1 = LZ - 0.07, y0 = LH - 0.01, s = 0.42, y1 = LT, q = [[-a, y0, b1], [a, y0, b1], [a, y0, b0], [-a, y0, b0]], t = [[-a + s, y1, b1 - s], [a - s, y1, b1 - s], [a - s, y1, b0 + s], [-a + s, y1, b0 + s]];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, e = i % 2 ? 0.14 : 0.13; B(sheet([q[i], q[j], t[j], t[i]], [spot(BOX, 'trim2', 0, 1), spot(BOX, 'trim2', 1, 1), spot(BOX, 'trim2', 1 - e, 0), spot(BOX, 'trim2', e, 0)]), { ...L, ...flat }); }
    B(sheet(t, [spot(BOX, 'lidtop', 0, 1), spot(BOX, 'lidtop', 1, 1), spot(BOX, 'lidtop', 1, 0), spot(BOX, 'lidtop', 0, 0)]), { ...L, ...flat });
    const x = LX - wood + 0.02, z0 = wood - 0.02, z1 = LZ - wood + 0.02, y = 0.16; // paper lining, set back inside the frame
    B(sheet([[-x, y, z0], [x, y, z0], [x, y, z1], [-x, y, z1]], [spot(BOX, 'lining', 0, 1), spot(BOX, 'lining', 1, 1), spot(BOX, 'lining', 1, 0), spot(BOX, 'lining', 0, 0)]), shut ? { ...L, ...flat } : { ...L, ...flat, lit: 1 });
  }
  for (const s of [-1, 1]) {
    B(brass(block(0.36, LH + 0.05, 0.36, 0.04)), { ...L, p: [s * (LX - 0.14), LH / 2 + 0.005, LZ - 0.14] }); // corners of the lid
    const k = cylX(0.075, 0.42); B(lay(k, (p) => spot(BOX, 'brass', 0.5, 0.5 - p.y / 0.15)), { p: [s * 0.9, H, HZ - 0.03] });
    B(brass(block(0.28, 0.62, 0.06, 0.02, ['z+'])), { p: [s * 0.9, H - 0.34, HZ - 0.03] }); B(brass(block(0.28, LH + 0.02, 0.06, 0.02, ['z+'])), { ...L, p: [s * 0.9, LH / 2, -0.03] });
  }
  if (shut) { boardedDoor(B, Y); return splay(m.done({ ao: 0.28 })); }
  // ---- inside: warm light in the open top, and the paper tunnel behind the doorway
  const K = skyColors(color), lightMat = M(0xffffff, { kind: 'glow', tex: boxSheet(color, accent), side: THREE.DoubleSide }), G = (g, o = {}) => m.add(lay(g, () => spot(BOX, 'white', 0.5, 0.5)), lightMat, { ...flat, shadow: false, ...o });
  const wellX = X - 0.24, wellZ = Z - 0.24, amber = 0xf6a03c, glowTop = 0xfff0b4;
  { const q = [[-wellX, wellZ], [wellX, wellZ], [wellX, -wellZ], [-wellX, -wellZ]]; const C0 = V3(0, TRAY, 0); q.forEach((a, i) => { const b = q[(i + 1) % 4]; const s = soup([V3(a[0], TRAY, a[1]), V3(b[0], TRAY, b[1]), C0]); G(hue(s, (p) => (p.x || p.z ? 0xffc45c : glowTop))); G(hue(sheet([[a[0], TRAY, a[1]], [a[0], H - 0.03, a[1]], [b[0], H - 0.03, b[1]], [b[0], TRAY, b[1]]], [[0, 0], [0, 0], [0, 0], [0, 0]]), (p) => (p.y > TRAY + 0.1 ? 0xb9642a : amber))); }); }
  // a small evening world: sky room, low sun at the end of the floor, four pairs of cloud banks standing one behind the other
  const sky = (y, d) => { const t = Math.max(0, Math.min(1, (y - 0.3) / 2.3)) * 3, i = Math.min(2, Math.floor(t)), s = [0xffd08a, K[3], K[2], K[1]]; return blend(blend(s[i], s[i + 1], t - i), 0xfff6cc, d == null ? 0 : Math.exp(-d * d * 1.7)); }, none = [[0, 0], [0, 0], [0, 0], [0, 0]], EX = 1.34, EY = 2.7, SUN = 1.05, BACK = -0.86;
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const y = [SILL, 0.9, 1.8, EY]; G(hue(sheet([[s * EX, y[i], 0.97], [s * EX, y[i], BACK], [s * EX, y[i + 1], BACK], [s * EX, y[i + 1], 0.97]], none), (p) => (p.z > 0 ? blend(sky(p.y), K[0], 0.75) : sky(p.y)))); }
  G(hue(sheet([[-EX, EY, 0.97], [EX, EY, 0.97], [EX, EY, BACK], [-EX, EY, BACK]], none), (p) => (p.z > 0 ? K[0] : K[1])));
  { const n = 16, R = [0, 0.35, 0.7, 1.1, 1.6, 2.4], tri = [], p = (r, k) => V3(Math.max(-EX, Math.min(EX, Math.cos(k / n * TAU) * r)), Math.max(SILL, Math.min(EY, Math.sin(k / n * TAU) * r + SUN)), BACK); for (let j = 0; j < 5; j++) for (let i = 0; i < n; i++) { const a = p(R[j], i), b = p(R[j + 1], i), c = p(R[j + 1], i + 1), d = p(R[j], i + 1); tri.push(a, b, c); if (j) tri.push(a, c, d); } G(hue(soup(tri), (q) => sky(q.y, Math.hypot(q.x, q.y - SUN)))); }
  [[1.0, 0.5, K[1], K[2]], [0.5, 0, K[2], K[3]], [0, -0.45, K[3], K[4]], [-0.45, BACK, K[4], 0xffeab0]].forEach(([z0, z1, a, b]) => G(hue(sheet([[-EX, SILL, z0], [EX, SILL, z0], [EX, SILL, z1], [-EX, SILL, z1]], none), (p) => (p.z > z1 + 0.01 ? a : b))));
  [[0.72, 1.75, 0.92, [10, 7, 9, 6, 8]], [0.3, 1.5, 0.72, [8, 10, 6, 9, 7]], [-0.12, 1.2, 0.55, [10, 7, 9, 6]], [-0.55, 0.92, 0.4, [8, 10, 7, 6]]].forEach(([z, h, foot, puffs], i) => { for (const s of [-1, 1]) G(cloudBank(s, z + s * 0.05, h * (s > 0 ? 1 : 0.9), foot, s > 0 ? puffs : [...puffs].reverse().map((x, j) => x + (j % 2)), blend(K[i + 2] ?? 0xfff3c4, 0xffffff, 0.45), blend(K[i + 1], 0xffffff, 0.06), K[i])); });
  Y(run(block(2 * DW + 0.02, SILL + 0.012, 0.44, 0.02, ['y-']), TOY, 'plank', 0), { p: [0, (SILL + 0.012) / 2, Z - 0.16] }); // threshold
  const sw = m.node('swirl', [0, SUN, -0.82]), s2 = m.node('swirl2', [0, 1.45, -0.3]);
  const rays = paint('hub_portal:rays', 256, 256, 0, (g) => { g.translate(128, 128); for (let i = 0; i < 9; i++) { g.rotate(TAU / 9); const w = i % 3 ? 0.13 : 0.19, R = i % 3 ? 112 : 126; g.filter = 'blur(3px)'; const q = g.createRadialGradient(0, 0, 0, 0, 0, R); q.addColorStop(0, css(0xfffbe6, 0.55)); q.addColorStop(0.45, css(0xfff3c4, 0.3)); q.addColorStop(1, css(0xfff3c4, 0)); g.fillStyle = q; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(-w) * R, Math.sin(-w) * R); g.lineTo(Math.cos(w) * R, Math.sin(w) * R); g.fill(); } }, { repeat: false });
  m.add(new THREE.CircleGeometry(0.95, 14), M(0xffffff, { kind: 'glow', opacity: 0.79, tex: rays }), { ...flat, in: sw, shadow: false }); // soft light turning slowly behind the clouds
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.3, r = 0.62, k = [0.1, 0.065, 0.085, 0.06, 0.075][i], t = []; for (let j = 0; j < 8; j++) { const q = (u) => V3(Math.sin(u / 8 * TAU) * (u % 2 ? k * 0.4 : k), Math.cos(u / 8 * TAU) * (u % 2 ? k * 0.4 : k), 0); t.push(V3(), q(j + 1), q(j)); } G(hue(soup(t), () => 0xfffbe0), { in: s2, p: [Math.cos(a) * r, Math.sin(a) * r, 0] }); }
  // ---- light rising from the top
  const bm = m.node('beam', [0, H - 0.06, 0]), beam = skinGrid(16, 1, (u, v) => { const a = u * TAU, s = Math.sin(a), k = Math.cos(a), r = 1 / Math.pow(Math.abs(s) ** 5 + Math.abs(k) ** 5, 0.2), w = mix(1, 1.12, v); return V3(s * r * wellX * w, v * 1.5, k * r * (wellZ - 0.1) * w * (1 - 0.35 * v) - 0.2 * v); }, { uvm: false });
  m.add(beam, M(0xffffff, { kind: 'glow', side: THREE.DoubleSide, opacity: 0.75, tex: paint('hub_portal:beam', 8, 128, 0, (g, w, h) => { const q = g.createLinearGradient(0, h, 0, 0); q.addColorStop(0, css(0xfff0a8, 0.26)); q.addColorStop(0.35, css(0xfff0a8, 0.12)); q.addColorStop(1, css(0xfff0a8, 0)); g.fillStyle = q; g.fillRect(0, 0, w, h); }, { repeat: false }) }), { in: bm, ...flat, shadow: false });
  toys(Y);
  for (const s of [-1, 1]) B(lay(tube([[0, 0, 0], [0, -2.45, 0.02]], 0.045, 0.045, { seg: 6, rings: 1 }), (p, n) => spot(BOX, 'brass', 0.5, 0.35 - n.x * 0.3)), { ...L, p: [s * 1.25, 0.2, 1.75], r: [-OPEN - 0.42, 0, 0], ...flat }); // stays that hold the lid up; their feet stay inside the box
  // ---- half-round rug
  const rug = new THREE.Shape(Array.from({ length: 15 }, (_, i) => { const a = i / 14 * Math.PI; return new THREE.Vector2(Math.cos(a) * 1.2, -Math.sin(a) * 1.05); }).reverse()), rg = new THREE.ExtrudeGeometry(rug, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelOffset: -0.015, bevelSegments: 1 }); rg.rotateX(-Math.PI / 2);
  B(lay(rg, (p) => spot(BOX, 'rug', p.x / 2.4 + 0.5, p.z / 1.05)), { ...flat, p: [0, 0.004, Z + 0.1] });
  return splay(m.done({ ao: 0.28 }));
}
// the chest stands a little narrower at the foot than at the rim
function splay(root) { for (const c of root.children) if (c.isMesh) { const p = c.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), z = p.getZ(i), k = y < 0.06 && z > Z + 0.08 ? 1 : mix(0.935, 1, Math.min(1, Math.max(0, y) / RIM0)); p.setX(i, p.getX(i) * k); p.setZ(i, z * (k < 1 ? mix(k, 1, 0.3) : 1)); } p.needsUpdate = true; } return root; }
const cylX = (r, l) => { const g = lathe([[0, -l / 2], [r, -l / 2], [r, l / 2], [0, l / 2]], { seg: 6, fillet: 0 }); g.rotateZ(Math.PI / 2); return g; };

// Three well-made toys look over the rim: a panelled ball, a ring stacker and a building block.
function toys(Y) {
  const b = ball(0.52, 18, 7); Y(lay(b, (p) => { const a = Math.atan2(p.x, p.z) / TAU + 0.5; return spot(TOY, 'ball', a, 0.5 - Math.asin(Math.max(-1, Math.min(1, p.y / 0.52))) / Math.PI); }), { p: [-0.68, TRAY + 0.5, 0.18], r: [0.35, 0.5, -0.4], ao: false });
  const st = { p: [0.72, TRAY + 0.02, 0.05], r: [0.08, 0, -0.16], ao: false };
  [[0, 0.46], [1, 0.38], [2, 0.3]].forEach(([i, r]) => Y(lay(lathe([[r - 0.1, 0], [r - 0.01, 0.05], [r, 0.14], [r - 0.09, 0.235], [r * 0.4, 0.24]], { seg: 12, fillet: 0, cos: -1 }), (p) => spot(TOY, 'ring', (i + 0.5) / 4, 1 - p.y / 0.24)), { ...st, p: [st.p[0] + 0.04 * i, st.p[1] + i * 0.235, st.p[2]] }));
  Y(lay(ball(0.17, 9, 5), (p) => spot(TOY, 'ring', 3.5 / 4, 0.5 - p.y / 0.34)), { ...st, p: [st.p[0] + 0.13, st.p[1] + 0.83, st.p[2] + 0.05] });
  Y(lay(block(0.52, 0.52, 0.52, 0.04), (p, n) => { const N = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)], k = N.indexOf(Math.max(...N)), q = [[p.z, p.y], [p.x, p.z], [p.x, p.y]][k]; return spot(TOY, 'block', q[0] / 0.52 + 0.5, 0.5 - q[1] / 0.52); }), { p: [0.02, TRAY + 0.42, -0.5], r: [0.3, 0.5, 0.35], ao: false });
}
// No level inside yet: the doorway is filled with plain boards and two planks are nailed across the casing.
function boardedDoor(B, Y) {
  const line = archLine(DW + 0.02, SPRING, TOP + 0.02), g = new THREE.ShapeGeometry(new THREE.Shape(line.map((p) => new THREE.Vector2(...p))));
  Y(lay(g, (p) => spot(TOY, 'honey', p.x / 2.24 + 0.5, (TOP - p.y) / TOP)), { ao: false, p: [0, 0, Z - 0.12] });
  for (const [y, r, k] of [[0.82, 0.07, 'plank'], [1.62, -0.09, 'plank2']]) { Y(run(block(2.62, 0.34, 0.12, 0.03), TOY, k, 0, 0, 2.7), { p: [0, y, Z + 0.1], r: [0, 0, r] });
    for (const s of [-1, 1]) Y(lay(ball(0.055, 8, 5, 1, 1, 0.6), (p) => spot(TOY, 'brass', 0.5, 0.4 - p.y * 5)), { p: [s * 1.17 * Math.cos(r), y + s * 1.17 * Math.sin(r), Z + 0.165], ao: false }); }
}

export default {
  id: 'hub_portal', label: 'Toy Box Portal', family: 'Level flow', size: [3.2, H, 2.6], build,
  animate(g, t, opts = {}) {
    if (opts.shut) return; const n = (k) => g.getObjectByName(k), l = n('lid'), a = n('swirl'), b = n('swirl2'), c = n('beam');
    if (l) l.rotation.x = OPEN + Math.sin(t * TAU / 4) * 0.03; if (a) a.rotation.z = -t * TAU / 32; if (b) b.rotation.z = t * TAU / 24;
    if (c) { const k = Math.sin(t * TAU / 4 + 0.8); c.scale.set(1 + k * 0.02, 1 + k * 0.08, 1 + k * 0.02); }
  },
  variants: [{ label: 'Green', opts: {} }, { label: 'Sky', opts: { color: 0x3f9bf0 } }, { label: 'Orange', opts: { color: 0xff8f3a } }, { label: 'Shut (no level inside yet)', opts: { shut: true } }],
  palette: [{ key: 'color', label: 'Box', design: '#4fd36a' }, { key: 'accent', label: 'Trim', design: '#ffc93c' }],
  hitbox: (opts = {}) => opts.shut ? [
    { type: 'box', size: [3.24, H, 2.7], pos: [0, 0, 0.02], note: 'box with its shut door' }, { type: 'box', size: [2 * LX, LT, LZ], pos: [0, H, 0], note: 'shut lid, stand on it' },
  ] : [
    { type: 'box', size: [2.08, 0.09, 2.6], pos: [0, 0, 0], note: 'floor' },
    ...[-1, 1].map((s) => ({ type: 'box', size: [0.6, H, 2.68], pos: [s * 1.34, 0, 0], note: 'side wall' })),
    { type: 'box', size: [2.08, TOP, 0.64], pos: [0, 0, -0.98], note: 'back wall; the painted world stands in front of it' },
    { type: 'box', size: [2.08, TRAY - TOP, 2.68], pos: [0, TOP, 0], note: 'over the doorway, floor of the open top' },
    { type: 'box', size: [2.08, H - TRAY, 0.4], pos: [0, TRAY, Z - 0.14], note: 'front of the rim, stand on it' },
    { type: 'box', size: [2, 0.8, 1.1], pos: [0, TRAY, -0.05], note: 'toys' },
    { type: 'box', size: [2 * LX, LT, LZ], pos: [0, H - Math.sin(OPEN) * LZ / 2, HZ + Math.cos(OPEN) * LZ / 2], rot: [OPEN, 0, 0], note: 'open lid' },
  ],
  notes: 'A big old painted toy chest: boards between corner posts, brass corners, rope handles, and a lid lined with a painted evening sky. Through the framed arch you see the same sky as a little paper world, with banks of cloud and a low glowing sun to walk toward. The box takes the colour of the level inside it, and a box with no level yet is shut with two planks nailed across its door.',
};
