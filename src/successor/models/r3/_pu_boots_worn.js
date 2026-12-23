// THE ZOOM BOOTS ON PIP: wearBoots(pip), and the zoom kick that plays at his feet at zoom speed. The pickup is pu_boots.js. These are the same
// plain product cut for Pip's short leg: red boot, thick yellow cuff, white sole with one heel step, a yellow bolt on each outside.
// Colours, painted texture and both materials are the pickup's own; nothing is painted here.
// Lengths are in Pip's own units (times 1.25 = metres), sole on y = 0, his leg on x = z = 0, +Z the toe, +X the outside.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
import { WHITE, MAP, UPPER as TALL, leatherMat, trimMat } from './pu_boots.js'; // the two files import each other: use these only inside functions
const { V3, THREE, sstep, mix, clamp, TAU } = K;

export const LIFT = 0.10;      // the thick sole and the ankle of the boot raise him by this much
const ANKLE = 0.115 + LIFT;     // height of his ankle joint above the sole

// ---------- the leather. Rings that lean: [heel z, heel y, toe z, toe y, half width at the heel, at the ball, squareness, shift outward],
// then how far the ring goes with the shin (0 the foot, 1 the shaft) and its height on the pickup's texture (rows of TALL)
const half = (h) => [...h, ...h.slice(1, -1).reverse().map((a) => 1 - a)], RIM = half([0, 0.075, 0.152, 0.177, 0.236, 0.32, 0.39, 0.448, 0.5]);
const UPPER = [
  [-0.136, 0.066, 0.270, 0.070, 0.104, 0.132, 2.5, 0.018, 0, 0.3],
  [-0.143, 0.096, 0.286, 0.092, 0.109, 0.143, 2.45, 0.018, 0, 1.6],
  [-0.141, 0.126, 0.266, 0.120, 0.109, 0.133, 2.4, 0.016, 0, 2.6],
  [-0.134, 0.154, 0.190, 0.150, 0.108, 0.117, 2.3, 0.013, 0, 3.2],
  [-0.123, 0.186, 0.114, 0.172, 0.107, 0.109, 2.1, 0.010, 0.5, 4.2],
  [-0.118, 0.212, 0.109, 0.200, 0.107, 0.107, 2.0, 0.010, 1, 5.2],
  [-0.118, 0.290, 0.109, 0.286, 0.107, 0.107, 2.0, 0.010, 1, 6.5],
];
function ringAt([zb, yb, zf, yf, wb, wf, e, cx = 0], u, o = 0) {
  const a = u * TAU, s = Math.sin(a), c = -Math.cos(a), r = Math.pow(Math.pow(Math.abs(s), e) + Math.pow(Math.abs(c), e), -1 / e), k = (c * r + 1) / 2;
  return V3(cx * sstep(0, 0.6, k) + cx * 0.3 + s * r * (mix(wb, wf, sstep(0.15, 0.75, k)) + o), mix(yb, yf, k), (zb + zf) / 2 + c * r * ((zf - zb) / 2 + o));
}
const PX = 256, inMap = ([x, y, w, h], u, v) => [(x + 0.5 + u * (w - 1)) / PX, 1 - (y + h - 0.5 - v * (h - 1)) / PX];

// rows: [[point, u, v, shaft], ...], one point more than there are sides. Normals are shared across edges softer than `deg` and weighted by
// area squared, as on the pickup: a wide face stays flat, only the narrow bevel turns the light. shaft: how far the point goes with the shin
function skin(rows, deg) {
  const P = [], N = [], T = [], S = [], n = rows[0].length - 1, m = rows.length - 1, cos = Math.cos(deg * Math.PI / 180), F = [];
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const [a, b, c, d] = [rows[j][i][0], rows[j][i + 1][0], rows[j + 1][i][0], rows[j + 1][i + 1][0]], f = c.clone().sub(b).cross(d.clone().sub(a)), A = f.length() || 1e-9; F.push([f.divideScalar(A), A * A]); }
  const normal = (j, i, me) => { const s = V3(); for (const y of [j - 1, j]) for (const x of [i - 1, i]) if (y >= 0 && y < m) { const [f, w] = F[y * n + ((x + n) % n)]; if (f.dot(me) > cos) s.addScaledVector(f, w); } return s.normalize(); };
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) for (const [y, x] of [[0, 0], [1, 1], [0, 1], [0, 0], [1, 0], [1, 1]]) { const [p, u, v, w] = rows[j + y][i + x], k = normal(j + y, i + x, F[j * n + i][0]); P.push(p.x, p.y, p.z); N.push(k.x, k.y, k.z); T.push(u, v); S.push(w); }
  return geo(P, N, T, S);
}
// S holds how far each point goes with the shaft; it becomes the skin weight: bone 0 the foot, bone 1 the shaft
function geo(P, N, T, S) {
  const g = new THREE.BufferGeometry(), F = (a, k) => new THREE.Float32BufferAttribute(a, k); g.setAttribute('position', F(P, 3)); g.setAttribute('normal', F(N, 3)); g.setAttribute('uv', F(T, 2));
  g.setAttribute('skinWeight', F(S.flatMap((w) => [1 - w, w, 0, 0]), 4)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(S.flatMap(() => [0, 1, 0, 0]), 4)); return K.weld(g);
}

