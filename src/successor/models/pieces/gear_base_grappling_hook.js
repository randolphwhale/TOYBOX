// Grappling Hook: a stout blue barrel on a plain red handle, with one big steel three-pronged hook sitting in its mouth.
// Grip at the origin (middle of the fist), points along +Z. The cord is one plain thick cylinder from the mouth to the hook.
import * as K from '../kit.js';
import { makeLad } from '../lad.js';
const { V3, TAU, THREE, clamp, mix, sstep } = K;

const BLUE = '#3f68a8', RED = '#d23b3b', STEEL = '#b3c1d4', CORD = '#efd9a8';
const CY = 0.25;                                   // height of the barrel's axis over the grip
export const MUZZLE = [0, CY, 0.3], STOW = 0.36;   // mouth of the barrel; where the hook's eye sits when stowed
const ROPE_R = 0.032;

const paint = (g, c, fn = () => 1) => { const q = new THREE.Color(c); return K.tint(g, (...a) => { const k = fn(...a); return [q.r * k, q.g * k, q.b * k]; }); };
const alongZ = (g) => g.rotateX(Math.PI / 2);

// ---------- shapes
// a turned shape along +Z without the empty triangles at its poles
function turned(prof, seg) {
  const g = K.smooth(alongZ(K.lathe(prof, { seg, smoothing: 1 }))), p = g.attributes.position, q = g.index.array, A = V3(), B = V3(), C = V3(), keep = [];
  for (let i = 0; i < q.length; i += 3) { A.fromBufferAttribute(p, q[i]); B.fromBufferAttribute(p, q[i + 1]).sub(A); C.fromBufferAttribute(p, q[i + 2]).sub(A); if (B.cross(C).length() > 1e-9) keep.push(q[i], q[i + 1], q[i + 2]); }
  g.setIndex(keep); return g;
}
function barrelGeo() { // a fat rounded body with a thick soft lip and a dark mouth
  const g = turned([[0, -0.205], [0.078, -0.187], [0.128, -0.118], [0.144, 0], [0.118, 0.165], [0.143, 0.2], [0.143, 0.255], [0.095, 0.285]], 12);
  return K.merge([paint(g, BLUE, (x, y) => mix(0.78, 1.1, sstep(-0.14, 0.14, y))), paint(turned([[0.095, 0.285], [0, 0.22]], 12), BLUE, () => 0.28), paint(turned([[ROPE_R, 0.225], [ROPE_R, 0.37]], 6), CORD)]).translate(0, CY, 0);
}
const handleGeo = () => paint(K.loft([[-0.178, 0.046, 0.054, -0.028], [-0.145, 0.064, 0.076, -0.024], [0.03, 0.05, 0.06, 0], [0.16, 0.068, 0.095, 0.005]], { seg: 8, capB: false }), RED, (x, y) => mix(1, 0.75, sstep(0.08, 0.15, y)));
function hookGeo() { // origin at the eye, where the cord is tied. Crown at the front, three fat prongs curling back
  const shank = turned([[0, -0.012], [0.062, 0], [0.052, 0.09], [0.082, 0.19], [0, 0.24]], 8), SEG = 6;
  const P = [[0.03, 0.165, 0.06], [0.125, 0.187, 0.06], [0.205, 0.15, 0.057], [0.242, 0.07, 0.05], [0.238, -0.015, 0.038], [0.212, -0.085, 0.01]], n = P.length - 1; // [out, along, half thickness]
  const fat = (v) => P[Math.round(v * n)][2], prong = K.tube(P.map(([r, z]) => V3(0, r, z)), fat, fat, { seg: SEG, rings: n, up: V3(1, 0, 0) });
  const q = [...prong.index.array]; q.splice(n * SEG * 6, SEG * 3); prong.setIndex(q); // the end buried in the crown needs no cap
  return K.merge([shank, ...[0, 1, 2].map((i) => K.place(prong.clone(), { r: [0, 0, i * TAU / 3] }))]);
}
const cordGeo = () => new THREE.CylinderGeometry(ROPE_R, ROPE_R, 1, 6, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5); // from 0 to 1 along +Z

