// Toy Blaster: a toy ray gun in five plain parts. An orange egg of a body, a stepped navy barrel with one big disc, a navy grip and trigger,
// and one accent: the bright cyan bulb and swept fin.
// Bare weapon: origin in the middle of the fist, shoots along +Z, metres.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
import { gearMat, atlas, fill, fade, crisp, colours } from './_weapons_gear.js';
const { V3, THREE, mix, sstep, clamp } = K;
const AXIS = 0.275, S = 1.13;                // height of the barrel line over the fist; everything above the grip is this much bigger than a mitten-sized gun would be
export const MUZZLE = [0, AXIS, 0.432];      // front of the bulb

// ---------- colours
export const palette = [
  { key: 'shell', label: 'Body', design: '#ff8f1c' },
  { key: 'navy', label: 'Barrel and grip', design: '#3a4fb8' },
  { key: 'glow', label: 'Glow', design: '#25d3f5' },
];
const DESIGN = Object.fromEntries(palette.map((q) => [q.key, q.design]));

// ---------- shapes. Every one leaves uv 0..1 inside its own cell of the picture
// turned along +Z round the barrel line: profile [[z, radius], ...]. u = how far along the profile (each step the same width), v = 0 under, 1 on top
function turn(prof, seg = 16, y = AXIS) {
  const pos = [], uv = [], n = prof.length - 1, at = (i, j) => { const a = j / seg * Math.PI * 2, [z, r] = prof[i]; return [[Math.sin(a) * r, y - Math.cos(a) * r, z], [i / n, 1 - Math.abs(1 - 2 * j / seg)]]; };
  const tri = (...q) => { for (const [p, t] of q) { pos.push(...p); uv.push(...t); } };
  for (let i = 0; i < n; i++) for (let j = 0; j < seg; j++) { const a = at(i, j), b = at(i, j + 1), c = at(i + 1, j), d = at(i + 1, j + 1); if (prof[i][1] > 0) tri(a, b, prof[i + 1][1] > 0 ? d : c); if (prof[i + 1][1] > 0) tri(a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return crisp(g, 34);
}
// a flat plate cut to a side outline [[z, y], ...], `w` thick
const plate = (pts, w, bevel) => K.extrude(pts, w, { bevel, bevelSeg: 1 }).rotateY(-Math.PI / 2);
// an upright post with flat sides and one cut corner: levels [[y, half width, half depth, z of its middle], ...], closed underneath. v = 0 under, 1 on top
function post(levels, cut) {
  const pos = [], uv = [], y0 = levels[0][0], y1 = levels[levels.length - 1][0], at = ([y, x, z, m]) => [[x, z - cut], [x - cut, z], [cut - x, z], [-x, z - cut], [-x, cut - z], [cut - x, -z], [x - cut, -z], [x, cut - z]].map(([a, b]) => [a, y, b + m]);
  const tri = (...q) => { for (const p of q) { pos.push(...p); uv.push(0.5, (p[1] - y0) / (y1 - y0)); } };
  for (let i = 0; i < levels.length - 1; i++) { const a = at(levels[i]), b = at(levels[i + 1]); for (let j = 0; j < 8; j++) { const k = (j + 1) % 8; tri(a[j], b[k], a[k]); tri(a[j], b[j], b[k]); } }
  const a = at(levels[0]); for (let j = 1; j < 7; j++) tri(a[0], a[j], a[j + 1]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return crisp(g, 24);
}

const sized = (pts) => pts.map(([a, b]) => [a * S, b * S]);
const BODY = sized([[-0.246, 0], [-0.238, 0.035], [-0.216, 0.072], [-0.18, 0.105], [-0.13, 0.129], [-0.07, 0.139], [-0.005, 0.131], [0.06, 0.107], [0.145, 0.066]]);
const BARREL = [[0.16, 0.07], [0.16, 0.128], [0.167, 0.136], [0.19, 0.136], [0.197, 0.128], [0.197, 0.088], [0.266, 0.085], [0.266, 0.066], [0.343, 0.066], [0.35, 0.054]];
const BULB = [[0.348, 0.056], [0.382, 0.056], [0.412, 0.04], [0.426, 0.021], [0.432, 0]];
const FIN = sized([[0.02, 0.1], [-0.05, 0.115], [-0.13, 0.108], [-0.19, 0.08], [-0.232, 0.139], [-0.262, 0.194], [-0.272, 0.232], [-0.25, 0.244], [-0.17, 0.232], [-0.09, 0.202], [-0.03, 0.166]]).map(([z, y]) => [z, y + AXIS]);
const FINBOX = [-0.316, 0.034, 0.36, 0.555];
const bodyR = (z) => { let i = 0; while (i < BODY.length - 2 && z > BODY[i + 1][0]) i++; const [a, b] = [BODY[i], BODY[i + 1]]; return mix(a[1], b[1], (z - a[0]) / (b[0] - a[0])); };

const SEAM = 0.5; // where the two halves of the body meet, along its profile
// leave out triangles that lie wholly inside the body, where nobody can see them
function unburied(g) {
  g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, keep = [], inside = (i) => { const z = p.getZ(i); return z > BODY[0][0] && z < BODY[8][0] && Math.hypot(p.getX(i), p.getY(i) - AXIS) < bodyR(z) - 0.007; };
  for (let i = 0; i < p.count; i += 3) if (!(inside(i) && inside(i + 1) && inside(i + 2))) keep.push(i, i + 1, i + 2);
  for (const k in g.attributes) { const a = g.attributes[k], n = a.itemSize, out = new Float32Array(keep.length * n); keep.forEach((v, j) => { for (let q = 0; q < n; q++) out[j * n + q] = a.array[v * n + q]; }); g.setAttribute(k, new THREE.BufferAttribute(out, n)); }
  return g;
}

const partsOf = () => ({
  body: turn(BODY, 20), barrel: turn(BARREL, 20), bulb: turn(BULB, 12),
  grip: unburied(post([[-0.156, 0.053, 0.079, -0.054], [-0.12, 0.053, 0.079, -0.049], [-0.108, 0.044, 0.064, -0.045], [-0.03, 0.046, 0.062, -0.026], [0.07, 0.049, 0.07, -0.014], [0.165, 0.053, 0.092, -0.008]], 0.016)),
  trigger: unburied(plate([[0.098, 0.215], [0.146, 0.215], [0.137, 0.16], [0.151, 0.107], [0.118, 0.094], [0.102, 0.15]], 0.04, 0.006)),
  fin: unburied(plate(FIN, 0.034, 0.01)),
});

// ---------- the painted picture: each part one colour with one gentle shade towards its underside
const LOOKS = new Map(); // one set of geometry and materials per palette, shared by every copy
function look(picked) {
  const key = JSON.stringify(palette.map((q) => picked?.[q.key] || 0)); if (LOOKS.has(key)) return LOOKS.get(key);
  const c = colours(DESIGN, picked), plain = (top, low) => (g, w, h) => { fill(g, w, h, top); fade(g, 0, h * 0.35, w, h * 0.65, low, 1, 'down'); };
  const A = atlas(128, {
    body: { at: [0, 0, 128, 64], shine: [0, 0.6], paint(g, w, h) { plain(c('shell', '#ff951f'), c('shell', '#ee6c14'))(g, w, h); fade(g, 0, 0, w * 0.16, h, c('shell', '#f98a1c'), 1, 'left'); g.fillStyle = c('shell', '#c9530f'); g.fillRect(w * SEAM - 0.8, 0, 1.6, h); } },
    navy: { at: [0, 64, 32, 64], shine: [0, 0.35], paint: plain(c('navy', '#4159c8'), c('navy', '#3649b0')) },
    grip: { at: [32, 64, 32, 64], shine: [0, 0.12], paint: plain(c('navy'), c('navy', '#384cb2')) },
    fin: { at: [64, 64, 64, 64], shine: [0, 0.4], paint(g, w, h) {
      const P = FIN.map(([z, y]) => [(z - FINBOX[0]) / (FINBOX[1] - FINBOX[0]) * w, h - (y - FINBOX[2]) / (FINBOX[3] - FINBOX[2]) * h]);
      fill(g, w, h, c('glow')); g.lineJoin = 'round'; g.strokeStyle = c('glow', '#12a5e0'); g.lineWidth = 5; g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); g.stroke();
    } },
  });
  const P = partsOf(), own = (g, name) => { const u = g.attributes.uv; return A.uv(g, name, (x, y, z, nx, ny, nz, i) => [u.getX(i), u.getY(i)]); }, spot = (g, name, u, v) => A.uv(g, name, () => [u, v]);
  const shell = K.merge([own(P.body, 'body'), own(P.barrel, 'navy'), own(P.grip, 'grip'), spot(P.trigger, 'navy', 0.5, 0.8)]);
  const glow = K.merge([spot(P.bulb, 'fin', 0.5, 0.55), A.uv(P.fin, 'fin', (x, y, z) => [(z - FINBOX[0]) / (FINBOX[1] - FINBOX[0]), (y - FINBOX[2]) / (FINBOX[3] - FINBOX[2])])]);
  const ownGlass = () => glassMat(A, c('glow', '#0c8fd6'), c('glow', '#c4f8ff')), L = { shell, glow, bolt: spot(turn(BOLT, 10, 0), 'fin', 0.5, 0.55), mat: shellMat(A), glass: ownGlass(), ownGlass }; LOOKS.set(key, L); return L;
}
// the shared material, with richer colour in the shade: orange stays orange and navy stays blue
function shellMat(A) {
  const m = gearMat(A), base = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `{ vec3 sD = diffuseColor.rgb; float sL = dot(outgoingLight, vec3(0.333)), sK = smoothstep(0.85, 0.3, sL / max(0.05, dot(sD, vec3(0.333)))); outgoingLight = max(vec3(0.0), mix(vec3(sL), outgoingLight, 1.0 + sK * 0.1)) * (1.0 + sK * mix(0.4, 0.55, step(sD.r, sD.b))); outgoingLight *= mix(vec3(1.0), vec3(1.35, 1.05, 0.6), sK * smoothstep(0.2, 0.55, sD.g) * step(sD.b, sD.r)); }
    #include <opaque_fragment>`); base(s, r); };
  m.customProgramCacheKey = () => 'gear3ds-shell'; return m;
}
// the bulb and fin: their own colour at full strength whatever the sun does, a little deeper where they turn away. A shot brightens them
function glassMat(A, deep, hot, power = { value: 0 }) {
  const m = gearMat(A), base = m.onBeforeCompile, edge = { value: new THREE.Color(deep) }, lit = { value: new THREE.Color(hot) };
  m.onBeforeCompile = (s, r) => {
    s.uniforms.gDeep = edge; s.uniforms.gHot = lit; s.uniforms.gPower = power;
    s.fragmentShader = 'uniform vec3 gDeep; uniform vec3 gHot; uniform float gPower;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `{ float gE = 1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0); outgoingLight = mix(mix(diffuseColor.rgb, gHot, gPower * 0.8), gDeep, 0.8 * smoothstep(0.35, 1.0, gE)); }
    #include <opaque_fragment>`); base(s, r);
  };
  m.customProgramCacheKey = () => 'gear3ds-glass'; m.userData.power = power; return m;
}

