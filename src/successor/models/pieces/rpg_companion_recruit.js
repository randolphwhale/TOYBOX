// Companion: Sir Bramble, a stout old knight with a plumed helmet and a chunky sword, on the shared people body (../people.js).
// His clothes, beard and head are in ../wardrobe/rpg_companion_recruit.js.
import * as K from '../kit.js';
import { makePerson, HEADS, OUTFITS } from '../people.js';
const { V3, THREE, clamp, mix, sstep } = K;
const bump = (a, b, c, d, u) => sstep(a, b, u) * (1 - sstep(c, d, u));

// A toy sword: one fat rounded blade and one orange piece that is guard and grip. It runs along the palm's +Z.
function sword() {
  const lay = (g) => K.place(g, { r: [Math.PI / 2, 0, 0] });
  const blade = lay(K.loft([[0.17, 0.095, 0.036], [0.5, 0.108, 0.04], [0.74, 0.108, 0.04], [0.87, 0.078, 0.032], [0.915, 0.025, 0.016]], { seg: 8, rings: 5 }));
  const hilt = K.merge([lay(K.loft([[-0.19, 0.03, 0.03], [-0.165, 0.046, 0.046], [0.14, 0.042, 0.042]], { seg: 6, rings: 2 })), K.tube([V3(-0.2, 0, 0.165), V3(0, 0, 0.165), V3(0.2, 0, 0.165)], 0.05, 0.055, { seg: 6, rings: 2, up: V3(0, 1, 0) })]);
  const m = new THREE.Mesh(K.merge([K.tint(blade, () => '#dfe8fb'), K.tint(hilt, () => '#ff7a2b')]), K.mat('#ffffff', { finish: 'satin', vertexColors: true })); m.name = 'sword'; m.castShadow = true; return m;
}
const SOLE = [V3(-0.1, -0.115, 0.23), V3(0.1, -0.115, 0.23), V3(-0.1, -0.115, -0.12), V3(0.1, -0.115, -0.12)], v = V3(0, 0, 0), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), mx = new THREE.Matrix4(), X = V3(0, 0, 0), Y = V3(0, 0, 0), Z = V3(0, 0, 0);

