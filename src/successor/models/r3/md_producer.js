import { Model, M, THREE, V3, TAU, mix, clamp, sstep, lathe, tube, picture, tint, smooth } from '../worldkit.js';
import { plank, wood, iron, PINE } from './_scenery_craft.js';
// One family: a flat ring, a plank bench with the finished goods and one progress bar, and behind it one big thing that makes them.
// The game drives it with setStock(group, stock, progress, pop). Nodes: 'item0'..'item11' (goods on the bench), 'next' (the one being made), 'fill' (progress bar, scale.x 0..1).
const WOOD = PINE, LID = 0xa35f34, STONE = 0x98a0bd, STRAW = 0xf8c65a, IRON = 0x5a6683, SOIL = 0x8a5634, LEAF = 0x48ba42; // main colours; every other shade comes from these or from the product colour
const PRODUCT = { bush: 0xe8264f, hive: 0xffb00a, mine: 0x1a7cf0, crate: 0x3a7bea }, NAMED = { berry: 0xe8264f, honey: 0xffb00a, gem: 0x1a7cf0, grape: 0x9a63e0 };
const LOOKS = Object.keys(PRODUCT), DARK = 0xb5846a, CZ = -0.42; // DARK: tone of the frame timber; CZ: where the centrepiece stands
const setup = (o = {}) => { const look = LOOKS.includes(o.look) ? o.look : 'bush', cap = clamp(Math.round(o.cap ?? 6), 1, 12); return { look, cap, stock: clamp(Math.round(o.stock ?? Math.ceil(cap / 2)), 0, cap), progress: clamp(o.progress ?? 0.55), pc: new THREE.Color(o.color ? NAMED[o.color] ?? o.color : PRODUCT[look]).getHex() }; };

// ------------------------------------------------------------------ surfaces
// Only the straw is painted: one coil of rope with a few long strands and one slanting binding. Everything else that is not wood is a plain colour.
const straw = () => picture('md_producer_straw', 128, 64, (g, w, h) => {
  const q = g.createLinearGradient(0, 0, 0, h); for (const [t, c] of [[0, '#d99a60'], [0.2, '#ffffff'], [0.6, '#fff4e2'], [1, '#b97a4c']]) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(150,84,34,0.42)'; g.lineWidth = 5; g.beginPath(); g.moveTo(w * 0.4, h + 4); g.quadraticCurveTo(w * 0.44, h * 0.45, w * 0.6, -4); g.stroke();
});
const PLAIN = () => M(0xffffff, { side: THREE.DoubleSide, rim: 0.12 }), SHINY = (pc, look) => (look === 'crate' ? M(0xffffff, { rim: 0.12 }) : M(0xffffff, { kind: 'gloss', reflect: 0.02, emissive: pc, glow: 0.12 }));
const add = (m, g, c, o = {}) => m.add(g, PLAIN(), { tone: c, ...o });
const soup = (P, C) => { const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(P, 3)); g.setAttribute('uv', new F(new Float32Array(P.length / 3 * 2), 2)); if (C) g.setAttribute('color', new F(C, 3)); g.computeVertexNormals(); return g; };
// give a geometry its colour: fn(triangle's middle, corner) -> colour
const dye = (g0, fn) => { const g = g0.index ? g0.toNonIndexed() : g0, p = g.attributes.position, C = [], v = V3(), c = V3(); for (let i = 0; i < p.count; i += 3) { c.set(0, 0, 0); for (let j = 0; j < 3; j++) c.add(v.fromBufferAttribute(p, i + j)); c.divideScalar(3); for (let j = 0; j < 3; j++) new THREE.Color(fn(c, v.fromBufferAttribute(p, i + j))).toArray(C, C.length); } g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g; };
const join = (...l) => { const o = {}; for (const k of ['position', 'normal', 'color']) o[k] = l.flatMap((g) => [...g.attributes[k].array]); const g = soup(o.position, o.color); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.normal, 3)); return g; };
// Turned shape from rows [radius, y], bottom to top, smooth or faceted. uv(row, seg, u, v) is optional; tip moves the last row aside.
function turned(rows, seg, { flat = false, turn = 0, tip = [0, 0], uv = null } = {}) {
  const P = [], N = [], T = [], pt = (r, i) => { const a = (i + turn) / seg * TAU, k = r === rows.length - 1 ? 1 : 0; return [Math.sin(a) * rows[r][0] + tip[0] * k, rows[r][1], Math.cos(a) * rows[r][0] + tip[1] * k]; };
  const nr = (r, i) => { const a = (i + turn) / seg * TAU, A = rows[Math.max(0, r - 1)], B = rows[Math.min(rows.length - 1, r + 1)]; return V3(Math.sin(a) * (B[1] - A[1]), A[0] - B[0], Math.cos(a) * (B[1] - A[1])).normalize().toArray(); };
  for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < seg; i++) { const q = [[r, i, 0, 0], [r, i + 1, 1, 0], [r + 1, i + 1, 1, 1], [r + 1, i, 0, 1]];
    for (const k of [[0, 1, 2], [0, 2, 3]]) { if (rows[r][0] < 1e-4 && k[1] === 1) continue; if (rows[r + 1][0] < 1e-4 && k[1] === 2) continue; for (const j of k) { const [a, b, u, v] = q[j]; P.push(...pt(a, b)); N.push(...nr(a, b)); T.push(...(uv ? uv(r, i, u, v) : [0, 0])); } } }
  const g = soup(P); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); if (!flat) g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return g;
}
// Solid cut out by planes [direction, distance, flag]: every face as a polygon
function hull(planes) {
  const L = planes.map(([n, d, cut]) => ({ n: V3(...n).normalize(), d, cut })), out = [];
  for (const f of L) { const a = Math.abs(f.n.y) > 0.9 ? V3(1, 0, 0) : V3(0, 1, 0), x = a.clone().cross(f.n).normalize(), y = f.n.clone().cross(x), o = f.n.clone().multiplyScalar(f.d); let q = [[-3, -3], [3, -3], [3, 3], [-3, 3]].map(([u, v]) => o.clone().addScaledVector(x, u).addScaledVector(y, v));
    for (const h of L) if (h !== f) { const r = []; q.forEach((p, i) => { const w = q[(i + 1) % q.length], s = p.dot(h.n) - h.d, t = w.dot(h.n) - h.d; if (s <= 0) r.push(p); if (s * t < 0) r.push(p.clone().lerp(w, s / (s - t))); }); q = r; if (q.length < 3) break; }
    q = q.filter((p, i) => p.distanceTo(q[(i + 1) % q.length]) > 0.012); if (q.length > 2) out.push({ ...f, q }); }
  return out;
}

