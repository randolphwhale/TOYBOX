// Squeaky Mallet: a yellow moulded hub and handle, pink concertina folds flaring out both ways to cream domed pads, a teal air valve.
// Weapon space: origin = grip, +Y = up the handle to the head, +Z = the pad that strikes (the way a chop travels in the game).
import * as K from '../kit.js';
import { makePip } from '../pip.js';
import { addStand, bobStand, HOVER } from './_stand.js';
const { THREE, V3, TAU, clamp, mix, sstep } = K;

const PINK = '#ff5aa6', PINK_DEEP = '#c21f74', CREAM = '#fff0cf', CREAM_LO = '#f0c999', YELLOW = '#ffc81f', YELLOW_LO = '#ee9a12', TEAL = '#1fbfae', TEAL_LO = '#0f8579';
const HEAD_Y = 0.78, HUB = 0.05, BEL = 0.192, PAD = 0.19; // head centre above the grip; half hub, bellows length and pad depth along Z
export const REACH = HUB + BEL + PAD;                        // head centre to the tip of a pad, at rest
const col = (c) => { const q = new THREE.Color(c); return [q.r, q.g, q.b]; };
const blend = (a, b, t) => { const A = col(a), B = col(b); return A.map((x, i) => mix(x, B[i], t)); };

// turned shape from [radius, height] points, one smooth skin, no seam and no wasted triangles at the poles
const turn = (prof, seg, smoothing = 1) => { const g = K.lathe(prof, { seg, smoothing }); g.deleteAttribute('uv'); const P = g.attributes.position, N = g.attributes.normal, mid = (prof[0][1] + prof[prof.length - 1][1]) / 2; for (let i = 0; i < P.count; i++) if (Math.hypot(P.getX(i), P.getZ(i)) < 1e-5) { P.setXYZ(i, 0, P.getY(i), 0); N.setXYZ(i, 0, P.getY(i) > mid ? 1 : -1, 0); } return K.weld(g); };
const toZ = (g) => K.place(g, { r: [Math.PI / 2, 0, 0] });
// end pad, [radius, distance from the pad's own back]: a fat pink collar, then a full cream dome sitting in it. Also used to rest it on the ground
const COLLAR = [[0.15, 0.0], [0.24, -0.002], [0.284, 0.026], [0.284, 0.06], [0.23, 0.08]];
const DOME = [[0.23, 0.066], [0.234, 0.1], [0.205, 0.14], [0.135, 0.174], [0.055, 0.1875], [0, PAD]];
const PAD_PROF = [...COLLAR, ...DOME];

const SEG = 22, FOLDS = 2;
function bellowsGeo() {
  const p = [], pitch = BEL / FOLDS, crest = (i) => 0.236 + i * 0.016, valley = (i) => 0.158 + i * 0.014;
  for (let i = 0; i < FOLDS; i++) { const z = pitch * i, R = crest(i); p.push([valley(i), i ? z : -0.005], [R - 0.022, z + pitch * 0.18], [R, z + pitch * 0.38], [R, z + pitch * 0.62], [R - 0.022, z + pitch * 0.82]); }
  p.push([valley(FOLDS), BEL + 0.006]);
  return K.tint(toZ(turn(p, SEG)), (x, y, z) => { const r = Math.hypot(x, y), flare = z / BEL * 0.03; return blend(PINK_DEEP, PINK, sstep(0.172 + flare, 0.216 + flare, r)); });
}
const padGeo = () => K.merge([K.tint(toZ(turn(COLLAR, SEG)), (x, y, z) => blend(PINK_DEEP, PINK, sstep(0.2, 0.262, Math.hypot(x, y)))), K.tint(toZ(turn(DOME, SEG)), (x, y, z) => blend(CREAM_LO, CREAM, sstep(0.07, 0.125, z)))]);

