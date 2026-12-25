// Bow: a thick wooden D with gently turned-out ends, a plain leather grip and a straight string, in the Wooden Sword's painted wood.
// Bare weapon: origin in the middle of the fist, limbs along Y, shoots along +Z. The arrow lies on the fist, beside the wood.
import * as K from '../kit.js';
import { makeLad } from '../lad.js';
import { colours, kept } from './_weapons_gear.js';
const { V3, THREE, mix, clamp, sstep, TAU } = K;
const WOOD = '#bd7b41', DARK = '#7d4522', PALE = '#eac891', LEATHER = '#a34d41', FIN = '#d4553f', STEEL = '#c9d3da', STRING = '#fff1cf';
// the maker's colours. The string stays pale
export const palette = [{ key: 'wood', label: 'Wood', design: WOOD }, { key: 'grip', label: 'Grip and fins', design: LEATHER }, { key: 'tip', label: 'Arrowhead', design: STEEL }];
const DESIGN = Object.fromEntries(palette.map((q) => [q.key, q.design]));
export const ARROW_Y = 0.17, DRAW = 0.3, ARROW_LEN = 0.84;
const ARROW_X = -0.082, NOCK_X = -0.035; // the arrow passes the wood on its -X side

// ---------- one painted texture for everything: upright strips [centre, half width] in pixels
const PX = 128, STRIP = { wood: [22, 18], shaft: [57, 8], leather: [81, 8], steel: [102, 6], string: [120, 4] };
function grain(g, x, y0, y1, w, color, a, bend = 0) { // a soft-edged stroke, thin at both ends
  for (let k = 3; k >= 1; k--) { const h = w * k / 3 / 2, m = (y0 + y1) / 2, l = (y1 - y0) * (0.8 + 0.2 * k / 3) / 2; K.poly(g, [[x, m - l], [x + bend + h * 2, m, x, m + l], [x + bend - h * 2, m, x, m - l]], K.hex(color, a / 3)); }
}
const texture = (c) => typeof document === 'undefined' ? null : K.paint(PX, PX, (g) => {
  const w = (hex) => c('wood', hex);
  const strip = (x0, x1, c, fn) => { g.save(); g.beginPath(); g.rect(x0, 0, x1 - x0, PX); g.clip(); g.fillStyle = c; g.fillRect(x0, 0, x1 - x0, PX); fn?.(); g.restore(); };
  const down = (x0, x1, y0, y1, color, a) => { const q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, K.hex(color, 0)); q.addColorStop(1, K.hex(color, a)); g.fillStyle = q; g.fillRect(x0, Math.min(y0, y1), x1 - x0, Math.abs(y1 - y0)); };
  strip(0, 46, w(WOOD), () => {
    grain(g, 10, -30, 84, 9, w(DARK), 0.34, 1); grain(g, 34, 40, 158, 9, w(DARK), 0.34, -1); grain(g, 22, -40, 78, 7, w('#e9b273'), 0.5, 1); grain(g, 20, 66, 160, 7, w('#e9b273'), 0.5, -1);
    down(0, 46, 30, 52, w('#5c2f18'), 0.5); down(0, 46, 98, 76, w('#5c2f18'), 0.5); // soft shade beside the grip
  });
  strip(46, 69, w(PALE), () => { grain(g, 54, 10, 120, 6, w('#b0723a'), 0.4, 1); grain(g, 61, -20, 70, 5, w('#fff2cc'), 0.5, -1); down(46, 69, 40, 10, w('#8a4a20'), 0.5); });
  strip(69, 92, c('grip'), () => { g.fillStyle = c('grip', FIN); g.fillRect(69, 0, 23, 40); }); strip(92, 112, c('tip'), () => down(92, 112, 60, 128, c('tip', '#7f8f9c'), 0.7)); strip(112, PX, STRING);
});
const setUV = (g, fn) => { const p = g.attributes.position, a = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { const [x, y] = fn(p.getX(i), p.getY(i), p.getZ(i)); a[i * 2] = x / PX; a[i * 2 + 1] = y; } g.setAttribute('uv', new THREE.BufferAttribute(a, 2)); return g; };
const flat = (g, k, y = 0.5) => setUV(g, () => [STRIP[k][0], y]);