export function weapon({ palette: picked } = {}) {
  const M = new K.Model('toy_blaster'), L = look(picked);
  M.add(L.shell, L.mat, null, { name: 'blasterShell' }); M.add(L.glow, L.glass, null, { name: 'blasterGlow' });
  M.look = L; M.socket('muzzle', null, MUZZLE); return M.root;
}
// The shot: a short dart of light, plain bright cyan, deeper at its edges. Origin in its middle, flies along +Z
const BOLT = [[-0.21, 0], [-0.1, 0.044], [0.0, 0.066], [0.08, 0.062], [0.145, 0.036], [0.175, 0]];
export function shot({ palette: picked } = {}) {
  const M = new K.Model('toyLaser'), L = look(picked); M.add(L.bolt, L.glass, null, { shadow: false, receive: false, name: 'shotBolt' }); return M.root;
}
// One plain round puff at the muzzle; k = 0..1 through its life
function puff(picked) {
  const c = colours(DESIGN, picked);
  const map = K.paint(64, 64, (g) => { for (const [r, k] of [[31, c('glow')], [20, '#eaffff']]) { g.fillStyle = k; g.beginPath(); g.arc(32, 32, r, 0, Math.PI * 2); g.fill(); } });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false })); s.visible = false; return s;
}
const openPuff = (s, k) => { s.visible = k >= 0 && k < 1; s.scale.setScalar(0.2 + 0.2 * Math.sqrt(Math.max(0, k))); s.material.opacity = 0.9 * (1 - k) ** 1.3; };

