// Zoomstrut: a dark egg with a very long neck, on two long legs. Second round, plain (dev/remodel/DETAIL.md): body, neck and head, face, beak,
// tuft, wings, legs, feet. Everything is weighted to one skeleton, so the bird is two draw calls: the skin and the painted eyes.
import * as K from '../kit.js';
import { makeLad } from '../lad.js';
const { V3, TAU, clamp, mix, sstep, THREE } = K;
const DARK = '#3b3650', PALE = '#ffd0ae', ORANGE = '#ff962c', PINK = '#ff5fa2', INK = '#231a30';

// the eyes are one picture: big, round and a little surprised, as on the old model
const faces = {};
const face = (mode) => faces[mode] ||= K.sticker(128, (g) => {
  for (const s of [-1, 1]) {
    if (mode === 'shut') K.line(g, [[s * 0.3, 0.12], [s * 0.56, -0.12, s * 0.82, 0.12]], INK, 0.12);
    else { const k = mode === 'wide' ? 1.12 : 1; K.oval(g, s * 0.56, 0.08, 0.4 * k, 0.54 * k, '#ffffff'); K.oval(g, s * 0.5, 0.04, 0.23, 0.33, INK); K.oval(g, s * 0.5 + 0.08, 0.18, 0.08, 0.11, '#ffffff'); }
  }
}, 1.3);