function make(head, build) {
  const who = makePerson({ head, wear: OUTFITS.oldknight, build }), g = new THREE.Group(); g.add(who.root); g.userData.who = who;
  who.sword = sword(); who.J.handR.add(who.sword); who.hatY = who.rig.G.hat.position.y; who.hatX = who.rig.G.hat.rotation.x; who.plume = who.rig.G.hat.getObjectByName('plume'); return g;
}
function animate(group, t, { anim = 'idle' } = {}) {
  const who = group.userData.who, J = who.joints, D = who.D, P = who.rig, hat = P.G.hat, s = Math.sin, R = (n, x = 0, y = 0, z = 0) => J[n].rotation.set(x, y, z);
  const arm = (k, x, out, elbow = 0, y = 0) => { R('arm' + k, x, y, (k === 'L' ? -1 : 1) * out); R('fore' + k, elbow); };
  const leg = (k, x, knee, foot = -x - knee, out = 0) => { const q = k === 'L' ? -1 : 1; R('leg' + k, x, 0, q * out); R('shin' + k, knee); R('foot' + k, foot, q * 0.2); };
  const br = s(t * 2.1); let y = 0, z = 0, air = false, face = t % 3.7 < 0.12 ? 1 : 0, hy = 0, hx = 0, hs = 0, wide = 1, pl = s(t * 2.1 - 0.6) * 0.05;
  let tip = [0.42, 1, 0.2], flat = [0, 0, 1]; // where the blade points, and the way its flat side faces
  J.hips.position.y = D.hip; J.hips.position.z = 0; R('hips'); R('spine', br * 0.012); J.spine.scale.setScalar(1); J.head.scale.setScalar(1); R('head'); leg('L', 0, 0); leg('R', 0, 0); arm('L', 0.1, 0.62 + br * 0.02, -0.3); arm('R', -0.75 + br * 0.03, 1.0, -0.45);
  if (anim === 'walk') { // a proud, rolling march
    const w = t * 8, a = s(w), c = Math.cos(w);
    for (const [k, q] of [['L', a], ['R', -a]]) { const up = Math.max(0, k === 'L' ? c : -c); leg(k, -q * 0.62 - up * 0.3, up * 0.65, q * 0.25 - up * 0.15); }
    R('hips', 0, -a * 0.1, c * 0.07); R('spine', -0.05, a * 0.12, -c * 0.04); R('head', 0.02, -a * 0.08, c * 0.05); arm('L', a * 0.85, 0.6, -0.5); arm('R', -0.8 + a * 0.12, 1, -0.45); tip = [0.42 - c * 0.06, 1, 0.2 + s(w * 2) * 0.05]; hy = Math.abs(s(w - 0.45)) * 0.012; pl = 0.1 + s(w * 2 - 0.9) * 0.18;
  } else if (anim === 'talk') {
    const b = s(t * 4.2), n = s(t * 7); R('head', 0.05 + n * 0.05, s(t * 1.3) * 0.14, b * 0.05); R('spine', 0.02, b * 0.05); arm('L', -0.85 + b * 0.28, 0.75, -0.6 + s(t * 5) * 0.15); if (face !== 1) face = s(t * 13) > 0 ? 2 : 0; pl = n * 0.12;
  } else if (anim === 'join') { // crouch, jump, land with the sword held high, then a firm nod
    const u = t % 2.6, cr = bump(0, 0.18, 0.18, 0.27, u), f = clamp((u - 0.25) / 0.48, 0, 1), fly = bump(0.25, 0.36, 0.62, 0.74, u), ld = u > 0.73 ? K.jelly(u - 0.73, 3, 5) : 0, q = cr * 0.9 + Math.max(0, ld) * 0.8, up = bump(0.22, 0.42, 2, 2.4, u), nod = bump(1.25, 1.4, 1.45, 1.7, u);
    air = f > 0 && f < 1; y = 4 * f * (1 - f) * 0.36; for (const k of 'LR') leg(k, -q * 0.75 - fly * 0.35, q * 1.45 + fly * 0.6, -q * 0.7 + fly * 0.2, 0.3 * fly);
    J.spine.scale.set(1 + q * 0.07, 1 - q * 0.11 + fly * 0.04, 1 + q * 0.07); R('spine', q * 0.16 - fly * 0.08 - up * 0.04); R('head', q * 0.1 - up * 0.1 + nod * 0.34);
    arm('R', mix(-0.75, -0.35, up) + cr * 0.6, mix(1, 2.15, up), mix(-0.45, -0.1, up)); arm('L', mix(0.1, -0.5, up), 0.62 + fly * 0.9, mix(-0.3, -1, up)); tip = [0.42, 1, 0.2 + cr * 0.8 - ld * 0.1]; hy = fly * 0.025; pl = fly * 0.6 - ld * 0.6 - nod * 0.3; if (u > 0.22 && u < 2.1) face = 2;
  } else if (anim === 'attack') { // sword back over the shoulder, a hop in, one big chop down to the ground, and a wobble
    const u = t % 1.5, wd = sstep(0, 0.32, u) * (1 - sstep(0.4, 0.5, u)), hit = sstep(0.4, 0.5, u) * (1 - sstep(0.95, 1.35, u)), j = u > 0.5 ? K.jelly(u - 0.5, 4, 6) * hit : 0, f = clamp((u - 0.32) / 0.18, 0, 1);
    air = f > 0 && f < 1; y = 4 * f * (1 - f) * 0.12; z = 0.3 * sstep(0.32, 0.5, u) * (1 - sstep(1, 1.4, u)) - wd * 0.06;
    leg('L', wd * -0.1 - hit * 0.6, wd * 0.3 + hit * 0.55); leg('R', -wd * 0.2 + hit * 0.45, wd * 0.4 + hit * 0.25);
    R('hips', 0, wd * -0.2 + hit * 0.16); R('spine', wd * -0.2 + hit * 0.3 + j * 0.06, wd * -0.25 + hit * 0.22); R('head', wd * 0.12 - hit * 0.22, wd * 0.4 - hit * 0.32);
    const a = u < 0.5 ? mix(0, 1, wd) : 0; arm('R', -0.75 - a * 1.2 - hit * 0.25 + j * 0.08, 1 + a * 0.75 - hit * 0.5, -0.45 - a * 0.3 + hit * 0.42); arm('L', 0.1 - wd * 0.7 + hit * 0.7, 0.62 + hit * 0.45, -0.3 - wd * 0.3);
    const th = 0.2 + wd * -0.95 + hit * (1.88 + j * 0.1); tip = [0.42 - hit * 0.2 + wd * 0.55 + bump(0.4, 0.44, 0.44, 0.5, u) * 0.5, Math.cos(th), s(th)]; flat = [hit * 1.6, 0.001, 1 - hit]; pl = wd * -0.3 + hit * 0.5 - j * 0.4; hy = Math.max(0, j) * 0.02; if (u > 0.36 && u < 1.05) face = 2;
  } else if (anim === 'faint') { // knocked out: sat on the grass, helmet over his eyes, head going round; now and then he nearly gets up
    const u = t % 4, tr = bump(2.6, 2.85, 2.95, 3.12, u), j = u > 3.12 ? K.jelly(u - 3.12, 3, 5) : 0, w = t * Math.PI; air = true;
    J.hips.position.y = 0.16 + tr * 0.05 - Math.max(0, j) * 0.012; for (const k of 'LR') leg(k, -1.5 + tr * 0.12, 0.06 + tr * 0.1, 0.1 + 0.1 * s(w + (k === 'L' ? 0 : 2)), 0.2);
    J.spine.scale.set(1 + j * 0.06, 1 - j * 0.09, 1 + j * 0.06); R('spine', 0.1 + s(w) * 0.03 - tr * 0.1, 0, Math.cos(w) * 0.05); R('head', 0.14 + s(w) * 0.1 - tr * 0.2 + j * 0.1, 0, Math.cos(w) * 0.13);
    arm('L', 0.12, 0.7 + tr * 0.35, -0.1); arm('R', -0.05, 0.85 + tr * 0.1, -0.1); tip = [1, -0.08, 0.8]; flat = [0, 1, 0]; hy = -0.1; hx = 0.16; wide = 1.09; pl = 0.25 + s(w - 0.8) * 0.12 + j * 0.3; face = 1;
  } else if (anim === 'bounced') {
    const u = t % 1.6, q = u < 0.07 ? u / 0.07 : K.jelly(u - 0.07, 2.6, 3.6), dn = Math.max(0, q); for (const k of 'LR') leg(k, -dn * 0.8, dn * 1.5, -dn * 0.7, dn * 0.15);
    J.spine.scale.set(1 + q * 0.09, 1 - q * 0.14, 1 + q * 0.09); J.head.scale.set(1 + q * 0.08, 1 - q * 0.14, 1 + q * 0.08); arm('L', 0.1, 0.62 + dn * 0.8, -0.3); arm('R', -0.75, 1 + dn * 0.3, -0.45); tip = [0.42 + dn * 0.35, 1, 0.2]; hs = q * 0.2; hy = q < 0 ? -q * 0.03 : 0; pl = q * 0.7; if (u < 0.4) face = 1;
  } else { // stands proud; once in a while he lifts the sword, looks it over, and puffs out his chest
    const u = t % 6, k = bump(2.2, 2.6, 4.1, 4.5, u), pf = bump(4.6, 4.9, 5.4, 5.8, u);
    R('head', br * 0.015 - k * 0.04 - pf * 0.1, k * 0.42, k * 0.08); R('spine', br * 0.012 - pf * 0.09, k * 0.06); J.spine.scale.set(1 + pf * 0.04, 1 + pf * 0.02, 1 + pf * 0.04); arm('R', -0.75 + br * 0.03 - k * 0.35, 1 - k * 0.05, -0.45 - k * 0.1); arm('L', 0.1, 0.62 + br * 0.02 + pf * 0.1, -0.3); tip = [0.42, 1, 0.2 + k * 0.1]; flat = [-k * s(bump(2.7, 3.1, 3.4, 3.8, u)) * 0.8, 0, 1]; pl += pf * -0.2 + K.jelly(Math.max(0, u - 5.4), 2, 4) * 0.12 * sstep(5.4, 5.5, u);
  }
  hat.position.y = who.hatY + hy; hat.rotation.set(who.hatX + hx, 0, 0); hat.scale.set(1 + Math.abs(hs) * 0.3, 1 - hs, 1 + Math.abs(hs) * 0.3).multiplyScalar(wide); if (who.plume) who.plume.rotation.x = -pl;
  // the lower boot always stands on the ground
  if (!air) { let lo = 9; J.hips.updateMatrix(); for (const k of 'LR') for (const n of ['leg', 'shin', 'foot']) J[n + k].updateMatrix(); for (const k of 'LR') for (const p of SOLE) { v.copy(p); for (const n of ['foot' + k, 'shin' + k, 'leg' + k, 'hips']) v.applyMatrix4(J[n].matrix); lo = Math.min(lo, v.y); } J.hips.position.y -= lo; }
  P.root.position.set(0, y, z);
  // the wrist turns so that the blade points where it should
  Z.set(...tip).normalize(); Y.set(...flat).addScaledVector(Z, -Z.dot(Y)).normalize(); X.crossVectors(Y, Z); mx.makeBasis(X, Y, Z);
  qa.identity(); for (let o = J.handR.parent; o && o !== group; o = o.parent) qa.premultiply(o.quaternion); J.handR.quaternion.copy(qa.invert()).multiply(qb.setFromRotationMatrix(mx));
  if (P.headMat.map !== P.faces[face]) P.headMat.map = P.faces[face];
}
export default {
  id: 'rpg_companion_recruit', label: 'Companion', family: 'People',
  blurb: 'A stout old knight in one plain steel top, with a round helmet, an orange plume and a grey chin beard. He keeps the grey and orange of the old model and carries one chunky sword.',
  build: () => make(HEADS.oldknight, 1.18), animate, anims: ['idle', 'talk', 'join', 'walk', 'attack', 'faint', 'bounced'],
  views: [{ label: 'Companion' }, { label: 'Lad in these clothes', build: () => make(HEADS.lad, 1), animate, old: false }],
  hitbox: [
    { type: 'cylinder', size: [0.44, 0.95], note: 'body and boots' },
    { type: 'cylinder', size: [0.58, 0.6], pos: [0, 0.95, 0], note: 'head' },
    { type: 'cylinder', size: [0.5, 0.42], pos: [0, 1.55, -0.03], bouncy: true, note: 'helmet: landing here bounces Lad' },
  ],
  bounce: 'He ducks, his helmet squashes and springs back, and the plume flips up.',
  notes: 'Uses models/people.js; clothes in wardrobe/rpg_companion_recruit.js. Start each from t = 0: "idle" 6 s, "join" 2.6 s (when he is recruited), "attack" 1.5 s (the blade lands at 0.5 s and he hops 0.3 m forward and back, so add no lunge), "faint" 4 s loop (knocked out, sitting down). The nodes "sword" and "plume" move on their own; both are walk-through on purpose. This is only Sir Bramble (archetype retired_knight): the other companions need their own heads and clothes.',
};
