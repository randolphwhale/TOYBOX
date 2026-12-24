// Zoom Boots: a chubby red boot, a thick white sole, a yellow top and a yellow lightning bolt on both sides, as in Build 42.
// Modelled in the space of Lad's foot joint (1 unit = 1.25 m on him): y = 0 is the ankle, y = -0.115 the ground, +Z the toe, +X outside.
import * as K from '../kit.js';
import { makeLad } from '../lad.js';
const { V3, THREE, sstep, mix, clamp, TAU } = K;
const WHITE = '#fff6e4', YELLOW = '#ffc928', INSIDE = '#8c1c30', SEG = 12, GROUND = -0.115;

// one small painted map: red leather with the bolt in the middle; the corner is plain white for the parts coloured by vertex
let tex; const map = () => (tex ??= K.paint(128, 128, (g, w) => {
  g.fillStyle = '#ec3038'; g.fillRect(0, 0, w, w);
  K.blob(g, 50, 40, 70, '#ff5a4c', 0.28); K.blob(g, 60, 124, 60, '#b4152c', 0.3);
  const B = [[0.12, 1], [0.66, 1], [0.3, 0.22], [0.74, 0.22], [-0.5, -1], [-0.1, -0.12], [-0.62, -0.12]].map(([x, y]) => [64 + x * 32, 64 - y * 40]);
  g.lineJoin = 'round'; K.poly(g, B, '#ffcf2e'); g.strokeStyle = '#ffcf2e'; g.lineWidth = 5; g.stroke();
  g.fillStyle = '#ffffff'; g.fillRect(104, 0, 24, 24);
}));

// rows: y, heel, toe, inner half width, outer half width, squareness
const at = ([y, z0, z1, wi, wo, e], u) => {
  const a = u * TAU, s = Math.sin(a), c = -Math.cos(a), r = Math.pow(Math.pow(Math.abs(s), e) + Math.pow(Math.abs(c), e), -1 / e);
  return V3(s * r * (s > 0 ? wo : wi), y + 0.014 * sstep(0.1, 0.26, z1 > 0.2 ? c * z1 : 0), (z0 + z1) / 2 + c * r * (z1 - z0) / 2);
};
const SOLE = [[GROUND, -0.139, 0.248, 0.11, 0.142, 2.5], [-0.076, -0.156, 0.272, 0.123, 0.158, 2.4], [-0.028, -0.126, 0.23, 0.102, 0.129, 2.4]];
const FOOT = [[-0.045, -0.132, 0.24, 0.107, 0.135, 2.35], [0.016, -0.136, 0.234, 0.111, 0.139, 2.2], [0.064, -0.126, 0.176, 0.106, 0.124, 2.1]];
// the inside of the pickup: a dark cone that faces inward, from the rim down to one point
function cone(rim) {
  const p = [0, 0, 0], idx = [], g = new THREE.BufferGeometry(); for (let i = 0; i < SEG; i++) { p.push(...at(rim, i / SEG).toArray()); idx.push(0, i + 1, (i + 1) % SEG + 1); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.length / 3 * 2), 2)); g.setIndex(idx); g.computeVertexNormals();
  return g.attributes.normal.getY(0) < 0 ? (K.flip(g).computeVertexNormals(), g) : g;
}
// tall: the pickup, with a long leg and an open top. Otherwise the worn boot, closed against his leg
function boot(tall) {
  const top = tall ? 0.215 : 0.09, r = tall ? 0.118 : 0.112, h = tall ? 0.04 : 0.036, cx = tall ? 0 : 0.01, parts = [];
  const skin = (T, o) => K.skinGrid(SEG, T.length - 1, (u, v) => at(T[Math.round(v * (T.length - 1))], u), o);
  const plain = (g, hex, fn = () => 1) => { const c = new THREE.Color(hex), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.92, 0.92); parts.push(K.tint(g, (...q) => { const k = fn(...q); return [c.r * mix(1, k, 0.7), c.g * k, c.b * k]; })); };
  const ring = (y, q) => [y, -q, q, q - cx, q + cx, 2];
  plain(skin(SOLE, { capA: true }), WHITE, (x, y) => mix(0.72, 1, sstep(GROUND, -0.085, y)));
  const up = skin([...FOOT.slice(0, 2), tall ? FOOT[2] : [0.054, -0.124, 0.152, 0.106, 0.124, 2.1], ...(tall ? [[0.11, -0.118, 0.124, 0.107, 0.113, 2]] : []), ring(top, r * 0.95)]);
  const [cz, cy, s] = tall ? [-0.004, 0.072, 0.31] : [-0.045, 0.012, 0.18], P = up.attributes.position, uv = up.attributes.uv;
  for (let i = 0; i < P.count; i++) uv.setXY(i, clamp(0.5 + (P.getZ(i) - cz) / s, 0.02, 0.78), clamp(0.5 + (P.getY(i) - cy) / s, 0.02, 0.98));
  parts.push(K.tint(up, (x, y) => mix(0.8, 1, sstep(-0.05, 0, y))));
  const lip = tall ? r * 0.86 : 0.082;
  plain(skin([ring(top - h, r * 0.95), ring(top - h * 0.62, r + 0.02), ring(top + h * 0.55, r + 0.02), ring(top + h, lip)]), YELLOW, (x, y) => mix(0.88, 1, sstep(top - h, top, y)));
  if (tall) plain(cone(ring(top + h, lip)), INSIDE, (x, y) => mix(0.35, 1, sstep(0, top, y)));
  return K.merge(parts);
}
const bootMat = () => K.mat('#ffffff', { finish: 'satin', spec: 0.09, vertexColors: true, map: map() });

