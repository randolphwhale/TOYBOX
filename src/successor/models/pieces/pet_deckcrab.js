// Deckcrab: a round blue crab with mitten claws. Shell, face, two claws, four stubby legs, two red ball feelers (see dev/remodel/DETAIL.md).
import * as K from '../kit.js';
const { V3, TAU, clamp, mix, sstep, THREE } = K;
const BLUE = '#2f93f5', RED = '#f0392f', INK = '#15152a', S = Math.sin, PIV = 0.3;
const SIDES = [['L', -1], ['R', 1]], FEET = [['F', 0.31, 0.21], ['B', 0.31, -0.19]];

// the whole face is one picture: round friendly eyes set close together and a small smile
const faces = {}, clampEdge = (t) => { t.wrapS = THREE.ClampToEdgeWrapping; return t; }; // the picture must not repeat past its edge
const face = (mode) => faces[mode] ||= clampEdge(K.sticker(128, (g) => {
  for (const s of [-1, 1]) {
    const x = s * 0.45, y = 0.2;
    if (mode === 'shut') K.line(g, [[x - 0.24, y - 0.02], [x, y - 0.2, x + 0.24, y - 0.02]], INK, 0.1);
    else if (mode === 'happy') K.line(g, [[x - 0.24, y - 0.1], [x, y + 0.3, x + 0.24, y - 0.1]], INK, 0.11);
    else if (mode === 'dizzy') { K.line(g, [[x - 0.18, y + 0.18], [x + 0.18, y - 0.18]], INK, 0.11); K.line(g, [[x - 0.18, y - 0.18], [x + 0.18, y + 0.18]], INK, 0.11); }
    else { const k = mode === 'wide' ? 1.1 : 1, l = mode === 'side' ? 0.08 : -s * 0.04; K.oval(g, x, y, 0.33 * k, 0.43 * k, '#ffffff'); K.oval(g, x + l, y - 0.04, 0.18, 0.26, INK); K.oval(g, x + l + 0.06, y + 0.08, 0.065, 0.085, '#ffffff'); }
  }
  if (mode === 'wide' || mode === 'dizzy') K.oval(g, 0, -0.5, 0.1, 0.12, INK);
  else K.line(g, [[-0.2, -0.42], [0, -0.68, 0.2, -0.42]], INK, 0.085);
}));