// ---------- the parts
function upperGeo() {
  const VS = [0]; for (let i = 1; i < TALL.length; i++) { const a = TALL[i - 1], b = TALL[i]; VS.push(VS[i - 1] + (Math.hypot(a[0] - b[0], a[1] - b[1]) + Math.hypot(a[2] - b[2], a[3] - b[3])) / 2); }
  return skin(UPPER.map((r) => { const i = Math.floor(r[9]), v = mix(VS[i], VS[i + 1], r[9] - i) / VS.at(-1); return [...RIM, 1].map((u) => [ringAt(r, u % 1), ...inMap(MAP.upper, u, v), r[8]]); }), 80);
}
// the sole: one plain white slab, a step for the heel, the toe turned up a little
const LINE = [-0.136, 0, 0.272, 0, 0.104, 0.132, 2.5, 0.018];
const floorAt = (z) => (z < -0.062 ? 0 : mix(0.034, 0, sstep(-0.05, 0.02, z))) + 0.026 * clamp((z - 0.05) / 0.24, 0, 1) ** 2, topAt = (z) => 0.070 + 0.007 * sstep(0.08, 0.3, z);
function soleGeo() {
  const prof = [[0.017, 0, 0], [0.024, -0.010, 0.6], [0.017, 0, 0.8], [-0.012, 0, 1]], N = RIM.length;
  const rows = prof.map(([o, h, v], j) => [...RIM, 1].map((u) => { const p = ringAt(LINE, u % 1, o), z = ringAt(LINE, u % 1).z; p.y = j ? topAt(z) + h : floorAt(z); return [p, ...inMap(MAP.sole, u, v), 0]; }));
  const L = rows[0].map((q) => q[0]), P = [], NN = [], T = [], S = [], under = inMap(MAP.tread, 0.5, 0.5);
  for (let i = 0; i < N / 2; i++) { const [a, b, c, d] = [L[i], L[(N - i) % N], L[i + 1], L[N - i - 1]]; for (const t of [[a, c, b], [b, c, d]]) { const n = t[1].clone().sub(t[0]).cross(t[2].clone().sub(t[0])); if (n.length() < 1e-7) continue; n.normalize(); for (const p of t) { P.push(p.x, p.y, p.z); NN.push(n.x, n.y, n.z); T.push(...under); S.push(0); } } }
  return K.merge([skin(rows, 60), geo(P, NN, T, S)]);
}
// the cuff: leather folded over. Its rim follows the hem of his shorts: a little higher on the outside
const CUFF = [-0.118, 0, 0.109, 0, 0.106, 0.106, 2, 0.010], CUFF_Y = 0.279;
function cuffGeo() {
  const N = 14, prof = [[-0.004, 0.004, 0], [0.026, -0.006, 0.12], [0.026, 0.042, 0.5], [0.014, 0.053, 0.6], [-0.010, 0.053, 0.65], [-0.020, 0.015, 1]];
  return skin(prof.map(([o, h, v]) => Array.from({ length: N + 1 }, (_, i) => { const u = i / N, p = ringAt(CUFF, u % 1, o); p.y = CUFF_Y + h + 0.12 * p.x * clamp(h / 0.05, 0.1, 1); return [p, ...inMap(MAP.cuff, u, v), 1]; })), 48);
}
// the bolt: one stiff piece that belongs to the shaft and stands off the ankle below it. [distance round the shaft from its outside, + to the front, y]
const BOLT = [[0.020, 0.251], [0.110, 0.251], [0.076, 0.200], [0.130, 0.200], [-0.032, 0.090], [0.010, 0.160], [-0.044, 0.160]];
function boltGeo() {
  // it widens over the ankle and toward the instep, enough that the foot never comes through it when it bends
  const R = 0.110, OUT = 0.013, lay = ([s, y], o) => { const a = s / R, n = V3(Math.cos(a), 0, Math.sin(a)), r = R + 0.014 * sstep(0.215, 0.150, y) + 0.012 * sstep(0.5, 1.1, a) * sstep(0.235, 0.205, y); return [V3(0.010, y, -0.005).addScaledVector(n, r + o), n.setY(0.1).normalize()]; };
  const mid = (a, b, t = 0.5) => [mix(a[0], b[0], t), mix(a[1], b[1], t)], [A, B, D, E, F, G, H] = BOLT, AB = mid(A, B), c1 = mid(D, H), e1 = mid(E, F, 0.45), rim = [A, AB, B, D, E, e1, F, G, H], P = [], NN = [], T = [], S = [], face = inMap(MAP.bolt, 0.5, 0.5), edge = [129 / PX, 1 - 253 / PX];
  const put = (q, o, n, u) => { const [p, k] = lay(q, o); n ??= k; P.push(p.x, p.y, p.z); NN.push(n.x, n.y, n.z); T.push(...u); S.push(1); };
  for (const t of [[A, AB, H], [AB, c1, H], [AB, B, D], [AB, D, c1], [H, c1, G], [c1, D, e1], [D, E, e1], [G, c1, e1], [G, e1, F]]) t.forEach((q) => put(q, OUT, null, face));
  rim.forEach((q, i) => { const w = rim[(i + 1) % rim.length], n = lay(mid(q, w), 0)[1], o = lay(w, 0)[0].sub(lay(q, 0)[0]).cross(n).normalize().addScaledVector(n, 0.8).normalize(); for (const [r, l] of [[q, -0.012], [w, -0.012], [w, OUT], [q, -0.012], [w, OUT], [q, OUT]]) put(r, l, o, edge); });
  return geo(P, NN, T, S);
}

