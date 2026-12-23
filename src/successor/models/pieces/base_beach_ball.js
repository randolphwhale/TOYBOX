// Beach Ball: six vinyl commas that chase each other round the ball. Three bright ones start fat at the valve and run out thin,
// three cream ones do the opposite. Every panel is its own puffed pillow, so the outline dips a little at each welded seam.
import * as K from '../kit.js';
import { makePip, PIP_SCALE } from '../pip.js';
const { THREE, V3, TAU, clamp, mix, sstep } = K;
export const R = 0.45; // the game's radius
const PINK = '#ff3f93', VIOLET = '#7a45ee', SKY = '#16a4f7', CREAM = '#fff3da', PLUG = '#ff3f93';
const lin = (c) => { const q = new THREE.Color(c); return [q.r, q.g, q.b]; };
const blend = (a, b, t) => a.map((x, i) => mix(x, b[i], t));

// ---------- the panels. th = angle from the valve pole, i = seam number, u = 0..1 across a panel
const SWIRL = 2.0, FAT = 0.34, CREAMY = 0.09, TOP = 0.15, SEAM = 0.902, ROWS = 20, COLS = 8;
const seamAt = (i, th) => i * TAU / 6 + SWIRL * (th / Math.PI - 0.5) + (i % 2 ? 1 : -1) * (FAT * Math.cos(th) + CREAMY * Math.sin(th));
const dirAt = (th, ph) => V3(Math.sin(th) * Math.sin(ph), Math.cos(th), Math.sin(th) * Math.cos(ph));
const pillow = (u) => Math.pow(1 - Math.pow(Math.abs(2 * u - 1), 2.5), 0.62);
const surf = (i, th, u) => {
  const a = seamAt(i, th), b = seamAt(i + 1, th), wide = (b - a) * Math.sin(th) * R; // metres across, here
  return dirAt(th, mix(a, b, u)).multiplyScalar(R * mix(SEAM, mix(SEAM, 1, sstep(0, 0.2, wide) * sstep(0.17, 0.62, Math.min(th, Math.PI - th))), pillow(u)));
};
const COLORS = [PINK, CREAM, SKY, CREAM, VIOLET, CREAM].map(lin);
const DEEP = ['#d3126a', '#f2b98e', '#0a6fd0', '#f2b98e', '#4a1fc0', '#f2b98e'].map(lin), PALE = ['#ff86bb', '#fffdf6', '#5fcbff', '#fffdf6', '#a07cff', '#fffdf6'].map(lin);

function panel(i, bend) {
  const P = [], C = [], I = [], w = COLS + 1;
  for (let j = 0; j <= ROWS; j++) for (let k = 0; k <= COLS; k++) {
    const e = k / COLS, u = mix(e, 0.5 - 0.5 * Math.cos(e * Math.PI), 0.55), th = mix(TOP, Math.PI - TOP, j / ROWS), p = bend(surf(i, th, u)); P.push(p.x, p.y, p.z);
    // paint: deep at the weld, a pale sheen down the middle; the cream lets its neighbours' colour glow through
    const wide = (seamAt(i + 1, th) - seamAt(i, th)) * Math.sin(th) * R, d = Math.min(u, 1 - u) * wide;
    let c = blend(DEEP[i], COLORS[i], sstep(-0.012, 0.045, d)); c = blend(c, PALE[i], 0.6 * sstep(0.05, 0.16, d) * Math.exp(-(((u - 0.42) / 0.2) ** 2)));
    if (i % 2) c = blend(c, COLORS[(i + (u > 0.5 ? 1 : 5)) % 6], 0.3 * (1 - sstep(0, 0.075, d)));
    C.push(...c); if (j < ROWS && k < COLS) { const a = j * w + k; if (k * 2 < COLS) I.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); else I.push(a, a + w, a + w + 1, a, a + w + 1, a + 1); }
  }
  return geo(P, C, I);
}
function geo(P, C, I) {
  const g = new THREE.BufferGeometry(), F = (x) => new THREE.Float32BufferAttribute(x, 3); g.setAttribute('position', F(P)); if (C) g.setAttribute('color', F(C)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(P.length / 3 * 2).fill(0), 2)); g.setIndex(I);
  g.computeVertexNormals(); return g;
}
// turned part on a pole: [radius, height from the centre of the ball, colour]
function turned(prof, seg, end, bend) {
  const P = [], C = [], I = [];
  prof.forEach(([r, y, c], j) => { for (let i = 0; i < seg; i++) { const a = i / seg * TAU * end, p = bend(V3(Math.sin(a) * r, y * end, Math.cos(a) * r)); P.push(p.x, p.y, p.z); C.push(...lin(c)); if (j < prof.length - 1) { const n = (i + 1) % seg, q = j * seg; I.push(q + i, q + n, q + seg + n, q + i, q + seg + n, q + seg + i); } } });
  const l = prof.at(-1), p = bend(V3(0, l[1] * end, 0)), b = (prof.length - 1) * seg; P.push(p.x, p.y, p.z); C.push(...lin(l[2])); for (let i = 0; i < seg; i++) I.push(b + i, b + (i + 1) % seg, P.length / 3 - 1);
  return geo(P, C, I);
}
function skin(bend = (v) => v) {
  const L = []; for (let i = 0; i < 6; i++) L.push(panel(i, bend));
  // valve pole: a cream patch, a soft collar and a fat little plug. Other pole: a round patch with a raised button
  L.push(turned([[0.1, 0.38, '#f2b98e'], [0.102, 0.399, '#ffe2bd'], [0.092, 0.409, CREAM], [0.056, 0.418, CREAM], [0.05, 0.415, '#f2b98e']], 18, 1, bend));
  L.push(turned([[0.048, 0.41, '#d3126a'], [0.051, 0.432, PLUG], [0.041, 0.446, '#ff6fae'], [0.02, 0.45, '#ff86bb']], 12, 1, bend));
  L.push(turned([[0.1, 0.38, '#4a1fc0'], [0.102, 0.399, '#6a35e0'], [0.092, 0.409, VIOLET], [0.054, 0.418, VIOLET], [0.047, 0.414, '#4a1fc0'], [0.043, 0.419, CREAM], [0.024, 0.425, CREAM]], 18, -1, bend));
  return K.merge(L);
}

