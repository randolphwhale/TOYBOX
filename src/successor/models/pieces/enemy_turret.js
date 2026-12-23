// Spitter: a worried round bud in a flower pot, with a trumpet for a mouth. Pot, stem, two leaves, head, mouth, painted face; nothing else.
// The charm is the spit: a lump climbs the stem, the head swells, then a puff, and the whole plant and its pot rock back.
import * as K from '../kit.js';
const { V3, TAU, THREE, mix, sstep, clamp } = K;
const MAGENTA = '#d23fc0', PINK = '#ff9fd0', THROAT = '#6a1558', GREEN = '#43b648', CLAY = '#dd7440', SOIL = '#6b3d22', INK = '#2a1238', BROW = '#74186a', SEED = '#ffd23f';
const NECK = [0, 0.8, -0.05], MOUTH = [0, 0.15, 0.29]; // the neck in the model, the mouth on the head
const flat = (g, c) => { const q = new THREE.Color(c); return K.tint(g, () => [q.r, q.g, q.b]); };

// the face is one picture: big round eyes that do not quite agree, and worried brows
const faces = {};
const face = (mode) => faces[mode] ||= K.sticker(128, (g) => {
  const up = mode === 'wide' ? 0.08 : mode === 'strain' ? -0.1 : 0;
  for (const s of [-1, 1]) {
    const x = s * 0.45, y = -0.08;
    if (mode === 'shut') K.line(g, [[x - 0.24, y], [x, y - 0.24, x + 0.24, y]], INK, 0.1);
    else if (mode === 'strain') K.line(g, [[x + s * 0.22, y + 0.24], [x - s * 0.2, y], [x + s * 0.22, y - 0.24]], INK, 0.11);
    else if (mode === 'dizzy') { K.line(g, [[x - 0.2, y + 0.22], [x + 0.2, y - 0.22]], INK, 0.11); K.line(g, [[x - 0.2, y - 0.22], [x + 0.2, y + 0.22]], INK, 0.11); }
    else { const k = mode === 'wide' ? 0.7 : 1; K.oval(g, x, y, 0.36, 0.42, '#ffffff'); K.oval(g, x - s * 0.07, y - 0.06, 0.2 * k, 0.25 * k, INK); K.oval(g, x - s * 0.07 + 0.07, y + 0.05, 0.07 * k, 0.08 * k, '#ffffff'); }
    K.line(g, [[s * 0.2, 0.7 + up], [s * 0.52, 0.6 + up, s * 0.84, 0.3 + up]], BROW, 0.15);
  }
}, 1.2);