function build({ color = BLUE } = {}) {
  const M = new K.Model('deckcrab'), all = [], at = {}, parts = [], dark = '#' + new THREE.Color(color).lerp(new THREE.Color('#14205e'), 0.5).getHexString(), lite = '#' + new THREE.Color(color).offsetHSL(-0.015, 0.06, 0.08).getHexString();
  const joint = (n, p, x, y, z) => { const o = p ? at[p] : [0, 0, 0]; M.joint(n, p, [x - o[0], y - o[1], z - o[2]]); at[n] = [x, y, z]; all.push(n); };
  // everything is one skin: give a shape its colour and the joint it follows (or two, with fn = share of the second)
  const on = (g, a, tone, b = null, fn = null) => {
    if (tone) K.tint(g, () => tone); const p = g.attributes.position, n = p.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const w = b ? clamp(fn(p.getY(i)), 0, 1) : 0; si[i * 4] = all.indexOf(a); sw[i * 4] = 1 - w; if (b) { si[i * 4 + 1] = all.indexOf(b); sw[i * 4 + 1] = w; } }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); parts.push(g);
  };
  joint('body', null, 0, PIV, 0);
  const shell = K.loft([[0.1, 0.2, 0.14], [0.15, 0.34, 0.26], [0.28, 0.45, 0.345], [0.44, 0.43, 0.33], [0.57, 0.31, 0.235], [0.63, 0.13, 0.1]], { seg: 14, rings: 6 });
  const pic = K.patch(shell, { cy: 0.36, w: 0.445 });
  on(K.gradY(shell, 0.02, 0.45, dark, color), 'body');
  M.each((s, k) => {
    for (const [n, x, z] of FEET) {
      joint('foot' + n + k, null, s * x, 0, z);
      const q = Math.sign(z); on(K.loft([[0, 0.06, 0.06, z + q * 0.03, 2, s * (x + 0.04)], [0.05, 0.08, 0.08, z + q * 0.02, 2, s * (x + 0.03)], [0.26, 0.075, 0.075, z * 0.7, 2, s * (x - 0.07)]], { seg: 6, rings: 2, capB: false }), 'body', dark, 'foot' + n + k, (y) => sstep(0.2, 0.06, y));
    }
    // claw: a short arm that swells into a mitten, with a thumb on the inside. Drawn once for the right, mirrored for the left
    const c = 'claw' + k, C = [0.38, 0.3, 0.12], put = (g) => { g.translate(...C); return s < 0 ? K.mirrorX(g) : g; };
    joint(c, 'body', s * C[0], C[1], C[2]); joint('thumb' + k, c, s * (C[0] + 0.13), C[1] + 0.07, C[2] + 0.15);
    on(put(K.tube([V3(-0.04, 0, -0.02), V3(0.17, 0, 0.13)], 0.06, 0.06, { seg: 5, rings: 1 })), c, dark);
    on(put(K.loft([[-0.075, 0.06, 0.05, 0.15, 2, 0.19], [-0.03, 0.135, 0.11, 0.15, 2, 0.195], [0.08, 0.175, 0.14, 0.15, 2, 0.21], [0.19, 0.14, 0.12, 0.155, 2, 0.245], [0.3, 0.095, 0.09, 0.16, 2, 0.25], [0.37, 0.045, 0.045, 0.165, 2, 0.215]], { seg: 8 })), c, lite);
    on(put(K.loft([[0.04, 0.08, 0.075, 0.15, 2, 0.11], [0.14, 0.075, 0.075, 0.15, 2, 0.055], [0.22, 0.055, 0.055, 0.155, 2, 0.05], [0.27, 0.025, 0.025, 0.16, 2, 0.07]], { seg: 6, capA: false })), 'thumb' + k, lite);
    joint('feeler' + k, 'body', s * 0.17, 0.57, 0.08);
    on(K.loft([[0.53, 0.036, 0.036, 0.08, 2, s * 0.17], [0.76, 0.028, 0.028, 0.1, 2, s * 0.235]], { seg: 5, rings: 1, capA: false, capB: false }), 'feeler' + k, dark);
    on(K.place(K.ball(0.085, 0.085, 0.085, 7), { p: [s * 0.245, 0.8, 0.1] }), 'feeler' + k, RED);
  });
  M.face = M.add(pic, K.stickerMat(face('open')).clone(), 'body', { p: [0, -PIV, 0], name: 'face' });
  M.skin(K.merge(parts), K.mat('#ffffff'), all, { name: 'crab' });
  return M.bake();
}

// ---------- movement. claw: [forward, turn in, raise outward]; snap: 1 shut, below 0 wide open; feet stay planted while the body moves
const span = (u, a, b, c, d) => sstep(a, b, u) - sstep(c, d, u);
function pose(M, o) {
  const J = M.rest(), q = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, sq: 0, L: [0, 0, 0], R: [0, 0, 0], snapL: 0, snapR: 0, feel: [0, 0], feelX: 0, feet: null, lift: 0, splay: 0, step: 0, face: 'open', ...o };
  J.body.position.set(q.x, PIV + q.y - q.sq * 0.18, q.z); J.body.rotation.set(q.rx, q.ry, q.rz); K.squash(J.body, q.sq); const round = [1 / J.body.scale.x, 1 / J.body.scale.y, 1 / J.body.scale.z];
  SIDES.forEach(([k, s], i) => {
    const c = q[k]; J['claw' + k].rotation.set(c[0], s * c[1], -s * c[2]); J['thumb' + k].rotation.z = s * (0.18 - 0.5 * q['snap' + k]); J['feeler' + k].rotation.set(q.feelX, 0, -s * q.feel[i]); J['feeler' + k].scale.set(...round); // the red balls stay round when the shell squashes
    for (const [n] of FEET) { const f = J['foot' + n + k], d = q.feet?.[n + k]; f.position.x += s * q.splay; f.position.y += q.lift; f.position.z += q.step; if (d) { f.position.x += d[0]; f.position.y += d[1]; } }
  });
  const m = face(q.face); if (M.face.material.map !== m) M.face.material.map = m;
}
// quick sideways steps, corner to corner: planted for half the stride, lifted for the other half
const steps = (t, hz, len, up) => Object.fromEntries([['FL', 0], ['BR', 0.06], ['FR', 0.5], ['BL', 0.56]].map(([n, ph]) => { const u = (t * hz + ph) % 1; return [n, [len * (u < 0.5 ? 1 - u * 4 : -Math.cos((u - 0.5) * TAU)), u < 0.5 ? 0 : S((u - 0.5) * TAU) * up]]; }));
const same = (a) => ({ L: a, R: a }), both = (v) => ({ snapL: v, snapR: v });

