// Boardwalk Shotgun: a classic toy pop gun that fires a spread of corks. A thick wooden stock, one fat red barrel with a softly
// flared mouth, a rounded wooden pump under it. The cork showing in the mouth is one of its shots.
// Weapon space: the middle of the fist is the origin, it shoots along +Z, Y up, metres. The barrel's axis is at y = AX.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { V3, THREE, sstep, mix, clamp, TAU, ease } = K;

const RED = '#dd3a35', WOOD = '#ad703f', CORK = '#dfae74', PUFF = '#fff4dc';
const AX = 0.105, PUMP = [0, AX - 0.088, 0.378], STROKE = 0.072;
export const MUZZLE = [0, AX, 0.57];

// ---------- surface: one picture for the wooden parts, grain up the picture; the last strip is plain white for the painted parts
const S = 128, WW = 104;
function grain(g, x, y0, y1, w, color, a, bend = 0) { // a soft-edged stroke, thin at both ends (as on the Wooden Sword)
  for (let k = 3; k >= 1; k--) { const h = w * k / 3 / 2, m = (y0 + y1) / 2, l = (y1 - y0) * (0.8 + 0.2 * k / 3) / 2; K.poly(g, [[x, m - l], [x + bend + h * 2, m, x, m + l], [x + bend - h * 2, m, x, m - l]], K.hex(color, a / 3)); }
}
const texture = () => K.paint(S, S, (g) => {
  g.fillStyle = WOOD; g.fillRect(0, 0, S, S);
  grain(g, 14, -20, 84, 13, '#cf9058', 0.6, 3); grain(g, 40, 30, 150, 14, '#cf9058', 0.55, -3); grain(g, 72, -30, 74, 13, '#cf9058', 0.5, 3); grain(g, 88, 60, 150, 12, '#cf9058', 0.45, -2);
  grain(g, 27, 20, 140, 11, '#6d3a1c', 0.5, -3); grain(g, 56, -30, 84, 12, '#6d3a1c', 0.5, 3); grain(g, 74, 66, 150, 10, '#6d3a1c', 0.45, 2); grain(g, 96, -10, 90, 10, '#6d3a1c', 0.5, 0);
  g.fillStyle = '#ffffff'; g.fillRect(WW, 0, S - WW, S);
});
const plain = (g) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.92, 0.5); return g; };
const painted = (g, c, fn = () => 1) => { const q = new THREE.Color(c); return K.tint(plain(g), (...a) => { const k = fn(...a); return [q.r * mix(1, k, 0.8), q.g * k, q.b * k]; }); };

// ---------- shapes
// a rounded cross-section swept along Z and tilted with the path. rows: [z, y, half width, half height, squareness]
// the texture runs from the top line down both flanks, so there is no seam
function sweep(rows, seg, v0, v1) {
  const n = rows.length - 1, z0 = rows[0][0], z1 = rows[n][0];
  const g = K.skinGrid(seg, n, (u, v) => {
    const j = Math.round(v * n), [z, y, w, h, e = 2] = rows[j], a = rows[Math.max(0, j - 1)], b = rows[Math.min(n, j + 1)], k = Math.atan2(b[1] - a[1], b[0] - a[0]) * 0.8;
    const t = (u + 0.25) * TAU, c = Math.cos(t), s = Math.sin(t), r = Math.pow(Math.pow(Math.abs(c), e) + Math.pow(Math.abs(s), e), -1 / e);
    return V3(c * r * w, y + s * r * h * Math.cos(k), z - s * r * h * Math.sin(k));
  }, { capA: true, capB: true });
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const a = uv.getX(i); uv.setXY(i, (2 + (1 - Math.abs(a * 2 - 1)) * (WW - 6)) / S, mix(v0, v1, (p.getZ(i) - z0) / (z1 - z0))); }
  for (let i = (n + 1) * (seg + 1); i < p.count; i++) uv.setXY(i, 0.4 + p.getX(i) * 2.2, 0.5 + (p.getY(i)) * 2); // the flat ends: grain straight down
  return g;
}
function turned(prof, seg) { // a lathe along Z, without the empty triangles three.js leaves on the axis
  const g = K.lathe(prof, { seg, smoothing: 1 }).rotateX(Math.PI / 2), p = g.attributes.position, I = g.index.array, on = (i) => Math.hypot(p.getX(i), p.getY(i)) < 1e-5, out = [];
  for (let i = 0; i < I.length; i += 3) if ([I[i], I[i + 1], I[i + 2]].filter(on).length < 2) out.push(I[i], I[i + 1], I[i + 2]);
  g.setIndex(out); return g;
}
// a plain cork, about the game's 0.09 m shot radius, narrow end toward +Z
const corkGeo = (seg = 10) => painted(K.smooth(turned([[0, -0.078], [0.05, -0.074], [0.066, -0.052], [0.056, 0.054], [0.042, 0.072], [0, 0.076]], seg)), CORK, (x, y, z) => mix(1, 0.9, sstep(-0.05, 0.08, z)));

