import { Model, M, THREE, TAU, ball, metreUV, loft, warp, sstep, clamp, paint, wrapDraw } from '../worldkit.js';
// Meadow trees and bushes: three shapes (tiers, cloud, bell) in two kinds of leaves (hanging clumps, or smooth with a scalloped hem).
// w chose all six. Everything is in metres, crown and trunk apart, no fruit. Leaf colours all follow one leaf colour, bark another.
export const PIVOT = 1.35, LEAF = { clumps: '#66d04c', smooth: '#5fd24a' }, BARK = '#a9693f';
const C = (h) => new THREE.Color(h), same = (c) => c;
let snug = false; // trees: the dark body under the leaves reaches right up to them, so no daylight shows between (set by build())
let fine2 = 1; // 2: twice as many faces round every curve, for big trees (set by build())
let dye = same; // colour -> the maker's colour, for the model being built (set by foliage())
const leafy = () => paint('leafy2', 256, 256, 1.6, (g, w, h) => { // a few big soft leaf shapes, tone on tone
  g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 18; i++) { const x = (i % 3 + (((i / 3) | 0) % 2) * 0.5 + 0.25) * w / 3, y = (((i / 3) | 0) + 0.5) * h / 6;
    wrapDraw(g, w, h, () => { g.translate(x, y); g.fillStyle = i % 2 ? '#ffffff' : '#e6e6e6'; g.beginPath(); g.moveTo(-27, -9); g.quadraticCurveTo(0, -22, 27, -9); g.quadraticCurveTo(18, 14, 0, 21); g.quadraticCurveTo(-18, 14, -27, -9); g.fill(); }); }
});
// The same leaf shapes for trees, every one whole. The texture is laid over a mass like a round cloth from its top: straight out from the middle =
// down the side, in metres along the surface, so nothing repeats and there is no seam. Each shape is drawn bent and widened by as much as the
// cloth is gathered in there, so on the tree it has its true form. All masses gather in about the same way (GIRTHS, against the length from top
// to bottom); two cloths, for lengths near 2.2 and 3.1 m, keep the shapes about one size.
const CLOTHS = [2.2, 3.1], GIRTHS = [0, 0.1, 0.17, 0.23, 0.29, 0.33, 0.34, 0.33, 0.28, 0.23, 0.16, 0.05];
const cloth = (len) => paint('leafyCloth' + len, 1024, 1024, null, (g, w) => {
  g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, w, w);
  const round = (d) => { const x = clamp(d / len) * (GIRTHS.length - 1), i = Math.min(GIRTHS.length - 2, x | 0); return Math.max(0.02, (GIRTHS[i] + (GIRTHS[i + 1] - GIRTHS[i]) * (x - i)) * len); };
  const at = (a, d) => [w / 2 + Math.sin(a) * d / len * w * 0.49, w / 2 + Math.cos(a) * d / len * w * 0.49], bend = (p, c, q, t) => (1 - t) * (1 - t) * p + 2 * t * (1 - t) * c + t * t * q;
  const edge = []; for (const [x0, y0, cx, cy, x1, y1] of [[-0.17, -0.056, 0, -0.137, 0.17, -0.056], [0.17, -0.056, 0.112, 0.087, 0, 0.131], [0, 0.131, -0.112, 0.087, -0.17, -0.056]]) for (let i = 0; i < 12; i++) edge.push([bend(x0, cx, x1, i / 12), bend(y0, cy, y1, i / 12)]); // metres
  for (let row = 0, d = 0.27; d < len * 0.86; row++, d += 0.27) { const n = Math.max(3, Math.min(Math.round(TAU * round(d) / 0.53), Math.floor(TAU * round(d - 0.08) / 0.37)));
    for (let i = 0; i < n; i++) { const a0 = (i + row * 0.5 + 0.2 * Math.sin(row * 2.4)) / n * TAU; g.fillStyle = (i + row) % 2 ? '#ffffff' : '#e6e6e6'; g.beginPath(); for (const [x, y] of edge) g.lineTo(...at(a0 + x / round(d + y), d + y)); g.closePath(); g.fill(); } }
}, { repeat: false });
// lays the cloth over a round mass before it is given its waves; returns which cloth fits
const drape = (g) => { const flat = g.toNonIndexed(), p = flat.attributes.position, uv = new Float32Array(p.count * 2); flat.computeBoundingBox(); const { min, max } = flat.boundingBox, mid = min.y + (max.y - min.y) * 0.4;
  const spot = (i) => { const q = Math.hypot(p.getX(i), p.getZ(i)), y = p.getY(i); return [Math.atan2(q, y - mid), q, y]; }, down = Array.from({ length: p.count }, (_, i) => spot(i)), way = [...down].sort((a, b) => a[0] - b[0]);
  const far = new Map(); let d = 0; way.forEach((k, i) => { const b = way[i - 1]; if (b) d += Math.hypot(k[1] - b[1], k[2] - b[2]); far.set(k[0], d); });
  for (let i = 0; i < p.count; i += 3) { const under = [0, 1, 2].some((j) => down[i + j][0] > 3.1); // the middle of the underside, where the cloth's rim would meet: plain
    for (let j = i; j < i + 3; j++) { const k = under ? 0 : far.get(down[j][0]) / d * 0.49, a = Math.atan2(p.getX(j), p.getZ(j)); uv[j * 2] = under ? 0.01 : 0.5 + Math.sin(a) * k; uv[j * 2 + 1] = under ? 0.01 : 0.5 - Math.cos(a) * k; } }
  flat.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); flat.userData.cloth = d < 2.62 ? CLOTHS[0] : CLOTHS[1]; return flat; };