function animate(group, t, { anim = 'idle' } = {}) {
  const M = group.userData.model, blink = t % 3.3 < 0.12;
  if (anim === 'walk') { // sideways toward +X, claws held up and clicking in time
    const hz = 2.4, w = t * hz * TAU;
    pose(M, { feet: steps(t, hz, 0.09, 0.08), y: 0.015 + S(w * 2 + 0.6) * 0.018, rz: -0.06 + S(w) * 0.07, sq: S(w * 2 - 0.6) * 0.035, L: [0, 0, 0.12 + S(w - 0.8) * 0.12], R: [0, 0, 0.12 - S(w - 0.8) * 0.12], snapL: S(w) * 0.8, snapR: -S(w) * 0.8, feel: [-0.22 - S(w - 0.9) * 0.14, 0.22 + S(w - 0.9) * 0.14], face: blink ? 'shut' : 'side' });
  } else if (anim === 'happy') { // crouch, then two hops with the claws up, snapping
    const u = t % 2.2, p = u / 0.6, hop = p < 2 ? K.hop(p, 0.3) : { y: 0, squash: 0 }, land = K.jelly(u - 1.2, 3.5, 6), up = span(u, 0.05, 0.25, 1.5, 1.9), y = hop.y * 0.24;
    pose(M, { y, lift: y * 0.85, sq: hop.squash * 0.18 + land * 0.16, rz: (p < 1 ? 1 : -1) * hop.y * 0.13, ...same([0, 0, 0.3 * up + 0.15 * hop.y]), ...both(S(u * 26) * up), feel: [hop.squash * 0.3 + land * 0.4, hop.squash * 0.3 + land * 0.4], face: u < 1.8 ? 'happy' : 'open' });
  } else if (anim === 'attack') { // haul back with claws wide open, lunge, both snap shut at 0.5 s
    const u = t % 1.7, back = span(u, 0.05, 0.32, 0.4, 0.5), go = span(u, 0.4, 0.5, 0.8, 1.15), hit = K.jelly(u - 0.5, 5, 7), shut = sstep(0.47, 0.51, u) * go;
    pose(M, { z: -0.09 * back + 0.22 * go, y: -0.03 * back, rx: -0.2 * back + 0.08 * go, sq: 0.12 * back + 0.12 * hit, ...same([0.38 * go - 0.35 * back, -0.45 * go + 0.25 * back, 0.3 * back]), step: 0.14 * go, ...both(-1.2 * back + 1.1 * shut), feelX: 0.4 * back - 0.4 * go + hit * 0.6, face: back + go > 0.5 ? 'wide' : 'open' });
  } else if (anim === 'faint') { // totters, drops flat with its legs out; gets up at 3.4 s only so the gallery can loop
    const u = t % 4, tot = S(u * 12) * 0.12 * span(u, 0, 0.2, 0.4, 0.55), d = sstep(0.42, 0.56, u) - sstep(3.4, 3.65, u), land = K.jelly(u - 0.56, 3.5, 5) * d;
    pose(M, { y: -0.09 * d, rz: tot, sq: 0.03 * d + 0.18 * land, splay: 0.11 * d, ...same([0.75 * d, 0, 0.55 * d - land * 0.3]), ...both(-0.4 * d), feel: [1.0 * d - land * 0.4 - tot, 1.0 * d - land * 0.4 + tot], face: u < 3.5 && u > 0.05 ? 'dizzy' : 'open' });
  } else if (anim === 'sleep') { // sits down, claws folded in front, breathing
    const b = K.wave(t, 0.3), l = K.wave(t, 0.3, -0.15);
    pose(M, { y: -0.085, sq: 0.02 + b * 0.03, splay: 0.07, ...same([0.75 + b * 0.03, -0.35, 0]), ...both(0.7), feel: [0.45 + l * 0.08, 0.45 + l * 0.08], feelX: 0.3, face: 'shut' });
  } else if (anim === 'bounced') { // Pip lands at 0.08 s
    const u = t % 1.6, k = u < 0.08 ? u / 0.08 : K.jelly(u - 0.08, 2.8, 4), l = u < 0.08 ? 0 : K.jelly(u - 0.16, 2.8, 3.6), up = Math.max(0, -k) * 0.16;
    pose(M, { sq: k * 0.38, y: up, lift: up * 0.6, splay: Math.max(0, k) * 0.08, ...same([0, 0, l * 0.5]), ...both(-l), feel: [l * 0.7, l * 0.7], face: u < 0.3 ? 'shut' : u < 1.3 ? 'happy' : 'open' });
  } else { // idle: breathes, then lifts one claw and gives it two snaps
    const u = t % 5, b = K.wave(t, 0.6), l = K.wave(t, 0.6, -0.15), sn = span(u, 2.4, 2.65, 3.6, 3.95), clk = Math.max(0, S((u - 2.65) * 14)) * sn;
    pose(M, { sq: b * 0.025, rz: 0.05 * sn, L: [0, 0, l * 0.04], R: [0, 0, l * 0.04 + 0.28 * sn], snapR: -0.8 * sn + clk * 2, feel: [l * 0.06 + clk * 0.15, l * 0.06 + clk * 0.15], face: sn > 0.6 ? 'happy' : blink ? 'shut' : 'open' });
  }
}
export default {
  id: 'pet_deckcrab', label: 'Deckcrab', family: 'Pets',
  blurb: 'A round blue crab with two big mitten claws. It keeps the blue, the friendly face and the two red ball feelers, and now it really is a crab: it scuttles sideways and snaps its claws.',
  build, animate, anims: ['idle', 'walk', 'happy', 'attack', 'faint', 'sleep', 'bounced'],
  hitbox: [
    { type: 'box', size: [0.78, 0.2, 0.58], pos: [0, 0, 0], note: 'legs' },
    { type: 'box', size: [0.86, 0.38, 0.62], pos: [0, 0.2, 0], bouncy: true, note: 'shell: landing here bounces Pip' },
    { type: 'capsule', size: [0.17, 0.47], pos: [-0.59, 0.22, 0.27], bouncy: true, note: 'claw' },
    { type: 'capsule', size: [0.17, 0.47], pos: [0.59, 0.22, 0.27], bouncy: true, note: 'claw' },
  ],
  variants: [{ label: 'Blue' }, { label: 'Shimmer', opts: { color: '#f4649f' } }],
  bounce: 'The shell squashes flat, the legs spread, then it springs up with its claws and feelers flying, and grins.',
  notes: 'walk goes sideways toward +X, so turn the model a quarter turn when it travels (also when it follows Pip); scale time with speed, one stride is about 0.36 m. attack: both claws snap shut at 0.5 s, when the hit should land. faint: hold at 2 s to stay down. opts.color recolours it (Shimmer is the rare battle colour). Joints: body (squash), claw and thumb L/R, feeler L/R, foot FL FR BL BR (planted, not carried by the body). The face mesh swaps its picture.',
};