const HIPY = 1.22, HIPX = 0.21, HIP = [HIPY, -0.02], KNEE = [0.66, -0.17], ANK = [0.12, 0]; // [y, z]
const NK = [[1.5, 0.3], [1.86, 0.52], [2.16, 0.67], [2.48, 0.74]]; // neck0, neck1, neck2, head
const JOINTS = ['body', 'neck0', 'neck1', 'neck2', 'head', 'tuft', 'wingL', 'wingR', 'legL', 'legR', 'shinL', 'shinR', 'footL', 'footR'];
const alongZ = (S, o) => K.place(K.loft(S.map(([z, rx, ry, y]) => [z, rx, ry, -y]), o), { r: [Math.PI / 2, 0, 0] }); // rings from back to front: [z, half width, half height, y]
const cache = {};
function shapes() {
  if (cache.skin) return cache;
  const list = [], put = (g, w, c) => { // one colour, or (v) => colour with a crisp edge between triangles
    if (typeof c === 'function') { g = g.toNonIndexed(); const uv = g.attributes.uv, a = []; for (let i = 0; i < uv.count; i += 3) { const q = new THREE.Color(c((uv.getY(i) + uv.getY(i + 1) + uv.getY(i + 2)) / 3)); for (let j = 0; j < 3; j++) a.push(q.r, q.g, q.b); } g.setAttribute('color', new THREE.Float32BufferAttribute(a, 3)); }
    else if (c) K.tint(g, () => c);
    const p = g.attributes.position, si = [], sw = []; for (let i = 0; i < p.count; i++) { const W = typeof w === 'string' ? [[w, 1]] : w(p.getY(i)); for (let k = 0; k < 4; k++) { si.push(W[k] ? JOINTS.indexOf(W[k][0]) : 0); sw.push(W[k] ? W[k][1] : 0); } }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); list.push(g); return g;
  };
  // the egg: plump in front, drawn up into a blunt tail, with a dip in the back to sit in
  const egg = alongZ([[-0.84, 0.05, 0.05, 1.67], [-0.76, 0.19, 0.16, 1.63], [-0.52, 0.36, 0.32, 1.51], [-0.2, 0.46, 0.42, 1.43], [0.12, 0.49, 0.45, 1.41], [0.42, 0.4, 0.37, 1.43], [0.58, 0.22, 0.21, 1.46], [0.63, 0.06, 0.06, 1.47]], { seg: 14, rings: 9 });
  K.lumpy(egg, (v) => { v.y -= 0.065 * sstep(1.5, 1.75, v.y) * Math.exp(-(((v.z + 0.16) / 0.22) ** 2)); });
  put(K.gradY(egg, 1.0, 1.85, '#2b2640', '#4d4768'), 'body');
  // neck and head are one skin
  const neck = K.loft([[1.4, 0.19, 0.2, 0.26], [1.66, 0.155, 0.18, 0.39], [1.92, 0.115, 0.13, 0.56], [2.18, 0.1, 0.11, 0.68], [2.42, 0.11, 0.115, 0.735], [2.52, 0.18, 0.18, 0.755], [2.66, 0.24, 0.23, 0.77], [2.81, 0.2, 0.2, 0.77], [2.89, 0.09, 0.09, 0.77]], { seg: 12, rings: 12 });
  cache.face = K.patch(neck, { cy: 2.69, w: 0.442, h: 0.34 });
  put(neck, (y) => { const J = ['neck0', 'neck1', 'neck2', 'head'], f = clamp((y - 1.66) / 0.32, 0, 3), i = Math.min(2, Math.floor(f)), t = K.ease(f - i); return y > 2.44 ? [['head', 1]] : [[J[i], 1 - t], [J[i + 1], t]]; }, PALE);
  put(alongZ([[0.91, 0.1, 0.075, 2.605], [1.03, 0.1, 0.07, 2.595], [1.16, 0.07, 0.05, 2.575], [1.21, 0.025, 0.02, 2.565]], { seg: 8, rings: 3, capA: false }), 'head', ORANGE);
  put(K.lock([V3(0, 2.84, 0.8), V3(0, 2.97, 0.77), V3(0, 3.05, 0.68), V3(0, 3.04, 0.56)], 0.085, 0.065, { seg: 6, rings: 6, c: V3(0, 2.7, 0.6) }), 'tuft', PINK);
  for (const [k, s] of [['L', -1], ['R', 1]]) {
    const pts = [V3(s * 0.38, 1.55, -0.18), V3(s * 0.49, 1.52, -0.36), V3(s * 0.51, 1.51, -0.56), V3(s * 0.5, 1.54, -0.76)];
    put(K.tube(pts, (v) => [0.08, 0.15, 0.17, 0.165, 0.14, 0.06][Math.round(v * 5)], (v) => 0.05 * (1 - 0.5 * v), { seg: 6, rings: 5, up: V3(s, 0, 0) }), 'wing' + k, (v) => (v > 0.6 ? PINK : DARK));
    const L = [[1.24, 0.1, 0.1, -0.02], [0.95, 0.092, 0.092, -0.095], [0.66, 0.09, 0.09, -0.16], [0.38, 0.08, 0.08, -0.08], [0.1, 0.09, 0.09, 0]].map((q) => [...q, 2, s * HIPX]);
    put(K.loft(L, { seg: 7, rings: 8, capA: false, capB: false }), (y) => { const t = sstep(0.8, 0.52, y); return [['leg' + k, 1 - t], ['shin' + k, t]]; }, ORANGE);
    const foot = K.loft([[0, 0.16, 0.25, 0.1], [0.06, 0.19, 0.29, 0.1], [0.15, 0.15, 0.21, 0.06], [0.22, 0.07, 0.08, 0.01]], { seg: 10, rings: 3 });
    put(K.place(K.lumpy(foot, (v) => { v.x *= mix(0.6, 1.2, sstep(-0.12, 0.28, v.z)); }), { p: [s * HIPX, 0, 0] }), 'foot' + k, ORANGE);
  }
  cache.skin = K.merge(list); return cache;
}
function build() {
  const S = shapes(), M = new K.Model('zoomstrut'), at = {}, jo = (n, p, x, y, z) => { const q = at[p] || [0, 0, 0]; at[n] = [x, y, z]; M.joint(n, p, [x - q[0], y - q[1], z - q[2]]); };
  jo('hips', null, 0, HIPY, 0); jo('body', 'hips', 0, HIPY, 0); NK.forEach(([y, z], i) => jo(i < 3 ? 'neck' + i : 'head', i ? 'neck' + (i - 1) : 'hips', 0, y, z)); jo('tuft', 'head', 0, 2.84, 0.8);
  M.each((s, k) => { jo('wing' + k, 'body', s * 0.38, 1.55, -0.18); jo('leg' + k, 'hips', s * HIPX, ...HIP); jo('shin' + k, 'leg' + k, s * HIPX, ...KNEE); jo('foot' + k, 'shin' + k, s * HIPX, ...ANK); });
  M.skin(S.skin, K.mat('#ffffff'), JOINTS); M.face = M.add(S.face, K.stickerMat(face('open')).clone(), 'head', { p: [0, -NK[3][0], -NK[3][1]], name: 'face' });
  M.socket('seat', 'body', [0, 1.77 - HIPY, -0.18]); M.each((s, k) => M.socket('hold' + k, 'neck0', [s * 0.13, 0.36, 0.14]));
  return M.bake();
}