// ---------- the bow. Spine of the upper half: [y, z, half width, half thickness]; the lower half mirrors it
const HALF = [[0, 0, 0.05, 0.05], [0.14, -0.02, 0.051, 0.048], [0.25, -0.058, 0.061, 0.054], [0.36, -0.11, 0.061, 0.051], [0.46, -0.163, 0.055, 0.046], [0.545, -0.2, 0.046, 0.041], [0.595, -0.21, 0.036, 0.034], [0.617, -0.211, 0.014, 0.013]];
const LIMB = HALF.slice(1), DOWN = LIMB.map((q) => [-q[0], q[1], q[2], q[3]]).reverse(), TIE = [0.555, -0.236]; // where the string meets the wood
const zAt = (y) => { let i = 0; while (i < HALF.length - 2 && HALF[i + 1][0] < y) i++; const a = HALF[i], b = HALF[i + 1]; return mix(a[1], b[1], (y - a[0]) / (b[0] - a[0])); };
function around(R, seg, capA, capB) { // rounded skin through a list of rings, each square to the spine
  const n = R.length - 1; return K.skinGrid(seg, n, (u, v) => {
    const i = Math.round(v * n), q = R[i], a = R[Math.max(0, i - 1)], b = R[Math.min(n, i + 1)], T = V3(0, b[0] - a[0], b[1] - a[1]).normalize(), w = u * TAU, c = Math.cos(w), s = Math.sin(w), r = (Math.abs(c) ** 2.5 + Math.abs(s) ** 2.5) ** -0.4;
    return V3(c * r * q[2], q[0], q[1]).addScaledVector(V3(0, -T.z, T.y), s * r * q[3]);
  }, { capA, capB });
}
const JY = [0.17, 0.3, 0.42], FLEX = [0.36, 0.36, 0.28], Z0 = TIE[1], SIDES = 5;
function stringGeo(s) { // from the tie to the middle, following the nock
  const g = new THREE.CylinderGeometry(0.0135, 0.0135, 1, SIDES), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i), p.getY(i) > 0 === s > 0 ? s * TIE[0] : ARROW_Y, p.getZ(i) + Z0);
  return flat(g, 'string');
}
function bowGeo() {
  const body = setUV(K.merge([around(LIMB, 8, false, true), around(DOWN, 8, true, false)]), // the grip hides the gap between the limbs
     (x, y, z) => { const b = z < zAt(Math.abs(y)) ? -1 : 1; return [STRIP.wood[0] + clamp(x / 0.06, -1, 1) * STRIP.wood[1] * b, 0.5 + y / 1.26]; });
  const grip = flat(around([[-0.158, -0.024, 0.05, 0.046], [-0.146, -0.02, 0.06, 0.056], [-0.07, -0.005, 0.062, 0.059], [0.07, -0.005, 0.062, 0.059], [0.146, -0.02, 0.06, 0.056], [0.158, -0.024, 0.05, 0.046]], 8), 'leather');
  const mark = (g, k) => { g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(k), 3)); return g; };
  return K.merge([mark(body, 0), mark(grip, 0), mark(stringGeo(1), 1), mark(stringGeo(-1), 1)]); // the colour only says which points are string; removed below
}

// ---------- the arrow: origin at the nock, flies along +Z
export function arrowGeo(len = ARROW_LEN) {
  const turn = (g) => g.rotateX(Math.PI / 2), r = 0.027, side = (x, y) => STRIP.shaft[0] + Math.sin(Math.atan2(x, y)) * STRIP.shaft[1];
  const shaft = setUV(turn(K.lathe([[0, -0.02], [r, -0.012], [r, len - 0.12]], { seg: 7, smoothing: 1 })), (x, y, z) => [side(x, y), 0.05 + z / len * 0.9]);
  const tip = K.lathe([[r * 0.8, len - 0.17], [0.07, len - 0.178, 1], [0.077, len - 0.15], [0.036, len - 0.035], [0, len]], { seg: 8, smoothing: 1 }); turn(tip); setUV(tip, (x, y, z) => [STRIP.steel[0], clamp((z - len + 0.18) / 0.18, 0.02, 0.98)]);
  const fin = flat(K.extrude([[0.02, 0.01], [0.17, 0.01], [0.13, 0.082], [0.02, 0.095]], 0.028, { bevel: 0.009, bevelSeg: 1 }), 'leather', 0.85); fin.rotateY(-Math.PI / 2);
  return K.merge([shaft, tip, ...[0, 1, 2].map((i) => fin.clone().rotateZ((i + 0.5) * TAU / 3))]);
}
const LOOKS = new Map(); // shared by every copy of the same colours
const wood = (picked) => kept(LOOKS, palette.map((q) => picked?.[q.key] || '').join(), () => K.mat('#ffffff', { finish: 'matte', spec: 0.02, map: texture(colours(DESIGN, picked)), unique: true }));
let ARROW;

