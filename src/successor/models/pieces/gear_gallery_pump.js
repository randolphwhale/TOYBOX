// Boardwalk Shotgun: a chunky toy pump gun from a seaside shooting gallery that fires corks. A navy body and square stock,
// a red vented sleeve on a navy barrel, a red pump on a plain tube, a cream rail, one orange sight and a big cream muzzle
// ring with one cork in it. Each part is one colour with a gentle shade. One picture, two draw calls (the pump slides).
// Weapon space: the middle of the fist is the origin, it shoots along +Z, Y up, metres. The barrel's axis is at y = AX.
import * as K from '../kit.js';
import { makeLad } from '../lad.js';
import { gearMat, atlas, colours, crisp, kept } from './_weapons_gear.js';
const { V3, THREE, sstep, clamp, TAU, ease } = K;

const AX = 0.18, TUBE = 0, PUMP = [0, TUBE, 0.424], PL = 0.095, STROKE = 0.112; // PL: half the pump's length
export const MUZZLE = [0, AX, 0.65];
const DESIGN = { body: '#2b3f80', trim: '#e33b38', cream: '#f8ebd0', sight: '#ff9a26' };

// ---------- the painted picture: one upright strip for each part's colour, dark at the foot and light at the top. The left half is for
// flat faces, the right half (a little lighter) for the narrow bevels
const S = 128, STRIP = ['navy', 'red', 'cream', 'sight', 'cork', 'bore'], SW = 20;
const px = (name, t, edge = false) => [(STRIP.indexOf(name) * SW + (edge ? 15 : 5)) / S, (2 + clamp(t, 0, 1) * (S - 4)) / S];
function paintAll(picked) {
  const C = colours(DESIGN, picked), N = (s) => C('body', s), R = (s) => C('trim', s), W = (s) => C('cream', s), O = (s) => C('sight', s);
  const tone = { // foot, middle, top, bevel, gloss
    navy: [N('#24336f'), N(), N('#33498f'), N('#3d559e'), 0.2], red: [R('#c62c38'), R(), R('#ea4a40'), R('#f05848'), 0.15], cream: [W('#e6cfa8'), W(), W('#fbf1da'), W('#fffaec'), 0.25],
    sight: [O('#ee7f1c'), O(), O('#ffa838'), O('#ffb850'), 0.3], cork: ['#b9803f', '#d5a062', '#e3b479', '#e8bd86', 0], bore: [N('#10163a'), N('#141b46'), N('#1c2556'), N('#1c2556'), 0],
  };
  const cells = {}; STRIP.forEach((k, i) => { const [lo, mid, hi, edge, gloss] = tone[k]; cells[k] = { at: [i * SW, 0, SW, S], shine: [0, gloss], paint(g, w, h) { const q = g.createLinearGradient(0, h, 0, 0); q.addColorStop(0, lo); q.addColorStop(0.5, mid); q.addColorStop(1, hi); g.fillStyle = q; g.fillRect(0, 0, w, h); g.fillStyle = K.hex(edge, 0.75); g.fillRect(w / 2, 0, w / 2, h); } }; });
  const { map, shine } = atlas(S, cells); return gearMat({ map, shine });
}
const MATS = new Map();
const mat = (o) => { const p = o?.palette || {}, k = Object.keys(DESIGN).map((n) => String(p[n] || '').toLowerCase()).join(); return kept(MATS, k, () => paintAll(p)); };

