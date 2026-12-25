// Occasional small blades of grass standing out of grassy ground: purely decorative (no collision, not clickable, no shadow).
//
//   const mesh = bladesFor(patches, { grass, seed, density, scale, keep, max, margin, material });   // one merged Mesh, or null when none fell
//
// patches: where the grass is, in metres. Any mix of
//   { origin: [x,y,z], u: [..], v: [..], n: [..], w, h, margin? }   a flat rectangle from `origin`, w along the unit vector u and h along v, facing n.
//       margin: metres to stay away from its edges: a number, or [u start, u end, v start, v end] (use 0 on an edge shared with more grass).
//       Blades sit on an uneven lattice fixed to the plane, not to the rectangle: cutting a face into other rectangles, or resizing it,
//       leaves the blades that remain where they were, and coplanar neighbours never double up along their border.
//   { sphere: { c: [x,y,z], r } }                                   a whole ball
//   { sample: (rand) => ({ p: [x,y,z], n: [x,y,z] }), area }        anything else: called with a repeatable random source, must spread evenly over `area` m2
// options:
//   grass     { top: material, shift } from terrainBlock.js terrainGrass(palette, style): gives the blades the ground's own colour, broad
//             tint and recolouring, so their feet melt into it. Or pass `material` (it must use vertexColors).
//   seed      number or text (a part id): another seed, another scatter. Same seed + same patches = same blades.
//   density   tufts per m2 (default 0.16). Big ground thins out softly: at most `max` tufts (default 700, about 21k triangles) in one mesh.
//   scale     the part scale the mesh will sit under; positions are divided by it, so blades keep their size in metres
//   keep      (point [x,y,z], normal) => boolean: false leaves a spot bare
//   draw      (B, spot): what to stand on a spot instead of a tuft: push to B.pos, B.nor, B.col (three numbers a point, metres) and B.idx. spot = { p, n, R }: place, normal, random source
//   margin    default edge margin for rectangles (0.32 m)
// Cost: 15 triangles a blade, 1.95 blades a tuft on average; only position, normal and colour, so play merges blades of one colour into one
// draw call per 48 m of level (play/staticBatch.js). geometry.boundingBox covers the feet only: selection boxes, snapping and
// overlap checks see the ground, not the tips.
import * as THREE from 'three';
import { terrainMaterial } from './terrainMaterial.js';

const hashText = (s) => { let x = 2166136261; for (const c of String(s)) { x ^= c.charCodeAt(0); x = Math.imul(x, 16777619); } return x >>> 0; };
const mixInt = (a, b) => { let t = Math.imul(a ^ (a >>> 15), 0x2c1b3c6d) ^ Math.imul(b + 0x6D2B79F5, 0x297a2d39); t = Math.imul(t ^ (t >>> 12), 0x5bd1e995); return (t ^ (t >>> 15)) >>> 0; };
const random = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const bladeSeed = (id) => (typeof id === 'number' ? id >>> 0 : hashText(id ?? ''));

// value noise, 0..1: thins some stretches out and lets others gather a few, so the scatter has no even spacing
function noise(x, y, z, seed) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), s = (t) => t * t * (3 - 2 * t), a = s(x - i), b = s(y - j), c = s(z - k); let v = 0;
  for (let q = 0; q < 8; q++) { const dx = q & 1, dy = q >> 1 & 1, dz = q >> 2; v += mixInt(mixInt(mixInt(seed, i + dx), j + dy), k + dz) / 4294967296 * (dx ? a : 1 - a) * (dy ? b : 1 - b) * (dz ? c : 1 - c); }
  return v;
}
const crowd = (p, seed) => { const t = Math.min(1, Math.max(0, (noise(p[0] / 4.3, p[1] / 4.3, p[2] / 4.3, seed) - 0.28) / 0.44)); return 0.12 + 1.76 * t * t * (3 - 2 * t); }; // mean about 1

