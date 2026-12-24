// Spitter: a seed pod in a flower pot. Plain as the Wobbler: a pod with five broad grooves, a flower for a mouth, two leaves, a clay pot.
// The spit follows from the build: a seed climbs the hooked stem, the pod swells, the flower closes, the seed pops out.
import * as K from '../kit.js';
const { V3, TAU, THREE, mix, sstep, clamp } = K;
const MAGENTA = '#d146c6', PINK = '#ff9fd0', GREEN = '#2c9a5a', CLAY = '#e07c43', SOIL = '#6b3d22', SEED = '#ffcf33'; // the six main colours
const INK = '#2a1238', BROW = '#74186a', THROAT = '#4d0f45';
const shade = (c, h, s, l) => '#' + new THREE.Color(c).offsetHSL(h, s, l).getHexString(); // a close relative of a main colour
const plain = (g, c) => K.gradY(g, 0, 1, c, c);
const LOBES = 5, SEG = LOBES * 10, HEAD = [0, 1.07, 0], NECK = [0, 0.97, -0.3], SNOUT = [0, -0.16, 0.28];

// ---------- the head, as rings from the stem to the mouth: [z, radius, centre y, petal]
const POD = [[-0.385, 0, -0.1, 0], [-0.365, 0.115, -0.092, 0], [-0.31, 0.215, -0.063, 0], [-0.2, 0.325, -0.02, 0], [-0.06, 0.395, 0.006, 0], [0.08, 0.402, 0.008, 0], [0.17, 0.362, -0.006, 0], [0.235, 0.28, -0.05, 0], [0.29, 0.182, -0.118, 0], [0.335, 0.144, -0.152, 0], [0.4, 0.14, -0.16, 0]];
const RINGS = [1.8, 2.2, 2.7, 3.2, 3.8, 4.4, 5, 5.5, 6, 6.5, 7, 8, 10]; // where the pod is cut, counted along POD; the face lies between the 6th and the 12th
const FLOWER = [[0.392, 0.132, -0.16, 0.01], [0.415, 0.174, -0.16, 0.06], [0.452, 0.16, -0.16, 0.052], [0.456, 0.094, -0.16, 0]];
const along = (x) => { const i = Math.min(POD.length - 2, Math.floor(x)), P = (k) => POD[clamp(k, 0, POD.length - 1)]; return POD[0].map((_, k) => K.cr(P(i - 1)[k], P(i)[k], P(i + 1)[k], P(i + 2)[k], x - i)); };
const valley = (u) => 1 - Math.abs(Math.sin(Math.PI * u * LOBES)) ** 0.9; // 1 in the middle of a groove, 0 on top of a segment
const groove = (r, z) => sstep(0.12, 0.3, r) * (1 - sstep(0.09, 0.27, z)); // how deep: from under the cap over the crown, fading out above the eyes
function ringPoint([z, r, cy, petal], u, wide = 1) {
  const a = u * TAU, R = r - 0.055 * groove(r, z) * valley(u) + petal * wide * (1 - valley(u)); return V3(Math.sin(a) * R, cy + Math.cos(a) * R, z);
}
const skin = (rings, wide) => K.skinGrid(SEG, rings.length - 1, (u, v) => ringPoint(rings[Math.round(v * (rings.length - 1))], u, wide));

// ---------- the pot, [radius, y]: straight walls and a square-cut collar
const POT = [[0, 0], [0.27, 0], [0.284, 0.014], [0.362, 0.35], [0.424, 0.342], [0.437, 0.354], [0.456, 0.487], [0.444, 0.502], [0.384, 0.502], [0.368, 0.4]];

