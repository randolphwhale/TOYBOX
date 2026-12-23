// The key that opens a locked door. Its handle is a floppy woolly hat drawn in one fat line of gold: round at the bottom, pulled
// to a point that flops over, with a blue enamel bobble on the end. Two mismatched teeth at the foot. Thick from the side too.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { V3, mix, sstep } = K;

const GOLD = '#ffc41e', JEWEL = '#2a63ea';
const LIFT = 0.10;          // the old key floats with its foot 10 cm off the ground
const goldMat = () => K.mat(GOLD, { finish: 'metal', env: 0.16, spec: 0.5, sharp: 30, rim: 0.14, emissive: '#7a3400', glow: 0.22 });

// centre line of the handle, one unbroken rope: it starts hidden inside its own top, runs down the left, along the collar, up the
// right side, over the point and out to the bobble
const HAT = [[0.055, 0.813], [-0.065, 0.74], [-0.155, 0.678], [-0.198, 0.596], [-0.172, 0.511], [-0.095, 0.455], [0.005, 0.438], [0.105, 0.455], [0.182, 0.513], [0.212, 0.608], [0.178, 0.708], [0.1, 0.793], [0.0, 0.863], [-0.1, 0.893], [-0.195, 0.868], [-0.24, 0.808]];
const BOBBLE = [-0.24, 0.816];

function buildKey(M, J) {
  const gold = [];
  const fat = (v) => mix(mix(0.052, 0.082, sstep(0, 0.5, v)), 0.042, sstep(0.68, 0.98, v));
  gold.push(K.tube(HAT.map(([x, y]) => V3(x, y, 0)), fat, (v) => fat(v) * 1.38, { seg: 9, rings: 26, up: V3(0, 0, 1) }));
  // shaft and collar, turned in one go: round foot, slim waist, swelling up to the collar
  gold.push(K.lathe([[0, 0], [0.055, 0.005], [0.09, 0.035], [0.096, 0.08], [0.08, 0.145], [0.076, 0.2], [0.086, 0.265], [0.104, 0.306], [0.14, 0.314], [0.16, 0.343], [0.143, 0.373], [0.09, 0.386], [0, 0.4]], { seg: 14, smoothing: 1 }));
  // teeth: an axe-headed big one below, a stub above
  gold.push(K.extrude([[-0.035, 0.055], [0.12, 0.05], [0.262, 0.012], [0.295, 0.045], [0.295, 0.148], [0.262, 0.174], [0.205, 0.158], [0.12, 0.13], [-0.035, 0.125]], 0.16, { bevel: 0.034, bevelSeg: 3 }));
  gold.push(K.extrude([[-0.035, 0.183], [0.165, 0.198], [0.195, 0.22], [0.195, 0.262], [0.165, 0.284], [-0.035, 0.27]], 0.145, { bevel: 0.03, bevelSeg: 2 }));
  const g = K.merge(gold);
  K.tint(g, (x, y) => { const k = sstep(-0.05, 0.7, y); return [1, mix(0.8, 1.02, k), mix(0.6, 1.15, k)]; });
  M.add(g, goldMat(), J, { name: 'gold' });
  M.add(K.ball(0.084, 0.084, 0.112, 11), K.mat(JEWEL, { finish: 'gloss' }), J, { p: [BOBBLE[0], BOBBLE[1], 0], name: 'bobble' });
}

function build() {
  const M = new K.Model('key'); buildKey(M, M.joint('spin', null, [0, LIFT, 0])); return M.bake();
}

// ---------- the key on its way to a door: it floats beside and a little behind Pip's shoulder
const FOLLOW = { x: 0.86, y: 0.86, z: -0.28, s: 0.5 };
function buildCarried() {
  const M = new K.Model('key_carried'), pip = makePip(); M.root.add(pip.root); M.root.userData.pip = pip;
  const f = M.joint('follow', null, [FOLLOW.x, FOLLOW.y, FOLLOW.z]); f.scale.setScalar(FOLLOW.s); f.userData.rest.s.setScalar(FOLLOW.s);
  buildKey(M, f); return M.bake();
}
function animateCarried(group, t, { anim, dt }) {
  const { pip, model } = group.userData, J = model.rest(), run = anim === 'run'; pip.pose(t, run ? 'run' : 'stand', dt);
  const f = J.follow; f.position.y += Math.sin(t * 2.6) * 0.035; f.rotation.set(0, 0.25 + Math.sin(t * 1.3) * 0.35, -0.16 + Math.sin(t * 2.6 - 0.8) * 0.07);
  if (run) { f.position.z -= 0.22; f.position.y += Math.sin(t * 13) * 0.02; f.rotation.x = -0.3; }
}

export default {
  id: 'key', label: 'Key', family: 'Items', old: 'key',
  blurb: "A fat golden key whose handle is a floppy hat like Pip's, drawn in one thick line, with a blue bobble on the tip. It keeps the old key's height, float and spin.",
  build, anims: ['idle'],
  animate(group, t) { const J = group.userData.model.rest(); J.spin.rotation.y = t * 2.2; J.spin.position.y = LIFT + 0.03 + Math.sin(t * 2.2) * 0.04; },
  hitbox: [{ type: 'cylinder', size: [0.5, 1.1], sensor: true, note: 'collect it' }],
  views: [{ label: 'Pickup' }, { label: 'Carried', build: buildCarried, animate: animateCarried, anims: ['idle', 'run'], hitbox: [] }],
  notes: [
    "Swap-in: the old mesh hangs under a group named 'spin' (Collectible and gfx/instancing.js look it up to spin, bob and shrink). Here the joint 'spin' takes that role: rest height 0.10 m, everything inside it, model foot at its origin. 'gold' and 'bobble' are plain meshes with two materials, so instancing makes two draw calls. The old sensor (radius 0.5, height 1) still fits.",
    "Carried view: 'follow' is the trailing node, half size, 0.86 m to one side of Pip, 0.86 m up and 0.28 m behind (0.50 m behind when he runs). In the game let it lag his position a little and flip to the side away from the camera's edge.",
    "For the locked door: put a big round-cornered blue enamel plate at Pip's chest height with a raised gold rope border in the same floppy-hat outline (belly 0.42 m wide, point flopping the same way as the key). The keyhole is a plain dark slot in its belly, a round hole over a short flared slit like the big tooth, and an empty round socket sits where the hat's tip ends. On unlocking, the key slides in and turns a quarter, and a blue bobble pops into the socket to show it is open. Same gold (#ffc41e) and blue (#2a63ea).",
  ].join('\n'),
};