const CELL = 1.05;
function scatterRect(P, share, seed, margin, out) {
  const { origin: o, u, v, n, w, h } = P, m = P.margin ?? margin, lim = (k) => Math.min(Array.isArray(m) ? m[k] ?? margin : m, (k < 2 ? w : h) * 0.3);
  const [u0, u1, v0, v1] = [lim(0), w - lim(1), lim(2), h - lim(3)]; if (u1 <= u0 || v1 <= v0) return;
  const d3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], au = d3(o, u), av = d3(o, v);
  const cell = Math.max(CELL, Math.sqrt(w * h / 60000));
  const plane = mixInt(mixInt(seed, Math.round(d3(o, n) * 16)), hashText(n.map((x) => Math.round(x * 8)).join()));
  for (let i = Math.floor((au + u0) / cell); i * cell < au + u1; i++) for (let j = Math.floor((av + v0) / cell); j * cell < av + v1; j++) {
    const id = mixInt(mixInt(plane, i), j), R = random(id), chance = R(), s = (i + R()) * cell - au, t = (j + R()) * cell - av;
    if (s < u0 || s > u1 || t < v0 || t > v1) continue;
    const p = [0, 1, 2].map((k) => o[k] + u[k] * s + v[k] * t);
    if (chance < share * cell * cell * crowd(p, seed)) out.push({ p, n, R });
  }
}
function scatterFree(sample, area, share, seed, out) {
  const R = random(mixInt(seed, 77)), want = area * share, got = [], n = Math.floor(want + R());
  for (let k = 0; k < n * 12 && got.length < n; k++) {
    const { p, n: up } = sample(R), room = 0.45 + 0.75 * R(), gate = R();
    if (gate * 1.88 > crowd(p, seed) || got.some((g) => (g.p[0] - p[0]) ** 2 + (g.p[1] - p[1]) ** 2 + (g.p[2] - p[2]) ** 2 < room * room)) continue;
    got.push({ p, n: up, R: random(mixInt(seed, 1000 + k)) });
  }
  out.push(...got);
}
export const onSphere = ({ c, r }) => ({ area: 4 * Math.PI * r * r, sample: (R) => { const y = 1 - 2 * R(), a = R() * Math.PI * 2, q = Math.sqrt(1 - y * y), n = [Math.cos(a) * q, y, Math.sin(a) * q]; return { p: n.map((x, k) => c[k] + x * r), n }; } });

// One blade: three rings of three points (left, right, spine) and a tip, bending outwards as it rises.
const RINGS = [[-0.1, 0.86, 1], [0.42, 1, 1.16], [0.8, 0.62, 1.45]], TIP = 1.65; // [height share, width share, brightness]: the foot is exactly the ground's colour
export function addBlade(B, f, side, face, up, tall, wide, bend, lean) {
  const first = B.pos.length / 3;
  const put = (t, x, z, k, away) => { // x across the blade, z towards the way it bends
    const out = lean * t * tall + bend * tall * Math.max(0, t) ** 2, rise = t * tall * (1 - 0.18 * bend * t); const blend = 0.22 * Math.max(0, t), nn = [0, 0, 0];
    for (let i = 0; i < 3; i++) { B.pos.push(f[i] + side[i] * x + face[i] * (z + out) + up[i] * rise); nn[i] = up[i] * (1 - blend) + away[i] * blend; }
    const l = Math.hypot(...nn) || 1; B.nor.push(nn[0] / l, nn[1] / l, nn[2] / l); B.col.push(k, k, k);
  };
  const L = side.map((x, i) => -0.7 * x + 0.5 * face[i]), Rr = side.map((x, i) => 0.7 * x + 0.5 * face[i]);
  for (const [t, s, k] of RINGS) { put(t, -wide * s / 2, 0, k, L); put(t, wide * s / 2, 0, k, Rr); put(t, 0, -wide * s * 0.3, k * (1 - 0.22 * Math.max(0, t)), face.map((x) => -x)); }
  put(1, 0, 0, TIP, up);
  for (const r of [0, 3]) for (let i = 0; i < 3; i++) { const a = first + r + i, b = first + r + (i + 1) % 3; B.idx.push(a, b, a + 3, b, b + 3, a + 3); }
  for (let i = 0; i < 3; i++) B.idx.push(first + 6 + i, first + 6 + (i + 1) % 3, first + 9);
}
export function addTuft(B, { p, n, R }) {
  const a = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; let s = [a[1] * n[2] - a[2] * n[1], a[2] * n[0] - a[0] * n[2], a[0] * n[1] - a[1] * n[0]]; const l = Math.hypot(...s); s = s.map((x) => x / l);
  const t = [n[1] * s[2] - n[2] * s[1], n[2] * s[0] - n[0] * s[2], n[0] * s[1] - n[1] * s[0]];
  const r = R(), count = r < 0.34 ? 1 : r < 0.71 ? 2 : 3, turn = R() * Math.PI * 2, size = 0.8 + 0.45 * R();
  for (let i = 0; i < count; i++) {
    const g = turn + (count === 1 ? 0 : i / count * Math.PI * 2 + (R() - 0.5) * 1.1), c = Math.cos(g), d = Math.sin(g);
    const face = s.map((x, k) => x * c + t[k] * d), side = [n[1] * face[2] - n[2] * face[1], n[2] * face[0] - n[0] * face[2], n[0] * face[1] - n[1] * face[0]];
    const off = count === 1 ? 0 : 0.035 + 0.03 * R(), foot = p.map((x, k) => x + face[k] * off);
    addBlade(B, foot, side, face, n, (0.21 + 0.11 * R()) * size * (i ? 0.8 : 1.08), 0.085 + 0.03 * R(), 0.3 + 0.35 * R(), 0.12 + 0.2 * R());
  }
  B.feet.push(p);
}

