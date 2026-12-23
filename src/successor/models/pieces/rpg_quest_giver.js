// Quest Giver: a kindly old wizard with one big plain hat and a walking staff, on the shared people body (../people.js).
// His clothes, hair and head are in ../wardrobe/rpg_quest_giver.js.
import * as K from '../kit.js';
import { makePerson, HEADS, OUTFITS } from '../people.js';
const { V3, THREE, mix, sstep, jelly } = K;
const bump = (a, b, c, d, u) => sstep(a, b, u) * (1 - sstep(c, d, u));
const PLANT = V3(0.48, 0, 0.16), UP = V3(0, 1, 0); // where the staff stands, in the body's own space
const SOLE = [V3(-0.1, -0.115, 0.23), V3(0.1, -0.115, 0.23), V3(-0.1, -0.115, -0.12), V3(0.1, -0.115, -0.12)], v = V3(0, 0, 0), palm = V3(0, 0, 0), base = V3(0, 0, 0), dir = V3(0, 0, 0);
const staffGeo = () => K.loft([[0, 0.036, 0.036], [0.5, 0.042, 0.042], [0.79, 0.046, 0.046], [0.83, 0.085, 0.085], [0.905, 0.108, 0.108], [0.98, 0.078, 0.078], [1.005, 0.025, 0.025]], { seg: 10 });