// ---------- a leaf: one blade folded along the middle, hanging over the rim
function leafGeo(pts, wide) {
  const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), X = [-1, 0, 1, 0], Up = [0.28, 0, 0.28, -0.13];
  const blade = K.skinGrid(4, 17, (u, v) => {
    const i = Math.round(u * 4) % 4, p = c.getPoint(v), T = c.getTangent(v), side = V3(-T.z, 0, T.x).normalize().applyAxisAngle(T, 0.4 * v), up = side.clone().cross(T).normalize(); if (up.y < 0) up.negate();
    const W = wide * (0.16 * (1 - v) + 0.012 + 0.98 * Math.sin(Math.PI * v ** 0.85) ** 0.85); return p.addScaledVector(side, X[i] * W).addScaledVector(up, Up[i] * W * 1.1);
  }, { capA: true, capB: true }), dark = new THREE.Color(shade(GREEN, 0.03, 0, -0.1)), light = new THREE.Color(GREEN); let n = 0;
  return K.crease(K.tint(blade, (x) => '#' + dark.clone().lerp(light, sstep(0.05, 0.45, x) * (n++ % 5 === 1 ? 0.45 : 1)).getHexString()), 27); // darker at the foot and along the fold
}

// ---------- the painted face: Wobbler's eyes, with the worried brows of the original
const faces = {};
const face = (mode) => faces[mode] ||= K.sticker(128, (g) => {
  const up = mode === 'wide' ? 0.07 : mode === 'strain' ? -0.1 : 0;
  for (const s of [-1, 1]) {
    const x = s * 0.47, y = -0.2;
    if (mode === 'shut') K.line(g, [[x - 0.26, y], [x, y - 0.26, x + 0.26, y]], INK, 0.11);
    else if (mode === 'strain') K.line(g, [[x + s * 0.24, y + 0.3], [x - s * 0.22, y], [x + s * 0.24, y - 0.3]], INK, 0.12);
    else if (mode === 'dizzy') { K.line(g, [[x - 0.21, y + 0.24], [x + 0.21, y - 0.24]], INK, 0.12); K.line(g, [[x - 0.21, y - 0.24], [x + 0.21, y + 0.24]], INK, 0.12); }
    else { const k = mode === 'wide' ? 0.72 : 1; K.oval(g, x, y, 0.4, 0.5, '#ffffff'); K.oval(g, x - s * 0.06, y - 0.05, 0.23 * k, 0.34 * k, INK); K.oval(g, x - s * 0.06 + 0.08 * k, y + 0.09 * k, 0.085 * k, 0.115 * k, '#ffffff'); }
    K.line(g, [[s * 0.26, 0.62 + up], [s * 0.56, 0.62 + up, s * 0.8, 0.4 + up]], BROW, 0.17);
  }
}, 1.5);

