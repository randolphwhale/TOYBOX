// Squeaky Mallet: a big toy hammer. Two hard cream caps, one pink drum between them folded in four wide pleats, and a plain yellow
// handle pushed into its underside. A bonk folds the pleats; the caps stay rigid.
// Weapon space: origin = middle of the fist, +Y = up the handle, +Z = the end that strikes. Two draw calls, one picture.
import * as K from '../kit.js';
import * as G from './_weapons_gear.js';
import { makePip } from '../pip.js';
const { THREE, V3, TAU, clamp, mix, sstep } = K;

export const HEAD_Y = 0.76, REACH = 0.4; // head centre above the fist; head centre to either striking face
const DESIGN = { head: '#ff5fa6', caps: '#fff0da', handle: '#ffc823' };

// A face that just turns away from the sun catches slivers of its own shadow, drawn as stripes. Here a face passes smoothly into shade as it turns away, so there are none.
// A face square to the sun is also a little brighter than one that slants, so the two sides of a pleat differ in full light too
function calm(m) {
  const first = m.onBeforeCompile, part = THREE.ShaderChunk.lights_fragment_begin.replace(/(directLight\.color \*= \( directLight\.visible && receiveShadow \) \? )(getShadow\( directionalShadowMap[^;]*?\))( : 1\.0;)/, '$1 mix(1.0, $2, smoothstep(0.0, 0.14, dot(geometryNormal, directLight.direction))) * smoothstep(-0.12, 0.14, dot(geometryNormal, directLight.direction)) * mix(0.56, 1.1, clamp(dot(geometryNormal, directLight.direction), 0.0, 1.0)) $3');
  m.onBeforeCompile = (s, r) => { first(s, r); s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_begin>', part); };
  m.customProgramCacheKey = () => 'gear3ds-mallet'; return m;
}

// ---------- the picture: four plain colours, each with one gentle blend into the shade. Across every cell = round the part (0 underneath or behind, 1 on top or in front), so there is no seam
const pictures = new Map();
function picture(picked = {}) {
  const id = JSON.stringify([picked?.head, picked?.caps, picked?.handle]); if (pictures.has(id)) return pictures.get(id);
  const c = G.colours(DESIGN, picked), P = (s) => c('head', s), C = (s) => c('caps', s), H = (s) => c('handle', s);
  const plain = (base, low, a) => (g, w, h) => { G.fill(g, w, h, base); G.fade(g, 0, 0, w * 0.7, h, low, a, 'left'); };
  const CELLS = {
    cap: { at: [0, 0, 64, 32], shine: [0, 0.3], paint: plain(C('#fdebcd'), C('#d6cdda'), 0.5) },
    face: { at: [64, 0, 64, 64], shine: [0, 0.2], paint(g, w, h) { G.fill(g, w, h, C('#fff2da')); G.fade(g, 0, h * 0.3, w, h * 0.7, C('#d6cdda'), 0.45); } }, // seen straight on, up is up
    drum: { at: [0, 32, 64, 32], shine: [0, 0], paint(g, w, h) { plain(P(), P('#dc3a92'), 0.5)(g, w, h); G.fade(g, 0, h * 0.35, w, h * 0.65, P('#c22a80'), 0.85, 'down'); } }, // up = the top of a fold; one soft shade down into the valley
    handle: { at: [0, 64, 48, 64], shine: [0, 0.6], paint: plain(H(), H('#ffa21f'), 0.6) },
  }, A = G.atlas(128, CELLS);
  // light glows through thin plastic, each colour in its own way: yellow stays orange in the shade, pink stays rose, cream goes to a cool lavender grey.
  // A tiny second picture with the same cells holds that glow
  const dim = (hex, k) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString(), glow = {}, soft = { cap: [C('#dccfd8'), 0.24], face: [C('#dccfd8'), 0.24], drum: [P('#ff4a90'), 0.24] };
  for (const k in CELLS) { const [hex, a] = soft[k] || [H('#ff9414'), 0.5]; glow[k] = { at: CELLS[k].at.map((v) => v / 4), paint: (g, w, h) => G.fill(g, w, h, dim(hex, a)) }; }
  const mat = calm(G.gearMat(A)); Object.assign(mat, { emissive: new THREE.Color('#ffffff'), emissiveIntensity: 1, emissiveMap: G.atlas(32, glow).map });
  const out = { A, mat }; pictures.set(id, out); return out;
}

// ---------- turned parts. A run is [cell, [radius, z, up in the cell], ...]: smooth along the run, a crisp edge where a new one starts.
// 'face' is laid on flat instead of wrapped. side -1 mirrors the part to the other end
function turned(A, runs, seg, side = 1) {
  return K.merge(runs.map(([cell, ...pts]) => {
    const pos = [], nor = [], uv = [], idx = [], n = pts.length, N = pts.map(() => [0, 0]);
    for (let j = 0; j < n - 1; j++) { const dr = pts[j + 1][0] - pts[j][0], dz = pts[j + 1][1] - pts[j][1]; for (const k of [j, j + 1]) { N[k][0] += dz; N[k][1] -= dr; } }
    pts.forEach(([r, z, v], j) => { const l = Math.hypot(...N[j]) || 1; for (let i = 0; i < seg; i++) { const a = i / seg * TAU, s = Math.sin(a), c = -Math.cos(a); // a = 0 is the underside
      pos.push(s * r, c * r, z * side); nor.push(s * N[j][0] / l, c * N[j][0] / l, side * N[j][1] / l); uv.push(cell === 'face' ? [0.5 + s * r / 0.64, 0.5 + c * r / 0.64] : [0.06 + 0.86 * (1 - Math.abs(1 - i / seg * 2)), 0.1 + 0.8 * v]); } });
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) { const a = j * seg + i, b = j * seg + (i + 1) % seg, c = a + seg, d = b + seg, t = (x, y, z) => (side > 0 ? idx.push(x, y, z) : idx.push(x, z, y)); if (pts[j][0]) t(a, b, d); if (pts[j + 1][0]) t(a, d, c); }
    const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(pos, 3)); g.setAttribute('normal', new F(nor, 3)); g.setIndex(idx);
    return A.uv(g, cell, (x, y, z, nx, ny, nz, i) => uv[i]);
  }));
}
// ---------- the head. Each side of a pleat keeps its length, so when the bellows closes the ridges are pushed outward
const SEG = 24, SIDES = 4, VALLEY = 0.226, RIDGE = 0.286, OPEN = 0.07, SHUT = 0.0265, SLANT2 = OPEN * OPEN + (RIDGE - VALLEY) ** 2, RIM_R = 0.313, BEVEL = 0.018;
export const PRESS = (OPEN - SHUT) * SIDES; // how far a cap travels when its bellows is shut
function half(A, k, side = 1) { // one half of the head, its pleats k shut
  const h = mix(OPEN, SHUT, k), ridge = VALLEY + Math.sqrt(SLANT2 - h * h), runs = [], at = (i) => (i & 1 ? ridge : VALLEY);
  for (let i = 0; i < SIDES; i++) runs.push(['drum', [at(i), h * i, i & 1], [at(i + 1), h * (i + 1), 1 - (i & 1)]]);
  const z = SIDES * h, e = z + REACH - SIDES * OPEN; // the cap's near and far ends
  runs.push(['cap', [VALLEY - 0.01, z, 0.5], [RIM_R, z, 0.5]], ['cap', [RIM_R, z, 0.5], [RIM_R, e - BEVEL, 0.5]], ['cap', [RIM_R, e - BEVEL, 0.5], [RIM_R - BEVEL, e, 0.5]], ['face', [RIM_R - BEVEL, e], [0, e]]);
  return turned(A, runs, SEG, side);
}
function headGeo(A) {
  const at = (front, back) => K.merge([half(A, front), half(A, back, -1)]), g = at(0, 0), F = at(1, 0), B = at(0, 1);
  for (const k of ['position', 'normal']) g.morphAttributes[k] = [F.attributes[k], B.attributes[k]]; return g;
}
// one plain rod, a little thicker at the end he holds. Its top is inside the drum
const END = -0.175;
// it goes into a plain pink block on the drum's underside, so it never meets the folds
const seatGeo = (A) => A.uv(G.block(0.15, 0.115, 0.12, 0.014).translate(0, HEAD_Y - 0.2595, 0), 'drum', (x, y, z, nx, ny) => [0.12, 0.95]);
const handleGeo = (A) => K.merge([seatGeo(A), turned(A, [['handle', [0, END, 0], [0.053, END, 0]], ['handle', [0.053, END, 0], [0.064, END + 0.011, 0.05]], ['handle', [0.064, END + 0.011, 0.05], [0.053, 0, 0.4], [0.047, HEAD_Y - VALLEY + 0.03, 1]]], 10).rotateX(-Math.PI / 2)]);