// root.userData.setDraw(k, { arrow, ring }): k 0 to 1; ring shakes the string after a shot (metres)
export function weapon({ arrow = true, palette: picked } = {}) {
  const M = new K.Model('base_bow'), names = ['grip', 'nock'], tie = {}; M.joint('grip'); M.joint('nock', M.root, [0, ARROW_Y, Z0]);
  for (const [s, k] of [[1, 'U'], [-1, 'D']]) { let par = 'grip', last = [0, 0]; JY.forEach((y, i) => { const n = `limb${k}${i + 1}`, z = zAt(y); M.joint(n, par, [0, s * y - last[0], z - last[1]]); last = [s * y, z]; par = n; names.push(n); }); tie[k] = M.socket('string' + k, par, [0, s * TIE[0] - last[0], TIE[1] - last[1]]); }
  const g = bowGeo(), mark = g.attributes.color, mat = wood(picked); g.deleteAttribute('color'); let i = 0;
  M.skin(g, mat, names, { name: 'bowBody', weight: (x, y) => {
    const line = mark.getX(i++) > 0.5, k = y > 0 ? 'U' : 'D', h = Math.abs(y), w = {}, b = 0.045; if (line) return h > 0.4 ? { [`limb${k}3`]: 1 } : { nock: 1 };
    let left = 1; for (let j = 2; j >= 0; j--) { const t = sstep(JY[j] - b, JY[j] + b, h) * left; if (t > 0) w[`limb${k}${j + 1}`] = t; left -= t; } if (left > 1e-4) w.grip = left; return w; } });
  const load = M.joint('load', M.root), lines = [0, 1].map((q) => M.joint('line' + q, M.root)); M.add(ARROW ??= arrowGeo(), mat, load, { name: 'loadArrow' });
  const root = M.root, chain = (o) => { const q = V3(0, 0, 0); for (let p = o; p && p !== root; p = p.parent) { p.updateMatrix(); q.applyMatrix4(p.matrix); } return q; };
  const bend = (f) => { for (const [s, k] of [[-1, 'U'], [1, 'D']]) for (let j = 0; j < 3; j++) M.J[`limb${k}${j + 1}`].rotation.x = s * f * FLEX[j]; };
  const need = (z) => { const n = V3(0, ARROW_Y, z); return chain(tie.U).distanceTo(n) + chain(tie.D).distanceTo(n); };
  // how far the limbs must bend so the string keeps its length, solved once for 25 draws
  bend(0); const L0 = need(Z0), table = [0]; for (let q = 1; q <= 24; q++) { let a = 0, b = 1.5; for (let n = 0; n < 26; n++) { const m = (a + b) / 2; bend(m); need(Z0 - DRAW * q / 24) > L0 ? a = m : b = m; } table.push(a); }
  const setDraw = (k, { arrow: on = arrow, ring = 0 } = {}) => {
    k = clamp(k, 0, 1); const x = k * 24, q = Math.min(23, Math.floor(x)), z = Z0 - DRAW * k; bend(mix(table[q], table[q + 1], x - q) - ring * 0.5);
    M.J.nock.position.z = z + ring; load.position.set(NOCK_X, ARROW_Y, z); load.rotation.set(0, Math.atan2(ARROW_X - NOCK_X, -z), 0); load.scale.setScalar(1); load.visible = on; root.userData.draw = k; return z;
  };
  Object.assign(root.userData, { setDraw, load, z0: Z0, flex: table[24] }); root.stockDraw = { load, lines, setDraw }; setDraw(0); return root;
}
// the projectile as the game has it: centred, 0.12 above its origin
export function arrow({ palette: picked } = {}) { const M = new K.Model('bow_arrow'), len = ARROW_LEN; M.add(ARROW ??= arrowGeo(), wood(picked), M.joint('pivot', M.root, [0, 0.12, 0]), { p: [0, 0, -len / 2], name: 'arrow' }); return M.root; }

