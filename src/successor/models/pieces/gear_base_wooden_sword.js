// Wooden Sword: a short fat wooden toy sword. One plank blade that comes to a blunt point, and a red crossguard and grip.
// Bare weapon: origin in the middle of the fist, blade along +Y, broad face toward +Z.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { V3, TAU, THREE, clamp, mix, sstep } = K;

const WOOD = '#efb768', RED = '#e5433f', SWOOSH = '#fff3cf';
export const TIP = [0, 0.98, 0], BASE = [0, 0.33, 0];

// the plank: a closed outline, flat on both faces, with one bevel all round
function bladeGeo() {
  const half = [[0.15, 0.235], [0.156, 0.46], [0.15, 0.66], [0.122, 0.8], [0.066, 0.915]], n = half.length;
  const out = [...half, [0, 0.98], ...half.map(([x, y]) => [-x, y]).reverse()], N = out.length, B = 0.048, pos = [], idx = [];
  // inset the outline by the bevel's width, measured square to each corner
  const inn = out.map(([x, y], i) => {
    const a = out[(i + N - 1) % N], b = out[(i + 1) % N]; if (i === 0) return [x - B, y]; if (i === N - 1) return [x + B, y];
    const tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty); return [x - ty / l * B, y + tx / l * B];
  });
  for (const [ring, z] of [[inn, 0.066], [out, 0.022], [out, -0.022], [inn, -0.066]]) for (const [x, y] of ring) pos.push(x, y, z);
  for (let r = 0; r < 3; r++) for (let i = 0; i < N; i++) { const j = (i + 1) % N, a = r * N + i, b = r * N + j; idx.push(a, a + N, b, b, a + N, b + N); }
  for (let i = 0; i < n; i++) { const a = i, b = i + 1, c = N - 1 - i, d = N - 2 - i; for (const [p, q, s] of i < n - 1 ? [[a, b, c], [b, d, c]] : [[a, b, c]]) idx.push(p, q, s, 3 * N + p, 3 * N + s, 3 * N + q); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); return K.crease(g, 29);
}
const gripGeo = () => K.lathe([[0, -0.24], [0.045, -0.226], [0.064, -0.185], [0.05, 0.2]], { seg: 8, smoothing: 1 });
// a plain fat bar with rounded ends
const guardGeo = () => K.place(K.lathe([[0, -0.272], [0.056, -0.258], [0.076, -0.21], [0.076, 0.21], [0.056, 0.258], [0, 0.272]], { seg: 8, smoothing: 1 }), { r: [0, 0, Math.PI / 2], p: [0, 0.232, 0], s: [1, 1, 1.25] });

