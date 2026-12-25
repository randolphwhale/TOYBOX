// Ping-Pong Ball: a plain smooth warm white ball with one soft highlight and a faint seam round it. One mesh, one draw call.
import * as K from '../kit.js';
import { makeLad } from '../lad.js';
const { THREE, V3, TAU, mix, sstep } = K;
export const R = 0.12; // the game's radius

let GEO = null, MAT = null;
function ballGeo() { // 180 even triangles. The picture is laid on by height, so the seam is a true circle
  const g = K.weld(new THREE.IcosahedronGeometry(R, 2).deleteAttribute('uv').deleteAttribute('normal')), p = g.attributes.position, n = [], uv = [];
  for (let i = 0; i < p.count; i++) { n.push(p.getX(i) / R, p.getY(i) / R, p.getZ(i) / R); uv.push(0.5, 0.5 + p.getY(i) / R / 2); }
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return K.place(g, { r: [0.5, 0, 0.45] });
}
const shell = () => MAT ??= K.mat('#ffffff', { finish: 'rubber', spec: 0.4, sharp: 26, env: 0.04, rim: 0.08, emissive: '#c09060', glow: 0.18, map: K.paint(4, 128, (g, w, h) => { g.fillStyle = '#fff2dc'; g.fillRect(0, 0, w, h); g.fillStyle = '#ecd2ac'; g.fillRect(0, h / 2 - 1.5, w, 3); }) });

// joints: move (path) > squash (centre) > spin (what the game turns)
export function ball() {
  const M = new K.Model('pingpong_ball'); M.joint('move', null, [0, R, 0]); M.joint('squash', 'move'); M.joint('spin', 'squash');
  M.add(GEO ??= ballGeo(), shell(), 'spin', { name: 'ball' }); return M;
}
const build = () => ball().bake();

// one bounce: H = top of the hop, T = seconds, hit = share of T spent on the ground. Returns the phase, height and squash
const hopAt = (t, H, T, hit) => { const u = ((t / T) % 1 + 1) % 1; if (u < hit) return { u, y: 0, k: Math.sin(u / hit * Math.PI) * 0.2 }; const f = (u - hit) / (1 - hit); return { u, y: 4 * f * (1 - f) * H, k: -0.09 * Math.pow(Math.abs(1 - 2 * f), 3) * sstep(0, 0.06, f) * sstep(1, 0.94, f) }; };
const press = (J, k) => { K.squash(J.squash, k); J.squash.position.y = -k * R; };
function animate(g, t, { anim = 'idle' } = {}) {
  const J = g.userData.model.rest();
  if (anim === 'bounce') { const b = hopAt(t, 0.42, 0.62, 0.09); J.move.position.y += b.y; press(J, b.k); J.spin.rotation.x = b.u * TAU; return; }
  const s = K.wave(t, 0.2) * 0.5; J.spin.rotation.z = -s; J.move.position.x = s * R; // rolls a little way and back
}

// ---------- the bat, only to show the ball in use. Origin = grip, +Y = up the handle, +Z = the side that hits
const BLADE_Y = 0.4, BLADE_R = 0.215, THICK = 0.026;
function bladeGeo() { // a round red paddle with a soft rim
  const S = 18, prof = [[BLADE_R - 0.02, THICK, 0.4], [BLADE_R, 0.009, 2.5]], p = [], n = [], idx = [], rings = [];
  const ring = (r, z, out, s) => { const o = p.length / 3; for (let i = 0; i < S; i++) { const a = (i + 0.5) / S * TAU, x = Math.sin(a), y = Math.cos(a), l = Math.hypot(out, 1); p.push(x * r, BLADE_Y + y * r * 1.04, z * s); n.push(x * out / l, y * out / l, s / l); } return o; };
  for (const [r, z, o] of prof) rings.push(ring(r, z, o, 1)); for (const [r, z, o] of [...prof].reverse()) rings.push(ring(r, z, o, -1));
  const mid = [1, -1].map((s) => { p.push(0, BLADE_Y, THICK * s); n.push(0, 0, s); return p.length / 3 - 1; });
  for (let i = 0; i < S; i++) { const j = (i + 1) % S; idx.push(mid[0], rings[0] + j, rings[0] + i, mid[1], rings[3] + i, rings[3] + j); for (let q = 0; q < 3; q++) { const a = rings[q], b = rings[q + 1]; idx.push(a + i, a + j, b + i, b + i, a + j, b + j); } }
  const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(p, 3)); g.setAttribute('normal', new F(n, 3)); g.setIndex(idx); return g;
}
export function bat() {
  const M = new K.Model('bat');
  M.add(bladeGeo(), K.mat('#e8433c', { finish: 'rubber', emissive: '#a02020', glow: 0.12 }));
  M.add(K.loft([[-0.15, 0.036, 0.034], [-0.13, 0.054, 0.046], [-0.02, 0.043, 0.04], [0.12, 0.045, 0.036], [0.24, 0.085, 0.022]], { seg: 8, rings: 5 }), K.mat('#d9a05a', { finish: 'matte', emissive: '#a06030', glow: 0.12 }));
  return M.bake();
}

