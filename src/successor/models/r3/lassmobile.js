// Lassmobile, Lass's own kart (id lassmobile): small, round and nimble. Seen from above it is drawn in at the waist and wide at the back, so it
// looks ready to swing its tail out; long mudguards run over the wheels like brush strokes. Quick off the line and good in a drift, with a
// lower top speed than the Ladmobile. Same joints and sockets. Shared parts: _karts.js
import * as K from '../kit.js';
import { makeLad } from '../lad.js';
import * as Q from './_karts.js';
import { seatLass, driveLass } from './_karts_lass.js';
const { V3, sstep, mix, TAU, THREE } = K, { seatLad, driveLad, poseKart } = Q, { CREAM, DARK, STEEL } = Q;
export { seatLad, driveLad, poseKart } from './_karts.js';
export const PAINTS = { mint: '#1cc7b0', coral: '#ff6b57', violet: '#8a63e0', sky: '#3f9df0' };
const AX = { F: { z: 0.78, x: 0.62, r: 0.31, w: 0.26 }, R: { z: -0.72, x: 0.7, r: 0.4, w: 0.42 } }, FL = 0.46;
// rounder sections than the Ladmobile's: the side is one full curve
const side = (W, yb, yt) => [[0, yb], [W * 0.62, yb + 0.005], [W * 0.88, mix(yb, yt, 0.17)], [W, mix(yb, yt, 0.42)]];
const lid = (z, W, yb, yt) => ({ z, p: [...side(W, yb, yt), [W * 0.95, mix(yb, yt, 0.66)], [W * 0.79, mix(yb, yt, 0.85)], [W * 0.55, mix(yb, yt, 0.955)], [W * 0.28, mix(yb, yt, 0.992)], [0, yt]] });
const tub = (z, W, yb, yr, fl = FL) => ({ z, p: [...side(W, yb, yr + 0.03), [W * 0.985, mix(yb, yr, 0.74)], [W * 0.93, yr - 0.025], [W * 0.82, yr], [W * 0.72, fl + 0.04], [0, fl]] });
const RUNS = [
  { fine: 2, s: [lid(1.3, 0.13, 0.36, 0.52), lid(1.27, 0.22, 0.3, 0.59), lid(1.17, 0.315, 0.25, 0.68), lid(0.95, 0.39, 0.215, 0.79), lid(0.65, 0.42, 0.2, 0.87), lid(0.4, 0.435, 0.19, 0.905), lid(0.22, 0.45, 0.185, 0.915)] },
  { open: 6, s: [lid(0.22, 0.45, 0.185, 0.915), tub(0.16, 0.455, 0.185, 0.885)] },
  { fine: 3, open: 6, s: [tub(0.16, 0.455, 0.185, 0.885), tub(-0.04, 0.47, 0.185, 0.77), tub(-0.28, 0.5, 0.19, 0.735), tub(-0.56, 0.53, 0.2, 0.86)] },
  { open: 6, s: [tub(-0.56, 0.53, 0.2, 0.86), lid(-0.6, 0.53, 0.2, 0.99)] },
  { fine: 2, s: [lid(-0.6, 0.53, 0.2, 0.99), lid(-0.78, 0.51, 0.22, 0.96), lid(-0.98, 0.44, 0.27, 0.85), lid(-1.16, 0.33, 0.35, 0.74), lid(-1.27, 0.19, 0.42, 0.66), lid(-1.3, 0.1, 0.46, 0.61)] },
];
// A mudguard: a curved leaf that follows the tyre and runs out into a tail. arc a0 (front) to a1 (back) in radians, 0 = straight up, back is positive.
function guard({ x, z, r, w }, { a0, a1, gap = 0.06, wide = 1.12, tail = 0.16, tip = 0.35 }) {
  const n = 11, m = 4, th = 0.03, P = (v, u, inn) => { const a = mix(a0, a1, v), end = Math.pow(sstep(-0.14, 0.3, v) * (1 - (1 - tip) * sstep(0.5, 1, v)), 0.7), W = w * wide / 2 * Math.max(0.16, end), R = r + gap + tail * Math.pow(sstep(0.45, 1, v), 1.6) + 0.055 * (1 - u * u) * (0.4 + 0.6 * end) - (inn ? th : 0); return [x + u * W * (inn ? 0.93 : 1), r + Math.cos(a) * R, z - Math.sin(a) * R]; };
  const loop = []; for (let i = 0; i <= m; i++) loop.push([i / m * 2 - 1, 0]); for (let i = m; i >= 0; i--) loop.push([i / m * 2 - 1, 1]); const L = loop.length;
  const pt = (q, v) => V3(...P(v, loop[q][0], loop[q][1])), g = K.skinGrid(L, n, (u, v) => pt(Math.round(u * L) % L, v), { capA: true, capB: true }); return K.crease(g, 48);
}
const petals = (g, R) => { // seven rounded spokes, leaning as if the wheel were already turning
  for (let i = 0; i < 7; i++) { g.save(); g.rotate(i * TAU / 7); K.poly(g, [[-R * 0.05, 0], [-R * 0.02, -R * 0.24, R * 0.12, -R * 0.49], [R * 0.25, -R * 0.44], [R * 0.13, -R * 0.2, R * 0.07, 0]], '#eef2f8'); g.restore(); }
  K.oval(g, 0, 0, R * 0.18, R * 0.18, '#9aa3b6'); K.oval(g, 0, 0, R * 0.145, R * 0.145, CREAM);
};
const cache = {};
function shapes() {
  if (cache.body) return cache; const C = cache; Object.assign(C, Q.shell(RUNS, { deg: 50, nose: 0.02, tail: 0.02 }), Q.steering());
  C.wheels = { F: Q.wheelGeo({ ...AX.F, fat: 0.7 }), R: Q.wheelGeo({ ...AX.R, fat: 0.7 }) }; C.axles = K.merge([Q.rod(0.52, 0.04, [0, AX.F.r, AX.F.z]), Q.rod(0.58, 0.05, [0, AX.R.r, AX.R.z])]);
  C.guardF = guard(AX.F, { a0: -1.15, a1: 1.75, tail: 0.12, tip: 0.3 }); C.guardR = guard(AX.R, { a0: -1.3, a1: 1.5, tail: 0.15, tip: 0.35, wide: 1.1 });
  C.stay = K.merge([K.tube([V3(0.3, 0.5, 0.72), V3(0.45, 0.59, 0.75), V3(0.6, 0.635, 0.76)], 0.035, 0.035, { seg: 6, rings: 3 }), K.tube([V3(0.4, 0.6, -0.72), V3(0.55, 0.755, -0.73), V3(0.66, 0.79, -0.73)], 0.045, 0.045, { seg: 6, rings: 3 })]);
  C.step = Q.slab([[0.36, 0.42], [0.62, 0.34], [0.66, -0.2], [0.42, -0.34]], 0.05, 0.012, { r: [Math.PI / 2, 0, 0], p: [0, 0.23, 0] });
  C.bumper = K.tube([V3(-0.4, 0.31, 1.06), V3(-0.33, 0.32, 1.28), V3(0, 0.33, 1.4), V3(0.33, 0.32, 1.28), V3(0.4, 0.31, 1.06)], 0.045, 0.045, { seg: 8, rings: 14 });
  C.seat = K.loft([[0.5, 0.26, 0.09, -0.47, 2.6], [0.8, 0.29, 0.1, -0.53, 2.6], [1.04, 0.25, 0.09, -0.57, 2.4], [1.14, 0.15, 0.05, -0.58, 2.2]], { seg: 14, rings: 5, capA: false });
  [C.pipe, C.bore] = Q.trumpet([[0.1, 0.4, -1.0], [0.1, 0.38, -1.2], [0.1, 0.4, -1.34], [0.1, 0.45, -1.46]], 0.05, 0.095);
  C.lamp = K.place(K.ball(0.085, 0.085, 0.05, 14), { r: [-0.35, 0.35, 0], p: [0.215, 0.575, 1.225] });
  C.ring = K.place(K.ball(0.105, 0.105, 0.035, 14), { r: [-0.35, 0.35, 0], p: [0.212, 0.572, 1.217] });
  C.pic = Q.wheelPic(petals); C.paints = {}; return C;
}
// one cream sweep along the side: thin at the nose, broad over the hip
const sweep = (g, X, Y) => K.poly(g, [[X(3.75), Y(1.05)], [X(3.9), Y(0.5), X(3.8), Y(0.1)], [X(3.75), Y(-0.35), X(4.35), Y(-0.75)], [X(4.6), Y(-1.0), X(4.5), Y(-1.4)], [X(2.7), Y(-1.4)], [X(2.75), Y(-0.8), X(3.02), Y(-0.35)], [X(3.3), Y(0.2), X(3.75), Y(1.05)]], CREAM);
export function buildLass({ color = 'mint' } = {}) {
  const C = shapes(), M = new K.Model('lasskart'), hue = PAINTS[color] || color, dark = K.mat(DARK, { finish: 'satin' }), steel = K.mat(STEEL, { finish: 'metal' }), cream = K.mat(CREAM, { finish: 'gloss' });
  const body = K.mat('#ffffff', { finish: 'gloss', map: C.paints[hue] ??= Q.shellPaint(hue, C, sweep) }), tyre = K.mat('#ffffff', { finish: 'rubber', map: C.pic }), paint = K.mat(hue, { finish: 'gloss' });
  M.joint('body'); M.add(C.body, body, 'body'); for (const g of [C.inner, C.axles]) M.add(g, dark, 'body'); M.add(C.seat, K.mat('#f0665a'), 'body'); M.add(C.bumper, steel, 'body');
  M.joint('guards'); Q.both(M, C.guardF, paint, 'guards'); Q.both(M, C.guardR, paint, 'guards'); // they stay over the wheels while the body leans
  Q.both(M, C.ring, steel, 'body'); Q.both(M, C.stay, dark, 'body'); Q.both(M, C.step, dark, 'body'); Q.both(M, C.pipe, steel, 'body'); Q.both(M, C.bore, dark, 'body'); Q.both(M, C.lamp, cream, 'body');
  Q.running(M, C, AX, { tyre, dark }); M.bake(); return M;
}
const ANIMS = ['idle', 'drive', 'drift', 'bounced'];
export default {
  id: 'lassmobile', label: 'Lassmobile', family: 'Karts',
  blurb: 'Lass\'s own kart: smaller and rounder, narrow at the waist and wide at the back, with long mudguards over the wheels. Made to be quick off the line and good in a drift, with a lower top speed.',
  build: (o) => buildLass(o).root, animate: (g, t, { anim }) => poseKart(g.userData.model, t, anim), anims: ANIMS,
  views: [{ label: 'Parked' }, { label: 'Driven by Lass', build: (o) => { const M = buildLass(o); M.lass = seatLass(M); return M.root; }, animate: (g, t, { anim }) => { const M = g.userData.model; poseKart(M, t, anim); driveLass(M, M.lass); } }, { label: 'Driven by Lad', build: (o) => { const M = buildLass(o); M.lad = seatLad(M, makeLad()); return M.root; }, animate: (g, t, { anim, dt }) => { const M = g.userData.model; poseKart(M, t, anim); driveLad(M, M.lad, t, anim, dt); } }],
  variants: [{ label: 'Mint', opts: {} }, { label: 'Coral', opts: { color: 'coral' } }, { label: 'Violet', opts: { color: 'violet' } }],
  hitbox: [{ type: 'box', size: [0.85, 0.6, 1.1], pos: [0, 0.22, 0.75], bouncy: true, note: 'bonnet' }, { type: 'box', size: [1.05, 0.72, 1.5], pos: [0, 0.2, -0.55], bouncy: true, note: 'seat and tail' }, { type: 'box', size: [1.55, 0.72, 0.8], pos: [0, 0, 0.75], bouncy: true, note: 'front wheels' }, { type: 'box', size: [1.85, 0.9, 1.0], pos: [0, 0, -0.75], bouncy: true, note: 'back wheels' }],
  bounce: 'The body squashes down on its wheels and the wheels splay.', notes: 'Joints: body, guards (still), wheel (steering), wheelFL/FR/RL/RR, seat; sockets gripL and gripR. No wing joint. Works with seatLad and driveLad.',
};
