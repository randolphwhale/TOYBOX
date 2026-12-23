// Card Duelist: a sly, sweet old lady with a big round bun, on the shared people body (../people.js).
// Her hair, glasses and clothes are in ../wardrobe/card_duelist.js. Three plain cards are her only prop.
import * as K from '../kit.js';
import { makePerson, HEADS, OUTFITS } from '../people.js';
const { V3, THREE, mix, sstep, clamp } = K, PI = Math.PI;
const bump = (a, b, c, d, u) => sstep(a, b, u) * (1 - sstep(c, d, u));

// ---------- a card: a thick cream slab with one round mark, the same on both sides. Origin at the bottom edge
const MARKS = ['#ee414a', '#2f7fe8', '#ffb52e'], W = 0.22, H = 0.36;
const card = (mark) => {
  const w = W / 2, h = H / 2, c = 0.04, dot = (z, y) => K.place(new THREE.CircleGeometry(0.054, 10), { p: [0, H * 0.74, z], r: [0, y, 0] });
  const slab = K.extrude([[-w + c, -h], [w - c, -h], [w, -h + c], [w, h - c], [w - c, h], [-w + c, h], [-w, h - c], [-w, -h + c]], 0.024, { bevel: 0 }); slab.translate(0, h, 0);
  return K.merge([K.tint(slab, () => '#fffaf0'), K.tint(K.merge([dot(0.018, 0), dot(-0.018, PI)]), () => mark)]);
};
const cardMat = K.mat('#ffffff', { vertexColors: true });

function make(head, wear, build) {
  const who = makePerson({ head, wear, build }), g = new THREE.Group(); g.add(who.root); g.userData.who = who;
  who.cards = MARKS.map((m, i) => { const q = new THREE.Mesh(card(m), cardMat); q.name = 'card' + i; q.castShadow = q.receiveShadow = true; g.add(q); return q; });
  who.hatX = who.rig.G.hat.rotation.x; return g;
}