let GEO, MAT;
function mat() { // one material for both: only the painted parts (right of the wood in the picture) take the shine
  if (MAT) return MAT;
  MAT = K.mat('#ffffff', { finish: 'gloss', vertexColors: true, map: texture(), spec: 0.34, sharp: 38, env: 0.07, rim: 0.08 }); const base = MAT.onBeforeCompile;
  MAT.onBeforeCompile = (q) => { base(q); q.fragmentShader = q.fragmentShader.replace('kTint * kSpec.x', 'kTint * kSpec.x * mix(0.12, 1.0, step(0.84, vMapUv.x))').replace('kSky * kTint, kEnv *', 'kSky * kTint, kEnv * step(0.84, vMapUv.x) *'); };
  MAT.customProgramCacheKey = () => 'popgun'; return MAT;
}
function geos() {
  if (GEO) return GEO;
  // stock: a fat heel, a neck for the fist, then a round cup that holds the barrel
  const stock = sweep([[-0.29, -0.07, 0.05, 0.08, 2.3], [-0.272, -0.069, 0.072, 0.112, 2.3], [-0.215, -0.06, 0.076, 0.11, 2.3], [-0.115, -0.031, 0.065, 0.08, 2.1], [-0.02, 0.014, 0.059, 0.066], [0.06, 0.062, 0.079, 0.083], [0.13, 0.095, 0.106, 0.107], [0.2, AX, 0.113, 0.113], [0.217, AX, 0.103, 0.103]], 10, 0, 1);
  K.tint(stock, (x, y, z) => mix(0.8, 1, sstep(-0.16, -0.02, y - 0.35 * clamp(z, 0, 0.3))));
  const barrel = painted(turned([[0.091, 0.2], [0.091, 0.46], [0.107, 0.525], [0.129, 0.56], [0.126, 0.58], [0.108, 0.575], [0.056, 0.47]], 14).translate(0, AX, 0), RED, (x, y, z) => { const r = Math.hypot(x, y - AX), inside = r < 0.085; return inside ? 0.45 : mix(0.72, 1, sstep(0.2, 0.28, z)); });
  const cork = painted(turned([[0.086, 0.51], [0.068, 0.536], [0, 0.545]], 14).translate(0, AX, 0), CORK), bore = painted(turned([[0.058, 0.472], [0, 0.472]], 14).translate(0, AX, 0), '#7c2420');
  const pump = K.shadeBelow(sweep([[-0.098, 0.004, 0.056, 0.05], [-0.07, 0, 0.092, 0.08, 2.15], [0.07, 0, 0.092, 0.08, 2.15], [0.098, 0.004, 0.056, 0.05]], 12, 0.1, 0.62), -0.075, 0, 0.82);
  const body = K.merge([stock, barrel, bore, cork]); return (GEO = { body, pump, spent: body.index.count - cork.index.count, full: body.index.count, cork: corkGeo() });
}
// the bare weapon. setGun(weapon, { pump: 0..1 slid back, loaded: cork in the mouth })
export function weapon() {
  const G = geos(), M = new K.Model('gallery_pump'), b = G.body.clone();
  M.add(b, mat(), null, { name: 'gun' }); M.joint('pump', null, PUMP); M.add(G.pump, mat(), 'pump', { name: 'pumpGrip' }); M.socket('muzzle', null, MUZZLE);
  M.root.userData.gun = b; return M.root;
}
export function setGun(w, { pump = 0, loaded = true } = {}) { w.userData.model.J.pump.position.z = PUMP[2] - STROKE * pump; w.userData.gun.setDrawRange(0, loaded ? GEO.full : GEO.spent); }
// one shot, centred on the origin, flies along +Z
export function pellet() { const m = new THREE.Mesh(geos().cork, mat()); m.name = 'cork'; m.castShadow = true; return m; }

