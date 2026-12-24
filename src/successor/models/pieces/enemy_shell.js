// Shellby: a shy face under a bell. Second round, plain as the Wobbler (dev/remodel/DETAIL.md): shell with rim and knob, head, two feet.
// Out, the shell tips back on its rear edge and the head looks out under the brim. In, the same shell drops flat and is shut all round.
import * as K from '../kit.js';
const { V3, clamp, mix, sstep, THREE } = K;
const BLUE = '#3f86f5', YELLOW = '#ffc928', CREAM = '#ffe4b3', TAN = '#f2a35a', INK = '#1d2147';
const EDGE = 0.5, LOW = 0.075, TIP = 0.36; // rim radius, rim height when shut, how far the shell tips back when it is out

const faces = {};
const face = (mode) => faces[mode] ||= K.sticker(128, (g) => {
  for (const s of [-1, 1]) {
    K.oval(g, s * 0.85, -0.42, 0.2, 0.16, '#ff86b0');
    if (mode === 'shut') K.line(g, [[s * 0.2, 0.2], [s * 0.45, 0.04, s * 0.7, 0.2]], INK, 0.1);
    else if (mode === 'happy') K.line(g, [[s * 0.2, 0.1], [s * 0.45, 0.44, s * 0.7, 0.1]], INK, 0.1);
    else {
      const k = mode === 'wide' ? 1.1 : 1, x = mode === 'left' ? -0.09 : mode === 'right' ? 0.09 : -s * 0.05;
      K.oval(g, s * 0.45, 0.22, 0.4 * k, 0.52 * k, '#ffffff'); K.oval(g, s * 0.45 + x, 0.17, 0.235, 0.33, INK); K.oval(g, s * 0.45 + x + 0.08, 0.31, 0.08, 0.105, '#ffffff');
    }
  }
  if (mode === 'wide') K.oval(g, 0, -0.58, 0.1, 0.12, INK); else K.line(g, [[-0.14, -0.52], [0, -0.68, 0.14, -0.52]], INK, 0.08);
}, 1.35);
// the shell seen from above: plain, with one or two broad darker bands that run over it from side to side
const tops = {};
const top = (color, bands) => tops[color + bands] ||= K.paint(128, 128, (g, w) => {
  const c = new THREE.Color(color), q = {}; c.getHSL(q); g.fillStyle = K.hex(color); g.fillRect(0, 0, w, w);
  g.strokeStyle = K.hex('#' + c.setHSL(q.h + (q.h > 0.5 && q.h < 0.8 ? 0.02 : -0.02), q.s, q.l * 0.72).getHexString()); g.lineWidth = 17;
  for (const [y, b] of bands === 1 ? [[64, 0]] : [[40, 12], [88, -12]]) { g.beginPath(); g.moveTo(-8, y + b); g.quadraticCurveTo(64, y - b, 136, y + b); g.stroke(); }
});
const cache = {};
function shapes() {
  if (cache.dome) return cache;
  const dome = K.loft([[0, 0.49, 0.49], [0.14, 0.5, 0.5], [0.3, 0.435, 0.435, -0.01], [0.43, 0.29, 0.29, -0.02], [0.5, 0.09, 0.09, -0.03]], { seg: 18, rings: 5, capA: false });
  const p = dome.attributes.position, uv = dome.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 1.04 + 0.5, 0.5 - p.getZ(i) / 1.04);
  cache.dome = K.shadeBelow(dome, 0, 0.4, 0.8, 0);
  cache.under = K.place(new THREE.CircleGeometry(0.5, 10), { r: [Math.PI / 2, 0, 0], p: [0, -0.01, 0] });
  cache.rim = K.ring(0, EDGE, EDGE, 0.078, 0.075, { n: 18, seg: 6, rings: 18 });
  cache.knob = K.loft([[-0.01, 0.08, 0.08], [0.05, 0.115, 0.115], [0.115, 0.085, 0.085], [0.14, 0.03, 0.03]], { seg: 8, rings: 3, capA: false });
  const head = K.loft([[-0.22, 0.1, 0.1], [-0.15, 0.23, 0.2], [0, 0.28, 0.24], [0.13, 0.235, 0.205], [0.215, 0.1, 0.09]], { seg: 14, rings: 5 });
  cache.face = K.patch(head, { cy: 0.005, w: 0.54, h: 0.4 });
  cache.head = K.shadeBelow(head, -0.22, -0.05, 0.86, 0.1);
  cache.foot = K.lumpy(K.ball(0.13, 0.11, 0.18, 7), (v) => { v.y = Math.max(v.y, -0.05) + 0.05; v.x *= 1 + v.z * 0.7; });
  return cache;
}
function build({ size = 'm', color = BLUE } = {}) {
  const S = shapes(), M = new K.Model('shellby');
  M.joint('hips'); M.joint('body', 'hips'); M.joint('spin', 'body'); M.joint('shell', 'spin', [0, LOW, 0]); M.joint('knob', 'shell', [0, 0.485, -0.03]); M.joint('head', 'body', [0, 0.33, 0.5]);
  M.add(S.dome, K.mat('#ffffff', { finish: 'satin', map: top(color, size === 's' ? 1 : 2) }), 'shell');
  M.add(S.under, K.mat('#1c3f86'), 'shell'); M.add(S.rim, K.mat(YELLOW), 'shell'); M.add(S.knob, K.mat(YELLOW), 'knob', { s: size === 'xl' ? 1.7 : 1 });
  M.add(S.head, K.mat(CREAM), 'head'); M.face = M.add(S.face, K.stickerMat(face('open')).clone(), 'head', { name: 'face' });
  M.each((s, k) => { M.joint('foot' + k, 'hips', [s * 0.23, 0, 0.2], [0, s * 0.2, 0]); M.add(S.foot, K.mat(TAN), 'foot' + k); });
  M.socket('hatTop', 'knob', [0, 0.12, 0]); const R = M.bake(); animate(R, 0); return R;
}

