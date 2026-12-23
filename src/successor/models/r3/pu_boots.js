// Zoom Boots. The pickup is one tall red boot, leaning forward as if pushing off. Three parts and one accent: the red boot, a plain thick
// yellow cuff, a plain white sole with one step for the heel, and a yellow bolt each side.
//
// The boots on Pip are a separate model in _pu_boots_worn.js. What this file shares with it, and with anything else in the same style:
//   RED, WHITE, YELLOW, SHADE   the three main colours and every shade
//   bootMap()                   the painted 256 px texture. MAP gives its areas in pixels from the top left, [x, y, w, h]:
//                               upper (across: heel, side, toe, side, heel; up: sole to cuff), sole (up: white to the top edge, then the ledge),
//                               cuff (up: underside, face, fold, then from 0.66 the lining), tread (the underside), bolt
//   leatherMat(), trimMat()     leather (upper) and everything else. Two draws for a boot
//   UPPER, ringAt(row, u, out)  the form of the leather: rings from the heel line to the toe line, so a shorter boot can drop the top rows
//   upperGeo(), soleGeo(), cuffGeo(topRow, y), boltGeo(upper, side)   the parts, in metres, sole at y = 0, +Z the toe, +X the outside
//
// CHANGED when the detail came down (for the worn boots to follow):
//   Gone: cuff stitches, groove, hem line and front notch; heel strap; toe cap seam; ankle wrinkles; painted highlights and dark lines; the
//   painted shadow round the bolt; the crimson tread and its lugs (the sole is white all over, underside included); the sole's groove.
//   The leather is RED with one shade, SHADE.redDark, low down and under the cuff. Sole, cuff and bolt are one flat colour each, with one
//   shade on what faces down. The bolt is a whole bolt with its own top, clear of the cuff, not a strip that runs up under it.
//   SHADE.redShine, redLight, redDeep and yellowLight are not used here any more; they stay only for _pu_boots_worn.js.
//   The texture areas and the heights inside them are where they were, so old UVs still land on the right colour.
import * as K from '../kit.js';
import { wornViews } from './_pu_boots_worn.js';
const { V3, THREE, sstep, mix, clamp, TAU } = K;
// ---------- main colours, and every shade made from them
export const RED = '#ee2630', WHITE = '#fff4e0', YELLOW = '#ffc51e';
const C = (h) => new THREE.Color(h);
export const SHADE = {
  redDark: '#b8142f', whiteDark: '#e8cdb4', yellowDark: '#f39310', yellowDeep: '#b85410', lining: '#7c0f2c',
  redShine: '#ffb09a', redLight: '#ff6448', redDeep: '#6e0a30', yellowLight: '#ffe873',
};

