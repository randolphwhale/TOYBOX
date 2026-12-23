// Encounter Grass: a meadow of fat curved grass clumps where wild pals hide. Everything that sways is instanced: one clump shape, many copies, one draw per kind.
// The wind, the shaking spots and the way blades lean aside for a walker all happen in the vertex shader, so a patch costs the same however wild it gets:
//   group.userData.grass = { time, spots: [Vector4(x, z, radius, shake 0..1)], push: [Vector4(x, z, radius, strength 0..1)] }
// The game may write a walker into push[3]; animate() uses the others.
import { Model, THREE, V3, M, TAU, clamp, mix, sstep, rng, paint, softBlobs, skinGrid, ball, tube, loft } from '../worldkit.js';

// blade root, middle, tip, floor, floor edge, seed heads. Tips are always much lighter than any ground they stand on.
export const SURF = {
  grass: { root: 0x1c9f4a, mid: 0x6edc34, tip: 0xeeff5e, floor: 0x4cc63a, edge: 0x8fe24a, seed: 0xfffbe0, seed2: 0xffcf7c },
  sand: { root: 0xc87a34, mid: 0xf5bd4c, tip: 0xfff0a0, floor: 0xe0aa5c, edge: 0xf2cf8a, seed: 0xffffff, seed2: 0xffd9a8 },
  water: { root: 0x0f8f8c, mid: 0x3cd2a4, tip: 0xc8ffc4, floor: 0x2aa69a, edge: 0x6adcc0, seed: 0xd98a4a, seed2: 0xb0663a },
  cave: { root: 0x5a4fa8, mid: 0x8d86e0, tip: 0xc6fff0, floor: 0x9088dc, edge: 0xb8b0f0, seed: 0x9dfff0, seed2: 0x5fd8e8 },
  snow: { root: 0x6fa6dc, mid: 0xb4dcfa, tip: 0xffffff, floor: 0xbcd8f2, edge: 0xf2faff, seed: 0xffd0e0, seed2: 0xff9fc0 },
  sky: { root: 0xa58ce0, mid: 0xf0c0f0, tip: 0xffffff, floor: 0xd8c4f4, edge: 0xf6ecff, seed: 0xfff0a8, seed2: 0xffd060 },
};
const SPOTS = 8, PALS = 6, PUSH = 4, CHUNK = 20;

// ------------------------------------------------------------------ material: soft plant paint that never flips its normals, plus wind
function grassMat() {
  const base = M(0xffffff, { rim: 0.06, side: THREE.DoubleSide }), m = base.clone(), u = { uT: { value: 0 }, uSpot: { value: Array.from({ length: SPOTS }, () => new THREE.Vector4(0, 0, 1, 0)) }, uPush: { value: Array.from({ length: PUSH }, () => new THREE.Vector4(0, 0, 1, 0)) } }, old = base.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    old(s, r); Object.assign(s.uniforms, u);
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    s.vertexShader = `uniform float uT; uniform vec4 uSpot[${SPOTS}]; uniform vec4 uPush[${PUSH}];\n` + s.vertexShader.replace('#include <project_vertex>', `
      vec4 gp = vec4(transformed, 1.0); vec2 at = vec2(0.0);
      #ifdef USE_INSTANCING
        gp = instanceMatrix * gp; at = instanceMatrix[3].xz;
      #endif
      float hi = clamp(gp.y, 0.0, 1.2), k = hi * hi, ph = dot(at, vec2(0.55, 0.38));
      float gust = 0.5 + 0.5 * sin(uT * 1.0472 - ph * 0.8);
      gp.x += k * (0.05 + 0.13 * gust) * sin(uT * 2.0944 - ph * 1.7); gp.z += k * 0.07 * sin(uT * 2.0944 - ph * 1.3 + 1.0); 
      for (int i = 0; i < ${SPOTS}; i++) { vec4 q = uSpot[i]; float f = q.w * (1.0 - smoothstep(q.z * 0.45, q.z, distance(at, q.xy))); float a = at.x * 9.0 + at.y * 7.0; gp.x += hi * f * 0.13 * sin(uT * 31.416 + a); gp.z += hi * f * 0.1 * sin(uT * 25.133 + a * 1.4); }
      for (int i = 0; i < ${PUSH}; i++) { vec4 q = uPush[i]; vec2 d = at - q.xy; float l = max(length(d), 0.02), f = q.w * (1.0 - smoothstep(q.z * 0.3, q.z, l)); gp.xz += d / l * f * hi * 0.6; gp.y -= f * hi * 0.42; }
      vec4 mvPosition = modelViewMatrix * gp; gl_Position = projectionMatrix * mvPosition;`);
  };
  m.customProgramCacheKey = () => 'tbEncounterGrass'; m.userData = { ...base.userData }; return [m, u];
}

