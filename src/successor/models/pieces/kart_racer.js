// Ladmobile, the basic kart (id kart_racer, once "Racing Kart"): a round red body on four fat wheels with a yellow wing, side pods, and an engine with two pipes. Karts get a little more
// detail than other pieces, because the game will have many of them, each with its own stats (dev/remodel/DETAIL.md).
import * as K from '../kit.js';
import { makeLad } from '../lad.js';
const { V3, sstep, THREE } = K;
export const BOUNCE_LOOP = 1.6;
const bump = (u, a, b) => (u <= a || u >= b ? 0 : Math.sin((u - a) / (b - a) * Math.PI));
export function seatLad(M, lad) { lad.root.position.set(0, -.345 * 1.25, 0); M.J.seat.add(lad.root); return lad; }
function sitLad(M, lad, t, anim, dt = 1 / 60) {
  const R = lad.joints, w = V3(); lad.pose(t, 'drive', dt);
  for (const [k, s] of [['L', -1], ['R', 1]]) { R['leg' + k].rotation.set(-1.3, 0, s * .1); R['shin' + k].rotation.x = .95; R['foot' + k].rotation.set(.1, s * .1, 0); }
  const h = (t % BOUNCE_LOOP) - .12, sq = anim === 'bounced' && h > 0 ? (h < .09 ? K.ease(h / .09) : K.jelly(h - .09, 2.9, 3.6)) : 0, st = M.J.wheel.rotation.z;
  R.spine.rotation.set(.05 + .16 * sq - (anim === 'boost' ? .08 : 0), 0, -M.J.body.rotation.z * .9 - st * .05); R.head.rotation.x += .14 * sq; R.head.rotation.y = R.head.rotation.y * .4 - st * .28; R.head.rotation.z = -M.J.body.rotation.z * .6; R.head.scale.set(1 + .06 * sq, 1 - .1 * sq, 1 + .06 * sq); R.pom.scale.setScalar(1); R.pom.rotation.x += -.9 * sq; R.hips.position.y += .1 * (h > .2 && anim === 'bounced' ? bump(h, .2, .5) : 0);
  for (const [i, b] of lad.rig.tails.entries()) b.forEach((n, j) => { n.rotation.x = j ? -.16 + .16 * Math.sin(t * 9 - j * 1.2 + i) : 1.72 + .1 * Math.sin(t * 7 + i); });
  M.root.updateMatrixWorld(true); for (const k of ['L', 'R']) lad.reach(k, M.J['grip' + k].getWorldPosition(w));
}
const L1 = 0.11, L2 = 0.2, w = V3(), a = V3();
export function grip(M, p, k) { // palm exactly on the rim, elbow bent as much as it needs
  M.J['grip' + k].getWorldPosition(w); p.reach(k, w); const arm = p.joints['arm' + k], d = Math.min(L1 + L2 - 1e-4, arm.getWorldPosition(a).distanceTo(w) / 1.25);
  arm.rotateX(Math.acos(K.clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1))); p.joints['fore' + k].rotation.x = Math.acos(K.clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1)) - Math.PI;
}
export function driveLad(M, p, t, anim, dt) { sitLad(M, p, t, anim, dt); M.root.updateMatrixWorld(true); grip(M, p, 'L'); grip(M, p, 'R'); }
export const KART_PAINTS = { red: '#ee3b34', blue: '#3b7df0', green: '#3fb850', yellow: '#ffc928' };
const YELLOW = '#ffcd2e', DARK = '#33323f';
const cache = {};
function shapes() {
  if (cache.body) return cache; const C = cache, hull = (v) => { const top = sstep(0.35, 0.7, v.y); v.y += top * (-0.15 * sstep(0.35, 1.4, v.z) + 0.1 * sstep(-0.5, -1.1, v.z)); v.x *= 1 - 0.22 * sstep(0.3, 1.45, v.z); };
  C.body = K.shadeBelow(K.lumpy(K.loft([[0.18, 0.42, 1.05, 0, 2.6], [0.26, 0.58, 1.3, 0, 2.6], [0.48, 0.64, 1.36, 0, 2.6], [0.72, 0.57, 1.24, 0, 2.5], [0.85, 0.46, 0.8, -0.1, 2.3], [0.87, 0.38, 0.5, -0.2, 2.2]], { seg: 18, rings: 8, capB: false }), hull), 0.15, 0.55, 0.72);
  C.well = K.flip(K.loft([[0.4, 0.34, 0.44, -0.2, 2.2], [0.87, 0.385, 0.505, -0.2, 2.2]], { seg: 14, rings: 1, capB: false })); C.well.computeVertexNormals();
  C.tyre = K.place(K.loft([[-0.15, 0.27, 0.27], [-0.13, 0.38, 0.38], [0.13, 0.38, 0.38], [0.15, 0.27, 0.27]], { seg: 12, rings: 3 }), { r: [0, 0, Math.PI / 2] });
  C.hub = K.place(K.loft([[-0.17, 0.12, 0.12], [-0.155, 0.19, 0.19], [0.155, 0.19, 0.19], [0.17, 0.12, 0.12]], { seg: 8, rings: 3 }), { r: [0, 0, Math.PI / 2] });
  C.bumper = K.tube([V3(-0.5, 0.36, 1.12), V3(-0.3, 0.36, 1.38), V3(0.3, 0.36, 1.38), V3(0.5, 0.36, 1.12)], 0.08, 0.1, { seg: 6, rings: 7 });
  C.wing = K.tube([V3(-0.74, 1.24, -1.28), V3(-0.4, 1.19, -1.28), V3(0.4, 1.19, -1.28), V3(0.74, 1.24, -1.28)], 0.2, 0.045, { seg: 6, rings: 5 });
  C.post = K.loft([[0.7, 0.05, 0.12, -1.12], [1.18, 0.05, 0.1, -1.26]], { seg: 6, rings: 1, capA: false, capB: false });
  C.seat = K.loft([[0.5, 0.26, 0.1, -0.6, 2.6], [1.0, 0.28, 0.1, -0.68, 2.6], [1.15, 0.18, 0.07, -0.71, 2.4]], { seg: 10, rings: 3, capA: false });
  C.pod = K.loft([[0.24, 0.1, 0.3], [0.3, 0.15, 0.42], [0.5, 0.15, 0.42], [0.57, 0.09, 0.32]].map((q) => [...q, 0, 3]), { seg: 10, rings: 3 });
  C.engine = K.loft([[0.7, 0.25, 0.17, 0, 3.4], [0.94, 0.25, 0.17, 0, 3.4], [1.0, 0.18, 0.12, 0, 3]], { seg: 10, rings: 2, capA: false });
  C.pipe = K.tube([V3(0, 0.78, -1.0), V3(0, 0.74, -1.28), V3(0, 0.84, -1.5)], (v) => 0.055 + 0.035 * v, (v) => 0.055 + 0.035 * v, { seg: 7, rings: 4, up: V3(1, 0, 0) });
  C.wheel = K.place(K.ring(0, 0.18, 0.18, 0.03, 0.03, { n: 8, seg: 5, rings: 12 }), { r: [Math.PI / 2, 0, 0] }); // turns about its own Z
  C.column = K.tube([V3(0, 0.92, 0.04), V3(0, 0.76, 0.13), V3(0, 0.55, 0.26)], 0.04, 0.04, { seg: 5, rings: 2 }); return C;
}
export function buildKart({ color = 'red' } = {}) {
  const C = shapes(), M = new K.Model('kart'), paint = K.mat(KART_PAINTS[color] || color, { finish: 'satin' }), yel = K.mat(YELLOW), dark = K.mat(DARK);
  M.joint('body'); M.add(C.body, paint, 'body'); M.add(C.well, dark, 'body'); M.add(C.seat, dark, 'body'); M.add(C.bumper, yel, 'body'); const steel = K.mat('#b9c2d2', { finish: 'satin' }); M.add(C.engine, steel, 'body', { p: [0, 0, -0.98] });
  M.each((s) => { M.add(C.pod, K.mat('#fff3dc'), 'body', { p: [s * 0.68, 0, 0] }); M.add(C.pipe, steel, 'body', { p: [s * 0.2, 0.02, -0.02] }); });
  M.joint('wing', 'body', [0, 0.75, -1.15]); for (const g of [C.wing]) M.add(g, yel, 'wing', { p: [0, -0.75, 1.15] }); M.each((s) => M.add(C.post, dark, 'wing', { p: [s * 0.32, -0.75, 1.15] }));
  M.joint('wheel', 'body', [0, 0.92, 0.03], [-0.55, 0, 0]); M.add(C.wheel, dark, 'wheel'); M.add(C.column, dark, 'body');
  M.each((s, k) => { M.socket('grip' + k, 'wheel', [s * 0.18, 0, 0]); for (const [n, z, r] of [['F', 0.85, 0.36], ['R', -0.85, 0.4]]) { M.joint('wheel' + n + k, null, [s * 0.72, r, z]); M.add(C.tyre, dark, 'wheel' + n + k, { s: [n === 'R' ? 1.15 : 1, r / 0.38, r / 0.38] }); M.add(C.hub, yel, 'wheel' + n + k, { s: [n === 'R' ? 1.15 : 1, r / 0.38, r / 0.38] }); } });
  M.joint('seat', 'body', [0, 0.63, -0.33]); M.bake(); return M;
}
export function poseKart(M, t, anim = 'idle') {
  const J = M.rest(), roll = (v) => { for (const k of 'LR') { J['wheelF' + k].rotation.x = t * v / 0.36; J['wheelR' + k].rotation.x = t * v / 0.4; } }, steer = (a) => { for (const k of 'LR') { J['wheelF' + k].rotation.order = 'YXZ'; J['wheelF' + k].rotation.y = a; } J.wheel.rotation.z = -a * 2; };
  if (anim === 'drive') { roll(7); const a = Math.sin(t * 1.4) * 0.28; steer(a); J.body.position.y = 0.02 * Math.abs(Math.sin(t * 9)); J.body.rotation.z = a * 0.2; }
  else if (anim === 'drift') { roll(6); const s = Math.sin(t * 1.9), a = Math.sign(s) * Math.min(1, Math.abs(s) * 2); steer(-a * 0.45); J.body.rotation.z = a * 0.13; J.body.position.y = 0.03; }
  else if (anim === 'bounced') { const u = t % BOUNCE_LOOP - 0.12, q = u < 0 ? 0 : u < 0.08 ? u / 0.08 : K.jelly(u - 0.08, 2.9, 3.6); J.body.position.y = -0.1 * q; J.body.scale.set(1 + 0.08 * q, 1 - 0.18 * q, 1 + 0.04 * q); J.wing.rotation.x = -0.35 * (u < 0.1 ? 0 : K.jelly(u - 0.1, 3.4, 3)); for (const [k, s] of [['L', -1], ['R', 1]]) for (const n of 'FR') J['wheel' + n + k].rotation.z = -s * 0.22 * q; }
  else { J.body.position.y = 0.006 * Math.sin(t * 40); J.wing.rotation.x = 0.01 * Math.sin(t * 40 + 1); }
}
const ANIMS = ['idle', 'drive', 'drift', 'bounced'];
export default {
  id: 'kart_racer', label: 'Ladmobile', family: 'Karts',
  blurb: 'The basic kart, now called the Ladmobile: a smooth red body, four fat wheels, a yellow wing, cream side pods and a small engine with two exhaust pipes. The number is gone.',
  build: (o) => buildKart(o).root, animate: (g, t, { anim }) => poseKart(g.userData.model, t, anim), anims: ANIMS,
  views: [{ label: 'Parked' }, { label: 'Driven by Lad', build: (o) => { const M = buildKart(o); M.lad = seatLad(M, makeLad()); return M.root; }, animate: (g, t, { anim, dt }) => { const M = g.userData.model; poseKart(M, t, anim); driveLad(M, M.lad, t, anim, dt); } }],
  variants: [{ label: 'Red', opts: {} }, { label: 'Blue', opts: { color: 'blue' } }, { label: 'Green', opts: { color: 'green' } }],
  hitbox: [{ type: 'box', size: [1.1, 0.5, 1.2], pos: [0, 0.2, 0.85], bouncy: true, note: 'bonnet' }, { type: 'box', size: [1.2, 0.66, 1.65], pos: [0, 0.2, -0.6], bouncy: true, note: 'seat and back' }, { type: 'box', size: [1.5, 0.12, 0.42], pos: [0, 1.14, -1.28], bouncy: true, note: 'wing' }, { type: 'box', size: [1.76, 0.72, 0.72], pos: [0, 0, 0.85], bouncy: true, note: 'front wheels' }, { type: 'box', size: [1.8, 0.8, 0.8], pos: [0, 0, -0.85], bouncy: true, note: 'back wheels' }],
  bounce: 'The body squashes down on its wheels, the wheels splay and the wing flaps.', notes: 'Joints: body, wing, wheel (steering), wheelFL/FR/RL/RR, seat; sockets gripL and gripR. Works with seatLad and driveLad.',
};
