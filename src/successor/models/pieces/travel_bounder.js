// Bounder Toad: a beanbag with eyes on top. Second round, plain as a 3DS mount (see dev/remodel/DETAIL.md): body, eyes, painted face, back legs, front feet.
import * as K from '../kit.js';
import { makeLad } from '../lad.js';
const { V3, THREE, clamp, mix, sstep, TAU } = K;
const { sin, cos, PI } = Math;
const LOW = '#2c9a48', TOP = '#66cf52', CREAM = '#fff0c0', INK = '#1d3324', TONGUE = '#ff86a4';

// ---------- the face: one picture for mouth and belly, one for each eye
const pics = {};
const front = (open) => pics['f' + open] ||= K.sticker(128, (g) => {
  K.oval(g, 0, -0.8, 1.12, 0.94, CREAM);
  if (open) K.oval(g, 0, 0.34, 0.32, 0.2, INK); else K.line(g, [[-1.08, 0.44], [0, 0.26, 1.08, 0.44]], INK, 0.08);
}, 1.7);
const eyePic = (mode) => pics[mode] ||= K.sticker(64, (g) => {
  g.scale(0.84, 0.84); if (mode === 'shut') return K.line(g, [[-0.62, 0.08], [0, -0.42, 0.62, 0.08]], INK, 0.2);
  const k = mode === 'wide' ? 0.36 : 0.46; K.oval(g, 0, 0, 0.88, 0.88, '#ffffff'); K.oval(g, 0, -0.04, k, k * 1.12, INK); K.oval(g, 0.16, 0.2, 0.15, 0.17, '#ffffff'); return undefined;
});

