// Mount Apple: a plump red apple with a dimple, a short stem and one rounded leaf. Vertex colours only, two draw calls.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { V3, THREE, TAU, mix } = K, SIDES = 16;
const RED = '#df212b', DEEP = '#b9141f', LIME = '#a4c83a', STEM = '#7a451f', STEM_LO = '#55300f', LEAF = '#6cc43a', LEAF_LO = '#54a832';

// the skin, turned round Y with four soft lobes at the crown. [radius, height, colour, lobe], from the dimple below to the dimple on top
const SKIN = [[0, 0.024, DEEP, 0], [0.1, 0.003, DEEP, 0.003], [0.17, 0.08, '#cb1a25', 0.003], [0.201, 0.194, RED, 0.001], [0.188, 0.278, RED, 0.002], [0.144, 0.332, '#e2482a', 0.005], [0.082, 0.343, '#cfc838', 0.007], [0, 0.284, LIME, 0]];
function skinGeo() {
  const p = [], c = [], idx = [], col = new THREE.Color(), L = SKIN.length;
  for (const [r, y, hex, k] of SKIN) { col.set(hex); for (let i = 0; i < SIDES; i++) { const t = i / SIDES * TAU, w = -Math.cos(4 * t), q = r + (r ? w * k * 0.6 : 0); p.push(Math.sin(t) * q, y + (y > 0.2 ? w * k : 0), Math.cos(t) * q); c.push(col.r, col.g, col.b); } }
  for (let j = 0; j < L - 1; j++) for (let i = 0; i < SIDES; i++) { const a = j * SIDES + i, b = j * SIDES + (i + 1) % SIDES, d = a + SIDES, e = b + SIDES; if (j) idx.push(a, b, e); if (j < L - 2) idx.push(a, e, d); }
  const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(p, 3)); g.setAttribute('color', new F(c, 3)); g.setIndex(idx); return K.smooth(g);
}
const stemGeo = () => K.gradY(K.tube([V3(0, 0.27, 0), V3(-0.003, 0.34, 0), V3(-0.02, 0.41, 0)], (v) => mix(0.017, 0.025, v), (v) => mix(0.017, 0.025, v), { seg: 6, rings: 2, up: V3(0, 0, 1) }), 0.29, 0.38, STEM_LO, STEM);
// a thick rounded leaf: [distance along, half width, height]
const BLADE = [[0, 0.014, 0], [0.032, 0.054, 0.02], [0.088, 0.071, 0.034], [0.14, 0.052, 0.032], [0.172, 0.014, 0.022]];
function leafGeo() {
  const side = (up) => { const P = [], I = [], W = 3; for (const [x, w, y] of BLADE) for (const s of [-1, 0, 1]) P.push(x, y + (s ? 0.008 : up ? 0 : -0.012), s * w); for (let j = 0; j < BLADE.length - 1; j++) for (let i = 0; i < 2; i++) { const a = j * W + i, b = a + 1, c = a + W, d = c + 1; up ? I.push(a, b, d, a, d, c) : I.push(a, d, b, a, c, d); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return K.tint(K.smooth(g), (x, y, z) => (!up || (!z && x < 0.15) ? LEAF_LO : LEAF)); };
  return K.place(K.merge([side(true), side(false)]), { p: [-0.002, 0.345, 0.002], r: [0.3, -0.45, 0.12] });
}
let GEO = null;
export function apple() {
  const M = new K.Model('mount_apple'); M.joint('spin', null, [0, 0.2, 0]);
  GEO ??= [skinGeo(), K.merge([stemGeo(), leafGeo()])].map((g) => g.translate(0, -0.2, 0));
  M.add(GEO[0], K.mat('#ffffff', { finish: 'gloss', spec: 0.42, sharp: 40, env: 0.06, rim: 0.1, vertexColors: true, emissive: '#ff5a28', glow: 0.05 }), 'spin', { name: 'apple', receive: false });
  M.add(GEO[1], K.mat('#ffffff', { finish: 'satin', spec: 0, vertexColors: true, emissive: '#58b028', glow: 0.16 }), 'spin', { name: 'leaf', receive: false });
  return M.root;
}
function animate(g, t) { g.userData.model.rest().spin.rotation.z = K.wave(t, 0.2) * 0.012; } // it rests, as now

// ---------- held out on top of Pip's mitten
const qh = new THREE.Quaternion(), qg = new THREE.Quaternion(), at = V3();
function buildHeld() { const pip = makePip(), g = new THREE.Group(), item = apple(); pip.J.handR.add(item); g.add(pip.root); Object.assign(g.userData, { pip, item }); animateHeld(g, 0, { dt: 9 }); return g; }
function animateHeld(g, t, { anim = 'idle', dt = 1 / 60 } = {}) {
  const { pip, item } = g.userData, u = t % 1.8, k = anim === 'offer' ? K.sstep(0.1, 0.5, u) * K.sstep(1.6, 1.1, u) : 0;
  pip.pose(t, 'hold', dt); pip.joints.armR.rotation.set(-0.85 - k * 0.45, 0, 0.34 - k * 0.1); pip.joints.foreR.rotation.set(-0.15 + k * 0.1, 0, 0); g.updateWorldMatrix(true, true);
  pip.J.handR.getWorldQuaternion(qh).invert(); g.getWorldQuaternion(qg); qh.multiply(qg);
  item.quaternion.copy(qh); item.position.copy(at.set(0, 0.112, 0.015).applyQuaternion(qh));
}

export default {
  id: 'stable_apple', label: 'Mount Apple', family: 'Food',
  blurb: 'A plump, shiny red apple with a short stem and one leaf, to feed to your mount.',
  build: apple, animate, anims: ['idle'],
  hitbox: [{ type: 'sphere', size: [0.2], pos: [0, 0.2, 0], note: 'the tossed prop, same radius as now' }],
  views: [
    { label: 'On its own', build: apple, animate, anims: ['idle'] },
    { label: 'Offered by Pip', build: buildHeld, animate: animateHeld, anims: ['idle', 'offer'], hitbox: [] },
  ],
  notes: 'Vertex colours only, two draw calls. Joint `spin` (y 0.2) is the node PhysProp looks up, as now.',
};
