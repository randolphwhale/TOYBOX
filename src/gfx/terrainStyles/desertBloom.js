// Desert in bloom: the one week after the rain.
//   flowers  low carpets of pink, violet and yellow flowers on warm sand, over a pile of big smooth boulders.
//   cactus   round barrel cacti and prickly pears with a flower on top, over smaller cobbles bedded in sand.
import * as THREE from 'three';
import { batchMesh, blend, cells, colour, edgeSpots, flatPaint, mix, newBatch, wallFor, overlay, picture, plainMaterial, put, rgb, smooth, soft, standing, TAU, template, turned, warm } from './desertKit.js';
import { rng } from '../terrainPaint.js';

const SAND = '#fbd68f', STONE = '#f0cba0';
// ---- the ground: smooth sand, with soft green mats where things grow. 8 m ----
function ground(green, seed) {
  const a = soft(6, 6, seed), b = soft(17, 17, seed + 1), c = soft(52, 52, seed + 2), grain = soft(240, 240, seed + 3), dune = soft(9, 9, seed + 4), leaf = cells(46, 46, seed + 5, 0.9), R = rng(seed + 6), tone = Array.from({ length: 46 * 46 }, R);
  const base = rgb(SAND), light = rgb('#ffe9b6'), shade = rgb('#e5ad62'), [g1, g2, g3] = green.map(rgb), blooms = ['#ff8fb6', '#c79bf0', '#ffe06a', '#ffffff'].map(rgb);
  return () => picture(1024, 1024, (u, v) => { const f = a(u, v) * 0.6 + b(u, v) * 0.28 + c(u, v) * 0.12, t = (dune(u, v) - 0.5) * 0.8 + (b(u, v) - 0.5) * 0.25; let col = blend(base, t > 0 ? light : shade, Math.abs(t) * 0.7); const on = smooth(0.545, 0.575, f);
    if (f > 0.5) { col = blend(col, shade, 0.4 * smooth(0.5, 0.55, f) * (1 - on)); if (on > 0) { const q = leaf(u, v), k = tone[q.id]; let m = blend(k > 0.5 ? g1 : g2, g3, 0.5 * smooth(0.5, 0, q.edge + (q.y < 0 ? 0.12 : -0.05))); if (k > 0.86 && Math.hypot(q.x, q.y) < 0.36) m = blooms[Math.floor(k * 1000) % 4]; col = blend(col, m, on); } }
    const g = 1 + (grain(u, v) - 0.5) * 0.045; return col.map((x) => Math.min(255, x * g)); });
}
// ---- boulders, fitted together, with sand and a little green between them ----
function boulders(nx, ny, tones, gap, seed, round) {
  const at = cells(nx, ny, seed, 0.6, 0.075), wx = soft(nx * 3, ny * 3, seed + 1), wy = soft(nx * 3, ny * 3, seed + 2), blot = soft(16, 16, seed + 3), grain = soft(260, 260, seed + 4), green = soft(7, 7, seed + 5), R = rng(seed + 6), T = tones.map(rgb), tone = Array.from({ length: nx * ny }, () => [T[Math.floor(R() * T.length)], T[Math.floor(R() * T.length)], R()]), G = rgb(gap), leaf = rgb('#a9b56a'), light = rgb('#fff3d8'), shade = rgb('#b9825e');
  const look = (u, v) => at(u + (wx(u, v) - 0.5) * 0.2 / nx, v + (wy(u, v) - 0.5) * 0.2 / ny), high = (e) => 1 - (1 - Math.min(1, Math.max(0, e - round * 0.5) / 0.36)) ** 2.4; // how far a stone stands out there
  return () => picture(1024, 1024, (u, v) => { const c = look(u, v), k = tone[c.id], e = c.edge, d = 0.05 / ny, h = high(e), q = look(u + d * 0.45, v + d), slope = ((q.id === c.id ? high(q.edge) : 0) - h) * 2.4; let col = blend(k[0], k[1], k[2] * 0.45); // lit from above, a little from the left
    col = slope > 0 ? blend(col, light, Math.min(0.75, slope)) : blend(col, shade, Math.min(0.5, -slope * 0.8)); col = blend(col, shade, 0.14 * smooth(-0.1, 0.5, c.y)); col = blend(col, light, 0.16 * smooth(0.1, -0.4, c.y));
    const t = (blot(u, v) - 0.5) * 0.2; col = blend(col, t > 0 ? light : shade, Math.abs(t)); const mask = smooth(round * 0.75, round, e), fill = blend(blend(G, rgb('#a56f47'), 0.5 * smooth(-0.12, round, e)), leaf, smooth(0.56, 0.66, green(u, v)) * 0.8); col = blend(fill, col, mask); const g = 1 + (grain(u, v) - 0.5) * 0.045; return col.map((x) => Math.min(255, x * g)); });
}
// ---- plants ----
const petals = (n) => template('petals' + n, () => turned([[0, -0.12], [1, 0.1, 1], [0.5, 0.14], [0, 0.08]], n * 2, { shape: (a, i) => (i === 0 ? 0.68 + 0.32 * Math.abs(Math.cos(a * n / 2)) : 1) }));
const heart = () => template('heart', () => turned([[0, -0.1], [1, 0.1], [0, 0.8]], 6));
const leafBall = () => template('leafball', () => turned([[0, -0.4], [0.95, -0.25], [0.95, 0.2], [0.6, 0.6], [0, 0.75]], 9, { shape: (a, i) => 1 + 0.13 * Math.cos(a * 3 + i) }));
const barrel = (n) => template('barrel' + n, () => turned([[0, -0.2], [0.72, -0.2], [0.92, 0.2], [1, 0.62], [0.95, 1.05], [0.72, 1.42], [0.36, 1.58], [0, 1.52]], n * 4, { shape: (a) => 0.9 + 0.1 * Math.cos(a * n) }));
const pad = () => template('pad', () => turned([[0, -0.2], [0.5, -0.18], [0.86, -0.1], [1, 0], [0.86, 0.1], [0.5, 0.18], [0, 0.2]], 14, { shape: (a) => 1 - 0.24 * Math.max(0, -Math.sin(a)) ** 2, bend: (x, y, z) => [-x * 0.8, z + 0.86, y] }));
const PETAL = ['#ff86b0', '#ffa3c4', '#c594f2', '#ffd94f', '#ffffff', '#ff9e6b'], BELLY = colour('#ffe17a'), GREEN = [colour('#8dba62'), colour('#a3c86c'), colour('#7db377')], DEEP = [colour('#6d9c52'), colour('#80aa56'), colour('#5f9764')], SPINE = colour('#fff2c4'), PALE = ['#f3cfa6', '#efc79c', '#f7dcb8', '#ecc8b2'], DARK = ['#d2a274', '#cb9a6c', '#dab083', '#c79a82'], LIGHT = '#fbe2bd';
const flower = (B, p, n, r, hex, turn, k = 5) => { const a = colour(hex), b = colour(hex, 0.8), m = standing(p, n, r, turn); put(B, petals(k), m, (x, y, z) => (Math.hypot(x, z) < 0.55 ? b : a)); put(B, heart(), m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.12, 0)).multiply(new THREE.Matrix4().makeScale(0.3, 0.3, 0.3)), hex === '#ffd94f' ? colour('#e79a3c') : BELLY); };
const sideways = (n, R) => { const a = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], q = R() * TAU; let s = [a[1] * n[2] - a[2] * n[1], a[2] * n[0] - a[0] * n[2], a[0] * n[1] - a[1] * n[0]]; const l = Math.hypot(...s); s = s.map((x) => x / l); const t = [n[1] * s[2] - n[2] * s[1], n[2] * s[0] - n[0] * s[2], n[0] * s[1] - n[1] * s[0]]; return s.map((x, i) => x * Math.cos(q) + t[i] * Math.sin(q)); };
function clump(B, { p, n, R }) { // a cushion of leaves with three to six flowers of one kind on it
  const g = Math.floor(R() * 3), r = 0.2 + 0.09 * R(), hex = PETAL[Math.floor(R() * PETAL.length)], k = R() < 0.5 ? 5 : 6, count = 4 + Math.floor(R() * 3); put(B, leafBall(), standing(p, n, [r, r * 0.62, r], R() * TAU), (x, y) => (y > 0.3 ? GREEN[g] : DEEP[g]));
  for (let i = 0; i < count; i++) { const d = sideways(n, () => (i + 0.4 * R()) / count), o = i ? r * (0.62 + 0.3 * R()) : 0, h = r * (i ? 0.36 : 0.5), q = p.map((x, j) => x + d[j] * o + n[j] * h), m = n.map((x, j) => x + d[j] * (i ? 0.65 : 0.1)), l = Math.hypot(...m); flower(B, q, m.map((x) => x / l), 0.115 + 0.045 * R(), hex, R() * TAU, k); }
}
function barrelAt(B, p, n, r, R) { const k = 9, g = Math.floor(R() * 3), turn = R() * TAU, h = r * (0.72 + 0.35 * R()); put(B, barrel(k), standing(p, n, [r, h, r], turn, (R() - 0.5) * 0.14), (x, y, z) => { const ridge = Math.cos(Math.atan2(z, x) * k); return ridge > 0.5 ? (y > 0.1 && y < 1.5 ? SPINE.map((v, i) => mix(GREEN[g][i], v, 0.38)) : GREEN[g]) : DEEP[g]; });
  const hex = PETAL[Math.floor(R() * 6)]; flower(B, p.map((x, i) => x + n[i] * h * 1.5), n, r * 0.52, hex, turn, 6); }