// the bare weapon
export function weapon() {
  const M = new K.Model('wooden_sword'), s = M.joint('sword');
  M.add(bladeGeo(), K.mat(WOOD, { finish: 'matte' }), s, { name: 'swordWood' });
  M.add(K.merge([guardGeo(), gripGeo()]), K.mat(RED, { finish: 'matte' }), s, { name: 'swordGuard' });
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
  const { pip, sword } = M; pip.pose(t, 'hold', dt); pip.joints.armR.rotation.z += 0.3; pip.root.updateMatrixWorld(true);
  const w = 0.03 * Math.sin(t * 2.1), y = V3(0.36 + w, 0.86, 0.42).normalize(), z = V3(-0.3, 0, -1); z.addScaledVector(y, -z.dot(y)).normalize();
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
const CUT = [[0.58, 0.8], [1.08, 1.3], [1.84, 1.98]], HIT = 1.97;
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
// One crescent: a thick solid arc between two angles, fat in the middle, pointed at both ends. Redrawn as the cut sweeps
const REACH = 1.7, SEG = 16, FAT = 0.5;
function crescentGeo() {
  const g = new THREE.BufferGeometry(), idx = []; g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((SEG + 1) * 12), 3));
  for (let i = 0; i < SEG; i++) for (let k = 0; k < 4; k++) { const a = i * 4 + k, b = i * 4 + (k + 1) % 4; idx.push(a, b, a + 4, b, b + 4, a + 4); }
  g.setIndex(idx); return g;
}
function crescent(m, tail, head) { // angles in degrees; the mesh lies in its own XZ plane with 0 along +Z
  const p = m.geometry.attributes.position, full = clamp(Math.abs(head - tail) / 90, 0, 1); m.visible = full > 0.04; if (!m.visible) return;
  for (let i = 0; i <= SEG; i++) {
    const u = i / SEG, a = mix(tail, head, u) * D, w = FAT * full * Math.sin(Math.PI * u ** 1.4), s = Math.sin(a), c = Math.cos(a);
    [[REACH, 0], [REACH - w * 0.5, w * 0.2], [REACH - w, 0], [REACH - w * 0.5, -w * 0.2]].forEach(([r, y], k) => p.setXYZ(i * 4 + k, s * r, y, c * r));
  } p.needsUpdate = true;
}
const ARC = [[60, -60], [-60, 60], [80, -28]]; // where each cut starts and ends: the front 120 degrees, then over the top
function swinging() {
  const M = onPip(), pale = new THREE.MeshBasicMaterial({ color: SWOOSH, side: THREE.DoubleSide }), fx = (g, name) => { const m = new THREE.Mesh(g, pale); m.name = name; m.frustumCulled = false; m.visible = false; M.root.add(m); return m; };
  M.arc = ARC.map((_, c) => fx(crescentGeo(), 'swoosh' + (c + 1)));
  M.arc[0].position.y = 0.92; M.arc[1].position.y = 0.98; M.arc[2].position.set(0.3, 0.92, 0.28); M.arc[2].rotation.z = -Math.PI / 2;
  M.ring = fx(new THREE.TorusGeometry(1, 0.07, 4, 20).rotateX(Math.PI / 2), 'hitRing'); return M.root;
}
function animateSwing(group, t) {
  const M = group.userData.model, T = ((t % LOOP) + LOOP) % LOOP; M.rest(); swingPose(M, T);
  M.arc.forEach((m, c) => { const [t0, t1] = CUT[c], [from, to] = ARC[c], s = c === 2 ? -1 : 1; crescent(m, s * mix(from, to, sstep(t1, t1 + 0.22, T)), s * mix(from, to, sstep(t0 + 0.03, t1, T))); });
  const w = (T - HIT) / 0.45; M.ring.visible = w > 0 && w < 1; if (M.ring.visible) { const r = mix(0.25, 0.8, 1 - (1 - w) ** 2), k = 1 - w * w; M.ring.scale.set(r, k, r); M.ring.position.set(0.15, 0.06, 1.7); }
}

const NOBOX = [];
export default {
  id: 'gear_base_wooden_sword', label: 'Wooden Sword', family: 'Weapons', old: 'gear_base_wooden_sword',
  blurb: 'A short, fat wooden toy sword with a red crossguard and grip.',
  build: field, anims: ['idle'],
  animate(group, t) { const f = group.userData.model.rest().float; f.position.y += 0.035 * Math.sin(t * 2.2); f.rotation.y = t * 1.1; },
  hitbox: [{ type: 'cylinder', size: [0.55, 1.4], sensor: true, note: 'walk into it to pick it up' }],
  views: [
    { label: 'In the field' },
    { label: 'Held', build: () => onPip().root, anims: ['hold'], hitbox: NOBOX, animate(group, t, { dt }) { holdPose(group.userData.model, t, dt); } },
    { label: 'Swing', build: swinging, anims: ['combo'], animate: animateSwing, hitbox: [{ type: 'cylinder', size: [REACH, 1.2], pos: [0, 0.4, 0], sensor: true, note: 'reach of cuts one and two, 1.7 m (the game uses the front 120 degrees of it)' }] },
  ],
  notes: `Origin is the middle of the fist; the grip runs from y -0.16 to 0.17. Trail points, also empty nodes "tip" and "base": (${TIP.join(', ')}) and (${BASE.join(', ')}). `
    + 'The game finds nothing on this weapon by name. The swing is shown at about two thirds of game speed. The swooshes and the hit ring belong to the preview.',
};
