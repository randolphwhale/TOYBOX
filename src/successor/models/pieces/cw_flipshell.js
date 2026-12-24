// Flipshell: a flat green pebble with a turtle in it. Smooth side up is a platform, spiky yellow belly up is not. To turn over it
// pulls its feet in, hops, and the shell rolls round the head. Plain on purpose (see dev/remodel/DETAIL.md).
import * as K from '../kit.js';
const { V3, clamp, sstep, ease } = K;
const MINT = '#7fe3ab', INK = '#14302c';
const AX = 0.33, HIP = 0.2;                       // height of the shell's rim (it rolls about this line), and of the hips
const SPIKES = { s: [3, 0.22], m: [4, 0.22], l: [4, 0.27], xl: [4, 0.32] }; // how many, how tall

// the face is one picture: the old model's round eyes, and a small smile
const faces = {};
const face = (mode) => faces[mode] ||= K.sticker(128, (g) => {
  for (const s of [-1, 1]) {
    if (mode === 'shut') K.line(g, [[s * 0.2, 0.26], [s * 0.46, 0.08, s * 0.72, 0.26]], INK, 0.1);
    else { const k = mode === 'wide' ? 1.12 : 1; K.oval(g, s * 0.46, 0.24, 0.35 * k, 0.43 * k, '#ffffff'); K.oval(g, s * 0.4, 0.2, 0.19, 0.26, INK); K.oval(g, s * 0.4 + 0.07, 0.31, 0.065, 0.085, '#ffffff'); }
  }
  if (mode === 'wide') K.oval(g, 0, -0.5, 0.12, 0.14, INK); else K.line(g, [[-0.25, -0.42], [0, -0.66, 0.25, -0.42]], INK, 0.09);
}, 1.2);

const cache = {};
function shapes() {
  if (cache.shell) return cache;
  const top = K.loft([[-0.05, 0.5, 0.48, 0, 2.3], [-0.01, 0.575, 0.55, 0, 2.3], [0.07, 0.565, 0.54, 0, 2.3], [0.17, 0.5, 0.475, 0, 2.3], [0.235, 0.36, 0.345, 0, 2.2], [0.255, 0.16, 0.16]], { seg: 16, rings: 6, capA: false });
  const belly = K.loft([[-0.13, 0.3, 0.29, 0, 2.2], [-0.11, 0.43, 0.41, 0, 2.3], [-0.03, 0.51, 0.49, 0, 2.3]], { seg: 16, rings: 2, capB: false });
  cache.shell = K.merge([K.gradY(top, -0.05, 0.24, '#14694a', '#249a66'), K.tint(belly, () => '#ffc94a')]);
  cache.head = K.lumpy(new K.THREE.SphereGeometry(1, 12, 8), (v) => { const lo = sstep(0.3, -0.5, v.y); v.set(v.x * (0.225 + 0.025 * lo), v.y * 0.215, v.z * (0.215 + (v.z > 0 ? 0.04 * lo : 0.05))); });
  cache.face = K.patch(cache.head, { cy: 0.02, w: 0.4, h: 0.333 });
  cache.foot = K.loft([[0, 0.115, 0.14, 0.03], [0.06, 0.13, 0.155, 0.03], [0.17, 0.115, 0.125, 0.01], [0.3, 0.075, 0.075]], { seg: 8, rings: 3 });
  return cache;
}
const spikesOf = (n, h) => K.merge([...Array(n)].map((_, i) => {
  const a = ((i + 0.5) / n) * K.TAU, g = K.loft([[-0.03, 0.12, 0.12], [h * 0.55, 0.075, 0.075], [h, 0.028, 0.028]], { seg: 6, rings: 2, capA: false });
  return K.place(g, { r: [Math.cos(a) * 0.16, 0, -Math.sin(a) * 0.16], p: [Math.sin(a) * 0.25, 0, Math.cos(a) * 0.24] });
}));
const FEET = [['FL', -1, 1], ['FR', 1, 1], ['BL', -1, -1], ['BR', 1, -1]];