// ---------- legs: give the ankle a place and the leg works out its own bend, knee backward
const ang = (a, b) => Math.atan2(b[1] - a[1], a[0] - b[0]), len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const L1 = len(HIP, KNEE), L2 = len(KNEE, ANK), A1 = ang(HIP, KNEE), A2 = ang(KNEE, ANK);
// z: where the foot is, lift: height of the sole, tip: heel up (the toe stays down)
function leg(J, k, z, lift = 0, tip = 0, splay = 0) {
  const p = J.hips.rotation.x, c = Math.cos(p), s = Math.sin(p), H = [J.hips.position.y - HIP[1] * s, J.hips.position.z + HIP[1] * c];
  const t = Math.max(0, tip), F = [ANK[0] * Math.cos(t) + 0.3 * Math.sin(t) + Math.max(0, -tip) * 0.12 + lift, z + 0.3 * (1 - Math.cos(t))], d = clamp(len(H, F), 0.15, (L1 + L2) * 0.998), b = ang(H, F);
  const a1 = b - Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1)), Kn = [H[0] - Math.cos(a1) * L1, H[1] + Math.sin(a1) * L1], a2 = ang(Kn, F), r1 = -(a1 - A1), r2 = -(a2 - A2);
  J['leg' + k].rotation.set(r1 - p, 0, splay); J['shin' + k].rotation.x = r2 - r1; J['foot' + k].rotation.set(tip - r2, 0, -splay);
}
// one step, u 0..1: the foot is on the ground for the first part (duty), then swings through
function step(J, k, u, { duty, front, back, high, kick }) {
  u = ((u % 1) + 1) % 1; if (u < duty) { const q = u / duty; return leg(J, k, mix(front, back, q), 0, kick * 0.6 * sstep(0.55, 1, q)); }
  const q = (u - duty) / (1 - duty), up = Math.sin(Math.PI * Math.pow(q, 0.8)); return leg(J, k, mix(back, front, K.ease(q)) + 0.12 * Math.sin(q * Math.PI), high * up, kick * (0.6 * (1 - sstep(0, 0.3, q)) + 1.1 * up * (1 - sstep(0.3, 0.75, q))) - 0.35 * sstep(0.6, 0.85, q) * (1 - sstep(0.92, 1, q)));
}
// neck bends (positive = forward); the head keeps its own pitch whatever the neck does
function neck(J, a, b, c, pitch = 0, yaw = 0, tilt = 0) { J.neck0.rotation.x = a; J.neck1.rotation.x = b; J.neck2.rotation.x = c; J.head.rotation.set(pitch - a - b - c - J.hips.rotation.x, yaw, tilt); }
const wings = (J, open, up = 0) => { for (const [k, s] of [['L', -1], ['R', 1]]) J['wing' + k].rotation.set(0, -s * open, s * up, 'ZYX'); };
const squash = (J, k) => { J.body.scale.set(1 + k * 0.45, 1 - k, 1 + k * 0.3); J.neck0.position.y -= k * 0.24; };
const span = (u, a, b, c, d) => sstep(a, b, u) * (1 - sstep(c, d, u));

