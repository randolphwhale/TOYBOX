// Squeaky Mallet: a fat pink rubber barrel with three soft bellows ridges, cream domed ends and a short stout yellow handle.
// Weapon space: origin = middle of the fist, +Y = up the handle, +Z = the end that strikes. Two draw calls.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { THREE, V3, TAU, clamp, mix, sstep } = K;

const PINK = '#f9629f', FOLD = '#cf3d7c', CREAM = '#fff0d0', CREAM_LO = '#f3cf9c', YELLOW = '#ffc62b', YELLOW_LO = '#e2911a';
export const HEAD_Y = 0.66, REACH = 0.395; // head centre above the fist; head centre to the tip of either dome

// a turned shape along +Z. Runs of [radius, z, slope of the surface in degrees, colour]; a new run starts a crisp edge
function turned(runs, seg) {
  const p = [], n = [], c = [], idx = [], q = new THREE.Color();
  for (const run of runs) {
    let last = null;
    for (const [r, z, deg, hex] of run) {
      const base = p.length / 3, m = r ? seg : 1, a0 = deg * Math.PI / 180; q.set(hex);
      for (let i = 0; i < m; i++) { const a = (i + 0.5) / seg * TAU, x = Math.sin(a), y = Math.cos(a), k = r ? Math.cos(a0) : 0; p.push(x * r, y * r, z); n.push(x * k, y * k, r ? Math.sin(a0) : Math.sign(deg)); c.push(q.r, q.g, q.b); }
      if (last) for (let i = 0; i < seg; i++) {
        const j = (i + 1) % seg, A = last.base + (last.m > 1 ? i : 0), B = last.base + (last.m > 1 ? j : 0), C = base + (m > 1 ? i : 0), D = base + (m > 1 ? j : 0);
        if (A !== B) idx.push(A, C, B); if (C !== D) idx.push(B, C, D);
      }
      last = { base, m };
    }
  }
  const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute;
  g.setAttribute('position', new F(p, 3)); g.setAttribute('normal', new F(n, 3)); g.setAttribute('color', new F(c, 3)); g.setIndex(idx); return g;
}
const DOME = [[0.215, 0.2, -50, CREAM_LO], [0.272, 0.232, -8, CREAM], [0.252, 0.302, 32, CREAM], [0.158, 0.367, 62, CREAM], [0, REACH, 90, CREAM]]; // [radius, z] also used to rest it on the ground
const back = (run) => run.map(([r, z, d, h]) => [r, -z, -d, h]).reverse();
function headGeo() {
  const W = 0.142, ridge = (i) => { const z0 = (i - 0.5) * W, R = i ? 0.268 : 0.28, r = (s) => (s * i > 0 ? 0.224 : 0.232); return [[r(-1), z0, -55, FOLD], [R, z0 + W * 0.3, -20, PINK], [R, z0 + W * 0.7, 20, PINK], [r(1), z0 + W, 55, FOLD]]; };
  return turned([back(DOME), ridge(-1), ridge(0), ridge(1), DOME], 14);
}
const handleGeo = () => turned([[[0, -0.2, -90, YELLOW], [0.06, -0.184, -50, YELLOW], [0.074, -0.135, 5, YELLOW], [0.057, HEAD_Y - 0.21, 0, YELLOW_LO]]], 8).rotateX(-Math.PI / 2);

const rubber = (warm, glow) => K.mat('#ffffff', { finish: 'rubber', spec: 0.4, sharp: 26, rim: 0.08, env: 0.05, vertexColors: true, emissive: warm, glow }); // a little warmth keeps the shaded side from going brown
// the bare weapon. group.userData.model.J.head is the head; squeeze it with squash()
export function weapon() {
  const M = new K.Model('squeaky_mallet'), head = M.joint('head', null, [0, HEAD_Y, 0]);
  M.add(handleGeo(), rubber('#c87a00', 0.3), M.root, { name: 'malletHandle' }); M.add(headGeo(), rubber('#b03050', 0.12), head, { name: 'malletHead' });
  M.socket('tip', M.root, [0, HEAD_Y, REACH]); M.socket('base', M.root, [0, HEAD_Y, -REACH]);
  return M.bake();
}
// 0 at rest, 1 pressed flat between its two ends, below 0 stretched on the rebound
const wide = (k) => 1 + 0.17 * k, deep = (k) => 1 - 0.46 * k;
export const squash = (g, k) => g.userData.model.J.head.scale.set(wide(k), wide(k), deep(k));

// ---------- 0 in the field
function buildField() {
  const M = new K.Model('mallet_pickup'), f = M.joint('float', null, [0, 0.86, 0]), lean = new THREE.Group(), w = weapon();
  w.rotation.y = Math.PI / 2; w.position.y = -0.44; lean.rotation.z = 0.24; lean.add(w); f.add(lean); return M.root;
}
function animateField(g, t) { const f = g.userData.model.rest().float; f.position.y += 0.035 * Math.sin(t * 2.2); f.rotation.y = t * 1.1; }