// ---------- motion: one shot every 1.2 s
const LOOP = 1.2, FIRE = 0.3;
function firing(t) {
  const u = ((t % LOOP) + LOOP) % LOOP - FIRE; return { age: u, kick: u < 0 ? 0 : sstep(0, 0.035, u) * (1 - sstep(0.06, 0.28, u)), puff: u / 0.18, charge: 0.5 * sstep(-0.2, 0, u) * (u < 0 ? 1 : 0) };
}
const fly = (s, at, age, speed) => { s.visible = age >= 0 && age < 0.55; if (s.visible) { s.position.copy(at); s.position.z += 0.08 + age * speed; s.scale.setScalar(sstep(-0.02, 0.05, age) * (1 - sstep(0.45, 0.55, age)) + 0.01); } };

// 0: in the field
const LEAN = -0.22, SHOW = 1.2;
function field(opts) {
  const M = new K.Model('gear_base_toy_blaster'), f = M.joint('float', null, [0, 0.72, 0]), w = weapon(opts);
  w.rotation.x = LEAN; w.scale.setScalar(SHOW); w.position.set(0, -0.12, -0.05).applyEuler(w.rotation); f.add(w); return M.root;
}
function animateField(g, t) { const f = g.userData.model.rest().float; f.position.y += 0.035 * Math.sin(t * 2.2); f.rotation.y = t * 1.1 - 0.7; }