// ---------- the pickup
const PICK = 1.6, FLOAT = 0.24;
function buildPickup() {
  const M = new K.Model('pu_boots'), R = boot(true), pair = [R, K.mirrorX(R)].map((g, i) => K.place(g, { p: [i ? -0.225 : 0.225, -GROUND * PICK, -0.06 * PICK], s: PICK }));
  M.joint('spin', null, [0, FLOAT, 0]); M.add(K.merge(pair), bootMat(), 'spin', { name: 'boots' }); return M.bake();
}
function animatePickup(g, t) { const J = g.userData.model.rest(); J.spin.position.y = FLOAT + Math.sin(t * 2.4) * 0.05; J.spin.rotation.y = 0.35 + t * 1.8; }

// ---------- worn by Lad: hides his own boots and adds one skinned mesh for the pair. Call before the first pose()
export function wearBoots(lad) {
  const J = lad.rig.J, D = lad.D, bones = [], geo = [];
  for (const [k, s] of [['L', -1], ['R', 1]]) {
    for (const c of J['foot' + k].children) if (c.isMesh) c.visible = false;
    let g = boot(false); if (s < 0) g = K.mirrorX(g); const P = g.attributes.position, si = [], sw = [], b = bones.length; bones.push(J['foot' + k], J['shin' + k]);
    for (let i = 0; i < P.count; i++) { const q = 0.55 * sstep(-0.01, 0.06, P.getY(i)); si.push(b, b + 1, 0, 0); sw.push(1 - q, q, 0, 0); } // the top follows his leg half way
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); geo.push(g.translate(s * D.hipX, D.ankle, 0));
  }
  const m = new THREE.SkinnedMesh(K.merge(geo), bootMat()); m.name = 'zoomBoots'; m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
  lad.rig.root.add(m); lad.root.updateMatrixWorld(true); m.bind(new THREE.Skeleton(bones), m.matrixWorld); return m;
}
// lifts him by whatever a sole would sink into the floor
const RIM = [0, 1].flatMap((j) => Array.from({ length: SEG }, (_, i) => at(SOLE[j], i / SEG))), tmp = V3();
function keepUp(lad) {
  lad.root.position.y = 0; lad.root.updateMatrixWorld(true); let low = 0;
  for (const k of ['L', 'R']) for (const q of RIM) low = Math.min(low, tmp.set(k === 'L' ? -q.x : q.x, q.y, q.z).applyMatrix4(lad.rig.J['foot' + k].matrixWorld).y);
  lad.root.position.y = -low;
}
const RUN = 17;
// one plain soft puff of dust, thrown up behind him at each step, left and right in turn
function puffs(root) {
  const m = new THREE.Mesh(K.merge([[0, 0, 0, 0.19], [0.13, -0.04, -0.09, 0.12]].map(([x, y, z, r]) => new THREE.SphereGeometry(r, 7, 4).translate(x, y, z))), K.mat('#fff4dc', { finish: 'cloth', glow: 0.55, opacity: 0.85 })); m.name = 'puff'; root.add(m);
  return (t) => { const n = t * RUN / Math.PI + 0.35, i = Math.floor(n), a = n - i, k = Math.sin(Math.PI * Math.pow(a * 0.97 + 0.03, 0.55)); m.position.set((i % 2 ? 1 : -1) * 0.16, 0.1 * k + a * 0.06, -0.6 - a * 0.4); m.rotation.y = i * 2; m.scale.set(k, k * 0.85, k).addScalar(0.01); };
}
function buildWorn(run) {
  const lad = makeLad(), g = new THREE.Group(); wearBoots(lad); g.add(lad.root); g.userData.lad = lad; if (run) { lad.rig.F.runSpeed = RUN; g.userData.puffs = puffs(g); } return g;
}
const LAD_BOX = [{ type: 'capsule', size: [0.4, 2.0], note: "Lad's own hitbox, unchanged" }];

export default {
  id: 'pu_boots', label: 'Zoom Boots', family: 'Powers', old: 'pu_boots',
  blurb: 'Chubby red boots with a thick white sole, a yellow top and a lightning bolt on the sides.',
  build: buildPickup, anims: ['idle'], animate: animatePickup,
  hitbox: [{ type: 'cylinder', size: [0.55, 1.2], sensor: true, note: 'collect sensor, the same as now' }],
  views: [
    { label: 'In the field' },
    { label: 'Worn, standing', build: () => buildWorn(false), animate: (g, t, { dt }) => { g.userData.lad.pose(t, 'stand', dt); keepUp(g.userData.lad); }, anims: ['stand'], hitbox: LAD_BOX },
    { label: 'Worn, running', build: () => buildWorn(true), animate: (g, t, { dt }) => { const p = g.userData.lad; p.pose(t, 'run', dt); keepUp(p); g.userData.puffs(t); }, anims: ['run'], hitbox: LAD_BOX },
  ],
  notes: 'Joint "spin" is the game\'s spin node. There is no "halo" node any more (the lookup already allows for that). '
    + 'Worn: wearBoots(lad) hides the meshes on footL and footR and adds one skinned mesh, "zoomBoots", on the foot and shin joints. '
    + 'The run view lifts Lad a few centimetres (keepUp) so the thicker soles never sink in; the game needs the same. The puffs replace the "fire" particles: one per step, on the ground, at zoom speed only.',
};