// ---------- shapes
const raw = (pos, uv) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g; };
// a board: an outline [[z, y], ...] cut out, w thick along X, with one narrow bevel b, in one colour that runs from dark at y0 to light at y1. skip: edges (by number) that nobody sees
function board(outline, w, b, name, y0, y1, skip = []) {
  const P = outline.map((q) => new THREE.Vector2(...q)), n = P.length; if (THREE.ShapeUtils.area(P) < 0) throw new Error('outline must run the other way');
  const I = P.map((p, i) => { // each edge moves in by its own bevel; a hidden edge stays where it is, so it can sit flush inside its neighbour
    const h = (i + n - 1) % n, u = p.clone().sub(P[h]).normalize(), v = P[(i + 1) % n].clone().sub(p).normalize(), d = skip.includes(h) ? 0 : b, e = skip.includes(i) ? 0 : b, det = u.x * v.y - u.y * v.x;
    return Math.abs(det) < 1e-4 ? new THREE.Vector2(p.x - u.y * d, p.y + u.x * d) : new THREE.Vector2(p.x + (v.x * d - u.x * e) / det, p.y + (v.y * d - u.y * e) / det);
  });
  const pos = [], uv = [], X = w / 2, x = X - b, tri = (edge, ...v) => { for (const [z, y, q] of v) { pos.push(q, y, z); uv.push(...px(name, (y - y0) / (y1 - y0), edge)); } };
  for (const s of [1, -1]) {
    for (const t of THREE.ShapeUtils.triangulateShape(I, [])) { let [a, e, c] = t.map((i) => I[i]); if ((e.x - a.x) * (c.y - a.y) - (e.y - a.y) * (c.x - a.x) < 0) [e, c] = [c, e]; const v = [a, e, c].map((q) => [q.x, q.y, s * X]); s > 0 ? tri(false, v[0], v[2], v[1]) : tri(false, ...v); }
    for (let i = 0; i < n; i++) { if (skip.includes(i)) continue; const j = (i + 1) % n, p = [I[i].x, I[i].y, s * X], q = [I[j].x, I[j].y, s * X], r = [P[i].x, P[i].y, s * x], o = [P[j].x, P[j].y, s * x]; s > 0 ? tri(true, p, o, r, p, q, o) : tri(true, p, r, o, p, o, q); }
  }
  for (let i = 0; i < n; i++) { if (skip.includes(i)) continue; const a = P[i], d = P[(i + 1) % n]; tri(false, [a.x, a.y, x], [d.x, d.y, -x], [a.x, a.y, -x], [a.x, a.y, x], [d.x, d.y, x], [d.x, d.y, -x]); }
  return crisp(raw(pos, uv), 28);
}
const rect = (z0, y0, z1, y1) => [[z0, y0], [z1, y0], [z1, y1], [z0, y1]];
// a turned part along Z: profile [[radius, z], ...]. shade(h, i): h is 1 on the top line and 0 underneath, i the point of the profile; no triangles on the axis
function turned(prof, seg, name, y = 0, shade = (h) => h, turn = 0) {
  const pos = [], uv = [], add = (...v) => { for (const [i, a] of v) { const q = (a / seg) * TAU + turn, [r, z] = prof[i]; pos.push(Math.sin(q) * r, y + Math.cos(q) * r, z); uv.push(...px(name, shade((Math.cos(q) + 1) / 2, i))); } };
  for (let i = 0; i < prof.length - 1; i++) for (let a = 0; a < seg; a++) { if (prof[i][0] > 1e-6) add([i, a], [i + 1, a], [i, a + 1]); if (prof[i + 1][0] > 1e-6) add([i, a + 1], [i + 1, a], [i + 1, a + 1]); }
  return crisp(raw(pos, uv), 32);
}
// the vented sleeve: stands off the barrel, three broad openings cut right through each side, a smooth navy floor in each
const SLOT = [[0.24, 0.275], [0.31, 0.345], [0.38, 0.415]], SL = { z0: 0.2155, z1: 0.445, R: 0.118, A: 124, up: 58, lo: 110, deep: 0.026, cut: 0.016 };
function sleeve() {
  const { z0, z1, R, A, up, lo, deep, cut: dip } = SL, pos = [], uv = [], E = 0.008, P = (a, z, r = R) => { const t = a * Math.PI / 180; return [Math.sin(t) * r, AX + Math.cos(t) * r, z]; };
  const face = (edge, dim, v, name = 'red') => { for (const i of [0, 2, 1, 0, 3, 2]) { const [x, y, z] = v[i]; pos.push(x, y, z); uv.push(...px(name, dim ? 0 : (y - AX + R) / (2 * R), edge)); } }, quad = (...v) => face(false, false, v), wall = (...v) => face(false, true, v), G = [-A, -lo, -(up + lo) / 2, -up, -29, 0, 29, up, (up + lo) / 2, lo, A];
  for (let i = 0; i < G.length - 1; i++) {
    const a = G[i], b = G[i + 1], m = Math.abs(a + b) / 2, cut = m > up && m < lo, runs = cut ? [z0, ...SLOT.flat(), z1] : [z0, z1];
    for (let k = 0; k < runs.length; k += 2) quad(P(a, runs[k]), P(b, runs[k]), P(b, runs[k + 1]), P(a, runs[k + 1]));
    if (cut) for (const [u, v] of SLOT) { wall(P(a, u), P(b, u), P(b, u, R - dip), P(a, u, R - dip)); wall(P(a, v, R - dip), P(b, v, R - dip), P(b, v), P(a, v)); face(false, false, [P(a, u, R - dip), P(b, u, R - dip), P(b, v, R - dip), P(a, v, R - dip)], 'navy'); }
    quad(P(a, z0, 0.05), P(b, z0, 0.05), P(b, z0), P(a, z0));
    face(true, false, [P(a, z1), P(b, z1), P(b, z1 + E, R - E), P(a, z1 + E, R - E)]); quad(P(a, z1 + E, R - E), P(b, z1 + E, R - E), P(b, z1 + E, R - deep - 0.008), P(a, z1 + E, R - deep - 0.008));
  }
  for (const s of [-1, 1]) {
    for (const [u, v] of SLOT) for (const [a, d] of [[up, 1], [lo, -1]]) { const p = [P(s * a, u), P(s * a, v), P(s * a, v, R - dip), P(s * a, u, R - dip)]; wall(...(s * d > 0 ? p.reverse() : p)); }
    const p = [P(s * A, z0), P(s * A, z1), P(s * A, z1, R - deep), P(s * A, z0, R - deep)]; wall(...(s > 0 ? p.reverse() : p));
  }
  return crisp(raw(pos, uv), 32);
}

