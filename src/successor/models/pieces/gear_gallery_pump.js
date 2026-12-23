// Boardwalk Shotgun: the fairground cork gun from a shooting-gallery stall.
// Ideas weighed: (a) a trumpet horn on a candy-striped pump, spare corks standing in a row on top; (b) a fat pop-gun with one huge cork
// on a string; (c) a little pipe organ of brass tubes, one per cork. (a) reads fastest from the side and gives the player's own view
// something useful to look at: the corks left in the row are the rounds left. (a) it is.
// Weapon space: grip at the origin, shoots along +Z, Y up, metres. The barrel's axis is at y = AX.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
import { addStand, bobStand } from './_stand.js';
const { V3, THREE, sstep, mix, clamp, TAU, ease } = K;

const RED = '#e2323f', DEEP = '#b81f35', CREAM = '#fff2d4', BRASS = '#f0ab2c', CORK = '#efc58c', TEAL = '#17a99b', YELLOW = '#ffd23f';
const AX = 0.125, PUMP_Z = 0.425, STROKE = 0.056, MUZZLE = [0, AX, 0.735], GRIP = [0, 0.004, -0.07], PITCH = 0.067, SLOTS = 4;
const PELLETS = 6, SPREAD = 16 * Math.PI / 180, SHOT = 1 / 1.35, RELOAD = 2.1, CLIP = 5;   // the game's own numbers (combat.js, 'pump')

// ---------- shapes
// sweep a rounded cross-section along a path in the YZ plane. rows: [z, y, half width, half height, squareness]
function sweep(rows, { seg = 14, sub = 2 } = {}) {
  const R = [], n = rows.length;
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < sub; k++) { const t = k / sub, a = rows[Math.max(0, i - 1)], b = rows[i], c = rows[i + 1], d = rows[Math.min(n - 1, i + 2)]; R.push([0, 1, 2, 3, 4].map((q) => (k ? K.cr(a[q] ?? 2, b[q] ?? 2, c[q] ?? 2, d[q] ?? 2, t) : b[q] ?? 2))); }
  R.push([0, 1, 2, 3, 4].map((q) => rows[n - 1][q] ?? 2)); const m = R.length - 1, z0 = rows[0][0], z1 = rows[n - 1][0];
  return K.skinGrid(seg, m, (u, v) => {
    const j = Math.round(v * m), [z, y, w, h, e] = R[j], a = R[Math.max(0, j - 1)], b = R[Math.min(m, j + 1)]; let ty = b[1] - a[1], tz = b[0] - a[0]; const l = Math.hypot(ty, tz) || 1; ty /= l; tz /= l; if (tz < 0) { ty = -ty; tz = -tz; }
    const g = u * TAU, c = Math.cos(g), s = Math.sin(g), r = Math.pow(Math.pow(Math.abs(c), e) + Math.pow(Math.abs(s), e), -1 / e);
    return V3(c * r * Math.max(w, 1e-4), y + s * r * Math.max(h, 1e-4) * tz, z - s * r * Math.max(h, 1e-4) * ty);
  }, { capA: true, capB: true, vOf: (v) => (R[Math.round(v * m)][0] - z0) / (z1 - z0) });
}
// turned along Z. prof: [[radius, z], ...] in drawing order (front to back turns the skin inside out: linings)
const turned = (prof, { seg = 20, smoothing = 1 } = {}) => K.place(K.lathe(prof, { seg, smoothing }), { r: [Math.PI / 2, 0, 0] });
const paintOn = (g, c, fn = () => 1) => { const q = new THREE.Color(c); return K.tint(g, (...a) => { const k = fn(...a); return [q.r * mix(1, k, 0.8), q.g * k, q.b * k]; }); };

