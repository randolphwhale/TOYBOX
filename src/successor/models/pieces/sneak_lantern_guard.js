// Lantern Guard: a round old night watchman with a big lantern, on the shared people body (../people.js).
// His clothes, hair and head are in ../wardrobe/sneak_lantern_guard.js.
import * as K from '../kit.js';
import { makePerson, HEADS, OUTFITS } from '../people.js';
const { V3, THREE, clamp, mix, sstep } = K;
const bump = (a, b, c, d, u) => sstep(a, b, u) * (1 - sstep(c, d, u));

// The lantern hangs from its own joint in the palm: a glowing jar between a grey lid and foot, under one thick handle.
function lantern() {
  const L = new THREE.Group(); L.name = 'lantern'; L.scale.setScalar(1.12); const add = (g, m) => { const q = new THREE.Mesh(g, m); q.castShadow = true; L.add(q); return q; };
  add(K.merge([
    K.tube([V3(-0.12, -0.24, 0), V3(-0.105, -0.08, 0), V3(0, 0, 0), V3(0.105, -0.08, 0), V3(0.12, -0.24, 0)], 0.034, 0.034, { seg: 5, rings: 8, up: V3(0, 0, 1) }),
    K.loft([[-0.27, 0.19, 0.19], [-0.235, 0.18, 0.18], [-0.18, 0.07, 0.07]], { seg: 10, rings: 2 }),
    K.loft([[-0.56, 0.15, 0.15], [-0.5, 0.165, 0.165]], { seg: 10, rings: 1 }),
  ]), K.mat('#8f9db5'));
  const glass = K.glow('#ffffff', { side: THREE.FrontSide }).clone(); glass.vertexColors = true;
  add(K.gradY(K.loft([[-0.505, 0.135, 0.135], [-0.39, 0.175, 0.175], [-0.26, 0.14, 0.14]], { seg: 10, rings: 4, capA: false, capB: false }), -0.5, -0.33, '#ffb52e', '#fff0a0'), glass).name = 'glow';
  return L;
}
const SOLE = [V3(-0.1, -0.115, 0.23), V3(0.1, -0.115, 0.23), V3(-0.1, -0.115, -0.12), V3(0.1, -0.115, -0.12)], v = V3(0, 0, 0), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), eu = new THREE.Euler();