// ---------- resting places on the right side (+X); the left is a mirror
const EYE = [0.33, 0.9, 0.34], HIP = [0.55, 0.36, -0.4], KNEE = [0.72, 0.4, 0.02], ANKLE = [0.75, 0.12, -0.32], ARM = [0.34, 0.36, 0.34];
const JN = ['body', 'eyeL', 'eyeR', ...['L', 'R'].flatMap((k) => ['leg' + k, 'shin' + k, 'foot' + k, 'arm' + k])];
const own = (g, j) => { const n = g.attributes.position.count, a = new Uint16Array(n * 4), w = new Float32Array(n * 4); for (let i = 0; i < n; i++) { a[i * 4] = JN.indexOf(j); w[i * 4] = 1; } g.setAttribute('skinIndex', new THREE.BufferAttribute(a, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4)); return g; };
const cache = {};
function shapes() {
  if (cache.skin) return cache;
  const body = K.lumpy(K.loft([[0.07, 0.34, 0.4], [0.13, 0.6, 0.68, 0.01], [0.36, 0.74, 0.83], [0.62, 0.66, 0.75, 0.01], [0.81, 0.46, 0.55, 0.02], [0.88, 0.2, 0.26, 0.02]], { seg: 16, rings: 8 }), (v) => {
    const up = sstep(0.45, 0.8, v.y); v.y += up * (0.05 * sstep(0.05, 0.4, v.z) - 0.1 * Math.exp(-(((v.z + 0.16) / 0.24) ** 2)) - 0.05 * sstep(-0.3, -0.7, v.z)); // brow in front, a dip to sit in behind it
  });
  const parts = [[body, 'body']], pic = [], foot = (w, l) => K.loft([[0, w * 0.82, l * 0.86], [0.05, w, l], [0.13, w * 0.8, l * 0.76, -0.02], [0.18, w * 0.35, l * 0.35, -0.04]], { seg: 8, rings: 3 });
  for (const [s, k] of [[1, 'R'], [-1, 'L']]) {
    const N = (g) => (s < 0 ? K.mirrorX(g) : g), at = (g, p, r) => N(K.place(g, { p, r }));
    const mound = K.place(K.ball(0.225, 0.225, 0.225, 10), { r: [PI / 2, 0, 0] }), look = { p: [s * EYE[0], EYE[1], EYE[2]], r: [-0.1, s * 0.2, 0] };
    pic.push([K.place(K.patch(mound, { w: 0.45 }), look), 'eye' + k]); parts.push([K.place(mound, look), 'eye' + k]);
    parts.push([at(K.ball(0.22, 0.28, 0.37, 9), [0.66, 0.38, -0.2], [-0.25, 0.12, 0]), 'leg' + k]);
    parts.push([N(K.tube([V3(...KNEE), V3(0.77, 0.24, -0.14), V3(...ANKLE)], (v) => 0.1 + 0.04 * v, 0.12, { seg: 6, rings: 2, up: V3(1, 0, 0) })), 'shin' + k]);
    parts.push([at(foot(0.19, 0.27), [0.8, 0, -0.12], [0, 0.25, 0]), 'foot' + k]);
    parts.push([at(foot(0.17, 0.21), [0.42, 0, 0.63], [0, 0.2, 0]), 'arm' + k]);
    parts.push([N(K.tube([V3(...ARM), V3(0.41, 0.08, 0.56)], 0.12, 0.12, { seg: 6, rings: 1, up: V3(1, 0, 0) })), 'arm' + k]);
  }
  cache.face = K.patch(body, { cy: 0.4, w: 1.36, h: 0.8 });
  cache.skin = K.merge(parts.map(([g, j]) => own(K.gradY(g, 0, 0.95, LOW, TOP), j)));
  cache.eyes = K.merge(pic.map(([g, j]) => own(g, j)));
  cache.tongue = K.tube([V3(0, 0, -0.1), V3(0, 0, 0.6), V3(0, 0, 1)], (v) => mix(0.07, 0.14, sstep(0.6, 0.9, v)), 0.06, { seg: 8, rings: 5 });
  return cache;
}
function make() {
  const S = shapes(), M = new K.Model('bounder'), sub = (a, b) => a.map((q, i) => q - b[i]), mx = (p, s) => [p[0] * s, p[1], p[2]], base = [0, 0.07, 0];
  M.joint('hop'); M.joint('body', 'hop', base);
  M.each((s, k) => { M.joint('eye' + k, 'body', sub(mx(EYE, s), base)); M.joint('leg' + k, 'hop', mx(HIP, s)); M.joint('shin' + k, 'leg' + k, sub(mx(KNEE, s), mx(HIP, s))); M.joint('foot' + k, 'shin' + k, sub(mx(ANKLE, s), mx(KNEE, s))); M.joint('arm' + k, 'hop', mx(ARM, s)); });
  M.skin(S.skin, K.mat('#ffffff'), JN, { name: 'skin' });
  M.eyeMat = K.stickerMat(eyePic('open')).clone(); M.skin(S.eyes, M.eyeMat, JN, { name: 'eyes' });
  M.face = M.add(S.face, K.stickerMat(front(false), { finish: 'skin' }).clone(), 'body', { p: [0, -0.07, 0], name: 'face' });
  M.joint('tongue', 'body', [0, 0.44, 0.68]); M.tongue = M.add(S.tongue, K.mat(TONGUE), 'tongue', { name: 'tongue' }); M.tongue.visible = false;
  M.socket('seat', 'body', [0, 0.7, -0.2]); M.each((s, k) => M.socket('grip' + k, 'eye' + k, [s * -0.05, 0.13, -0.15])); M.socket('mouth', 'body', [0, 0.44, 0.7]);
  M.bake(); return M;
}