// ---------- view 0: floating over its shadow
export function field(opts) { const M = new K.Model('gear_base_bow'), f = M.joint('float', null, [0, 0.82, 0]), w = weapon(opts); w.rotation.set(-0.2, Math.PI / 2, 0, 'YXZ'); w.position.x = -0.08; f.add(w); M.root.updateMatrixWorld(true); return M.root; }
function animField(g, t) { const f = g.userData.model.rest().float; f.position.y += 0.035 * Math.sin(t * 2.2); f.rotation.y = t * 1.1; g.updateMatrixWorld(true); }

// ---------- view 1: Lad shoots
const L1 = 0.11, L2 = 0.1 + 0.108 * 0.92, S = 1.25;
// put the palm on a world point: bend the elbow until the length fits, turn the arm toward it, then roll the elbow round that line
function grab(lad, k, target, roll = 0) {
  const arm = lad.joints['arm' + k], fore = lad.joints['fore' + k], a = V3(0, 0, 0), p = V3(0, 0, 0), q = new THREE.Quaternion(), pq = new THREE.Quaternion();
  lad.reach(k, target); arm.getWorldPosition(a); const D = clamp(a.distanceTo(target) / S, 0.12, L1 + L2 - 1e-4), c = (D * D - L1 * L1 - L2 * L2) / (2 * L1 * L2); fore.rotation.set(-Math.acos(clamp(c, -1, 1)), 0, 0); lad.root.updateMatrixWorld(true);
  lad.J['hand' + k].getWorldPosition(p); const dir = target.clone().sub(a).normalize(); q.setFromUnitVectors(p.sub(a).normalize(), dir).premultiply(new THREE.Quaternion().setFromAxisAngle(dir, roll));
  arm.parent.getWorldQuaternion(pq); const w = arm.getWorldQuaternion(new THREE.Quaternion()).premultiply(q); arm.quaternion.copy(pq.invert().multiply(w)); lad.root.updateMatrixWorld(true); return lad.J['hand' + k].getWorldPosition(p);
}
// Lad's arms are short and his head is wide, so the pose was solved for clearance: [string at rest, full draw]. He turns side-on and
// pushes the bow out while he pulls. yaw: turn of the body, cant: lean of the bow away from his face, lean / tip: spine
export const AIM = { yaw: [-1.162, -1.622], hand: [[-0.2, 0.7, 0.569], [-0.3, 0.7, 0.663]], cant: [0.41, 0.33], lean: [0.391, 0.344], tip: [-0.131, 0], look: [0.05, -0.5, -0.08], palm: 0.095, rollR: 1.2, rollL: -1.1 };
const FACE = 1.25; // the whole scene is turned so his chest, face and bow are seen from the front
function buildAim(opts) {
  const g = new THREE.Group(), lad = makeLad(), bow = weapon(opts); const turn = new THREE.Group(); turn.rotation.y = FACE; g.add(turn); turn.add(lad.root, bow); const shot = arrow(opts); shot.name = 'shot'; turn.add(shot); Object.assign(g.userData, { turn, lad, bow, shot }); return g;
}
const LOOP = 3.2;
function animAim(g, t, { anim = 'shoot', dt = 1 / 60 } = {}) {
  const { turn, lad, bow, shot } = g.userData; g.remove(turn); turn.rotation.y = 0; // work out the pose square to the world, then turn it
  const J = lad.joints, u = anim === 'shoot' ? t % LOOP : 1.2, A = AIM;
  // 0 nocked, 0.25-1.0 draw, hold to 1.5, let go, 1.95 the hand goes down for a new arrow, 2.3 comes up with it, 2.95 nocked
  const k = u < 1.5 ? K.ease(clamp((u - 0.25) / 0.75, 0, 1)) : 0, since = u - 1.5, ring = since > 0 ? 0.045 * Math.exp(-since * 7) * Math.sin(since * 62) : 0, kick = since > 0 ? Math.exp(-since * 6) * Math.min(1, since * 30) : 0;
  const f = u < 1.5 ? k : 1 - K.ease(clamp((u - 1.85) / 0.75, 0, 1)), X = (q) => mix(q[0], q[1], f), yaw = X(A.yaw), qy = (a) => new THREE.Quaternion().setFromAxisAngle(K.Y, a);
  lad.pose(t, 'stand', dt); const br = Math.sin(t / LOOP * TAU) * 0.003;
  J.hips.rotation.set(0, yaw * 0.35, 0); // the lean is toward the target, whatever way the hips face
  J.spine.quaternion.copy(qy(-yaw * 0.35)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(X(A.lean), 0, X(A.tip)))).multiply(qy(yaw));
  J.legL.rotation.set(0.12, 0, -0.14); J.legR.rotation.set(-0.12, 0, 0.14); J.footL.rotation.set(-0.12, -0.1, 0.14); J.footR.rotation.set(0.12, 0.3, -0.14); lad.root.updateMatrixWorld(true);
  // the head faces the target on its own, with a small tilt over the arrow
  J.head.quaternion.copy(J.spine.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...A.look)))); lad.root.updateMatrixWorld(true);
  const palm = grab(lad, 'R', V3(X(A.hand.map((q) => q[0])), X(A.hand.map((q) => q[1])) + br, X(A.hand.map((q) => q[2]))), A.rollR);
  const reload = u > 2.25, z = bow.userData.setDraw(k, { arrow: u < 1.5 || reload, ring }), aside = Math.atan2(NOCK_X - ARROW_X, -z); // the arrow points at the target, so the bow turns a little
  bow.position.copy(palm); bow.rotation.set(-kick * 0.07, aside, X(A.cant), 'ZYX'); bow.updateMatrixWorld(true);
  const P = A.palm, load = bow.userData.load, onString = V3(NOCK_X, ARROW_Y, z - P).applyMatrix4(bow.matrixWorld), back = V3(NOCK_X, ARROW_Y, bow.userData.z0 - DRAW - P).applyMatrix4(bow.matrixWorld), hip = V3(-0.5, 0.52, 0.02);
  let hand = onString; if (since > 0) { const a = K.ease(clamp(since / 0.12, 0, 1)), b = K.ease(clamp((u - 1.8) / 0.42, 0, 1)), c = K.ease(clamp((u - 2.32) / 0.6, 0, 1)); hand = back.clone().lerp(back.clone().add(V3(-0.05, 0.02, -0.04)), a).lerp(hip, b).lerp(onString, c);
    if (reload) { const pop = K.ease(clamp((u - 2.25) / 0.14, 0, 1)), n = bow.worldToLocal(hand.clone()); load.scale.setScalar(Math.max(0.01, pop)); load.rotation.set(mix(0.2, 0, c), mix(-0.7, 0, c), 0, 'YXZ'); load.position.copy(n).add(V3(0, 0, P).applyEuler(load.rotation)); } }
  grab(lad, 'L', hand, A.rollL);
  // the loosed arrow
  const fly = since > 0 && since < 0.3; shot.visible = fly; if (fly) { const p = V3(ARROW_X, ARROW_Y, bow.userData.z0 + ARROW_LEN / 2).applyMatrix4(bow.matrixWorld); shot.position.set(p.x, p.y - 0.12, p.z + since * 14); }
  turn.rotation.y = FACE; g.add(turn); g.updateMatrixWorld(true);
}

