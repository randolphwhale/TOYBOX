// Ladmobile, the basic kart (id kart_racer), third round: a standard racing go-kart. One pressed body shell with a sharp waistline sits on a dark
// floor pan; side pods, engine, pipes and wing are bolted to it. Joint and socket names are those of the last round. Shared parts: _karts.js
import * as K from '../kit.js';
import { makeLad } from '../lad.js';
import * as Q from './_karts.js';
const { V3, sstep, mix, TAU } = K, { seatLad, driveLad, poseKart } = Q, { CREAM, DARK, YELLOW, STEEL } = Q;
export { seatLad, driveLad, poseKart, grip, BOUNCE_LOOP } from './_karts.js';
export const KART_PAINTS = { red: '#e8261f', blue: '#2468e6', green: '#27a544', yellow: '#ffbe12' };
const AX = { F: { z: 0.85, x: 0.72, r: 0.36, w: 0.34 }, R: { z: -0.84, x: 0.74, r: 0.43, w: 0.46 } };
// ---------- the shell's cross-sections: a closed lid, the open tub Lad sits in, the headrest behind him
const keel = (W, yb, ym) => [[0, yb], [W * 0.7, yb], [W * 0.86, mix(yb, ym, 0.45)], [W, ym]];
const lid = (z, W, yb, ym, yt, crown = 0.02) => ({ z, p: [...keel(W, yb, ym), [W * 0.93, mix(ym, yt, 0.5)], [W * 0.78, mix(ym, yt, 0.86)], [W * 0.56, yt - 0.01], [W * 0.27, yt + crown * 0.7], [0, yt + crown]] });
const tub = (z, W, yb, ym, yr, fl) => ({ z, p: [...keel(W, yb, ym), [W * 0.98, mix(ym, yr, 0.6)], [W * 0.92, yr - 0.015], [W * 0.8, yr], [W * 0.7, fl + 0.05], [0, fl]] });
const fin = (z, W, yb, ym, yd, h, hw) => ({ z, p: [...keel(W, yb, ym), [W * 0.95, mix(ym, yd, 0.6)], [W * 0.84, yd], [hw * 1.25, yd + 0.03], [hw, yd + h * 0.86], [0, yd + h]] });
const FL = 0.46;
const RUNS = [ // each run is smooth along its length; between runs the shell has an edge
  { fine: 2, s: [lid(1.4, 0.2, 0.3, 0.37, 0.43, 0.006), lid(1.37, 0.3, 0.26, 0.375, 0.49, 0.015), lid(1.24, 0.37, 0.235, 0.39, 0.57, 0.03), lid(1.02, 0.395, 0.21, 0.42, 0.665, 0.045), lid(0.76, 0.41, 0.195, 0.45, 0.755, 0.05), lid(0.5, 0.45, 0.185, 0.48, 0.83, 0.05), lid(0.28, 0.5, 0.18, 0.5, 0.88, 0.05)] },
  { open: 6, s: [lid(0.28, 0.5, 0.18, 0.5, 0.88, 0.05), tub(0.22, 0.51, 0.18, 0.505, 0.87, FL)] },
  { fine: 3, open: 6, s: [tub(0.22, 0.51, 0.18, 0.505, 0.87, FL), tub(0.0, 0.54, 0.18, 0.51, 0.77, FL), tub(-0.28, 0.55, 0.18, 0.515, 0.745, FL), tub(-0.58, 0.52, 0.19, 0.52, 0.84, FL)] },
  { open: 6, s: [tub(-0.58, 0.52, 0.19, 0.52, 0.84, FL), fin(-0.6, 0.51, 0.19, 0.52, 0.82, 0.24, 0.25)] },
  { s: [fin(-0.6, 0.51, 0.19, 0.52, 0.82, 0.24, 0.25), fin(-0.72, 0.47, 0.2, 0.52, 0.79, 0.2, 0.23)] },
  { open: 0, s: [fin(-0.72, 0.47, 0.2, 0.52, 0.79, 0.2, 0.23), lid(-0.74, 0.46, 0.2, 0.52, 0.66, 0)] },
  { s: [lid(-0.74, 0.46, 0.2, 0.52, 0.66, 0), lid(-0.98, 0.42, 0.23, 0.52, 0.66, 0), lid(-1.2, 0.39, 0.3, 0.52, 0.65, 0)] },
];
const five = (g, R) => {
  for (let i = 0; i < 5; i++) { g.save(); g.rotate(i * TAU / 5); K.poly(g, [[-R * 0.1, 0], [-R * 0.065, -R * 0.5], [R * 0.065, -R * 0.5], [R * 0.1, 0]], '#dfe5ef'); K.poly(g, [[0, 0], [0, -R * 0.5], [R * 0.065, -R * 0.5], [R * 0.1, 0]], '#aeb7c8'); g.restore(); }
  K.oval(g, 0, 0, R * 0.19, R * 0.19, '#c98e00'); K.oval(g, 0, 0, R * 0.155, R * 0.155, YELLOW);
};
const cache = {};
function shapes() {
  if (cache.body) return cache; const C = cache; Object.assign(C, Q.shell(RUNS), Q.steering());
  C.wheels = { F: Q.wheelGeo(AX.F), R: Q.wheelGeo(AX.R) }; C.axles = K.merge([Q.rod(0.6, 0.045, [0, AX.F.r, AX.F.z]), Q.rod(0.6, 0.06, [0, AX.R.r, AX.R.z])]);
  C.pan = Q.slab([[-0.3, 1.2], [0.3, 1.2], [0.34, 0.5], [0.66, 0.36], [0.66, -0.34], [0.4, -0.46], [0.4, -1.16], [-0.4, -1.16], [-0.4, -0.46], [-0.66, -0.34], [-0.66, 0.36], [-0.34, 0.5]], 0.07, 0.015, { r: [Math.PI / 2, 0, 0], p: [0, 0.2, 0] });
  // side pod: a wedge that rises to the back, with an air intake as its whole front
  C.pod = Q.sideways([[-0.34, 0.24], [0.34, 0.24], [0.4, 0.3], [0.35, 0.56], [-0.28, 0.63], [-0.37, 0.55]], 0.28, 0.03, 0.62); C.mouth = Q.slab([[-0.095, -0.1], [0.095, -0.1], [0.095, 0.1], [-0.095, 0.1]], 0.03, 0.006, { r: [-0.19, 0, 0], p: [0.62, 0.435, 0.372] });
  C.bumper = K.tube([V3(-0.36, 0.3, 1.18), V3(-0.47, 0.3, 1.3), V3(-0.36, 0.3, 1.46), V3(0, 0.3, 1.52), V3(0.36, 0.3, 1.46), V3(0.47, 0.3, 1.3), V3(0.36, 0.3, 1.18)], 0.065, 0.065, { seg: 7, rings: 14 });
  C.wing = K.crease(K.loft([[-0.72, 0.03, 0.12], [-0.66, 0.045, 0.16], [-0.4, 0.045, 0.17], [0.4, 0.045, 0.17], [0.66, 0.045, 0.16], [0.72, 0.03, 0.12]].map((q) => [...q, 0, 3]), { seg: 12, rings: 5 }), 50); K.place(C.wing, { r: [0, 0, Math.PI / 2] }); K.lumpy(C.wing, (v) => { v.y += -0.1 * sstep(0.45, 0.72, Math.abs(v.x)) + 0.25 * v.z * v.z - v.z * 0.22; }); K.crease(C.wing, 50); K.place(C.wing, { p: [0, 1.15, -1.18] });
  C.post = Q.sideways([[-0.95, 0.6], [-0.78, 0.6], [-1.1, 1.13], [-1.21, 1.13]], 0.05, 0.01, 0.3);
  C.seat = K.loft([[0.5, 0.27, 0.08, -0.5, 3], [0.8, 0.29, 0.08, -0.55, 3], [1.06, 0.24, 0.075, -0.585, 3], [1.13, 0.17, 0.05, -0.59, 2.6]], { seg: 14, rings: 4, capA: false });
  C.block = Q.slab([[-0.21, 0.62], [0.21, 0.62], [0.24, 0.78], [0.17, 0.94], [-0.17, 0.94], [-0.24, 0.78]], 0.32, 0.025, { p: [0, 0, -0.95] });
  C.head = K.merge([0, 1].map((i) => Q.slab([[-0.19, -0.09], [0.19, -0.09], [0.19, 0.09], [-0.19, 0.09]], 0.05, 0.012, { r: [Math.PI / 2, 0, 0], p: [0, 0.965 + i * 0.065, -0.95] })));
  [C.pipe, C.bore] = Q.trumpet([[0.2, 0.76, -0.95], [0.31, 0.75, -1.03], [0.33, 0.7, -1.2], [0.33, 0.73, -1.42], [0.33, 0.79, -1.56]], 0.06, 0.115);
  C.pic = Q.wheelPic(five); C.paints = {}; return C;
}
// a broad cream stripe down the nose, and again on the headrest
const stripe = (g, X, Y, W) => { K.poly(g, [[X(6.7), Y(1.335)], [X(6.5), Y(0.24)], [W, Y(0.24)], [W, Y(1.335)]], CREAM); g.fillRect(X(7.1), Y(-0.6), W, Y(-0.72) - Y(-0.6)); };
export function buildKart({ color = 'red' } = {}) {
  const C = shapes(), M = new K.Model('kart'), hue = KART_PAINTS[color] || color, dark = K.mat(DARK, { finish: 'satin' }), steel = K.mat(STEEL, { finish: 'metal' }), yel = K.mat(YELLOW, { finish: 'gloss' });
  const body = K.mat('#ffffff', { finish: 'gloss', map: C.paints[hue] ??= Q.shellPaint(hue, C, stripe) }), tyre = K.mat('#ffffff', { finish: 'rubber', map: C.pic }), cream = K.mat(CREAM, { finish: 'gloss' });
  M.joint('body'); M.add(C.body, body, 'body'); for (const g of [C.inner, C.pan, C.head, C.axles]) M.add(g, dark, 'body'); M.add(C.seat, K.mat('#3a3a48'), 'body'); M.add(C.bumper, yel, 'body'); M.add(C.block, steel, 'body');
  Q.both(M, C.pod, cream, 'body'); Q.both(M, C.mouth, dark, 'body'); Q.both(M, C.pipe, steel, 'body'); Q.both(M, C.bore, dark, 'body');
  const at = [0, 0.75, -1.0], off = { p: at.map((v) => -v) }; M.joint('wing', 'body', at); M.add(C.wing, yel, 'wing', off); Q.both(M, C.post, dark, 'wing', off);
  Q.running(M, C, AX, { tyre, dark }); M.bake(); return M;
}
const ANIMS = ['idle', 'drive', 'drift', 'bounced'];
export default {
  id: 'kart_racer', label: 'Ladmobile', family: 'Karts',
  blurb: 'The basic kart: one pressed red shell on a dark floor pan, with a cream stripe, air intakes at the sides, spoked wheels, a real engine and two chrome pipes.',
  build: (o) => buildKart(o).root, animate: (g, t, { anim }) => poseKart(g.userData.model, t, anim), anims: ANIMS,
  views: [{ label: 'Parked' }, { label: 'Driven by Lad', build: (o) => { const M = buildKart(o); M.lad = seatLad(M, makeLad()); return M.root; }, animate: (g, t, { anim, dt }) => { const M = g.userData.model; poseKart(M, t, anim); driveLad(M, M.lad, t, anim, dt); } }],
  variants: [{ label: 'Red', opts: {} }, { label: 'Blue', opts: { color: 'blue' } }, { label: 'Green', opts: { color: 'green' } }],
  hitbox: [{ type: 'box', size: [1.0, 0.62, 1.3], pos: [0, 0.2, 0.92], bouncy: true, note: 'bonnet' }, { type: 'box', size: [1.2, 0.66, 1.65], pos: [0, 0.2, -0.6], bouncy: true, note: 'seat and back' }, { type: 'box', size: [1.46, 0.14, 0.38], pos: [0, 1.07, -1.18], bouncy: true, note: 'wing' }, { type: 'box', size: [1.76, 0.72, 0.72], pos: [0, 0, 0.85], bouncy: true, note: 'front wheels' }, { type: 'box', size: [1.8, 0.8, 0.8], pos: [0, 0, -0.85], bouncy: true, note: 'back wheels' }],
  bounce: 'The body squashes down on its wheels, the wheels splay and the wing flaps.', notes: 'Joints: body, wing, wheel (steering), wheelFL/FR/RL/RR, seat; sockets gripL and gripR. Works with seatLad and driveLad.',
};