let GEO;
function geos() {
  if (GEO) return GEO;
  const parts = [
    board([[-0.41, 0.038], [-0.09, 0.08], [-0.09, 0.242], [-0.41, 0.24]], 0.136, 0.013, 'navy', 0.03, 0.25, [1]), // stock
    board([[-0.1, -0.16], [0.01, -0.16], [0.072, 0.1], [-0.036, 0.1]], 0.1, 0.013, 'navy', -0.3, 0.1, [2]), // grip
    board([[-0.115, 0.1], [0.215, 0.1], [0.215, 0.285], [-0.084, 0.285], [-0.115, 0.252]], 0.162, 0.012, 'navy', 0.03, 0.29, [0]), // body, in two halves: one above,
    board([[-0.122, 0.066], [0.115, 0.066], [0.135, -0.035], [0.196, -0.035], [0.213, 0.066], [0.213, 0.128], [-0.122, 0.128]], 0.182, 0.012, 'navy', -0.04, 0.2), // and a slightly wider one below
    board([[0.076, -0.006], [0.102, -0.018], [0.11, 0.08], [0.072, 0.08]], 0.046, 0.006, 'red', -0.02, 0.08, [2]), // trigger
    turned([[0.094, 0.21], [0.094, 0.55]], 16, 'navy', AX), sleeve(),
    turned([[0.09, 0.548], [0.14, 0.548], [0.14, 0.641], [0.131, 0.65], [0.102, 0.65]], 22, 'cream', AX), // muzzle ring
    turned([[0.102, 0.65], [0.102, 0.56], [0, 0.56]], 22, 'bore', AX, (h, i) => (i ? 0 : 1)),
    turned([[0.034, 0.2], [0.034, 0.524], [0, 0.524]], 10, 'navy', TUBE), // the tube the pump rides on
    board(rect(-0.05, 0.278, 0.43, 0.314), 0.076, 0.008, 'cream', 0.24, 0.314, [0]), // rail
    board([[0.375, 0.306], [0.425, 0.306], [0.418, 0.372], [0.39, 0.372]], 0.036, 0.007, 'sight', 0.306, 0.372),
  ];
  const pump = turned([[0.032, -PL], [0.074, -PL], [0.084, -0.085], [0.084, 0.085], [0.074, PL], [0.032, PL]], 8, 'red', 0, undefined, TAU / 16);
  const load = corkOf([[0.078, 0.6], [0.078, 0.63], [0, 0.63]], 16).translate(0, AX, 0), n = load.index.count;
  const body = K.merge([...parts, load]);
  // one shot: a plain cork, about the game's 0.09 m shot radius, narrow end toward +Z
  const cork = K.merge([turned([[0, -0.078], [0.06, -0.078]], 10, 'cork', 0, () => 0.9), corkOf([[0.06, -0.078], [0.046, 0.074], [0, 0.074]], 10)]);
  return (GEO = { body, pump, full: body.index.count, spent: body.index.count - n, cork });
}
// a cork: a darker side, then a pale flat end
function corkOf([a, b, c], seg) { return K.merge([turned([a, b], seg, 'cork', 0, (h) => 0.1 + h * 0.4), turned([b, c], seg, 'cork', 0, () => 0.9)]); }
// the bare weapon. opts.palette: { body, trim, cream, sight }. setGun(weapon, { pump: 0..1 slid back, loaded: the cork in the mouth })
export function weapon(opts) {
  const G = geos(), m = mat(opts), M = new K.Model('gallery_pump'), b = G.body.clone();
  M.add(b, m, null, { name: 'gun' }); M.joint('pump', null, PUMP); M.add(G.pump, m, 'pump', { name: 'pumpGrip' }); M.socket('muzzle', null, MUZZLE);
  M.root.userData.gun = b; return M.root;
}
export function setPump(node, body, pump = 0, loaded = true) { node.position.z = PUMP[2] - STROKE * pump; body.setDrawRange(0, loaded ? GEO.full : GEO.spent); }
export const setGun = (w, { pump, loaded } = {}) => setPump(w.userData.model.J.pump, w.userData.gun, pump, loaded);
// one shot, centred on the origin, flies along +Z
export function pellet(opts) { const m = new THREE.Mesh(geos().cork, mat(opts)); m.name = 'cork'; m.castShadow = true; return m; }
// ---------- the shot: six corks, as many and as tight as the game throws them (16 degrees across), and a short burst of smoke
const LOOP = 1.9, FIRE = 0.5, D2R = Math.PI / 180;
// each cork: degrees sideways, degrees up, how far ahead of the others, how it is turned about its own axis
const SHOT = [[-7.6, 1.2, 0.9, 0.4], [-3.2, -4.4, 1.08, 2.1], [-2.6, 4.6, 0.8, 3.7], [1.6, -0.4, 1.2, 5.2], [4.4, 4.6, 1, 1.2], [7.8, -3.2, 0.82, 2.9]], N = SHOT.length;
const span = (a, b, x) => ease(clamp((x - a) / (b - a), 0, 1));
const state = (t) => { const T = ((t % LOOP) + LOOP) % LOOP, u = T - FIRE; return { u, kick: u > 0 ? sstep(0, 0.05, u) * (1 - sstep(0.07, 0.32, u)) : 0, pump: span(0.42, 0.6, u) * (1 - span(0.74, 0.92, u)), loaded: u < 0 || u > 0.8 }; };
const REST = { u: -1, kick: 0, pump: 0, loaded: true };
// the smoke: four uneven lobes. Where each drifts to (across, up, ahead), its size, when it starts to shrink and when it is gone
const LOBES = [[-0.14, 0.06, 0.1, 0.125, 0.12, 0.42], [0.13, 0.11, 0.17, 0.1, 0.09, 0.37], [0.07, -0.14, 0.14, 0.085, 0.07, 0.31], [-0.04, 0.02, 0.33, 0.075, 0.08, 0.34]];
let LOBE; const lobe = () => (LOBE ??= K.gradY(K.ball(1, 0.9, 1, 14), -0.7, 0.75, '#e88a4e', '#fff0d2')); // cream above, warm underneath
function burst(o) {
  const g = new THREE.Group(), many = (geo, m, n, name) => { const q = new THREE.InstancedMesh(geo, m, n); q.name = name; q.frustumCulled = false; g.add(q); return q; };
  const corks = many(geos().cork, mat(o), N, 'corks'), puff = many(lobe(), K.mat('#ffffff', { finish: 'crisp', vertexColors: true, glow: 0.12, emissive: '#ffb070' }), LOBES.length, 'puff'); corks.castShadow = true;
  g.userData = { corks, puff }; return g;
}
const _p = V3(), _s = V3(), _e = new THREE.Euler();
function poseBurst(g, u, reach = 1.7) {
  const { corks, puff } = g.userData, a = u / 0.62; corks.visible = a > 0 && a < 1; puff.visible = u > 0 && u < 0.42;
  if (corks.visible) {
    SHOT.forEach(([yaw, up, far, roll], i) => { const y = yaw * D2R, x = -up * D2R, d = 0.05 + reach * far * (1 - (1 - a) ** 1.6), s = Math.max(0.001, sstep(0, 0.07, a) * (1 - sstep(0.86, 1, a))); _m.compose(_p.set(Math.sin(y) * d, Math.sin(-x) * d - 0.22 * a * a, Math.cos(y) * d), _q.setFromEuler(_e.set(x, y, roll, 'YXZ')), _s.setScalar(s)); corks.setMatrixAt(i, _m); }); corks.instanceMatrix.needsUpdate = true;
  }
  if (puff.visible) {
    LOBES.forEach(([x, y, z, r, from, gone], i) => { const k = 1 - (1 - clamp(u / gone, 0, 1)) ** 2.4, s = Math.max(0.001, r * (0.35 + 0.65 * sstep(0, 0.06, u)) * (1 - clamp((u - from) / (gone - from), 0, 1) ** 1.6)); _m.compose(_p.set(x * k, y * k + 0.05 * k * k, 0.03 + z * k), _q.identity(), _s.set(s, s * (1 - 0.12 * k), s)); puff.setMatrixAt(i, _m); }); puff.instanceMatrix.needsUpdate = true;
  }
}