// the bare weapon. Returns its group; group.userData.model.J has head, bellowsF, padF, bellowsB, padB
export function weapon() {
  const M = new K.Model('squeaky_mallet'), rubber = K.mat('#ffffff', { finish: 'gloss', spec: 0.42, sharp: 46, env: 0.1, rim: 0.16 });
  // handle: ball end and grip sleeve in pink, then the yellow shaft
  const grip = turn([[0, -0.244], [0.055, -0.238], [0.09, -0.214], [0.099, -0.182], [0.088, -0.15], [0.07, -0.132], [0.068, 0.06], [0.073, 0.15], [0.092, 0.167], [0.097, 0.189], [0.082, 0.209], [0.05, 0.212]], 16);
  K.tint(grip, (x, y) => blend(PINK_DEEP, PINK, clamp(sstep(-0.246, -0.18, y) * (1 - 0.55 * Math.exp(-(((y + 0.125) / 0.02) ** 2))), 0, 1)));
  const shaft = turn([[0.06, 0.195], [0.06, 0.4], [0.072, 0.475], [0.094, 0.525], [0.098, 0.575]], 14); K.lumpy(shaft, (v) => { v.z *= mix(1, 0.5, sstep(0.44, 0.53, v.y)); }); K.tint(shaft, (x, y) => blend(YELLOW_LO, YELLOW, sstep(0.2, 0.27, y)));
  M.add(K.merge([grip, shaft]), rubber, M.root);
  const head = M.joint('head', null, [0, HEAD_Y, 0]);
  const hub = K.tint(toZ(turn([[0.14, -HUB - 0.002], [0.222, -HUB], [0.248, -HUB * 0.6], [0.256, 0], [0.248, HUB * 0.6], [0.222, HUB], [0.14, HUB + 0.002]], SEG)), (x, y, z) => blend(YELLOW_LO, YELLOW, sstep(0.19, 0.236, Math.hypot(x, y))));
  // valve: a stub, a fat pinched cap
  const valve = K.place(turn([[0.052, -0.02], [0.05, 0.012], [0.033, 0.022], [0.033, 0.04], [0.054, 0.05], [0.058, 0.072], [0.044, 0.092], [0, 0.1]], 12), { p: [0, 0.252, 0], s: [1.12, 1, 1.12] });
  K.tint(valve, (x, y) => blend(TEAL_LO, TEAL, sstep(0.27, 0.3, y)));
  M.add(K.merge([hub, valve]), rubber, head);
  for (const [k, ry] of [['F', 0], ['B', Math.PI]]) {
    const s = M.joint('side' + k, 'head', [0, 0, 0], [0, ry, 0]);
    M.joint('bellows' + k, s, [0, 0, HUB]); M.joint('pad' + k, s, [0, 0, HUB + BEL]);
    M.add(bellowsGeo(), rubber, 'bellows' + k); M.add(padGeo(), rubber, 'pad' + k);
  }
  const g = M.bake(); squeeze(M.J, 0); return g;
}
// The squash. 0 = at rest, 1 = pressed flat, below 0 = stretched on the rebound. F = striking side (+Z), B = the other
const fold = (k) => (k > 0 ? 1 - 0.8 * k : 1 - 0.55 * k);
export function squeeze(J, kF, kB = kF) {
  for (const [n, k] of [['F', kF], ['B', kB]]) {
    const f = fold(k), w = 1 + 0.12 * k; J['bellows' + n].scale.set(w, w, f);
    J['pad' + n].position.z = HUB + BEL * f; J['pad' + n].scale.set(1 + 0.1 * k, 1 + 0.1 * k, 1 - 0.3 * Math.max(0, k));
  }
}
const ring = (t, hz, damp) => (t < 0 ? 0 : Math.exp(-t * damp) * Math.cos(t * hz * TAU));

// ---------- 0 in the field
function buildField() {
  const M = new K.Model('mallet_pickup'), f = addStand(M, { color: PINK }), w = weapon(); M.weapon = w;
  const hang = new THREE.Group(); hang.rotation.set(0, Math.PI / 2, 0.3, 'ZYX'); hang.position.set(0.13, -0.08, 0); hang.add(w); f.add(hang); return M.root;
}
function animateField(g, t) { const M = g.userData.model; bobStand(M, t); const k = Math.sin(t * 2.2) * 0.07; squeeze(M.weapon.userData.J, k); }