// the bare weapon. Squeeze its head with squash()
export function weapon(opts = {}) {
  const { A, mat } = picture(opts.palette), M = new K.Model('squeaky_mallet'), head = M.joint('head', null, [0, HEAD_Y, 0]);
  M.add(handleGeo(A), mat, M.root, { name: 'malletHandle' }); M.head = M.add(headGeo(A), mat, head, { name: 'malletHead' });
  M.socket('tip', M.root, [0, HEAD_Y, REACH]); M.socket('base', M.root, [0, HEAD_Y, -REACH]);
  return M.bake();
}
// 0 at rest, 1 bellows shut, below 0 stretched on the rebound. The two ends can be pressed by different amounts
export const squash = (g, front, back = front) => { const m = g.userData.model.head.morphTargetInfluences; m[0] = front; m[1] = back; };

// ---------- 0 in the field
function buildField(opts) {
  const M = new K.Model('mallet_pickup'), f = M.joint('float', null, [0, 0.86, 0]), lean = new THREE.Group(), w = weapon(opts);
  w.rotation.y = Math.PI / 2; w.position.y = -0.44; lean.rotation.z = 0.24; lean.add(w); f.add(lean); return M.root;
}
function animateField(g, t) { const f = g.userData.model.rest().float; f.position.y += 0.035 * Math.sin(t * 2.2); f.rotation.y = t * 1.1; }

