// Wobbler: a plum with feet. Plain as a real 3DS enemy (see dev/remodel/DETAIL.md): body, face, two feet, sprout.
import * as K from '../kit.js';
const { V3, clamp, sstep } = K;
const PURPLE = '#a04fe0', ORANGE = '#ff9a2e', GREEN = '#4cc23e', INK = '#2a1238';

// the whole face is one picture, with the same friendly look as the original: big round eyes, a small open mouth, pink cheeks
const faces = {};
const face = (mode) => faces[mode] ||= K.sticker(128, (g) => {
  for (const s of [-1, 1]) {
    K.oval(g, s * 1.0, -0.2, 0.19, 0.13, '#ff86b0');
    if (mode === 'shut') K.line(g, [[s * 0.25, 0.22], [s * 0.47, 0.1, s * 0.69, 0.22]], INK, 0.09);
    else if (mode === 'dizzy') { K.line(g, [[s * 0.45 - 0.17, 0.4], [s * 0.45 + 0.17, 0.06]], INK, 0.1); K.line(g, [[s * 0.45 - 0.17, 0.06], [s * 0.45 + 0.17, 0.4]], INK, 0.1); }
    else { const k = mode === 'wide' ? 1.12 : 1; K.oval(g, s * 0.47, 0.26, 0.31 * k, 0.41 * k, '#ffffff'); K.oval(g, s * 0.42, 0.22, 0.17, 0.25, INK); K.oval(g, s * 0.42 + 0.06, 0.33, 0.06, 0.08, '#ffffff'); }
  }
  K.oval(g, 0, -0.36, mode === 'wide' ? 0.14 : 0.12, mode === 'wide' ? 0.17 : 0.085, INK);
}, 1.4);
const cache = {};
export const SKIN = ['#7d35b8', '#b566f0'], DESIGN = { body: SKIN[1], shoes: ORANGE, sprout: GREEN }; // the plum from its foot to its top
function shapes() {
  if (cache.body) return cache;
  const body = K.loft([[0.1, 0.24, 0.22], [0.15, 0.42, 0.39], [0.34, 0.51, 0.48], [0.6, 0.47, 0.45], [0.83, 0.33, 0.32], [0.93, 0.14, 0.14]], { seg: 16, rings: 9 });
  cache.face = K.patch(body, { cy: 0.49, w: 0.96, h: 0.69 });
  cache.plum = body; cache.body = K.gradY(body.clone(), 0.1, 0.95, ...SKIN);
  cache.foot = K.loft([[0, 0.14, 0.225, 0.03], [0.045, 0.175, 0.265, 0.03], [0.12, 0.17, 0.25, 0.02], [0.2, 0.125, 0.17, -0.02], [0.25, 0.06, 0.08, -0.04]], { seg: 12, rings: 6 }); // a round shoe, planted under the body with the toe out in front
  cache.leaf = K.tube([V3(0, 0, 0), V3(0.1, 0.09, 0), V3(0.24, 0.13, 0), V3(0.36, 0.09, 0)], (v) => 0.02 + 0.11 * Math.sin(Math.PI * Math.min(1, v * 1.02)), 0.028, { seg: 6, rings: 5, up: V3(0, 1, 0) });
  cache.stem = K.loft([[0, 0.03, 0.03], [0.12, 0.024, 0.024]], { seg: 5, rings: 1, capA: false });
  return cache;
}
// colors: { skin: [foot, top], shoes, sprout }, any of them
function build({ size = 'm', colors = {} } = {}) {
  const S = shapes(), M = new K.Model('wobbler'), xl = size === 'xl', leaf = K.mat(colors.sprout || GREEN);
  M.joint('hips'); M.joint('body', 'hips', [0, 0.17, 0]); M.joint('sprout', 'body', [0, 0.8, 0], [0, 0, -0.08]);
  M.add(colors.skin ? K.gradY(S.plum.clone(), 0.1, 0.95, ...colors.skin) : S.body, K.mat('#ffffff'), 'body', { p: [0, -0.1, 0] });
  M.face = M.add(S.face, K.stickerMat(face('open')).clone(), 'body', { p: [0, -0.1, 0], name: 'face' });
  M.each((s, k) => { M.joint('foot' + k, null, [s * 0.225, 0, 0.04], [0, s * 0.2, 0]); M.add(S.foot, K.mat(colors.shoes || ORANGE), 'foot' + k); });
  M.add(S.stem, leaf, 'sprout'); for (const a of size === 's' ? [0.25] : xl ? [0.3, Math.PI - 0.3, Math.PI * 1.5] : [0.3, Math.PI - 0.3]) M.add(S.leaf, leaf, 'sprout', { p: [0, 0.1, 0], r: [0, a, 0], s: 1.05 });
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
  const m = face(mode); if (M.face.material.map !== m) M.face.material.map = m;
}
export { face };
export default {
  id: 'enemy_walker', label: 'Wobbler', family: 'Enemies',
  blurb: 'A plum with big round shoes, a sprout and a painted face, with the friendly look of the original.',
  build, animate, anims: ['idle', 'walk', 'alert', 'chase', 'stomped', 'bounced'],
  hitbox: [{ type: 'cylinder', size: [0.45, 0.5], pos: [0, 0.19, 0], bouncy: true, note: 'body' }, { type: 'cylinder', size: [0.33, 0.28], pos: [0, 0.69, 0], bouncy: true, note: 'top: stomp here' }, { type: 'box', size: [0.8, 0.19, 0.54], pos: [0, 0, 0.06], note: 'feet' }],
  sizes: { s: { scale: 0.6, label: 'Tiny Wobbler', note: 'One leaf.' }, l: { scale: 1.6, label: 'Big Wobbler', note: 'The same model, larger and slower.' }, xl: { scale: 2.5, label: 'Huge Wobbler', note: 'Three leaves.' } },
  bounce: 'The body squashes flat, springs up and wobbles, and the sprout swings.',
  notes: 'Joints: hips, body (squash), sprout, footL, footR. Socket hatTop. "stomped" recovers at 2 s only so the gallery can loop.',
};