// ---------- on his legs. The boot bends only at the ankle: everything above it is one stiff piece on a bone that sits on the ankle joint,
// follows the shin and turns with the toe, whoever poses him. It slips down a little when the leg swings far back, clear of the seat of his shorts
function shaftBone(foot, shin, leg) { const b = new THREE.Bone(); b.name = 'cuff'; b.updateMatrix = function () { this.position.copy(foot.position).y -= 0.016 * sstep(0.35, 0.9, leg.rotation.x + shin.rotation.x); this.rotation.set(0, foot.rotation.y, 0); THREE.Object3D.prototype.updateMatrix.call(this); }; return b; }

// the cuff and the bolt cast no wider a shadow than the shaft, so there are no ragged stripes under them, as on the pickup
let CAST;
const caster = (x) => { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `float c = sign(position.x) * ${x}; vec3 transformed = position.y < ${(0.13 - LIFT).toFixed(3)} ? position : vec3(c + (position.x - c) * 0.72, position.y, position.z * 0.72);`); }; m.customProgramCacheKey = () => 'pu_boots_worn_shadow'; return m; };

// wearBoots(pip): hides his own boots, raises him by LIFT, adds one skinned mesh for the pair. Call before the first pose().
// mesh.userData.takeOff() undoes all of it
export function wearBoots(pip) {
  const J = pip.rig.J, D = pip.D, bones = [], own = [], shafts = [], parts = [[], []], src = [[0, upperGeo()], [1, soleGeo()], [1, cuffGeo()], [1, boltGeo()]];
  for (const [k, s] of [['L', -1], ['R', 1]]) {
    for (const c of J['foot' + k].children) if (c.isMesh && c.visible) { c.visible = false; own.push(c); }
    const shaft = shaftBone(J['foot' + k], J['shin' + k], J['leg' + k]), b = bones.length; J['shin' + k].add(shaft); shafts.push(shaft); bones.push(J['foot' + k], shaft);
    for (const [m, g0] of src) { const g = s < 0 ? K.mirrorX(g0) : g0.clone(), I = g.attributes.skinIndex; for (let i = 0; i < I.count; i++) I.setXY(i, b, b + 1); parts[m].push(g.translate(s * D.hipX, -LIFT, 0)); }
  }
  const [A, B] = parts.map((l) => K.merge(l)), g = K.merge([A, B]); g.addGroup(0, A.index.count, 0); g.addGroup(A.index.count, B.index.count, 1);
  const m = new THREE.SkinnedMesh(g, [leatherMat(), trimMat()]); m.name = 'zoomBoots'; m.castShadow = m.receiveShadow = true; m.customDepthMaterial = CAST ??= caster(D.hipX); m.frustumCulled = false;
  pip.rig.root.add(m); pip.root.updateMatrixWorld(true); m.bind(new THREE.Skeleton(bones), m.matrixWorld); D.hip += LIFT;
  m.userData.takeOff = () => { if (!m.parent) return; m.removeFromParent(); for (const b of shafts) b.removeFromParent(); for (const c of own) c.visible = true; D.hip -= LIFT; m.geometry.dispose(); m.skeleton.dispose(); }; return m;
}

