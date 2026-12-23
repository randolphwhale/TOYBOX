// Wobbler: a grumpy plum with feet. Second round, plain as a real 3DS enemy (see dev/remodel/DETAIL.md): body, face, two feet, sprout.
import * as K from '../kit.js';
import first from './_r1_enemy_walker.js';
const { V3, clamp, sstep } = K;
const PURPLE = '#a04fe0', ORANGE = '#ff9a2e', GREEN = '#4cc23e', INK = '#2a1238';

// the whole face is one picture: eyes, brows, mouth, cheeks. brow: 1 heavy grumpy lids, -1 worried brows
const faces = new Map();
function face(mode, brow) {
  const key = mode + brow; if (faces.has(key)) return faces.get(key);
  const tex = K.sticker(128, (g) => {
    for (const s of [-1, 1]) {
      K.oval(g, s * 1.0, -0.24, 0.19, 0.13, '#ff86b0');
      if (mode === 'shut') K.line(g, [[s * 0.22, 0.24], [s * 0.45, 0.12, s * 0.68, 0.24]], INK, 0.09);
      else if (mode === 'dizzy') { K.line(g, [[s * 0.45 - 0.17, 0.4], [s * 0.45 + 0.17, 0.06]], INK, 0.1); K.line(g, [[s * 0.45 - 0.17, 0.06], [s * 0.45 + 0.17, 0.4]], INK, 0.1); }
      else { g.save(); if (brow > 0 && mode === 'open') { g.beginPath(); g.moveTo(s * 0.02, -0.4); g.lineTo(s * 0.02, 0.3); g.lineTo(s * 0.9, 0.44); g.lineTo(s * 0.9, -0.4); g.clip(); } const h = mode === 'wide' ? 0.46 : 0.4; K.oval(g, s * 0.45, 0.24, 0.29, h, '#ffffff'); K.oval(g, s * 0.38, 0.2, 0.15, 0.24, INK); K.oval(g, s * 0.38 + 0.05, 0.31, 0.055, 0.07, '#ffffff'); g.restore(); }
      if (brow > 0 && mode === 'open') K.line(g, [[s * 0.15, 0.32], [s * 0.77, 0.42]], INK, 0.1);
      else if (brow < 0 && mode !== 'dizzy') K.line(g, [[s * 0.24, 0.88], [s * 0.7, 0.74]], INK, 0.1);
    }
    if (mode === 'wide' || mode === 'dizzy') K.oval(g, 0, -0.42, 0.13, 0.16, INK); else K.line(g, [[-0.22, -0.5], [0, -0.3, 0.22, -0.5]], INK, 0.1);
  }, 1.4);
  faces.set(key, tex); return tex;
}
const cache = {};
function shapes() {
  if (cache.body) return cache;
  const body = K.loft([[0.1, 0.24, 0.22], [0.15, 0.42, 0.39], [0.34, 0.51, 0.48], [0.6, 0.47, 0.45], [0.83, 0.33, 0.32], [0.93, 0.14, 0.14]], { seg: 16, rings: 9 });
  cache.face = K.patch(body, { cy: 0.49, w: 0.96, h: 0.69 });
  cache.body = K.gradY(body, 0.1, 0.95, '#7d35b8', '#b566f0');
  cache.foot = K.lumpy(K.ball(0.14, 0.11, 0.19, 8), (v) => { v.y = Math.max(v.y, -0.05) + 0.05; v.x *= 1 + v.z * 0.7; });
  cache.leaf = K.tube([V3(0, 0, 0), V3(0.1, 0.09, 0), V3(0.24, 0.13, 0), V3(0.36, 0.09, 0)], (v) => 0.02 + 0.11 * Math.sin(Math.PI * Math.min(1, v * 1.02)), 0.028, { seg: 6, rings: 5, up: V3(0, 1, 0) });
  cache.stem = K.loft([[0, 0.03, 0.03], [0.12, 0.024, 0.024]], { seg: 5, rings: 1, capA: false });
  return cache;
}
const BROW = { s: -1, m: 1, l: 1, xl: 1 };
function build({ size = 'm' } = {}) {
  const S = shapes(), M = new K.Model('wobbler'), xl = size === 'xl';
  M.joint('hips'); M.joint('body', 'hips', [0, 0.1, 0]); M.joint('sprout', 'body', [0, 0.8, 0], [0, 0, -0.08]);
  M.add(S.body, K.mat('#ffffff'), 'body', { p: [0, -0.1, 0] });
  M.face = M.add(S.face, K.stickerMat(face('open', BROW[size])).clone(), 'body', { p: [0, -0.1, 0], name: 'face' }); M.brow = BROW[size];
  M.each((s, k) => { M.joint('foot' + k, null, [s * 0.2, 0, 0.1], [0, s * 0.18, 0]); M.add(S.foot, K.mat(ORANGE), 'foot' + k); });
  M.add(S.stem, K.mat(GREEN), 'sprout'); for (const a of size === 's' ? [0.25] : xl ? [0.3, Math.PI - 0.3, Math.PI * 1.5] : [0.3, Math.PI - 0.3]) M.add(S.leaf, K.mat(GREEN), 'sprout', { p: [0, 0.1, 0], r: [0, a, 0], s: 1.05 });
  M.socket('hatTop', 'body', [0, 0.83, 0]); return M.bake();
}
function animate(group, t, { anim = 'idle' } = {}) {
  const M = group.userData.model, J = M.rest(), sq = (k) => J.body.scale.set(1 + k * 0.5, 1 - k, 1 + k * 0.5); let mode = (t % 3.3) < 0.12 ? 'shut' : 'open';
  if (anim === 'walk' || anim === 'chase') {
    const fast = anim === 'chase', p = t * (fast ? 2.6 : 1.6) * K.TAU, s = Math.sin(p);
    J.hips.rotation.z = s * 0.12; J.hips.rotation.x = fast ? 0.18 : 0; J.hips.position.y = Math.abs(Math.cos(p)) * 0.04; sq(0.06 * Math.cos(p * 2)); J.sprout.rotation.z -= s * 0.3; J.sprout.rotation.x = fast ? -0.4 : 0;
    for (const [k, q] of [['L', 0], ['R', Math.PI]]) { J['foot' + k].position.z += Math.cos(p + q) * 0.13; J['foot' + k].position.y += Math.max(0, -Math.sin(p + q)) * 0.1; }
  } else if (anim === 'alert') {
    const u = t % 1.8, j = clamp((u - 0.2) / 0.4, 0, 1), y = 4 * j * (1 - j) * 0.35; J.hips.position.y = y; for (const k of 'LR') J['foot' + k].position.y = y * 0.8; sq(u < 0.2 ? Math.sin(u / 0.2 * Math.PI) * 0.18 : j < 1 ? -0.1 : 0.22 * K.jelly(u - 0.6, 3.5, 5)); if (u < 0.95) mode = 'wide';
  } else if (anim === 'stomped') {
    const u = t % 2.4, f = sstep(0.3, 0.37, u) * (1 - sstep(2, 2.15, u)); sq(0.72 * f + 0.12 * K.jelly(u - 2.15, 4, 7)); J.hips.position.y = -0.06 * f; J.sprout.scale.y = 1 + 1.6 * f; for (const [k, s] of [['L', -1], ['R', 1]]) { J['foot' + k].position.x += s * 0.14 * f; J['foot' + k].position.z += 0.2 * f; } if (u > 0.3 && u < 2.15) mode = 'dizzy';
  } else if (anim === 'bounced') {
    const u = t % 1.6, k = u < 0.08 ? 0.5 * u / 0.08 : 0.5 * K.jelly(u - 0.08, 2.7, 4); sq(k); J.sprout.rotation.z += 0.5 * K.jelly(u - 0.15, 2.4, 3); if (u < 0.5) mode = 'shut';
  } else { sq(0.03 * K.wave(t, 0.7)); J.hips.rotation.z = 0.03 * K.wave(t, 0.35); J.sprout.rotation.z += 0.08 * K.wave(t, 0.7, -0.15); }
  const m = face(mode, M.brow); if (M.face.material.map !== m) M.face.material.map = m;
}
const plain = { label: 'Simpler' }, before = { label: 'First round', build: first.build, animate: first.animate, anims: first.anims, hitbox: first.hitbox };
export default {
  id: 'enemy_walker', label: 'Wobbler', family: 'Enemies',
  blurb: 'Much plainer than the first round: a plum-shaped body, two feet, a sprout and a painted grumpy face, and nothing else. It keeps the old colours.',
  build, animate, anims: ['idle', 'walk', 'alert', 'chase', 'stomped', 'bounced'], views: [plain, before],
  hitbox: [{ type: 'cylinder', size: [0.45, 0.5], pos: [0, 0.12, 0], bouncy: true, note: 'body' }, { type: 'cylinder', size: [0.33, 0.28], pos: [0, 0.62, 0], bouncy: true, note: 'top: stomp here' }, { type: 'box', size: [0.6, 0.15, 0.4], pos: [0, 0, 0.1], note: 'feet' }],
  sizes: { s: { scale: 0.6, label: 'Tiny Wobbler', note: 'One leaf and a worried look.' }, l: { scale: 1.6, label: 'Big Wobbler', note: 'The same model, larger and slower.' }, xl: { scale: 2.5, label: 'Huge Wobbler', note: 'Three leaves.' } },
  bounce: 'The body squashes flat, springs up and wobbles, and the sprout swings.',
  notes: 'Joints: hips, body (squash), sprout, footL, footR. Socket hatTop. "stomped" recovers at 2 s only so the gallery can loop.',
};