// ---------- 1 held
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), eu = new THREE.Euler(), hp = V3();
// turns the grip in the fist, in Pip's own space: tipped forward from upright, leaning out to clear his hat, then turned
// and turns the wrist under it, so the thumb always lies beside the grip on the head's side, the way a hammer is held
const THUMB = -0.62, up = V3();
function aim(g, pip, w, { pitch, lean, yaw, roll = 0 }) {
  g.updateWorldMatrix(true, true); qa.setFromEuler(eu.set(0, yaw, 0)).multiply(qb.setFromEuler(eu.set(0, 0, -lean))).multiply(qb.setFromEuler(eu.set(pitch, 0, 0))).multiply(qb.setFromEuler(eu.set(0, roll, 0)));
  qa.premultiply(g.getWorldQuaternion(qb)); const hand = pip.joints.handR;
  up.set(0, 1, 0).applyQuaternion(qa).applyQuaternion(hand.parent.getWorldQuaternion(qb).invert()); hand.rotation.y = Math.atan2(up.x, up.z) + THUMB; hand.updateWorldMatrix(false, true);
  w.quaternion.copy(pip.J.handR.getWorldQuaternion(qb).invert().multiply(qa));
}
// at rest it leans back beside his shoulder, outside the hat: where the fist is, and the grip's angles
export const REST = { hand: [0.44, 0.74, 0.3], pitch: -0.7, lean: 0.8, yaw: 0, roll: -0.45 };
function shoulder(g, t) {
  const { pip, w } = g.userData, [x, y, z] = REST.hand; pip.root.updateMatrixWorld(true);
  pip.reach('R', g.localToWorld(V3(x, y + 0.012 * Math.sin(t * 2.1), z))); aim(g, pip, w, REST);
}
function onPip(opts) { const pip = makePip(), g = new THREE.Group(), w = weapon(opts); pip.J.handR.add(w); g.add(pip.root); Object.assign(g.userData, { pip, w }); return g; }
function animateHeld(g, t, { dt }) { g.userData.pip.pose(t, 'stand', dt); shoulder(g, t); }