// one cork, standing on y = 0: r = radius of its fat end, h = height
function corkGeo(r, h, { seg = 10, band = TEAL, foot = true, fine = false } = {}) {
  const R = (v) => r * mix(0.78, 1, v), b0 = 0.36, b1 = 0.64, part = (p) => K.lathe(p, { seg, smoothing: 1 });
  const flat = (g) => { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setY(i, 0.01); return g; };      // plain row of the picture
  const up = (g) => { const a = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < a.count; i++) a.setY(i, clamp(p.getY(i) / h, 0, 1) * 0.9 + 0.05); return g; };
  const low = up(part([...(foot ? [[0, 0], [R(0) * 0.8, 0]] : []), [R(0.06), h * 0.08], [R(b0), h * b0]]));
  const ring = flat(part(fine ? [[R(b0) * 0.99, h * (b0 - 0.005)], [R(b0) * 1.05, h * (b0 + 0.03)], [R(b1) * 1.05, h * (b1 - 0.03)], [R(b1) * 0.99, h * (b1 + 0.005)]] : [[R(b0) * 1.03, h * b0], [R(b1) * 1.03, h * b1]]));
  const side = up(part([[R(b1), h * b1], [R(0.95), h * 0.86], ...(fine ? [[R(1) * 0.965, h * 0.94]] : []), [R(1) * 0.85, h * 0.985]])), lid = flat(part([[R(1) * 0.85, h * 0.985], [0, h]]));
  const c = (x, y) => mix(0.82, 1, sstep(0, h * 0.8, y)), g = K.merge([paintOn(low, CORK, c), paintOn(side, CORK, c), paintOn(lid, CORK, () => 1.05), paintOn(ring, band)]); return K.smooth(g);
}
// a few long pores, as on a real cork
let corkM = null;
const corkMat = () => (corkM ??= K.mat('#ffffff', { finish: 'matte', vertexColors: true, map: K.paint(64, 64, (g, w, h) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.lineCap = 'round'; g.strokeStyle = '#dcab80'; g.lineWidth = 2;
  for (const [x, y, l] of [[6, 10, 6], [20, 20, 4], [33, 8, 6], [47, 17, 5], [58, 9, 3], [12, 46, 6], [28, 53, 4], [40, 44, 6], [54, 52, 5]]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y + 0.6); g.stroke(); }
}) }));

// painted wood: long soft streaks that run down the stock
const woodTex = () => K.paint(64, 128, (g, w, h) => {
  g.fillStyle = '#b5602a'; g.fillRect(0, 0, w, h); g.lineCap = 'round';
  [[5, 5, 0.45], [15, 2.5, 0.4], [24, 6, 0.4], [36, 3, 0.45], [46, 5, 0.45], [57, 2.5, 0.4]].forEach(([x, lw, a], i) => { for (const ox of [-w, 0, w]) { g.strokeStyle = i % 2 ? K.hex('#7d3a18', a) : K.hex('#d98540', a); g.lineWidth = lw; g.beginPath(); for (let y = -4; y <= h + 4; y += 4) g.lineTo(x + ox + Math.sin(y * 0.045 + i * 1.7) * 3, y); g.stroke(); } });
});
// candy stripe for the pump: a barber's twist between two plain red ends
const stripeTex = () => K.paint(128, 128, (g, w, h) => {
  g.fillStyle = CREAM; g.fillRect(0, 0, w, h); g.fillStyle = RED; const n = 4, p = w / n, run = p * 1.5;
  for (let i = -3; i <= n; i++) { g.beginPath(); g.moveTo(i * p, 0); g.lineTo(i * p + p * 0.5, 0); g.lineTo(i * p + p * 0.5 + run, h); g.lineTo(i * p + run, h); g.closePath(); g.fill(); }
  g.fillStyle = DEEP; g.fillRect(0, 0, w, h * 0.15); g.fillRect(0, h * 0.85, w, h * 0.15);
});

