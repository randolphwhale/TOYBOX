// The key that opens a locked door. Classic proportions so it reads at once: a three-lobed bow with a big hole, a straight shaft,
// two square teeth on one side. The bow is a thick gold frame with a channel of enamel set into both faces, like the big coin.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { V3, TAU } = K;

const LIFT = 0.10;          // the old key floats with its foot 10 cm off the ground
// the coins' gold and enamel, copied here so this file stands alone
const GOLD = { shine: '#ffe844', face: '#ffd222', side: '#ffbe18', deep: '#ec8c06' };
const goldMat = () => K.mat('#ffffff', { finish: 'metal', env: 0.1, spec: 0.5, sharp: 26, rim: 0.1, vertexColors: true, emissive: '#c07400', glow: 0.3 });
const ENAMEL = { cherry: ['#f0344a', '#c4142f'], teal: ['#16bfae', '#0b8a86'] };
const LOBES = 3, SEG = 30, BOW_Y = 0.686, WIDE = 1.07, TALL = 0.9;

// Skin between closed loops of points (all the same length, counter-clockwise seen from the end the rows travel toward).
// colours: one [from, to] pair per strip, so a colour can change sharply at an edge. `end` closes the last loop, `start` the first.
function bands(loops, colours, { start = null, end = null, wrap = false } = {}) {
  const P = [], C = [], col = (c) => new K.THREE.Color(c), v = (q, c) => { P.push(q.x, q.y, q.z); C.push(c.r, c.g, c.b); };
  const n = loops[0].length, m = wrap ? loops.length : loops.length - 1;
  for (let j = 0; j < m; j++) {
    const a = loops[j], b = loops[(j + 1) % loops.length], [c0, c1] = colours[j].map(col);
    for (let i = 0; i < n; i++) { const k = (i + 1) % n; v(a[i], c0); v(a[k], c0); v(b[k], c1); v(a[i], c0); v(b[k], c1); v(b[i], c1); }
  }
  const cap = (l, c) => { for (let i = 1; i < n - 1; i++) { v(l[0], c); v(l[i], c); v(l[i + 1], c); } };
  if (end) cap(loops[loops.length - 1], col(end)); if (start) cap([...loops[0]].reverse(), col(start));
  const F = K.THREE.Float32BufferAttribute, g = new K.THREE.BufferGeometry();
  g.setAttribute('position', new F(P, 3)); g.setAttribute('color', new F(C, 3)); return K.crease(g, 50);
}
// Distance from the bow's middle to the edge of three melted circles, in direction t (0 = up)
function trefoil(c, r, melt) {
  const at = (x, y) => { let e = 0; for (let i = 0; i < LOBES; i++) { const a = i / LOBES * TAU; e += Math.exp(-(Math.hypot(x - Math.sin(a) * c, y - Math.cos(a) * c) - r) / melt); } return -melt * Math.log(e); };
  return (t) => { let lo = 0, hi = 1; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; at(Math.sin(t) * m, Math.cos(t) * m) < 0 ? lo = m : hi = m; } return lo; };
}
const OUT = trefoil(0.143, 0.147, 0.022), HOLE = trefoil(0.05, 0.088, 0.024);
// s: 0 = rim of the hole, 1 = outer edge
const bowLoop = (s, z) => Array.from({ length: SEG }, (_, i) => { const t = i / SEG * TAU, r = K.mix(HOLE(t), OUT(t), s); return V3(Math.sin(t) * r * WIDE, BOW_Y + Math.cos(t) * r * TALL, z); });