function make(head, build) {
  const who = makePerson({ head, wear: OUTFITS.guard, build }), g = new THREE.Group(); g.add(who.root); g.userData.who = who;
  who.lantern = lantern(); who.J.handR.add(who.lantern); who.hatY = who.rig.G.hat.position.y; who.hatX = who.rig.G.hat.rotation.x; return g;
}
function animate(group, t, { anim = 'idle' } = {}) {
  const who = group.userData.who, J = who.joints, D = who.D, P = who.rig, hat = P.G.hat, s = Math.sin, R = (n, x = 0, y = 0, z = 0) => J[n].rotation.set(x, y, z);
  const arm = (k, x, out, elbow = 0, y = 0) => { R('arm' + k, x, y, (k === 'L' ? -1 : 1) * out); R('fore' + k, elbow); };
  const leg = (k, x, knee, foot = -x - knee, out = 0) => { const q = k === 'L' ? -1 : 1; R('leg' + k, x, 0, q * out); R('shin' + k, knee); R('foot' + k, foot, q * 0.2); };
  const br = s(t * 2.1); let y = 0, air = false, face = t % 3.7 < 0.12 ? 1 : 0, swing = s(t * 1.7) * 0.05, side = 0, hy = 0, hx = 0, hz = 0, hs = 0;
  J.hips.position.y = D.hip; R('hips'); R('spine', br * 0.012); J.spine.scale.setScalar(1); J.head.scale.setScalar(1); R('head'); leg('L', 0, 0); leg('R', 0, 0); arm('L', 0.1, 0.5 + br * 0.02, -0.3); arm('R', -1.15 + br * 0.02, 0.9, -0.3);
  if (anim === 'patrol' || anim === 'chase') {
    const run = anim === 'chase', w = t * (run ? 15 : 7.4), a = s(w), c = Math.cos(w);
    for (const [k, q] of [['L', a], ['R', -a]]) { const up = Math.max(0, k === 'L' ? c : -c); run ? leg(k, -q * 0.75 - 0.1, 0.25 + up * 0.9, q * 0.3) : leg(k, -q * 0.55 - up * 0.25, up * 0.5, q * 0.25 - up * 0.1); }
    R('hips', 0, -a * 0.1, c * (run ? 0.04 : 0.06));
    if (run) { y = Math.abs(c) * 0.06; R('spine', 0.24, a * 0.14); R('head', -0.2, -a * 0.08); arm('L', -1.7 + s(w * 2) * 0.25, 1.15, -0.4); arm('R', -1.45 + s(w * 2) * 0.08, 0.6, -0.1); swing = 0.35 + s(w * 2 - 0.8) * 0.2; side = a * 0.2; hx = -0.08; hy = Math.abs(s(w - 0.4)) * 0.035; face = 2; }
    else { const look = clamp(s(t * 0.9) * 1.6, -1, 1); R('spine', -0.05, a * 0.12, -c * 0.03); R('head', 0.03, look * 0.4 - a * 0.08, c * 0.04); arm('L', a * 0.7, 0.45, -0.25); arm('R', -1.15 + a * 0.08, 0.9 + look * 0.08, -0.3); swing = s(w - 0.7) * 0.28; side = c * 0.1; hy = Math.abs(s(w - 0.45)) * 0.012; }
  } else if (anim === 'hear') { // stops, leans, a hand to his ear, then peers that way
    const u = t % 3, k = bump(0.15, 0.42, 2.45, 2.85, u), m = k + (u > 0.42 ? K.jelly(u - 0.42, 3, 6) * 0.25 : 0), peek = bump(1.3, 1.5, 2.2, 2.4, u);
    R('spine', 0.05 * m, 0.1 * m, 0.13 * m); R('head', 0.04 * m, 0.25 * m - peek * 0.65, 0.18 * m - peek * 0.12); arm('L', mix(0.1, -0.5, k), mix(0.5, 2.05, k), -0.3 * (1 - k)); J.foreL.rotation.z = -0.7 * k; arm('R', -1.15 - peek * 0.25, 0.9, -0.3); swing += peek * 0.2; hz = 0.05 * m; if (k > 0.5) face = 0;
  } else if (anim === 'spot') { // crouch, jump out of his boots, land with the lantern held high
    const u = t % 1.9, cr = bump(0, 0.14, 0.14, 0.22, u), f = clamp((u - 0.2) / 0.5, 0, 1), fly = bump(0.2, 0.3, 0.6, 0.7, u), ld = u > 0.7 ? K.jelly(u - 0.7, 3, 5.5) : 0, q = cr * 0.8 + Math.max(0, ld), post = bump(0.65, 0.95, 1.7, 1.88, u);
    air = f > 0 && f < 1; y = 4 * f * (1 - f) * 0.42; for (const k of 'LR') leg(k, -q * 0.7 - fly * 0.3, q * 1.4 + fly * 0.5, -q * 0.7 + fly * 0.3, 0.35 * fly);
    J.spine.scale.set(1 + q * 0.07, 1 - q * 0.11 + fly * 0.05, 1 + q * 0.07); R('spine', q * 0.14 - fly * 0.1 + post * 0.1); R('head', -fly * 0.12 - post * 0.08 + q * 0.1);
    arm('L', 0.1 - post * 1.45, 0.5 + fly * 1.6, -0.3 + post * 0.2); arm('R', -1.15 - fly * 0.3 - post * 0.7, 0.9 + fly * 0.4, -0.3 + post * 0.2); swing = fly * 0.6 + ld * 0.45; hy = fly * 0.16 - Math.max(0, ld) * 0.02; hx = -fly * 0.1; if (u > 0.18 && u < 1.75) face = 2;
  } else if (anim === 'stomped') { // helmet rammed over his eyes; he sways, then shoves it back up
    const u = t % 2.6, hit = sstep(0, 0.06, u), q = K.jelly(Math.max(0, u - 0.06), 2.1, 3) * hit, dn = Math.max(0, q), push = bump(1.4, 1.68, 1.95, 2.35, u), stuck = 1 - sstep(1.7, 1.84, u), dz = hit * (1 - sstep(1.3, 1.7, u)), st = s(u * 5.2) * dz * Math.min(1, u * 2);
    for (const k of 'LR') leg(k, -dn * 0.9, dn * 1.7, -dn * 0.8, dn * 0.2); J.spine.scale.set(1 + q * 0.12, 1 - q * 0.22, 1 + q * 0.12); J.head.scale.set(1 + q * 0.08, 1 - q * 0.14, 1 + q * 0.08);
    R('spine', dn * 0.1, 0, st * 0.13); R('head', -push * 0.1, st * 0.2, -st * 0.12); arm('L', mix(0.1, -0.9, push), mix(0.5 + dn * 0.9 + st * 0.2, 2.3, push), -0.3); J.foreL.rotation.z = -0.6 * push; arm('R', -1.15 + dn * 0.3, 0.9 + dn * 0.5 - st * 0.15, -0.3);
    hy = -0.2 * stuck * hit + (u > 1.84 ? K.jelly(u - 1.84, 2.5, 6) * 0.04 : 0); hz = st * 0.08; hx = 0.16 * stuck * hit; hs = -0.2 * stuck * hit; swing = q * 0.6; side = st * 0.4; if (u < 2) face = 1;
  } else if (anim === 'bounced') {
    const u = t % 1.6, q = u < 0.07 ? u / 0.07 : K.jelly(u - 0.07, 2.6, 3.6), dn = Math.max(0, q); for (const k of 'LR') leg(k, -dn * 0.8, dn * 1.5, -dn * 0.7, dn * 0.15);
    J.spine.scale.set(1 + q * 0.08, 1 - q * 0.14, 1 + q * 0.08); J.head.scale.set(1 + q * 0.08, 1 - q * 0.14, 1 + q * 0.08); arm('L', 0.1, 0.5 + dn * 0.8, -0.3); arm('R', -1.15, 0.9 + dn * 0.35, -0.3); swing = q * 0.5; hs = q * 0.28; hy = q < 0 ? -q * 0.08 : 0; if (u < 0.4) face = 1;
  } else { // looks one way, then the other, lifting the lantern to see, and rises on his toes
    const u = t % 7, a = bump(0.8, 1.2, 2.4, 2.8, u), b = bump(3.2, 3.6, 5, 5.4, u), up = bump(3.7, 4, 4.6, 4.9, u);
    R('head', -0.03 * b + br * 0.015, a * -0.6 + b * 0.6, b * 0.05 - a * 0.05); R('spine', br * 0.012, a * -0.14 + b * 0.2); arm('R', -1.15 - b * 0.4, 0.9, -0.3 + b * 0.15); swing += K.jelly(u - 3.5, 1.2, 1.6) * 0.18 + K.jelly(u - 5.3, 1.2, 1.6) * -0.18; for (const k of 'LR') leg(k, 0, 0, up * 0.4); hy = K.jelly(u - 4.85, 2.5, 6) * 0.015;
  }
  hat.position.y = who.hatY + hy; hat.rotation.set(who.hatX + hx, 0, hz); hat.scale.set(1 + Math.abs(hs) * 0.4, 1 - hs, 1 + Math.abs(hs) * 0.4);
  // the lower boot always stands on the ground
  if (!air) { let lo = 9; J.hips.updateMatrix(); for (const k of 'LR') for (const n of ['leg', 'shin', 'foot']) J[n + k].updateMatrix(); for (const k of 'LR') for (const p of SOLE) { v.copy(p); for (const n of ['foot' + k, 'shin' + k, 'leg' + k, 'hips']) v.applyMatrix4(J[n].matrix); lo = Math.min(lo, v.y); } J.hips.position.y -= lo; }
  P.root.position.y = y;
  // the lantern hangs straight down whatever the arm does, plus its own swing
  qa.identity(); for (let o = who.lantern.parent; o && o !== group; o = o.parent) qa.premultiply(o.quaternion); who.lantern.quaternion.copy(qa.invert()).multiply(qb.setFromEuler(eu.set(swing, 0, side)));
  if (P.headMat.map !== P.faces[face]) P.headMat.map = P.faces[face];
}
const HEAD = { s: 'guardS', l: 'guardL', xl: 'guardXL' };
export default {
  id: 'sneak_lantern_guard', label: 'Lantern Guard', family: 'Enemies',
  blurb: 'A round old night watchman in one plain blue coat, with a white moustache and a big glowing lantern. He keeps the blue uniform and the grey helmet with its red tip, and now stands on the same body as Lad.',
  build: ({ size } = {}) => make(HEADS[HEAD[size] || 'guard'], 1.16), animate, anims: ['idle', 'patrol', 'hear', 'spot', 'chase', 'stomped', 'bounced'],
  views: [{ label: 'Lantern Guard' }, { label: 'Lad in these clothes', build: () => make(HEADS.lad, 1), animate, old: false }],
  hitbox: [
    { type: 'cylinder', size: [0.43, 0.95], note: 'coat and boots' },
    { type: 'cylinder', size: [0.48, 0.65], pos: [0, 0.95, 0], note: 'head' },
    { type: 'cylinder', size: [0.62, 0.14], pos: [0, 1.56, -0.02], bouncy: true, note: 'helmet brim' },
    { type: 'cylinder', size: [0.48, 0.38], pos: [0, 1.7, -0.06], bouncy: true, note: 'helmet: landing here stomps him and bounces Lad' },
  ],
  sizes: {
    s: { scale: 0.6, label: 'Tiny Guard', note: 'No moustache yet.' },
    l: { scale: 1.6, label: 'Big Guard', note: 'A wider moustache.' },
    xl: { scale: 2.5, label: 'Huge Guard', note: 'The widest moustache.' },
  },
  bounce: 'He ducks, his helmet squashes and springs back, and the lantern swings.',
  notes: 'Uses models/people.js; clothes in wardrobe/sneak_lantern_guard.js. "idle" looks around (7 s), "hear" 3 s, "spot" 1.9 s, "stomped" 2.6 s: start each from t = 0. The node "lantern" always hangs straight down; put the real light about 0.43 below it. The lantern and the red knob are walk-through on purpose. The game draws its own vision cone and marks.',
};