// ---------- the gun, hung on joint `at` of a model
function buildGun(M, at = null) {
  M.joint('gun', at); const gun = 'gun';
  const brass = K.mat(BRASS, { finish: 'metal', env: 0.42 }), paint = K.mat('#ffffff', { finish: 'gloss', vertexColors: true, env: 0.08, spec: 0.22 });
  const wood = K.mat('#ffffff', { finish: 'satin', map: woodTex() });
  // stock: a turned neck for the hand, then one lazy S down into a fat heel
  M.add(K.shadeBelow(sweep([[-0.345, -0.05, 0.066, 0.1, 2.2], [-0.29, -0.052, 0.07, 0.1, 2.15], [-0.215, -0.044, 0.06, 0.077, 2.05], [-0.14, -0.018, 0.045, 0.05], [-0.07, 0.008, 0.039, 0.042], [-0.01, 0.048, 0.042, 0.046], [0.05, 0.095, 0.05, 0.054]], { seg: 12 }), -0.15, 0.03, 0.72), wood, gun);
  // heel pad and body, lacquered red
  const pad = sweep([[-0.384, -0.05, 0.044, 0.074, 2.1], [-0.371, -0.05, 0.064, 0.099, 2.2], [-0.35, -0.05, 0.071, 0.108, 2.2], [-0.335, -0.05, 0.064, 0.1, 2.2]], { seg: 14, sub: 1 });
  const body = sweep([[0.012, 0.12, 0.036, 0.04, 2.2], [0.026, 0.122, 0.06, 0.062, 2.4], [0.055, AX, 0.074, 0.074, 2.6], [0.15, AX, 0.08, 0.079, 2.7], [0.235, AX, 0.076, 0.076, 2.5], [0.258, AX, 0.066, 0.068, 2.3]], { seg: 16, sub: 1 });
  const L = [paintOn(pad, RED), paintOn(body, RED, (x, y) => mix(0.74, 1, sstep(0.055, 0.13, y)))];
  // a shooting-gallery bullseye on each cheek
  const T = [[0, 0.0115], [0.014, 0.0105], [0.014, 0.0105], [0.028, 0.0085], [0.028, 0.0085], [0.043, 0.005], [0.048, -0.005]].reverse();
  for (const s of [-1, 1]) for (const [a, b, c] of [[0, 2, CREAM], [3, 4, TEAL], [5, 6, CREAM]]) L.push(paintOn(K.place(K.lathe(T.slice(a, b + 1), { seg: 12, smoothing: 1 }), { r: [0, 0, -s * Math.PI / 2], p: [s * 0.0785, AX - 0.002, 0.15] }), c));
  // lining of the horn, darker down the throat
  L.push(paintOn(turned([[0.18, 0.729], [0.137, 0.702], [0.098, 0.66], [0.07, 0.61], [0.056, 0.565], [0, 0.56]]), RED, (x, y, z) => mix(0.35, 1, sstep(0.58, 0.71, z))).translate(0, AX, 0));
  M.add(K.merge(L), paint, gun);
  // brass: barrel and horn in one pull, rolled lip, collar, neck ferrule, cork rails, feed cowl, trigger guard
  const horn = turned([[0.05, 0.242], [0.072, 0.243], [0.079, 0.25], [0.079, 0.27], [0.06, 0.279], [0.06, 0.512], [0.079, 0.518], [0.077, 0.536], [0.067, 0.55], [0.07, 0.59], [0.084, 0.632], [0.112, 0.674], [0.147, 0.703], [0.185, 0.718], [0.2, 0.729], [0.192, 0.742], [0.177, 0.737], [0.168, 0.712]], { seg: 20 }).translate(0, AX, 0);
  const rod = (pts, r, o = {}) => K.tube(pts, r, r, { seg: 6, rings: 10, ...o });
  const B = [horn, K.place(K.lathe([[0.036, -0.018], [0.0525, -0.009], [0.0525, 0.009], [0.036, 0.018]], { seg: 12, smoothing: 1 }), { r: [Math.PI / 2 - 0.66, 0, 0], p: [0, 0.066, 0.01] })];
  B.push(sweep([[-0.05, 0.212, 0.02, 0.012, 2.4], [-0.042, 0.206, 0.04, 0.02, 2.6], [-0.02, 0.202, 0.047, 0.02, 2.8], [0.23, 0.202, 0.047, 0.02, 2.8]], { seg: 12, sub: 1 }));   // the tray the corks stand in
  B.push(K.place(K.ball(0.054, 0.086, 0.036, 10), { p: [0, 0.186, 0.243] }));
  B.push(rod([V3(0, 0.07, 0.07), V3(0, 0.022, 0.078), V3(0, -0.012, 0.115), V3(0, 0.0, 0.17), V3(0, 0.035, 0.195), V3(0, 0.07, 0.2)], 0.01, { rings: 8, seg: 5, up: V3(1, 0, 0) }));
  M.add(K.merge(B), brass, gun);
  // moving parts
  M.joint('trigger', gun, [0, 0.068, 0.142]);
  M.add(paintOn(K.tube([V3(0, 0.01, 0), V3(0, -0.018, 0.006), V3(0, -0.04, 0.0), V3(0, -0.056, 0.012)], (v) => mix(0.012, 0.009, v), (v) => mix(0.011, 0.008, v), { seg: 6, rings: 4, up: V3(1, 0, 0) }), TEAL), paint, 'trigger', { name: 'triggerBlade' });
  M.joint('pump', gun, [0, AX, PUMP_Z]);
  const P = [[0.058, -0.086], [0.09, -0.086], [0.103, -0.076], [0.101, -0.062], [0.0905, -0.053], [0.086, 0], [0.0905, 0.053], [0.101, 0.062], [0.103, 0.076], [0.09, 0.086], [0.058, 0.086]];
  const pump = K.skinGrid(16, P.length - 1, (u, v) => { const [r, z] = P[Math.round(v * (P.length - 1))]; return V3(Math.cos(u * TAU) * r, Math.sin(u * TAU) * r, z); }, { vOf: (v) => clamp(P[Math.round(v * (P.length - 1))][1] / 0.172 + 0.5, 0.01, 0.99) });
  M.add(pump, K.mat('#ffffff', { finish: 'gloss', map: stripeTex(), env: 0.08, spec: 0.3 }), 'pump', { name: 'pumpSleeve' });
  // spare corks, back to front in one mesh: hide the first ones with the draw range and the rest slide forward under the cowl
  M.joint('corks', gun, [0, 0.208, 0]);
  const row = Array.from({ length: SLOTS }, (_, i) => K.place(corkGeo(0.0332, 0.08, { foot: false }), { p: [0, 0, i * PITCH] })), per = row[0].index.count;
  const cm = M.add(K.merge(row), corkMat(), 'corks', { name: 'corkRow' }); cm.userData.per = per;
  M.joint('muzzle', gun, MUZZLE);
  M.joint('plug', gun, [0, AX, 0.575]);
  M.add(K.place(corkGeo(0.08, 0.105, { foot: false, seg: 12 }), { r: [Math.PI / 2, 0, 0] }), corkMat(), 'plug', { name: 'plugCork' });
  return M;
}
// the bare weapon, as the game would hold it
export function weapon() { const M = new K.Model('gallery_pump'); buildGun(M); return M.bake(); }