// Nodes: launcher (still part), claw (the hook), rope, muzzle
function addWeapon(M, parent = null) {
  const w = M.joint('launcher', parent);
  M.add(K.merge([barrelGeo(), handleGeo()]), K.mat('#ffffff', { finish: 'satin' }), w, { name: 'body' });
  const claw = M.joint('claw', w, [0, CY, STOW]); M.add(hookGeo(), K.mat(STEEL, { finish: 'metal', env: 0.3, spec: 0.45 }), claw, { name: 'hook' });
  const rope = M.joint('rope', w, [0, CY, 0.21]); M.add(cordGeo(), K.mat(CORD, { finish: 'matte' }), rope, { name: 'cord' }); rope.visible = false;
  M.socket('muzzle', w, MUZZLE); return w;
}
// puts the hook's eye at `at` (launcher space; none = stowed), turned by twist about its own axis, and stretches the cord to it
const _d = V3(0, 0, 0), _t = new THREE.Quaternion(), FWD = V3(0, 0, 1), HOME = V3(0, CY, STOW);
export function poseWeapon(J, at = null, twist = 0) {
  J.claw.position.copy(at || HOME); _d.subVectors(J.claw.position, J.rope.position); const l = _d.length(); _d.divideScalar(l);
  J.rope.quaternion.setFromUnitVectors(FWD, _d); J.claw.quaternion.copy(J.rope.quaternion).multiply(_t.setFromAxisAngle(FWD, twist)); J.rope.scale.set(1, 1, l); J.rope.visible = !!at && l > 0.17;
}
export function weapon() { const M = new K.Model('base_grappling_hook'); addWeapon(M); return M.bake(); }

// ---------- views
function buildField() {
  const M = new K.Model('gear_base_grappling_hook'), f = M.joint('float', null, [0, 0.72, 0]), tilt = M.joint('tilt', f); tilt.rotation.set(-0.3, -0.9, 0, 'YXZ'); tilt.scale.setScalar(1.15); tilt.userData.rest.r.copy(tilt.rotation); tilt.userData.rest.s.copy(tilt.scale);
  const w = addWeapon(M, tilt); w.position.set(0, -0.16, -0.17); w.userData.rest.p.copy(w.position); return M.root;
}
function buildHeld() {
  const M = new K.Model('held'), lad = makeLad(); M.lad = lad; M.root.add(lad.root); M.grip = V3(0.31, 0.93, 3.5);
  const w = addWeapon(M, null); lad.J.handR.add(w); M.gun = w; return M;
}
function buildWall() { // the same shot, 3 m to the top of a plain low wall, so the whole flight is in the picture
  const M = buildHeld(); M.lad.root.position.z = -1.6; M.grip.z -= 1.6;
  const h = M.grip.y - ROPE_R; M.add(K.shadeBelow(K.rbox(0.9, h, 0.3, 0.05, 1), -h / 2, 0, 0.75), K.mat('#c9b18c', { finish: 'matte' }), null, { p: [M.grip.x, h / 2, M.grip.z - 0.25], name: 'wall' }); return M;
}
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), E = new THREE.Euler();
// one hand forward and a little out to the side, the other back for balance. The launcher stays level
function holdPose(M, t, dt, { kick = 0, lean = 0 } = {}) {
  const { lad } = M, J = lad.joints; lad.pose(t, 'stand', dt); const b = Math.sin(t * 2.1);
  J.head.rotation.set(-0.02, 0.05, 0.02 * b); J.spine.rotation.set(0.03 - lean * 0.2 - kick * 0.1, 0.08, 0);
  J.armR.rotation.set(-0.88 - 0.03 * b - kick * 0.18, 0, 0.5); J.foreR.rotation.set(-0.16 + lean * 0.05, 0, 0); J.handR.rotation.set(0, -0.8, 0);
  J.armL.rotation.set(0.5 + lean * 0.35 + 0.03 * b, 0, -0.75 - lean * 0.2); J.foreL.rotation.set(-0.7, 0, 0);
  J.legL.rotation.set(-0.3 - lean * 0.1, 0, -0.05); J.footL.rotation.x = 0.3 + lean * 0.1; J.shinL.rotation.x = 0; J.legR.rotation.set(0.28, 0, 0.06); J.shinR.rotation.x = 0.05; J.footR.rotation.x = -0.3;
  J.hips.position.y -= 0.012; lad.root.updateMatrixWorld(true); const w = M.gun; w.parent.getWorldQuaternion(q1).invert(); lad.root.getWorldQuaternion(q2); q1.multiply(q2).multiply(q2.setFromEuler(E.set(-kick * 0.18, 0, 0))); w.quaternion.copy(q1); w.position.set(0, 0, 0); w.updateMatrixWorld(true);
}
const bump = (t, a, b, c, d) => sstep(a, b, t) * (1 - sstep(c, d, t));
const T_FIRE = 2.8, _p = V3(0, 0, 0); // seconds
function animFire(group, t, dt) { // 0.4 shoot, 0.85 lands, 1.0 grips and pulls tight, 1.75 lets go, 2.4 home
  const M = group.userData.model, u = t % T_FIRE; M.rest();
  const taut = bump(u, 1.0, 1.12, 1.6, 1.75), kick = bump(u, 0.39, 0.44, 0.48, 0.75) + 0.6 * bump(u, 2.36, 2.4, 2.42, 2.65);
  holdPose(M, t, dt, { kick, lean: taut });
  const f = clamp((u - 0.4) / 0.45, 0, 1), back = clamp((u - 1.75) / 0.65, 0, 1), out = u < 1.75, go = out ? 1 - (1 - f) ** 1.5 : 1 - back ** 1.6;
  _p.copy(M.grip); M.root.localToWorld(_p); M.gun.worldToLocal(_p); _p.z += out ? 0.1 * (1 - sstep(0.95, 1.05, u)) : 0; _p.lerp(HOME, 1 - go);
  _p.y += 0.34 * (out ? Math.sin(Math.PI * Math.min(1, f * 0.8)) * (1 - sstep(0.85, 0.95, u)) : 1.4 * Math.sin(Math.PI * Math.sqrt(back)) * (1 - back)); // over the top, then down behind it
  poseWeapon(M.J, go > 0.001 ? _p : null, Math.PI * (out ? sstep(0, 0.7, f) : 1 - sstep(0.4, 1, back)));
}

