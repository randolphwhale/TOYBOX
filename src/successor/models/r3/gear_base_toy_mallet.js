// Squeaky Mallet: a moulded toy hammer. Two hard cream caps, a soft pink accordion bellows between them, and a yellow yoke that
// grips the bellows round its middle and ends in the socket the handle is pushed into. A bonk folds the pleats; the caps stay rigid.
// Weapon space: origin = middle of the fist, +Y = up the handle, +Z = the end that strikes. Two draw calls, one picture.
import * as K from '../kit.js';
import * as G from './_weapons_gear.js';
import { makePip } from '../pip.js';
const { THREE, V3, TAU, clamp, mix, sstep } = K;

export const HEAD_Y = 0.76, REACH = 0.4; // head centre above the fist; head centre to either striking face
const DESIGN = { head: '#ff5fa6', caps: '#fff0da', handle: '#ffc823' };

// A face that just turns away from the sun catches slivers of its own shadow, drawn as stripes. Here a face passes smoothly into shade as it turns away, so there are none
function calm(m) {
  const first = m.onBeforeCompile, part = THREE.ShaderChunk.lights_fragment_begin.replace(/(directLight\.color \*= \( directLight\.visible && receiveShadow \) \? )(getShadow\( directionalShadowMap[^;]*?\))( : 1\.0;)/, '$1 mix(1.0, $2, smoothstep(0.0, 0.14, dot(geometryNormal, directLight.direction))) * smoothstep(-0.12, 0.14, dot(geometryNormal, directLight.direction)) $3');
  m.onBeforeCompile = (s, r) => { first(s, r); s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_begin>', part); };
  m.customProgramCacheKey = () => 'gear3ds-calm'; return m;
}

// ---------- the picture. Across every cell = round the part (0 underneath or behind, 1 on top or in front), so there is no seam
const pictures = new Map();
function picture(picked = {}) {
  const id = JSON.stringify([picked?.head, picked?.caps, picked?.handle]); if (pictures.has(id)) return pictures.get(id);
  const c = G.colours(DESIGN, picked), P = (s) => c('head', s), C = (s) => c('caps', s), H = (s) => c('handle', s);
  const row = (g, w, y0, y1, col, a = 1) => { g.fillStyle = K.hex(col, a); g.fillRect(0, y0, w, y1 - y0); };
  // one flat side of a pleat: valley at the bottom, ridge at the top. A dark fold with a hard edge, one flat tone up to the ridge, a thin
  // worn line exactly on the ridge, and one narrow light high on the flank, the way vinyl shines
  const fold = (g, w, h, col, low, line, light) => { G.fill(g, w, h, P(col)); G.fade(g, 0, 0, w * 0.55, h, P(low), 0.4, 'left');
    const q = g.createLinearGradient(0, h, 0, h * 0.5); for (const [t, a] of [[0, 1], [0.4, 1], [0.5, 0.35], [0.9, 0]]) q.addColorStop(t, K.hex(P('#85105f'), a)); g.fillStyle = q; g.fillRect(0, h * 0.5, w, h * 0.5);
    K.poly(g, [[w * 0.79, h * 0.12], [w * 0.838, h * 0.12], [w * 0.822, h * 0.56], [w * 0.806, h * 0.56]], P(light)); row(g, w, 0, h * 0.075, P(line)); };
  const CELLS = {
    cap: { at: [0, 0, 80, 96], shine: [0, 0.4], paint(g, w, h) { const y = (v) => h * (1 - v); // bottom: the shoulder that takes the bellows, then the skirt. top: the rim and its bevel
      G.fill(g, w, h, C('#f9e2bc')); G.fade(g, 0, 0, w * 0.6, h, C('#d6cdda'), 0.6, 'left');
      row(g, w, y(0.14), y(0), C('#bdb6d2')); G.fade(g, 0, y(0.3), w, y(0.14) - y(0.3), C('#c3bdd6'), 0.6, 'up'); row(g, w, y(0.5), y(0.42), C('#aaa3c4')); row(g, w, y(0.55), y(0.51), C('#ffefd2')); row(g, w, y(0.845), y(0.815), C('#cdc6da'), 0.9); row(g, w, y(1), y(0.845), C('#ffefd2')); } },
    face: { at: [80, 0, 96, 96], shine: [0, 0.35], paint(g, w, h) { const m = w / 2, o = (r, col, a = 1, dy = 0) => K.oval(g, m, m + dy, r * m, r * m, K.hex(col, a)); // seen straight on, y up
      G.fill(g, w, h, C('#ffecca')); o(0.835, C('#9c94ba')); o(0.795, C('#cac3da')); o(0.784, C('#eaddd0'), 1, 1.6); o(0.758, C('#f9e2bc'), 1, 2.4); K.blob(g, m, h * 1.05, w * 0.75, C('#d3cde0'), 0.5); } },
    foldA: { at: [176, 160, 80, 46], shine: [0, 0.3], paint: (g, w, h) => fold(g, w, h, '#ff64a9', '#e84696', '#ff8cc0', '#ffa6cc') }, // the side of a pleat that looks at the handle
    foldB: { at: [176, 208, 80, 46], shine: [0, 0.3], paint: (g, w, h) => fold(g, w, h, '#f04c9a', '#d23488', '#ff8cc0', '#ff74b0') }, // the side that looks at the cap
    yoke: { at: [176, 68, 80, 44], shine: [0, 1], paint(g, w, h) { G.fill(g, w, h, H()); G.fade(g, 0, 0, w * 0.5, h, H('#f08a1c'), 0.6, 'left'); for (const v of [0.2, 0.8]) row(g, w, h * v - 1.6, h * v + 1.6, H('#fff0a0'), 0.95); row(g, w, 0, h * 0.1, H('#e07c1c'), 0.8); row(g, w, h * 0.9, h, H('#e07c1c'), 0.8); } },
    shaft: { at: [0, 96, 48, 160], shine: [0, 0.9], paint(g, w, h) { G.fill(g, w, h, H()); G.fade(g, 0, 0, w * 0.6, h, H('#ffa826'), 0.6, 'left'); G.fade(g, 0, 0, w, h * 0.16, H('#ee7416'), 0.7, 'up'); G.fade(g, 0, h * 0.92, w, h * 0.08, H('#ee7416'), 0.5); } },
    socket: { at: [48, 96, 48, 80], shine: [0, 1], paint(g, w, h) { G.fill(g, w, h, H()); G.fade(g, 0, 0, w, h * 0.55, H('#e8801a'), 0.7, 'up'); row(g, w, h * 0.8, h * 0.84, H('#fff0a0'), 0.9); row(g, w, h * 0.53, h * 0.6, H('#d9661a'), 0.8); } },
    grip: { at: [96, 96, 80, 160], shine: [0, 0], paint(g, w, h) { G.fill(g, w, h, P('#e33a8b')); G.fade(g, 0, 0, w * 0.6, h, P('#a01c72'), 0.45, 'left'); G.fade(g, 0, h * 0.75, w, h * 0.25, P('#a01c72'), 0.45);
      for (let i = 0; i < 2; i++) { const y = h * (0.34 + i * 0.26); row(g, w, y, y + 4, P('#a01c72'), 0.65); row(g, w, y + 4, y + 6, P('#ff8fc0'), 0.6); } row(g, w, 0, h * 0.06, P('#ff9cc6'), 0.9); } },
    knob: { at: [48, 176, 48, 80], shine: [0, 1], paint(g, w, h) { G.fill(g, w, h, H()); G.fade(g, 0, h * 0.4, w, h * 0.6, H('#e8801a'), 0.6); row(g, w, h * 0.1, h * 0.18, H('#d9661a'), 0.6); } },
    vent: { at: [176, 116, 40, 40], shine: [0, 1], paint(g, w, h) { const m = w / 2; G.fill(g, w, h, H('#e07c1c')); K.oval(g, m, m, m * 0.98, m * 0.98, H('#fff0a0')); K.oval(g, m, m, m * 0.84, m * 0.84, H()); for (const y of [-0.38, 0, 0.38]) { const l = y ? 0.36 : 0.52; g.lineCap = 'round'; K.line(g, [[m - l * m, m + y * m], [m + l * m, m + y * m]], H('#9a4410'), 4.4); } } },
  }, A = G.atlas(256, CELLS);
  // light glows through thin plastic, each colour in its own way: yellow stays orange in the shade, pink stays rose, cream goes to a cool lavender grey.
  // A tiny second picture with the same cells holds that glow
  const dim = (hex, k) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString(), glow = {}, soft = { cap: [C('#dccfd8'), 0.24], face: [C('#dccfd8'), 0.24], foldA: [P('#ff4a90'), 0.26], foldB: [P('#ff3a88'), 0.24], grip: [P('#ff4a86'), 0.16] };
  for (const k in CELLS) { const [hex, a] = soft[k] || [H('#ff7a10'), 0.55]; glow[k] = { at: CELLS[k].at.map((v) => v / 4), paint: (g, w, h) => G.fill(g, w, h, dim(hex, a)) }; }
  const mat = calm(G.gearMat(A)); Object.assign(mat, { emissive: new THREE.Color('#ffffff'), emissiveIntensity: 1, emissiveMap: G.atlas(64, glow).map });
  const out = { A, mat }; pictures.set(id, out); return out;
}

// ---------- turned parts. A run is [cell, [radius, z, up in the cell], ...]: smooth along the run, a crisp edge where a new one starts.
// 'face' and 'disc' are laid on flat instead of wrapped. side -1 mirrors the part to the other end
function turned(A, runs, seg, side = 1) {
  return K.merge(runs.map(([cell, ...pts]) => {
    const pos = [], nor = [], uv = [], idx = [], n = pts.length, N = pts.map(() => [0, 0]);
    for (let j = 0; j < n - 1; j++) { const dr = pts[j + 1][0] - pts[j][0], dz = pts[j + 1][1] - pts[j][1]; for (const k of [j, j + 1]) { N[k][0] += dz; N[k][1] -= dr; } }
    pts.forEach(([r, z, v], j) => { const l = Math.hypot(...N[j]) || 1; for (let i = 0; i < seg; i++) { const a = i / seg * TAU, s = Math.sin(a), c = -Math.cos(a); // a = 0 is the underside
      pos.push(s * r, c * r, z * side); nor.push(s * N[j][0] / l, c * N[j][0] / l, side * N[j][1] / l); uv.push(cell === 'disc' ? [0.5 + s * r / 0.08, 0.5 + c * r / 0.08] : cell === 'face' ? [0.5 + s * r / 0.6, 0.5 + c * r / 0.6] : [1 - Math.abs(1 - i / seg * 2), v]); } });
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) { const a = j * seg + i, b = j * seg + (i + 1) % seg, c = a + seg, d = b + seg, t = (x, y, z) => (side > 0 ? idx.push(x, y, z) : idx.push(x, z, y)); if (pts[j][0]) t(a, b, d); if (pts[j + 1][0]) t(a, d, c); }
    const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(pos, 3)); g.setAttribute('normal', new F(nor, 3)); g.setIndex(idx);
    return A.uv(g, cell === 'disc' ? 'vent' : cell, (x, y, z, nx, ny, nz, i) => uv[i]);
  }));
}
// ---------- the head. Each side of a pleat keeps its length, so when the bellows closes the ridges are pushed outward
const SEG = 16, CAP = 21, SIDES = 6, BAND = 0.052, VALLEY = 0.21, RIDGE = 0.287, OPEN = 0.038, SHUT = 0.009, SLANT2 = OPEN * OPEN + (RIDGE - VALLEY) ** 2;
export const PRESS = (OPEN - SHUT) * SIDES; // how far a cap travels when its bellows is shut
function half(A, k, side = 1) { // one half of the head, its bellows k shut
  const h = mix(OPEN, SHUT, k), ridge = VALLEY + Math.sqrt(SLANT2 - h * h), runs = [], at = (i) => (i & 1 ? ridge : VALLEY);
  for (let i = 0; i < SIDES; i++) runs.push([i & 1 ? 'foldB' : 'foldA', [at(i), BAND + h * i, i & 1], [at(i + 1), BAND + h * (i + 1), 1 - (i & 1)]]);
  const z = BAND + SIDES * h, D = REACH - BAND - SIDES * OPEN; // the cap's near edge and depth
  return K.merge([turned(A, runs, SEG, side), turned(A, [['cap', [VALLEY - 0.01, z, 0], [0.281, z + 0.006, 0.13]], ['cap', [0.281, z + 0.006, 0.15], [0.287, z + D * 0.45, 0.42]], ['cap', [0.287, z + D * 0.45, 0.42], [0.313, z + D * 0.5, 0.5]], ['cap', [0.313, z + D * 0.5, 0.5], [0.313, z + D - 0.016, 0.84]], ['cap', [0.313, z + D - 0.016, 0.84], [0.297, z + D, 1]],
    ['face', [0.297, z + D], [0.25, z + D]], ['face', [0.25, z + D], [0.238, z + D - 0.014]], ['face', [0.238, z + D - 0.014], [0, z + D - 0.014]]], CAP, side)]);
}
function headGeo(A) {
  const band = turned(A, [['yoke', [VALLEY, -BAND, 0], [0.286, -BAND, 0.05]], ['yoke', [0.286, -BAND, 0.05], [0.298, -BAND + 0.012, 0.2]], ['yoke', [0.298, -BAND + 0.012, 0.2], [0.298, BAND - 0.012, 0.8]], ['yoke', [0.298, BAND - 0.012, 0.8], [0.286, BAND, 0.95]], ['yoke', [0.286, BAND, 0.95], [VALLEY, BAND, 1]]], SEG);
  // the squeaker's vent, on top of the yoke
  const vent = turned(A, [['yoke', [0.04, 0.28, 0.05], [0.04, 0.308, 0.2]], ['disc', [0.04, 0.308], [0, 0.308]]], 8).rotateX(-Math.PI / 2);
  const at = (front, back) => K.merge([band, vent, half(A, front), half(A, back, -1)]), g = at(0, 0), F = at(1, 0), B = at(0, 1);
  for (const k of ['position', 'normal']) g.morphAttributes[k] = [F.attributes[k], B.attributes[k]]; return g;
}
function handleGeo(A) {
  const g = turned(A, [
  ['knob', [0, -0.23, 0], [0.052, -0.23, 0.25]], ['knob', [0.052, -0.23, 0.25], [0.068, -0.214, 0.4], [0.066, -0.125, 0.95]],
  ['grip', [0.06, -0.125, 0], [0.056, -0.02, 0.48], [0.066, 0.082, 0.95]], ['grip', [0.066, 0.082, 0.95], [0.052, 0.09, 1]], // ends where the mitten does
  ['shaft', [0.052, 0.085, 0], [0.056, 0.405, 1]],
  ['socket', [0.055, 0.395, 0], [0.08, 0.395, 0.1]], ['socket', [0.08, 0.395, 0.1], [0.085, 0.402, 0.18], [0.085, 0.425, 0.4]], ['socket', [0.085, 0.425, 0.4], [0.073, 0.434, 0.48]], ['socket', [0.073, 0.434, 0.48], [0.105, 0.488, 1]],
], 8).rotateX(-Math.PI / 2);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * mix(1, 0.43, clamp((p.getY(i) - 0.425) / 0.063, 0, 1))); // the neck flattens until it is as wide as the yoke
  return g;
}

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
const RIM = [[0.313, REACH - 0.016], [0.297, REACH]];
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
  blurb: 'A moulded squeaky toy hammer: two hard cream caps, a pink accordion bellows that folds flat on a hit, and a yellow handle and yoke that hold it together.',
  palette: [{ key: 'head', label: 'Bellows and grip', design: DESIGN.head }, { key: 'caps', label: 'Caps', design: DESIGN.caps }, { key: 'handle', label: 'Handle', design: DESIGN.handle }],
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