// ------------------------------------------------------------------ the goods, about 28 cm, standing on y = 0
// A crystal: six flat sides and a point. Each side has one blue of its own, so it stays blue in the shade.
const crystal = (w, h, pc, { turn = 0, tip = [0, 0], foot = 0.8, neck = 0.72 } = {}) => { const S = [0, -0.1, 0.07, -0.05, -0.13, 0.03].map((l) => tint(pc, l, 0.05, l < 0 ? 0.012 : -0.012)); let n = 0; const g = turned([[w * foot, 0], [w, h * neck], [0, h]], 6, { flat: true, turn, tip }); return dye(g, () => { const t = Math.floor(n++ / 3), i = t < 12 ? t >> 1 : t - 12; return t < 12 ? S[i] : tint(S[i], 0.07); }); };
function goodsGeo(look, pc) {
  if (look === 'bush') { const b = dye(turned([[0, 0], [0.05, 0.01], [0.1, 0.085], [0.137, 0.185], [0.112, 0.255], [0.05, 0.275]], 10), (c, v) => tint(pc, mix(-0.08, 0.03, v.y / 0.27), 0, mix(-0.02, 0, v.y / 0.27))), P = [];
    for (let i = 0; i < 5; i++) { const s = (d, r, y) => { const a = (i + d) / 5 * TAU; return [Math.sin(a) * r, y, Math.cos(a) * r]; }, O = [0, 0.302, 0], L = s(-0.5, 0.062, 0.287), R = s(0.5, 0.062, 0.287), K = s(0, 0.118, 0.276), tip = s(0, 0.158, 0.215); P.push(...O, ...L, ...K, ...O, ...K, ...R, ...L, ...tip, ...K, ...K, ...tip, ...R); }
    return join(b, dye(soup(P), () => LEAF)); }
  if (look === 'hive') return join(dye(turned([[0.095, 0], [0.142, 0.05], [0.145, 0.13], [0.1, 0.205]], 12), (c, v) => tint(pc, v.y < 0.04 ? -0.08 : 0, 0, v.y < 0.04 ? -0.02 : 0)), dye(lathe([[0.118, 0.195], [0.118, 0.245], [0.1, 0.262], [0, 0.262]], { seg: 12, fillet: 0, cos: 0.75 }), () => LID));
  if (look === 'mine') return crystal(0.14, 0.33, pc, { turn: 0.5, foot: 0.86, neck: 0.62 });
  const box = (w, h, d, b, c) => dye(plank(h, w, d, { bevel: b }).translate(0, h / 2, 0), (q) => (q.y > h - 0.01 ? tint(c, 0.05) : c)); return join(box(0.26, 0.23, 0.26, 0.016, 0xe8b878), box(0.075, 0.242, 0.284, 0.006, pc));
}