// ---------- 0: in the field
const HOVER = 0.72, LEAN = 0.22;
export function field(o) { const M = new K.Model('gear_gallery_pump'), f = M.joint('float', null, [0, HOVER, 0]), w = weapon(o); w.rotation.set(-LEAN, Math.PI / 2, 0, 'YXZ'); w.position.set(-0.14, -0.13, 0); f.add(w); return M.root; }

// ---------- 1: held. The arms are short and the gun is close, so elbows bend: `target` is where the middle of the mitten goes, `thumb` which way the thumb looks
const _a = V3(), _b = V3(), _c = V3(), _x = V3(), _y = V3(), _z = V3(), _w = new THREE.Quaternion();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), PALM = 0.108 * 0.92 * 1.25;
function setDown(bone, dir, thumb) { _y.copy(dir).negate().normalize(); _x.crossVectors(_y, thumb).normalize(); _z.crossVectors(_x, _y); _m.makeBasis(_x, _y, _z); _q.setFromRotationMatrix(_m); bone.parent.getWorldQuaternion(_w).invert(); bone.quaternion.copy(_w.multiply(_q)); bone.updateWorldMatrix(false, true); }
function grab(lad, k, target, elbow, thumb) {
  const arm = lad.joints['arm' + k], fore = lad.joints['fore' + k], hand = lad.joints['hand' + k], home = (arm.userData.home ??= arm.position.clone()); arm.position.copy(home); hand.rotation.set(0, 0, 0);
  lad.reach(k, target); const L1 = lad.D.a1 * 1.25, L2 = lad.D.a2 * 1.25 + PALM; arm.getWorldPosition(_a); _b.copy(target).sub(_a); let d = _b.length(); _b.normalize();
  const over = d - (L1 + L2) * 0.992; if (over > 0) { const s = Math.min(over, 0.075); _a.addScaledVector(_b, s); arm.position.copy(arm.parent.worldToLocal(_c.copy(_a))); d -= s; } // a shrug: the shoulder goes along
  d = clamp(d, 0.13, (L1 + L2) * 0.999); const h = (L1 * L1 - L2 * L2 + d * d) / (2 * d), o = Math.sqrt(Math.max(0, L1 * L1 - h * h)); _c.copy(elbow).addScaledVector(_b, -elbow.dot(_b)).normalize();
  const E = _a.clone().addScaledVector(_b, h).addScaledVector(_c, o), th = thumb.clone(); arm.parent.updateWorldMatrix(true, false); setDown(arm, E.clone().sub(_a), th); setDown(fore, target.clone().sub(E), th);
}
// A shooter's stance: feet and chest turned to the gun's side, the face and the gun straight ahead (+Z), the gun out past his arm where the camera behind him sees it
const HOLD = V3(0.475, 0.58, -0.01), AIM = 0.2, FIST = V3(0, 0.004, -0.012), PALM_L = V3(0, -0.075, -0.03), TURN = 0.62, TWIST = 0.5;
function held(o) { const g = new THREE.Group(), lad = makeLad(), w = weapon(o), b = burst(o); g.add(lad.root, w); w.userData.model.J.muzzle.add(b); g.userData = { lad, w, b }; return g; }
function animateHeld(g, t, { anim, dt = 1 / 60 } = {}) {
  const { lad, w, b } = g.userData, q = anim === 'idle' ? REST : state(t), j = q.kick, h = q.pump, B = lad.joints;
  lad.root.rotation.y = TURN; lad.pose(t, 'stand', dt);
  B.spine.rotation.set(0.26 - 0.1 * j - 0.03 * h, TWIST - 0.26 * h, 0); B.head.rotation.set(-0.02 - 0.06 * j, -(TURN + TWIST) + 0.26 * h + 0.1, 0.03);
  B.legL.rotation.set(-0.14, 0, -0.1); B.legR.rotation.set(0.12, 0, 0.1); B.shinL.rotation.x = B.shinR.rotation.x = 0.05; B.footL.rotation.set(0.09, -0.22, 0.1); B.footR.rotation.set(-0.17, 0.22, -0.1); B.hips.position.y = lad.D.hip;
  w.position.set(HOLD.x, HOLD.y + 0.004 * Math.sin(t * 2.1) + 0.012 * j - 0.012 * h, HOLD.z - 0.05 * j - 0.035 * h); w.rotation.set(-0.04 - 0.1 * j - 0.05 * h, AIM, 0, 'YXZ'); setGun(w, q); g.updateMatrixWorld(true);
  grab(lad, 'R', w.localToWorld(FIST.clone()), V3(0.6, -0.5, -0.8), V3(0.2, 0.5, -0.85).transformDirection(w.matrixWorld)); grab(lad, 'L', w.userData.model.J.pump.localToWorld(PALM_L.clone()), V3(-0.6, -1, -0.2 - 0.6 * h), V3(-0.25, 1, 0.3));
  poseBurst(b, q.u);
}