// ---------- the form. Metres, sole on y = 0, +Z the toe, +X the outside
// angles round the boot: 0 the heel, 0.5 the toe. Closer together where the outline turns
const whole = (h) => [...h, ...h.slice(1, -1).reverse().map((a) => 1 - a)];
const RIM = whole([0, 0.07, 0.14, 0.2, 0.28, 0.345, 0.4, 0.45, 0.5]), SRIM = whole([0, 0.06, 0.115, 0.158, 0.176, 0.27, 0.335, 0.38, 0.42, 0.46, 0.5]);
// a ring may lean: it runs from a point on the heel line [z, y] to a point on the toe line [z, y], with a half width at the heel and at the ball
export const UPPER = [
  [-0.276, 0.120, 0.318, 0.130, 0.128, 0.174, 2.6],
  [-0.290, 0.186, 0.337, 0.194, 0.138, 0.183, 2.5],
  [-0.286, 0.232, 0.322, 0.250, 0.137, 0.177, 2.5],
  [-0.281, 0.264, 0.276, 0.297, 0.136, 0.164, 2.45],
  [-0.275, 0.300, 0.196, 0.320, 0.135, 0.146, 2.35],
  [-0.266, 0.350, 0.048, 0.342, 0.132, 0.126, 2.2],
  [-0.262, 0.450, 0.010, 0.415, 0.132, 0.124, 2.0],
  [-0.273, 0.604, 0.031, 0.618, 0.146, 0.143, 2.0],
];
export function ringAt([zb, yb, zf, yf, wb, wf, e], u, o = 0) {
  const a = u * TAU, s = Math.sin(a), c = -Math.cos(a), r = Math.pow(Math.pow(Math.abs(s), e) + Math.pow(Math.abs(c), e), -1 / e), k = (c * r + 1) / 2;
  const len = (zf - zb) / 2 + o, w = mix(wb, wf, sstep(0.1, 0.75, k)) + o;
  return V3(s * r * w - 0.022 * sstep(0.02, 0.32, mix(zb, zf, k)), mix(yb, yf, k), (zb + zf) / 2 + c * r * len);
}
const VS = (() => { const l = [0]; for (let i = 1; i < UPPER.length; i++) { const a = UPPER[i - 1], b = UPPER[i]; l.push(l[i - 1] + (Math.hypot(a[0] - b[0], a[1] - b[1]) + Math.hypot(a[2] - b[2], a[3] - b[3])) / 2); } return l.map((x) => x / l.at(-1)); })();

