// Toy Blaster: one orange egg that flows into a short fat barrel, a navy ring round a glowing bulb, a stubby navy grip.
// Bare weapon: origin in the middle of the fist, shoots along +Z, metres.
import * as K from '../kit.js';
import { makeLad } from '../lad.js';
const { V3, THREE, mix, sstep } = K;
const ORANGE = '#ff8420', NAVY = '#3d53bd', CYAN = '#22b8f2';
const AXIS = 0.215, SEG = 14;               // height of the barrel line over the fist
export const MUZZLE = [0, AXIS, 0.382];      // front of the bulb

// ---------- the model: a glossy shell in one draw call, the glowing bulb in another
const paintOn = (g, c, y0, y1, dark) => { const q = new THREE.Color(c); return K.tint(g, (x, y) => { const k = mix(dark, 1, sstep(y0, y1, y)); return [q.r * mix(1, k, 0.7), q.g * k, q.b * mix(1, k, 0.8)]; }); };
const forward = (g) => g.rotateX(Math.PI / 2).translate(0, AXIS, 0); // built up the Y axis, then laid along +Z
function shellGeo() {
  // [z, half width, half height, drop]: fat behind, waisted, and never quite straight
  const body = forward(K.loft([[-0.222, 0.012, 0.012, 0.014], [-0.206, 0.066, 0.063, 0.013], [-0.155, 0.126, 0.121, 0.009], [-0.07, 0.16, 0.154, 0.003], [0.03, 0.15, 0.147, 0], [0.135, 0.104, 0.104, 0], [0.25, 0.082, 0.082, 0]], { seg: SEG, capB: false }));
  const ring = forward(K.lathe([[0.07, 0.212], [0.116, 0.226], [0.13, 0.262], [0.112, 0.298], [0.07, 0.302]], { seg: SEG, smoothing: 1 }));
  const grip = K.loft([[-0.15, 0.046, 0.054, -0.062], [-0.134, 0.072, 0.084, -0.059], [-0.095, 0.078, 0.09, -0.048], [0.12, 0.066, 0.08, 0.004]], { seg: 10, capB: false });
  const trigger = K.tube([V3(0, 0.14, 0.128), V3(0, 0.08, 0.135), V3(0, 0.03, 0.155), V3(0, 0.014, 0.164)], (v) => (v > 0.9 ? 0.016 : 0.033), (v) => (v > 0.9 ? 0.014 : 0.03), { seg: 6, rings: 3, up: V3(1, 0, 0) });
  return K.merge([paintOn(body, ORANGE, AXIS - 0.15, AXIS - 0.02, 0.8), paintOn(ring, NAVY, AXIS - 0.1, AXIS, 0.85), paintOn(grip, NAVY, 0.1, 0.02, 0.8), paintOn(trigger, NAVY, 0.1, 0.05, 0.9)]);
}
const bulbGeo = () => forward(K.lathe([[0.086, 0.285], [0.086, 0.322], [0.056, 0.366], [0, 0.382]], { seg: SEG, smoothing: 1 }));
const shiny = () => K.mat('#ffffff', { finish: 'gloss', vertexColors: true, env: 0.06, spec: 0.42, sharp: 26 });
const light = () => K.mat(CYAN, { finish: 'gloss', emissive: '#0aa0ee', glow: 0.45, env: 0, spec: 0.7, sharp: 16, rim: 0.05 });
let SHELL, BULB, SHOT;                      // shared by every copy

export function weapon() {
  const M = new K.Model('toy_blaster');
  M.add(SHELL ??= shellGeo(), shiny(), null, { name: 'blasterShell' });
  M.add(BULB ??= bulbGeo(), light(), null, { name: 'blasterBulb' });
  M.socket('muzzle', null, MUZZLE); return M.root;
}
// The shot: one glowing ball, a little longer than wide. Origin in its middle, flies along +Z
export function shot() {
  const M = new K.Model('toyLaser'); M.add(SHOT ??= K.ball(0.1, 0.1, 0.15, 12), light(), null, { shadow: false, receive: false, name: 'shotBall' }); return M.root;
}
// One soft puff of light at the muzzle; k = 0..1 through its life
function puff() {
  const map = K.paint(64, 64, (g) => { K.blob(g, 32, 32, 32, '#ffffff', 1); K.blob(g, 32, 32, 26, '#ffffff', 0.9); });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: '#e6fbff', transparent: true, depthWrite: false })); s.visible = false; return s;
}
const openPuff = (s, k) => { s.visible = k >= 0 && k < 1; s.scale.setScalar(0.24 + 0.26 * Math.sqrt(Math.max(0, k))); s.material.opacity = 0.9 * (1 - k) ** 1.3; };