// ---------- soles on the ground. The points of the sole that can touch the floor, seen from the ankle joint
let LOW; const tmp = V3(), low = () => (LOW ??= RIM.flatMap((u) => { const p = ringAt(LINE, u, 0.017), q = ringAt(LINE, u); return [V3(p.x, floorAt(q.z) - ANKLE, p.z), V3(p.x, topAt(q.z) - 0.01 - ANKLE, p.z)]; }));
// Call after every pose while he is on the ground: lifts him by whatever a sole would sink into the floor
export function keepUp(pip) {
  pip.root.position.y = 0; pip.root.updateMatrixWorld(true); let y = 0;
  for (const k of ['L', 'R']) for (const q of low()) y = Math.min(y, tmp.set(k === 'L' ? -q.x : q.x, q.y, q.z).applyMatrix4(pip.rig.J['foot' + k].matrixWorld).y);
  pip.root.position.y = -y; pip.root.updateMatrixWorld(true);
}
// The zoom run: his own run from pose(), with new legs. Each sole lands flat, stays on the ground while it carries him, rolls over the
// toe, kicks up behind and swings through clear of the floor. One stride is TAU of `w`; STEP is the part of it a sole is down
const STEP = 0.42, LAG = 2.39, OFF = 0.32, LAND = -0.06, KEYS = [ // the swing: [time, ankle z, ankle y above what the sole needs, pitch (toe down)]. It starts and ends at the pose and speed of the sole on the ground
  [0.505, -0.218, 0.022, 0.74], [0.625, -0.145, 0.020, 0.15], [0.755, 0.042, 0.020, -0.03], [0.915, 0.140, 0.036, -0.18]];
const soleUnder = (p) => { let y = 9; for (const q of low()) y = Math.min(y, q.y * Math.cos(p) - q.z * Math.sin(p)); return -y; };
function onGround(u) { const k = u / STEP, p = mix(LAND, 0, sstep(0, 0.15, k)) + OFF * clamp((k - 0.5) / 0.5, 0, 1.2) ** 2, roll = 0.24 * (1 - Math.cos(p)) + 0.17 * Math.sin(p); return [mix(0.098, -0.170, k) + roll * 0.55, 0, p]; }
let PATH; // time, value and speed at every key: the ends from the ground, the rest smooth through their neighbours
function path() {
  const e = 0.004, a = onGround(STEP), a0 = onGround(STEP - e), b = onGround(0), b1 = onGround(e), L = [[STEP, ...a], ...KEYS, [1, ...b]];
  return L.map((q, i) => ({ t: q[0], v: q.slice(1), s: i === 0 ? a.map((x, k) => (x - a0[k]) / e) : i === L.length - 1 ? b.map((x, k) => (b1[k] - x) / e) : [1, 2, 3].map((k) => (L[i + 1][k] - L[i - 1][k]) / (L[i + 1][0] - L[i - 1][0])) }));
}
export function ankleAt(u) { // [z, y, pitch]
  if (u < STEP) { const [z, , p] = onGround(u); return [z, soleUnder(p), p]; }
  PATH ??= path(); let i = 0; while (i < PATH.length - 2 && u > PATH[i + 1].t) i++; const a = PATH[i], b = PATH[i + 1], h = b.t - a.t, t = (u - a.t) / h, t2 = t * t, t3 = t2 * t;
  const [z, y, p] = [0, 1, 2].map((k) => (2 * t3 - 3 * t2 + 1) * a.v[k] + (t3 - 2 * t2 + t) * h * a.s[k] + (3 * t2 - 2 * t3) * b.v[k] + (t3 - t2) * h * b.s[k]); return [z, soleUnder(p) + Math.max(0, y), p];
}
const strideOf = (w, k) => { const u = (w - LAG) / TAU + (k === 'R' ? 0.5 : 0); return u - Math.floor(u); };
export function zoomRun(pip, w) {
  const J = pip.rig.J, D = pip.D, uL = strideOf(w, 'L'), a = D.t1, b = J.footL.position.y * -1; J.hips.position.y = D.hip - 0.010 + 0.010 * Math.cos((uL - 0.473) * 2 * TAU); J.hips.rotation.x = 0.2; J.hips.rotation.z *= 0.5; pip.rig.root.position.y = 0; J.hips.updateMatrix();
  const inv = J.hips.matrix.clone().invert();
  for (const [k, s] of [['L', -1], ['R', 1]]) {
    const [z, y, p] = ankleAt(strideOf(w, k)), q = tmp.set(s * D.hipX, y, z).applyMatrix4(inv), d = clamp(Math.hypot(q.y, q.z), 0.04, a + b - 0.0005), knee = Math.PI - Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1)), hip = Math.atan2(-q.z, -q.y) - Math.asin(clamp(b * Math.sin(knee) / d, -1, 1));
    J['leg' + k].rotation.set(hip, 0, s * 0.03); J['shin' + k].rotation.x = knee; J['foot' + k].rotation.set(p - J.hips.rotation.x - hip - knee, 0, 0);
  }
  pip.root.updateMatrixWorld(true);
}