// ---------- 2: first person: placed and turned as src/play/firstPerson.js does it, carried over to the gallery's opening camera
const FK = Math.tan(38 * Math.PI / 180), EYE = V3(0.32 * FK, -0.29 * FK, -0.46), FS = 0.52;
function first(o) { const M = new K.Model('first_person'), eye = M.joint('eye', null, [0, 1, 0]), w = weapon(o), b = burst(o); eye.quaternion.setFromEuler(new THREE.Euler(-0.3, 0.6, 0, 'YXZ')); eye.add(w); w.userData.model.J.muzzle.add(b); M.root.userData.fp = { w, b }; return M.root; }
function animateFirst(g, t, { anim } = {}) {
  const { w, b } = g.userData.fp, q = anim === 'fire' ? state(t) : REST, p = V3(EYE.x, EYE.y + 0.005 * Math.sin(t * 2.1), EYE.z + 0.045 * q.kick), turn = new THREE.Quaternion().setFromUnitVectors(p.clone().negate().normalize(), V3(0, 0, 1));
  w.position.set(p.x / FS, p.y / FS, q.kick * 0.045 / FS); w.quaternion.copy(turn).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.11 - 0.13 * q.kick, Math.PI + 0.16, 0, 'YXZ'))); setGun(w, q); poseBurst(b, q.u, 2.2);
}

