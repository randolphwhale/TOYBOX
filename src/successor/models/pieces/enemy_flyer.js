// Flit: a teal egg that flies on a leaf. Plain as a real 3DS enemy (see dev/remodel/DETAIL.md): body with a painted face, beak, two wings, two feet, propeller.
import * as K from '../kit.js';
const { V3, TAU, clamp, sstep } = K;
const PINK = '#ff7fb6', ORANGE = '#ff9a2e', INK = '#17222e', LEAF = { s: '#5fc93a', m: '#5fc93a', l: '#f2c12e', xl: '#f0702a' };
const MID = 0.42, FLY = 0.3; // middle of the body; how high the feet hang while it flies

// two big round eyes, as on the original, looking a little inward
const faces = {};
const face = (mode) => faces[mode] ||= K.sticker(128, (g) => {
  for (const s of [-1, 1]) {
    const x = s * 0.56;
    if (mode === 'shut') K.line(g, [[x - 0.3, 0.02], [x, -0.2, x + 0.3, 0.02]], INK, 0.12);
    else if (mode === 'dizzy') { K.line(g, [[x - 0.22, 0.22], [x + 0.22, -0.22]], INK, 0.13); K.line(g, [[x - 0.22, -0.22], [x + 0.22, 0.22]], INK, 0.13); }
    else { const k = mode === 'wide' ? 1.12 : 1; K.oval(g, x, 0, 0.48 * k, 0.56 * k, '#ffffff'); K.oval(g, x - s * 0.09, -0.03, 0.26, 0.33, INK); K.oval(g, x - s * 0.09 + 0.09, 0.12, 0.09, 0.11, '#ffffff'); }
  }
}, 1.8);
const cache = {};
function shapes() {
  if (cache.body) return cache;
  const body = K.loft([[0.05, 0.16, 0.15], [0.1, 0.27, 0.26], [0.27, 0.375, 0.36], [0.47, 0.345, 0.335], [0.66, 0.22, 0.215], [0.74, 0.08, 0.08]], { seg: 14, rings: 8 });
  body.translate(0, -MID, 0);
  cache.face = K.patch(body, { cy: 0.5 - MID, w: 0.63, h: 0.35 });
  cache.body = K.gradY(body, 0.05 - MID, 0.7 - MID, '#13918f', '#2fd3c2');
  cache.beak = K.tube([V3(0, 0, -0.04), V3(0, 0.005, 0.03), V3(0, -0.02, 0.1)], (v) => 0.075 * Math.sqrt(1 - 0.93 * v * v), (v) => 0.055 * Math.sqrt(1 - 0.93 * v * v), { seg: 6, rings: 3 });
  cache.foot = K.loft([[0, 0.062, 0.095, 0.035], [0.04, 0.066, 0.1, 0.035], [0.1, 0.03, 0.04, 0]], { seg: 6, rings: 2 });
  cache.wing = K.tube([V3(-0.05, -0.01, 0), V3(0.05, 0.02, -0.01), V3(0.13, 0.07, -0.035), V3(0.18, 0.13, -0.07)], (v) => 0.095 * Math.pow(Math.sin(Math.PI * (0.1 + v * 0.87)), 0.7), (v) => 0.04 - 0.024 * v, { seg: 5, rings: 6, up: V3(0, 0, 1) });
  cache.wingL = K.mirrorX(cache.wing);
  cache.leaf = K.tube([V3(0, 0, 0), V3(0.14, 0.04, 0), V3(0.32, 0.06, 0), V3(0.46, 0.03, 0)], (v) => 0.125 * Math.pow(Math.sin(Math.PI * (0.04 + v * 0.915)), 0.75), (v) => 0.024 - 0.012 * v, { seg: 5, rings: 5, up: V3(0, 1, 0.3) });
  cache.stem = K.loft([[0, 0.032, 0.032], [0.13, 0.026, 0.026]], { seg: 5, rings: 1, capA: false });
  return cache;
}
function build({ size = 'm' } = {}) {
  const S = shapes(), M = new K.Model('flit'), leaf = K.mat(LEAF[size] || LEAF.m);
  M.joint('fly'); M.joint('body', 'fly', [0, MID, 0]); M.joint('rotor', 'body', [0, 0.72 - MID, 0]);
  M.add(S.body, K.mat('#ffffff'), 'body');
  M.face = M.add(S.face, K.stickerMat(face('open')).clone(), 'body', { name: 'face' });
  M.joint('beak', 'body', [0, 0.37 - MID, 0.335]); M.add(S.beak, K.mat(ORANGE), 'beak', { shadow: false });
  M.each((s, k) => {
    M.joint('wing' + k, 'body', [s * 0.335, 0.4 - MID, -0.03]); M.add(s < 0 ? S.wingL : S.wing, K.mat(PINK), 'wing' + k);
    M.joint('foot' + k, 'body', [s * 0.12, 0.08 - MID, 0.03], [0, s * 0.2, 0]); M.add(S.foot, K.mat(ORANGE), 'foot' + k, { p: [0, -0.08, 0] });
  });
  M.add(S.stem, leaf, 'rotor'); for (const a of size === 's' ? [0] : [0, Math.PI]) M.add(S.leaf, leaf, 'rotor', { p: [0, 0.115, 0], r: [0, a, 0], shadow: false });
  M.socket('hatTop', 'body', [0, 0.72 - MID, 0]); return M.bake();
}
function animate(group, t, { anim = 'idle' } = {}) {
  const M = group.userData.model, J = M.rest(), W = (hz, ph) => K.wave(t, hz, ph), lift = group.userData.lift ?? FLY;
  let mode = t % 3.4 > 3.27 ? 'shut' : 'open', y = lift, sq = 0, pitch = 0, roll = 0, spin = t * 14 + 1.1, flap = 0, kick = 0, tip = 0;
  if (anim === 'alert') { // dips, pops up and shakes, propeller racing
    const u = t % 1.5, up = sstep(0.18, 0.4, u) * (1 - sstep(1.25, 1.5, u)), dip = Math.sin(clamp(u / 0.25, 0, 1) * Math.PI);
    y += 0.18 * up - 0.07 * dip; sq = 0.14 * dip - 0.07 * up; pitch = -0.2 * up; roll = 0.045 * up * Math.sin(t * 58); spin = t * 40; flap = 0.5 * Math.sin(t * 60); kick = 0.4 * up; if (up > 0.2) mode = 'wide';
  } else if (anim === 'swoop') { // leans back, then nose down with wings swept and feet trailing
    const back = Math.sin(clamp(t / 0.22, 0, 1) * Math.PI), go = sstep(0.12, 0.34, t);
    pitch = 0.62 * go - 0.3 * back + 0.03 * W(3); roll = 0.06 * W(1.6) * go; y += 0.06 * back; sq = 0.1 * back - 0.13 * go; spin = t * 30; flap = 0.7 * go + 0.12 * W(8); kick = 0.8 * go;
  } else if (anim === 'stomped') { // squashed, drops, bounces once, sits dizzy
    const u = t % 2.8, a = Math.max(0, u - 0.3), back = sstep(2.45, 2.8, u), f = clamp((a - 0.1) / 0.24, 0, 1), land = a - 0.34, on = (a > 0 ? 1 : 0) * (1 - back);
    const hop = land > 0 && land < 0.24 ? 0.08 * 4 * (land / 0.24) * (1 - land / 0.24) : 0;
    sq = on * (land > 0 ? 0.16 + 0.3 * K.jelly(land, 3.2, 6) : 0.5 * Math.exp(-a * 8)); y = lift * (1 - f * f * (1 - back)) + hop - (land > 0 ? sq * (MID - 0.03) * on : 0);
    spin = 14 * (u < 0.3 ? u : 0.3 + (1 - Math.exp(-a * 3)) / 3) + (TAU * 2 - 14 * (0.3 + 1 / 3)) * sstep(0, 2.5, a); roll = land > 0 ? 0.08 * W(0.9) * on : 0; flap = -0.7 * on; tip = 0.28 * on; if (on > 0.4) mode = 'dizzy';
  } else if (anim === 'bounced') { // Pip lands on the leaf: it sinks, pancakes and springs back
    const u = t % 1.6, k = (u < 0.1 ? Math.sin(u / 0.1 * Math.PI / 2) : K.jelly(u - 0.1, 2.6, 3.8)) * (1 - sstep(1.2, 1.6, u));
    y -= 0.16 * k; sq = 0.38 * k; flap = 0.7 * k; kick = 0.4 * k; if (u < 0.45) mode = 'shut';
  } else { y += 0.045 * W(0.5); pitch = 0.05 * W(0.5, -0.18); roll = 0.06 * W(0.25); sq = 0.025 * W(0.5, 0.3); flap = 0.35 * Math.sin(t * 16); kick = 0.15 * W(0.5, -0.25); }
  J.fly.position.y = y; J.body.rotation.set(pitch, 0, roll); K.squash(J.body, sq);
  J.rotor.rotation.set(-pitch * 0.4, spin, tip); J.rotor.scale.set(1 / (1 + sq * 0.5), 1 / (1 - sq), 1 / (1 + sq * 0.5));
  J.wingL.rotation.z = -flap; J.wingR.rotation.z = flap; J.footL.rotation.x = kick + 0.1 * W(0.9); J.footR.rotation.x = kick - 0.1 * W(0.9); if (mode === 'dizzy') J.footL.rotation.x = J.footR.rotation.x = 0;
  const m = face(mode); if (M.face.material.map !== m) M.face.material.map = m;
}
export default {
  id: 'enemy_flyer', label: 'Flit', family: 'Enemies', old: 'enemy_flyer',
  blurb: 'A teal egg that flies on a leaf. The feather tufts, bib and angry brows are gone, and the big round eyes of the original are back.',
  build, animate, anims: ['idle', 'alert', 'swoop', 'stomped', 'bounced'],
  hitbox: [
    { type: 'cylinder', size: [0.35, 0.42], pos: [0, FLY + 0.07, 0], note: 'body: touching it hurts' },
    { type: 'cylinder', size: [0.27, 0.23], pos: [0, FLY + 0.49, 0], bouncy: true, note: 'top of the head: stomp here' },
    { type: 'cylinder', size: [0.44, 0.14], pos: [0, FLY + 0.74, 0], bouncy: true, note: 'propeller: also a stomp' },
  ],
  sizes: { s: { scale: 0.6, label: 'Tiny Flit', note: 'One leaf blade.' }, l: { scale: 1.6, label: 'Big Flit', note: 'Yellow leaf.' }, xl: { scale: 2.5, label: 'Huge Flit', note: 'Orange autumn leaf.' } },
  bounce: 'The whole bird sinks, squashes flat and springs back while its wings flick up.',
  notes: 'Joints: fly (height), body (tilt and squash), rotor (rotation.y is the spin), beak, wingL, wingR, footL, footR. Socket hatTop. At rest the feet are at y = 0; the animations hold it 0.3 m up. If the game sets the height itself, set group.userData.lift = 0 and lower the hitbox by 0.3. Start swoop and stomped at t = 0. "stomped" recovers at 2.45 s only so the gallery can loop. The warning glow is left to the game. The leaves cast no shadow, so nothing flickers on the face.',
};