function build({ size = 'm' } = {}) {
  const S = shapes(), M = new K.Model('flipshell');
  M.joint('base'); M.joint('body', 'base', [0, AX, 0]); M.joint('roll', 'body'); M.joint('spikes', 'roll', [0, -0.11, 0], [Math.PI, 0, 0]);
  M.joint('head', 'body', [0, 0.07, 0.66]);
  M.add(S.shell, K.mat('#ffffff'), 'roll');
  M.add(spikesOf(...(SPIKES[size] || SPIKES.m)), K.mat('#fff3d2'), 'spikes');
  M.add(S.head, K.mat(MINT), 'head');
  M.face = M.add(S.face, K.stickerMat(face('open')).clone(), 'head', { name: 'face' });
  for (const [k, x, z] of FEET) { M.joint('foot' + k, 'base', [x * 0.37, HIP, z * 0.34], [0, x * z * 0.35, 0]); M.add(S.foot, K.mat(MINT), 'foot' + k, { p: [0, -HIP, 0] }); }
  return M.bake();
}

function animate(group, t, { anim = 'walk', up = 'smooth' } = {}) {
  const M = group.userData.model, J = M.rest(); let side = up === 'spike' ? 1 : 0, turn = 0, rock = 0, press = 0, tuck = 0, mode = t % 3.3 < 0.12 ? 'shut' : 'open';
  if (anim === 'walk') { // a waddle: diagonal feet together, the head a little late
    const p = t * 1.5 * K.TAU, s = Math.sin(p); rock = 0.06 * s; J.body.position.y += 0.025 * Math.abs(Math.cos(p));
    J.head.rotation.z = -0.1 * Math.sin(p - 0.7); J.head.position.z += 0.025 * Math.sin(p * 2);
    for (const [k, x, z] of FEET) { const q = p + (x * z > 0 ? 0 : Math.PI); J['foot' + k].position.z += Math.cos(q) * 0.09; J['foot' + k].position.y += Math.max(0, -Math.sin(q)) * 0.07; }
  } else if (anim === 'warn') { // each knock bigger than the last, then a held breath
    const u = t % 1.6, k = sstep(0, 1.1, u) * (1 - sstep(1.25, 1.4, u)); rock = 0.2 * k * Math.sin(u * K.TAU * 5); J.head.rotation.z = -0.5 * rock; if (u < 1.4) mode = 'wide';
  } else if (anim === 'flip') { // 2.2 s a side: rest, wobble, crouch with feet in, roll over in a hop, land
    const P = 2.2, n = Math.floor(t / P), u = t - n * P, k = sstep(0.5, 1.35, u) * (1 - sstep(1.35, 1.45, u)), f = clamp((u - 1.6) / 0.36, 0, 1), hit = u > 1.96 ? K.jelly(u - 1.96, 3.6, 6) : n ? K.jelly(u + 0.24, 3.6, 6) : 0;
    side = (side + n) % 2; turn = ease(f); tuck = sstep(1.42, 1.58, u) * (1 - sstep(1.86, 1.96, u)); rock = 0.18 * k * Math.sin(u * K.TAU * 5);
    J.base.position.y = 4 * f * (1 - f) * 0.46; J.body.position.y -= 0.12 * sstep(1.42, 1.56, u) * (1 - sstep(1.58, 1.68, u)) + 0.05 * hit; press = 0.16 * hit;
    J.head.rotation.x = 0.35 * hit - 0.3 * Math.sin(f * Math.PI); if (u > 0.5 && u < 1.96) mode = 'wide'; else if (hit > 0.25) mode = 'shut';
  } else if (anim === 'bounced') { // Lad lands: it sinks between its feet, springs up and nods
    const u = t % 1.6, h = u < 0.07 ? u / 0.07 : K.jelly(u - 0.07, 2.8, 4.2); press = 0.24 * h; J.body.position.y -= 0.09 * h; J.head.rotation.x = 0.4 * K.jelly(u - 0.12, 2.6, 4) * sstep(0.05, 0.15, u);
    for (const [k, x, z] of FEET) { J['foot' + k].position.x += x * 0.05 * Math.max(0, h); J['foot' + k].position.z += z * 0.05 * Math.max(0, h); } if (u < 0.45) mode = 'shut';
  } else { // idle: breathes and looks about
    press = 0.03 * K.wave(t, 0.6); J.head.rotation.y = 0.35 * Math.sin(t * 1.1); J.head.rotation.z = 0.06 * K.wave(t, 0.6, -0.15);
  }
  const roll = (side + turn) * Math.PI; J.roll.rotation.z = roll + rock; J.roll.scale.set(1 + press * 0.25, 1 - press, 1 + press * 0.25);
  J.spikes.scale.y = 0.04 + 0.96 * sstep(-0.3, 0.8, -Math.cos(roll)); // hidden inside underneath, out on top
  if (tuck) for (const [k] of FEET) { const f = J['foot' + k]; f.position.x *= 1 - 0.95 * tuck; f.position.z *= 1 - 0.4 * tuck; f.position.y += 0.13 * tuck; f.scale.setScalar(1 - 0.8 * tuck); }
  const m = face(mode); if (M.face.material.map !== m) M.face.material.map = m;
}