// ------------------------------------------------------------------ shared base
const PITCH = 0.35, TOP = 0.46, ROW = [1.3, 0.98], GAUGE_Y = 0.29;
const rowsOf = (cap) => (cap > 6 ? [Math.ceil(cap / 2), Math.floor(cap / 2)] : [cap]);
const benchOf = (cap) => { const two = cap > 6, w = Math.max(1.15, rowsOf(cap)[0] * PITCH + 0.06); return { w, d: two ? 0.7 : 0.4, z: two ? 1.14 : 1.27, bar: w - 0.34 }; }; // as long as its goods need: a covered bench is a full one
export const slotOf = (i, cap) => { const r = rowsOf(cap), back = i >= r[0], n = r[back ? 1 : 0], k = back ? i - r[0] : i, z = r.length > 1 ? ROW[back ? 1 : 0] : 1.27; return [(k - ((back ? r[0] : n) - 1) / 2) * PITCH, TOP, z]; };
function base(m, cap, pc) {
  add(m, lathe([[1.9, 0], [1.88, 0.03], [1.74, 0.03], [1.72, 0]], { seg: 40, fillet: 0, cos: 0.9 }), pc, { ao: false });
  const W = wood(WOOD), { w, d, z, bar } = benchOf(cap), n = d > 0.5 ? 2 : 1;
  for (const x of [-1, 1]) m.add(plank(TOP - 0.06, d - 0.1, 0.12, { seed: 4 + x }), W, { p: [x * (w / 2 - 0.13), (TOP - 0.06) / 2, z], r: [0, Math.PI / 2, 0], tone: DARK });
  for (let i = 0; i < n; i++) m.add(plank(w, d / n, 0.08, { axis: 'x', seed: 3 + i, col: i * 2 }), W, { p: [0, TOP - 0.04, z + (n > 1 ? (0.5 - i) * d / 2 : 0)], r: [-Math.PI / 2, 0, 0] });
  // progress: a dark board under the front edge and one matt bar that grows along it
  const f = z + d / 2 - 0.07; add(m, new THREE.BoxGeometry(bar + 0.06, 0.17, 0.05), 0x5c3a34, { p: [0, GAUGE_Y, f - 0.025], ao: false });
  m.add(new THREE.BoxGeometry(bar, 0.11, 0.05).translate(bar / 2, 0, 0), M(pc, { glow: 0.3, rim: 0 }), { in: m.node('fill', [-bar / 2, GAUGE_Y, f]), ao: false, shadow: false });
}