// ---------- the shot: five corks in a fan and one soft puff
const LOOP = 1.9, FIRE = 0.5, N = 5, FAN = 0.3;
const span = (a, b, x) => ease(clamp((x - a) / (b - a), 0, 1));
const state = (t) => { const T = ((t % LOOP) + LOOP) % LOOP, u = T - FIRE; return { u, kick: u > 0 ? sstep(0, 0.05, u) * (1 - sstep(0.07, 0.32, u)) : 0, pump: span(0.45, 0.62, u) * (1 - span(0.72, 0.9, u)), loaded: u < 0 || u > 0.8 }; };
const REST = { u: -1, kick: 0, pump: 0, loaded: true };
function burst() {
  const g = new THREE.Group(), corks = new THREE.InstancedMesh(geos().cork, mat(), N); corks.name = 'corks'; corks.frustumCulled = false; corks.castShadow = true;
  const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), K.mat(PUFF, { finish: 'cloth', glow: 0.15 })); puff.name = 'puff'; K.smooth(puff.geometry); g.add(corks, puff); g.userData = { corks, puff }; return g;
}
const _p = V3(), _s = V3(), _e = new THREE.Euler();
function poseBurst(g, u, reach = 1.7) {
  const { corks, puff } = g.userData, a = u / 0.62; corks.visible = a > 0 && a < 1; puff.visible = u > 0 && u < 0.36;
  if (corks.visible) { for (let i = 0; i < N; i++) { const k = i - (N - 1) / 2, y = k * FAN, d = 0.05 + reach * (1 - (1 - a) ** 1.6), s = sstep(0, 0.07, a) * (1 - sstep(0.86, 1, a)); _m.compose(_p.set(Math.sin(y) * d, 0.05 * (2 - Math.abs(k)) * a - 0.22 * a * a, Math.cos(y) * d), _q.setFromEuler(_e.set(0, y, 0)), _s.setScalar(Math.max(s, 0.001))); corks.setMatrixAt(i, _m); } corks.instanceMatrix.needsUpdate = true; }
  if (puff.visible) { const k = u / 0.36; puff.scale.setScalar(Math.max(0.01, 0.14 * Math.sin(Math.PI * Math.sqrt(k)))); puff.position.z = 0.05 + 0.16 * Math.sqrt(k); }
}

// ---------- 0: in the field
const HOVER = 0.72, LEAN = 0.22;
function field() { const M = new K.Model('gear_gallery_pump'), f = M.joint('float', null, [0, HOVER, 0]), w = weapon(); w.rotation.set(-LEAN, Math.PI / 2, 0, 'YXZ'); w.position.set(-0.13, -0.09, 0); f.add(w); return M.root; }

// ---------- 1: held. The arms are short and the gun is close, so elbows bend: `target` is where the middle of the mitten goes, `thumb` which way the thumb looks
const _a = V3(), _b = V3(), _c = V3(), _x = V3(), _y = V3(), _z = V3(), _w = new THREE.Quaternion();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), PALM = 0.108 * 0.92 * 1.25;
function setDown(bone, dir, thumb) { _y.copy(dir).negate().normalize(); _x.crossVectors(_y, thumb).normalize(); _z.crossVectors(_x, _y); _m.makeBasis(_x, _y, _z); _q.setFromRotationMatrix(_m); bone.parent.getWorldQuaternion(_w).invert(); bone.quaternion.copy(_w.multiply(_q)); bone.updateWorldMatrix(false, true); }
function grab(pip, k, target, elbow, thumb) {
  const arm = pip.joints['arm' + k], fore = pip.joints['fore' + k], hand = pip.joints['hand' + k], home = (arm.userData.home ??= arm.position.clone()); arm.position.copy(home); hand.rotation.set(0, 0, 0);
  pip.reach(k, target); const L1 = pip.D.a1 * 1.25, L2 = pip.D.a2 * 1.25 + PALM; arm.getWorldPosition(_a); _b.copy(target).sub(_a); let d = _b.length(); _b.normalize();
  const over = d - (L1 + L2) * 0.992; if (over > 0) { const s = Math.min(over, 0.075); _a.addScaledVector(_b, s); arm.position.copy(arm.parent.worldToLocal(_c.copy(_a))); d -= s; } // a shrug: the shoulder goes along
  d = clamp(d, 0.13, (L1 + L2) * 0.999); const h = (L1 * L1 - L2 * L2 + d * d) / (2 * d), o = Math.sqrt(Math.max(0, L1 * L1 - h * h)); _c.copy(elbow).addScaledVector(_b, -elbow.dot(_b)).normalize();
  const E = _a.clone().addScaledVector(_b, h).addScaledVector(_c, o), th = thumb.clone(); arm.parent.updateWorldMatrix(true, false); setDown(arm, E.clone().sub(_a), th); setDown(fore, target.clone().sub(E), th);
}
const HOLD = V3(0.3, 0.655, -0.05), FIST = V3(0, 0, -0.03), PALM_L = V3(-0.03, -0.075, 0);
function held() { const g = new THREE.Group(), pip = makePip(), w = weapon(), b = burst(); g.add(pip.root, w); w.userData.model.J.muzzle.add(b); g.userData = { pip, w, b }; return g; }
function animateHeld(g, t, { anim, dt = 1 / 60 } = {}) {
  const { pip, w, b } = g.userData, q = anim === 'idle' ? REST : state(t), j = q.kick, B = pip.joints;
  pip.root.rotation.y = 0.5; pip.pose(t, 'stand', dt);
  B.spine.rotation.set(0.03 - 0.07 * j, 0.45, 0); B.head.rotation.set(0.02 - 0.07 * j, -0.75, 0.03);
  B.legL.rotation.set(-0.14, 0, -0.1); B.legR.rotation.set(0.12, 0, 0.1); B.shinL.rotation.x = B.shinR.rotation.x = 0.05; B.footL.rotation.set(0.09, -0.22, 0.1); B.footR.rotation.set(-0.17, 0.22, -0.1); B.hips.position.y = pip.D.hip;
  w.position.set(HOLD.x, HOLD.y + 0.004 * Math.sin(t * 2.1) + 0.012 * j, HOLD.z - 0.05 * j); w.rotation.set(-0.04 - 0.11 * j, 0, 0); setGun(w, q); g.updateMatrixWorld(true);
  grab(pip, 'R', w.localToWorld(FIST.clone()), V3(0.35, -0.35, -1), V3(0.55, 1, 0)); grab(pip, 'L', w.userData.model.J.pump.localToWorld(PALM_L.clone()), V3(-0.4, -1, 0.1), V3(-0.25, 1, 0.3));
  poseBurst(b, q.u);
}

