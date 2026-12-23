// Heximp: a cheeky chestnut with horns. Head, bean body, mittens, feet, and a tail with a six-sided end that it throws spells with.
import * as K from '../kit.js';
const { V3, clamp, sstep, TAU } = K;
const sin = Math.sin, cos = Math.cos, INK = '#2e160c', CREAM = '#fff0d2';
const COATS = { ember: { hi: '#f48a3a', lo: '#d3601f', dark: '#8a3a1c' }, pale: { hi: '#a9dcd6', lo: '#6fb4b4', dark: '#2f6f7c' } };

// the whole face is one picture: round eyes, the cream muzzle of the original, and a smile that goes up more on one side
const faces = {};
const face = (mode) => faces[mode] ||= K.sticker(128, (g) => {
  K.oval(g, 0, -0.52, 0.42, 0.33, CREAM);
  for (const s of [-1, 1]) {
    const x = s * 0.5, y = 0.2;
    if (mode === 'shut') K.line(g, [[x - 0.22, y], [x, y - 0.16, x + 0.22, y]], INK, 0.09);
    else if (mode === 'happy') K.line(g, [[x - 0.23, y - 0.08], [x, y + 0.3, x + 0.23, y - 0.08]], INK, 0.1);
    else if (mode === 'dizzy') { K.line(g, [[x - 0.17, y + 0.17], [x + 0.17, y - 0.17]], INK, 0.1); K.line(g, [[x - 0.17, y - 0.17], [x + 0.17, y + 0.17]], INK, 0.1); }
    else { K.oval(g, x, y, 0.29, 0.37, '#ffffff'); K.oval(g, x - s * 0.06, y - 0.03, 0.16, 0.23, INK); K.oval(g, x - s * 0.06 + 0.06, y + 0.08, 0.06, 0.075, '#ffffff'); }
  }
  if (mode === 'dizzy') K.oval(g, 0, -0.5, 0.1, 0.09, INK);
  else if (mode === 'happy') { K.poly(g, [[-0.24, -0.4], [0, -0.48, 0.26, -0.37], [0.2, -0.72, 0, -0.72], [-0.2, -0.72, -0.24, -0.4]], INK); }
  else K.line(g, [[-0.18, -0.52], [0.06, -0.74, 0.27, -0.38]], INK, 0.075);
}, 1.35);