// ---------- the three ways the skin can move, as morph targets on one mesh. waveA and waveB are the same ring of ripples a quarter
// turn apart, so driving them with cos and sin sends the ripple running up from the floor; puff blows the panels out past the seams
const TILT = [0.5, 0, 0.62], REST = new THREE.Quaternion().setFromEuler(new THREE.Euler(...TILT)), FLOOR = V3(0, -1, 0).applyQuaternion(REST.clone().invert());
const RINGS = 7;
const ripple = (f) => (v) => { const d = v.clone().normalize(), a = Math.acos(clamp(d.dot(FLOOR), -1, 1)); return v.addScaledVector(d, 0.026 * f(a * RINGS) * sstep(0.1, 0.7, a) * (1 - 0.5 * sstep(1.6, 3.1, a))); };
const puff = (v) => { const r = v.length(), k = (r / R - SEAM) / (1 - SEAM); return v.multiplyScalar(1 + mix(-0.035, 0.03, clamp(k, 0, 1))); };
let BASE = null;
function ballGeo() {
  if (BASE) return BASE; const g = skin(), diff = (o, n) => { const a = o.attributes[n].array, b = g.attributes[n].array; return new THREE.Float32BufferAttribute(a.map((x, i) => x - b[i]), 3); };
  const T = [skin(ripple(Math.cos)), skin(ripple(Math.sin)), skin(puff)]; g.morphAttributes.position = T.map((o) => diff(o, 'position')); g.morphAttributes.normal = T.map((o) => diff(o, 'normal')); g.morphTargetsRelative = true;
  // the box is only read by the gallery to frame the picture; it is small because the tilt grows it again. Culling uses the sphere
  g.boundingBox = new THREE.Box3(V3(-0.3, -0.3, -0.3), V3(0.3, 0.3, 0.3)); g.boundingSphere = new THREE.Sphere(V3(), R * 1.1); return BASE = g;
}
const vinyl = () => K.mat('#ffffff', { finish: 'gloss', spec: 0.6, sharp: 34, env: 0.13, rim: 0.3 });
// joints: move (gallery path) > squash (at the floor) > spin (the centre, what the game turns) > tilt (how it lies at rest)
export function ball(g = ballGeo()) {
  const M = new K.Model('beach_ball'); M.joint('move'); M.joint('squash', 'move'); M.joint('spin', 'squash', [0, R, 0]); M.joint('tilt', 'spin', [0, 0, 0], TILT);
  M.skinMesh = M.add(g, vinyl(), 'tilt', { name: 'skin' }); return M;
}
// amount 0..1, phase in radians, puffed -1..1
export function wobble(M, amount = 0, phase = 0, puffed = 0) { const f = M.skinMesh.morphTargetInfluences; if (f) { f[0] = amount * Math.cos(phase); f[1] = amount * Math.sin(phase); f[2] = puffed; } }