// ---------- 1 held
// how the grip sits in the fist, in Pip's own space: tipped forward from upright, leaning out so the big head clears his hat, then turned
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qx = new THREE.Quaternion(), eu = new THREE.Euler(), hp = V3();
function aim(g, pip, w, { pitch, lean, yaw }) { // call after posing him
  g.updateWorldMatrix(true, true); qa.setFromEuler(eu.set(0, yaw, 0)); qa.multiply(qb.setFromEuler(eu.set(0, 0, -lean))).multiply(qx.setFromEuler(eu.set(pitch, 0, 0)));
  g.getWorldQuaternion(qb); qa.premultiply(qb); pip.J.handR.getWorldQuaternion(qb).invert(); w.quaternion.copy(qb.multiply(qa));
}
export const HOLD = { pitch: 0.7, lean: 0.42, yaw: 0.12 };
function buildHeld() { const pip = makePip(), g = new THREE.Group(), w = weapon(); pip.J.handR.add(w); g.add(pip.root); pip.pose(0, 'hold', 9); aim(g, pip, w, HOLD); g.userData.pip = pip; g.userData.w = w; return g; }
function animateHeld(g, t, { dt }) { const { pip, w } = g.userData; pip.pose(t, 'hold', dt); squeeze(w.userData.J, Math.sin(t * 2.1) * 0.05); }