function pearAt(B, p, n, s, R) { const g = Math.floor(R() * 3), turn = R() * TAU, m = standing(p, n, s, turn); const one = (q, last) => { put(B, pad(), q, (x, y, z) => (Math.abs(z) < 0.05 ? GREEN[g] : (Math.round(x * 5) + Math.round(y * 5)) % 2 ? GREEN[g] : DEEP[g])); if (last) { const e = new THREE.Vector3(0, 1.8, 0).applyMatrix4(q), d = new THREE.Vector3(0, 1, 0).transformDirection(q); flower(B, e.toArray(), d.toArray(), s * 0.36, PETAL[[0, 3, 5][Math.floor(R() * 3)]], turn, 6); } };
  one(m, false); for (const [x, a, k] of [[0.42, -0.55, 0.78], [-0.45, 0.5, 0.7], [0.02, 0.05, 0.74]].slice(0, 2 + Math.floor(R() * 2))) one(m.clone().multiply(new THREE.Matrix4().makeTranslation(x, 1.42, (R() - 0.5) * 0.12)).multiply(new THREE.Matrix4().makeRotationZ(a)).multiply(new THREE.Matrix4().makeRotationY((R() - 0.5) * 0.9)).multiply(new THREE.Matrix4().makeScale(k, k, k)), true); }