function animate(group, t, { anim = 'idle' } = {}) {
  const M = group.userData.model, J = M.rest(), S = Math.sin, C = Math.cos; let mode = (t % 3.3) < 0.12 ? 'shut' : 'open';
  if (anim === 'walk') { // a strut: the head darts forward with every step, then waits for the body
    const w = t * 1.1 * TAU, n = S(w * 2 - 0.5); J.hips.position.y -= 0.05 - 0.03 * C(w * 2 + 0.4); J.hips.rotation.z = 0.05 * S(w);
    for (const [k, o] of [['L', 0], ['R', 0.5]]) step(J, k, t * 1.1 + o, { duty: 0.56, front: 0.33, back: -0.33, high: 0.26, kick: 0.6 });
    neck(J, 0.14 * n, 0.12 * n, -0.2 * n, 0, 0.1 * S(w * 0.5)); wings(J, 0.05 + 0.05 * n); J.tuft.rotation.x = 0.2 * S(w * 2 - 1.5);
  } else if (anim === 'run' || anim === 'charge') { // the legs blur, the egg bounces, the head stays level out in front
    const P = 2.4, u = t % P, ch = anim === 'charge', wind = ch ? span(u, 0, 0.25, 0.36, 0.5) : 0, go = ch ? span(u, 0.38, 0.55, 2.05, 2.35) : 1, hz = ch ? 6 / P : 2.1, w = t * hz * TAU, n = S(w * 2 - 0.4) * go, b = C(w * 2 + 0.9) * go;
    J.hips.position.y += -0.13 * go + 0.055 * b - 0.16 * wind; J.hips.position.z = -0.14 * wind; J.hips.rotation.set((0.14 + (ch ? 0.08 : 0)) * go - 0.18 * wind + 0.03 * n, 0.07 * C(w) * go, 0.07 * S(w) * go); squash(J, -0.05 * b);
    if (go > 0.02) for (const [k, o] of [['L', 0], ['R', 0.5]]) step(J, k, t * hz + o, { duty: 0.36, front: mix(0.05, 0.5, go), back: mix(-0.05, -0.52, go), high: 0.52 * go, kick: 1.05 * go }); else { leg(J, 'L', 0.05); leg(J, 'R', -0.05, 0.12 * wind * Math.abs(S(u * 20))); }
    if (ch) neck(J, 0.55 * go - 0.35 * wind + 0.05 * n, 0.45 * go - 0.2 * wind, 0.1 * go + 0.3 * wind, 0.12 * go + 0.2 * wind); else neck(J, 0.16 + 0.12 * n, 0.14 + 0.1 * n, -0.16 - 0.16 * n, 0.03 * n, 0, 0.05 * S(w));
    wings(J, 0.55 * go + 0.3 * wind + 0.12 * n, 0.25 * go + 0.28 * S(w * 2)* go); J.tuft.rotation.x = -0.55 * go + 0.3 * wind + 0.2 * S(w * 2 - 1.6) * go;
  } else if (anim === 'jump') {
    const u = t % 1.8, a = 0.26, d = 1.12, q = clamp((u - a) / (d - a), 0, 1), y = 4 * q * (1 - q), air = span(u, a, a + 0.1, d - 0.12, d), cr = span(u, 0, 0.18, 0.2, 0.3), ld = u > d ? K.jelly(u - d, 2.4, 6) * sstep(d, d + 0.05, u) : 0, v = u > a && u < d ? 1 - 2 * q : 0;
    J.hips.position.y += 0.85 * y - 0.3 * cr - 0.26 * ld; J.hips.rotation.x = 0.12 * cr - 0.16 * v; squash(J, 0.1 * cr + 0.16 * ld - 0.08 * air); const f = 0.85 * y;
    leg(J, 'L', 0.03 + 0.22 * air, f + 0.22 * air, 0.3 * air); leg(J, 'R', -0.03 - 0.25 * air, f + 0.1 * air, 0.8 * air); neck(J, 0.3 * cr - 0.18 * v + 0.35 * ld, 0.2 * cr + 0.2 * ld, -0.4 * cr - 0.4 * ld + 0.1 * v, -0.15 * air); wings(J, 1.0 * air + 0.2 * cr, air * (0.15 + 0.6 * C(u * 26))); J.tuft.rotation.x = -0.6 * v + 0.4 * ld; if (air > 0.5) mode = 'wide';
  } else if (anim === 'bounced') { // the egg flattens under Lad, the long neck whips down and up a moment later
    const u = t % 1.6, hit = u < 0.08 ? u / 0.08 : K.jelly(u - 0.08, 2.5, 4), lag = u < 0.06 ? 0 : sstep(0.06, 0.16, u) * K.jelly(u - 0.16, 2.2, 3.4), pop = span(u, 0.05, 0.15, 0.45, 0.9);
    J.hips.position.y -= 0.3 * hit; squash(J, 0.34 * hit); leg(J, 'L', 0, 0, 0, -0.1 * hit); leg(J, 'R', 0, 0, 0, 0.1 * hit); neck(J, -0.35 * lag, 1.0 * lag, 0.4 * lag, 0.1 * lag, 0, 0.1 * lag); wings(J, 1.1 * pop, 0.5 * pop + 0.25 * S(u * 30) * pop); J.tuft.rotation.x = 0.9 * lag; if (u < 0.5) mode = u < 0.12 ? 'shut' : 'wide';
  } else { // looks one way, then the other, neck first
    const c = t % 6, br = K.wave(t, 0.5), l = span(c, 0.8, 1.1, 2.1, 2.4), r = span(c, 2.7, 3.0, 3.9, 4.3), sh = span(c, 4.9, 5.0, 5.3, 5.6);
    J.hips.position.y -= 0.02 - 0.012 * br; squash(J, -0.012 * br + 0.02 * sh * S(c * 40)); leg(J, 'L', 0.03); leg(J, 'R', -0.03); neck(J, 0.03 * br, -0.03 * br + 0.1 * (l + r), -0.1 * (l + r), 0, 0.8 * l - 0.8 * r, -0.14 * l + 0.14 * r); wings(J, 0.04 + 0.4 * sh, 0.3 * sh * S(c * 40)); J.tuft.rotation.x = 0.08 * br + 0.3 * sh * S(c * 40);
  }
  const m = face(mode); if (M.face.material.map !== m) M.face.material.map = m;
}