export default {
  id: 'gear_base_grappling_hook', label: 'Grappling Hook', family: 'Weapons', old: 'gear_base_grappling_hook',
  blurb: 'A stout blue launcher on a red handle, with one big steel three-pronged hook that shoots out on a thick cord.',
  build: buildField, anims: ['idle'],
  animate(group, t) { const J = group.userData.model.rest(); J.float.position.y += 0.035 * Math.sin(t * 2.2); J.float.rotation.y = t * 1.1; },
  hitbox: [{ type: 'cylinder', size: [0.55, 1.2], sensor: true, note: 'walk into it to pick it up' }],
  views: [
    { label: 'In the field' },
    { label: 'Held', build: () => buildHeld().root, anims: ['idle', 'fire'], hitbox: [], animate(group, t, { anim, dt }) { if (anim === 'fire') return animFire(group, t, dt); const M = group.userData.model; M.rest(); holdPose(M, t, dt); poseWeapon(M.J); } },
    { label: 'Firing at a wall', build: () => buildWall().root, anims: ['fire'], hitbox: [], animate(group, t, { dt }) { animFire(group, t, dt); } },
  ],
  notes: 'weapon() returns the bare launcher: grip at the origin (middle of the fist), points along +Z. Nodes: launcher, claw (the hook; its origin is the eye the cord is tied to, reparent it to the world while it flies), '
    + 'rope (a cylinder 1 m long along +Z: aim it and set scale.z to the length), muzzle (0, 0.25, 0.3). poseWeapon(J, at, twist) does all of it for a hook position in launcher space; no position = stowed. '
    + 'The game looks up no node by name today; weapons.js takes the tip of the bounding box as the muzzle, so give the record a muzzle. '
    + 'In the Held views the right hand is turned 0.8 rad about the forearm and the launcher is then levelled; the grip needs the same in the game. In the field it is shown at 1.15 times its held size. The wall belongs to the preview.',
};
