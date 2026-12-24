// Tumblet: a round green ball of a pet with two floppy leaf ears. Parts: body, painted face, ears, four small feet (dev/remodel/DETAIL.md).
// When it tumbles the feet tuck in, the ears fold flat against its sides and the body fills out into a true ball.
import * as K from '../kit.js';
const { V3, THREE, clamp, sstep, TAU } = K;
const { sin, cos, abs, max, PI } = Math;
const LOOK = { normal: { hi: '#b4ee88', lo: '#6cc968', leaf: '#2fa052', foot: '#1f7d58' }, shimmer: { hi: '#ffe98a', lo: '#f7b944', leaf: '#ff7fae', foot: '#d9608f' } };
const INK = '#15352a', C = V3(0, 0.36, 0), R = 0.325, FEET = { FL: [-1, 1], FR: [1, 1], BL: [-1, -1], BR: [1, -1] }, EAR = [0.15, 0.565, -0.03];

// the face is one picture: big round friendly eyes set wide apart, and a small smile
const faces = {};
const face = (mode) => faces[mode] ||= K.sticker(128, (g) => {
  for (const s of [-1, 1]) {
    const x = s * 0.66;
    if (mode === 'shut') K.line(g, [[x - 0.25, 0.16], [x, -0.02, x + 0.25, 0.16]], INK, 0.11);
    else if (mode === 'happy') K.line(g, [[x - 0.25, 0.08], [x, 0.5, x + 0.25, 0.08]], INK, 0.12);
    else if (mode === 'dizzy') { K.line(g, [[x - 0.2, 0.4], [x + 0.2, 0]], INK, 0.12); K.line(g, [[x - 0.2, 0], [x + 0.2, 0.4]], INK, 0.12); }
    else { K.oval(g, x, 0.2, 0.36, 0.42, '#ffffff'); K.oval(g, x - s * 0.05, 0.17, 0.21, 0.27, INK); K.oval(g, x - s * 0.05 + 0.08, 0.29, 0.075, 0.09, '#ffffff'); }
  }
  if (mode === 'wide' || mode === 'dizzy') K.oval(g, 0, -0.42, 0.11, 0.13, INK); else K.line(g, [[-0.2, -0.32], [0, -0.56, 0.2, -0.32]], INK, 0.09);
}, 1.4);
// second shape of a mesh: the same points pushed out onto a ball round C
const ballShape = (g, r) => {
  const p = g.attributes.position, a = [], b = [], d = V3(); for (let i = 0; i < p.count; i++) { d.fromBufferAttribute(p, i).sub(C).normalize(); b.push(d.x, d.y, d.z); d.multiplyScalar(r).add(C); a.push(d.x, d.y, d.z); }
  g.morphAttributes.position = [new THREE.Float32BufferAttribute(a, 3)]; g.morphAttributes.normal = [new THREE.Float32BufferAttribute(b, 3)]; return g;
};
const cache = {};
function shapes() {
  if (cache.body) return cache;
  const b = K.loft([[0.075, 0.15, 0.15], [0.13, 0.28, 0.275], [0.25, 0.36, 0.35], [0.39, 0.37, 0.355], [0.52, 0.305, 0.29], [0.61, 0.19, 0.18], [0.65, 0.07, 0.07]], { seg: 16, rings: 8 });
  cache.face = ballShape(K.patch(b, { cy: 0.375, w: 0.6, h: 0.43 }), R + 0.004); cache.body = ballShape(b, R);
  cache.foot = K.loft([[0, 0.085, 0.1, 0.02], [0.045, 0.108, 0.128, 0.02], [0.11, 0.09, 0.1, 0.008], [0.17, 0.012, 0.012]], { seg: 8, rings: 3, capB: false });
  // one ear lying along +X, bending at its middle
  cache.ear = K.place(K.loft([[0, 0.022, 0.035], [0.09, 0.026, 0.045], [0.17, 0.026, 0.115], [0.26, 0.024, 0.15], [0.35, 0.02, 0.13], [0.415, 0.016, 0.075], [0.445, 0.01, 0.02]], { seg: 6, rings: 6, capA: false }), { r: [0, 0, -PI / 2] });
  return cache;
}
function build({ look = 'normal' } = {}) {
  const S = shapes(), M = new K.Model('tumblet'), c = LOOK[look] || LOOK.normal, leaf = K.mat(c.leaf);
  M.joint('hop'); M.joint('spin', 'hop', C.toArray()); M.joint('body', 'spin', [0, -0.28, 0]); const at = { p: [0, -0.08, 0] };
  M.ball = [M.add(K.gradY(S.body.clone(), 0.1, 0.6, c.lo, c.hi), K.mat('#ffffff'), 'body', { ...at, name: 'skin' })];
  M.face = M.add(S.face, K.stickerMat(face('open')).clone(), 'body', { ...at, name: 'face' }); M.ball.push(M.face);
  for (const k in FEET) { M.joint('foot' + k, 'spin', [FEET[k][0] * 0.19, -C.y, FEET[k][1] * 0.17]); M.add(S.foot, K.mat(c.foot), 'foot' + k); }
  M.each((s, k) => {
    M.joint('side' + k, 'body', [s * EAR[0], EAR[1] - 0.08, EAR[2]], [0, s < 0 ? PI : 0, 0]); M.joint('ear' + k, 'side' + k); M.joint('tip' + k, 'ear' + k, [0.19, 0.02, 0]);
    const m = new THREE.SkinnedMesh(S.ear.clone(), leaf), p = m.geometry.attributes.position, si = [], sw = []; for (let i = 0; i < p.count; i++) { const w = sstep(0.09, 0.3, p.getX(i)); si.push(0, 1, 0, 0); sw.push(1 - w, w, 0, 0); }
    m.geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); m.geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.name = 'leaf' + k; M.J['side' + k].add(m);
    M.root.updateMatrixWorld(true); m.bind(new THREE.Skeleton([M.J['ear' + k], M.J['tip' + k]]), m.matrixWorld);
  });
  M.socket('top', 'body', [0, 0.55, 0]); return M.bake();
}