const STEM = [V3(0, 0.4, 0.02), V3(0, 0.55, -0.07), V3(0, 0.66, -0.19), V3(0, 0.75, -0.245), V3(0, 0.85, -0.26), V3(0, 0.94, -0.24)]; // goes steeply into the cap and ends inside, so no pose can bare its end
const LUMPS = [0.2, 0.4, 0.6, 0.8]; // where along the stem
const cache = {};
function shapes(wide = 1) {
  const S = cache[wide] ||= {}; if (S.head) return S;
  const pod = skin(RINGS.map(along)), front = pod.clone(); front.setIndex([...pod.index.array].slice(SEG * 6 * 5, SEG * 6 * 11));
  S.face = K.patch(front, { cy: 0.205, w: 0.67, h: 0.45, lift: 0.0015 }).translate(...HEAD);
  K.gradY(pod, -0.45, 0.3, shade(MAGENTA, -0.03, -0.02, -0.08), shade(MAGENTA, 0.005, 0.03, 0.04));
  const c = pod.attributes.color; for (let i = 0; i < c.count; i++) { // the grooves are a little darker, softly
    const [z, r] = along(RINGS[Math.floor(i / (SEG + 1))]), k = 0.38 * groove(r, z) * valley(i % (SEG + 1) / SEG); c.setXYZ(i, c.getX(i) * (1 - k), c.getY(i) * (1 - k), c.getZ(i) * (1 - k * 0.6)); }
  // the green cap: five short points round the end of the stem, lying on the pod
  const cap = K.skinGrid(SEG, 4, (u, v) => {
    const j = Math.round(v * 4), x = [0, 0.4, 0.75, 1, 1][j] * mix(2, 3.45, 1 - Math.abs(((u * LOBES) % 1) * 2 - 1) ** 0.95), a = along(x), b = along(x + 0.02), l = Math.hypot(b[0] - a[0], b[1] - a[1]), up = j === 4 ? -0.02 : 0.018; return ringPoint([a[0] - (b[1] - a[1]) / l * up, x && a[1] + (b[0] - a[0]) / l * up, a[2], 0], u);
  });
  const seed = K.ball(0.05, 0.045, 0.075, 12), seeds = [-1, 0, 1].map((i) => K.place(seed.clone(), { p: [Math.sin(i / LOBES * TAU) * 0.338, Math.cos(i / LOBES * TAU) * 0.338, -0.09], r: [0.25, 0, -i / LOBES * TAU] })); // in the grooves, where the original had its studs
  S.head = K.merge([pod, plain(skin(FLOWER, wide), PINK), plain(cap, GREEN), ...seeds.map((g) => plain(g, SEED))]).translate(...HEAD);
  S.throat = K.flip(K.place(K.lathe([[0, -0.1], [0.07, -0.1], [0.096, -0.002], [0.115, -0.008]], { seg: 16, smoothing: 1 }), { r: [Math.PI / 2, 0, 0] }));
  const stalk = (lump) => { const w = (v) => 0.066 - 0.012 * v - 0.02 * sstep(0.8, 1, v) + (lump == null ? 0 : mix(0.066, 0.022, sstep(0.25, 0.78, lump)) * Math.exp(-(((v - lump) / 0.115) ** 2))); return K.tube(STEM, w, w, { seg: 10, rings: 14, up: V3(1, 0, 0) }); };
  S.stem = K.gradY(stalk(), 0.42, 0.8, shade(GREEN, 0.03, 0, -0.1), GREEN);
  const lumps = LUMPS.map((v) => stalk(v)); S.stem.morphAttributes = { position: lumps.map((g) => g.attributes.position), normal: lumps.map((g) => g.attributes.normal) }; // the seed on its way up, at four places
  const clay = K.crease(K.lathe(POT, { seg: 40, smoothing: 1 }), 32);
  S.pot = K.merge([K.gradY(clay, 0, 0.5, shade(CLAY, -0.02, 0, -0.1), CLAY), plain(K.lathe([[0.37, 0.41], [0, 0.45]], { seg: 40, smoothing: 1 }), SOIL)]);
  S.leaf = leafGeo([V3(0.02, 0.43, 0.02), V3(0.16, 0.62, 0.05), V3(0.36, 0.7, 0.09), V3(0.55, 0.62, 0.13), V3(0.66, 0.47, 0.15)], 0.16);
  S.puff = K.tube(Array.from({ length: 12 }, (_, i) => V3(Math.sin(i / 12 * TAU) * 0.13, Math.cos(i / 12 * TAU) * 0.13, 0)), 0.026, 0.026, { seg: 6, rings: 28, closed: true, up: V3(0, 0, 1) });
  S.shot = K.loft([[-0.13, 0.03, 0.03], [-0.09, 0.09, 0.09], [0.0, 0.115, 0.115], [0.09, 0.085, 0.085], [0.17, 0.012, 0.012]], { seg: 12, rings: 8 });
  return S;
}