// ---------- 2 bonk
const key = (t, l) => { if (t <= l[0][0]) return l[0][1]; for (let i = 1; i < l.length; i++) if (t < l[i][0]) { const [a, x] = l[i - 1], [b, y, e] = l[i]; let u = (t - a) / (b - a); u = e === 'lin' ? u : e === 'in' ? u * u : e === 'out' ? 1 - (1 - u) * (1 - u) : u * u * (3 - 2 * u); return mix(x, y, u); } return l[l.length - 1][1]; };
const LOOP = 2.6, HIT = 0.98, OFF = 1.42, BONK_AT = [0.72, 1.0]; // seconds: loop, impact, the head leaves the ground; where it lands
function buildBonk(opts) {
  const g = onPip(opts), ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.07, 4, 32).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fff3d6' }));
  ring.name = 'hitRing'; ring.visible = false; g.add(ring); g.userData.ring = ring; return g;
}
// both feet stay planted, or take a real step, while the hips move: bends each leg to a foot placed at x, y, z in Pip's own space
const hq = new THREE.Quaternion(), fq = new THREE.Quaternion(), foot = V3();
function plant(pip, n, s, x, y, z, turn) {
  const J = pip.joints, D = pip.D, a = D.t1, b = D.hip - D.t1 - D.ankle; hq.copy(J.hips.quaternion).invert();
  foot.set(x, D.ankle + y, z).sub(J.hips.position).applyQuaternion(hq); foot.x -= s * D.hipX;
  const l = Math.min(foot.length(), a + b - 0.002), k = Math.acos(clamp((l * l - a * a - b * b) / (2 * a * b), -1, 1)), A = a + b * Math.cos(k), f = Math.asin(clamp(foot.x / A, -0.9, 0.9));
  J['leg' + n].rotation.set(Math.atan2(foot.z, foot.y) - Math.atan2(-b * Math.sin(k), -A * Math.cos(f)), 0, f); J['shin' + n].rotation.set(k, 0, 0);
  J['foot' + n].quaternion.setFromEuler(eu.set(0, turn, 0)).premultiply(fq.copy(J.hips.quaternion).multiply(J['leg' + n].quaternion).multiply(J['shin' + n].quaternion).invert());
}
// lowest point of the head with the handle pitched `al` from upright, the hand at height h and the head squashed by k
const RIM = [[RIM_R, REACH - BEVEL], [RIM_R - BEVEL, REACH]];
const lowest = (h, al, k) => { let m = 9; for (const [r, z] of RIM) for (const e of [-1, 1]) m = Math.min(m, h + (HEAD_Y + e * r) * Math.cos(al) - (z - PRESS * k) * Math.sin(al)); return m; };
const SIDE = 0.21, TURN = 0, TILT = -0.12, ROLL = 0.36, YAW = 0.82, ARM = 0.64;
function animateBonk(g, t) {
  const { pip, w, ring } = g.userData, u = ((t % LOOP) + LOOP) % LOOP, J = pip.joints, D = pip.D, W = (l) => key(u, l), h = u - HIT;
  pip.pose(t, 'stand', 1); // full settle each frame, so the same t always gives the same picture
  // body: sink, rear up on the wind-up, fold over the hit, stand
  const c = W([[0, 0.1], [0.3, 0.5], [0.68, 0.0], [0.86, 0.45], [HIT, 1.2], [OFF, 1.05], [1.65, 0.7], [1.95, 0.0], [LOOP, 0.1]]);
  J.hips.position.y = D.hip - 0.075 * c; const side = W([[0, 0], [0.62, 0.02], [HIT, SIDE], [OFF, SIDE], [1.95, 0], [LOOP, 0]]); J.hips.position.x = -side; J.hips.position.z = side * 0.3; const turn = W([[0, 0], [0.72, 0], [HIT, TURN], [OFF, TURN], [1.95, 0], [LOOP, 0]]); // he steps aside as he strikes, so the bonk lands in front of him and his own body does not hide it from behind
  J.hips.rotation.set(W([[0, 0], [0.72, -0.12], [HIT, 0.22], [OFF, 0.2], [1.95, 0], [LOOP, 0]]), turn, TILT * side / SIDE);
  const step = (a, b) => (u <= a || u >= b ? 0 : Math.sin((u - a) / (b - a) * Math.PI)), out = W([[0, 0], [0.7, 0], [0.94, 1], [1.5, 1], [1.8, 0], [LOOP, 0]]); // the far foot steps out before the hit and back after it
  plant(pip, 'L', -1, -0.15 - 0.17 * out, 0.06 * Math.max(step(0.7, 0.94), step(1.5, 1.8)), 0.03 + 0.05 * out, -0.22 - 0.1 * out); 
  const near = W([[0, 0], [0.74, 0], [0.96, 1], [1.46, 1], [1.74, 0], [LOOP, 0]]); plant(pip, 'R', 1, 0.15 - 0.13 * near, 0.03 * Math.max(step(0.74, 0.96), step(1.46, 1.74)), -0.03 + 0.03 * near, 0.22); // and the near foot follows
  J.spine.rotation.set(W([[0, 0.02], [0.3, 0.06], [0.72, -0.24], [0.87, -0.08], [HIT, 0.72, 'in'], [OFF, 0.62], [1.95, -0.02], [LOOP, 0.02]]), W([[0, -0.1], [0.72, -0.5], [0.87, -0.25], [HIT, 0.08], [OFF, 0.08], [2.0, -0.1], [LOOP, -0.1]]), W([[0, 0], [0.72, 0.21], [0.84, 0.21], [HIT, ROLL], [OFF, ROLL], [1.95, 0.05], [LOOP, 0]]));
  J.head.rotation.set(W([[0, -0.02], [0.72, 0.1], [HIT, -0.62], [OFF, -0.55], [1.95, -0.02], [LOOP, -0.02]]), W([[0, 0.1], [0.72, 0.45], [HIT, 0.1], [OFF, 0.1], [2.0, 0.1], [LOOP, 0.1]]), 0);
  J.armR.rotation.set(W([[0, -1.2], [0.72, -2.6], [0.8, -2.45], [0.9, -1.35], [HIT, -1.14], [OFF, -1.14], [1.95, -1.25], [LOOP, -1.2]]), 0, W([[0, 0.35], [0.72, 0.95], [0.82, 0.97], [0.92, 1.05], [HIT, ARM], [OFF, ARM], [1.95, 0.7], [LOOP, 0.35]])); J.foreR.rotation.set(W([[0, -0.35], [0.72, -0.2], [HIT, -0.12], [OFF, -0.2], [LOOP, -0.35]]), 0, 0);
  J.armL.rotation.set(W([[0, 0.05], [0.72, -0.7], [HIT, 0.75, 'out'], [OFF, 0.6], [1.95, 0.05], [LOOP, 0.05]]), 0, -W([[0, 0.65], [0.72, 1.15], [HIT, 0.95], [OFF, 0.9], [1.95, 0.65], [LOOP, 0.65]])); J.foreL.rotation.x = -0.38;
  // the swing stretches the front bellows; the hit shuts it, and a moment later the back cap runs on and shuts the other; then both spring open
  const press = (q) => { const r = q - 0.17; return q < 0 ? -0.35 * sstep(-0.14, -0.07, q) * sstep(0, -0.06, q) : q < 0.045 ? q / 0.045 : r < 0 ? 1 : Math.exp(-r * 5) * Math.cos(r * 3.4 * TAU) * (1 - sstep(1.1, 1.4, r)); };
  const k = press(h), kb = h < 0 ? 0 : h < 0.09 ? sstep(0.015, 0.09, h) : press(Math.max(h - 0.04, 0.05)); squash(w, k, kb);
  J.armR.rotation.x += 0.24 * Math.max(0, k); // the fist follows the head down, so the struck cap lies nearly flat
  // starts from the shoulder and goes back to it
  const own = [J.armR, J.foreR].map((j) => j.quaternion.clone()), rest = W([[0, 1], [0.4, 0], [1.75, 0], [2.3, 1]]);
  if (rest > 0) { shoulder(g, 0); [J.armR, J.foreR].forEach((j, i) => { j.quaternion.slerpQuaternions(own[i], j.quaternion.clone(), rest); }); }
  // the arm leads and the heavy head lags behind it, so the butt never crosses his forearm.
  // on the way down and while it rests, the handle's pitch is whatever puts the head exactly on the ground
  pip.root.updateMatrixWorld(true); pip.J.handR.getWorldPosition(hp); g.worldToLocal(hp);
  let al = W([[0, REST.pitch], [0.7, -0.6], [0.78, -0.66], [0.86, -0.1, 'in'], [HIT, 1.6, 'lin'], [OFF, 1.5, 'out'], [1.72, 0.6], [2.3, REST.pitch]]);
  let a0 = 0.6, a1 = 2.3; for (let i = 0; i < 18; i++) { const m = (a0 + a1) / 2; lowest(hp.y, m, k) > 0.004 ? (a0 = m) : (a1 = m); } al = h >= 0 && u < OFF ? a0 : Math.min(h < 0 ? mix(al, a0, sstep(-0.06, 0, h)) : al, a0);
  aim(g, pip, w, { pitch: al, lean: W([[0, REST.lean], [0.28, 1.23], [0.45, 1.14], [0.72, 0.86], [0.83, 1.02], [0.89, 0.6], [HIT, 0], [OFF, 0], [1.72, 0.6], [1.98, 0.85], [2.3, REST.lean]]), yaw: W([[0, REST.yaw], [0.72, 0], [0.84, 0.2], [0.92, 0.72], [HIT, YAW], [OFF, YAW], [1.72, 0.75], [2.0, 0.3], [2.3, REST.yaw]]), roll: REST.roll * rest });
  pip.rig.headMat.map = pip.rig.faces[h > -0.03 && h < 0.3 ? 1 : 0]; // eyes shut on the bonk
  // one soft ring on the ground
  const q = h / 0.5; ring.visible = q > 0 && q < 1; if (ring.visible) { const R = mix(0.3, 0.78, 1 - (1 - q) ** 2), y = 1 - q * q; ring.scale.set(R, Math.max(0.05, y * R), R); ring.position.set(BONK_AT[0], 0.04, BONK_AT[1]); }
}