// ------------------------------------------------------------------ centrepieces
const BH = 0.8, PH = 0.339, LIFT = 0.36, HT = 0.42; // press: height of its bed, height of a pressed parcel, travel of the plate. HT: top of the hive's stand
const LOOK = {
  bush(m, pc) { // a berry bush in a planter of four boards
    const W = wood(WOOD), H = 0.44, X = 0.78, Z = 0.62;
    for (const s of [-1, 1]) { m.add(plank(X * 2, H, 0.1, { axis: 'x', seed: 2 + s, col: 1 + s }), W, { p: [0, H / 2, CZ + s * (Z - 0.05)] }); m.add(plank(Z * 2 - 0.2, H - 0.04, 0.1, { axis: 'x', seed: 6 + s, col: 0 }), W, { p: [s * (X - 0.09), H / 2 - 0.02, CZ], r: [0, Math.PI / 2, 0], tone: DARK }); }
    add(m, new THREE.PlaneGeometry(X * 2 - 0.2, Z * 2 - 0.1).rotateX(-Math.PI / 2), SOIL, { p: [0, H - 0.09, CZ] });
    const c = m.node('crown', [0, H - 0.1, CZ]);
    for (const D of DOMES) { const [x, z, R, h] = D; add(m, leaves(D), 0xffffff, { in: c, ao: false }); add(m, turned([[R * 0.6, 0.02], [R * 0.88, h * 0.3], [R * 0.86, h * 0.5], [R * 0.62, h * 0.76], [0, h * 0.92]], 8), DEEP, { in: c, p: [x, 0, z], ao: false }); } // the dark inside of the bush
    const g = goodsGeo('bush', pc); for (const [l, a, k, s] of BERRIES) m.add(g, SHINY(pc), { in: c, ...hang(l, a, k, s), s, ao: false });
  },
  hive(m) { // a straw skep on a plank stand
    const W = wood(WOOD), z0 = CZ, n = 5, h = 0.3, A = M(0xffffff, { tex: straw(), side: THREE.DoubleSide, rim: 0.12 }), R = (t) => 0.8 * Math.pow(1 - Math.pow(t, 2.4), 0.5);
    for (const x of [-0.6, 0.6]) m.add(plank(HT - 0.08, 1.2, 0.14, { seed: 3 + x }), W, { p: [x, (HT - 0.08) / 2, z0], r: [0, Math.PI / 2, 0], tone: DARK });
    for (const s of [-1, 1]) m.add(plank(1.8, 0.8, 0.1, { axis: 'x', seed: 2 + s, col: 1 + s }), W, { p: [0, HT - 0.05, z0 + s * 0.4 + 0.06], r: [-Math.PI / 2, 0, 0] });
    const rows = [[R(0) - 0.02, 0]]; for (let i = 0; i < n; i++) { const r = R((i + 0.5) / n), e = i === n - 1 ? 0 : R((i + 1) / n) - 0.03; rows.push([r + 0.035, (i + 0.3) * h], [mix(r, e, e ? 0.3 : 0.24) + 0.045, (i + 0.72) * h], [e, (i + 1) * h]); }
    const V = [0, 0.3, 0.72, 1]; m.add(turned(rows, 16, { uv: (r, i, u, v) => [(i % 2 + u) / 2, r === n * 3 - 1 ? 0.6 : V[r % 3 + v]] }), A, { p: [0, HT, z0], tone: STRAW });
    // door: a dark arch in one round of straw
    const d = 0.2, arch = [[-d, 0], [-d, 0.16], [-0.13, 0.31], [0, 0.37], [0.13, 0.31], [d, 0.16], [d, 0]], zf = 0.84, P = []; for (let i = 1; i < 6; i++) for (const k of [0, i + 1, i]) P.push(arch[k][0], arch[k][1], zf); add(m, soup(P), 0x5a2a18, { p: [0, HT, z0], ao: false });
    add(m, tube(arch.map(([x, y]) => [x * 1.12, y * 1.08, zf - 0.02]), 0.065, 0.07, { seg: 6, rings: 10, caps: false, up: V3(0, 0, 1) }), tint(STRAW, 0.04), { p: [0, HT, z0], ao: false });
    const b = m.node('bee0'), YB = 0xffc21c, BK = 0x3a2434; add(m, dye(turned([[0, -0.18], [0.085, -0.145], [0.135, -0.04], [0.135, 0.06], [0.1, 0.13], [0, 0.18]], 8), (c) => (c.y > 0.12 || (c.y > -0.05 && c.y < 0.06) ? BK : YB)), 0xffffff, { in: b, r: [Math.PI / 2, 0, 0], ao: false });
    for (const s of [-1, 1]) add(m, turned([[0, 0], [0.08, 0.12], [0.085, 0.2], [0, 0.27]], 6), 0xffffff, { in: b, ao: false, p: [s * 0.04, 0.1, 0.02], r: [-0.35, 0, -s * 0.75], s: [1, 1, 0.25] });
  },
  mine(m, pc) { // big crystals growing out of a boulder
    const up = new THREE.Color(tint(STONE, 0.08)), side = new THREE.Color(tint(STONE, -0.06, 0.02)), edge = new THREE.Color(tint(STONE, 0.16, 0.05));
    const rock = (planes, pos) => { const P = [], C = [], put = (v, c) => { P.push(...v.toArray()); c.toArray(C, C.length); }; for (const f of hull(planes)) { if (f.n.y < -0.9) continue; const c = V3(); f.q.forEach((v) => c.add(v)); c.divideScalar(f.q.length); const k = side.clone().lerp(up, sstep(0.2, 0.9, f.n.y)), E = k.clone().lerp(edge, 0.5), inset = f.q.map((v) => v.clone().lerp(c, Math.min(0.4, 0.03 / v.distanceTo(c))));
        f.q.forEach((v, i) => { const j = (i + 1) % f.q.length, w = f.q[j]; for (const [x, col] of [[v, E], [w, E], [inset[j], E], [v, E], [inset[j], E], [inset[i], E]]) put(x, col); if (i > 0 && j > 0) for (const x of [inset[0], inset[i], inset[j]]) put(x, k); }); }
      add(m, soup(P, C), 0xffffff, { p: pos }); };
    rock([[[0.05, 1, 0.12], 0.62], [[-0.6, 0.8, 0.2], 0.78], [[0.7, 0.75, 0.1], 0.82], [[-0.4, 0.45, 1], 0.72], [[0.45, 0.35, 1], 0.74], [[-1, 0.3, 0.1], 0.94], [[1, 0.25, 0.25], 0.94], [[0.6, 0.4, -1], 0.76], [[-0.5, 0.4, -1], 0.78], [[0, -1, 0], 0]], [0, 0, CZ]);
    for (const [x, y, z, h, w, rz, rx, tw] of CRYSTALS) m.add(crystal(w, h, pc, { turn: tw, tip: [w * 0.2, w * 0.1] }), SHINY(pc), { p: [x, y, CZ + z], r: [rx, 0, rz], ao: false });
  },
  crate(m, pc) { // a screw press: two posts, a beam, a screw and a plate that comes down on the parcel
    const W = wood(WOOD), z = CZ;
    for (const s of [-1, 1]) { m.add(plank(1.86, 0.36, 0.2, { seed: 12 + s }), W, { p: [s * 0.76, 0.93, z], r: [0, Math.PI / 2, 0], tone: DARK });
      for (let i = 0; i < 3; i++) m.add(plank(BH - 0.1, 0.44, 0.08, { seed: i + 4 + s, col: i }), W, { p: [(i - 1) * 0.44, (BH - 0.1) / 2, z + s * 0.46] }); m.add(plank(1.5, 0.54, 0.12, { axis: 'x', seed: 5 + s, col: 1 + s }), W, { p: [0, BH - 0.06, z + s * 0.27], r: [-Math.PI / 2, 0, 0] });
      m.add(plank(BH - 0.1, 0.86, 0.08, { seed: 9 }), W, { p: [s * 0.62, (BH - 0.1) / 2, z], r: [0, Math.PI / 2, 0], tone: DARK }); }
    m.add(plank(1.9, 0.3, 0.42, { axis: 'x', seed: 7 }), W, { p: [0, 1.95, z], tone: DARK });
    const pl = m.node('plate', [0, 1.5, z]); m.add(plank(0.96, 0.7, 0.14, { axis: 'x', seed: 4 }), W, { in: pl, p: [0, 0.07, 0], r: [-Math.PI / 2, 0, 0], tone: DARK });
    const s = m.node('screw', [0, 1.6, z]), T = [[0.085, -0.02]]; for (let i = 0; i < 5; i++) T.push([0.085, 0.05 + i * 0.15], [0.12, 0.11 + i * 0.15], [0.085, 0.17 + i * 0.15]); m.add(lathe([...T, [0.085, 1.02], [0, 1.02]], { seg: 10, fillet: 0, cos: 0.8 }), iron(IRON), { in: s, ao: false });
    add(m, plank(1.15, 0.13, 0.13, { axis: 'x', bevel: 0.03 }), pc, { in: s, p: [0, 0.92, 0], ao: false });
  },
};
// The bush is three rounded masses of big leaves, in metres from the soil up: [x, z, radius, height, rows of leaves [start 0..1 down the dome, how many, length, turn]].
const DOMES = [[0.04, -0.14, 0.76, 1.6, [[0.42, 6, 0.8, 0.5], [0.2, 5, 0.76], [0, 5, 0.6, 0.5]]], [-0.7, 0.2, 0.52, 0.8, [[0.26, 5, 0.66], [0, 5, 0.62, 0.5]]], [0.7, 0.2, 0.54, 1.0, [[0.28, 5, 0.74, 0.5], [0, 5, 0.7]]]];
const DEEP = 0x1f7a40, RAMP = [tint(LEAF, -0.12, 0, 0.03), LEAF, tint(LEAF, 0.12, 0.06, -0.035)].map((c) => new THREE.Color(c)), PROF = [[0, 1], [0.32, 0.975], [0.6, 0.88], [0.83, 0.69], [0.97, 0.42], [1, 0.06]];
const sunny = (k) => { const q = clamp(k) * 1.999, i = q | 0; return RAMP[i].clone().lerp(RAMP[i + 1], q - i); };
// point on a dome: s = 0 at the top, 1 at the ground; beyond 1 it runs straight on. Gives [radius, height, slope of the outward normal].
function onDome([, , R, h], s) {
  const L = [0]; for (let i = 1; i < PROF.length; i++) L.push(L[i - 1] + Math.hypot((PROF[i][0] - PROF[i - 1][0]) * R, (PROF[i][1] - PROF[i - 1][1]) * h)); const d = s * L.at(-1); let i = 0; while (i < L.length - 2 && d > L[i + 1]) i++;
  const t = (d - L[i]) / (L[i + 1] - L[i]), A = PROF[i], B = PROF[i + 1]; return [mix(A[0], B[0], t) * R, mix(A[1], B[1], t) * h, Math.atan2((B[0] - A[0]) * R, (A[1] - B[1]) * h), L.at(-1)];
}
function leaves(dome) {
  const [x, z, , , rows] = dome, len = onDome(dome, 0)[3], P = [], C = [], dark = new THREE.Color(DEEP), buried = (p) => DOMES.some((o) => o[0] !== x && ((p[0] - o[0]) ** 2 + (p[2] - o[1]) ** 2) / (o[2] * 1.06) ** 2 + (Math.max(0, p[1]) / o[3]) ** 2 < 1);
  for (const [u0, n, long, turn = 0] of rows) for (let i = 0; i < n; i++) { const a0 = (i + turn) / n * TAU, W = TAU / n * 0.62, steps = u0 ? [0, 0.62, 1] : [0, 0.38, 0.74, 1], tone = sunny((onDome(dome, u0 + long * 0.45 / len)[1] + 0.02) / 1.4), grid = [];
    for (const t of steps) for (let q = 0; q < 5; q++) { const s = q / 2 - 1, down = t * (1 - 0.38 * s * s), fan = mix(0.86, 1.04, sstep(0, 0.4, t)) - 0.22 * sstep(0.65, 1, t), [r, y] = onDome(dome, u0 + down * long / len), out = r * (u0 ? mix(0.9, 1, sstep(0, 0.4, t)) : 1) * (1.03 + 0.1 * (1 - s * s) * Math.sin(Math.PI * (0.15 + t * 0.75)) + 0.05 * t), a = a0 + s * W * fan;
      grid.push({ p: [x + Math.sin(a) * out, y, z + Math.cos(a) * out], c: tone.clone().lerp(dark, u0 ? 0.45 * (1 - sstep(0, 0.7, t)) : 0).toArray() }); }
    if (grid.every((v) => buried(v.p))) continue;
    for (let j = 0; j < steps.length - 1; j++) for (let q = 0; q < 4; q++) { const A = j * 5 + q; for (const tri of [[A, A + 5, A + 1], [A + 1, A + 5, A + 6]]) { if (!u0 && j === 0 && tri[1] === A + 5 && tri[2] === A + 1) continue; for (const k of tri) { P.push(...grid[k].p); C.push(...grid[k].c); } } } }
  return smooth(soup(P, C), 0.35);
}
// where a berry of size s hangs: dome l, turn a, k of the way down; it leans out with the leaves and sits a little in them
function hang(l, a, k, s = 1) { const D = DOMES[l], [r, y, up] = onDome(D, k), lean = 0.12 + 0.4 * (1 - up / 1.6), n = [Math.sin(a) * Math.cos(up), Math.sin(up), Math.cos(a) * Math.cos(up)], g = r * 1.035 + 0.01, b = 0.15 * s; return { p: [D[0] + Math.sin(a) * g + n[0] * 0.02 - Math.sin(a) * Math.sin(lean) * b, y + n[1] * 0.05 - Math.cos(lean) * b, D[1] + Math.cos(a) * g + n[2] * 0.02 - Math.cos(a) * Math.sin(lean) * b], r: [lean, a, 0] }; }
const BERRIES = [[0, 0.55, 0.4, 1.5], [0, -0.6, 0.34, 1.5], [1, 0.1, 0.42, 1.5], [2, 0.75, 0.46, 1.5], [0, 2.6, 0.42, 1.5], [0, -2.3, 0.38, 1.5]], NEXTB = [0, -0.05, 0.56];
const CRYSTALS = [[0.04, 0.3, -0.12, 1.65, 0.31, 0.04, -0.05, 0.2], [-0.4, 0.3, 0.02, 1.12, 0.23, 0.42, 0.05, 0.6], [0.46, 0.3, 0, 0.98, 0.21, -0.5, 0.08, 0.1], [-0.08, 0.3, -0.42, 0.8, 0.19, 0.1, -0.45, 0.5]]; // x, y, z, height, half width, leans, turn