// ---------- 2 bonk
const key = (t, l) => { if (t <= l[0][0]) return l[0][1]; for (let i = 1; i < l.length; i++) if (t < l[i][0]) { const [a, x] = l[i - 1], [b, y, e] = l[i]; let u = (t - a) / (b - a); u = e === 'lin' ? u : e === 'in' ? u * u : e === 'out' ? 1 - (1 - u) * (1 - u) : u * u * (3 - 2 * u); return mix(x, y, u); } return l[l.length - 1][1]; };
const LOOP = 2.6, HIT = 0.98, OFF = 1.42; // seconds: loop, moment of impact, moment the pad leaves the ground
function noteGeo(two) { // a fat quaver, or a pair with a beam
  const head = (x) => K.place(K.ball(0.05, 0.038, 0.03, 10), { p: [x, 0, 0], r: [0, 0, 0.35] }), stem = (x) => K.place(K.rbox(0.022, 0.17, 0.026, 0.009, 1), { p: [x + 0.038, 0.085, 0] });
  return two ? K.merge([head(-0.07), head(0.07), stem(-0.07), stem(0.07), K.place(K.rbox(0.165, 0.045, 0.03, 0.012, 1), { p: [0.038, 0.165, 0] })])
    : K.merge([head(0), stem(0), K.tube([V3(0.036, 0.165, 0), V3(0.085, 0.13, 0), V3(0.1, 0.07, 0)], (v) => 0.02 * (1 - v * 0.6), (v) => 0.018 * (1 - v * 0.6), { seg: 6, rings: 4, up: V3(0, 0, 1) })]);
}
function buildBonk() {
  const pip = makePip(), g = new THREE.Group(), w = weapon(), fx = new THREE.Group(); pip.J.handR.add(w); g.add(pip.root, fx);
  const puffG = K.smooth(K.merge([[0, 0, 0, 0.085], [0.07, -0.015, 0.01, 0.06], [-0.068, -0.012, 0, 0.064]].map(([x, y, z, r]) => K.place(new THREE.IcosahedronGeometry(r, 1), { p: [x, y, z] })))), pm = K.mat('#fff6e2', { finish: 'cloth', glow: 0.15 }), puffs = [], notes = [];
  for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(puffG, pm); m.castShadow = true; fx.add(m); puffs.push(m); }
  [[YELLOW, 0], [PINK, 1], [TEAL, 0]].forEach(([c, two]) => { const m = new THREE.Mesh(noteGeo(two), K.mat(c, { finish: 'satin', glow: 0.25 })); m.castShadow = true; fx.add(m); notes.push(m); });
  Object.assign(g.userData, { pip, w, puffs, notes, at: V3(0, 0, 1) }); return g;
}
// lowest point of the head for a handle pitched `al` from upright (90 degrees = level) with the hand at height h and the front squashed by k
const lowest = (h, al, k) => { let m = 9; const s = 1 + 0.1 * k, d = 1 - 0.3 * Math.max(0, k); for (const [r, z] of PAD_PROF) for (const e of [-1, 1]) m = Math.min(m, h + (HEAD_Y + e * r * s) * Math.cos(al) - (HUB + BEL * fold(k) + z * d) * Math.sin(al)); return m; };
function animateBonk(g, t) {
  const { pip, w, puffs, notes, at } = g.userData, u = ((t % LOOP) + LOOP) % LOOP, J = pip.joints, D = pip.D;
  pip.pose(t, 'stand', 1); // full settle each frame, so the same t always gives the same picture
  const W = (l) => key(u, l), h = u - HIT;
  // body: sink, rear up on the wind-up, fold over the hit, one small kick back, stand
  const c = W([[0, 0.1], [0.3, 0.5], [0.72, 0.0], [0.87, 0.1], [HIT, 1.2, 'in'], [OFF, 1.05], [1.95, 0.0], [LOOP, 0.1]]);
  J.hips.position.y = D.hip - 0.075 * c; J.hips.position.z = 0; J.hips.rotation.set(W([[0, 0], [0.72, -0.12], [HIT, 0.22], [OFF, 0.2], [1.95, 0], [LOOP, 0]]), 0, 0);
  for (const [n, s] of [['L', -1], ['R', 1]]) { const st = n === 'L' ? -0.12 : 0.1; J['leg' + n].rotation.set(-1.15 * c + st - J.hips.rotation.x * (1 - 0), 0, s * 0.1); J['shin' + n].rotation.x = 1.95 * c + 0.05; J['foot' + n].rotation.set(-0.8 * c - st, s * 0.22, -s * 0.1); }
  J.spine.rotation.set(W([[0, 0.02], [0.3, 0.06], [0.72, -0.24], [0.87, -0.08], [HIT, 0.72, 'in'], [OFF, 0.62], [1.95, -0.02], [LOOP, 0.02]]), W([[0, -0.1], [0.72, -0.5], [0.87, -0.25], [HIT, 0.35], [OFF, 0.3], [2.0, -0.1], [LOOP, -0.1]]), W([[0, 0], [0.72, 0.21], [0.84, 0.21], [HIT, 0], [LOOP, 0]]));
  J.head.rotation.set(W([[0, -0.02], [0.72, 0.1], [HIT, -0.62], [OFF, -0.55], [1.95, -0.02], [LOOP, -0.02]]), W([[0, 0.1], [0.72, 0.45], [HIT, -0.3], [OFF, -0.25], [2.0, 0.1], [LOOP, 0.1]]), 0);
  J.armR.rotation.set(W([[0, -1.2], [0.72, -2.7], [0.87, -2.4], [HIT, -1.2, 'lin'], [OFF, -1.25], [1.95, -1.25], [LOOP, -1.2]]), 0, W([[0, 0.35], [0.72, 0.95], [0.87, 0.9], [HIT, 0.34], [OFF, 0.32], [1.95, 0.4], [LOOP, 0.35]])); J.foreR.rotation.set(W([[0, -0.35], [0.72, -0.2], [HIT, -0.12], [OFF, -0.2], [LOOP, -0.35]]), 0, 0);
  J.armL.rotation.set(W([[0, 0.05], [0.72, -0.7], [HIT, 0.75, 'out'], [OFF, 0.6], [1.95, 0.05], [LOOP, 0.05]]), 0, -W([[0, 0.65], [0.72, 1.15], [HIT, 0.95], [OFF, 0.9], [1.95, 0.65], [LOOP, 0.65]])); J.foreL.rotation.x = -0.38;
  J.pom.rotation.set(-0.5 * ring(h, 3, 4) * (h > 0 ? 1 : 0), 0, 0);
  // the head: gives on both ends when it lands, holds, then springs with a wobble
  const kF = h < 0 ? -0.18 * sstep(-0.12, -0.02, h) : h < 0.05 ? mix(-0.18, 1, h / 0.05) : h < 0.17 ? 1 : ring(h - 0.17, 3.4, 4.2);
  const kB = h < 0.03 ? 0 : h < 0.09 ? (h - 0.03) / 0.06 * 0.85 : h < 0.15 ? 0.85 : 0.85 * ring(h - 0.15, 3.9, 4.4);
  const fade = 1 - sstep(1.3, 1.6, h); squeeze(w.userData.J, kF * (h < 0 ? 1 : fade), kB * fade);
  w.userData.J.head.rotation.x = u > OFF ? 0.13 * Math.sin((u - OFF) * 3 * TAU) * Math.exp(-(u - OFF) * 3.2) * fade : 0;
  // the handle, aimed in Pip's space: pitch from upright, lean outward, yaw inward
  pip.root.updateMatrixWorld(true); pip.J.handR.getWorldPosition(hp); g.worldToLocal(hp);
  let al = W([[0, 0.7], [0.3, 0.6], [0.7, -0.6], [0.78, -0.64], [0.88, 0.65, 'in'], [HIT, 1.6, 'lin'], [OFF, 1.5, 'out'], [1.72, 0.6], [1.98, 0.78], [LOOP, 0.7]]);
  let a0 = 0.9, a1 = 2.3; for (let i = 0; i < 18; i++) { const m = (a0 + a1) / 2; lowest(hp.y, m, h < 0 ? 0 : kF) > 0.004 ? (a0 = m) : (a1 = m); } if (h >= -0.02 && u < OFF) al = a0; else if (u >= OFF) al = Math.min(al, a0); else al = Math.min(al, a0);
  aim(g, pip, w, { pitch: al, lean: W([[0, 0.42], [0.72, 0.68], [0.82, 0.74], [0.89, 0.5], [HIT, 0], [OFF, 0], [1.72, 0.5], [LOOP, 0.42]]), yaw: W([[0, 0.12], [0.72, 0], [0.88, 0.15], [HIT, 0.12], [OFF, 0.12], [1.72, 0.2], [LOOP, 0.12]]) });
  pip.rig.headMat.map = pip.rig.faces[h > -0.03 && h < 0.3 ? 1 : (u > 0.3 && h < 0) || (h > 0 && u < 1.9) ? 2 : 0];
  // the squeak: a ring of puffs along the ground and three notes hopping up
  at.set(BONK_AT[0], 0, BONK_AT[1]);
  puffs.forEach((m, i) => { const a = i / puffs.length * TAU + 0.3, q = clamp((h - 0.02) / 0.62, 0, 1), o = 1 - (1 - q) ** 3, s = q <= 0 || q >= 1 ? 0 : Math.min(1, 0.45 + q * 4) * (1 - sstep(0.5, 1, q)); m.visible = s > 0.02; m.position.set(at.x + Math.sin(a) * (0.3 + o * 0.42), 0.07 + o * 0.09, at.z + Math.cos(a) * (0.3 + o * 0.42)); m.rotation.y = a; m.scale.setScalar(Math.max(0.01, s * (i % 2 ? 0.8 : 1))); });
  notes.forEach((m, i) => { const q = clamp((h - 0.08 - i * 0.09) / 0.95, 0, 1), s = q <= 0 || q >= 1 ? 0 : Math.min(1, q * 7) * (1 - sstep(0.75, 1, q)), sd = [-1, 0.25, 1][i]; m.visible = s > 0.02; m.position.set(at.x + sd * (0.46 + q * 0.2) + Math.sin(q * 9 + i) * 0.03, 0.34 + (1 - (1 - q) ** 2) * (0.62 + (i === 1 ? 0.25 : 0)), at.z + 0.16); m.rotation.z = Math.sin(q * 10 + i * 2) * 0.25; m.scale.setScalar(Math.max(0.01, s * 1.25)); });
}
const BONK_AT = [0.56, 1.06];