// colour at height k (0 under the crown, 1 at its top): deep green up to sunny lime
const RAMP = [0x248a42, 0x46b84c, 0x66d04c, 0x92e655, 0xb8f566].map(C);
const tone = (k) => { const q = clamp(k) * 3.999, i = q | 0; return RAMP[i].clone().lerp(RAMP[i + 1], q - i); };

// The waves round a hem or a root are drawn through `seg` points. More faces must keep those same points, only rounder between them.
const wave = (a, n, seg) => { const at = (i) => Math.cos(i / seg * TAU * n), x = (a / TAU + 1) * seg + 1e-6, i = Math.floor(x), t = x - i, p = at(i - 1), q = at(i), u = at(i + 1), w = at(i + 2); return fine2 < 2 ? Math.cos(a * n) : 0.5 * (2 * q + (u - p) * t + (2 * p - 5 * q + 4 * u - w) * t * t + (3 * q - p - 3 * u + w) * t * t * t); };

// smooth masses, in crown space
const scallop = (r, h, n, full, lift = 0.09, fine = 3) => { const w = r * (0.74 + 0.16 * full), t = r * (0.34 + 0.2 * full), round = loft([[0.16, r * 0.45, r * 0.45], [0, r * 0.9, r * 0.9], [h * 0.2, r, r], [h * 0.58, w, w], [h * 0.88, t, t], [h, 0.02, 0.02]], { seg: n * fine * fine2, rings: 5 * fine2 }), g = snug ? drape(round) : round;
  return warp(g, (v) => { const a = Math.atan2(v.x, v.z), q = Math.hypot(v.x, v.z), k = (1 - sstep(h * 0.15, h * 0.75, v.y)) * sstep(r * 0.5, r * 0.85, q), c = wave(a, n, n * fine); v.x *= 1 + 0.09 * c * k; v.z *= 1 + 0.09 * c * k; v.y -= lift * c * k; }); };
const mass = (m, top, g, [x, y, z], turn = 0, wall = null) => { g.rotateY(turn); if (wall) warp(g, (v) => { const over = (v.x + x) * wall[0] + (v.z + z) * wall[1] - wall[2]; if (over > 0) { v.x -= over * wall[0]; v.z -= over * wall[1]; } }); // wall: it stops at an upright plane instead of coming out of its neighbour
  g.computeBoundingBox(); const { min, max } = g.boundingBox, h = (max.y - min.y) * 0.55;
  m.add(g, M(dye(C(LEAF.smooth)).getHex(), { tex: g.userData.cloth ? cloth(g.userData.cloth) : leafy(), glow: 0.1 }), { in: top, p: [x, y, z], shade: (px, py) => 0.74 + 0.28 * sstep(min.y, min.y + h, py), ao: false }); };
const puff = (r, s = 14) => { const g = ball(r, s * fine2, 8 * fine2, 1, 0.88, 1); return snug ? drape(g) : metreUV(g); };