// ------------------------------------------------------------------ what the game drives
// Where the item being made is at progress q (0..1): it grows on the bush, beside the hive's door, on the boulder, or is pressed. s size, y its extra height.
const press = (q) => LIFT * (1 - sstep(0.25, 0.62, q) + sstep(0.7, 0.88, q)); // how far the plate is above a pressed parcel
function making(look, q) {
  if (look === 'bush') { const s = Math.max(0.001, sstep(0, 1, q) * 1.5), { p, r } = hang(...NEXTB, s); return { p: [p[0], 0.34 + p[1], CZ + p[2]], r: r[0], s }; }
  if (look === 'hive') return { p: [0.56, HT, CZ + 0.66], r: 0, s: sstep(0, 0.9, q) * 1.3 };
  if (look === 'mine') return { p: [0.02, 0.5, CZ + 0.42], r: 0.25, s: sstep(0, 1, q) * 1.6 };
  return { p: [0, BH, CZ], r: 0, s: 1.4 * mix(0.3, 1, sstep(0, 0.22, q)), y: q < 0.62 ? Math.min(1.3, (PH + press(q)) / PH) : 1 }; // a loose parcel stands higher, and the plate squeezes it to size
}
function show(g, stock, progress, pop = 1) {
  const { cap, look } = g.userData.producer, n = clamp(Math.round(stock), 0, cap), full = n >= cap, q = full ? 1 : clamp(progress);
  for (let i = 0; i < 12; i++) { const it = g.getObjectByName('item' + i); if (!it) continue; const [x, y, z] = slotOf(i, cap), last = i === n - 1 && pop < 1; it.visible = i < n; it.position.set(x, y, z); it.rotation.set(0, [0.2, -0.35, 0.1, 0.4, -0.15, 0.3][i % 6] * (look === 'crate' ? 0.15 : 1), 0); it.scale.setScalar(1);
    if (last) { const a = making(look, 1), u = clamp(pop / 0.55), e = clamp((pop - 0.55) / 0.45), b = e > 0 ? Math.exp(-5 * e) * Math.cos(e * 15) : 0; it.position.set(mix(a.p[0], x, u), mix(a.p[1], y, u) + 1.7 * u * (1 - u), mix(a.p[2], z, u)); it.rotation.x = a.r * (1 - u) + (u < 1 ? Math.sin(u * Math.PI) * 0.7 : 0); it.scale.set(1 + 0.26 * b, 1 - 0.3 * b, 1 + 0.26 * b); if (u < 1) it.scale.setScalar(mix(a.s, 1, u)); } }
  const nx = g.getObjectByName('next'), k = making(look, q); nx.visible = !full && q > 0.02; nx.position.set(...k.p); nx.rotation.set(k.r, 0, 0); nx.scale.set(1, k.y ?? 1, 1).multiplyScalar(Math.max(0.001, k.s));
  if (look === 'crate') { const l = full ? LIFT : press(q), y = BH + PH + l; g.getObjectByName('plate').position.y = y; const s = g.getObjectByName('screw'); s.position.y = y + 0.14; s.rotation.y = 0.5 - l * 13; }
  g.getObjectByName('fill').scale.x = Math.max(0.001, q);
}
// stock 0..cap, progress 0..1 of the next item. pop 0..1 plays the newest item hopping from the centrepiece to its place on the bench (about 0.6 s); leave it out for a still.
export function setStock(group, stock, progress = 0, pop = 1) { group.userData.driven = true; group.userData.progress = progress; show(group, stock, progress, pop); }