const cache = {};
function shapes() {
  if (cache.head) return cache;
  const pot = K.weld(K.lathe([[0, 0], [0.25, 0, 1], [0.275, 0.03], [0.365, 0.35, 1], [0.44, 0.355], [0.475, 0.43], [0.43, 0.52], [0.345, 0.45]], { seg: 14, smoothing: 1 }));
  const soil = K.weld(K.lathe([[0.36, 0.46], [0, 0.49]], { seg: 14, smoothing: 1 }));
  cache.pot = K.merge([flat(pot, CLAY), flat(soil, SOIL)]);
  cache.stem = K.shadeBelow(flat(K.tube([V3(0, 0.45, 0), V3(0, 0.58, -0.02), V3(0, 0.72, -0.05), V3(0, 0.88, -0.04)], 0.068, 0.068, { seg: 6, rings: 4, up: V3(1, 0, 0) }), GREEN), 0.45, 0.8, 0.75);
  cache.leaf = K.tube([V3(0, 0, 0), V3(0.15, 0.17, 0), V3(0.33, 0.25, 0.02), V3(0.51, 0.19, 0.03)], (v) => 0.045 * (1 - v) + 0.012 + 0.14 * Math.sin(Math.PI * v), (v) => 0.042 - 0.028 * v ** 3, { seg: 6, rings: 5, up: V3(0, 1, 0.45) }); cache.leafL = K.mirrorX(cache.leaf);
  const head = K.loft([[0, 0.12, 0.12], [0.05, 0.26, 0.25], [0.2, 0.36, 0.345], [0.41, 0.365, 0.35], [0.6, 0.255, 0.245], [0.68, 0.09, 0.09]], { seg: 14, rings: 7 });
  cache.face = K.patch(head, { cy: 0.44, w: 0.65, h: 0.54 }); cache.head = K.gradY(head, 0, 0.64, '#a82a9c', '#e25ad2');
  const lip = K.weld(K.lathe([[0.115, -0.06], [0.11, 0.07], [0.175, 0.17], [0.155, 0.215], [0.095, 0.17]], { seg: 12, smoothing: 1 })), hole = K.weld(K.lathe([[0.095, 0.17], [0, 0.1]], { seg: 12, smoothing: 1 }));
  cache.mouth = K.place(K.merge([flat(lip, PINK), flat(hole, THROAT)]), { r: [Math.PI / 2, 0, 0] });
  cache.puff = K.tube([0, 1, 2, 3, 4, 5, 6, 7].map((i) => V3(Math.sin(i / 8 * TAU) * 0.12, Math.cos(i / 8 * TAU) * 0.12, 0)), 0.055, 0.055, { seg: 4, rings: 8, closed: true, up: V3(0, 0, 1) });
  cache.seed = K.loft([[-0.15, 0.05, 0.05], [-0.09, 0.13, 0.13], [0.03, 0.13, 0.13], [0.17, 0.03, 0.03]], { seg: 9, rings: 5 });
  return cache;
}
function build({ size = 'm' } = {}) {
  const S = shapes(), M = new K.Model('spitter'), W = K.mat('#ffffff');
  M.joint('pot'); M.joint('turn', 'pot', [0, 0.46, 0]); M.joint('stem1', 'turn'); M.joint('gulp1', 'stem1', [0, 0.14, -0.02]); M.joint('stem2', 'stem1', [0, 0.2, -0.04]); M.joint('gulp2', 'stem2', [0, 0.06, -0.01]);
  M.joint('aim', 'stem2', [0, NECK[1] - 0.66, NECK[2] + 0.04]); M.joint('head', 'aim'); M.joint('snout', 'head', MOUTH); M.socket('ember', 'snout', [0, 0, 0.17]); M.joint('puff', 'aim', [0, MOUTH[1], 0.6]);
  M.add(S.pot, K.mat('#ffffff', { finish: 'matte' }), 'pot');
  const names = ['turn', 'gulp1', 'gulp2', 'aim'], at = [0.45, 0.6, 0.72, 0.86];
  const stem = M.skin(S.stem.clone(), W, names, { name: 'stem', weight: (x, y) => { let i = 0; while (i < 2 && y > at[i + 1]) i++; const f = clamp((y - at[i]) / (at[i + 1] - at[i]), 0, 1); return { [names[i]]: 1 - f, [names[i + 1]]: f }; } });
  stem.updateWorldMatrix = function (a, b) { THREE.Object3D.prototype.updateWorldMatrix.call(this, a, b); this.bindMatrixInverse.copy(this.matrixWorld).invert(); }; // measured bounds stay right when the piece is scaled
  M.each((s, k) => { M.joint('leaf' + k, 'turn', [0, 0.02, 0.03]); if (size !== 's' || s > 0) M.add(s < 0 ? S.leafL : S.leaf, K.mat(GREEN), 'leaf' + k, { r: [0, s * -0.35, 0] }); });
  M.add(S.head, W, 'head'); M.face = M.add(S.face, K.stickerMat(face('open')).clone(), 'head', { name: 'face' });
  M.add(S.mouth, W, 'snout', { s: size === 'xl' ? [1.25, 1.25, 1.1] : 1 });
  M.puff = M.add(S.puff, K.mat('#fff3fa', { transparent: true, unique: true }), 'puff', { name: 'puff', shadow: false }); M.puff.visible = false;
  return M.bake();
}

// ---------- movement
const back = (x) => { const c = 1.9; x = clamp(x, 0, 1) - 1; return 1 + (c + 1) * x * x * x + c * x * x; };
const bump = (x, w) => Math.exp(-((x / w) ** 2));
const bend = (J, k) => { J.stem1.rotation.x += k * 0.5; J.stem2.rotation.x += k * 0.6; J.head.rotation.x -= k * 0.75; }; // + leans forward, the head stays nearly level
const fat = (j, k) => j.scale.set(k, 1, k);
const swell = (J, k) => { J.head.scale.set(1 + 0.3 * k, 1 + 0.14 * k, 1 + 0.16 * k); J.snout.scale.set(1 - 0.35 * k, 1 - 0.35 * k, 1 - 0.3 * k); };
const leaves = (J, k) => { J.leafL.rotation.z -= k; J.leafR.rotation.z += k; };
const rock = (J, a) => { J.pot.rotation.x = a; J.pot.position.y = 0.25 * Math.abs(Math.sin(a)); };
const sq = (o, k) => o.scale.set(1 + k * 0.5, 1 - k, 1 + k * 0.5);
const gulp = (J, u) => { fat(J.gulp1, 1 + 0.8 * bump(u - 0.12, 0.07)); fat(J.gulp2, 1 + 0.8 * bump(u - 0.24, 0.07)); }; // a lump climbs the stem
const FIRE = 0.6;

