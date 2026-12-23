// Wooden Sword: a noble wooden practice sword. Straight pale blade with a raised centre ridge, a darker wooden
// crossguard that curves toward the blade, a leather grip and a small round pommel. One painted texture, one draw call.
// Bare weapon: origin in the middle of the fist, blade along +Y, broad face toward +Z.
import * as K from '../kit.js';
import { BASE, LOOK, TIP, paintSword, swordGeo } from './_sword.js';
export { BASE, TIP };
import { makePip } from '../pip.js';
const { V3, TAU, THREE, clamp, mix, sstep } = K;

let MAT; // shared by every copy
export function weapon() {
  const M = new K.Model('wooden_sword'), s = M.joint('sword');
  M.add(swordGeo(), MAT ??= K.mat('#ffffff', { ...LOOK, map: K.paint(128, 128, (g) => paintSword(g)) }), s, { name: 'swordWood' });
  M.socket('tip', s, TIP); M.socket('base', s, BASE);
  return M.root;
}

// ---------- views
function field() {
  const M = new K.Model('gear_base_wooden_sword'), f = M.joint('float', null, [0, 0.82, 0]), w = weapon();
  w.rotation.z = -0.24; w.position.set(-0.088, -0.36, 0); f.add(w); M.sword = w; return M.root;
}
function onPip() {
  const M = new K.Model('sword_on_pip'), pip = makePip(); M.root.add(pip.root); const w = weapon(); pip.J.handR.add(w); M.pip = pip; M.sword = w; return M;
}

// 'hold', with the elbow a little out so the blade stands beside his face, tilted forward and away
function holdPose(M, t, dt) {
  const { pip, sword } = M; pip.pose(t, 'hold', dt); pip.joints.armR.rotation.z += 0.5; pip.root.updateMatrixWorld(true);
  const w = 0.03 * Math.sin(t * 2.1), y = V3(0.7 + w, 0.76, 0.46).normalize(), z = V3(-0.3, 0, -1); z.addScaledVector(y, -z.dot(y)).normalize();
  sword.parent.getWorldQuaternion(_q).invert(); sword.quaternion.setFromRotationMatrix(_m.makeBasis(y.clone().cross(z), y, z)).premultiply(_q.multiply(pip.root.getWorldQuaternion(new THREE.Quaternion())));
}