const rock = (i) => template('boulder' + i, () => turned([[0, -0.5], [1, -0.4], [0.97, 0.12], [0.84, 0.42], [0.56, 0.68], [0.26, 0.8], [0, 0.84]], 18, { shape: (a) => 1 + 0.07 * Math.cos(a * 2 + i * 2) + 0.03 * Math.cos(a * 3 + i * 5) }));
function lying(B, runs, least, most, own) { const [ROCK, ROCKS, ROCKT] = [PALE, DARK, [LIGHT]].map((l) => l.map((c) => colour(c, 1, own))); // boulders against the foot of a wall and here and there on an edge
  for (const { p, out, along, R, run } of edgeSpots(runs, { every: 2.3, jitter: 0.45, chance: 0.6, ends: 0.5, kinds: ['free', 'wall'], max: 26 })) { const wall = run.kind === 'wall', n = wall ? 2 : R() < 0.35 ? 1 : 0; for (let i = 0; i < n; i++) { const c = Math.floor(R() * 4), r = mix(least, most, R()) * (i ? 0.6 : 1) * (wall ? 1 : 0.7);
    put(B, rock(Math.floor(R() * 4)), standing(p.map((x, q) => x - out[q] * (wall ? 0.17 + r * 0.55 : 0.2 + r) + along[q] * i * r * 2.3), [0, 1, 0], [r * 1.12, r * 0.85, r], R() * TAU), (x, y) => ROCK[c].map((v, q) => mix(v, (y > 0.3 ? ROCKT[0] : ROCKS[c])[q], 0.85 * (y > 0.3 ? smooth(0.3, 0.84, y) : smooth(0.3, -0.3, y))))); } } }