// ---------- pose: plain numbers in, joints out. sq squashes, kick 0..1 straightens the back legs, tuck 0..1 folds the front feet back
const LEG = [2.3, -2.6, 2.0], spin = (y, z, a) => [y * cos(a) - z * sin(a), y * sin(a) + z * cos(a)];
const lowest = (k, pitch) => { // height of the lowest back toe for a kick, so the feet never go through the floor
  let y = HIP[1], z = HIP[2], a = 0; const add = (p, q, r) => { a += r; const [dy, dz] = spin(p[1] - q[1], p[2] - q[2], a); y += dy; z += dz; };
  add(KNEE, HIP, k * LEG[0]); add(ANKLE, KNEE, k * LEG[1]); const f = a + k * LEG[2];
  return Math.min(...[-0.1, 0.46].map((t) => { const [dy, dz] = spin(-ANKLE[1], t, f); return spin(y + dy, z + dz, pitch)[0]; }));
};
const jig = (u, hz, d) => (u < 0 ? 0 : sstep(0, 0.07, u) * K.jelly(Math.max(0, u - 0.06), hz, d)), bump = (u, a, b) => sin(clamp((u - a) / (b - a), 0, 1) * PI) ** 2;
function pose(t, anim) {
  const P = { y: 0, pitch: 0, roll: 0, sq: 0, kick: 0, tuck: 0, splay: 0, pop: 0, lag: 0, tongue: 0, eye: t % 3.7 < 0.13 ? 'shut' : 'open' };
  if (anim === 'walk') { // short lolloping hops
    const u = (t / 0.8) % 1, a = clamp((u - 0.25) / 0.55, 0, 1), up = 4 * a * (1 - a); P.y = up * 0.26; P.pitch = -0.16 * sin(a * TAU) * (a < 1 ? 1 : 0); P.kick = 0.42 * bump(a, 0, 0.75); P.tuck = 0.5 * up; P.sq = 0.16 * bump(u, 0, 0.27) + 0.14 * bump(u, 0.78, 1) - 0.08 * up; P.lag = P.sq - 0.2 * sin(a * TAU) * 0.5;
  } else if (anim === 'leap') { // sink right down, snap, sail, splat
    const u = t % 2.4, load = sstep(0, 0.36, u) * (1 - sstep(0.4, 0.47, u)), a = clamp((u - 0.42) / 0.95, 0, 1), up = 4 * a * (1 - a), q = jig(u - 1.36, 2.6, 4.5);
    P.y = up * 1.15; P.pitch = -0.42 * bump(a, -0.2, 0.6) * sstep(0, 0.12, a) + 0.2 * bump(a, 0.5, 1); P.kick = sstep(0, 0.16, a) * (1 - sstep(0.5, 0.9, a)); P.tuck = sstep(0, 0.25, a) * (1 - sstep(0.6, 0.95, a)); P.sq = 0.36 * load + 0.34 * q - 0.16 * bump(u, 0.4, 0.95); P.splay = Math.max(0, q); P.lag = 0.5 * load + jig(u - 1.42, 2.8, 3.4) - 0.3 * bump(a, 0, 0.6); if (q > 0.35) P.eye = 'shut'; else if (up > 0.1) P.eye = 'wide';
  } else if (anim === 'swim') { // frog kick: draw in, shove, glide
    const u = (t / 1.5) % 1, d = sstep(0, 0.35, u) * (1 - sstep(0.38, 0.55, u)); P.y = 0.24 + 0.05 * sin(u * TAU + 1); P.kick = 0.85 * (1 - d); P.tuck = 0.9 * (1 - d) + 0.1; P.sq = 0.08 * d - 0.05 * bump(u, 0.38, 0.8); P.pitch = 0.06 * sin(u * TAU); P.lag = 0.3 * d; P.floats = true; P.trail = 0.75 * (1 - d); // legs stream out behind
  } else if (anim === 'tongue') {
    const u = t % 1.9, w = bump(u, 0.05, 0.6); P.tongue = u < 0.7 ? K.ease(clamp((u - 0.4) / 0.12, 0, 1)) : 1 - K.ease(clamp((u - 0.68) / 0.17, 0, 1)); P.sq = 0.12 * w * (1 - P.tongue) - 0.05 * P.tongue + 0.14 * jig(u - 0.86, 2.6, 4); P.lag = P.sq; if (P.tongue > 0.1) P.eye = 'wide'; else if (u > 0.88 && u < 1.25) P.eye = 'shut';
  } else if (anim === 'bounced') { // flattens like a beanbag; the eyes arrive late and ring on
    const u = t % 1.6, q = jig(u, 2.5, 2.9); P.sq = 0.4 * q; P.splay = Math.max(0, q); P.lag = 1.2 * jig(u - 0.07, 2.9, 2.3); P.eye = u < 0.3 ? 'shut' : u < 0.8 ? 'wide' : 'open';
  } else { P.sq = 0.022 * K.wave(t, 0.5); P.lag = 0.08 * K.wave(t, 0.5, -0.15); P.roll = 0.015 * K.wave(t, 0.25); }
  return P;
}
function apply(M, P) {
  const J = M.rest(), low = lowest(P.kick, P.pitch); J.hop.rotation.set(P.pitch, 0, 0); J.hop.position.y = P.floats ? P.y : Math.max(P.y, -low);
  J.body.scale.set(1 + P.sq * 0.4, 1 - P.sq, 1 + P.sq * 0.4); J.body.rotation.z = P.roll;
  for (const [k, s] of [['L', -1], ['R', 1]]) {
    const e = J['eye' + k]; e.scale.set(1 + 0.1 * P.lag, 1 + 0.25 * P.sq - 0.14 * P.lag, 1 + 0.1 * P.lag); e.position.y -= 0.05 * P.lag; e.rotation.z = -s * 0.16 * P.lag;
    ['leg', 'shin', 'foot'].forEach((n, i) => { J[n + k].rotation.x = LEG[i] * P.kick; }); J['leg' + k].rotation.x += P.trail || 0; J['leg' + k].position.x += s * 0.1 * P.splay; J['arm' + k].rotation.x = 1.0 * P.tuck; J['arm' + k].position.x += s * 0.08 * P.splay;
  }
  const o = P.tongue; M.tongue.visible = o > 0.03; J.tongue.scale.set(1, 1, Math.max(0.05, o * 1.6)); M.face.material.map = front(o > 0.03); M.eyeMat.map = eyePic(P.eye); return J;
}
const animate = (g, t, { anim = 'idle' } = {}) => { apply(g.userData.model, pose(t, anim)); };

