// Farmer: on the shared people body (../people.js), with a straw hat, one fat plait, dungarees and a basket of apples.
// Hair and dungarees are in ../wardrobe/npc_meadow_farmer.js.
import * as K from '../kit.js';
import { makePerson, HEADS, OUTFITS } from '../people.js';
const { V3, THREE, sstep } = K;
const bump = (a, b, c, d, u) => sstep(a, b, u) * (1 - sstep(c, d, u));

// hangs from the palm: the handle's top is at the origin
function basket() {
  const col = (g, c) => K.tint(g, () => c), apple = (x, y, z, r) => K.place(col(K.loft([[-0.045, 0.082, 0.082], [0.025, 0.098, 0.098], [0.075, 0.062, 0.062], [0.058, 0.004, 0.004]], { seg: 6, capA: false, capB: false }), '#e8323a'), { p: [x, y, z], r });
  const m = new THREE.Mesh(K.merge([
    col(K.tube([V3(-0.185, -0.29, 0), V3(-0.145, -0.1, 0), V3(0, 0, 0), V3(0.145, -0.1, 0), V3(0.185, -0.29, 0)], 0.034, 0.028, { seg: 5, rings: 6, up: V3(0, 0, 1) }), '#b9772f'),
    K.gradY(K.loft([[-0.47, 0.135, 0.125], [-0.31, 0.2, 0.18], [-0.275, 0.215, 0.195], [-0.285, 0.165, 0.145]], { seg: 9 }), -0.47, -0.31, '#b9772f', '#dd9f4c'),
    apple(-0.082, -0.25, 0.015, [0.2, 0, 0.2]), apple(0.085, -0.24, 0.02, [0.15, 0.5, -0.2]),
  ]), K.mat('#ffffff', { vertexColors: true })); m.castShadow = m.receiveShadow = true; m.name = 'basket'; return m;
}
const SOLE = [V3(-0.1, -0.115, 0.23), V3(0.1, -0.115, 0.23), V3(-0.1, -0.115, -0.12), V3(0.1, -0.115, -0.12)], v = V3(0, 0, 0), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), eu = new THREE.Euler();

function make(head) {
  const who = makePerson({ head, wear: OUTFITS.farmer }), g = new THREE.Group(); g.add(who.root); g.userData.who = who;
  who.basket = basket(); who.J.handL.add(who.basket); return g;
}
function animate(group, t, { anim = 'idle', dt } = {}) {
  const who = group.userData.who, J = who.joints, s = Math.sin; who.move(t, anim, { dt });
  let ax = -0.95, az = 0.55, el = -0.45, swing = s(t * 1.7) * 0.05, side = 0, y = 0, sq = 0;
  if (anim === 'idle') { // now and then looks down at the apples, lifts them, and nods
    const u = t % 6, k = bump(2, 2.5, 4.2, 4.7, u), nod = k * s((u - 2.9) * 8) * bump(2.9, 3, 3.6, 3.7, u);
    J.head.rotation.y += (-0.5 - J.head.rotation.y) * k; J.head.rotation.x += 0.2 * k + nod * 0.08; ax -= k * 0.22; swing += K.jelly(u - 2.5, 1.3, 1.8) * 0.16;
  } else if (anim === 'talk') { ax += s(t * 4) * 0.06; swing += s(t * 4 - 0.8) * 0.08; }
  else if (anim === 'wave') side = s(t * 4.5) * 0.08;
  else if (anim === 'walk') { const w = t * 0.7 * who.rig.F.runSpeed; ax += s(w * 2) * 0.07; swing = 0.1 + s(w * 2 - 0.9) * 0.2; side = s(w - 0.6) * 0.14; }
  else if (anim === 'cheer') { const h = K.hop(t * 1.5, 0.3); y = h.y * 0.16; sq = h.squash; ax = -1.35 - h.y * 0.3; az = 0.6 + h.y * 0.25; el = -0.25; swing = s(t * 1.5 * K.TAU - 0.7) * 0.22; }
  else if (anim === 'bounced') { const u = t % 1.6, q = K.jelly(u, 2.6, 3.4); az += q * 0.25; ax += q * 0.3; swing = -K.jelly(u, 1.5, 2) * 0.35; }
  J.armL.rotation.set(ax, 0, -az); J.foreL.rotation.set(el, 0, 0);
  const d = Math.max(0, sq); J.spine.scale.set(1 + sq * 0.05, 1 - sq * 0.08, 1 + sq * 0.05);
  if (anim === 'cheer') for (const k of 'LR') { const up = y * 3; J['leg' + k].rotation.x = -d * 0.6 - up * 0.5; J['shin' + k].rotation.x = d * 1.2 + up * 1.2; J['foot' + k].rotation.x = -d * 0.6 - up * 0.2; }
  if (anim !== 'walk') { // the lower boot stands on the ground, then the hop is added
    let lo = 9; J.hips.updateMatrix(); for (const k of 'LR') { for (const n of ['leg', 'shin', 'foot']) J[n + k].updateMatrix(); for (const p of SOLE) { v.copy(p); for (const n of ['foot' + k, 'shin' + k, 'leg' + k, 'hips']) v.applyMatrix4(J[n].matrix); lo = Math.min(lo, v.y); } } J.hips.position.y -= lo; who.rig.root.position.y = y;
  }
  // the basket hangs straight down whatever the arm does, plus its own swing
  q0.identity(); for (let o = who.basket.parent; o && o !== group; o = o.parent) q0.premultiply(o.quaternion); who.basket.quaternion.copy(q0.invert()).multiply(q1.setFromEuler(eu.set(swing, 0.35, side)));
}
export default {
  id: 'npc_meadow_farmer', label: 'Farmer', family: 'Townsfolk',
  blurb: 'The Farmer now stands on the same body as Lad, with plain black eyes and one fat plait. The straw hat, yellow top, blue dungarees, red neckerchief and basket of apples all stay, and Lad can wear the clothes.',
  build: () => make(HEADS.farmer), animate, anims: ['idle', 'talk', 'wave', 'walk', 'cheer', 'bounced'],
  views: [{ label: 'Farmer' }, { label: 'Lad in these clothes', build: () => make(HEADS.lad), animate, old: false }],
  hitbox: [
    { type: 'cylinder', size: [0.38, 0.92], note: 'body' },
    { type: 'cylinder', size: [0.48, 0.6], pos: [0, 0.92, 0], note: 'head' },
    { type: 'cylinder', size: [0.86, 0.12], pos: [0, 1.56, 0], bouncy: true, note: 'hat brim' },
    { type: 'cylinder', size: [0.48, 0.32], pos: [0, 1.62, -0.03], bouncy: true, note: 'top of the hat: landing here bounces Lad' },
  ],
  bounce: 'The farmer ducks, the straw hat squashes flat and springs back, and the basket swings.',
  notes: 'Uses models/people.js; hair and dungarees in wardrobe/npc_meadow_farmer.js. The node "basket" always hangs straight down from the left hand and is walk-through on purpose. "idle" repeats every 6 s, "bounced" every 1.6 s: start each from t = 0.',
};