// ---------- 1 held
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), eu = new THREE.Euler(), hp = V3();
// turns the grip in the fist, in Pip's own space: tipped forward from upright, leaning out to clear his hat, then turned
function aim(g, pip, w, { pitch, lean, yaw, roll = 0 }) {
  g.updateWorldMatrix(true, true); qa.setFromEuler(eu.set(0, yaw, 0)).multiply(qb.setFromEuler(eu.set(0, 0, -lean))).multiply(qb.setFromEuler(eu.set(pitch, 0, 0))).multiply(qb.setFromEuler(eu.set(0, roll, 0)));
  qa.premultiply(g.getWorldQuaternion(qb)); w.quaternion.copy(pip.J.handR.getWorldQuaternion(qb).invert().multiply(qa));
}
// at rest it leans back beside his shoulder, outside the hat: where the fist is, and the grip's angles
export const REST = { hand: [0.44, 0.74, 0.3], pitch: -0.7, lean: 0.8, yaw: 0, roll: -0.45 };
function shoulder(g, t) {
  const { pip, w } = g.userData, [x, y, z] = REST.hand; pip.root.updateMatrixWorld(true);
  pip.reach('R', g.localToWorld(V3(x, y + 0.012 * Math.sin(t * 2.1), z))); aim(g, pip, w, REST);
}
function onPip() { const pip = makePip(), g = new THREE.Group(), w = weapon(); pip.J.handR.add(w); g.add(pip.root); Object.assign(g.userData, { pip, w }); return g; }
function animateHeld(g, t, { dt }) { g.userData.pip.pose(t, 'stand', dt); shoulder(g, t); }

// ---------- 2 bonk
const key = (t, l) => { if (t <= l[0][0]) return l[0][1]; for (let i = 1; i < l.length; i++) if (t < l[i][0]) { const [a, x] = l[i - 1], [b, y, e] = l[i]; let u = (t - a) / (b - a); u = e === 'lin' ? u : e === 'in' ? u * u : e === 'out' ? 1 - (1 - u) * (1 - u) : u * u * (3 - 2 * u); return mix(x, y, u); } return l[l.length - 1][1]; };
const LOOP = 2.6, HIT = 0.98, OFF = 1.42, BONK_AT = [0.5, 1.0]; // seconds: loop, impact, the head leaves the ground; where it lands
function buildBonk() {
  const g = onPip(), ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.07, 4, 20).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fff3d6' }));
  ring.name = 'hitRing'; ring.visible = false; g.add(ring); g.userData.ring = ring; return g;
}
// lowest point of the head with the handle pitched `al` from upright, the hand at height h and the head squashed by k
const lowest = (h, al, k) => { let m = 9; for (const [r, z] of DOME) for (const e of [-1, 1]) m = Math.min(m, h + (HEAD_Y + e * r * wide(k)) * Math.cos(al) - z * deep(k) * Math.sin(al)); return m; };
function animateBonk(g, t) {
  const { pip, w, ring } = g.userData, u = ((t % LOOP) + LOOP) % LOOP, J = pip.joints, D = pip.D, W = (l) => key(u, l), h = u - HIT;
  pip.pose(t, 'stand', 1); // full settle each frame, so the same t always gives the same picture
  // body: sink, rear up on the wind-up, fold over the hit, stand
  const c = W([[0, 0.1], [0.3, 0.5], [0.72, 0.0], [0.87, 0.1], [HIT, 1.2, 'in'], [OFF, 1.05], [1.95, 0.0], [LOOP, 0.1]]);
  J.hips.position.y = D.hip - 0.075 * c; J.hips.position.z = 0; J.hips.rotation.set(W([[0, 0], [0.72, -0.12], [HIT, 0.22], [OFF, 0.2], [1.95, 0], [LOOP, 0]]), 0, 0);
  for (const [n, s] of [['L', -1], ['R', 1]]) { const st = n === 'L' ? -0.12 : 0.1; J['leg' + n].rotation.set(-1.15 * c + st - J.hips.rotation.x, 0, s * 0.1); J['shin' + n].rotation.x = 1.95 * c + 0.05; J['foot' + n].rotation.set(-0.8 * c - st, s * 0.22, -s * 0.1); }
  J.spine.rotation.set(W([[0, 0.02], [0.3, 0.06], [0.72, -0.24], [0.87, -0.08], [HIT, 0.72, 'in'], [OFF, 0.62], [1.95, -0.02], [LOOP, 0.02]]), W([[0, -0.1], [0.72, -0.5], [0.87, -0.25], [HIT, 0.35], [OFF, 0.3], [2.0, -0.1], [LOOP, -0.1]]), W([[0, 0], [0.72, 0.21], [0.84, 0.21], [HIT, 0], [LOOP, 0]]));
  J.head.rotation.set(W([[0, -0.02], [0.72, 0.1], [HIT, -0.62], [OFF, -0.55], [1.95, -0.02], [LOOP, -0.02]]), W([[0, 0.1], [0.72, 0.45], [HIT, -0.3], [OFF, -0.25], [2.0, 0.1], [LOOP, 0.1]]), 0);
  J.armR.rotation.set(W([[0, -1.2], [0.72, -2.7], [0.87, -2.4], [HIT, -1.2, 'lin'], [OFF, -1.25], [1.95, -1.25], [LOOP, -1.2]]), 0, W([[0, 0.35], [0.72, 0.95], [0.87, 0.9], [HIT, 0.34], [OFF, 0.32], [1.95, 0.4], [LOOP, 0.35]])); J.foreR.rotation.set(W([[0, -0.35], [0.72, -0.2], [HIT, -0.12], [OFF, -0.2], [LOOP, -0.35]]), 0, 0);
  J.armL.rotation.set(W([[0, 0.05], [0.72, -0.7], [HIT, 0.75, 'out'], [OFF, 0.6], [1.95, 0.05], [LOOP, 0.05]]), 0, -W([[0, 0.65], [0.72, 1.15], [HIT, 0.95], [OFF, 0.9], [1.95, 0.65], [LOOP, 0.65]])); J.foreL.rotation.x = -0.38;
  // starts from the shoulder and goes back to it
  const own = [J.armR, J.foreR].map((j) => j.quaternion.clone()), rest = W([[0, 1], [0.4, 0], [1.75, 0], [2.3, 1]]);
  if (rest > 0) { shoulder(g, 0); [J.armR, J.foreR].forEach((j, i) => { j.quaternion.slerpQuaternions(own[i], j.quaternion.clone(), rest); }); }
  // the head presses flat, holds a moment, then springs back
  const r = h - 0.17, k = h < 0 ? 0 : h < 0.05 ? h / 0.05 : r < 0 ? 1 : Math.exp(-r * 4.2) * Math.cos(r * 3.4 * TAU) * (1 - sstep(1.1, 1.4, r)); squash(w, k);
  // on the way down and while it rests, the handle's pitch is whatever puts the head exactly on the ground
  pip.root.updateMatrixWorld(true); pip.J.handR.getWorldPosition(hp); g.worldToLocal(hp);
  let al = W([[0, REST.pitch], [0.7, -0.6], [0.78, -0.64], [0.88, 0.65, 'in'], [HIT, 1.6, 'lin'], [OFF, 1.5, 'out'], [1.72, 0.6], [2.3, REST.pitch]]);
  let a0 = 0.6, a1 = 2.3; for (let i = 0; i < 18; i++) { const m = (a0 + a1) / 2; lowest(hp.y, m, k) > 0.004 ? (a0 = m) : (a1 = m); } al = h >= -0.02 && u < OFF ? a0 : Math.min(al, a0);
  aim(g, pip, w, { pitch: al, lean: W([[0, REST.lean], [0.28, 1.12], [0.45, 1.0], [0.72, 0.68], [0.82, 0.74], [0.89, 0.5], [HIT, 0], [OFF, 0], [1.72, 0.6], [1.98, 0.85], [2.3, REST.lean]]), yaw: W([[0, REST.yaw], [0.72, 0], [0.88, 0.15], [HIT, 0.12], [OFF, 0.12], [1.72, 0.2], [2.3, REST.yaw]]), roll: REST.roll * rest });
  pip.rig.headMat.map = pip.rig.faces[h > -0.03 && h < 0.3 ? 1 : 0]; // eyes shut on the bonk
  // one soft ring on the ground
  const q = h / 0.5; ring.visible = q > 0 && q < 1; if (ring.visible) { const R = mix(0.3, 0.78, 1 - (1 - q) ** 2), y = 1 - q * q; ring.scale.set(R, Math.max(0.05, y * R), R); ring.position.set(BONK_AT[0], 0.04, BONK_AT[1]); }
}