function build(opts = {}) {
  const o = setup(opts), m = new Model(); base(m, o.cap, o.pc); LOOK[o.look](m, o.pc);
  const g = m.done({ ao: 0.5 }); g.userData.producer = { look: o.look, cap: o.cap };
  // all loose goods are one instanced mesh that follows the nodes item0.. and next, so moving, scaling or hiding a node is enough
  const nodes = Array.from({ length: o.cap + 1 }, (_, i) => { const n = new THREE.Group(); n.name = i < o.cap ? 'item' + i : 'next'; n.userData.node = true; g.add(n); return n; });
  const inst = new THREE.InstancedMesh(goodsGeo(o.look, o.pc), SHINY(o.pc, o.look), nodes.length); inst.name = 'goods'; inst.castShadow = inst.receiveShadow = true; inst.frustumCulled = false; const update = inst.updateMatrixWorld;
  inst.updateMatrixWorld = function (force) { let n = 0; for (const d of nodes) if (d.visible) { d.updateMatrix(); this.setMatrixAt(n++, d.matrix); } this.count = n; this.instanceMatrix.needsUpdate = true; update.call(this, force); };
  g.add(inst); show(g, o.stock, o.progress); animate(g, 0, opts); return g;
}
// Demo loop (4.8 s): the next item is finished, hops onto the bench, waits, and is picked up again. Once the game has called setStock only the idle movement plays.
function animate(g, t, opts = {}) {
  const o = setup(opts), u = ((t % 4.8) + 4.8) % 4.8;
  if (!g.userData.driven) { if (o.stock >= o.cap) show(g, o.stock, 1); else if (u < 2.4) show(g, o.stock, mix(o.progress, 1, sstep(0.8, 2.4, u))); else { show(g, o.stock + 1, u < 4.4 ? 0 : o.progress * sstep(4.4, 4.8, u), clamp((u - 2.4) / 0.7)); if (u > 4.3) { const it = g.getObjectByName('item' + o.stock), k = (u - 4.3) / 0.5; it.position.y += 0.8 * k; it.scale.setScalar(Math.max(0.001, 1 - k * k)); } } }
  const c = g.getObjectByName('crown'); if (c) { const s = 0.012 * Math.sin(t * TAU / 2.4); c.scale.set(1 + s, 1 - s, 1 + s); }
  const b = g.getObjectByName('bee0'); if (b) { const f = (q) => V3(Math.sin(q) * 1.12, 1.5 + 0.12 * Math.sin(q * 3), CZ + Math.cos(q) * 1.12), a = (t / 4.8 + 0.12) * TAU, p = f(a), h = f(a + 0.05); b.position.copy(p); b.rotation.set(-0.15, Math.atan2(h.x - p.x, h.z - p.z), 0.12 * Math.sin(t * TAU * 5)); }
}