function animate(group, t, { anim = 'idle' } = {}) {
  const M = group.userData.model, J = M.rest(), w = K.wave; let mode = 'open'; M.puff.visible = false;
  if (anim === 'aim') { // the head snaps round to each target, the leaves arrive late
    const Q = [[0, 0], [0.75, -0.35], [-0.7, 0.12], [-0.2, -0.55]], i = Math.floor(t / 1.2) % 4, k = t % 1.2, A = Q[i], B = Q[(i + 1) % 4], f = back((k - 0.15) / 0.36), v = bump(k - 0.32, 0.12), dy = B[0] - A[0];
    J.turn.rotation.y = mix(A[0], B[0], f); J.aim.rotation.x = mix(A[1], B[1], f); J.head.rotation.z = dy * 0.18 * v; J.leafL.rotation.y = J.leafR.rotation.y = -dy * 0.3 * v; leaves(J, 0.15 * v); if (k > 0.18 && k < 0.32) mode = 'shut';
  } else if (anim === 'charge') { // gulps, leans back and holds its breath, trembling
    const u = t % 2, k = sstep(0.15, 0.8, u) * (1 - sstep(1.7, 1.95, u)), sh = k * Math.sin(t * 56) * 0.012;
    gulp(J, u); bend(J, -0.55 * k); swell(J, k); J.head.position.x += sh; leaves(J, 0.3 * k + sh * 4); if (k > 0.45) mode = 'strain';
  } else if (anim === 'spit') { // the shot leaves at FIRE
    const u = t % 2, a = u - FIRE, k = sstep(0.2, 0.52, u) * (1 - sstep(FIRE - 0.05, FIRE + 0.02, u)), go = a > -0.05 ? bump(a - 0.02, 0.07) : 0;
    const ring = a > 0.06 ? sstep(0.06, 0.13, a) * Math.exp(-(a - 0.06) * 3.6) * Math.cos((a - 0.14) * TAU * 1.7) * (1 - sstep(1.1, 1.3, a)) : 0; // 1 = thrown back
    gulp(J, u); swell(J, k); bend(J, -0.5 * k + 0.55 * go - 1.15 * ring); J.head.rotation.x -= 0.3 * ring + 0.2 * go;
    if (a > -0.04) { J.head.scale.set(1 - 0.14 * go + 0.05 * ring, 1 - 0.14 * go + 0.05 * ring, 1 + 0.2 * go - 0.08 * ring); J.snout.scale.set(1 + 0.35 * go, 1 + 0.35 * go, 1 + 0.45 * go - 0.25 * ring); }
    leaves(J, 0.3 * k - 0.45 * go + 0.5 * ring); rock(J, -0.17 * ring); mode = k > 0.4 || (a > -0.05 && a < 0.1) ? 'strain' : a >= 0.1 && a < 0.7 ? 'wide' : 'open';
    if (a > 0 && a < 0.5) { const p = a / 0.5; M.puff.visible = true; 
      // the ring flies straight on while the plant rocks back, so take the stem's bend out of it
      const m = new THREE.Matrix4(); for (const j of [J.stem1, J.stem2]) { j.updateMatrix(); m.multiply(j.matrix); } m.multiply(new THREE.Matrix4().setPosition(J.aim.position)).invert();
      J.puff.position.set(0, 0.48, 0.55 + 0.55 * Math.sqrt(p)).applyMatrix4(m); J.puff.quaternion.setFromRotationMatrix(m); J.puff.scale.setScalar(0.7 + 0.9 * Math.sqrt(p));
      M.puff.material.opacity = 0.95 * (1 - sstep(0.45, 1, p)); }
  } else if (anim === 'bounced') { // Pip lands on the head: it dips, springs up and wobbles
    const u = t % 1.6, k = u < 0.08 ? u / 0.08 : K.jelly(u - 0.08, 2.6, 4); sq(J.head, 0.38 * k); J.aim.position.y -= 0.1 * k; J.head.rotation.z = 0.12 * K.jelly(u - 0.2, 2, 3); leaves(J, -0.4 * k); sq(J.pot, 0.05 * k); if (u < 0.5) mode = 'shut';
  } else if (anim === 'stomped') { // plops into its own pot, sits there dizzy, then pops up again
    const u = t % 2.6, dn = back(u / 0.16) * (1 - back((u - 1.85) / 0.4)), hit = u > 0.1 ? K.jelly(u - 0.1, 3, 5) : 0, dz = sstep(0.2, 0.4, u) * (1 - sstep(1.7, 1.85, u));
    J.stem2.position.y -= 0.12 * dn; J.aim.position.y -= 0.13 * dn; J.aim.position.z += 0.05 * dn; sq(J.head, 0.22 * dn + 0.18 * hit); J.head.rotation.z = 0.13 * Math.sin(u * 7) * dz; J.head.rotation.y = 0.16 * Math.cos(u * 7) * dz; leaves(J, -0.35 * dn + 0.2 * hit); sq(J.pot, 0.07 * hit); if (u > 0.05 && u < 1.85) mode = 'dizzy';
  } else { // a nervous look left and right
    const u = t % 5, look = 0.35 * (back((u - 0.9) / 0.4) - 2 * back((u - 2.3) / 0.5) + back((u - 3.9) / 0.4)), br = w(t, 0.4);
    J.head.rotation.y = look; J.stem1.rotation.z = 0.05 * w(t, 0.2) - look * 0.12; J.head.rotation.z = -look * 0.15; sq(J.head, 0.025 * br); leaves(J, 0.07 * w(t, 0.4, -0.15)); if ((u > 0.88 && u < 1.02) || (u > 2.3 && u < 2.44) || (u > 4.5 && u < 4.62)) mode = 'shut';
  }
  const m = face(mode); if (M.face.material.map !== m) M.face.material.map = m;
}