// ---------- motion: one shot every 1.2 s
const LOOP = 1.2, FIRE = 0.3;
function firing(t) {
  const u = ((t % LOOP) + LOOP) % LOOP - FIRE; return { age: u, kick: u < 0 ? 0 : sstep(0, 0.035, u) * (1 - sstep(0.06, 0.28, u)), puff: u / 0.18 };
}
const fly = (s, at, age, speed) => { s.visible = age >= 0 && age < 0.55; if (s.visible) { s.position.copy(at); s.position.z += 0.08 + age * speed; s.scale.setScalar(sstep(-0.02, 0.05, age) * (1 - sstep(0.45, 0.55, age)) + 0.01); } };

// 0: in the field
const LEAN = -0.22, SHOW = 1.2;
function field() {
  const M = new K.Model('gear_base_toy_blaster'), f = M.joint('float', null, [0, 0.72, 0]), w = weapon();
  w.rotation.x = LEAN; w.scale.setScalar(SHOW); w.position.set(0, -0.12, -0.05).applyEuler(w.rotation); f.add(w); return M.root;
}
function animateField(g, t) { const f = g.userData.model.rest().float; f.position.y += 0.035 * Math.sin(t * 2.2); f.rotation.y = t * 1.1 - 0.7; }

// 1: held. His arm straight out, wrist turned so the thumb closes on the near side of the grip
const _q = new THREE.Quaternion(), _k = new THREE.Quaternion(), _e = new THREE.Euler();
function held() {
  const g = new THREE.Group(), lad = makeLad(), w = weapon(), s = shot(), p = puff(); lad.J.handR.add(w); g.add(lad.root, s, p); g.userData = { lad, w, s, p }; return g;
}
function animateHeld(g, t, { dt = 1 / 60 } = {}) {
  const { lad, w, s, p } = g.userData, F = firing(t), k = F.kick, R = lad.rig.J; lad.pose(t, 'stand', dt);
  R.spine.rotation.set(0.04 - k * 0.05, -0.12, 0); R.head.rotation.set(-0.02, 0.12, 0);
  R.armR.rotation.set(-1.08 - k * 0.08, 0.16, 0.42); R.foreR.rotation.set(-0.22 - k * 0.14, 0, 0); R.handR.rotation.set(0, -1.25, 0);
  // the blaster points where Lad faces, whatever the wrist does
  g.updateWorldMatrix(true, true); lad.J.handR.getWorldQuaternion(_q).invert(); g.getWorldQuaternion(w.quaternion).multiply(_k.setFromEuler(_e.set(-k * 0.16, 0, 0))).premultiply(_q); w.updateWorldMatrix(true, true);
  const at = g.worldToLocal(w.userData.model.J.muzzle.getWorldPosition(V3())); p.position.copy(at); p.position.z += 0.1; openPuff(p, F.puff); fly(s, at, F.age, 4.5);
}

const LAD_BOX = [{ type: 'capsule', size: [0.4, 2.0], note: "Lad's own hitbox, unchanged" }];
export default {
  id: 'gear_base_toy_blaster', label: 'Toy Blaster', family: 'Weapons', old: 'weapon_base_toy_blaster',
  blurb: 'A friendly toy ray gun: a glossy orange egg with a navy ring, a glowing blue bulb and a stubby grip.',
  build: field, anims: ['idle'], animate: animateField,
  hitbox: [{ type: 'cylinder', size: [0.45, 1.2], sensor: true, note: 'walk into it to pick it up' }],
  views: [
    { label: 'In the field' },
    { label: 'Held', build: held, animate: animateHeld, anims: ['shoot'], hitbox: LAD_BOX },
  ],
  notes: `weapon() is the bare blaster: origin in the middle of the fist, shoots along +Z. Muzzle, also an empty node "muzzle": (${MUZZLE.join(', ')}). shot() is the projectile, flying along +Z. In the game it flies much faster than in this view.`,
};