function build({ size = 'm' } = {}) {
  const S = shapes({ s: 0.55, xl: 1.55 }[size] || 1), M = new K.Model('spitter'), white = K.mat('#ffffff'), big = size === 'l' || size === 'xl';
  M.joint('pot'); M.joint('turn', 'pot', [0, 0.43, 0]);
  M.joint('stem1', 'turn'); M.joint('stem2', 'stem1', [0, 0.29, -0.2]);
  M.joint('aim', 'stem2', [0, NECK[1] - 0.72, NECK[2] + 0.2]); M.joint('head', 'aim', [0, HEAD[1] - NECK[1], HEAD[2] - NECK[2]]);
  M.joint('snout', 'head', SNOUT); M.joint('lips', 'snout', [0, 0, 0.11]); M.joint('shot', 'snout', [0, 0, 0.06], [Math.PI / 2, 0, 0]); M.socket('ember', 'lips', [0, 0, 0.06]); M.joint('puff', 'aim');
  M.add(S.pot, K.mat('#ffffff', { finish: 'matte', spec: 0 }), 'pot');
  const names = ['turn', 'stem1', 'stem2', 'head'], at = [0.43, 0.54, 0.7, 0.86];
  M.stem = M.skin(S.stem.clone(), white, names, { name: 'stem', weight: (x, y) => { let i = 0; while (i < 2 && y > at[i + 1]) i++; const f = sstep(at[i], at[i + 1], y); return { [names[i]]: 1 - f, [names[i + 1]]: f }; } });
  M.each((s, k) => { M.joint('leaf' + k, 'turn', [0, 0.03, 0]); if (size !== 's' || s > 0) M.add(s < 0 ? K.mirrorX(S.leaf) : S.leaf, white, 'leaf' + k, { p: [0, -0.46, 0], s: big ? [1.08, 1, 1.35] : 1 }); });
  const weight = (x, y, z) => { const a = sstep(0.2, 0.33, z), b = sstep(0.34, 0.4, z); return { head: 1 - a, snout: a * (1 - b), lips: a * b }; }, soft = ['head', 'snout', 'lips'];
  M.skin(S.head.clone(), white, soft, { name: 'pod', weight });
  M.face = M.skin(S.face.clone(), K.stickerMat(face('open')), soft, { name: 'face', weight });
  M.throat = M.add(S.throat, K.mat(THROAT, { finish: 'crisp', unique: true }), 'lips', { p: [0, 0, 0.065], name: 'throat', shadow: false });
  M.shot = M.add(S.shot, K.mat(SEED, { emissive: SEED, glow: 0.35 }), 'shot', { name: 'shot', shadow: false }); M.shot.visible = false;
  M.puff = M.add(S.puff, K.glow('#fff3fa', { opacity: 0.5 }).clone(), 'puff', { name: 'puff', shadow: false }); M.puff.visible = false;
  return M.bake();
}

// ---------- movement
const back = (x) => { const c = 1.9; x = clamp(x, 0, 1) - 1; return 1 + (c + 1) * x * x * x + c * x * x; }; // eases in with a little overshoot
const bump = (x, w) => Math.exp(-((x / w) ** 2));
const sq = (o, k) => o.scale.set(1 + k * 0.5, 1 - k, 1 + k * 0.5);
const bend = (J, k) => { J.stem1.rotation.x += k * 0.45; J.stem2.rotation.x += k * 0.6; J.head.rotation.x -= k * 0.7; }; // + leans forward; the head stays nearly level
const leaves = (J, k) => { J.leafL.rotation.z -= k; J.leafR.rotation.z += k; }; // + lifts them
const press = (J, k) => { leaves(J, 0.05 * k); for (const q of [J.leafL, J.leafR]) q.scale.set(1, 1 - 0.76 * k, 1 - 0.25 * k); };                     // flat over the rim, out of the way of the falling head
const rock = (J, a) => { const z = a < 0 ? -0.268 : 0.268; J.pot.rotation.x = a; J.pot.position.set(0, Math.sin(a) * z, z * (1 - Math.cos(a))); }; // tips on the edge of the foot
const gulp = (M, J, u) => { // the head ducks for a seed and lifts with its lips apart, while the seed climbs the stem and pops in
  const duck = sstep(0, 0.07, u) * (1 - sstep(0.08, 0.17, u)), lift = sstep(0.1, 0.2, u) * (1 - sstep(0.27, 0.42, u)), v = u / 0.3;
  J.aim.position.y += 0.035 * bump(u - 0.33, 0.06) - 0.045 * duck + 0.05 * lift; J.head.rotation.x += 0.16 * duck - 0.06 * lift; sq(J.head, 0.07 * duck - 0.05 * lift); J.lips.scale.addScalar(0.13 * lift - 0.1 * duck); leaves(J, 0.12 * lift - 0.06 * duck);
  if (v < 1.25) LUMPS.forEach((at, i) => (M.stem.morphTargetInfluences[i] = clamp(1 - Math.abs(v - at) / 0.2, 0, 1)));
};
const swell = (J, k) => J.head.scale.multiply(V3(1 + 0.2 * k, 1 + 0.11 * k, 1 + 0.06 * k));                                       // the pod swells
const purse = (J, k) => { J.lips.scale.multiply(V3(1 - 0.36 * k, 1 - 0.36 * k, 1 + 0.25 * k)); };                                 // the flower closes round the seed
const DARK = new THREE.Color(THROAT), LIT = new THREE.Color('#ffb52e');
const FIRE = 0.6;