// what it spits: one plain yellow seed
export function buildSeed() { const M = new K.Model('spitter_seed'); M.joint('spin', null, [0, 0.13, 0]); M.add(shapes().seed, K.mat(SEED), 'spin', { r: [Math.PI / 2, 0, 0] }); return M.bake(); }
const shot = {
  build(o) { const g = new THREE.Group(), a = build(o), b = buildSeed(); g.add(a, b); g.userData = { a, b, model: a.userData.model }; return g; },
  animate(g, t) { const { a, b } = g.userData, f = t % 2 - FIRE; animate(a, t, { anim: 'spit' }); b.visible = f > 0 && f < 0.7; b.position.set(0, 0.81 - 0.9 * f * f, 0.8 + 3.4 * Math.max(0, f)); b.rotation.x = 0.5 * f; },
};
const hitbox = ({ size = 'm' } = {}) => [
  { type: 'cylinder', size: [0.36, 0.36], note: 'the pot' }, { type: 'cylinder', size: [0.47, 0.16], pos: [0, 0.35, 0], note: 'the rim' }, { type: 'cylinder', size: [0.09, 0.32], pos: [0, 0.5, -0.03], note: 'the stem' },
  { type: 'sphere', size: [0.36], pos: [0, 1.13, -0.05], bouncy: true, note: 'the head: landing here bounces Pip. Moves with the joint "head"' },
  { type: 'box', size: size === 'xl' ? [0.46, 0.46, 0.24] : [0.37, 0.37, 0.22], pos: [0, size === 'xl' ? 0.72 : 0.765, 0.36], note: 'the mouth: turns with the head' },
];
export default {
  id: 'enemy_turret', label: 'Spitter', family: 'Enemies',
  blurb: 'Much plainer: a round magenta head with a pink trumpet mouth, a stem, two leaves and a plain clay pot. The petals, painted band and angry look are gone, and the worried eyes of the original are back.',
  build, animate, anims: ['idle', 'aim', 'charge', 'spit', 'bounced', 'stomped'], hitbox,
  sizes: { s: { scale: 0.6, label: 'Tiny Spitter', note: 'One leaf.' }, l: { scale: 1.6, label: 'Big Spitter', note: 'The same model, larger and slower.' }, xl: { scale: 2.5, label: 'Huge Spitter', note: 'A wider mouth.' } },
  views: [{ label: 'Spitter' }, { label: 'A whole shot', ...shot, anims: ['spit'] }],
  bounce: 'The head squashes and dips on its stem, springs up and wobbles, and the leaves flap.',
  notes: 'After animate, set joint "turn" (rotation.y) to face Pip and "aim" (rotation.x, minus is up) to tilt. In "spit" the shot leaves at 0.6 s from the socket "ember". The seed is the exported buildSeed(). "stomped" recovers only so the gallery can loop.',
};