function meadowEdge({ runs, shift }) { const B = newBatch(); lying(B, runs, 0.3, 0.5, shift.earth);
  for (const { p, out, R, run } of edgeSpots(runs, { every: 0.8, jitter: 0.4, chance: 0.62, ends: 0.3, kinds: ['free', 'wall'], max: 80 })) clump(B, { p: p.map((x, i) => x - out[i] * (run.kind === 'wall' ? 0.36 + 0.16 * R() : 0.14 + 0.24 * R())), n: [0, 1, 0], R });
  return batchMesh(B); }
function garden({ runs, shift }) { const B = newBatch(); lying(B, runs, 0.2, 0.36, shift.earth);
  for (const { p, out, R, run } of edgeSpots(runs, { every: 1.9, jitter: 0.4, chance: 0.75, ends: 0.55, kinds: ['free', 'wall'], max: 60 })) { const q = p.map((x, i) => x - out[i] * (run.kind === 'wall' ? 0.5 : 0.46)); if (R() < 0.55) { const r = 0.2 + 0.11 * R(); barrelAt(B, q, [0, 1, 0], r, R); if (R() < 0.6) barrelAt(B, q.map((x, i) => x + run.out[2 - i] * (r * 1.75) * (i === 1 ? 0 : 1)), [0, 1, 0], r * 0.6, R); } else pearAt(B, q, [0, 1, 0], 0.22 + 0.07 * R(), R); }
  return batchMesh(B); }
export default {
  id: 'desert_bloom', label: 'Desert: in bloom', words: { cover: 'Sand', earth: 'Boulders' }, design: { cover: SAND, earth: { v1: STONE, v2: STONE } },
  shape: { overhang: 0.17, capT: 0.42, capR: 0.5, capBevel: 0.2, bodyR: 0.4, bodyBevel: 0.22 }, lipShade: 0.76, sideTop: 1.05, sideBottom: 0.88, curved: {},
  cover: { paint: flatPaint(SAND), patch: 7, tint: { warm: [1.03, 1, 0.95], cool: [0.96, 0.96, 0.97], soft: [0.2, 0.8] }, material: { finish: warm(0.9) } },
  sides: { tint: { warm: [1.03, 1, 0.96], cool: [0.96, 0.94, 0.94], freq: [1 / 7, 1 / 3, 1 / 7] }, glow: '#4e3a28', material: { finish: warm(0.9) } },
  vary: { label: 'Growing',
    v2: { label: 'Flowers', cover: { material: { paint: overlay('mats', ground(['#a7c465', '#8fb35a', '#6f9a4c'], 301), 8, SAND, 'ground', 1) } }, sides: wallFor('v2', STONE, overlay('boulders', boulders(6, 7, ['#f6d6b0', '#eec79c', '#fae3c4', '#ecc6b4', '#f3cf9e'], '#e0b078', 311, 0.05), 8, STONE, 'wall')), dress: meadowEdge, blades: { density: 0.42, max: 110, margin: 0.6, least: 1.6, draw: clump, material: () => plainMaterial() } },
    v1: { label: 'Cactus garden', cover: { material: { paint: overlay('scrub', ground(['#c2c078', '#b0b36b', '#98994f'], 321), 8, SAND, 'ground', 1) } }, sides: wallFor('v1', STONE, overlay('cobbles', boulders(12, 13, ['#eec59a', '#e4b283', '#f6dab4', '#d9ab98', '#cfc0a0'], '#e2b277', 331, 0.075), 8, STONE, 'wall')), dress: garden, blades: { density: 0.1, max: 70, margin: 0.9, least: 2.4, draw: (B, s) => (s.R() < 0.5 ? barrelAt(B, s.p, s.n, 0.2 + 0.12 * s.R(), s.R) : s.R() < 0.65 ? pearAt(B, s.p, s.n, 0.22 + 0.07 * s.R(), s.R) : clump(B, s)), material: () => plainMaterial() } } },
};