function animate(group, t, { anim = 'idle' } = {}) {
  const M = group.userData.model, J = M.rest(), w = K.wave; let mode = 'open', glow = 0, cork = 0; M.puff.visible = false; M.stem.morphTargetInfluences.fill(0);
  if (anim === 'aim') { // the head snaps round to each target, the leaves arrive late
    const Q = [[0, 0], [0.75, -0.35], [-0.7, 0.12], [-0.2, -0.5]], i = Math.floor(t / 1.2) % 4, k = t % 1.2, A = Q[i], B = Q[(i + 1) % 4], f = back((k - 0.15) / 0.36), v = bump(k - 0.32, 0.12), dy = B[0] - A[0];
    J.turn.rotation.y = mix(A[0], B[0], f); J.aim.rotation.x = mix(A[1], B[1], f) - (B[1] > A[1] ? 0.16 * v : 0); /* chin up on the way down, clear of the leaves */ J.head.rotation.z = dy * 0.18 * v; J.leafL.rotation.y = J.leafR.rotation.y = -dy * 0.3 * v; leaves(J, -0.25 * v); if (k > 0.18 && k < 0.32) mode = 'shut';
  } else if (anim === 'charge') { // swallows a seed up the stem, then holds it behind its lips, trembling, leaves pressed on the rim
    const u = t % 2, off = 1 - sstep(1.7, 1.95, u), k = sstep(0.27, 0.7, u) * off, sh = k * Math.sin(t * 56);
    gulp(M, J, u); bend(J, -0.45 * k); swell(J, k * (1 + 0.12 * w(t, 2.5))); purse(J, k); J.head.position.x += sh * 0.009; J.head.rotation.z = sh * 0.02; leaves(J, -0.1 * k + sh * 0.03); cork = sstep(0.4, 0.75, u) * off; glow = k * (0.75 + 0.25 * w(t, 4)); if (k > 0.45) mode = 'strain';
  } else if (anim === 'spit') { // the shot leaves at FIRE
    const u = t % 2, a = u - FIRE, held = 1 - sstep(-0.03, 0.01, a), k = sstep(0.25, 0.5, u) * held, go = a > -0.06 ? bump(a - 0.025, 0.055) : 0;
    const kick = a > 0.05 ? sstep(0.05, 0.13, a) * Math.exp(-(a - 0.05) * 3.4) * Math.cos((a - 0.13) * TAU * 1.6) * (1 - sstep(1.1, 1.3, a)) : 0; // 1 = thrown back
    gulp(M, J, u); bend(J, -0.45 * k + 0.55 * go - (kick > 0 ? 1.05 : 0.6) * kick); J.head.rotation.x += 0.06 * Math.max(0, kick) - 0.26 * go; J.snout.position.y -= 0.03 * Math.max(0, kick); swell(J, k);
    if (a > -0.04) { J.head.scale.set(1 - 0.13 * go + 0.05 * kick, 1 - 0.13 * go + 0.05 * kick, 1 + 0.14 * go - 0.07 * kick); }
    J.snout.scale.set(1 + 0.3 * bump(a + 0.13, 0.07), 1 + 0.3 * bump(a + 0.13, 0.07), 1 + 0.4 * go - 0.22 * kick); purse(J, k); if (a > -0.03) J.lips.scale.addScalar(0.42 * go - 0.06 * kick);
    leaves(J, -0.1 * k - 0.3 * go - 0.1 * kick); J.leafL.rotation.y += 0.45 * go - 0.35 * kick; J.leafR.rotation.y -= 0.45 * go - 0.35 * kick; rock(J, -0.17 * kick); cork = sstep(-0.24, -0.04, a) * (a < 0 ? 1 : 0); glow = k; mode = k > 0.4 || (a > -0.05 && a < 0.09) ? 'strain' : a >= 0.09 && a < 0.75 ? 'wide' : 'open';
    if (a > 0.045 && a < 0.5) { // a ring of breath flies straight on while the plant rocks back, so the bend of the stem is taken out of it
      const p = a / 0.5, m = new THREE.Matrix4(); J.pot.updateMatrix(); m.copy(J.pot.matrix).multiply(new THREE.Matrix4().setPosition(J.turn.position)); for (const j of [J.stem1, J.stem2]) { j.updateMatrix(); m.multiply(j.matrix); } m.multiply(new THREE.Matrix4().setPosition(J.aim.position)).invert();
      J.puff.position.set(0, 0.91, 0.7 + 0.5 * Math.sqrt(p)).applyMatrix4(m); J.puff.quaternion.setFromRotationMatrix(m); J.puff.scale.setScalar(0.7 + 1.1 * Math.sqrt(p)); M.puff.visible = true; M.puff.material.opacity = 0.5 * (1 - sstep(0.2, 1, p));
    }
  } else if (anim === 'bounced') { // Pip lands on the head: it dips, springs up and wobbles; the breath is knocked out of the lips
    const u = t % 1.6, k = u < 0.08 ? u / 0.08 : K.jelly(u - 0.08, 2.6, 4); sq(J.head, k > 0 ? 0.36 * k : 0.2 * k); J.aim.position.y -= 0.1 * k; J.lips.scale.setScalar(1 + 0.22 * k); J.head.rotation.z = 0.12 * K.jelly(u - 0.2, 2, 3); leaves(J, -0.16 * k); sq(J.pot, 0.04 * k); if (u < 0.5) mode = 'shut';
  } else if (anim === 'stomped') { // plops down into its own pot, sits there dizzy, then pops up again
    const u = t % 2.6, dn = back(u / 0.16) * (1 - back((u - 1.85) / 0.4)), hit = u > 0.1 ? K.jelly(u - 0.1, 3, 5) : 0, dz = sstep(0.2, 0.4, u) * (1 - sstep(1.7, 1.85, u));
    J.stem2.position.y -= 0.13 * dn; J.aim.position.y -= 0.095 * dn; J.head.rotation.x = -0.36 * dn; sq(J.head, 0.2 * dn + 0.16 * hit); J.head.rotation.z = 0.12 * Math.sin(u * 7) * dz; J.head.rotation.y = 0.15 * Math.cos(u * 7) * dz; press(J, sstep(0, 0.03, u) * (1 - back((u - 1.93) / 0.4))); leaves(J, -0.04 * hit); sq(J.pot, 0.06 * hit); if (u > 0.05 && u < 1.85) mode = 'dizzy';
  } else { // breathes, and takes a nervous look to each side
    const u = t % 5, look = 0.35 * (back((u - 0.9) / 0.4) - 2 * back((u - 2.3) / 0.5) + back((u - 3.9) / 0.4)), br = w(t, 0.4);
    J.head.rotation.y = look; J.stem1.rotation.z = 0.05 * w(t, 0.2) - look * 0.12; J.head.rotation.z = -look * 0.15; sq(J.head, 0.022 * br); J.lips.scale.setScalar(1 - 0.05 * w(t, 0.4, -0.12)); leaves(J, 0.06 * w(t, 0.4, -0.15) - 0.03); if ((u > 0.88 && u < 1.02) || (u > 2.3 && u < 2.44) || (u > 4.5 && u < 4.62)) mode = 'shut';
  }
  M.shot.visible = cork > 0.01; J.shot.scale.setScalar(0.35 + 0.45 * cork); J.shot.position.z = mix(-0.02, 0.1, cork); M.throat.material.color.lerpColors(DARK, LIT, glow);
  const m = face(mode); if (M.face.material.map !== m) M.face.material.map = m;
}