// ---------- the zoom kick: at each push-off one small cream crescent snaps open on the ground behind the heel and is gone.
// One mesh, one draw. zoomKick() returns the mesh; mesh.userData.play(age) poses it: age 0 to 1 over KICK seconds. It scales the mesh itself
export const KICK = 0.13;
function kickGeo() { // a wedge bent round the heel, open to the front: thick and high at the back, pointed at both ends
  const n = 8, P = [], at = (i) => { const a = (i / n - 0.5) * 2.9, w = Math.cos(a / 2.9 * Math.PI), d = V3(Math.sin(a), 0, -Math.cos(a)), o = (r, y) => d.clone().multiplyScalar(r).setY(y); return [o(0.17 - 0.05 * w, 0.004), o(0.18 + 0.045 * w, 0.004 + 0.05 * w), o(0.18 + 0.02 * w, 0.004)]; };
  const face = (...l) => { for (const i of [0, 1, 2, 0, 2, 3]) P.push(...l[i].toArray()); };
  for (let i = 0; i < n; i++) { const [a, b, c] = at(i), [d, e, f] = at(i + 1); face(a, d, e, b); face(b, e, f, c); face(c, f, d, a); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return g;
}
export function zoomKick() {
  const m = new THREE.Mesh(kickGeo(), new THREE.MeshBasicMaterial({ color: WHITE, side: THREE.DoubleSide })); m.name = 'zoomKick'; m.frustumCulled = false; m.visible = false;
  m.userData.play = (a) => { m.visible = a >= 0 && a < 1; if (!m.visible) return; const out = 0.6 + 0.6 * (1 - (1 - a) ** 3); m.scale.set(out, Math.max(0.02, Math.min(1, a * 5 + 0.4) * (1 - sstep(0.4, 1, a))), out); };
  return m;
}
const RUN = 17;
export function buildWorn(run) { const pip = makePip(), g = new THREE.Group(); wearBoots(pip); g.add(pip.root); g.userData.pip = pip; if (run) { pip.rig.F.runSpeed = RUN; g.add(g.userData.kick = zoomKick()); } return g; }
// in the view he runs on the spot, so the kick is carried backwards instead. The game leaves it where the foot pushed off
const PUSH = STEP - 0.03, BACK = 3;
function kickAt(m, t) { const n = ((t * RUN - LAG) / TAU - PUSH) * 2, i = Math.floor(n), age = (n - i) * Math.PI / RUN, side = i % 2 ? 1 : -1; m.position.set(side * 0.18, 0, -0.1 - BACK * age); m.userData.play(age / KICK); }
export function wornViews() { // called while the two files are still loading, so it uses nothing from the top level
  const PIP_BOX = [{ type: 'capsule', size: [0.4, 2.0], note: "Pip's own hitbox, unchanged" }];
  return [
    { label: 'Worn, standing', build: () => buildWorn(false), animate: (g, t, { dt }) => { g.userData.pip.pose(t, 'stand', dt); keepUp(g.userData.pip); }, anims: ['stand'], hitbox: PIP_BOX },
    { label: 'Worn, running', build: () => buildWorn(true), animate: (g, t, { dt }) => { const p = g.userData.pip; p.pose(t, 'run', dt); zoomRun(p, t * RUN); keepUp(p); kickAt(g.userData.kick, t); }, anims: ['run'], hitbox: PIP_BOX },
  ];
}