// 1: held. His arm straight out, wrist turned so the thumb closes on the near side of the grip
const _q = new THREE.Quaternion(), _k = new THREE.Quaternion(), _e = new THREE.Euler(), DOWN = V3(0, -1, 0);
function held(opts) {
  const g = new THREE.Group(), pip = makePip(), w = weapon(opts), s = shot(opts), p = puff(opts?.palette), glow = w.getObjectByName('blasterGlow'); glow.material = w.userData.model.look.ownGlass(); pip.J.handR.add(w); g.add(pip.root, s, p); g.userData = { pip, w, s, p, power: glow.material.userData.power }; return g;
}
function animateHeld(g, t, { dt = 1 / 60 } = {}) {
  const { pip, w, s, p, power } = g.userData, F = firing(t), k = F.kick, R = pip.rig.J; pip.pose(t, 'stand', dt);
  // side on: the gun shoulder leads, the arm reaches out past his cheek, the head turns back to look down the barrel
  R.hips.rotation.y = -0.14; R.spine.rotation.set(0.05 - k * 0.07, -0.26, -0.07); R.head.rotation.set(-0.02 + k * 0.03, 0.36, 0.07); R.foreR.rotation.set(0, 0, 0);
  R.armL.rotation.set(0.25, 0, -0.5); R.foreL.rotation.set(-0.55, 0, 0);
  g.updateWorldMatrix(true, true); R.armR.parent.getWorldQuaternion(_q).invert().multiply(g.getWorldQuaternion(_k));
  R.armR.quaternion.setFromUnitVectors(DOWN, V3(1, -0.1 + k * 0.12, 0.26 - k * 0.1).normalize().applyQuaternion(_q)); R.handR.rotation.set(0, 0.1, 0); power.value = Math.max(F.kick, F.charge);
  // the blaster points where Pip faces, whatever the wrist does
  g.updateWorldMatrix(true, true); pip.J.handR.getWorldQuaternion(_q).invert(); g.getWorldQuaternion(w.quaternion).multiply(_k.setFromEuler(_e.set(-k * 0.16, 0, -0.14))).premultiply(_q); w.updateWorldMatrix(true, true);
  const at = g.worldToLocal(w.userData.model.J.muzzle.getWorldPosition(V3())); p.position.copy(at); p.position.z += 0.15; openPuff(p, F.puff); fly(s, at, F.age, 4.5);
}

const PIP_BOX = [{ type: 'capsule', size: [0.4, 2.0], note: "Pip's own hitbox, unchanged" }];
export default {
  id: 'gear_base_toy_blaster', label: 'Toy Blaster', family: 'Weapons', old: 'weapon_base_toy_blaster',
  blurb: 'A toy ray gun: a round orange body, a stepped navy barrel with one big disc, a navy grip, and a bright cyan fin and bulb.',
  build: field, anims: ['idle'], animate: animateField, palette,
  hitbox: [{ type: 'cylinder', size: [0.5, 1.4], sensor: true, note: 'walk into it to pick it up' }],
  views: [
    { label: 'In the field' },
    { label: 'Held', build: held, animate: animateHeld, anims: ['shoot'], hitbox: PIP_BOX },
  ],
  notes: `weapon() is the bare blaster: origin in the middle of the fist, shoots along +Z. Muzzle, also an empty node "muzzle": (${MUZZLE.join(', ')}). shot() is the projectile, flying along +Z. In the game it flies much faster than in this view. Mesh "blasterGlow" holds the bulb and fin; its material.userData.power.value, 0 to 1, brightens it for a shot (shared by every copy: give the held one model.look.ownGlass()).`,
};