// The ground's average colour: the blades carry no texture, only this and the ground's own broad tint.
function meanColour(map) {
  const im = map?.image; if (!im || typeof document === 'undefined') return new THREE.Color('#35bd2d');
  const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, 32, 32);
  const d = g.getImageData(0, 0, 32, 32).data, s = [0, 0, 0]; for (let i = 0; i < d.length; i++) if (i % 4 < 3) s[i % 4] += d[i] / 1024 / 255;
  return new THREE.Color().setRGB(s[0], s[1], s[2], THREE.SRGBColorSpace);
}
const mats = new WeakMap(); // grass top material -> blade material (one per colour and style)
export function bladeMaterial({ top, shift = null }) {
  let m = mats.get(top); if (m) return m;
  const t = top.userData.terrain, a = (v) => v.value.toArray();
  m = terrainMaterial({ color: meanColour(top.map), warm: a(t.tbA), cool: a(t.tbB), freq: a(t.tbFreq), amp: t.tbAmp.value, soft: t.tbSoft.value.toArray(), shift, blades: true, sheen: 1, ...top.userData.small });
  m.emissive.copy(top.emissive); m.userData.mapColor = true; // for the Colour wash (parts/makerOptions.js)
  mats.set(top, m); return m;
}

// Where they stand, without drawing anything: [{ p, n, R }]. density per m2.
function scatterSpots(list, share, key, margin, keep) { let spots = []; list.forEach((P, i) => (P.sample ? scatterFree(P.sample, P.area, share, mixInt(key, i), spots) : scatterRect(P, share, key, margin, spots))); return keep ? spots.filter((s) => keep(s.p, s.n)) : spots; }
export const scatter = (patches, { seed = 0, density = 0.16, margin = 0.32, keep = null } = {}) => scatterSpots(patches.map((P) => (P.sphere ? onSphere(P.sphere) : P)), density, bladeSeed(seed), margin, keep);

class Blades extends THREE.Mesh { raycast() {} } // clicks and snapping go through to the ground (a class, so clones keep it)

export function bladesFor(patches, { grass, material, seed = 0, density = 0.16, scale = [1, 1, 1], keep = null, max = 700, margin = 0.32, draw = addTuft } = {}) {
  const key = bladeSeed(seed), list = patches.map((P) => (P.sphere ? onSphere(P.sphere) : P)), area = list.reduce((a, P) => a + (P.area ?? P.w * P.h), 0);
  const soft = max * 0.45, n = area * density, total = n <= soft ? n : soft + (max - soft) * (1 - Math.exp(-(n - soft) / (max - soft))), share = density * total / Math.max(n, 1e-9);
  const spots = scatterSpots(list, share, key, margin, keep);
  if (!spots.length) return null;
  const B = { pos: [], nor: [], col: [], idx: [], feet: [] }; for (const s of spots.slice(0, Math.ceil(max * 1.15))) { draw(B, s); if (draw !== addTuft) B.feet.push(s.p); }
  const [x, y, z] = scale, pos = B.pos, nor = B.nor;
  for (let i = 0; i < pos.length; i += 3) { pos[i] /= x; pos[i + 1] /= y; pos[i + 2] /= z; const a = nor[i] * x, b = nor[i + 1] * y, c = nor[i + 2] * z, l = Math.hypot(a, b, c) || 1; nor[i] = a / l; nor[i + 1] = b / l; nor[i + 2] = c / l; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(B.col, 3)); g.setIndex(B.idx);
  g.computeBoundingSphere(); g.boundingBox = new THREE.Box3().setFromPoints(B.feet.map((p) => new THREE.Vector3(p[0] / x, p[1] / y, p[2] / z)));
  g.userData.worldUV = true;
  const m = new Blades(g, material || bladeMaterial(grass)); m.name = 'grass-blades'; m.castShadow = false; m.receiveShadow = true; m.userData.tufts = B.feet.length;
  return m;
}