// The three cuts. Angles in degrees round Pip: az 0 is straight ahead, plus is his sword side; el is up. arm = where the arm points,
// bl = where the blade points. Times in seconds; one loop is LOOP long
const LOOP = 3.3, D = Math.PI / 180;
const KEY = [ // t, armAz, armEl, blAz, blEl, twist, lean, crouch, step
  [0.00, 52, -16, 62, 52, 4, 0, 0.1, 0.1],
  [0.45, 105, 4, 150, 22, 42, -0.02, 0.45, 0.2],
  [0.58, 108, 4, 156, 22, 45, -0.02, 0.5, 0.2],
  [0.74, -8, -2, -62, -4, -42, 0.1, 0.35, 0.6],
  [0.92, -16, -4, -84, -2, -50, 0.1, 0.4, 0.6],
  [1.08, -18, -2, -92, 4, -52, 0.08, 0.45, 0.6],
  [1.24, 84, 5, 104, 0, 40, 0.08, 0.35, 0.3],
  [1.42, 92, 9, 122, 8, 48, 0.04, 0.4, 0.3],
  [1.72, 88, 24, 138, 58, 30, -0.2, 0, 0.1],
  [1.84, 90, 26, 142, 55, 32, -0.24, 0.05, 0.1],
  [1.98, 8, -24, 0, -27, -8, 0.36, 0.9, 1],
  [2.40, 8, -26, 0, -28, -8, 0.36, 1, 1],
  [2.95, 52, -16, 62, 52, 4, 0, 0.15, 0.15],
  [3.30, 52, -16, 62, 52, 4, 0, 0.1, 0.1],
];
const CUT = [[0.58, 0.8], [1.08, 1.3], [1.84, 1.98]];
const dirOf = (az, el) => V3(Math.sin(az * D) * Math.cos(el * D), Math.sin(el * D), Math.cos(az * D) * Math.cos(el * D));
const _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), DOWN = V3(0, -1, 0);
function key(t) {
  t = ((t % LOOP) + LOOP) % LOOP; let i = 0; while (i < KEY.length - 2 && t >= KEY[i + 1][0]) i++;
  const a = KEY[i], b = KEY[i + 1], k = K.ease(clamp((t - a[0]) / (b[0] - a[0]), 0, 1)); return { a, b, k, v: a.map((x, n) => mix(x, b[n], k)) };
}
function swingPose(M, t) {
  const { pip, sword } = M, J = pip.joints, { a, b, k, v } = key(t); pip.pose(t, 'stand', 10);
  const [, , , , , tw, lean, cr, st] = v;
  pip.root.position.z = 0.28 * sstep(1.84, 1.98, v[0]) * (1 - sstep(2.4, 2.95, v[0])); J.hips.position.y -= cr * 0.035; J.hips.rotation.set(lean * 0.4, tw * D * 0.35, 0); J.spine.rotation.set(lean * 0.6, tw * D * 0.65, 0); J.head.rotation.set(-lean * 0.7, -tw * D * 0.75, 0);
  // front foot steps in, back leg braces
  J.legL.rotation.set(-0.5 * st - 0.25 * cr, 0, -0.12); J.shinL.rotation.x = 0.35 * st + 0.5 * cr; J.footL.rotation.set(0.12 * st - 0.25 * cr, -0.22, 0);
  J.legR.rotation.set(0.5 * st - 0.25 * cr, 0, 0.12); J.shinR.rotation.x = 0.15 * st + 0.5 * cr; J.footR.rotation.set(-0.6 * st - 0.2 * cr, 0.22, 0);
  // the free arm swings the other way
  J.armL.rotation.set(-0.35 + 0.5 * lean, 0, -(0.75 + 0.35 * cr)); J.foreL.rotation.set(-0.7, 0, 0); J.foreR.rotation.set(0, 0, 0);
  // the chop comes over the shoulder: it is bent through a point up and ahead, so the blade passes outside his big hat
  const over = (n, az, el) => { const p = dirOf(a[n], a[n + 1]), m = dirOf(az, el), q = dirOf(b[n], b[n + 1]); return p.multiplyScalar((1 - k) ** 2).addScaledVector(m, 2 * k * (1 - k) * 1.3).addScaledVector(q, k * k).normalize(); };
  const chop = a[0] === 1.84, arm = chop ? over(1, 52, 26) : dirOf(v[1], v[2]), bl = chop ? over(3, 46, 58) : dirOf(v[3], v[4]);
  pip.root.updateMatrixWorld(true); J.armR.parent.getWorldQuaternion(_q).invert(); J.armR.quaternion.setFromUnitVectors(DOWN, arm.clone().applyQuaternion(_q));
  // the edge leads: the blade's flat side turns to follow the cut
  const y = bl.normalize(), flat = V3(0, 1, 0); const upright = sstep(1.42, 1.72, v[0]) * (1 - sstep(2.4, 2.95, v[0])) + (1 - sstep(0, 0.45, v[0])) + sstep(2.4, 2.95, v[0]); flat.lerp(V3(1, 0, 0), clamp(upright, 0, 1)); if (Math.abs(flat.dot(y)) > 0.98) flat.x += 0.3;
  const z = flat.addScaledVector(y, -flat.dot(y)).normalize(), x = y.clone().cross(z); pip.root.updateMatrixWorld(true); sword.parent.getWorldQuaternion(_q).invert(); sword.quaternion.setFromRotationMatrix(_m.makeBasis(x, y, z)).premultiply(_q);
  pip.root.updateMatrixWorld(true);
}
// ---------- the swooshes: one soft see-through crescent per cut, laid along the path the blade really takes
const SWOOSH = '#fff3cf', REACH = 1.7, SEG = 20, STEPS = 32, FADE = 0.2, SOFT = [[0, 0], [0.14, 0.8], [0.55, 0.55], [1, 0]]; // across the crescent: how far in from the tip, how solid
function crescentGeo() {
  const g = new THREE.BufferGeometry(), n = SOFT.length, idx = []; for (const [name, size] of [['position', 3], ['color', 4]]) g.setAttribute(name, new THREE.Float32BufferAttribute(new Float32Array((SEG + 1) * n * size).fill(1), size));
  for (let i = 0; i < SEG; i++) for (let k = 0; k < n - 1; k++) { const a = i * n + k; idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
  g.setIndex(idx); return g;
}
function bladePath(M, [t0, t1]) { // where the tip and the guard are through one cut
  return Array.from({ length: STEPS + 1 }, (_, i) => { M.rest(); swingPose(M, mix(t0, t1, i / STEPS)); return [TIP, BASE].map((p) => M.sword.localToWorld(V3(...p))); });
}
const _a = V3(), _b = V3(), along = (path, u, k, out) => { const x = clamp(u, 0, 1) * STEPS, i = Math.min(STEPS - 1, Math.floor(x)); return out.lerpVectors(path[i][k], path[i + 1][k], x - i); };
function crescent(m, path, tail, head, solid) { // tail and head run 0 to 1 through the cut
  m.visible = head - tail > 0.03 && solid > 0.01; if (!m.visible) return;
  const { position: p, color: c } = m.geometry.attributes, n = SOFT.length, full = Math.min(1, (head - tail) * 1.6);
  for (let i = 0; i <= SEG; i++) {
    const u = i / SEG, s = mix(tail, head, u), w = 0.95 * full * Math.sin(Math.PI * u ** 1.5); along(path, s, 0, _a); along(path, s, 1, _b);
    SOFT.forEach(([d, al], k) => { p.setXYZ(i * n + k, mix(_a.x, _b.x, d * w), mix(_a.y, _b.y, d * w), mix(_a.z, _b.z, d * w)); c.setW(i * n + k, al * solid * Math.min(1, u * 3)); });
  }
  p.needsUpdate = c.needsUpdate = true;
}
function swinging() {
  const M = onPip(), soft = new THREE.MeshBasicMaterial({ color: SWOOSH, side: THREE.DoubleSide, vertexColors: true, transparent: true, depthWrite: false });
  M.path = CUT.map((c) => bladePath(M, c)); M.rest(); swingPose(M, 0);
  M.arc = CUT.map((_, i) => { const m = new THREE.Mesh(crescentGeo(), soft); m.name = 'swoosh' + (i + 1); m.frustumCulled = false; m.visible = false; M.root.add(m); return m; });
  return M.root;
}
function animateSwing(group, t) {
  const M = group.userData.model, T = ((t % LOOP) + LOOP) % LOOP; M.rest(); swingPose(M, T);
  M.arc.forEach((m, i) => { const [t0, t1] = CUT[i], out = clamp((T - t1) / FADE, 0, 1), head = clamp((T - t0) / (t1 - t0), 0, 1); crescent(m, M.path[i], mix(0, 0.6, K.ease(out)), head, 1 - out ** 2); });
}

const NOBOX = [];
export default {
  id: 'gear_base_wooden_sword', label: 'Wooden Sword', family: 'Weapons', old: 'gear_base_wooden_sword',
  blurb: 'A classic wooden practice sword with a pale ridged blade, a curved dark crossguard and a leather grip.',
  build: field, anims: ['idle'],
  animate(group, t) { const f = group.userData.model.rest().float; f.position.y += 0.035 * Math.sin(t * 2.2); f.rotation.y = t * 1.1; },
  hitbox: [{ type: 'cylinder', size: [0.55, 1.5], sensor: true, note: 'walk into it to pick it up' }],
  views: [
    { label: 'In the field' },
    { label: 'Held', build: () => onPip().root, anims: ['hold'], hitbox: NOBOX, animate(group, t, { dt }) { holdPose(group.userData.model, t, dt); } },
    { label: 'Swing', build: swinging, anims: ['combo'], animate: animateSwing, hitbox: [{ type: 'cylinder', size: [REACH, 1.2], pos: [0, 0.4, 0], sensor: true, note: 'reach of cuts one and two, 1.7 m (the game uses the front 120 degrees of it)' }] },
  ],
  notes: `Origin is the middle of the fist; the grip runs from y -0.16 to 0.17. Trail points, also empty nodes "tip" and "base": (${TIP.join(', ')}) and (${BASE.join(', ')}). `
    + 'The game finds nothing on this weapon by name. The swing is shown at about two thirds of game speed. The swooshes belong to the preview.',
};
