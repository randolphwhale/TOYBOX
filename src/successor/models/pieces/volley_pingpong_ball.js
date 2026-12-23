// Ping-Pong Ball: warm white celluloid that glows a little, with one orange swoosh that starts fat and tapers to a point as it goes
// round. A plain ring would look still when the ball spins about it; the swoosh always shows which way and how fast. Also: a short
// tapered motion trail, and (an extra) a pair of bats for scale.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { THREE, V3, TAU, clamp, mix, sstep } = K;
export const R = 0.12; // the game's radius
// the swoosh turns blue for backspin and grey for a flat ball, the colour code the table-tennis game already uses
export const SPIN = { top: '#ff7414', back: '#2f86ff', flat: '#97a1ba' };

const maps = {};
const mapOf = (k) => maps[k] ??= K.paint(128, 64, (g, w, h) => {
  const c = SPIN[k]; K.vgrad(g, w, h, [[0, '#fff1d2'], [0.5, '#fffaf0'], [1, '#ffeac4']]);
  // the moulding seam: a fine line round the middle, seen where the swoosh has run out
  g.fillStyle = '#e9c691'; g.fillRect(0, h / 2 - 0.8, w, 1.6);
  const x0 = 7, x1 = w - 9, H = 11.5, edge = (s, grow) => { const o = []; for (let i = 0; i <= 40; i++) { const t = i / 40, x = mix(x0 - grow, x1 + grow, t), q = Math.sqrt(1 - Math.pow(1 - clamp(t / 0.16, 0, 1), 2)) * Math.pow(1 - t, 0.72) * H + grow * (t < 1 ? 1 : 0); o.push([x, h / 2 + s * q]); } return o; };
  const shape = (grow) => [...edge(-1, grow), ...edge(1, grow).reverse()];
  K.poly(g, shape(1.6), '#ffffff'); K.poly(g, shape(0), c);
  // a dot of the same colour on one pole, a ring on the other, so those sides are not blank
  g.fillStyle = c; g.fillRect(0, 0, w, 6.5); g.fillRect(0, h - 11, w, 3.5);
});
// 16 round, 7 rows: 192 triangles. The ends of the texture meet at the back of the fat end
function sphere() {
  const S = 16, N = 7, P = [], U = [], I = [], w = S + 1;
  for (let j = 0; j <= N; j++) for (let i = 0; i <= S; i++) { const a = j / N * Math.PI, b = i / S * TAU, pole = j === 0 || j === N; P.push(Math.sin(a) * Math.sin(b), Math.cos(a), Math.sin(a) * Math.cos(b)); U.push((i + (pole ? 0.5 : 0)) / S, 1 - j / N); if (j < N && i < S) { const q = j * w + i; if (j) I.push(q, q + w, q + 1); if (j < N - 1) I.push(q + 1, q + w, q + w + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P.map((x) => x * R), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
}
// the trail: a round tail along -Z, 1 long, fading from warm to nothing. 48 triangles
let fade = null;
function trailGeo() {
  const L = [[0.9, 0], [0.78, -0.34], [0.44, -0.7], [0.02, -1]], S = 8, P = [], U = [], I = [];
  L.forEach(([r, z], j) => { for (let i = 0; i <= S; i++) { const a = i / S * TAU; P.push(Math.cos(a) * r * R, Math.sin(a) * r * R, z); U.push(0.5, 1 - j / 3); if (j < 3 && i < S) { const q = j * (S + 1) + i, w = S + 1; I.push(q, q + w, q + 1, q + 1, q + w, q + w + 1); } } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
  const n = g.attributes.normal; if (n.getX(0) * P[0] + n.getY(0) * P[1] < 0) K.flip(g); return g;
}
const fadeMap = () => fade ??= (() => { const t = K.paint(4, 32, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, 'rgba(255,250,234,1)'); q.addColorStop(0.32, 'rgba(255,242,206,0.95)'); q.addColorStop(0.58, 'rgba(255,184,84,0.7)'); q.addColorStop(1, 'rgba(255,140,40,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); }); return t; })();

// joints: move (path) > squash (centre) > spin (what the game turns); trail points back along the flight
export function ball() {
  const M = new K.Model('pingpong_ball'); M.joint('move', null, [0, R, 0]); M.joint('squash', 'move'); M.joint('spin', 'squash'); M.joint('tilt', 'spin', [0, 0, 0], [0.35, -0.35, 0.5]); M.joint('trail', 'move');
  M.ballMesh = M.add(sphere(), K.mat('#ffffff', { finish: 'satin', map: mapOf('top'), glow: 0.2, spec: 0.3, sharp: 30, rim: 0.2, unique: true }), 'tilt', { name: 'ball' });
  const tail = K.glow('#ffffff', { map: fadeMap(), transparent: true, depthWrite: false }); tail.polygonOffset = true; tail.polygonOffsetFactor = 2; tail.polygonOffsetUnits = 8; // always loses to the ball
  M.add(trailGeo(), tail, 'trail', { name: 'trailMesh', receive: false }); M.J.trail.visible = false; return M;
}
export function setSpinColor(M, k) { const m = M.ballMesh.material; m.map = m.emissiveMap = mapOf(k); }
// room = clear metres behind the ball, so the tail never pokes through what it just bounced off
// velocity in metres a second (in the space of the ball's parent) lays the trail out behind it and sets its length
const fwd = V3(0, 0, 1), vv = V3();
export function setTrail(M, x, y, z, room = 9) { vv.set(x, y, z); const s = vv.length(), L = clamp((s - 0.5) * 0.26, 0, Math.min(0.6, room)), T = M.J.trail; T.visible = L > 0.05; if (T.visible) { T.quaternion.setFromUnitVectors(fwd, vv.divideScalar(s)); T.scale.set(1, 1, L); } }

// one bounce: height, speed and squash at time t. H = top of the hop, T = seconds, hit = share of T spent on the ground
const hopAt = (t, H, T, hit = 0.09) => { const u = ((t / T) % 1 + 1) % 1; if (u < hit) return { u, y: 0, v: 0, k: Math.sin(u / hit * Math.PI) * 0.2 }; const f = (u - hit) / (1 - hit); return { u, y: 4 * f * (1 - f) * H, v: 4 * (1 - 2 * f) * H / (T * (1 - hit)), k: -0.09 * Math.pow(Math.abs(1 - 2 * f), 3) * sstep(0, 0.06, f) * sstep(1, 0.94, f) }; };
function pose(M, b, spinBy) { const J = M.J; J.squash.scale.set(1 + b.k * 0.5, 1 - b.k, 1 + b.k * 0.5); J.squash.position.y = -b.k * R; J.spin.rotation.x = spinBy; }

const VIEW = 4; // the close-up is shown this much bigger than life
function buildClose() { const g = new THREE.Group(), M = ball(); M.root.scale.setScalar(VIEW); g.add(M.root); g.userData.ball = M; M.bake(); return g; }
function animateClose(g, t, { anim = 'idle' } = {}) {
  const M = g.userData.ball || g.userData.model, J = M.rest();
  if (anim === 'bounce') { // forward hops round a small circle, with topspin
    const T = 0.62, b = hopAt(t, 0.13, T), turns = Math.floor(t / T) + b.u, a = turns * 0.9, path = 0.15, side = 0.9 / T * path; J.move.position.set(-Math.cos(a) * path, R + b.y, Math.sin(a) * path); J.move.rotation.y = a; pose(M, b, turns * TAU * 0.75); setTrail(M, 0, b.v * 1.6, side * 1.6, b.v > 0 ? b.y + R * 0.9 : 9); return;
  }
  const s = K.wave(t, 0.2) * 0.5; J.spin.rotation.z = -s; J.move.position.x = s * R; setTrail(M, 0, 0, 0); // rolls a little way and back
}

// ---------- EXTRA: the bat. Origin = grip, +Y = up the handle, +Z = the red side
export function weapon({ colors = ['#f0343f', '#2b3f9e'] } = {}) {
  const M = new K.Model('bat'), wood = K.mat('#ffffff', { finish: 'satin' }), rub = (c) => K.mat(c, { finish: 'rubber', rim: 0.16, spec: 0.12 });
  // the blade: a full round head, a touch wider than tall, running down into shoulders at the handle
  const CY = 0.375, rx = 0.232, ry = 0.225, out = []; for (let i = 0; i < 20; i++) { const a = mix(-Math.PI * 0.4, Math.PI * 1.4, i / 19); out.push([Math.cos(a) * rx, CY + Math.sin(a) * ry]); } out.push([-0.05, 0.12], [0.05, 0.12]);
  const blade = K.extrude(out, 0.062, { bevel: 0.02, bevelSeg: 2 }); M.add(K.tint(blade, (x, y) => (y < 0.2 ? '#c98440' : '#e9b06a')), wood);
  // rubber: the same round, cut straight across above the shoulders
  const face = []; const r2 = 0.018, cut = -0.62; const a0 = Math.asin(cut), a1 = Math.PI - a0; for (let i = 0; i <= 18; i++) { const a = mix(a0, a1, i / 18); face.push([Math.cos(a) * (rx - r2), CY + Math.sin(a) * (ry - r2)]); }
  for (const [s, c] of [[1, colors[0]], [-1, colors[1]]]) M.add(K.shadeBelow(K.extrude(face, 0.03, { bevel: 0.011, bevelSeg: 2 }), 0.2, 0.36, 0.8), rub(c), null, { p: [0, 0, s * 0.031] });
  // handle: swells at the end, one bright wrap
  const grip = K.loft([[-0.165, 0.03, 0.026, 0, 2.6], [-0.158, 0.05, 0.043, 0, 2.6], [-0.13, 0.057, 0.048, 0, 2.6], [-0.05, 0.045, 0.041, 0, 2.6], [0.06, 0.044, 0.041, 0, 2.6], [0.15, 0.05, 0.042, 0, 2.6], [0.185, 0.04, 0.036, 0, 2.6]], { seg: 12, rings: 9 });
  M.add(K.tint(grip, (x, y) => (y > 0.165 ? '#d08a45' : '#1fb5a4')), wood);
  return M.bake();
}

// ---------- 1: Pip keeps the ball up on a red bat; a second bat lies in the grass
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), hp = V3(), T1 = 0.8;
function buildBat() {
  const g = new THREE.Group(), pip = makePip(), bat = weapon(), other = weapon({ colors: ['#2b3f9e', '#f0343f'] }), M = ball(); g.add(pip.root); pip.J.handR.add(bat); g.add(other, M.root);
  other.position.set(0.72, 0.049, -0.12); other.rotation.set(-Math.PI / 2, -1.9, 0, 'YXZ'); const turn = new THREE.Group(); turn.add(g); g.rotation.y = -0.6; Object.assign(turn.userData, { inner: g, pip, bat, ball: M }); return turn;
}
function animateBat(turned, t, { dt = 1 / 60 } = {}) {
  const { inner: g, pip, bat, ball: M } = turned.userData, J = M.rest(), b = hopAt(t, 0.6, T1, 0.12), hit = b.u < 0.5 ? b.u : b.u - 1, lift = 0.05 * Math.exp(-(((hit - 0.06) / 0.09) ** 2)) - 0.02 * Math.exp(-(((hit + 0.12) / 0.08) ** 2));
  pip.pose(t, 'hold', dt); pip.joints.head.rotation.set(0.05 - b.y * 0.35, 0.28, 0); pip.joints.armR.rotation.set(-0.95 - lift * 2.6, 0, 0.32); pip.joints.foreR.rotation.set(-0.4, 0, 0); g.updateMatrixWorld(true);
  // the blade lies flat in front of him, red side up, whatever the hand does
  qa.setFromRotationMatrix(BASIS); g.getWorldQuaternion(qb); qa.premultiply(qb); pip.J.handR.getWorldQuaternion(qb).invert(); bat.quaternion.copy(qb.multiply(qa)); g.updateMatrixWorld(true);
  hp.set(0, 0.375, 0.047); bat.localToWorld(hp); g.worldToLocal(hp); J.move.position.set(hp.x, hp.y + R + b.y, hp.z); pose(M, b, (Math.floor(t / T1) + b.u) * TAU); setTrail(M, 0, b.v, 0, b.v > 0 ? b.y + R * 0.9 : 9);
}
// bat +Y (blade) points forward and a little out, bat +Z (red) points up
const BASIS = (() => { const y = V3(0.2, 0.03, 1).normalize(), z = V3(0, 1, 0).addScaledVector(y, -y.y).normalize(), x = y.clone().cross(z); return new THREE.Matrix4().makeBasis(x, y, z); })();

const HIT = [{ type: 'sphere', size: [R], pos: [0, R, 0], bouncy: true, note: 'solid and very bouncy, the radius the game uses' }];
export default {
  id: 'volley_pingpong_ball', label: 'Ping-Pong Ball', family: 'Props', old: 'volley_pingpong_ball',
  blurb: 'A softly glowing warm white ball with a moulded seam and one orange swoosh, so you can read its spin, plus a short trail when it moves fast. Shown four times life size here; the next view has it at its real size.',
  build: () => ball().bake(), anims: ['idle', 'bounce'], animate: animateClose, hitbox: HIT,
  views: [
    { label: 'Close up', build: buildClose, animate: animateClose, anims: ['idle', 'bounce'], ground: 'grass', hitbox: [{ type: 'sphere', size: [R * VIEW], pos: [0, R * VIEW, 0], bouncy: true, note: '0.12 in the game; drawn 4 times bigger here, like the ball' }] },
    { label: 'With a bat', build: buildBat, animate: animateBat, anims: ['keep up'], hitbox: [{ type: 'capsule', size: [0.4, 2.0], note: "Pip's own hitbox, unchanged" }] },
  ],
  bounce: 'A quick small squash; it is gone in a few hundredths of a second.',
  notes: 'EXTRA, not part of the game piece: the bats in the second view are only a scale reference. weapon({ colors }) returns one (origin = grip, +Y up the handle, +Z the red side, blade centre [0, 0.375, 0]); the table-tennis game draws its own paddles today. '
    + 'Ball: `spin` (centre, y 0.12) is the node PhysProp rolls; `tilt` inside it only sets the resting angle. setTrail(M, vx, vy, vz, room) lays the trail behind the flight and hides it below about 0.7 m/s; it must be called each frame, nothing does so yet. '
    + 'setSpinColor(M, "top" | "back" | "flat") paints the swoosh orange, blue or grey, the code src/minigames/pingpong/mode.js already uses; that game draws its own ball (radius 0.055), so scale this one by 0.46 there. `move` and `squash` are for animation; squash is about the centre. 240 triangles with the trail, 192 without.',
};