// ---------- 1: Lad keeps the ball up on a bat
const T1 = 0.8, HIT_T = 0.12, qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), hp = V3();
const FLAT = (() => { const y = V3(1, 0.03, 0.35).normalize(), z = V3(0, 1, 0).addScaledVector(y, -y.y).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z)); })(); // blade out to his side, hitting side up
function buildBat() { const g = new THREE.Group(), lad = makeLad(), b = bat(), B = build(); g.add(lad.root, B); lad.J.handR.add(b); Object.assign(g.userData, { lad, bat: b, ball: B }); return g; }
function animateBat(g, t, { dt = 1 / 60 } = {}) {
  const { lad, bat: w, ball: B } = g.userData, J = B.userData.model.rest(), b = hopAt(t, 0.5, T1, HIT_T), h = b.u < 0.5 ? b.u : b.u - 1, lift = 0.05 * Math.exp(-(((h - 0.06) / 0.09) ** 2)) - 0.02 * Math.exp(-(((h + 0.12) / 0.08) ** 2));
  lad.pose(t, 'hold', dt); lad.joints.head.rotation.set(0.12 - b.y * 0.35, 0.62, 0); lad.joints.armR.rotation.set(-0.7 - lift * 2.6, 0, 0.6); lad.joints.foreR.rotation.set(-0.4, 0, 0); g.updateMatrixWorld(true);
  g.getWorldQuaternion(qa).multiply(FLAT); w.quaternion.copy(lad.J.handR.getWorldQuaternion(qb).invert().multiply(qa)); g.updateMatrixWorld(true); // the blade stays level whatever the hand does
  g.worldToLocal(w.localToWorld(hp.set(0, BLADE_Y, THICK))); J.move.position.set(hp.x, hp.y + R + b.y, hp.z); press(J, b.k); J.spin.rotation.x = b.u * TAU;
}

const HIT = [{ type: 'sphere', size: [R], pos: [0, R, 0], bouncy: true, note: 'solid and very bouncy, the radius the game uses' }];
export default {
  id: 'volley_pingpong_ball', label: 'Ping-Pong Ball', family: 'Props', old: 'volley_pingpong_ball',
  blurb: 'A small, smooth, warm white ball with one faint seam.',
  build, anims: ['idle', 'bounce'], animate, hitbox: HIT,
  views: [
    { label: 'On the ground', build, animate, anims: ['idle', 'bounce'], ground: 'grass' },
    { label: 'With a bat', build: buildBat, animate: animateBat, anims: ['keep up'], hitbox: [{ type: 'capsule', size: [0.4, 2.0], note: "Lad's own hitbox, unchanged" }] },
  ],
  bounce: 'A quick small squash.',
  notes: '`spin` (centre, y 0.12) is the node the game rolls; the resting angle is built into the mesh; `squash` works about the centre. The bat is only there to show the ball in use: the table-tennis game draws its own paddles and its own ball (radius 0.055, so scale this one by 0.46 there).',
};