// rings of points -> skin. rows: [[point, u, v], ...] with one point more than there are sides, so the texture can close. Normals are
// shared across edges softer than `deg` and weighted by area squared: a wide face stays flat, only the narrow bevel turns the light
function skin(rows, deg) {
  const P = [], N = [], T = [], n = rows[0].length - 1, m = rows.length - 1, cos = Math.cos(deg * Math.PI / 180), F = [];
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const [a, b, c, d] = [rows[j][i][0], rows[j][i + 1][0], rows[j + 1][i][0], rows[j + 1][i + 1][0]], f = c.clone().sub(b).cross(d.clone().sub(a)), A = f.length() || 1e-9; F.push([f.divideScalar(A), A * A]); }
  const normal = (j, i, me) => { const s = V3(); for (const y of [j - 1, j]) for (const x of [i - 1, i]) if (y >= 0 && y < m) { const [f, w] = F[y * n + ((x + n) % n)]; if (f.dot(me) > cos) s.addScaledVector(f, w); } return s.normalize(); };
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) for (const t of [[[0, 0], [1, 1], [0, 1]], [[0, 0], [1, 0], [1, 1]]]) {
    const q = t.map(([y, x]) => rows[j + y][i + x]); if (q[0][0].distanceTo(q[1][0]) < 1e-6 || q[1][0].distanceTo(q[2][0]) < 1e-6 || q[0][0].distanceTo(q[2][0]) < 1e-6) continue;
    for (const [y, x] of t) { const [p, u, v] = rows[j + y][i + x], k = normal(j + y, i + x, F[j * n + i][0]); P.push(p.x, p.y, p.z); N.push(k.x, k.y, k.z); T.push(u, v); }
  }
  return geo(P, N, T);
}
const geo = (P, N, T) => { const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', P, 3], ['normal', N, 3], ['uv', T, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); return K.weld(g); };

// ---------- the painted texture, 256 px. Calm on purpose: one colour and one shade for each material
const PX = 256;
export const MAP = { upper: [0, 0, 256, 124], sole: [0, 126, 256, 34], cuff: [0, 162, 256, 40], tread: [0, 204, 124, 52], bolt: [128, 204, 128, 52] };
const inMap = ([x, y, w, h], u, v) => [(x + 0.5 + u * (w - 1)) / PX, 1 - (y + h - 0.5 - v * (h - 1)) / PX]; // v up
function paintUpper(g) {
  const [X, Y, W, H] = MAP.upper, im = g.createImageData(W, H), c = C(RED), D = C(SHADE.redDark), q = C(RED);
  for (let i = 0; i < W; i++) { const Q = UPPER.map((r) => ringAt(r, i / (W - 1)).y); for (let j = 0; j < H; j++) {
    const v = 1 - j / (H - 1); let k = 0; while (k < VS.length - 2 && v > VS[k + 1]) k++; const y = mix(Q[k], Q[k + 1], (v - VS[k]) / (VS[k + 1] - VS[k]));
    q.copy(c).lerp(D, Math.max(0.9 * sstep(0.26, 0.13, y), 0.9 * sstep(0.485, 0.57, y))).convertLinearToSRGB(); im.data.set([q.r * 255, q.g * 255, q.b * 255, 255], (j * W + i) * 4);
  } }
  g.putImageData(im, X, Y);
}
function paintAll(g) {
  const S = SHADE, band = ([x, y, w, h], a, b, c) => { g.fillStyle = c; g.fillRect(x, y + h * (1 - b) - (b === 1 ? 1 : 0), w, h * (b - a) + 1.5); };
  g.fillStyle = RED; g.fillRect(0, 0, PX, PX); paintUpper(g);
  band(MAP.sole, 0, 1, WHITE); band(MAP.tread, 0, 1, S.whiteDark);
  band(MAP.cuff, 0.66, 1, S.lining); band(MAP.cuff, 0.12, 0.66, YELLOW); band(MAP.cuff, 0, 0.12, S.yellowDark);
  band(MAP.bolt, 0, 1, YELLOW); g.fillStyle = S.yellowDark; g.fillRect(MAP.bolt[0], 250, 6, 6); // the corner is the bolt's edge
}
let TEX; export const bootMap = () => (TEX ??= K.paint(PX, PX, paintAll));

// ---------- the parts
export const upperGeo = () => skin(UPPER.map((r, j) => [...RIM, 1].map((u) => [ringAt(r, u % 1), ...inMap(MAP.upper, u, VS[j])])), 80);
// the sole: one white slab that sticks out all round, with a step for the heel. The toe springs up
const LINE = [-0.274, 0, 0.322, 0, 0.128, 0.170, 2.6];
const floorAt = (z) => (z < -0.13 ? 0 : 0.042) + 0.026 * sstep(0.14, 0.34, z), topAt = (z) => 0.134 + 0.016 * sstep(0.1, 0.33, z);
export function soleGeo() {
  const prof = [[0.029, 0, 0], [0.039, -0.016, 0.6], [0.030, 0, 0.8], [-0.024, 0, 1]];
  const ring = (o, h, j) => [...SRIM, 1].map((u) => { const p = ringAt(LINE, u % 1, o), z = ringAt(LINE, u % 1).z; p.y = j ? topAt(z) + h : floorAt(z); return p; });
  const rows = prof.map(([o, h, v], j) => ring(o, h, j).map((p, i) => [p, ...inMap(MAP.sole, SRIM[i] ?? 1, v)])), L = rows[0].map((q) => q[0]), N = SRIM.length, P = [], T = [], I = [];
  for (let i = 0; i <= N / 2; i++) for (const p of [L[i], L[(N - i) % N]]) { P.push(p.x, p.y, p.z); T.push(...inMap(MAP.tread, 0.5, 0.5)); }
  for (let i = 0; i < N / 2; i++) I.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); b.setIndex(I);
  return K.merge([skin(rows, 60), K.crease(b, 20)]);
}
// the cuff: leather folded over, so it has a lower edge that stands off the boot, a thick top and a dark inside
export function cuffGeo(R = UPPER.at(-1), y = 0.60) {
  const N = 16, row = [R[0], 0, R[2], 0, R[4], R[5], 2], mz = (R[0] + R[2]) / 2;
  const prof = [[-0.006, -0.026, 0], [0.046, -0.038, 0.1], [0.050, -0.026, 0.2], [0.042, 0.092, 0.5], [0.024, 0.112, 0.6], [-0.018, 0.112, 0.64], [-0.034, -0.05, 1]];
  const rows = prof.map(([o, h, v]) => Array.from({ length: N + 1 }, (_, i) => { const u = i / N, p = ringAt(row, u % 1, o); p.y = y + h - (p.z - mz) * mix(0.02, 0.17, clamp((h + 0.03) / 0.14, 0, 1)); return [p, ...inMap(MAP.cuff, u, v)]; }));
  const c = V3(0, y - 0.06, mz); rows.push(rows[0].map((_, i) => [c, ...inMap(MAP.cuff, i / N, 1)])); return skin(rows, 48);
}
// the bolt: one thick piece of yellow leather laid round the side of `on`. side: 1 outside, -1 inside. [distance round the shaft from its middle, y]
export const BOLT = [[-0.056, 0.530], [0.046, 0.530], [0.010, 0.415], [0.078, 0.415], [-0.062, 0.172], [-0.030, 0.336], [-0.106, 0.336]];
const MID = -0.124, WRAP = 0.136; // the middle of the shaft and its radius
export function boltGeo(on, side, { thick = 0.012 } = {}) {
  const m = new THREE.Mesh(on, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), rc = new THREE.Raycaster(), N = on.attributes.normal; m.updateMatrixWorld(true);
  const lay = ([z, y]) => { const a = z / WRAP; rc.set(V3(0, y, MID), V3(side * Math.cos(a), 0, Math.sin(a))); const h = rc.intersectObject(m)[0], f = h.face, w = THREE.Triangle.getBarycoord(h.point, ...[f.a, f.b, f.c].map((i) => V3().fromBufferAttribute(on.attributes.position, i)), V3()); return [h.point, V3().addScaledVector(V3().fromBufferAttribute(N, f.a), w.x).addScaledVector(V3().fromBufferAttribute(N, f.b), w.y).addScaledVector(V3().fromBufferAttribute(N, f.c), w.z).normalize()]; };
  const mid = (a, b, t = 0.5) => [mix(a[0], b[0], t), mix(a[1], b[1], t)], [A, B, D, E, F, G, H] = BOLT, AB = mid(A, B), GH = mid(G, H), c1 = mid(D, H), [e1, e2] = [0.35, 0.7].map((t) => mid(E, F, t)), g1 = mid(G, F, 0.45);
  const rim = [A, AB, B, D, E, e1, e2, F, g1, G, GH, H], P = [], NN = [], T = [], face = inMap(MAP.bolt, 0.5, 0.5), edge = [129 / PX, 1 - 253 / PX];
  const put = (q, lift, out, u) => { const [p, n] = lay(q), k = out || n; p.addScaledVector(n, lift); P.push(p.x, p.y, p.z); NN.push(k.x, k.y, k.z); T.push(...u); };
  const tri = (l) => { for (const f of side > 0 ? l : [l[0], l[2], l[1]]) f(); };
  for (const t of [[A, AB, H], [AB, c1, H], [AB, B, D], [AB, D, c1], [H, c1, GH], [GH, c1, G], [c1, D, e1], [D, E, e1], [G, c1, e1], [G, e1, g1], [g1, e1, e2], [g1, e2, F]]) tri(t.map((q) => () => put(q, thick, null, face)));
  rim.forEach((q, i) => { const w = rim[(i + 1) % rim.length], n = lay(mid(q, w))[1], o = lay(w)[0].sub(lay(q)[0]).cross(n).multiplyScalar(side).normalize().addScaledVector(n, 1.2).normalize(), f = (r, l) => () => put(r, l, o, edge);
    tri([f(q, -0.01), f(w, -0.01), f(w, thick)]); tri([f(q, -0.01), f(w, thick), f(q, thick)]); });
  return geo(P, NN, T);
}
let LEATHER, TRIM;
export const leatherMat = () => (LEATHER ??= K.mat('#ffffff', { finish: 'satin', map: bootMap(), spec: 0.015, sharp: 8, env: 0, rim: 0.05, emissive: '#6a0840', glow: 0.12, glowMap: false }));
export const trimMat = () => (TRIM ??= K.mat('#ffffff', { finish: 'matte', map: bootMap(), spec: 0.012, env: 0, rim: 0.03, emissive: '#ff9a50', glow: 0.1 }));