// ---------- 3 close up
function animateBare(g, t, { anim }) {
  const M = g.userData.model, J = M.rest(); if (anim !== 'squeak') { squeeze(J, Math.sin(t * 2.2) * 0.05); return; }
  const u = t % 1.8, k = u < 0.1 ? mix(0, 1, K.ease(u / 0.1)) : u < 0.24 ? 1 : ring(u - 0.24, 3.2, 3.6) * (1 - sstep(1.2, 1.5, u - 0.24));
  squeeze(J, k); J.head.scale.y = 1; J.head.rotation.x = 0.07 * Math.sin(Math.max(0, u - 0.24) * 2.6 * TAU) * Math.exp(-Math.max(0, u - 0.24) * 3) * (1 - sstep(1.2, 1.5, u - 0.24));
}

const PIP_BOX = [{ type: 'capsule', size: [0.4, 2.0], note: "Pip's own hitbox, unchanged: a held mallet adds nothing to it" }];
const HEAD_BOX = [{ type: 'cylinder', size: [0.3, REACH * 2], pos: [0, HEAD_Y, -REACH], rot: [Math.PI / 2, 0, 0], sensor: true, note: 'what hits: the whole head, pad to pad' }];

export default {
  id: 'gear_base_toy_mallet', label: 'Squeaky Mallet', family: 'Weapons', old: 'gear_base_toy_mallet',
  blurb: 'Still the pink and yellow toy hammer, now with a much bigger concertina head that squashes flat when it lands and springs back with a wobble. Cream domes on both ends, a teal air valve on top and a fat rubber grip.',
  build: buildField, anims: ['idle'], animate: animateField,
  hitbox: [{ type: 'cylinder', size: [0.58, 1.72], sensor: true, note: 'collect sensor' }],
  views: [
    { label: 'In the field', build: buildField, animate: animateField, anims: ['idle'], ground: 'grass' },
    { label: 'Held', hitbox: PIP_BOX, build: buildHeld, animate: animateHeld, anims: ['hold'] },
    { label: 'Bonk', hitbox: [...PIP_BOX, { type: 'cylinder', size: [0.62, 0.7], pos: [BONK_AT[0], 0, BONK_AT[1]], sensor: true, note: 'the bonk, at the moment it lands' }], build: buildBonk, animate: animateBonk, anims: ['bonk'] },
    { label: 'Close up', hitbox: HEAD_BOX, build: () => weapon(), animate: animateBare, anims: ['idle', 'squeak'], ground: 'none' },
  ],
  notes: 'weapon() returns the bare mallet. Origin = grip, +Y = up the handle, +Z = the striking pad. tip = [0, 0.78, 0.43] (front of the striking pad), base = [0, 0.78, -0.43] (the pad behind); '
    + 'for the swing trail use tip [0, 1.06, 0.2] and base [0, 0.5, 0.2]. The old head lay across the swing (along X) and hit with its side; this one lies along Z so a chop lands on a pad and the bellows can give. '
    + 'Nodes: head (pivot in the hub: wobble it on X), bellowsF / bellowsB (scale.z squashes the folds), padF / padB (slide with them). Call squeeze(J, front, back) with 0 rest, 1 flat, below 0 stretched: on a hit front 1 and back 0.85 a few hundredths later, hold 0.1 s, then a damped spring. '
    + 'The head is bigger than the old one, so setHeld should lean the grip about 0.4 rad outward (HOLD has the angles used here), more (0.7) in the chop wind-up, to keep the back pad off his hat; not tried in the game itself. The game looks up no nodes by name on this weapon; its heldTipWorld uses tip.',
};