// hanging leaf pads over any turned shape. prof: [y, radius] from the top down. rows: [where the row starts 0..1, how many, how long in metres, turn].
// span = the heights the colour runs between. sz = depth against width (a stretched hideout).
// The top row (start 0 to 0.02) meets in one point, so nothing shows between its leaves.
const pads = (m, top, prof, rows, { at = [0, 0, 0], span, wide = 1.24, sz = 1, skip = null, hide = null } = {}) => {
  const L = [0]; for (let i = 1; i < prof.length; i++) L.push(L[i - 1] + Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1])); const len = L.at(-1);
  const on = (s) => { let i = 0; while (i < L.length - 2 && s > L[i + 1]) i++; const t = (s - L[i]) / (L[i + 1] - L[i]); return [prof[i][0] + (prof[i + 1][0] - prof[i][0]) * t, Math.max(0.02, prof[i][1] + (prof[i + 1][1] - prof[i][1]) * t)]; }; // past the end it runs straight on
  const [lo, hi] = span || [prof.at(-1)[0], prof[0][0]], in1 = snug ? 0.97 : 0.88, under = prof.map(([y, r]) => [y - (y - prof.at(-1)[0]) * (snug ? 0.03 : 0.06), r * in1, r * in1 * sz]).reverse();
  const core = loft(under, snug ? { seg: 24 * fine2, rings: (under.length - 1) * 2 } : { seg: 12, rings: 5 });
  if (snug) { const p = core.attributes.position, q = core.attributes.normal, v = new THREE.Vector3(), y0 = under[0][0], h = under.at(-1)[0] - y0; // its lower half looks at the ground, so sun slipping between two leaves leaves no bright fleck in the shade
    for (let i = 0; i < p.count; i++) { const k = 1 - sstep(0.3, 0.6, (p.getY(i) - y0) / h); if (k > 0) { v.fromBufferAttribute(q, i); v.y -= 2.5 * k; v.normalize(); q.setXYZ(i, v.x, v.y, v.z); } } }
  m.add(core, M(dye(C(0x2c8f45)).getHex()), { in: top, p: at, ao: false });
  const mat = M(0xffffff, { side: THREE.DoubleSide }), dark = C(0x1f7a40);
  rows.forEach(([u0, n, long, turn = 0, over = 0, tuck = 0], r) => { for (let i = 0; i < n; i++) { const a0 = (i + turn) / n * TAU; if (skip?.(a0, on(u0 * len)[0])) continue; if (hide) { const [y, q] = on(u0 * len + 0.8 * long); if (hide(at[0] + Math.sin(a0) * q * 1.1, at[1] + y, at[2] + Math.cos(a0) * q * 1.1)) continue; } const W = TAU / n * 0.5 * wide, cols = 4 * fine2, R = 3 * fine2, pos = [], uv = [], c = [], idx = [];
    for (let j = 0; j <= R; j++) for (let q = 0; q <= cols; q++) { const t = j / R, fan = fanAt(t), s = (q / cols * 2 - 1) * (snug ? Math.min(1, 1 / (wide * fan)) : 1), tip = t * (1 - 0.42 * s * s); // trees: a leaf stops where it meets the next one, so they never cut through each other
      const [y, rs] = on(u0 * len + tip * long), rad = j || u0 > 0.02 ? rs : snug ? 0.0005 : 0.004, out = 1 + 0.03 + 0.1 * (1 - s * s) * Math.sin(Math.PI * (0.15 + t * 0.75)) + 0.05 * t - tuck * (1 - sstep(0.1, 0.6, t)), a = a0 + s * W * fan, up = over * sstep(0.2, 0.9, t), b = out * rad + up * 0.5; pos.push(at[0] + Math.sin(a) * b, at[1] + y + up, at[2] + Math.cos(a) * b * sz); uv.push(a * 1.1 / 1.6, y / 1.6);
      const base = tone((on(u0 * len + long * 0.45)[0] - lo) / (hi - lo)), k = dye(base.lerp(dark, 0.5 * (1 - sstep(0, 0.7, t)))); c.push(k.r, k.g, k.b);
      if (j < R && q < cols) { const A = j * (cols + 1) + q; idx.push(A, A + cols + 1, A + 1, A + 1, A + cols + 1, A + cols + 2); } }
    if (snug) { const j = fine2, w = cols + 1, first = pos.length / 3; // a wall under the arch of the leaf, a third of the way down: nobody looks through under it
      for (let q = 0; q <= cols; q++) { const A = (j * w + q) * 3, x = pos[A] - at[0], z = pos[A + 2] - at[2]; for (const f of [0.995, 0]) { const m0 = f || Math.min(1, 0.93 * on(u0 * len + (j / R) * (1 - 0.42 * ((q / cols * 2 - 1) * Math.min(1, 1 / (wide * fanAt(j / R)))) ** 2) * long)[1] / Math.max(0.02, Math.hypot(x, z))); pos.push(at[0] + x * m0, pos[A + 1] - (f ? 0.006 : 0.02), at[2] + z * m0); uv.push(0, 0); c.push(...[0, 1, 2].map((i) => c[q * 3 + i] * 0.6)); } }
      for (let q = 0; q < cols; q++) { const A = first + q * 2; idx.push(A, A + 1, A + 2, A + 2, A + 1, A + 3); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(idx); g.computeVertexNormals(); m.add(g, mat, { in: top, ao: false }); } });
};
// a leaf's width from its root to its tip
const FAN = [0.82, 1.04, 1.04, 0.74], fanAt = (t) => { const x = t * 3, i = Math.min(2, Math.floor(x + 1e-9)); return FAN[i] + (FAN[i + 1] - FAN[i]) * (x - i); };
const PUFF = (r) => [[0.88, 0.05], [0.8, 0.42], [0.55, 0.78], [0.15, 0.98], [-0.25, 0.94], [-0.6, 0.66], [-0.78, 0.35]].map(([y, q]) => [y * r, q * r]);
const DOME = (r, h, w = 1) => [[1, 0.03], [0.93, 0.38], [0.74, 0.7], [0.42, 0.93], [0.03, 1]].map(([y, q]) => [y * h, q * r * w]); // sits on the ground
const BELL = [[2.45, 0.03], [2.3, 0.3], [1.9, 0.66], [1.3, 1.0], [0.7, 1.22], [0.25, 1.28], [0.02, 1.2]];

// one trunk: five soft roots, `twist` turns it the way 1's trunk does
const trunk = (m, bark, h = 1.75, r = 0.25, twist = 0) => m.add(warp(loft([[0, r * 2, r * 2], [0.16, r * 1.5, r * 1.5], [0.5, r * 1.1, r * 1.1], [h, r, r]], { seg: 12 * fine2, rings: 6 * fine2, capA: true, capB: true }), (v) => {
  const k = 1 - sstep(0, 0.45 + 0.45 * twist, v.y), c = 1 + (0.2 + 0.1 * twist) * k * wave(Math.atan2(v.x, v.z), twist ? 4 : 5, 12), t = v.y * 0.7 * twist, x = v.x * c, z = v.z * c; v.x = x * Math.cos(t) - z * Math.sin(t); v.z = x * Math.sin(t) + z * Math.cos(t); }), M(bark(C(BARK)).getHex()));

// crowns, in crown space (0 = PIVOT above the ground)
const CROWN = {
  clumps: {
    tiers(m, t) { const span = [0, 2.3];
      pads(m, t, [[1.5, 0.35], [1.25, 0.85], [0.75, 1.16], [0.3, 1.24], [0.1, 1.16]], [[0.62, 9, 0.62, 0.5], [0.24, 9, 0.78]], { span });
      pads(m, t, [[2.42, 0.03], [2.3, 0.4], [1.95, 0.74], [1.5, 0.9], [1.2, 0.88]], [[0.55, 8, 0.72, 0.5], [0.24, 7, 0.68, 0, 0, 0.08], [0, 5, 0.6, 0, 0.02]], { span }); },
    cloud(m, t) { const balls = [[0, 1.45, 0, 0.98, 8], [-0.74, 0.7, 0.2, 0.74, 7], [0.72, 0.78, -0.02, 0.78, 7]];
      balls.forEach(([x, y, z, r, n], i) => pads(m, t, PUFF(r), [[0.52, n, r * 0.9], [0.24, n, r * 0.9, 0.5, 0, 0.08], [0, 5, r * 0.78, 0, r * 0.02]], { at: [x, y, z], span: [-y, 2.4 - y],
        hide: i && ((px, py, pz) => Math.hypot(px, pz) < 0.3 && py < 0.8 || balls.some(([bx, by, bz, br], j) => j !== i && Math.hypot(px - bx, (py - by) * 1.1, pz - bz) < br * 0.97)) })); }, // no leaf ends inside the trunk or another ball
    bell(m, t) { pads(m, t, BELL, [[0.7, 9, 0.92], [0.48, 9, 0.85, 0.5], [0.26, 8, 0.8], [0.02, 6, 0.85, 0.5]], { span: [0, 2.4] }); },
  },
  smooth: {
    tiers(m, t) { mass(m, t, scallop(1.3, 1.3, 7, 1, 0.08), [0, -0.05, 0]); mass(m, t, scallop(1.04, 1.2, 7, 0.9, 0.08), [0, 0.72, 0], 0.45); mass(m, t, scallop(0.74, 1.2, 6, 0.6, 0.07), [0, 1.42, 0], 0.2); },
    cloud(m, t) { mass(m, t, scallop(0.8, 1.2, 7, 1, 0.05, 4), [-0.62, 0.02, 0.26], 0.5, [0.96, -0.279, 0.0]); mass(m, t, scallop(0.82, 1.25, 7, 1, 0.05, 4), [0.62, 0.14, -0.1], 0.2); mass(m, t, scallop(1.04, 1.5, 8, 1, 0.07, 4), [0, 0.92, 0], 0.4); },
    bell(m, t) { mass(m, t, scallop(1.02, 2.15, 7, 0.8, 0.07), [0.05, 0.28, 0]); mass(m, t, puff(0.72), [-0.68, 0.55, 0.34]); mass(m, t, puff(0.62, 12), [0.82, 0.5, 0.05]); },
  },
};
// bushes: the same six looks sitting on the ground, with fewer and larger leaves for their size
const BUSH = {
  clumps: {
    tiers(m, t) { const span = [0, 1.05]; pads(m, t, [[0.68, 0.2], [0.58, 0.52], [0.3, 0.74], [0.04, 0.76]], [[0.3, 8, 0.58]], { span }); pads(m, t, [[1.08, 0.03], [1.0, 0.3], [0.76, 0.5], [0.48, 0.54]], [[0.4, 6, 0.42, 0.5], [0, 5, 0.5]], { span }); },
    cloud(m, t) { for (const [x, z, r, h, n] of [[0.02, -0.08, 0.52, 1.02, 7], [-0.44, 0.12, 0.38, 0.62, 6], [0.44, 0.1, 0.4, 0.72, 6]]) pads(m, t, DOME(r, h), [[0.42, n, h * 0.72], [0, 5, h * 0.72, 0.5]], { at: [x, 0, z], span: [0, 1.05] }); },
    bell(m, t) { pads(m, t, [[1.08, 0.03], [1.0, 0.28], [0.76, 0.55], [0.4, 0.73], [0.03, 0.78]], [[0.55, 8, 0.6], [0.28, 7, 0.55, 0.5], [0, 5, 0.55]], { span: [0, 1.05] }); },
  },
  smooth: {
    tiers(m, t) { mass(m, t, scallop(0.76, 0.76, 7, 1, 0.04), [0, 0.05, 0]); mass(m, t, scallop(0.54, 0.66, 6, 0.9, 0.05), [0, 0.42, 0], 0.4); },
    cloud(m, t) { mass(m, t, scallop(0.42, 0.62, 6, 1, 0.03, 4), [-0.4, 0.04, 0.16], 0.5); mass(m, t, scallop(0.44, 0.68, 6, 1, 0.03, 4), [0.4, 0.04, 0.12], 0.2); mass(m, t, scallop(0.6, 1.02, 7, 1, 0.04, 4), [0, 0.05, -0.08], 0.4); },
    bell(m, t) { mass(m, t, scallop(0.6, 1.04, 7, 0.8, 0.04), [0.02, 0.05, -0.04]); mass(m, t, puff(0.4, 12), [-0.4, 0.28, 0.2]); mass(m, t, puff(0.34, 12), [0.46, 0.25, 0.1]); },
  },
};
export const SHAPES = ['tiers', 'cloud', 'bell'], LEAVES = ['clumps', 'smooth'];
const pick = (v, list) => (list.includes(v) ? v : list[0]);
// colours: { leaf, bark }, each (THREE.Color) -> THREE.Color, applied to every shade in the model. Leave out for the design's own.
const build = (set, { shape, leaves, colours = {}, detail = 1 } = {}, wood) => {
  const m = new Model(), kind = pick(leaves, LEAVES), form = pick(shape, SHAPES), was = dye; dye = colours.leaf || same; fine2 = detail; snug = !!wood;
  try { if (wood) trunk(m, colours.bark || same, kind === 'clumps' && form === 'cloud' ? 2.2 : 1.75, girth(), kind === 'clumps' ? 1 : 0); set[kind][form](m, m.node('crown', [0, wood ? PIVOT : 0, 0])); return m.done({ ao: 0.4 }); } finally { dye = was; fine2 = 1; snug = false; }
};
export const buildTree = (o) => raise(build(CROWN, o, true), o?.height); // height: the whole tree, 4 m or more
// A taller tree (4 m is the shortest): the crown goes up and the trunk grows longer and a little stouter. Roots and leaves stay as they are.
export function raise(root, height = 4, mine = () => {}) {
  const up = Math.max(0, height - 4); if (!up) return root;
  root.getObjectByName('crown').position.y = PIVOT + up;
  for (const o of root.children) if (o.isMesh) {
    const g = o.geometry.clone(), p = g.attributes.position, fat = girth(height) / girth(); mine(g);
    for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = clamp((y - 0.9) / 0.85); p.setXYZ(i, p.getX(i) * fat, y + up * k, p.getZ(i) * fat); }
    g.computeBoundingBox(); g.computeBoundingSphere(); o.geometry = g;
  }
  return root;
}
export const TOP = { clumps: { tiers: 2.38, cloud: 2.26, bell: 2.38 }, smooth: { tiers: 2.62, cloud: 2.42, bell: 2.41 } }; // where Pip stands, in crown space
export const girth = (height = 4) => 0.26 + 0.016 * Math.min(12, Math.max(0, height - 4)); // trunk radius
export const buildBush = (o) => build(BUSH, o, false);
// Thick shrub to hide in: a low bell of large leaves with a dark doorway in front. w, h, d in metres: a bigger one grows more leaves, never bigger ones.
export function buildHideout({ w = 2.2, h = 1.6, d = 2.2, colours = {} } = {}) {
  const m = new Model(), t = m.node('crown'), R = w / 2 * 0.9, sz = d / w, was = dye; dye = colours.leaf || same;
  try {
    const prof = [[1, 0.03], [0.93, 0.38], [0.74, 0.7], [0.42, 0.93], [0.03, 1]].map(([y, q]) => [y * (h - 0.05), q * R]), len = Math.hypot(h, R) * 1.12, rows = Math.max(3, Math.round(len / 0.52)), out = [];
    for (let i = rows - 1; i >= 0; i--) { const u = i / rows * 0.86, q = Math.sin(Math.min(1, u + 0.42) * Math.PI / 2); out.push([u, Math.max(5, Math.round(q * R * (1 + sz) / 2 * TAU / 0.74)), 0.82 * len / rows * 1.45 / 1.2, (i % 2) * 0.5]); }
    const door = Math.min(0.62, R * 0.6), high = Math.min(1.05, h * 0.68), radius = (y) => { let i = prof.length - 2; while (i > 0 && y > prof[i][0]) i--; const [a, b] = [prof[i + 1], prof[i]], k = clamp((y - a[0]) / (b[0] - a[0])); return a[1] + (b[1] - a[1]) * k; };
    pads(m, t, prof, out, { span: [0, h], sz, skip: (a, y) => Math.cos(a) > 0 && Math.abs(Math.sin(a) * radius(y)) < door * 0.85 && y < high * 0.98 });
    const pos = [], idx = [], N = 8, K = 8; // the doorway is a dark arch lying on the dome, just under the leaves
    for (let j = 0; j <= K; j++) for (let q = 0; q <= N; q++) { const y = 0.02 + (high - 0.02) * j / K, x = (q / N * 2 - 1) * door * Math.sqrt(Math.max(0, 1 - (j / K) ** 3)), k = radius(y) * 0.985; pos.push(x, y, Math.sqrt(Math.max(0, k * k - x * x)) * sz); if (j < K && q < N) { const A = j * (N + 1) + q; idx.push(A, A + 1, A + N + 1, A + 1, A + N + 2, A + N + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); m.add(metreUV(g), M(dye(C(0x0f3f28)).getHex(), { rim: 0 }), { in: t, ao: false });
    return m.done({ ao: 0 });
  } finally { dye = was; }
}