const hexagon = (r) => Array.from({ length: 6 }, (_, i) => [cos((i + 0.5) / 6 * TAU) * r, sin((i + 0.5) / 6 * TAU) * r]);
const cache = {};
function shapes(coat) {
  if (cache[coat]) return cache[coat];
  const C = COATS[coat], S = cache[coat] = {};
  const head = K.loft([[-0.05, 0.17, 0.16, 0.01], [0.04, 0.33, 0.3, 0.015], [0.18, 0.395, 0.355, 0.01], [0.34, 0.37, 0.34, 0], [0.49, 0.26, 0.245, -0.01], [0.58, 0.09, 0.09, -0.015]], { seg: 14, rings: 6 });
  S.face = K.patch(head, { cy: 0.21, w: 0.756, h: 0.56 });
  S.head = K.gradY(head, -0.05, 0.5, C.lo, C.hi);
  S.body = K.gradY(K.loft([[0.06, 0.13, 0.12], [0.14, 0.215, 0.2], [0.29, 0.195, 0.185], [0.46, 0.12, 0.12], [0.56, 0.09, 0.09]], { seg: 10, rings: 4, capB: false }), 0, 0.5, C.lo, C.hi);
  S.horn = K.tube([V3(0, -0.1, 0), V3(0.012, 0.06, 0), V3(0.02, 0.18, 0), V3(0.012, 0.29, 0)], (v) => 0.135 * (1 - v) + 0.016, (v) => 0.11 * (1 - v) + 0.016, { seg: 7, rings: 3, up: V3(0, 0, 1) });
  const arm = K.loft([[-0.29, 0.045, 0.05, 0.015], [-0.25, 0.08, 0.088, 0.015], [-0.18, 0.076, 0.082, 0.01], [-0.13, 0.05, 0.05, 0], [0.03, 0.05, 0.05, 0]], { seg: 7, rings: 4 }).toNonIndexed(), P = arm.attributes.position; // mittens in the dark colour, with a clean edge at the wrist
  let i = -1, low = 0; S.arm = K.tint(arm, () => { if (++i % 3 === 0) low = Math.min(P.getY(i), P.getY(i + 1), P.getY(i + 2)); return low < -0.14 ? C.dark : C.hi; });
  S.foot = K.loft([[0, 0.115, 0.165, 0.025], [0.06, 0.125, 0.18, 0.025], [0.13, 0.095, 0.125, 0], [0.17, 0.045, 0.055, -0.02]], { seg: 9, rings: 3 });
  S.tail = K.tint(K.tube([V3(0, 0, 0.05), V3(0.12, -0.03, -0.12), V3(0.32, 0.02, -0.15), V3(0.43, 0.17, -0.1)], (v) => 0.085 - 0.035 * v, (v) => 0.085 - 0.035 * v, { seg: 6, rings: 4, up: V3(0, 0, 1) }), () => C.lo);
  S.tip = K.extrude(hexagon(0.125), 0.07, { bevel: 0.025, bevelSeg: 1 });
  return S;
}
function build({ shimmer = false } = {}) {
  const coat = shimmer ? 'pale' : 'ember', C = COATS[coat], S = shapes(coat), M = new K.Model('heximp'), white = K.mat('#ffffff'), dark = K.mat(C.dark);
  M.joint('hips'); M.joint('body', 'hips', [0, 0.06, 0]); M.joint('head', 'body', [0, 0.49, 0.01]); M.joint('tail', 'body', [0, 0.12, -0.17]); M.joint('tip', 'tail', [0.47, 0.255, -0.085], [0, 0.1, -0.3]);
  M.add(S.body, white, 'body', { p: [0, -0.01, 0] }); M.add(S.head, white, 'head'); M.add(S.tail, white, 'tail'); M.add(S.tip, dark, 'tip');
  M.face = M.add(S.face, K.stickerMat(face('open')).clone(), 'head', { name: 'face' });
  M.each((s, k) => {
    M.joint('horn' + k, 'head', [s * 0.2, 0.47, -0.01], [0, 0, -s * 0.36]); M.add(s < 0 ? K.mirrorX(S.horn) : S.horn, K.mat(CREAM), 'horn' + k);
    M.joint('arm' + k, 'body', [s * 0.12, 0.36, 0.015], [-0.1, 0, s * 0.85]); M.add(S.arm, white, 'arm' + k);
    M.joint('foot' + k, null, [s * 0.135, 0, 0.02], [0, s * 0.22, 0]); M.add(S.foot, dark, 'foot' + k);
  });
  M.spell = M.add(S.tip, K.glow('#ffe28a'), null, { name: 'spell', shadow: false, receive: false }); M.spell.visible = false;
  M.socket('hat', 'head', [0, 0.58, 0]); return M.bake();
}
const bump = (u, a, b) => sin(clamp((u - a) / (b - a), 0, 1) * Math.PI), arc = (u, a, b) => { const x = clamp((u - a) / (b - a), 0, 1); return 4 * x * (1 - x); }, span = (u, a, b, c, d) => sstep(a, b, u) * (1 - sstep(c, d, u));
function animate(group, t, { anim = 'idle' } = {}) {
  const M = group.userData.model, J = M.rest(); let mode = (t % 3.3) < 0.12 ? 'shut' : 'open'; M.spell.visible = false;
  const sq = (k) => { J.body.scale.set(1 + k * 0.5, 1 - k, 1 + k * 0.5); J.head.scale.set(1 / (1 + k * 0.3), 1 + k * 0.5, 1 / (1 + k * 0.3)); };
  const arms = (out, fwd = 0) => { for (const [k, s] of [['L', -1], ['R', 1]]) { J['arm' + k].rotation.z += s * out; J['arm' + k].rotation.x -= fwd; } };
  const horns = (d) => { J.hornL.rotation.z += d; J.hornR.rotation.z -= d; }, lift = (y) => { J.hips.position.y += y; J.footL.position.y += y; J.footR.position.y += y; };
  if (anim === 'walk') { // a jaunty strut
    const p = t * 1.7 * TAU, s = sin(p); J.hips.position.y = Math.abs(cos(p)) * 0.035; J.hips.rotation.set(0.08, 0.14 * cos(p), s * 0.09); J.head.rotation.z = -s * 0.12; sq(0.04 * cos(p * 2)); J.tail.rotation.y = 0.35 * sin(p - 0.8); horns(0.06 * cos(p * 2 - 1));
    for (const [k, q] of [['L', 0], ['R', Math.PI]]) { J['foot' + k].position.z += cos(p + q) * 0.13; J['foot' + k].position.y += Math.max(0, -sin(p + q)) * 0.1; J['foot' + k].rotation.x = -Math.max(0, -sin(p + q)) * 0.3; J['arm' + k].rotation.x += cos(p + q) * 0.7; }
  } else if (anim === 'happy') { // two hops with the arms up, then a wiggle
    const u = t % 1.8, y = arc(u, 0.12, 0.5) * 0.2 + arc(u, 0.62, 1.0) * 0.2, up = span(u, 0, 0.2, 1.4, 1.7), w = span(u, 1, 1.1, 1.5, 1.75) * sin(u * 24); lift(y); sq(0.14 * (bump(u, 0, 0.14) + bump(u, 0.48, 0.64) + bump(u, 0.98, 1.16)) - 0.25 * y); arms(1.15 * up); J.hips.rotation.y = w * 0.25; J.tail.rotation.y = w * 0.5; J.head.rotation.z = 0.12 * w; if (u < 1.65) mode = 'happy';
  } else if (anim === 'attack') { // the trick: spin like a top, fling a hex off the tail, get dizzy, look pleased about it
    const u = t % 3, wind = sstep(0, 0.35, u), go = clamp((u - 0.42) / 0.42, 0, 1), spin = -0.8 * wind + (TAU + 0.8) * K.ease(go), diz = span(u, 0.86, 1, 1.75, 1.95), pr = span(u, 2, 2.15, 2.75, 2.95);
    J.hips.rotation.y = spin; for (const [k, s] of [['L', -1], ['R', 1]]) { const f = J['foot' + k], a = u > 0.42 ? spin : 0, x = f.position.x, z = f.position.z; f.position.x = x * cos(a) + z * sin(a); f.position.z = z * cos(a) - x * sin(a); f.rotation.y += a; f.position.y += diz * 0.05 * Math.max(0, s * sin(u * 9)); }
    lift(arc(u, 0.42, 0.84) * 0.14); sq(0.16 * span(u, 0, 0.3, 0.38, 0.48) + 0.16 * (u > 0.84 ? K.jelly(u - 0.84, 3, 6) : 0)); arms(0.9 * span(u, 0.38, 0.5, 0.85, 1.2) + 0.5 * diz, 0.4 * pr); J.tail.rotation.y = 0.5 * wind * (1 - go) - 0.4 * bump(go, 0.2, 1);
    J.hips.rotation.z = diz * 0.13 * sin(u * 9); J.head.rotation.z = diz * 0.2 * sin(u * 9 - 0.8); J.head.rotation.x = diz * 0.12 * cos(u * 9) - 0.16 * pr; horns(0.25 * diz - 0.1 * pr);
    const f = clamp((u - 0.66) / 0.8, 0, 1); if (f > 0 && f < 1) { const e = sstep(0, 0.3, f) * (1 - sstep(0.85, 1, f)); M.spell.visible = true; M.spell.position.set(0.3 * (1 - f) ** 3, 0.5, 0.35 + f * 1.7); M.spell.rotation.set(0, 0, f * 9); M.spell.scale.setScalar(0.3 + 1.5 * e); }
    mode = u < 0.42 ? 'open' : u < 0.86 ? 'shut' : u < 1.9 ? 'dizzy' : u < 2.8 ? 'happy' : 'open';
  } else if (anim === 'hurt') {
    const u = t % 1.4, k = u < 0.07 ? u / 0.07 : Math.exp(-(u - 0.07) * 4.5); J.hips.rotation.x = -0.35 * k; J.hips.position.z = -0.08 * k; sq(0.22 * k * cos(u * 16)); arms(0.9 * k, 0.4 * k); horns(0.5 * k); J.tail.rotation.x = 0.3 * k; if (u < 0.6) mode = 'dizzy';
  } else if (anim === 'faint') { // wobbles, then sits down with a bump and droops
    const u = t % 4, w = span(u, 0, 0.2, 0.7, 0.85), d = sstep(0.8, 1.02, u) * (1 - sstep(3.5, 3.8, u)), b = u > 1.02 ? K.jelly(u - 1.02, 3, 5) : 0; J.hips.rotation.z = w * 0.16 * sin(u * 11); J.hips.position.y = -0.1 * d; J.hips.position.z = -0.1 * d; sq(0.14 * b * d + 0.06 * d); J.head.rotation.x = 0.26 * d + 0.1 * b * d; J.head.rotation.z = 0.2 * d; horns(0.6 * d); arms(-0.2 * d); J.tail.rotation.z = 0.12 * d;
    for (const [k, s] of [['L', -1], ['R', 1]]) { const f = J['foot' + k]; f.position.x += s * 0.06 * d; f.position.z += 0.2 * d; f.position.y += 0.12 * d; f.rotation.x = -0.95 * d; } if (u < 3.6) mode = 'dizzy';
  } else if (anim === 'bounced') {
    const u = t % 1.6, k = u < 0.08 ? 0.26 * u / 0.08 : 0.26 * K.jelly(u - 0.08, 2.7, 4); J.body.scale.set(1 + k * 0.4, 1 - k * 0.7, 1 + k * 0.4); J.head.scale.set(1 + k * 0.5, 1 - k, 1 + k * 0.5); horns(1.1 * k); arms(1.2 * Math.max(0, k)); J.tail.rotation.z = 0.5 * K.jelly(u - 0.12, 2.4, 3); if (u < 0.5) mode = 'shut';
  } else { // hands swinging, tail swishing, and now and then a sly look to one side
    const u = t % 6.6, l = span(u, 3.4, 3.7, 5, 5.3); sq(0.025 * K.wave(t, 0.7)); arms(0.07 * K.wave(t, 0.7, -0.1)); J.tail.rotation.y = 0.28 * K.wave(t, 0.45); J.head.rotation.z = 0.04 * K.wave(t, 0.35) + 0.14 * l; J.head.rotation.y = 0.35 * l; J.hornR.rotation.z -= 0.3 * (bump(u, 3.8, 4) + bump(u, 4.1, 4.3));
  }
  const m = face(mode); if (M.face.material.map !== m) M.face.material.map = m;
}
export default {
  id: 'pet_heximp', label: 'Heximp', family: 'Pets', old: 'pet_heximp',
  blurb: 'The orange-brown imp again, with its cream horns, round eyes, cream muzzle and crooked smile, now on a big head and a small bean body. To cast a hex it spins like a top, flings a six-sided spell off its tail, and makes itself dizzy.',
  build, animate, anims: ['idle', 'walk', 'happy', 'attack', 'hurt', 'faint', 'bounced'], variants: [{ label: 'Heximp' }, { label: 'Rare shimmer', opts: { shimmer: true } }],
  hitbox: [
    { type: 'cylinder', size: [0.24, 0.53], note: 'body and feet' },
    { type: 'cylinder', size: [0.39, 0.42], pos: [0, 0.53, 0], bouncy: true, note: 'head' },
    { type: 'cylinder', size: [0.26, 0.14], pos: [0, 0.95, 0], bouncy: true, note: 'top of the head: landing here bounces Pip' },
  ],
  bounce: 'The head and body squash, the horns splay out and flick back, and the tail swings.',
  notes: 'Joints: hips, body, head, hornL, hornR, armL, armR, tail, tip, footL, footR. Socket hat. In "attack" the hex leaves at 0.66 s and flies 1.7 m; hide the mesh named "spell" if the game draws its own shot. "faint" is sitting by 1 s: hold any time from 1.6 to 3.4 to keep it down. Horns and tail have no collision. opts.shimmer is the rare colouring.',
};