// The boot casts its shadow as if a little thinner, and the cuff no wider than the shaft: no ragged stripes under the cuff or on the ledge
const caster = () => { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `float q = position.y > 0.5 ? 0.74 : 0.9, c = position.y > 0.3 ? ${MID} : 0.02; vec3 transformed = vec3(position.x * q, position.y, c + (position.z - c) * q);`); }; m.customProgramCacheKey = () => 'pu_boots_shadow'; return m; };
let CAST;
// ---------- the pickup
const FLOAT = 0.24, BIG = 1.1, TILT = 0.15; // it leans forward, as if pushing off
function buildPickup() {
  const M = new K.Model('pu_boots'), up = upperGeo(); M.joint('spin', null, [0, FLOAT, 0]);
  const trim = K.merge([soleGeo(), cuffGeo(), boltGeo(up, 1), boltGeo(up, -1)]);
  for (const [g, m, name] of [[up, leatherMat(), 'leather'], [trim, trimMat(), 'trim']]) M.add(g, m, 'spin', { name, s: BIG, p: [0, 0, -0.02], r: [TILT, 0, 0] }).customDepthMaterial = CAST ??= caster();
  return M.bake();
}
function animatePickup(g, t) { const J = g.userData.model.rest(); J.spin.position.y = FLOAT + Math.sin(t * 2.4) * 0.05; J.spin.rotation.y = 0.35 + t * 1.8; }