// ---------- motion. All of it follows from the time since the shot
const setAmmo = (g, n) => { const m = g.getObjectByName('corkRow'), p = m.userData.per; n = clamp(n, 0, SLOTS); m.visible = n > 0; m.geometry.setDrawRange((SLOTS - n) * p, n * p); };
const span = (a, b, x) => ease(clamp((x - a) / (b - a), 0, 1));
// five shots at the game's pace, then a reload
export const CYCLE = CLIP * SHOT + RELOAD;
function shootState(t) {
  const T = ((t % CYCLE) + CYCLE) % CYCLE, i = Math.floor(T / SHOT);
  if (i >= CLIP) { const r = T - CLIP * SHOT; return { u: 9, i: 0, kick: 0, back: span(1.55, 1.68, r) * (1 - span(1.76, 1.9, r)), feed: 0, trig: 0, ammo: Math.floor(clamp((r - 0.45) / 0.2, 0, SLOTS)), plug: span(1.78, 1.9, r), reload: Math.sin(Math.PI * clamp(r / RELOAD, 0, 1)), last: 0 }; }
  const u = T - i * SHOT, last = i === CLIP - 1;
  return { u, i, kick: Math.max(0, 1 - u / 0.14), jolt: u < 0.32 ? Math.sin(Math.PI * Math.min(1, Math.pow(u / 0.32, 0.45))) : 0, back: last ? 0 : span(0.2, 0.33, u) * (1 - span(0.4, 0.54, u)), feed: last ? 0 : span(0.4, 0.54, u), trig: 1 - span(0.06, 0.16, u), ammo: SLOTS - i, plug: last ? 0 : span(0.42, 0.56, u), reload: 0 };
}
function poseGun(g, J, q) {
  J.pump.position.z = PUMP_Z - STROKE * q.back; J.trigger.rotation.x = 0.42 * q.trig;
  J.corks.position.z = PITCH * q.feed; setAmmo(g, q.ammo);
  J.plug.visible = q.plug > 0.01; J.plug.position.z = 0.575 - 0.1 * (1 - q.plug); J.plug.scale.setScalar(mix(0.6, 1, q.plug));
}
const REST = { u: 9, i: 0, kick: 0, jolt: 0, back: 0, feed: 0, trig: 0, ammo: SLOTS, plug: 1, reload: 0 };

