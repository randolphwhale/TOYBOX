// Ping-Pong Ball: warm white celluloid with a soft glow. Round its middle run two orange comets, each chasing the other's tail: a plain
// ring would look still when the ball spins about it, the comets always show which way and how fast. A target mark sits on each pole
// and a fine moulding seam runs over the poles. Also: a short tapered motion trail, and (an extra) a pair of bats for scale.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { THREE, V3, TAU, clamp, mix, sstep } = K;
export const R = 0.12; // the game's radius
// the swoosh turns blue for backspin and grey for a flat ball, the colour code the table-tennis game already uses
export const SPIN = { top: '#ff7414', back: '#2f86ff', flat: '#97a1ba' };

const maps = {};
// the picture covers a quarter of the ball (half way round, middle to pole) and is used four times, so its edges stay crisp close up
const mapOf = (k) => maps[k] ??= (() => { const T = K.paint(128, 128, (g, w, h) => {
  const c = SPIN[k], X = (deg) => deg / 180 * w, Y = (lat) => h - lat / 90 * h, pts = (l) => l.map(([d, a]) => [X(d), Y(a)]);
  K.vgrad(g, w, h, [[0, '#fff0cf'], [0.45, '#fffaf0'], [1, '#fffdf8']]);
  // the seam: one great circle over both poles, the same width all the way, crossing the middle in the gap between the comets
  for (const [d, half, col] of [[1.1, 0.75, '#ffffff'], [0, 0.75, '#e3b27c']]) for (const x of [0, 180]) { const l = [], r = []; for (let a = -2; a <= 84; a += 2) { const s = 1 / Math.max(0.1, Math.cos(a * Math.PI / 180)); l.push([x + (d - half) * s, a]); r.push([x + (d + half) * s, a]); } K.poly(g, pts([...l, ...r.reverse()]), col); }
  // a comet: round head, long tail; a thin line of its own colour runs along beside it
  const x0 = 13, x1 = 169, HI = 23, lat = (t) => Math.sqrt(1 - Math.pow(1 - clamp(t / 0.15, 0, 1), 2)) * Math.pow(1 - t, 0.8) * HI;
  const body = [[x0, -4]]; for (let i = 0; i <= 80; i++) { const t = Math.pow(i / 80, 1.5); body.push([mix(x0, x1, t), lat(t)]); } body.push([x1, -4]);
  const q = g.createLinearGradient(X(x0), 0, X(x1), 0), pale = { top: '#ffb52e', back: '#62c4ff', flat: '#bcc4d8' }[k]; q.addColorStop(0, c); q.addColorStop(0.45, c); q.addColorStop(1, pale); K.poly(g, pts(body), q);
  // the mark on each pole: a dot in a ring
  g.fillStyle = '#fffaf0'; g.fillRect(0, 0, w, Y(65)); g.fillStyle = c; g.fillRect(0, Y(73), w, Y(68) - Y(73)); g.fillRect(0, 0, w, Y(81));
}); return T; })();
// 24 round, 12 rows: 528 triangles
function sphere() {
  const S = 24, N = 12, P = [], U = [], I = [], w = S + 1;
  for (let j = 0; j <= N; j++) for (let i = 0; i <= S; i++) { const a = j / N * Math.PI, b = i / S * TAU, pole = j === 0 || j === N; P.push(Math.sin(a) * Math.sin(b), Math.cos(a), Math.sin(a) * Math.cos(b)); U.push((i + (pole ? 0.5 : 0)) / S * 2, Math.abs(1 - 2 * j / N)); if (j < N && i < S) { const q = j * w + i; if (j) I.push(q, q + w, q + 1); if (j < N - 1) I.push(q + 1, q + w, q + w + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P.map((x) => x * R), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
}
// the trail: a round tail along -Z, 1 wide and 1 long. setTrail stretches it so that it leaves the ball along the ball's own curve, like the
// tail of a drop, whatever its length. 144 triangles
let fade = null;
function trailGeo() {
  const S = 16, N = 5, P = [], U = [], I = [], w = S + 1;
  for (let j = 0; j <= N; j++) { const t = j / N, r = Math.pow(1 - t, 1.12); for (let i = 0; i <= S; i++) { const a = i / S * TAU; P.push(Math.cos(a) * r, Math.sin(a) * r, -t); U.push(0.5, 1 - t); if (j < N && i < S) { const q = j * w + i; I.push(q, q + 1, q + w); if (j < N - 1) I.push(q + 1, q + w + 1, q + w); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
  const n = g.attributes.normal; if (n.getX(0) * P[0] + n.getY(0) * P[1] < 0) K.flip(g); return g;
}
// a soft warm halo that always faces the camera; the ball hides its middle, and it fades out below so the floor never cuts it
let haloMat = null;
const halo = () => { haloMat ??= new THREE.SpriteMaterial({ map: K.paint(64, 64, (g, w) => { const q = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); for (const [t, a] of [[0, 0.6], [0.68, 0.6], [0.78, 0.26], [0.89, 0.07], [1, 0]]) q.addColorStop(t, `rgba(255,240,190,${a})`); g.fillStyle = q; g.fillRect(0, 0, w, w); g.globalCompositeOperation = 'destination-in'; const f = g.createLinearGradient(0, w * 0.5, 0, w * 0.82); f.addColorStop(0, '#000'); f.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = f; g.fillRect(0, 0, w, w); }), transparent: true, depthWrite: false }); const s = new THREE.Sprite(haloMat); s.name = 'halo'; s.scale.setScalar(R * 2 / 0.7); return s; };
const fadeMap = () => fade ??= (() => { const t = K.paint(4, 32, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, 'rgba(255,246,222,0.15)'); q.addColorStop(0.14, 'rgba(255,244,214,0.95)'); q.addColorStop(0.3, 'rgba(255,232,176,0.9)'); q.addColorStop(0.6, 'rgba(255,186,80,0.62)'); q.addColorStop(1, 'rgba(255,140,40,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); }); return t; })();

// joints: move (path) > squash (centre) > spin (what the game turns); trail (also under squash, so it always fits the ball) points back along the flight
export function ball() {
  const M = new K.Model('pingpong_ball'); M.joint('move', null, [0, R, 0]); M.joint('squash', 'move'); M.joint('spin', 'squash'); M.joint('tilt', 'spin', [0, 0, 0], [0.35, -0.8, 0.5]); M.joint('trail', 'squash');
  M.ballMesh = M.add(sphere(), K.mat('#f4ece2', { finish: 'satin', map: mapOf('top'), glow: 0.1, spec: 0.9, sharp: 110, rim: 0.22, unique: true }), 'tilt', { name: 'ball' });
  const tail = K.glow('#ffffff', { map: fadeMap(), transparent: true, depthWrite: false }); tail.polygonOffset = true; tail.polygonOffsetFactor = 2; tail.polygonOffsetUnits = 8; // always loses to the ball
  M.add(trailGeo(), tail, 'trail', { name: 'trailMesh', receive: false }); M.J.trail.visible = false; M.J.squash.add(halo()); return M;
}
export function setSpinColor(M, k) { const m = M.ballMesh.material; m.map = m.emissiveMap = mapOf(k); }
// room = clear metres behind the ball, so the tail never pokes through what it just bounced off
// velocity in metres a second (in the space of the ball's parent) lays the trail out behind it and sets its length
const fwd = V3(0, 0, 1), vv = V3();
export function setTrail(M, x, y, z, room = 9) { vv.set(x, y, z); const s = vv.length(), L = clamp((s - 0.5) * 0.26, 0, Math.min(0.6, room)), T = M.J.trail; T.visible = L > R * 1.04; if (T.visible) { const z = R * R / L, w = Math.sqrt(R * R - z * z) * 0.965; T.quaternion.setFromUnitVectors(fwd, vv.divideScalar(s)); T.position.copy(vv).multiplyScalar(-z); T.scale.set(w, w, L - z); } }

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
  blurb: 'A softly glowing warm white ball with a fine moulded seam and two orange comets chasing each other round it, so you can read its spin, plus a short trail when it moves fast. Shown four times life size here; the next view has it at its real size.',
  build: () => ball().bake(), anims: ['idle', 'bounce'], animate: animateClose, hitbox: HIT,
  views: [
    { label: 'Close up', build: buildClose, animate: animateClose, anims: ['idle', 'bounce'], ground: 'grass', hitbox: [{ type: 'sphere', size: [R * VIEW], pos: [0, R * VIEW, 0], bouncy: true, note: '0.12 in the game; drawn 4 times bigger here, like the ball' }] },
    { label: 'With a bat', build: buildBat, animate: animateBat, anims: ['keep up'], hitbox: [{ type: 'capsule', size: [0.4, 2.0], note: "Pip's own hitbox, unchanged" }] },
  ],
  bounce: 'A quick small squash; it is gone in a few hundredths of a second.',
  notes: 'EXTRA, not part of the game piece: the bats in the second view are only a scale reference. weapon({ colors }) returns one (origin = grip, +Y up the handle, +Z the red side, blade centre [0, 0.375, 0]); the table-tennis game draws its own paddles today. '
    + 'Ball: `spin` (centre, y 0.12) is the node PhysProp rolls; `tilt` inside it only sets the resting angle. setTrail(M, vx, vy, vz, room) lays the trail behind the flight and hides it below about 0.7 m/s; it must be called each frame, nothing does so yet. '
    + 'setSpinColor(M, "top" | "back" | "flat") paints the comets orange, blue or grey, the code src/minigames/pingpong/mode.js already uses; that game draws its own ball (radius 0.055), so scale this one by 0.46 there. `move` and `squash` are for animation; squash is about the centre. 672 triangles with the trail, 528 without; `halo` is one camera-facing sprite.',
};