// One pose for everything. tip: 0 shut and flat, 1 tipped back. out: head. low: the shut head creeps up to the crack. feet: 0 tucked in, 1 standing.
function pose(M, o) {
  const J = M.rest(), q = { tip: 1, out: 1, low: 0, feet: 1, lift: 0, sq: 0, knob: 0, roll: 0, nod: 0, turn: 0, tilt: 0, face: 'open', ...o }, a = TIP * q.tip, h = clamp(q.out, 0, 1.1), f = clamp(q.feet, 0, 1);
  J.shell.rotation.set(-a, 0, 0); J.shell.position.y = LOW + EDGE * Math.sin(Math.max(0, a)) + q.lift; K.squash(J.body, q.sq); J.body.rotation.z = q.roll; J.knob.scale.set(1 + q.knob * 0.5, 1 - q.knob, 1 + q.knob * 0.5);
  J.head.position.set(0, mix(0.27, 0.33, h) + q.lift - 0.12 * q.low, mix(0.05, 0.5, h) + 0.33 * q.low); J.head.scale.setScalar(mix(0.6, 0.95, clamp(h, 0, 1))); J.head.rotation.set(q.nod - 0.2 * h, q.turn, q.tilt);
  for (const k of 'LR') { J['foot' + k].scale.setScalar(Math.max(0.01, f)); J['foot' + k].position.y = (1 - f) * 0.12; }
  const m = face(q.face); if (M.face.material.map !== m) M.face.material.map = m;
  return J;
}
const S = Math.sin, seg = (u, a, b) => sstep(a, b, u), blink = (t) => (t % 3.3 < 0.12 ? 'shut' : 'open');
const over = (t) => (t <= 0 ? 0 : 1 - Math.exp(-t * 7) * Math.cos(t * 15)); // 0 to 1 with a small overshoot
function animate(group, t, { anim = 'idle' } = {}) {
  const M = group.userData.model;
  if (anim === 'walk') {
    const p = t * 1.7 * K.TAU, J = pose(M, { tip: 1 + 0.1 * S(p * 2), lift: 0.03 + Math.abs(Math.cos(p)) * 0.03, sq: 0.04 * Math.cos(p * 2), roll: S(p) * 0.08, nod: 0.05 * S(p * 2 - 0.6), tilt: -0.06 * S(p - 0.4), turn: 0.15 * S(t * 1.3), knob: 0.12 * S(p * 2 - 0.8), face: blink(t) });
    for (const [k, q] of [['L', 0], ['R', Math.PI]]) { J['foot' + k].position.z += Math.cos(p + q) * 0.12; J['foot' + k].position.y += Math.max(0, -S(p + q)) * 0.08; }
  } else if (anim === 'tuck') { // startled: a little hop, then the shell drops shut and rattles; later it opens again
    const u = t % 2.8, gasp = seg(u, 0.05, 0.2) * (1 - seg(u, 0.32, 0.42)), shut = seg(u, 0.32, 0.44), hit = u - 0.44, back = over(u - 2.1), j = K.jelly(hit, 4, 6) * (u < 2 ? 1 : 0);
    pose(M, { tip: 1 - shut + back + gasp * 0.15, out: 1 - seg(u, 0.28, 0.4) + clamp(back, 0, 1.05), feet: 1 - seg(u, 0.32, 0.42) + seg(u, 2.1, 2.25), lift: gasp * 0.09, sq: -gasp * 0.08 + j * 0.16, knob: j * 0.4, roll: hit > 0 ? S(hit * 28) * 0.05 * Math.exp(-hit * 5) : 0, face: u < 2.5 ? 'wide' : 'happy' });
  } else if (anim === 'peek') { // shut, a crack opens, it looks both ways, clack
    const u = t % 3.6, up = seg(u, 0.7, 1.05) - seg(u, 2.9, 3), look = -seg(u, 1.3, 1.45) + 2 * seg(u, 1.95, 2.15) - seg(u, 2.65, 2.8), wob = u < 0.6 ? S(u * 40) * 0.03 * S(u / 0.6 * Math.PI) : 0, j = K.jelly(u - 3, 5, 8);
    pose(M, { tip: up, out: 0, low: up, feet: 0, roll: wob, sq: j * 0.1, knob: j * 0.3, turn: look * 0.2, face: look < -0.5 ? 'left' : look > 0.5 ? 'right' : u > 1.12 && u < 1.24 ? 'shut' : 'open' });
  } else if (anim === 'spin') {
    const J = pose(M, { tip: 0, out: 0, feet: 0, lift: 0.015 + 0.015 * S(t * 13), sq: 0.05 }); J.spin.rotation.y = -t * 15; J.body.rotation.set(S(t * 8) * 0.03, 0, Math.cos(t * 8) * 0.03);
  } else if (anim === 'stomped') { // Lad lands: straight down, shut, squash and ring. It opens again at 2 s only so the gallery can loop
    const u = t % 2.6, hit = u - 0.15, shut = seg(u, 0.12, 0.2), back = over(u - 2), j = u < 2 ? K.jelly(hit - 0.05, 3.2, 4.5) : 0, press = seg(u, 0.12, 0.2) * (hit < 0.05 ? 1 : 0);
    pose(M, { tip: 1 - shut + back, out: 1 - seg(u, 0.1, 0.17) + clamp(back, 0, 1.05), feet: 1 - seg(u, 0.1, 0.17) + seg(u, 2, 2.15), sq: 0.42 * (press || j), knob: 0.6 * Math.max(0, press || j), roll: hit > 0.05 ? S(hit * 20) * 0.06 * Math.exp(-hit * 3.5) : 0, face: u < 2.3 ? 'wide' : 'open' });
  } else if (anim === 'bounced' || anim === 'shell') { // already shut: landed on, or just waiting with a shiver
    const u = t % (anim === 'bounced' ? 1.6 : 2.4), j = anim === 'bounced' ? (u < 0.08 ? u / 0.08 : K.jelly(u - 0.08, 3, 4.2)) : 0, r = clamp((u - 1.2) / 0.6, 0, 1), shiver = anim === 'shell' ? S(u * 34) * 0.04 * S(r * Math.PI) : 0;
    pose(M, { tip: 0, out: 0, feet: 0, sq: j * 0.36 + (anim === 'shell' ? 0.012 * S(t * K.TAU / 2.4) : 0), knob: 0.6 * Math.max(0, j), roll: shiver });
  } else { // looks one way, the other, ducks shyly under the brim and comes back smiling
    const u = t % 5.2, look = seg(u, 0.8, 1.05) - 2 * seg(u, 1.8, 2.1) + seg(u, 2.8, 3.05), shy = seg(u, 3.3, 3.5) - seg(u, 3.9, 4.2), br = S(t * 2.6);
    pose(M, { tip: 1 + br * 0.03 - shy * 0.3, out: 1 - shy * 0.3, lift: 0.01 + br * 0.006, sq: br * 0.015 + shy * 0.05, turn: look * 0.28, tilt: look * 0.08, nod: shy * 0.1, face: shy > 0.3 ? 'shut' : u > 4 && u < 4.8 ? 'happy' : look > 0.6 ? 'right' : look < -0.6 ? 'left' : blink(t) });
  }
}