// what it spits: one of its own seeds
export function buildSeed() { const M = new K.Model('spitter_seed'); M.joint('spin', null, [0, 0.12, 0], [Math.PI / 2, 0, 0]); M.add(shapes().shot, K.mat(SEED), 'spin'); return M.bake(); }
const wholeShot = {
  build(o) { const g = new THREE.Group(), a = build(o), b = buildSeed(); g.add(a, b); g.userData = { a, b, model: a.userData.model }; return g; },
  animate(g, t) { const { a, b } = g.userData, f = t % 2 - FIRE; animate(a, t, { anim: 'spit' }); b.visible = f > 0 && f < 0.7; b.position.set(0, 0.77 - 0.9 * f * f, 0.84 + 3.6 * Math.max(0, f)); b.rotation.x = 0.5 * f; },
};
const hitbox = ({ size = 'm' } = {}) => [
  { type: 'cylinder', size: [0.33, 0.35], note: 'the pot' }, { type: 'cylinder', size: [0.456, 0.16], pos: [0, 0.342, 0], note: 'the collar' }, { type: 'cylinder', size: [0.1, 0.3], pos: [0, 0.48, -0.16], note: 'the stem' },
  { type: 'sphere', size: [0.4], pos: [0, 1.07, 0], bouncy: true, note: 'the head: landing here bounces Pip. Moves with the joint "head"' },
  { type: 'box', size: size === 'xl' ? [0.5, 0.5, 0.17] : [0.42, 0.42, 0.17], pos: [0, size === 'xl' ? 0.66 : 0.7, 0.38], note: 'the mouth: turns with the head' },
];
export default {
  id: 'enemy_turret', label: 'Spitter', family: 'Enemies',
  blurb: 'A seed pod in a clay pot. Five broad grooves, a flower for a mouth, a bent stem and two leaves. The worried brows and three of the yellow studs are kept.',
  build, animate, anims: ['idle', 'aim', 'charge', 'spit', 'bounced', 'stomped'], hitbox,
  sizes: { s: { scale: 0.6, label: 'Tiny Spitter', note: 'A young pod: one leaf and a small mouth.' }, l: { scale: 1.6, label: 'Big Spitter', note: 'Broader leaves.' }, xl: { scale: 2.5, label: 'Huge Spitter', note: 'Broader leaves, and large petals round the mouth.' } },
  views: [{ label: 'Spitter' }, { label: 'A whole shot', ...wholeShot, anims: ['spit'] }],
  bounce: 'The head squashes and dips on its stem, springs up and wobbles, and the leaves flap.',
  notes: 'Main colours: MAGENTA pod, PINK flower, GREEN plant, CLAY pot, SOIL, SEED; every other shade is derived from them, except the face. After animate, set joint "turn" (rotation.y) to face Pip and "aim" (rotation.x, minus is up) to tilt. In "spit" the shot leaves at 0.6 s from the socket "ember". The seed is the exported buildSeed(). Leaves are walk-through. "stomped" recovers only so the gallery can loop.',
};