const HELD = [{ type: 'capsule', size: [0.4, 2.0], note: "Lad's own hitbox, unchanged by the bow" }];
export default {
  id: 'gear_base_bow', label: 'Bow', family: 'Weapons', old: 'gear_base_bow',
  blurb: 'A thick wooden bow with a leather grip, and a stout arrow with red fins.',
  build: field, anims: ['idle'], animate: animField, palette,
  hitbox: [{ type: 'cylinder', size: [0.5, 1.5], sensor: true, note: 'walk into it to pick it up' }],
  views: [
    { label: 'In the field' },
    { label: 'Aiming', build: buildAim, animate: animAim, anims: ['shoot'], hitbox: HELD },
  ],
  notes: 'Origin is the middle of the fist; it shoots along +Z. root.stockDraw = { load, lines, setDraw }. In weaponMotion.drawString, return early with group.stockDraw.setDraw(q, { arrow: q > .01 }) when setDraw exists: '
    + 'it moves joint "nock", bends limbU1-3 and limbD1-3 so the string keeps its length, and slides joint "load" (the arrow, origin at its nock). "line0" and "line1" are empty nodes: the string is part of the skinned mesh "bowBody", so do not merge it. '
    + 'ring shakes the string after a shot: .045 * exp(-7t) * sin(62t). The arrow lies on the fist at y .17: use muzzle [-.08, .17, .6]. arrow() is the projectile, centred 0.12 above its origin. '
    + 'Aiming needs the side-on AIM pose; with both arms straight ahead the string would cut through his head.',
};