// ---------- motion: a pose is a few numbers. ball 0..1 folds it up; ear and tip lift the leaves (+ is up)
const gate = (u, a, b, c, d) => sstep(a, b, u) * (1 - sstep(c, d, u)), jig = (u, hz, dp) => (u < 0 ? 0 : sstep(0, 0.06, u) * K.jelly(max(0, u - 0.05), hz, dp));
function pose(t, anim) {
  const P = { x: 0, y: 0, z: 0, spin: 0, roll: 0, look: 0, nod: 0, sq: 0, ball: 0, ear: 0, tip: 0, flap: 0, feet: {}, mode: t % 3.3 < 0.12 ? 'shut' : 'open' };
  if (anim === 'walk') { // quick little trot, ears flopping a beat behind
    const p = t * 2 * TAU; P.y = abs(sin(p)) * 0.03; P.roll = sin(p) * 0.07; P.sq = 0.05 * cos(p * 2); P.ear = 0.2 * sin(p * 2 - 1); P.tip = 0.35 * sin(p * 2 - 2);
    for (const k in FEET) { const q = p + (k === 'FL' || k === 'BR' ? 0 : PI); P.feet[k] = [cos(q) * 0.07, max(0, -sin(q)) * 0.07 - P.y]; }
  } else if (anim === 'roll') { // steady: one turn for every 2.04 m of ground
    P.ball = 1; P.spin = t / 0.55 * TAU; P.y = 0.015 * abs(sin(t / 0.55 * TAU)); P.mode = 'happy';
  } else if (anim === 'tumble') { // crouch, tip over its nose, two turns, pop open too fast, sway dizzily, shake it off
    const u = t % 3.4, back = gate(u, 0.05, 0.4, 0.46, 0.6), a = clamp((u - 0.45) / 0.95, 0, 1), land = jig(u - 1.48, 3, 4.5), diz = gate(u, 1.55, 1.7, 2.35, 2.5), sh = gate(u, 2.5, 2.56, 2.85, 3);
    P.spin = -0.28 * back + TAU * 2 * (a < 0.3 ? a * a / 0.51 : (a * 0.6 - 0.09) / 0.51); P.ball = gate(u, 0.46, 0.62, 1.3, 1.44);
    P.z = -0.08 * back + 0.1 * gate(u, 0.5, 0.75, 1.4, 1.75); P.y = 0.16 * sin(PI * clamp((u - 0.45) / 0.3, 0, 1)) + 0.05 * abs(sin(PI * clamp((u - 0.75) / 0.42, 0, 1) * 2)) + 0.24 * sin(PI * clamp((u - 1.17) / 0.35, 0, 1));
    P.sq = 0.2 * back + 0.28 * land; P.ear = -0.35 * back + 0.9 * land + 0.8 * gate(u, 1.3, 1.42, 1.46, 1.56); P.tip = -0.3 * back + 1.1 * jig(u - 1.56, 2.8, 3.5);
    P.roll = 0.16 * diz * sin((u - 1.55) * 8.5); P.look = 0.45 * sh * sin((u - 2.5) * TAU * 6); P.flap = 0.8 * sh * sin((u - 2.5) * TAU * 6 - 0.8);
    P.mode = u < 0.45 ? 'open' : u < 1.4 ? 'happy' : u < 2.5 ? 'dizzy' : u < 2.95 ? 'shut' : 'happy';
  } else if (anim === 'hurt') {
    const u = t % 1.5, k = gate(u, 0, 0.08, 0.3, 0.75); P.z = -0.14 * k; P.y = 0.12 * sin(PI * clamp(u / 0.32, 0, 1)); P.spin = -0.3 * k; P.sq = 0.22 * jig(u - 0.3, 3.5, 5); P.ear = 0.7 * k - 0.3 * jig(u - 0.35, 3, 4); P.tip = 0.6 * k; P.mode = u < 0.7 ? 'dizzy' : 'open';
  } else if (anim === 'faint') { // sways, flops onto its back with its feet in the air, rocks to a stop
    const u = t % 4, sway = gate(u, 0, 0.2, 0.55, 0.75), down = K.ease(clamp((u - 0.7) / 0.45, 0, 1)) * (1 - K.ease(clamp((u - 3.5) / 0.35, 0, 1))), rock = u > 1.15 ? sin((u - 1.15) * 7) * Math.exp(-(u - 1.15) * 1.8) * 0.3 : 0;
    P.roll = sin(u * 10) * 0.14 * sway; P.spin = -down * (1.45 + rock); P.y = -0.01 * down + 0.1 * sin(PI * clamp((u - 0.7) / 0.45, 0, 1)) + 0.14 * sin(PI * clamp((u - 3.5) / 0.35, 0, 1)); P.sq = 0.16 * jig(u - 1.12, 3, 4) + 0.2 * jig(u - 3.82, 4, 9); P.ear = -0.4 * sway - 0.15 * down; P.tip = 0.45 * down; P.mode = u < 3.7 ? 'dizzy' : 'open';
  } else if (anim === 'bounced') {
    const u = t % 1.6, k = u < 0.08 ? 0.45 * u / 0.08 : 0.45 * K.jelly(u - 0.08, 2.7, 4); P.sq = k; P.ear = 0.8 * jig(u - 0.05, 2.5, 3); P.tip = 0.9 * jig(u - 0.14, 2.5, 3); P.mode = u < 0.5 ? 'shut' : u < 1.3 ? 'happy' : 'open';
  } else { // idle: breathes, looks about, and twitches one ear
    const u = t % 5; P.sq = 0.025 * K.wave(t, 0.6); P.look = 0.28 * (gate(u, 0.9, 1.2, 1.9, 2.2) - gate(u, 2.5, 2.8, 3.5, 3.8)); P.roll = -0.12 * P.look; P.ear = 0.06 * K.wave(t, 0.6, -0.15); P.tip = 0.12 * K.wave(t, 0.6, -0.3); P.earR = 0.5 * jig(u - 4.1, 3.5, 5);
  }
  return P;
}
function animate(group, t, { anim = 'idle' } = {}) {
  const M = group.userData.model, J = M.rest(), P = pose(t, anim), b = clamp(P.ball, 0, 1), o = 1 - b, sq = P.sq * o;
  for (const m of M.ball) m.morphTargetInfluences[0] = b;
  J.hop.position.set(P.x, P.y - (C.y - R) * b, P.z); J.hop.rotation.z = P.roll; J.spin.rotation.x = P.spin; J.body.rotation.y = P.look; J.body.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5);
  for (const [k, s] of [['L', -1], ['R', 1]]) {
    const up = P.ear + s * P.flap + (P['ear' + k] || 0); // folded ears lie flat down the sides, out of the way of the ground
    J['ear' + k].rotation.set(s * 0.85 * o, 0, (0.75 + up) * o - 0.42 * b, 'ZYX'); J['tip' + k].rotation.z = (-0.6 + P.tip) * o - 1.12 * b;
  }
  for (const k in FEET) { const f = J['foot' + k], [z, y] = P.feet[k] || [0, 0]; f.position.x *= (1 + sq * 0.35) * (1 - b * 0.5); f.position.z = f.position.z * (1 + sq * 0.35) * (1 - b * 0.5) + z; f.position.y += y + b * 0.24; f.scale.setScalar(1 - b * 0.6); }
  const m = face(P.mode); if (M.face.material.map !== m) M.face.material.map = m;
}
export default {
  id: 'pet_tumblet', label: 'Tumblet', family: 'Pets', old: 'pet_tumblet',
  blurb: 'Much plainer: one round light green body, two floppy leaf ears and four little feet, with the wide-set round eyes and small smile of the original. When it tumbles it tucks itself into a ball, then gets up dizzy.',
  build, animate, anims: ['idle', 'walk', 'tumble', 'roll', 'hurt', 'faint', 'bounced'],
  variants: [{ label: 'Green', opts: {} }, { label: 'Shimmer (rare colours)', opts: { look: 'shimmer' } }],
  hitbox: [
    { type: 'cylinder', size: [0.36, 0.42], pos: [0, 0.08, 0], bouncy: true, note: 'body' }, { type: 'cylinder', size: [0.25, 0.13], pos: [0, 0.5, 0], bouncy: true, note: 'top of the head' }, { type: 'box', size: [0.58, 0.1, 0.58], note: 'feet' },
    { type: 'box', size: [0.3, 0.3, 0.24], pos: [-0.33, 0.55, 0], sensor: true, note: 'ear: bends out of the way' }, { type: 'box', size: [0.3, 0.3, 0.24], pos: [0.33, 0.55, 0], sensor: true, note: 'ear: bends out of the way' },
  ],
  bounce: 'The body squashes flat and springs up, and the ears flap a moment later.',
  notes: 'Joints: hop, spin (turns about the middle), body (squash), earL/R, tipL/R, footFL/FR/BL/BR. Socket top. All movement plays on the spot: move it from code, one turn of "roll" (0.55 s) for every 2.04 m. "tumble" (3.4 s) is the show-off version and also serves as the attack and the happy trick; play it and "hurt" (1.5 s) once, and hold "faint" at about 3 s. The ball is a second shape on the skin and face meshes. Colours are in LOOK; opts.look is normal or shimmer.',
};
