// Baker: a pear-shaped person in white with a puffy hat and a big moustache. Second round, plain as a New Leaf neighbour (dev/remodel/DETAIL.md).
import * as K from '../kit.js';
import { folkRig, folkPose, blink } from '../folk.js';
import first from './_r1_npc_meadow_baker.js';
const { V3 } = K;
const WHITE = '#fff6e6', BROWN = '#8a4b22', SKIN = '#ffc997', INK = '#22182a', CRUST = '#e39a3f';
const faces = {};
const face = (shut) => faces[shut] ||= K.sticker(128, (g) => { for (const s of [-1, 1]) { K.oval(g, s * 0.98, -0.42, 0.22, 0.15, '#ff9f86'); if (shut) K.line(g, [[s * 0.34, 0.04], [s * 0.52, -0.08, s * 0.7, 0.04]], INK, 0.1); else { K.oval(g, s * 0.52, 0.02, 0.17, 0.3, INK); K.oval(g, s * 0.52 + 0.05, 0.15, 0.06, 0.09, '#fff'); } } }, 1.4);
const cache = {};
function shapes() {
  if (cache.body) return cache; const C = cache;
  C.body = K.shadeBelow(K.loft([[0.26, 0.3, 0.28], [0.34, 0.45, 0.43], [0.52, 0.5, 0.48], [0.78, 0.38, 0.36], [1.02, 0.2, 0.19]], { seg: 14, rings: 6 }), 0.2, 0.7, 0.82);
  C.scarf = K.loft([[0.9, 0.22, 0.21], [0.95, 0.33, 0.32], [1.05, 0.31, 0.3], [1.11, 0.16, 0.16]], { seg: 10, rings: 3, capA: false, capB: false });
  C.head = K.loft([[1.02, 0.17, 0.16], [1.07, 0.33, 0.3], [1.24, 0.42, 0.37], [1.43, 0.4, 0.35], [1.6, 0.3, 0.27]], { seg: 13, rings: 6 });
  C.face = K.patch(C.head, { cy: 1.36, w: 0.72, h: 0.514 });
  C.nose = K.place(K.ball(0.09, 0.08, 0.09, 6), { p: [0, 1.3, 0.4] });
  C.tash = K.tube([V3(-0.3, 1.25, 0.3), V3(-0.14, 1.19, 0.4), V3(0, 1.22, 0.415), V3(0.14, 1.19, 0.4), V3(0.3, 1.25, 0.3)], (v) => 0.02 + 0.06 * Math.pow(Math.sin(Math.PI * v), 0.7), (v) => 0.02 + 0.045 * Math.pow(Math.sin(Math.PI * v), 0.7), { seg: 5, rings: 8, up: V3(0, 0, 1) });
  C.hat = K.loft([[1.47, 0.41, 0.37], [1.6, 0.4, 0.36], [1.66, 0.46, 0.42], [1.84, 0.53, 0.49, -0.02], [2.02, 0.36, 0.33, -0.03], [2.07, 0.12, 0.12, -0.03]], { seg: 13, rings: 6 });
  C.shoe = K.lumpy(K.ball(0.14, 0.12, 0.2, 7), (v) => { v.y = Math.max(v.y, -0.06) + 0.06; v.z += 0.05; });
  C.leg = K.loft([[0.08, 0.1, 0.1], [0.4, 0.12, 0.12]], { seg: 5, rings: 1, capA: false, capB: false });
  C.loaf = K.lumpy(K.ball(0.24, 0.13, 0.13, 7), (v) => { v.y = Math.max(v.y, -0.07); });
  return C;
}
function build() {
  const C = shapes(), M = new K.Model('baker'), D = folkRig(M, { hip: 0.42, neck: 1.04, shX: 0.33, shY: 0.88, upper: 0.17, fore: 0.17, hipX: 0.17, thigh: 0.14, ankle: 0.12, armOut: 0.55 });
  const sp = [0, -D.hip - 0.02, 0], hd = [0, -D.neck, 0], white = K.mat(WHITE), brown = K.mat(BROWN), skin = K.mat(SKIN);
  M.add(C.body, white, 'spine', { p: sp }); M.add(C.scarf, K.mat('#3f8fe0'), 'spine', { p: sp });
  M.add(C.head, skin, 'head', { p: hd }); M.add(C.nose, K.mat('#ff9d76'), 'head', { p: hd }); M.add(C.tash, brown, 'head', { p: hd }); M.face = M.add(C.face, K.stickerMat(face(false)).clone(), 'head', { p: hd, name: 'face' });
  M.joint('hat', 'head', [0, 1.5 - D.neck, 0], [-0.06, 0, 0.05]); M.add(C.hat, white, 'hat', { p: [0, -1.5, 0] });
  const arms = [], names = []; M.each((s, k) => {
    M.add(C.shoe, brown, 'foot' + k, { p: [0, -D.ankle, 0] }); M.add(C.leg, brown, 'leg' + k, { p: [0, -D.hip, 0] });
    const y = D.shY, x = s * D.shX; arms.push(K.tube([V3(x - s * 0.06, y + 0.03, 0), V3(x, y - 0.1, 0), V3(x, y - 0.22, 0), V3(x, y - 0.33, 0)], (v) => 0.1 + 0.015 * v, 0.1, { seg: 7, rings: 3, up: V3(0, 0, 1) })); names.push('arm' + k, 'fore' + k);
    M.add(K.ball(0.1, 0.11, 0.1, 6), skin, 'hand' + k, { p: [0, -0.05, 0] });
  });
  M.root.updateMatrixWorld(true); M.skin(K.merge(arms), white, names, { weight: (x, y) => { const k = x < 0 ? 'L' : 'R', w = K.sstep(D.shY - 0.1, D.shY - 0.24, y); return { ['arm' + k]: 1 - w, ['fore' + k]: w }; } });
  M.joint('loaf', 'handL', [0, -0.1, 0.12]); M.add(C.loaf, K.mat(CRUST), 'loaf'); M.socket('hatTop', 'hat', [0, 0.53, 0]); return M.bake();
}
function animate(group, t, { anim = 'idle' } = {}) {
  const M = group.userData.model, bake = anim === 'bake', J = folkPose(M, t, bake ? 'idle' : anim, { hold: 'L', holdX: -0.6 }); let up = 0;
  J.hat.rotation.z += 0.03 * K.wave(t, 0.5); J.loaf.rotation.x = 1.3;
  if (bake) { const u = t % 2, j = K.clamp((u - 0.5) / 0.8, 0, 1); up = 4 * j * (1 - j) * 0.5; J.armL.rotation.x -= 0.35 * Math.sin(Math.min(1, u / 0.5) * Math.PI); J.loaf.position.z += up; J.loaf.rotation.x += j * K.TAU; J.head.rotation.x = -up * 0.5; }
  if (anim === 'bounced') { const k = K.jelly(t % 1.6, 2.8, 3.4); J.hat.scale.set(1 + k * 0.25, 1 - k * 0.5, 1 + k * 0.25); }
  const m = face(blink(t) || (anim === 'bounced' && t % 1.6 < 0.4)); if (M.face.material.map !== m) M.face.material.map = m;
}
export default {
  id: 'npc_meadow_baker', label: 'Baker', family: 'Townsfolk',
  blurb: 'Much plainer than the first round: a pear-shaped body in white, a puffy hat, a big brown moustache, a blue neckerchief and one loaf. The apron, tray, cup, rolling pin and trims are gone.',
  build, animate, anims: ['idle', 'talk', 'wave', 'bake', 'walk', 'bounced'], views: [{ label: 'Simpler' }, { label: 'First round', build: first.build, animate: first.animate, anims: first.anims, hitbox: first.hitbox }],
  hitbox: [{ type: 'cylinder', size: [0.47, 1.02], note: 'body' }, { type: 'cylinder', size: [0.39, 0.5], pos: [0, 1.02, 0], note: 'head' }, { type: 'cylinder', size: [0.44, 0.48], pos: [0, 1.52, 0], bouncy: true, note: 'hat: landing here bounces Pip' }],
  bounce: 'The hat squashes flat and springs back up, and the baker blinks and wobbles.', notes: 'Standard townsfolk joints (folk.js) plus hat and loaf. Hide the loaf by scaling its joint to 0.',
};