const PIP_BOX = [{ type: 'capsule', size: [0.4, 2.0], note: "Pip's own hitbox, unchanged by the mallet" }];
export default {
  id: 'gear_base_toy_mallet', label: 'Squeaky Mallet', family: 'Weapons', old: 'gear_base_toy_mallet',
  blurb: 'A big soft toy hammer: a fat pink squeaky head with cream ends on a short yellow handle.',
  build: buildField, anims: ['idle'], animate: animateField,
  hitbox: [{ type: 'cylinder', size: [0.5, 1.6], sensor: true, note: 'walk into it to pick it up' }],
  views: [
    { label: 'In the field' },
    { label: 'Held', hitbox: PIP_BOX, build: onPip, animate: animateHeld, anims: ['hold'] },
    { label: 'Bonk', hitbox: [...PIP_BOX, { type: 'cylinder', size: [0.62, 0.7], pos: [BONK_AT[0], 0, BONK_AT[1]], sensor: true, note: 'the bonk, at the moment it lands' }], build: buildBonk, animate: animateBonk, anims: ['bonk'] },
  ],
  notes: `weapon() returns the bare mallet. Origin = middle of the fist, +Y = up the handle, +Z = the end that strikes (the old head lay along X). Trail points, also empty nodes "tip" and "base": (0, ${HEAD_Y}, ${REACH}) and (0, ${HEAD_Y}, -${REACH}). `
    + 'On a hit call squash(mallet, k) with 1 for a tenth of a second, then a damped spring to 0. REST has the lean beside his shoulder that keeps the big head clear of his hat. The game finds nothing on this weapon by name.',
};