// ---------- Lad sits in the dip and holds on to the eyes
function ridden() { const M = make(), g = new THREE.Group(), lad = makeLad(); g.add(M.root, lad.root); g.userData = { model: M, lad }; return g; }
const at = V3(), inv = new THREE.Matrix4();
function animateRidden(g, t, { anim = 'idle', dt = 1 / 60 } = {}) {
  const { model: M, lad } = g.userData, P = pose(t, anim), R = lad.joints; apply(M, P); lad.pose(t, 'ride', dt);
  g.updateWorldMatrix(true, true); M.J.seat.getWorldPosition(at).applyMatrix4(inv.copy(g.matrixWorld).invert());
  lad.root.rotation.set(P.pitch * 0.7, 0, 0); lad.root.position.copy(at).add(V3(0, -0.3, -0.02).applyEuler(lad.root.rotation)); R.spine.rotation.x = 0.18 - P.pitch * 0.4 + 0.25 * Math.max(0, P.sq); R.head.rotation.x += -0.1 - P.pitch * 0.3;
  for (const [k, s] of [['L', -1], ['R', 1]]) { R['leg' + k].rotation.set(-0.9, 0, s * 0.85); R['shin' + k].rotation.x = 0.95; R['foot' + k].rotation.set(0.05, s * -0.1, s * -0.7); }
  g.updateWorldMatrix(true, true); for (const k of ['L', 'R']) lad.reach(k, M.J['grip' + k].getWorldPosition(at).clone());
}

const ANIMS = ['idle', 'walk', 'leap', 'swim', 'tongue', 'bounced'];
export default {
  id: 'travel_bounder', label: 'Bounder Toad', family: 'Mounts', old: 'mount_travel_bounder',
  blurb: 'Still the round-eyed green toad with a cream belly and a wide flat mouth, now one smooth squashy body on chunky back legs. The warts, saddle and straps are gone: Lad sits in a dip in its back and holds on to its eyes.',
  build: () => make().root, animate, anims: ANIMS,
  views: [{ label: 'On its own' }, { label: 'Ridden by Lad', build: ridden, animate: animateRidden, anims: ANIMS }],
  hitbox: [
    { type: 'cylinder', size: [0.74, 0.66], pos: [0, 0.07, 0], bouncy: true, note: 'body and seat' },
    { type: 'box', size: [1.06, 0.46, 0.42], pos: [0, 0.66, 0.34], bouncy: true, note: 'eyes' },
    { type: 'box', size: [0.36, 0.64, 0.76], pos: [-0.74, 0, -0.18], bouncy: true, note: 'back leg' },
    { type: 'box', size: [0.36, 0.64, 0.76], pos: [0.74, 0, -0.18], bouncy: true, note: 'back leg' },
    { type: 'box', size: [1.1, 0.18, 0.4], pos: [0, 0, 0.6], note: 'front feet' }],
  bounce: 'The body flattens like a beanbag and the feet slide out; the eyes shut, dip a moment later and wobble until it settles.',
  notes: 'pose(t, anim) gives plain numbers (height, pitch, squash, kick, tuck, tongue) and apply() turns them into joints, so the game can feed in its own speed and height. Leap height (1.15 m) is only for show. Joints: hop, body, eyeL/R, legL/R, shinL/R, footL/R, armL/R (front feet), tongue. Sockets: seat, gripL, gripR (behind the eyes), mouth.',
};