const box = (size, pos, note) => ({ type: 'box', size, pos, note }), cyl = (r, h, pos, note) => ({ type: 'cylinder', size: [r, h], pos, note });
export default {
  id: 'md_producer', label: 'Producer', family: 'Signs and shops', size: [3.8, 2.6, 3.8],
  build, animate,
  variants: [{ label: 'Berry bush', opts: { look: 'bush', stock: 4, progress: 0.6 } }, { label: 'Beehive', opts: { look: 'hive', stock: 3, progress: 0.45 } }, { label: 'Gem rock', opts: { look: 'mine', stock: 4, progress: 0.7 } }, { label: 'Workshop press', opts: { look: 'crate', stock: 3, progress: 0.4 } }, { label: 'Bush, empty', opts: { look: 'bush', stock: 0, progress: 0.1 } }, { label: 'Bush, full, holds 12', opts: { look: 'bush', cap: 12, stock: 12, progress: 1 } }],
  hitbox: (opts = {}) => { const { look, cap } = setup(opts), b = benchOf(cap); return [box([b.w, TOP, b.d], [0, 0, b.z], 'goods bench'),
    ...{ bush: [box([1.56, 0.44, 1.24], [0, 0, CZ], 'planter'), cyl(0.92, 0.8, [0, 0.44, CZ], 'bush'), cyl(0.62, 0.62, [0.04, 1.24, CZ - 0.1], 'top of the bush')],
      hive: [box([1.8, HT, 1.6], [0, 0, CZ + 0.06], 'stand'), cyl(0.82, 0.95, [0, HT, CZ], 'hive'), cyl(0.55, 0.5, [0, HT + 0.95, CZ], 'top of the hive')],
      mine: [box([1.8, 0.62, 1.5], [0, 0, CZ], 'boulder'), cyl(0.32, 1.2, [0.04, 0.62, CZ - 0.12], 'tall crystal')],
      crate: [box([1.72, BH, 1.08], [0, 0, CZ], 'bed'), ...[-1, 1].map((s) => box([0.2, 1, 0.36], [s * 0.76, BH, CZ], 'post')), box([1.9, 0.3, 0.42], [0, 1.8, CZ], 'beam')] }[look],
    { type: 'cylinder', size: [1.9, 2], pos: [0, 0, 0], sensor: true, note: 'step inside the ring to collect' }]; },
  blurb: 'A stand that makes berries, honey, gems or parcels by itself and lines them up on a bench until you collect them. Simpler now: one big bush, hive, crystal rock or press, a plain plank bench with well spaced goods, one progress bar and a flat ring.',
  notes: 'One family of four: a berry bush in a planter, a straw beehive, big crystals growing out of a boulder, and a screw press that squeezes parcels. The bench is as long as the goods it can hold, so when it is covered it is full, and the bar under its edge shows when the next one is due. Walk inside the ring to collect everything. The centrepiece and the bench are solid; the goods, the bee, the leaning crystals and the press handle are walk-through.',
  palette: [{ key: 'product', label: 'Product', design: '#e8264f' }, { key: 'wood', label: 'Wood', design: '#dea75f' }, { key: 'stone', label: 'Stone', design: '#98a0bd' }, { key: 'straw', label: 'Straw', design: '#f8c65a' }],
};