export const palette = [{ key: 'body', label: 'Body', design: DESIGN.body }, { key: 'trim', label: 'Pump', design: DESIGN.trim }, { key: 'cream', label: 'Muzzle', design: DESIGN.cream }, { key: 'sight', label: 'Sight', design: DESIGN.sight }];
export default {
  id: 'gear_gallery_pump', label: 'Boardwalk Shotgun', family: 'Weapons', old: 'gear_gallery_pump',
  blurb: 'A chunky toy pump gun from a seaside shooting gallery. Navy body, red vented sleeve and pump, cream rail and a big cream muzzle. It fires a spread of corks.',
  build: field, anims: ['idle'],
  animate(group, t) { const f = group.userData.model.rest().float; f.position.y += 0.035 * Math.sin(t * 2.2); f.rotation.y = t * 1.1; },
  palette,
  hitbox: [{ type: 'cylinder', size: [0.6, 1.2], sensor: true, note: 'walk into it to pick it up' }],
  views: [
    { label: 'In the field' },
    { label: 'Held', build: held, animate: animateHeld, anims: ['fire', 'idle'], hitbox: [] },
    { label: 'First person', build: first, animate: animateFirst, anims: ['idle', 'fire'], ground: 'none', hitbox: [] },
  ],
  notes: `weapon(opts) is the bare gun: origin in the middle of the fist (the grip), shoots along +Z. Muzzle: (${MUZZLE.join(', ')}), also the empty node "muzzle"; set rec.muzzle to it (it sits 6 cm higher above the fist than in the last version). `
    + `The game finds nothing on this weapon by name. Node "pump" slides back ${STROKE} m along Z; setGun(weapon, { pump, loaded }) does that and hides the cork in the mouth after a shot. pellet(opts) is one cork. The view fires six corks inside 16 degrees, like the game. In the held view he faces and shoots along +Z with his body turned ${TURN + TWIST} rad toward the gun. `
    + 'opts.palette = { body, trim, cream, sight } recolours it; the material is shared by every copy with the same colours.',
};