function animate(g, t, { anim = 'idle' } = {}) {
  const M = g.userData.model, J = M.rest();
  if (anim === 'bounce') { // slow and floaty, one full turn in the air
    const T = 1.05, u = (t / T) % 1, c = 0.19, H = 0.62; let y = 0, k, turn = 0;
    if (u < c) k = Math.sin(u / c * Math.PI) * 0.3; else { const f = (u - c) / (1 - c); y = 4 * f * (1 - f) * H; k = -0.1 * Math.exp(-f * 9) * sstep(0, 0.05, f) + 0.05 * Math.sin(f * 20) * Math.exp(-f * 5) * sstep(0, 0.1, f); turn = mix(f, K.ease(f), 0.35) * TAU; }
    J.move.position.y = y; K.squash(J.squash, k); J.spin.rotation.x = turn;
    const s = ((u - c * 0.35 + 1) % 1) * T; wobble(M, 1.05 * sstep(0, 0.06, s) * Math.exp(-s * 3.6), s * 21, 0.9 * Math.exp(-s * 5) * Math.cos(s * 20) * sstep(0, 0.05, s)); return;
  }
  if (anim === 'roll') { // round a circle: the turn is the distance travelled over the radius
    const path = 0.7, v = 1.9, d = v * t, a = d / path; J.move.position.set(-Math.cos(a) * path, 0, Math.sin(a) * path); J.move.rotation.y = a; J.spin.rotation.x = d / R; wobble(M, 0, 0, 0.12 * Math.sin(d / R * 2)); return;
  }
  const sway = K.wave(t, 0.22) * 0.13; J.move.position.x = -sway * R; J.spin.rotation.z = sway; K.squash(J.squash, 0.012 + K.wave(t, 0.44) * 0.012); wobble(M, 0, 0, K.wave(t, 0.44, 0.2) * 0.22);
}

// ---------- carried: held out in front against his tummy, a mitten sinking in on each side
const AT = V3(0, 0.665, 0.7), GRIP = V3(0.4, 0.72, 0.4); // ball centre, where the right mitten aims
const w0 = V3();
function buildCarried() {
  const g = new THREE.Group(), pip = makePip(); g.add(pip.root); pip.pose(0, 'carry', 9); arms(pip, 0); g.updateMatrixWorld(true);
  const q = REST.clone().invert(), hands = ['handL', 'handR'].map((k) => pip.J[k].getWorldPosition(V3()).sub(AT).applyQuaternion(q)), r = 0.108 * PIP_SCALE * 1.04;
  const tummy = V3(0, 0.6, 0).sub(AT).applyQuaternion(q), dent = (v) => { for (const [h, rr, soft] of [[hands[0], r, 0.07], [hands[1], r, 0.07], [tummy, 0.33, 0.05]]) { const away = v.clone().sub(h), d = away.length(), n = v.clone().normalize(); const x = rr + soft - d; if (x > 0) v.addScaledVector(n, -(x < soft * 2 ? x * x / (soft * 4) : x - soft)); } return v; };
  const M = ball(skin(dent)); M.root.position.copy(AT).y -= R; g.add(M.root); g.userData.pip = pip; g.userData.ball = M; return g;
}
function arms(pip, t) { pip.joints.head.rotation.x = -0.1 + Math.sin(t * 2.1) * 0.015; for (const [k, s] of [['L', -1], ['R', 1]]) pip.reach(k, w0.set(s * GRIP.x, GRIP.y, GRIP.z).applyMatrix4(pip.root.matrixWorld)); }
function animateCarried(g, t, { dt = 1 / 60 } = {}) { const { pip } = g.userData; pip.pose(t, 'carry', dt); pip.joints.hips.position.y = pip.D.hip; pip.joints.spine.rotation.set(0.0, 0, 0); g.updateMatrixWorld(true); arms(pip, t); }

const HIT = [{ type: 'sphere', size: [R], pos: [0, R, 0], bouncy: true, note: 'solid and very bouncy, the radius the game uses' }];
export default {
  id: 'base_beach_ball', label: 'Beach Ball', family: 'Props', old: 'base_beach_ball',
  blurb: 'A blow-up vinyl ball with six puffy swirling panels: pink, blue and violet commas with cream ones between. It has a valve and plug on one end and a round patch on the other, and it ripples when it lands.',
  build: () => ball().bake(), anims: ['idle', 'bounce', 'roll'], animate, hitbox: HIT,
  views: [
    { label: 'On the ground', build: () => ball().bake(), animate, anims: ['idle', 'bounce', 'roll'], ground: 'grass' },
    { label: 'Carried', build: buildCarried, animate: animateCarried, anims: ['carry'], hitbox: [{ type: 'capsule', size: [0.4, 2.0], note: "Pip's own hitbox, unchanged" }, { type: 'sphere', size: [R], pos: AT.toArray(), bouncy: true, note: 'the ball' }] },
  ],
  bounce: 'The ball squashes, its panels puff out past the seams, and rings of ripples run up from the floor.',
  notes: '`spin` (centre, y 0.45) is the node PhysProp rolls, as before; `tilt` inside it sets how the ball lies at rest; `squash` (at the floor) is for landings; `move` is only for the gallery. '
    + 'wobble(M, amount, phase, puffed) drives three morph targets on the mesh `skin`: two make a ring of ripples (raise the phase about 21 rad/s, fade the amount over 0.4 s), one blows the panels out past the seams. The ripples start from the side that is down at rest, so after a landing at another angle turn `spin` back to rest during the squash or use only puffed. '
    + 'Carried: the game holds props at a socket over his head (torso + 1.45 m), which his arms do not reach on this Pip, so the view shows a hug in front instead: ball centre [0, 0.665, 0.7] with pip.reach on both hands. The dents under the mittens are built into that copy. The old model had its white axle poking 0.47 m out of the top; that is gone.',
};