function make(head) {
  const who = makePerson({ head, wear: OUTFITS.elder }), g = new THREE.Group(); g.add(who.root); g.userData.who = who;
  who.staff = new THREE.Mesh(staffGeo(), K.mat('#a8693a')); who.staff.name = 'staff'; who.staff.castShadow = true; who.rig.root.add(who.staff);
  who.hatX = who.rig.G.hat.rotation.x; who.hatY = who.rig.G.hat.position.y; return g;
}
// a point on a joint, in the body's own space
const local = (J, p, names) => { for (const n of names) { J[n].updateMatrix(); p.applyMatrix4(J[n].matrix); } return p; };
function animate(group, t, { anim = 'idle' } = {}) {
  const who = group.userData.who, J = who.joints, D = who.D, P = who.rig, hat = P.G.hat, s = Math.sin, R = (n, x = 0, y = 0, z = 0) => J[n].rotation.set(x, y, z);
  const arm = (k, x, out, elbow = 0) => { R('arm' + k, x, 0, (k === 'L' ? -1 : 1) * out); R('fore' + k, elbow); };
  const crouch = (q, out = 0) => { for (const k of 'LR') { R('leg' + k, -q * 0.8, 0, (k === 'L' ? -1 : 1) * out); R('shin' + k, q * 1.5); R('foot' + k, -q * 0.7, (k === 'L' ? -1 : 1) * 0.2); } };
  const br = s(t * 2.1); let y = 0, lift = 0, tilt = 0, face = t % 3.7 < 0.12 ? 1 : 0, hx = 0, hy = 0, hz = 0, hs = 0;
  J.hips.position.y = D.hip; R('hips'); J.spine.scale.setScalar(1); J.head.scale.setScalar(1); R('spine', 0.05 + br * 0.012); R('head', 0.01 + br * 0.015, s(t * 0.7) * 0.1); crouch(0); arm('L', 0.1, 0.5 + br * 0.02, -0.35); arm('R', -0.75, 1.05 + br * 0.01, -0.2);
  if (anim === 'talk') { // nods along, with one hand telling the story
    const w = s(t * 3.6); R('spine', 0.06 + 0.02 * s(t * 3.6 + 1), 0.05 * w, 0.02 * w); R('head', 0.06 * s(t * 7), 0.12 * s(t * 1.3), 0.06 * w); arm('L', -0.95 + 0.25 * w, 0.45 + 0.15 * s(t * 3.6 + 1.2), -0.75 + 0.35 * s(t * 3.6 + 0.8)); hz = -0.03 * s(t * 3.6 - 0.7); if (face !== 1) face = s(t * 13) > 0 ? 2 : 0;
  } else if (anim === 'wave') {
    const u = t % 2.8, k = bump(0.12, 0.4, 2.2, 2.6, u), pre = bump(0, 0.12, 0.12, 0.3, u), w = s((u - 0.4) * 11) * k; arm('L', mix(0.1, -0.45, k) + pre * 0.3, mix(0.5, 1.8, k), -0.35 * (1 - k)); J.foreL.rotation.z = -0.3 * k - 0.38 * w; R('spine', 0.05, 0, 0.06 * k); R('head', -0.03 * k, -0.08 * k, -0.1 * k + 0.03 * w); hz = 0.03 * w; if (k > 0.5) face = 2;
  } else if (anim === 'offer') { // draws the hand back, leans in and holds it out, waits, then nods
    const u = t % 4, pre = bump(0, 0.3, 0.3, 0.6, u), k = bump(0.35, 0.75, 3, 3.5, u), o = k + jelly(u - 0.75, 2.2, 5) * 0.08 * (u > 0.75), nod = bump(2, 2.2, 2.25, 2.5, u);
    R('spine', 0.05 - pre * 0.08 + o * 0.17, -0.12 * pre + 0.16 * o); R('head', -0.12 * o + nod * 0.22, -0.1 * o, 0.09 * k); arm('L', mix(0.1, -1.3, o) + pre * 0.5, mix(0.5, 0.3, k), mix(-0.35, -0.2, k) - pre * 0.5); hx = nod * 0.05; if (k > 0.6 && u < 2.9) face = 2;
  } else if (anim === 'cheer') { // two hops with the staff in the air
    const u = (t % 0.95) / 0.95, h = K.hop(u, 0.3), q = Math.max(0, h.squash), land = jelly(u * 0.95, 3, 6); y = h.y * 0.17; crouch(q * 0.55 + h.y * 0.12, h.y * 0.12); lift = 1; tilt = -0.62 + 0.12 * h.y;
    R('spine', 0.02 + q * 0.12 - h.y * 0.06); R('head', -0.08 - h.y * 0.06 + q * 0.06, 0, 0.05 * s(t * 3.3)); arm('L', -0.35, 1.95 + 0.15 * h.y - q * 0.25, -0.15); arm('R', -0.55, 1.85 + 0.15 * h.y - q * 0.25, -0.15); hy = h.y * 0.03; hs = land * 0.06; face = 2;
  } else if (anim === 'bounced') {
    const u = t % 1.6, q = u < 0.07 ? u / 0.07 : jelly(u - 0.07, 2.6, 3.6), dn = Math.max(0, q); crouch(dn, dn * 0.15);
    J.spine.scale.set(1 + q * 0.08, 1 - q * 0.14, 1 + q * 0.08); J.head.scale.set(1 + q * 0.08, 1 - q * 0.14, 1 + q * 0.08); arm('L', 0.1, 0.5 + dn * 0.9, -0.35); hs = q * 0.34; hy = q < 0 ? -q * 0.07 : 0; if (u < 0.45) face = 1;
  } else { // leans on the staff, nods off, and wakes with a start
    const u = t % 8, z = sstep(3.2, 5.4, u) * (1 - sstep(6, 6.12, u)), up = u > 6 ? jelly(u - 6.12, 1.8, 3.5) * sstep(6, 6.12, u) : 0, snore = s((u - 3.2) * 3) * z;
    J.spine.rotation.x += 0.1 * z + 0.02 * snore - 0.05 * up; J.spine.rotation.z = -0.04 * z; J.head.rotation.x += 0.13 * z + 0.03 * snore - 0.1 * up; J.head.rotation.y *= 1 - z; J.head.rotation.z = -0.08 * z; J.armL.rotation.z += 0.12 * z - 0.35 * Math.max(0, up);
    hx = 0.02 * z; hy = 0.05 * Math.max(0, up); crouch(0.12 * z); if (z > 0.45 && u < 6.05) face = 1; else if (u > 6.05 && u < 6.7) face = 2;
  }
  hat.position.y = who.hatY + hy; hat.rotation.set(who.hatX + hx, 0, hz); hat.scale.set(1 + Math.abs(hs) * 0.35, 1 - hs, 1 + Math.abs(hs) * 0.35);
  let lo = 9; for (const k of 'LR') for (const p of SOLE) lo = Math.min(lo, local(J, v.copy(p), ['foot' + k, 'shin' + k, 'leg' + k, 'hips']).y); J.hips.position.y -= lo; // the lower shoe always stands on the ground
  P.root.position.y = y;
  // the staff always runs through the closed hand: standing on the ground, or carried when lift = 1
  local(J, palm.set(0, -0.1, 0.01), ['handR', 'foreR', 'armR', 'spine', 'hips']); base.copy(PLANT); base.y = -y;
  if (lift) { dir.set(-Math.sin(tilt), Math.cos(tilt), 0.12).normalize(); base.copy(palm).addScaledVector(dir, -0.27); } else dir.copy(palm).sub(base).normalize();
  who.staff.position.copy(base); who.staff.quaternion.setFromUnitVectors(UP, dir);
  if (P.headMat.map !== P.faces[face]) P.headMat.map = P.faces[face];
}
export default {
  id: 'rpg_quest_giver', label: 'Quest Giver', family: 'People',
  blurb: 'A kindly old wizard in one plain purple robe and one big pointed hat, with a short round white beard and a wooden walking staff. He keeps the purple, the beard and the staff of the original, and now stands on the same body as Pip.',
  build: () => make(HEADS.elder), animate, anims: ['idle', 'talk', 'wave', 'offer', 'cheer', 'bounced'],
  views: [{ label: 'Quest Giver' }, { label: 'Pip in these clothes', build: () => make(HEADS.pip), animate, old: false }],
  hitbox: [
    { type: 'cylinder', size: [0.45, 0.95], note: 'robe and shoes' },
    { type: 'cylinder', size: [0.48, 0.62], pos: [0, 0.95, 0], note: 'head and beard' },
    { type: 'cylinder', size: [0.74, 0.14], pos: [0, 1.56, -0.02], bouncy: true, note: 'hat brim' },
    { type: 'cylinder', size: [0.34, 0.6], pos: [0, 1.7, -0.08], bouncy: true, note: 'hat: landing here bounces Pip' },
  ],
  bounce: 'He ducks, the tall hat squashes flat and springs back up.',
  notes: 'Uses models/people.js; clothes in wardrobe/rpg_quest_giver.js. No quest mark is built: the game shows its own above the hat. "idle" nods off once every 8 s, "offer" is 4 s with the empty left hand held out from 0.8 to 3 s (hang a reward on the handL socket), "wave" 2.8 s, "bounced" 1.6 s: start each from t = 0. The node "staff" always passes through the right hand and is walk-through on purpose.',
};