// ------------------------------------------------------------------ shapes
class Bag { constructor() { this.p = []; this.n = []; this.c = []; } v(p, n, c) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.c.push(c.r, c.g, c.b); }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(this.p.length / 3 * 2), 2)); return g; } }
// One fat blade: narrow root, broad belly, soft point; folded along the middle and arching over. Leans along `yaw`.
const WIDE = (s) => (s < 0.42 ? mix(0.55, 1, Math.sin(s / 0.42 * Math.PI / 2)) : Math.pow(Math.cos((s - 0.42) / 0.58 * Math.PI / 2), 0.62));
function bladeTo(bag, P, { x = 0, z = 0, yaw = 0, h = 0.7, w = 0.15, bend = 0.3, droop = 0.2, twist = 0, rows = 4, light = 0 }) {
  const D = V3(Math.sin(yaw), 0, Math.cos(yaw)), S0 = V3(D.z, 0, -D.x), root = new THREE.Color(P.root), mid = new THREE.Color(P.mid), tip = new THREE.Color(P.tip), R = [];
  for (let j = 0; j <= rows; j++) {
    const s = Math.pow(j / rows, 0.92), y = h * (s - droop * s * s * s) / (1 - droop * 0.35), o = bend * s * s, dy = h * (1 - 3 * droop * s * s), dO = 2 * bend * s, l = Math.hypot(dy, dO), T = D.clone().multiplyScalar(dO / l).setY(dy / l), a = twist * s, S = S0.clone().multiplyScalar(Math.cos(a)).addScaledVector(D, Math.sin(a));
    const N = V3().crossVectors(T, S).normalize(); if (N.y < 0) N.multiplyScalar(-1); const c = V3(x, y, z).addScaledVector(D, o), W = w * WIDE(s) / 2, fold = W * 0.55;
    const up = N.clone().multiplyScalar(0.3).add(V3(0, 0.8, 0)).addScaledVector(D, 0.22), q = clamp(s * 1.02 + light), col = q < 0.5 ? root.clone().lerp(mid, sstep(0, 0.5, q)) : mid.clone().lerp(tip, sstep(0.5, 1, q));
    R.push([[c.clone().addScaledVector(S, -W).addScaledVector(N, fold), up.clone().addScaledVector(S, 0.3).normalize(), col], [c, up.clone().normalize(), col.clone().multiplyScalar(0.84)], [c.clone().addScaledVector(S, W).addScaledVector(N, fold), up.clone().addScaledVector(S, -0.3).normalize(), col.clone().multiplyScalar(0.95)]]);
  }
  for (let j = 0; j < rows; j++) for (const i of [0, 1]) { const a = R[j][i], b = R[j][i + 1], c = R[j + 1][i + 1], d = R[j + 1][i]; bag.v(...a); bag.v(...b); if (j === rows - 1) bag.v(...R[rows][1]); else { bag.v(...c); bag.v(...a); bag.v(...c); bag.v(...d); } }
}
// A clump: outer blades arching away, inner ones standing. About 0.8 m tall, 0.75 m across.
function clumpGeo(P, kind, seed) {
  const R = rng(seed), bag = new Bag(), [out, inn, rows] = { rim: [5, 2, 4], field: [4, 2, 3], wide: [4, 1, 3], low: [5, 0, 3] }[kind];
  for (let i = 0; i < out; i++) { const a = (i + (R() - 0.5) * 0.5) / out * TAU, k = R(); bladeTo(bag, P, { x: Math.sin(a) * 0.06, z: Math.cos(a) * 0.06, yaw: a, h: mix(0.56, 0.74, k), w: mix(0.22, 0.27, R()), bend: mix(0.4, 0.52, R()), droop: mix(0.46, 0.58, R()), twist: (R() - 0.5) * 0.8, rows, light: -0.02 }); }
  for (let i = 0; i < inn; i++) { const a = (i + 0.3 + (R() - 0.5) * 0.5) / inn * TAU; bladeTo(bag, P, { x: Math.sin(a) * 0.03, z: Math.cos(a) * 0.03, yaw: a, h: mix(0.84, 1.0, i / Math.max(1, inn - 1)), w: mix(0.19, 0.22, R()), bend: mix(0.2, 0.38, R()), droop: 0.26, twist: (R() - 0.5) * 1.1, rows, light: 0.05 }); }
  return bag.geo();
}
function tinted(g, fn) { g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, c = new Float32Array(p.count * 3), k = new THREE.Color(); for (let i = 0; i < p.count; i++) { k.set(fn(p.getX(i), p.getY(i), p.getZ(i))); c.set([k.r, k.g, k.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }
// Foxtail: a bowed stem with a plump, ridged plume.
function seedGeos(P) {
  const A = new THREE.Color(P.root), B = new THREE.Color(P.tip), S = new THREE.Color(P.seed2), T = new THREE.Color(P.seed), k = new THREE.Color();
  const stem = tube([[0, 0, 0], [0, 0.4, 0.03], [0, 0.76, 0.11]], 0.024, 0.024, { seg: 4, rings: 4, caps: false }), g1 = tinted(stem, (x, y) => k.copy(A).lerp(B, y));
  const w = [0.03, 0.085, 0.1, 0.09, 0.062, 0.008], plume = tube([[0, 0.7, 0.09], [0, 0.84, 0.15], [0, 0.95, 0.25], [0, 0.98, 0.37]], (v) => w[Math.round(v * 5)] , (v) => w[Math.round(v * 5)], { seg: 7, rings: 5, caps: false }), g2 = tinted(plume, (x, y, z) => k.copy(S).lerp(T, sstep(0.08, 0.3, z)));
  for (const g of [g1, g2]) { const N = g.attributes.normal, v = V3(); for (let i = 0; i < N.count; i++) { v.fromBufferAttribute(N, i).multiplyScalar(0.6).add(V3(0, 0.75, 0)).normalize(); N.setXYZ(i, v.x, v.y, v.z); } }
  const out = new THREE.BufferGeometry(); for (const [n, s] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) out.setAttribute(n, new THREE.Float32BufferAttribute([...g1.attributes[n].array, ...g2.attributes[n].array], s)); return out;
}

// ------------------------------------------------------------------ where things grow (metres, never stretched)
const inset = (x, z, w, d, r) => { const a = Math.abs(x) - w / 2 + r, b = Math.abs(z) - d / 2 + r; return -(Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r); }; // distance in from the edge
function edge(w, d, r, u) { // point at u 0..1 round a rounded rectangle, with its outward direction
  const L = [d - 2 * r, Math.PI * r / 2, w - 2 * r, Math.PI * r / 2], per = 2 * (L[0] + L[1] + L[2] + L[3]); let s = ((u % 1) + 1) % 1 * per, side = 0; while (s > L[side % 4] && side < 8) { s -= L[side % 4]; side++; }
  const X = w / 2, Z = d / 2, q = side % 4, f = side >= 4 ? -1 : 1; let p, n;
  if (q === 0) { p = [X, Z - r - s]; n = 0; } else if (q === 1) { n = s / r; p = [X - r + Math.cos(n) * r, -Z + r - Math.sin(n) * r]; } else if (q === 2) { p = [X - r - s, -Z]; n = Math.PI / 2; } else { n = Math.PI / 2 + s / r; p = [-X + r + Math.cos(n) * r, -Z + r - Math.sin(n) * r]; }
  return { x: p[0] * f, z: p[1] * f, nx: Math.cos(n) * f, nz: -Math.sin(n) * f, per };
}
function plan(opts = {}) {
  const [w, , d] = opts.size || [8, 1, 8], R = rng(41), r = Math.min(1.3, Math.min(w, d) * 0.36), E = Math.min(0.42, Math.min(w, d) * 0.2), rim = [], field = [], seeds = [], nests = [], area = w * d;
  const nw = Math.max(1, Math.round(w / 3.4)), nd = Math.max(1, Math.round(d / 3.4)), all = [];
  for (let i = 0; i < nw; i++) for (let j = 0; j < nd; j++) if (nw * nd < 2 || (i + j) % 2 === 0) all.push([((i + 0.5) / nw - 0.5) * (w - 1.6) + (nw > 1 ? (R() - 0.5) * 0.7 : 0.1), ((j + 0.5) / nd - 0.5) * (d - 1.6) + (nd > 1 ? (R() - 0.5) * 0.7 : 0.1)]);
  const step = Math.max(1, all.length / PALS); for (let i = 0; i < all.length && nests.length < PALS; i += step) nests.push({ x: all[Math.floor(i)][0], z: all[Math.floor(i)][1], yaw: (R() - 0.5) * 0.7 });
  const clear = (x, z, k) => nests.every((n) => Math.hypot(x - n.x, z - n.z) > k);
  // hedge of big clumps round the rim, leaning out, with a second, looser row just inside
  const per = edge(w, d, r, 0).per, n1 = Math.max(6, Math.round((per - TAU * E) / 0.5));
  for (let i = 0; i < n1; i++) { const q = edge(w - 2 * E, d - 2 * E, Math.max(0.05, r - E), (i + (R() - 0.5) * 0.35) / n1), s = i % 3 === 1 ? mix(0.7, 0.82, R()) : mix(0.92, 1.1, R()), inn = (R() * 0.12); if (clear(q.x, q.z, 0.5)) rim.push({ x: q.x - q.nx * inn, z: q.z - q.nz * inn, s, a: R() * TAU, lean: [q.nx * 0.16, q.nz * 0.16] }); }
  // the inside: scattered evenly at a fixed spacing, in gentle waves of tall and short. Very large fields open up a little so the count stays in hand.
  const g = 0.6 * Math.max(1, Math.sqrt(area / 500)), cells = new Map(), key = (x, z) => `${Math.floor(x / g)},${Math.floor(z / g)}`, tries = Math.round(area / (g * g) * 14), hero = (x, z) => 0.5 + 0.5 * Math.sin(x * 1.15 + 0.6 * Math.sin(z * 0.9)) * Math.sin(z * 1.3 + 1);
  for (let i = 0; i < tries; i++) { const x = (R() - 0.5) * w, z = (R() - 0.5) * d, a = R() * TAU, f = R(), v = R(); if (inset(x, z, w, d, r) < E + 0.4 || !clear(x, z, 0.8)) continue; const cx = Math.floor(x / g), cz = Math.floor(z / g); let ok = true; for (let q = -1; q <= 1 && ok; q++) for (let k = -1; k <= 1 && ok; k++) for (const o of cells.get(`${cx + q},${cz + k}`) || []) if (Math.hypot(o.x - x, o.z - z) < g) { ok = false; break; }
    if (!ok) continue; const o = { x, z, s: mix(0.66, 0.98, hero(x, z) * 0.7 + v * 0.3) * Math.min(1.3, g / 0.6), a, lean: [0, 0] }, c = key(x, z); (cells.get(c) || cells.set(c, []).get(c)).push(o); field.push(o); if (f < 0.1) seeds.push({ x: x + 0.12, z: z + 0.1, s: mix(0.92, 1.02, v), a: v * 40 }); }
  // each hiding place: a ring of tall clumps with a gap in front, low blades across the gap
  const low = []; for (const n of nests) for (let i = 0; i < 7; i++) { const a = n.yaw + Math.PI + (i - 3) * 0.74, k = Math.abs(i - 3); rim.push({ x: n.x + Math.sin(a) * 0.5, z: n.z + Math.cos(a) * 0.5, s: [1.0, 0.95, 0.85, 0.66][k], a: a * 3.1 + i, lean: [Math.sin(a) * 0.12, Math.cos(a) * 0.12] }); }
  for (let i = 0; i < Math.max(2, Math.round(per / 4.2)); i++) { const q = edge(w - 2 * E, d - 2 * E, Math.max(0.05, r - E), (i + 0.2 + R() * 0.5) / Math.max(2, Math.round(per / 4.2))); if (clear(q.x, q.z, 0.8)) seeds.push({ x: q.x, z: q.z, s: 1, a: Math.atan2(q.nx, q.nz) + (R() - 0.5) }); }
  return { w, d, r, rim, field, low, seeds, nests, per };
}

// copies of one shape, split into tiles so the camera can skip the ones behind it
function sow(root, geo, mat, list, name, box, R) {
  const tiles = new Map(); for (const q of list) { const k = `${Math.floor(q.x / CHUNK + 0.5)},${Math.floor(q.z / CHUNK + 0.5)}`; (tiles.get(k) || tiles.set(k, []).get(k)).push(q); }
  geo.boundingBox = box; const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), ql = new THREE.Quaternion(), c = new THREE.Color();
  for (const L of tiles.values()) { const im = new THREE.InstancedMesh(geo, mat, L.length), b = new THREE.Box3(); im.name = name; im.castShadow = false; im.receiveShadow = true;
    L.forEach((o, i) => { q4.setFromAxisAngle(V3(0, 1, 0), o.a); if (o.lean) { const l = Math.hypot(...o.lean); if (l) q4.premultiply(ql.setFromAxisAngle(V3(o.lean[1] / l, 0, -o.lean[0] / l), l)); } im.setMatrixAt(i, m4.compose(V3(o.x, 0.02, o.z), q4, V3(o.s, o.s, o.s))); const k = mix(0.93, 1.09, R()); im.setColorAt(i, c.setRGB(k * mix(0.95, 1.04, R()), k, k * 0.98)); b.expandByPoint(V3(o.x, 0, o.z)); });
    im.boundingSphere = b.expandByScalar(1.1).getBoundingSphere(new THREE.Sphere()); root.add(im); }
}

// ------------------------------------------------------------------ the pal that hides: only a shy silhouette with bright eyes
function shy(m, name, i, mat) {
  const EARS = i % 3, n = m.node(name), k = new THREE.Color(), A = new THREE.Color([0x5a4aa8, 0x2f6aa8, 0xc0508e][i % 3]), B = new THREE.Color([0x8f7ae6, 0x5aa4ea, 0xff96c8][i % 3]), hue = (y) => k.copy(A).lerp(B, sstep(-0.1, 0.32, y));
  m.add(tinted(loft([[-0.3, 0.24, 0.22], [-0.1, 0.3, 0.27], [0.08, 0.29, 0.26], [0.2, 0.2, 0.18], [0.26, 0.02, 0.02]], { seg: 14, rings: 9, capA: false, capB: false }), (x, y) => hue(y)), mat, { in: n, ao: false });
  for (const s of [-1, 1]) {
    const e = EARS === 0 ? { r: 0.1, h: 0.3, t: 0.03, x: 0.14, z: -0.3 } : EARS === 1 ? { r: 0.1, h: 0.17, t: 0.06, x: 0.19, z: -0.45 } : { r: 0.1, h: 0.24, t: 0.005, x: 0.17, z: -0.3 };
    m.add(tinted(loft([[-0.06, e.r * 0.8, 0.05], [e.h * 0.35, e.r, 0.055], [e.h * 0.75, e.r * 0.72, 0.045], [e.h, e.t, e.t * 0.7]], { seg: 8, rings: 6 }), (x, y) => hue(0.1 + y)), mat, { in: n, p: [s * e.x, 0.17, -0.02], r: [-0.08, 0, s * e.z], ao: false });
  }
  const eyes = m.node(name + 'Eyes', [0, 0.05, 0.2], n);
  for (const s of [-1, 1]) { m.add(ball(1, 12, 8, 0.085, 0.108, 0.05), mat, { in: eyes, p: [s * 0.105, 0, 0.035], r: [-0.12, s * 0.3, 0], tone: 0xffffff, ao: false, shade: 1.25 }); m.add(ball(1, 9, 6, 0.045, 0.062, 0.03), mat, { in: eyes, p: [s * 0.1, 0.004, 0.071], r: [-0.12, s * 0.3, 0], tone: 0x2a2148, ao: false }); m.add(ball(0.019, 6, 4), mat, { in: eyes, p: [s * 0.1 + 0.02, 0.03, 0.094], tone: 0xffffff, ao: false, shade: 1.3 }); }
  for (const s of [-1, 1]) m.add(ball(1, 7, 4, 0.045, 0.03, 0.02), mat, { in: n, p: [s * 0.205, -0.055, 0.2], r: [0, s * 0.75, 0], tone: 0xff9ac0, ao: false, shade: 1.15 });
  return n;
}

const frac = (x) => ((x % 1) + 1) % 1;
const CYCLE = 6;
export default {
  id: 'bt_zone', label: 'Encounter Grass', family: 'Pets, quests and exploration', size: [8, 1, 8],
  build(opts = {}) {
    const S = plan(opts), P = SURF[opts.surface] || SURF.grass, m = new Model(), R = rng(8), { w, d } = S, toy = M(0xffffff, { rim: 0.3, emissive: 0xffffff, glow: 0.06 });
    // floor: a soft, scalloped carpet two or three centimetres thick
    const tex = paint('bt-zone-floor', 128, 128, 2, (g, a, b) => { g.fillStyle = '#f0f4ec'; g.fillRect(0, 0, a, b); softBlobs(g, a, b, 6, 40, 8, 26, ['#6fa080', '#ffffff'], 0.22); });
    const n = Math.round(S.per / 0.42), seg = n * 4, F = new THREE.Color(P.floor), G = new THREE.Color(P.edge), rows = [[-0.03, 0], [0.0, 0.022], [0.09, 0.04], [0.42, 0.03], [Math.min(w, d) * 0.3, 0.03]];
    const fl = skinGrid(seg, rows.length - 1, (u, v) => { const [e, y] = rows[Math.round(v * (rows.length - 1))], sc = e < 0.2 ? 0.075 * (1 - Math.abs(Math.sin(u * n * Math.PI))) : 0, r = Math.max(0.05, S.r - e), q = edge(w - 2 * e, d - 2 * e, r, u); return V3(q.x - q.nx * sc, y, q.z - q.nz * sc); }, { capB: true });
    const uv = fl.attributes.uv, fp = fl.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, fp.getX(i), fp.getZ(i));
    m.add(tinted(fl, (x, y, z) => new THREE.Color().copy(G).lerp(F, sstep(0.05, 0.32, inset(x, z, w, d, S.r)))), M(0xffffff, { tex }), { ao: false, shadow: false });
    if (!opts.dash) S.nests.forEach((q, i) => { const o = shy(m, 'shy' + i, i + (opts.surface === 'cave' || opts.surface === 'sky' ? 2 : 0), toy); o.position.set(q.x, 0, q.z); o.rotation.y = q.yaw; });
    if (opts.dash) shy(m, 'dash0', 0, toy);
    const g = m.done({ ao: 0 }), [mat, u] = grassMat(), box = new THREE.Box3(V3(-w / 2, 0, -d / 2), V3(w / 2, 1, d / 2));
    sow(g, clumpGeo(P, 'rim', 5), mat, S.rim, 'rim', box, R);
    if (S.field.length) sow(g, clumpGeo(P, w * d > 150 ? 'wide' : 'field', 12), mat, S.field, 'field', box, R);
    if (S.seeds.length) sow(g, seedGeos(P), mat, S.seeds, 'seeds', box, R);
    g.userData.grass = { time: u.uT, spots: u.uSpot.value, push: u.uPush.value, plan: S, lift: P }; return g;
  },
  animate(g, t, opts = {}) {
    const G = g.userData.grass; if (!G) return; G.time.value = t; const S = G.plan;
    S.nests.forEach((q, i) => {
      const o = g.getObjectByName('shy' + i), e = g.getObjectByName(`shy${i}Eyes`); if (!o) return;
      const f = frac(t / CYCLE + 0.18 + i * 0.37), up = sstep(0.16, 0.22, f) * (1 - sstep(0.8, 0.84, f)), shake = sstep(0, 0.03, f) * (1 - sstep(0.16, 0.24, f)) + 0.8 * sstep(0.78, 0.8, f) * (1 - sstep(0.86, 0.94, f));
      const sy = mix(0.3, 1, up) + 0.12 * Math.sin(Math.PI * clamp((f - 0.16) / 0.1)); o.visible = up > 0.01; o.position.y = 0.31 * sy + 0.13 * up; o.rotation.set(0, q.yaw + up * 0.45 * (sstep(0.36, 0.4, f) - 2 * sstep(0.5, 0.55, f) + sstep(0.66, 0.7, f)), 0.05 * Math.sin(t * TAU) * shake); o.scale.set(mix(0.8, 1, up), sy, mix(0.8, 1, up));
      const blink = [0.3, 0.46, 0.485, 0.62].some((b) => Math.abs(f - b) < 0.011); e.scale.y = blink ? 0.12 : 1;
      if (G.spots[i]) G.spots[i].set(q.x, q.z, 1.15, shake);
    });
    const dash = g.getObjectByName('dash0'); if (dash) { // one pal on the run, parting the grass in a lazy figure of eight
      const a = t / 6 * TAU, X = S.w / 2 - 1.3, Z = S.d / 2 - 1.3, pos = (b) => [Math.sin(b) * X, Math.sin(b * 2) * Z * 0.7], [x, z] = pos(a), [x1, z1] = pos(a + 0.02); dash.position.set(x, 0.36 + 0.12 * Math.abs(Math.sin(t * TAU * 2)), z); dash.rotation.set(0.1, Math.atan2(x1 - x, z1 - z), 0);
      G.push[0].set(x, z, 1.05, 1); const b1 = pos(a - 0.16), b2 = pos(a - 0.32); G.push[1].set(b1[0], b1[1], 0.8, 0.6); G.push[2].set(b2[0], b2[1], 0.65, 0.28); G.spots[SPOTS - 1].set(b1[0], b1[1], 1.2, 0.5);
    }
  },
  variants: [{ label: 'Standard meadow', opts: {} }, { label: 'A pal on the run', opts: { dash: true } }, { label: 'Small tuft', opts: { size: [3, 1, 3] } }, { label: 'Long verge', opts: { size: [14, 1, 3] } }, { label: 'Big field', opts: { size: [16, 1, 12] } }, { label: 'Sand', opts: { surface: 'sand' } }, { label: 'Water reeds', opts: { surface: 'water' } }, { label: 'Cave', opts: { surface: 'cave' } }, { label: 'Snow', opts: { surface: 'snow' } }, { label: 'Sky', opts: { surface: 'sky' } }],
  hitbox: (opts = {}) => { const [w, , d] = opts.size || [8, 1, 8]; return [{ type: 'box', size: [w, 1, d], sensor: true, note: 'wild pals live here; walk straight through the grass' }]; },
  notes: 'A lush patch of fat, curling grass, brighter than the ground and thickest round the edge, with a few fluffy seed heads. Some spots shake, then a shy pal pops up its ears and eyes, looks round and ducks again. Blades sway in the wind and lean aside for anyone wading through. Nothing is solid. A bigger patch grows more grass instead of stretching it.',
};