// ---------- the boots on Pip: a separate model, in its own file
export { wearBoots, keepUp, zoomRun, zoomKick, KICK } from './_pu_boots_worn.js';

export default {
  id: 'pu_boots', label: 'Zoom Boots', family: 'Powers', old: 'pu_boots',
  blurb: 'A tall red boot with a thick yellow cuff, a white sole and a yellow lightning bolt on each side.',
  build: buildPickup, anims: ['idle'], animate: animatePickup,
  hitbox: [{ type: 'cylinder', size: [0.55, 1.2], sensor: true, note: 'collect sensor, the same as now' }],
  views: [
    { label: 'In the field' },
    ...wornViews(),
  ],
  notes: 'Joint "spin" is the game\'s spin node. There is no "halo" node any more (the lookup already allows for that). '
    + 'Meshes "leather" and "trim" carry a customDepthMaterial (a slightly thinner shadow): keep it when swapping materials or instancing. '
    + 'WORN (_pu_boots_worn.js): wearBoots(pip), before the first pose(), hides the meshes on footL and footR and adds one skinned mesh, "zoomBoots" (2 draws for the pair: leather and trim), on the foot, shin and leg joints plus two small "cuff" bones that move by themselves. mesh.userData.takeOff() undoes it. '
    + 'The soles are 0.0625 m thicker than his own, so wearBoots raises pip.D.hip by LIFT; a game rig that does not read D.hip must raise his hips by the same amount, and leave his hitbox alone. While he is on the ground call keepUp(pip) after each pose (it lifts him if a pitched toe would sink in); not in the air, on a seat or on a mount. '
    + 'Zoom run: zoomRun(pip, w) after pose("run") gives the legs of the running view (each sole lands flat, stays down, rolls over the toe); pip.js\'s own run also works, on tiptoe. '
    + 'Zoom kick, in place of the "fire" particles: one zoomKick() mesh (1 draw) for the scene. At each push-off, only on the ground and only at zoom speed (faster than 9 m/s), put it on the ground just behind that foot, turned the way he runs, leave it there, and call mesh.userData.play(age / KICK, side) each frame until it hides itself.',
};