const SHELL = [{ type: 'cylinder', size: [0.56, 0.22], pos: [0, 0, 0], note: 'rim: touch it and the shell is kicked away' }, { type: 'cylinder', size: [0.47, 0.18], pos: [0, 0.22, 0], bouncy: true, note: 'dome' }, { type: 'cylinder', size: [0.31, 0.16], pos: [0, 0.4, 0], bouncy: true, note: 'crown: stomp here' }, { type: 'cylinder', size: [0.13, 0.14], pos: [0, 0.56, -0.03], bouncy: true, note: 'knob' }];
export default {
  id: 'enemy_shell', label: 'Shellby', family: 'Enemies',
  blurb: 'Much plainer: one blue shell with two broad bands, a yellow rim and knob, a cream head and two feet. It keeps the big round eyes and pink cheeks of the original, and hides by dropping its shell flat over itself.',
  build, animate, anims: ['idle', 'walk', 'tuck', 'peek', 'spin', 'stomped', 'bounced'],
  views: [{ label: 'Walking', anims: ['idle', 'walk', 'tuck', 'stomped'] }, { label: 'Shell', build, animate, anims: ['shell', 'peek', 'spin', 'bounced'], hitbox: SHELL }],
  hitbox: [{ type: 'box', size: [0.72, 0.2, 0.5], pos: [0, 0, 0.14], note: 'feet and underside' }, { type: 'sphere', size: [0.25], pos: [0, 0.33, 0.5], note: 'head' }, { type: 'cylinder', size: [0.52, 0.34], pos: [0, 0.2, 0], bouncy: true, note: 'dome' }, { type: 'cylinder', size: [0.36, 0.2], pos: [0, 0.54, -0.1], bouncy: true, note: 'crown: stomp here' }, { type: 'cylinder', size: [0.14, 0.16], pos: [0, 0.74, -0.2], bouncy: true, note: 'knob' }],
  sizes: { s: { scale: 0.6, label: 'Tiny Shellby', note: 'One band.' }, l: { scale: 1.6, label: 'Big Shellby', note: 'The same model, larger and slower.' }, xl: { scale: 2.5, label: 'Huge Shellby', note: 'A bigger knob.' } },
  variants: [{ label: 'Blue', opts: {} }, { label: 'Grape', opts: { color: '#9a62ea' } }, { label: 'Tangerine', opts: { color: '#ff8436' } }, { label: 'Raspberry', opts: { color: '#f0508c' } }],
  bounce: 'The shell drops shut over the head and feet, squashes, springs back and rings. The knob is pushed in and pops up.',
  notes: 'Joints: hips, body (squash), spin (turn it when kicked), shell (tips back), knob, head, footL, footR. Socket hatTop. opts.color sets the shell; the bands follow from it. Swap to the Shell hitbox once it is shut. "stomped" and "tuck" reopen only so the gallery can loop.',
};