// ---------- ridden: Lad sits in the dip and holds on to the neck
const v0 = V3(0, 0, 0);
function buildRidden() { const g = build(), lad = makeLad(); g.userData.J.seat.add(lad.root); g.userData.lad = lad; return g; }
function animateRidden(g, t, o) {
  animate(g, t, o); const J = g.userData.J, lad = g.userData.lad, P = lad.joints, fast = o.anim === 'run' || o.anim === 'charge'; J.body.scale.set(1, 1, 1); lad.pose(t, 'ride', o.dt || 1 / 60); lad.root.position.set(0, -0.42, 0.08);
  P.spine.rotation.x += 0.36 + (fast ? 0.06 : 0); P.head.rotation.x -= 0.42; const a = J.neck0.rotation.x, b = J.neck1.rotation.x, n0 = 0.2 * a, n1 = 0.3 + Math.max(-0.05, b + 0.8 * a); // the part he holds stays nearly still, and the head is carried further out, clear of his face
  J.neck0.rotation.x = n0; J.neck1.rotation.x = n1; J.head.rotation.x += a + b - n0 - n1;
 
  for (const [k, s] of [['L', -1], ['R', 1]]) { P['leg' + k].rotation.set(-0.7, 0, s * 1.15); P['shin' + k].rotation.set(0.5, 0, -s * 0.6); }
  g.updateMatrixWorld(true); for (const k of 'LR') { J['hold' + k].getWorldPosition(v0); lad.reach(k, v0); }
}

export default {
  id: 'travel_zoomstrut', label: 'Zoomstrut', family: 'Mounts', old: 'mount_travel_zoomstrut',
  blurb: 'Much plainer: one plump dark egg, a long smooth neck, and long orange legs with big feet. It has its friendly round eyes back, and Lad sits in the dip of its back and holds on to the neck.',
  bounce: 'The body flattens and the legs bend, the wings pop out, and the long neck folds down and springs back a moment later.',
  notes: 'Sockets: seat (put the root of Lad 0.42 m below it), holdL and holdR on the neck. leg() plants each foot and works out the knee, so feet can follow slopes. Neck and head hitboxes should follow joints neck1 and head, above all in charge.',
  build, animate, anims: ['idle', 'run', 'walk', 'jump', 'charge', 'bounced'],
  hitbox: [
    { type: 'capsule', size: [0.45, 1.36], pos: [0, 1.44, -0.74], rot: [Math.PI / 2, 0, 0], bouncy: true, note: 'body: land here to bounce, or to ride' },
    { type: 'capsule', size: [0.13, 1.1], pos: [0, 1.6, 0.52], rot: [0.2, 0, 0], note: 'neck' }, { type: 'sphere', size: [0.25], pos: [0, 2.68, 0.77], bouncy: true, note: 'head' },
    { type: 'capsule', size: [0.12, 1.1], pos: [-HIPX, 0, 0], note: 'left leg' }, { type: 'capsule', size: [0.12, 1.1], pos: [HIPX, 0, 0], note: 'right leg' }],
  views: [{ label: 'On its own' }, { label: 'Ridden by Lad', build: buildRidden, animate: animateRidden, anims: ['idle', 'run', 'walk', 'jump', 'charge'] }],
};