// ---------- the shot: six fat corks and a puff of confetti
const BANDS = [TEAL, RED, YELLOW];
export function pellet({ band = TEAL, fine = false } = {}) { // centred on the origin, flies along +Z, narrow end first. About the game's 0.09 m radius
  const g = new THREE.Group(); g.name = 'cork_shot'; const m = new THREE.Mesh(K.place(corkGeo(0.078, 0.15, { band, seg: fine ? 22 : 12, fine }), { r: [-Math.PI / 2, 0, 0], p: [0, 0, 0.075] }), corkMat()); m.castShadow = true; g.add(m); return g;
}
const dirs = Array.from({ length: PELLETS }, (_, i) => { const a = i / PELLETS * TAU + 0.4, k = Math.tan(SPREAD) * (i % 2 ? 1 : 0.6); return V3(Math.cos(a) * k, Math.sin(a) * k, 1).normalize(); });
function buildBurst() {
  const g = new THREE.Group(); g.name = 'burst'; const corks = dirs.map((d, i) => { const p = pellet({ band: BANDS[i % 3] }); g.add(p); return p; });
  const puffGeo = K.merge(Array.from({ length: 7 }, (_, i) => { const a = i / 7 * TAU, r = 0.05 + 0.013 * Math.sin(i * 2.4); return K.place(new THREE.IcosahedronGeometry(r, 1), { p: [Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0.01 * Math.sin(i * 3.1)] }); })); K.smooth(puffGeo);
  const puff = new THREE.Mesh(puffGeo, K.mat('#fff6e2', { finish: 'cloth', glow: 0.18 })); puff.name = 'puff'; g.add(puff);
  const N = 20, bit = K.rbox(0.062, 0.04, 0.008, 0.0038, 1), conf = new THREE.InstancedMesh(bit, K.mat('#ffffff', { finish: 'satin', unique: true, glow: 0.12 }), N); conf.name = 'confetti'; conf.frustumCulled = false; conf.castShadow = true;
  const C = [RED, YELLOW, TEAL, '#ff8a3d', CREAM]; for (let i = 0; i < N; i++) conf.setColorAt(i, new THREE.Color(C[i % 5])); g.add(conf); g.userData.parts = { corks, puff, conf }; return g;
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
// u: seconds since the shot. reach: how far the corks get before they shrink away (the game's fly 20 m; the gallery shows the first bit)
function poseBurst(g, u, { reach = 1.5, life = 0.46, seed = 0, wide = 1, down = V3(0, -1, 0), size = 1 } = {}) {
  const { corks, puff, conf } = g.userData.parts, a = clamp(u / life, 0, 1), on = u >= 0 && a < 1; g.visible = u >= 0 && u < 0.75;
  corks.forEach((c, i) => { c.visible = on; const d = dirs[(i + seed) % PELLETS]; c.position.set(d.x * wide, d.y * wide, d.z).multiplyScalar(0.04 + reach * (1 - Math.pow(1 - a, 1.5)) * (0.86 + 0.05 * i)); c.quaternion.setFromUnitVectors(V3(0, 0, 1), d); c.rotateX(u * (4 + i * 1.3) * (i % 2 ? 1 : -1)); c.scale.setScalar(size * (sstep(0, 0.06, a) * 0.5 + 0.5) * (1 - sstep(0.82, 1, a))); });
  const p = clamp(u / 0.34, 0, 1); puff.visible = u >= 0 && p < 1; const grow = 0.6 + 0.95 * Math.sqrt(p); puff.position.z = 0.02 + 0.26 * Math.sqrt(p); puff.scale.set(grow, grow, grow).multiplyScalar(size * (1 - sstep(0.5, 1, p))); puff.rotation.z = u * 1.5;
  const f = clamp(u / 0.72, 0, 1); conf.visible = u >= 0 && f < 1;
  for (let i = 0; i < conf.count; i++) { const b = i * 2.399 + seed, r = (0.12 + 0.36 * ((i * 0.7549 + 0.3) % 1)) * (1 - Math.pow(1 - f, 2.6)), z = (0.1 + 0.75 * ((i * 0.5698 + 0.1) % 1)) * (1 - Math.pow(1 - f, 2.6)); const k = size * (1 - sstep(0.6, 1, f)) * sstep(0, 0.06, f); _m.compose(V3(Math.cos(b) * r, Math.sin(b) * r, z).addScaledVector(down, 0.42 * f * f), _q.setFromEuler(_e.set(u * 9 + i, u * 7 + i * 2, i)), V3(k, k, k)); conf.setMatrixAt(i, _m); }
  conf.instanceMatrix.needsUpdate = true;
}

// ---------- 0: in the field
const HOVER = 0.71;
function buildField() {
  const M = new K.Model('gear_gallery_pump'); addStand(M, { color: RED, hover: HOVER }); M.joint('tilt', 'float', [0, 0, 0], [-0.5, Math.PI / 2, 0]); M.J.tilt.rotation.order = 'YXZ'; M.J.tilt.userData.rest.r.copy(M.J.tilt.rotation);
  M.joint('hang', 'tilt', [0, -0.07, -0.19]); buildGun(M, 'hang'); return M.bake();
}
function animateField(g, t) { const J = bobStand(g.userData.model, t, { y: HOVER }); poseGun(g, J, REST); }

// ---------- 1: held. pip.reach() points a straight arm; these arms are short and the gun is close, so the elbow has to bend as well.
// Same idea, one step further: `target` is where the middle of the mitten goes, `thumb` which way the thumb looks.
const _a = V3(), _b = V3(), _c = V3(), _x = V3(), _y = V3(), _z = V3(), _w = new THREE.Quaternion();
const PALM = 0.108 * 0.92 * 1.25;
function setDown(bone, dir, thumb) { _y.copy(dir).negate().normalize(); _x.crossVectors(_y, thumb).normalize(); _z.crossVectors(_x, _y); _m.makeBasis(_x, _y, _z); _q.setFromRotationMatrix(_m); bone.parent.getWorldQuaternion(_w).invert(); bone.quaternion.copy(_w.multiply(_q)); bone.updateWorldMatrix(false, true); }
function grab(pip, k, target, elbow, thumb) {
  const arm = pip.joints['arm' + k], fore = pip.joints['fore' + k], hand = pip.joints['hand' + k], home = (arm.userData.home ??= arm.position.clone()); arm.position.copy(home); hand.rotation.set(0, 0, 0);
  pip.reach(k, target); const L1 = pip.D.a1 * 1.25, L2 = pip.D.a2 * 1.25 + PALM; arm.getWorldPosition(_a); _b.copy(target).sub(_a); let d = _b.length(); _b.normalize();
  const over = d - (L1 + L2) * 0.992; if (over > 0) { const s = Math.min(over, 0.075); _a.addScaledVector(_b, s); arm.position.copy(arm.parent.worldToLocal(_c.copy(_a))); d -= s; } // a shrug: the shoulder goes along
  d = clamp(d, 0.13, (L1 + L2) * 0.999); const h = (L1 * L1 - L2 * L2 + d * d) / (2 * d), o = Math.sqrt(Math.max(0, L1 * L1 - h * h)); _c.copy(elbow).addScaledVector(_b, -elbow.dot(_b)).normalize();
  const E = _a.clone().addScaledVector(_b, h).addScaledVector(_c, o), th = thumb.clone(); arm.parent.updateWorldMatrix(true, false); setDown(arm, E.clone().sub(_a), th); setDown(fore, target.clone().sub(E), th);
}
const HOLD = V3(0.325, 0.655, -0.12);
function buildHeld() {
  const M = new K.Model('held'); M.joint('hold', null, HOLD.toArray()); buildGun(M, 'hold'); const g = M.bake(), pip = makePip(); g.add(pip.root); g.userData.pip = pip; const b = buildBurst(); M.J.muzzle.add(b); g.userData.burst = b; return g;
}
function animateHeld(g, t, { anim, dt = 1 / 60 } = {}) {
  const J = g.userData.model.rest(), pip = g.userData.pip, q = anim === 'idle' ? REST : shootState(t), j = q.jolt || 0, br = Math.sin(t * 2.1) * 0.004;
  pip.root.rotation.y = 0.55; pip.pose(t, 'stand', dt); const B = pip.joints;
  B.spine.rotation.set(0.03 - 0.06 * j, 0.6, 0); B.head.rotation.set(0.04 - 0.08 * j - 0.05 * q.reload, -0.95 - 0.12 * q.reload, 0.05);
  B.legL.rotation.set(-0.14, 0, -0.1); B.legR.rotation.set(0.12, 0, 0.1); B.shinL.rotation.x = B.shinR.rotation.x = 0.05; B.footL.rotation.set(0.09, -0.22, 0.1); B.footR.rotation.set(-0.17, 0.22, -0.1); B.hips.position.y = pip.D.hip;
  J.hold.position.set(HOLD.x, HOLD.y + br + 0.012 * j, HOLD.z - 0.055 * j); J.hold.rotation.set(-0.03 - 0.1 * j - 0.16 * q.reload, 0, 0);
  poseGun(g, J, q); g.updateMatrixWorld(true);
  grab(pip, 'R', J.gun.localToWorld(V3(...GRIP)), V3(0.35, -0.35, -1), V3(0.55, 1, 0)); grab(pip, 'L', J.pump.localToWorld(V3(-0.02, -0.062, 0)), V3(-0.4, -1, 0.1), V3(-0.25, 1, 0.3));
  poseBurst(g.userData.burst, q.u, { reach: 1.3, seed: q.i, wide: 1.25 });
}

// ---------- 2: first person. firstPerson.js puts the gun at (0.32k, -0.29k, -0.46) in front of the eye (k = tan of half the 76 degree
// lens), turned by (-0.11, pi + 0.16, 0) and scaled to 0.52. The gallery's lens is much longer and stands at its front three-quarter
// angle, so the gun is turned here until that camera sees the very side of it that the player's eye sees.
const FK = Math.tan(38 * Math.PI / 180), EYE = V3(0.32 * FK, -0.29 * FK, -0.46), FS = 0.52;
function buildFirst() {
  const M = new K.Model('first_person'), az = 0.6, el = 0.3; M.joint('eye', null, [0, 1, 0]); M.J.eye.quaternion.setFromEuler(new THREE.Euler(-el, az, 0, 'YXZ')); M.J.eye.userData.rest.r.copy(M.J.eye.rotation);
  M.joint('hold', 'eye'); buildGun(M, 'hold'); const g = M.bake(), b = buildBurst(); M.J.muzzle.add(b); g.userData.burst = b;
  const ret = new THREE.Mesh(K.merge([new THREE.RingGeometry(0.03, 0.04, 24), new THREE.CircleGeometry(0.009, 12)]), K.glow('#ffffff', { side: THREE.DoubleSide })); ret.name = 'aimMark'; M.J.eye.add(ret); return g;
}
function animateFirst(g, t, { anim } = {}) {
  const J = g.userData.model.rest(), q = anim === 'shoot' ? shootState(t) : REST, bob = anim === 'shoot' ? 0 : 0.006 * Math.sin(t * 2.1);
  const p = V3(EYE.x, EYE.y + bob - 0.14 * q.reload, EYE.z + 0.045 * q.kick), turn = new THREE.Quaternion().setFromUnitVectors(p.clone().negate().normalize(), V3(0, 0, 1));
  J.hold.position.set(p.x / FS, p.y / FS, q.kick * 0.045 / FS); J.hold.quaternion.copy(turn).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.11 - 0.13 * q.kick + 0.5 * q.reload, Math.PI + 0.16, -0.46 * q.reload, 'YXZ')));
  poseGun(g, J, q); g.updateMatrixWorld(true); J.muzzle.getWorldQuaternion(_w).invert(); poseBurst(g.userData.burst, q.u, { reach: 2.2, seed: q.i, down: V3(0, -1, 0).applyQuaternion(_w) });
}