// ---------- 2: first person: placed and turned as src/play/firstPerson.js does it, carried over to the gallery's opening camera
const FK = Math.tan(38 * Math.PI / 180), EYE = V3(0.32 * FK, -0.29 * FK, -0.46), FS = 0.52;
function first() { const M = new K.Model('first_person'), eye = M.joint('eye', null, [0, 1, 0]), w = weapon(), b = burst(); eye.quaternion.setFromEuler(new THREE.Euler(-0.3, 0.6, 0, 'YXZ')); eye.add(w); w.userData.model.J.muzzle.add(b); M.root.userData.fp = { w, b }; return M.root; }
function animateFirst(g, t, { anim } = {}) {
  const { w, b } = g.userData.fp, q = anim === 'fire' ? state(t) : REST, p = V3(EYE.x, EYE.y + 0.005 * Math.sin(t * 2.1), EYE.z + 0.045 * q.kick), turn = new THREE.Quaternion().setFromUnitVectors(p.clone().negate().normalize(), V3(0, 0, 1));
  w.position.set(p.x / FS, p.y / FS, q.kick * 0.045 / FS); w.quaternion.copy(turn).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.11 - 0.13 * q.kick, Math.PI + 0.16, 0, 'YXZ'))); setGun(w, q); poseBurst(b, q.u, 2.2);
}

export default {
  id: 'gear_gallery_pump', label: 'Boardwalk Shotgun', family: 'Weapons', old: 'gear_gallery_pump',
  blurb: 'A classic toy pop gun with a wooden stock and pump and one fat red barrel. It fires a spread of corks.',
  build: field, anims: ['idle'],
  animate(group, t) { const f = group.userData.model.rest().float; f.position.y += 0.035 * Math.sin(t * 2.2); f.rotation.y = t * 1.1; },
  hitbox: [{ type: 'cylinder', size: [0.55, 1.2], sensor: true, note: 'walk into it to pick it up' }],
  views: [
    { label: 'In the field' },
    { label: 'Held', build: held, animate: animateHeld, anims: ['fire', 'idle'], hitbox: [] },
    { label: 'First person', build: first, animate: animateFirst, anims: ['idle', 'fire'], ground: 'none', hitbox: [] },
  ],
  notes: `weapon() is the bare gun: origin in the middle of the fist, shoots along +Z. Muzzle: (${MUZZLE.join(', ')}), also the empty node "muzzle"; set rec.muzzle to it. The game finds nothing on this weapon by name. `
    + `Node "pump" slides back ${STROKE} m along Z; setGun(weapon, { pump, loaded }) does that and hides the cork in the mouth after a shot. pellet() is one cork. The view shows five corks; the game now fires six pellets.`,
};