function buildKey(M, J, { enamel = 'cherry' } = {}) {
  const G = GOLD, [lit, dark] = ENAMEL[enamel];
  // ---- bow: round the frame once, front channel to back channel over the outside, and again through the hole
  const zE = 0.064, zL = 0.09, zW = 0.06;
  const outer = bands([bowLoop(0.57, zE - 0.004), bowLoop(0.61, zL), bowLoop(0.88, zL), bowLoop(1, zW), bowLoop(1, -zW), bowLoop(0.88, -zL), bowLoop(0.61, -zL), bowLoop(0.57, -zE + 0.004)],
    [[G.deep, G.face], [G.shine, G.shine], [G.shine, G.face], [G.side, G.side], [G.face, G.shine], [G.shine, G.shine], [G.face, G.deep]]);
  const inner = bands([bowLoop(0.21, -zE + 0.004), bowLoop(0.15, -zL), bowLoop(0, -zW), bowLoop(0, zW), bowLoop(0.15, zL), bowLoop(0.21, zE - 0.004)],
    [[G.deep, G.shine], [G.shine, G.face], [G.side, G.side], [G.face, G.shine], [G.shine, G.deep]]);
  // ---- shaft and collar, turned: bevelled foot, straight shaft, a wide ring and a small ring under the bow
  const turned = [[0.046, 0], [0.073, 0.026], [0.069, 0.372], [0.102, 0.383], [0.115, 0.399], [0.115, 0.428], [0.1, 0.443], [0.066, 0.449], [0.09, 0.462], [0.09, 0.494], [0.056, 0.508], [0.05, 0.545]];
  const round = ([r, y]) => Array.from({ length: 10 }, (_, i) => { const a = -(i + 0.5) / 10 * TAU; return V3(Math.cos(a) * r, y, Math.sin(a) * r); });
  const shaft = bands(turned.map(round), [[G.side, G.face], [G.side, G.face], [G.deep, G.side], [G.side, G.face], [G.shine, G.shine], [G.shine, G.face], [G.deep, G.deep], [G.side, G.shine], [G.shine, G.face], [G.side, G.side], [G.side, G.side]], { start: G.side });
  // ---- teeth: square-cut blocks with a chamfer on every edge
  const tooth = (y0, y1, x1, hz) => {
    const b = 0.02, loop = (x, d) => { const a = y0 + d, c = y1 - d, z = hz - d, q = b - d * 0.4; return [[a + q, z], [a, z - q], [a, -z + q], [a + q, -z], [c - q, -z], [c, -z + q], [c, z - q], [c - q, z]].map(([y, w]) => V3(x, y, w)); };
    return bands([loop(0.02, 0), loop(x1 - b, 0), loop(x1, b)], [[G.side, G.face], [G.shine, G.shine]], { end: G.face });
  };
  M.add(K.merge([outer, inner, shaft, tooth(0.038, 0.158, 0.268, 0.057), tooth(0.215, 0.31, 0.19, 0.054)]), goldMat(), J, { name: 'gold', receive: false });
  const face = (s) => bands(s > 0 ? [bowLoop(0.19, zE), bowLoop(0.59, zE)] : [bowLoop(0.59, -zE), bowLoop(0.19, -zE)], [s > 0 ? [lit, dark] : [dark, lit]]);
  // the enamel is flat; normals leaning away from the middle of the channel make it shine as if it were domed
  const pillow = (g) => { const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / WIDE, y = (p.getY(i) - BOW_Y) / TALL, d = Math.hypot(x, y), t = Math.atan2(x, y), k = (d > HOLE(t) * 0.6 + OUT(t) * 0.4 ? 0.5 : -0.5) / d, q = V3(x * k, y * k, n.getZ(i)).normalize(); n.setXYZ(i, q.x, q.y, q.z); } return g; };
  M.add(K.merge([pillow(face(1)), pillow(face(-1))]), K.mat('#ffffff', { finish: 'gloss', vertexColors: true, env: 0.12, emissive: dark, glow: 0.25 }), J, { name: 'enamel', receive: false });
}

export function build(o = {}) {
  const M = new K.Model('key'); buildKey(M, M.joint('spin', null, [0, LIFT, 0]), o); return M.bake();
}

// ---------- the key on its way to a door: it floats beside and a little behind Pip's shoulder
const FOLLOW = { x: 0.86, y: 0.86, z: -0.28, s: 0.5 };
function buildCarried(o = {}) {
  const M = new K.Model('key_carried'), pip = makePip(); M.root.add(pip.root); M.root.userData.pip = pip;
  const f = M.joint('follow', null, [FOLLOW.x, FOLLOW.y, FOLLOW.z]); f.scale.setScalar(FOLLOW.s); f.userData.rest.s.setScalar(FOLLOW.s);
  buildKey(M, f, o); return M.bake();
}
function animateCarried(group, t, { anim, dt }) {
  const { pip, model } = group.userData, J = model.rest(), run = anim === 'run'; pip.pose(t, run ? 'run' : 'stand', dt);
  const f = J.follow; f.position.y += Math.sin(t * 2.6) * 0.035; f.rotation.set(0, 0.25 + Math.sin(t * 1.3) * 0.35, -0.16 + Math.sin(t * 2.6 - 0.8) * 0.07);
  if (run) { f.position.z -= 0.22; f.position.y += Math.sin(t * 13) * 0.02; f.rotation.x = -0.3; }
}

export default {
  id: 'key', label: 'Key', family: 'Items', old: 'key',
  blurb: 'A chunky gold key with a three-leaf handle you can see through, and cherry enamel set into it like the big coin. It keeps the old size, float and spin.',
  build, anims: ['idle'],
  animate(group, t) { const J = group.userData.model.rest(); J.spin.rotation.y = t * 2.2; J.spin.position.y = LIFT + 0.03 + Math.sin(t * 2.2) * 0.04; },
  hitbox: [{ type: 'cylinder', size: [0.5, 1.1], sensor: true, note: 'collect it' }],
  variants: [{ label: 'Cherry enamel', opts: {} }, { label: 'Teal enamel', opts: { enamel: 'teal' } }],
  views: [{ label: 'Pickup' }, { label: 'Carried', build: buildCarried, animate: animateCarried, anims: ['idle', 'run'], hitbox: [] }],
  notes: [
    "Swap-in: the old mesh hangs under a group named 'spin' (Collectible and gfx/instancing.js look it up to spin, bob and shrink). Here the joint 'spin' takes that role: rest height 0.10 m, everything inside it, model foot at its origin. 'gold' and 'enamel' are plain meshes with two materials, so instancing makes two draw calls. The old sensor (radius 0.5, height 1) still fits. The gold is a copy of the coins' gold: if theirs changes, change GOLD and goldMat at the top of this file too.",
    "Carried view: 'follow' is the trailing node, half size, 0.86 m to one side of Pip, 0.86 m up and 0.28 m behind (0.50 m behind when he runs). In the game let it lag his position a little and flip to the side away from the camera's edge.",
    "For the locked door: a gold plate at Pip's chest height in the same three-leaf outline as the key's bow, about 0.7 m wide, with a bevelled rim and a channel of the same cherry enamel (#f0344a) set just inside it. The keyhole is a plain dark slot in the middle, a round hole over a short straight slit. On unlocking, the key slides in and turns a quarter, and the enamel changes to teal (#16bfae) to show the door is open. Use the coin's gold colours.",
  ].join('\n'),
};