const PIP_BOX = [{ type: 'capsule', size: [0.4, 2.0], note: "Pip's own hitbox, unchanged by the mallet" }];
export default {
  id: 'gear_base_toy_mallet', label: 'Squeaky Mallet', family: 'Weapons', old: 'gear_base_toy_mallet',
  blurb: 'A squeaky toy hammer: a big pink drum that folds up on a hit, a hard cream cap at each end, and a plain yellow handle.',
  palette: [{ key: 'head', label: 'Drum', design: DESIGN.head }, { key: 'caps', label: 'Caps', design: DESIGN.caps }, { key: 'handle', label: 'Handle', design: DESIGN.handle }],
  build: buildField, anims: ['idle'], animate: animateField,
  hitbox: [{ type: 'cylinder', size: [0.55, 1.6], sensor: true, note: 'walk into it to pick it up' }],
  views: [
    { label: 'In the field' },
    { label: 'Held', hitbox: PIP_BOX, build: onPip, animate: animateHeld, anims: ['hold'] },
    { label: 'Bonk', hitbox: [...PIP_BOX, { type: 'cylinder', size: [0.62, 0.7], pos: [BONK_AT[0], 0, BONK_AT[1]], sensor: true, note: 'the bonk, at the moment it lands' }], build: buildBonk, animate: animateBonk, anims: ['bonk'] },
  ],
  notes: `weapon({ palette }) returns the bare mallet. Origin = middle of the fist, +Y = up the handle, +Z = the end that strikes (the old head lay along X). Trail points, also empty nodes "tip" and "base": (0, ${HEAD_Y}, ${REACH}) and (0, ${HEAD_Y}, -${REACH}). `
    + `On a hit call squash(mallet, front, back): 1 shuts that bellows, 0 is rest, down to -0.5 stretches it. Shut the front in about 0.05 s, the back 0.04 s later, hold a tenth of a second, then a damped spring to 0. Each cap travels PRESS (${PRESS.toFixed(3)} m) and stays rigid; the pleats fold with two morph targets on the mesh "malletHead", so there is no scaling. `
    + 'The picture and material are shared by every copy with the same palette. REST is the lean beside his shoulder that keeps the big head clear of his hat. The game finds nothing on this weapon by name.',
};