// ---------- movement
const SOLE = [V3(-0.1, -0.115, 0.23), V3(0.1, -0.115, 0.23), V3(-0.1, -0.115, -0.12), V3(0.1, -0.115, -0.12)], v = V3(0, 0, 0), DOWN = V3(0, -1, 0), qa = new THREE.Quaternion(), eu = new THREE.Euler();
const mix3 = (a, b, t) => a.map((x, i) => mix(x, b[i], t));
const FAN = [-0.86, -0.24, 0.62], REST = [0.5, -0.86, 0.1]; // where each arm points; L holds the fan
function animate(group, t, { anim = 'idle' } = {}) {
  const who = group.userData.who, P = who.rig, J = who.joints, D = who.D, s = Math.sin, R = (n, x = 0, y = 0, z = 0) => J[n].rotation.set(x, y, z);
  const leg = (k, x, knee, out = 0) => { const q = k === 'L' ? -1 : 1; R('leg' + k, x, 0, q * out); R('shin' + k, knee); R('foot' + k, -x - knee, q * 0.2); };
  const br = s(t * 2.1);
  // what each animation sets: arm directions and elbows, the fan's tilt [x, y, z] and spread, the played card, knees, bun
  let L = [FAN[0], FAN[1] + br * 0.02, FAN[2]], Rr = [REST[0], REST[1], REST[2]], eL = 0.35, eR = 0.3, tilt = [0.2, -0.1, 0.38], spread = 0.68, take = 0, spin = 0, lift = 0, held = [0, 0, 0], dip = 0, sq = 0, y = 0, bun = br * 0.01, lean = 0, face = t % 3.7 < 0.12 ? 1 : 0;
  J.hips.position.y = D.hip; R('hips'); R('spine', 0.02 + br * 0.012); R('head', -0.02 + br * 0.015); J.spine.scale.setScalar(1); J.head.scale.setScalar(1);

  if (anim === 'talk') { // leans in, a finger wagging, as if sharing a secret
    const w = s(t * 4), n = s(t * 7); R('spine', 0.08 + n * 0.015, 0, 0.03 * s(t * 2)); R('head', 0.05 * n, 0.14 * s(t * 1.6), 0.08 * s(t * 2)); Rr = [0.72, -0.12 + w * 0.2, 0.72]; eR = 0.5 + w * 0.2; face = s(t * 13) > 0 ? 2 : 0; lean = n * 0.03; bun = s(t * 7 - 0.7) * 0.03;
  } else if (anim === 'play') { // picks the middle card, winds up, flicks it out at you, and holds it there
    const u = t % 3.4, reach = bump(0.1, 0.42, 0.5, 0.72, u), wind = bump(0.5, 0.85, 0.92, 1.04, u), out = bump(0.92, 1.04, 2.0, 2.4, u), back = bump(2.2, 2.6, 2.75, 3.1, u), j = u > 1.04 ? K.jelly(u - 1.04, 3, 5) : 0;
    Rr = mix3(REST, [-0.5, -0.35, 0.85], Math.max(reach, back)); Rr = mix3(Rr, [0.95, 0.75, -0.35], wind); Rr = mix3(Rr, [0.55, j * 0.12, 0.9], out); eR = 0.3 * (1 - out) + wind * 0.5; take = sstep(0.4, 0.5, u) * (1 - sstep(2.62, 2.74, u));
    held = [0.65 * (1 - out) - out * j * 0.25, 0, -0.3 * wind - 0.08 * out]; spin = sstep(0.92, 1.3, u); R('spine', 0.02 + out * 0.12 - wind * 0.1, reach * -0.15 + wind * 0.4 - out * 0.18, 0); R('head', out * -0.06 + reach * 0.03, reach * -0.35 - wind * 0.25 + out * 0.12 - back * 0.3, out * 0.1); dip = wind * 0.35 + Math.max(0, j) * 0.4 * out; bun = -wind * 0.08 + j * out * 0.12; if (u > 0.98 && u < 1.9) face = 2;
  } else if (anim === 'win') { // one happy hop, then she fans herself with her eyes shut, very pleased
    const u = t % 4, cr = bump(0, 0.14, 0.16, 0.24, u), f = clamp((u - 0.2) / 0.5, 0, 1), land = u > 0.7 ? K.jelly(u - 0.7, 2.8, 5) : 0, up = bump(0.14, 0.34, 0.65, 0.95, u), smug = bump(1.0, 1.35, 3.4, 3.8, u), w = s(u * 11) * smug;
    y = 4 * f * (1 - f) * 0.3; dip = cr * 0.9 + Math.max(0, land) * 0.7; Rr = mix3(REST, [0.8, 0.75, 0.2], up); L = mix3(L, [-0.95, 0.3, 0.45], up); L = mix3(L, [-0.74, -0.14, 0.8], smug); tilt = [0.2 + w * 0.22 + smug * 0.12, -0.1 + smug * 0.2, 0.38 + up * 0.35]; spread += up * 0.1; R('head', -up * 0.12 - smug * 0.12, smug * -0.12, smug * -0.1 + w * 0.02); R('spine', -smug * 0.05); bun = land * 0.12 + w * 0.02; sq = land * 0.1; face = u < 0.95 ? (u > 0.12 ? 2 : 0) : smug > 0.4 ? 1 : 0;
  } else if (anim === 'lose') { // a start, the fan droops shut, a sigh, then a gracious little nod
    const u = t % 4.6, st = bump(0, 0.1, 0.55, 0.9, u), j = u > 0.1 ? K.jelly(u - 0.1, 3, 4.5) : 0, sad = bump(0.7, 1.4, 2.7, 3.2, u), nod = bump(3.1, 3.35, 3.5, 3.9, u);
    y = 4 * clamp(u / 0.26, 0, 1) * (1 - clamp(u / 0.26, 0, 1)) * 0.09; L = mix3(L, [-0.92, 0, 0.5], st); L = mix3(L, [-0.6, -0.72, 0.4], sad); Rr = mix3(REST, [0.95, 0.05, 0.3], st); Rr = mix3(Rr, [0.25, -0.95, 0.15], sad); eR *= 1 - sad * 0.6;
    spread = mix(spread + st * (0.12 + j * 0.1), 0.12, sad); tilt = mix3(tilt, [0.75, 0.1, 0.5], sad); R('spine', 0.02 - st * 0.12 + sad * 0.16 + nod * 0.08); R('head', -st * 0.1 + sad * 0.24 + nod * 0.12, sad * 0.08 * s(u * 3), nod * 0.05); dip = sad * 0.3; bun = -st * j * 0.1 + sad * 0.07; face = u < 0.8 ? 2 : u > 1.5 && u < 2.3 ? 1 : nod > 0.3 ? 1 : 0;
  } else if (anim === 'bounced') {
    const u = t % 1.6, q = u < 0.07 ? u / 0.07 : K.jelly(u - 0.07, 2.6, 3.6); sq = q; dip = Math.max(0, q); L = mix3(L, [-0.95, -0.15, 0.45], dip); Rr = mix3(REST, [0.95, 0, 0.2], dip); spread += q * 0.12; tilt = [0.2 + dip * 0.2, -0.1, 0.38 + dip * 0.15]; if (u < 0.4) face = 1;
  } else { // studies her cards, nudges one up, then slides you a sideways look
    const u = t % 6.4, read = bump(0.6, 1.0, 2.7, 3.0, u), sly = bump(3.0, 3.35, 5.2, 5.7, u); lift = bump(1.5, 1.7, 4.9, 5.3, u);
    R('head', br * 0.015 + read * 0.12 + sly * 0.05, s(t * 0.6) * 0.04 - read * 0.42 + sly * 0.25, sly * -0.13 - read * 0.04); R('spine', 0.02 + br * 0.012 + sly * 0.06, sly * -0.12); tilt = [0.2, -0.1 - read * 0.1, 0.38]; Rr = mix3(REST, [-0.4, -0.02, 0.9], bump(1.15, 1.45, 1.75, 2.1, u)); bun += K.jelly(u - 3.3, 1.6, 3) * 0.05;
  }

  for (const k of 'LR') leg(k, -dip * 0.8, dip * 1.5, dip * 0.15);
  const arm = (k, d, e) => { J['arm' + k].quaternion.setFromUnitVectors(DOWN, v.set(...d).normalize()); R('fore' + k, -e); }; arm('L', L, eL); arm('R', Rr, eR); J.spine.rotation.x += lean;
  J.spine.scale.set(1 + sq * 0.08, 1 - sq * 0.14, 1 + sq * 0.08); J.head.scale.copy(J.spine.scale); if (P.G.bun) { P.G.bun.rotation.x = bun; P.G.bun.scale.set(1 + sq * 0.2, 1 - sq * 0.4, 1 + sq * 0.2); } P.G.hat.scale.set(1 + sq * 0.15, 1 - sq * 0.3, 1 + sq * 0.15); P.G.hat.rotation.x = who.hatX;
  if (y < 0.001) { let lo = 9; J.hips.updateMatrix(); for (const k of 'LR') for (const n of ['leg', 'shin', 'foot']) J[n + k].updateMatrix(); for (const k of 'LR') for (const p of SOLE) { v.copy(p); for (const n of ['foot' + k, 'shin' + k, 'leg' + k, 'hips']) v.applyMatrix4(J[n].matrix); lo = Math.min(lo, v.y); } J.hips.position.y -= lo; }
  P.root.position.y = y; if (P.headMat.map !== P.faces[face]) P.headMat.map = P.faces[face];

  // the cards stand in the fist: their lower ends are inside the palm, whichever hand has them
  who.root.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(group.matrixWorld).invert(), palm = (k) => who.J['hand' + k].getWorldPosition(V3(0, 0, 0)).applyMatrix4(inv), pL = palm('L'), pR = palm('R');
  who.cards.forEach((c, i) => {
    const a = (1 - i) * spread, q = new THREE.Quaternion().setFromEuler(eu.set(...tilt)); c.position.set(0, -0.02 + (i === 1 ? lift * 0.06 : 0), (1 - i) * 0.03).applyAxisAngle(V3(0, 0, 1), a).applyQuaternion(q).add(pL); c.quaternion.copy(q).multiply(qa.setFromEuler(eu.set(0, 0, a)));
    if (i === 1 && take) { c.position.lerp(V3(0, -0.02, 0).add(pR), take); c.quaternion.slerp(qa.setFromEuler(eu.set(held[0], spin * PI * 2, held[2])), take); }
  });
}
const nan = { ...OUTFITS.nan };
export default {
  id: 'card_duelist', label: 'Card Duelist', family: 'Townsfolk',
  blurb: 'A sly, sweet old lady with one big round bun, round glasses and three plain cards. She keeps the grey hair, yellow flower, purple top and green of the old one, and now stands on the same body as Pip.',
  build: () => make(HEADS.nan, nan, 1), animate, anims: ['idle', 'talk', 'play', 'win', 'lose', 'bounced'],
  views: [{ label: 'Card Duelist' }, { label: 'Pip in these clothes', build: () => make(HEADS.pip, { ...nan, hat: OUTFITS.pip.hat }, 1), old: false }, { label: 'Baker in these glasses', build: () => make(HEADS.baker, { ...OUTFITS.baker, face: nan.face }, 1.16), old: false }],
  hitbox: [{ type: 'cylinder', size: [0.4, 0.95], note: 'skirt and cardigan' }, { type: 'cylinder', size: [0.5, 0.88], pos: [0, 0.95, 0], bouncy: true, note: 'head' }, { type: 'sphere', size: [0.28], pos: [0, 2.03, -0.13], bouncy: true, note: 'the bun: landing here bounces Pip' }],
  bounce: 'She ducks, her bun squashes flat like a cushion and springs back, and the cards fan wide.',
  notes: '"win" and "lose" are her own result, not the player\'s. idle 6.4 s, play 3.4, win 4, lose 4.6, bounced 1.6: start each from t = 0. In "play" the card snaps out at 1.04 s, the moment for the sound. Nodes card0 to card2 follow her hands by themselves and are walk-through on purpose. Garments: cardigan, skirt, round glasses.',
};