// ---------- 3: the corks
function buildCorks() {
  const M = new K.Model('corks'); M.joint('big', null, [-0.62, 0.62, 0]); const p = pellet({ band: TEAL, fine: true }); p.scale.setScalar(3.4); M.J.big.add(p);
  M.joint('fan', null, [0.3, 0.62, -0.85], [0, 0.3, 0]); const b = buildBurst(); M.J.fan.add(b); M.root.userData.burst = b; return M.root;
}
function animateCorks(g, t) {
  const J = g.userData.model.rest(); J.big.position.y = 0.62 + Math.sin(t * 2.2) * 0.03; J.big.rotation.set(-0.5, 0.7 + t * 0.9, 0);
  const T = 2.4, u = (t % T) / T; poseBurst(g.userData.burst, 0.06 + u * 0.6, { reach: 1.7, life: 0.62, wide: 1.35 });   // a quarter of the real speed
}

export default {
  id: 'gear_gallery_pump', label: 'Boardwalk Shotgun', family: 'Weapons', old: 'gear_gallery_pump',
  blurb: 'A fairground cork gun: a brass trumpet horn, a candy-striped pump and a curvy wooden stock. The corks standing on top are the shots you have left, and each shot is a burst of fat corks and confetti.',
  build: buildField, anims: ['idle'], animate: animateField,
  hitbox: [{ type: 'cylinder', size: [0.6, 1.2], pos: [0, 0, 0], sensor: true, note: 'walk in to pick it up' }],
  views: [
    { label: 'In the field', build: buildField, animate: animateField, anims: ['idle'] },
    { label: 'Held', build: buildHeld, animate: animateHeld, anims: ['shoot', 'idle'], hitbox: [] },
    { label: 'First person', build: buildFirst, animate: animateFirst, anims: ['idle', 'shoot'], ground: 'none', hitbox: [] },
    { label: 'Corks', build: buildCorks, animate: animateCorks, anims: ['idle'], hitbox: [{ type: 'sphere', size: [0.31], pos: [-0.62, 0.62, 0], sensor: true, note: 'one cork, shown 3.4 times its size (0.09 m in play)' }] },
  ],
  notes: 'weapon() is the bare gun: grip at the origin, shoots along +Z. The game looks up no node by name for this weapon; it takes the muzzle from rec.muzzle or the bounding box, so set muzzle: [0, 0.125, 0.735]. Nodes: muzzle (where shots leave), pump (slides back 0.056 m along Z), trigger (turns about X, 0.42 rad), corks (mesh corkRow: four spare corks, hide spent ones with the draw range, slide the row forward 0.067 m to feed one), plug (the fifth cork, in the horn). pellet({ band }) is one shot, 0.09 m radius. The game moves the gun as a whole, so the pump, feed and trigger need a small hook on fire and reload.',
};