const head = { type: 'sphere', size: [0.24], pos: [0, 0.4, 0.68], note: 'head: touching it hurts Lad' }, feet = { type: 'box', size: [0.98, 0.2, 0.98], pos: [0, 0, 0], note: 'feet: touching them hurts Lad' };
const hitbox = ({ up } = {}) => (up === 'spike' ? [{ type: 'cylinder', size: [0.38, 0.22], pos: [0, 0.46, 0], note: 'spikes: hurt, never a foothold' }, { type: 'cylinder', size: [0.56, 0.26], pos: [0, 0.2, 0], note: 'shell: hurts while the spikes are up' }]
  : [{ type: 'cylinder', size: [0.46, 0.16], pos: [0, 0.43, 0], note: 'smooth top: a moving platform to stand on and ride' }, { type: 'cylinder', size: [0.56, 0.23], pos: [0, 0.2, 0], note: 'rim: touching it from the side hurts Lad' }]).concat([head, feet]);

export default {
  id: 'cw_flipshell', label: 'Flipshell', family: 'Clockwork enemies',
  blurb: 'A plain flat green shell with a friendly mint turtle in it. Ride it while the smooth side is up; when it wobbles, hop off, because it rolls over to a yellow belly with fat spikes.',
  build, anims: ['walk', 'idle', 'warn', 'flip', 'bounced'], animate, hitbox,
  views: [{ label: 'Safe side up' }, { label: 'Spikes up', opts: { up: 'spike' }, anims: ['walk', 'idle', 'warn', 'flip'] }],
  sizes: { s: { scale: 0.6, label: 'Tiny Flipshell', note: 'Three spikes.' }, l: { scale: 1.6, label: 'Big Flipshell', note: 'Longer spikes.' }, xl: { scale: 2.5, label: 'Huge Flipshell', note: 'The longest spikes. Room for Lad to run about on top.' } },
  bounce: 'On the smooth side the shell sinks between its feet, squashes and springs back, and the head nods. It is a solid platform, so Lad is not thrown up.',
  notes: 'No bouncy hitbox on purpose: the old one is a platform to ride. Joint roll turns the shell about Z (0 = smooth up, PI = spikes up); the head never rolls. The turn needs a hop of about 0.4 m (joint base) with the feet pulled in, or the rim cuts the ground. Joint spikes scale y is 0.04 (hidden) underneath and 1 on top. Feet: footFL, footFR, footBL, footBR. Start with opts.up = "spike" for spikes up.',
};
