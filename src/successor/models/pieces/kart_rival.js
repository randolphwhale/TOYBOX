// Kart Rival: Metronome Mabel, the default rival racer, in her kart Sprocket. The kart is one flat blue slab with a hammerhead nose, white side pods and
// a white hoop wing. Mabel is on the shared people body; her head and clothes are in wardrobe/kart_rival.js. The driving comes from the Ladmobile.
import * as K from '../kit.js';
import { makeLad } from '../lad.js';
import { makePerson, HEADS, OUTFITS } from '../people.js';
import { poseKart, seatLad, driveLad, grip, BOUNCE_LOOP } from './kart_racer.js';
const { V3, sstep, THREE } = K, BLUE = '#3f86ff', WHITE = '#fffaf0', DARK = '#33323f', FR = 0.33, RR = 0.4;
const long = (S, o) => K.place(K.loft(S.map(([z, x, y, cy, e = 3]) => [z, x, y, -cy, e]), o), { r: [Math.PI / 2, 0, 0] }); // sections along the kart: [z, half width, half height, centre y, squareness]
let C = null;
function shapes() {
  if (C) return C; C = {};
  C.slab = K.shadeBelow(long([[-1.3, 0.3, 0.08, 0.43], [-1.2, 0.44, 0.14, 0.41], [-0.8, 0.47, 0.17, 0.38], [-0.25, 0.58, 0.17, 0.37], [0.3, 0.58, 0.165, 0.36], [0.8, 0.45, 0.15, 0.345], [1.08, 0.5, 0.13, 0.33], [1.26, 0.76, 0.11, 0.32], [1.42, 0.78, 0.1, 0.315], [1.53, 0.66, 0.055, 0.31]], { seg: 14 }), 0.18, 0.5, 0.76);
  C.cowl = K.loft([[0.42, 0.5, 0.86, -0.08, 2.3], [0.58, 0.43, 0.68, -0.15, 2.3], [0.7, 0.375, 0.52, -0.23, 2.3], [0.715, 0.33, 0.465, -0.24, 2.3]], { seg: 16, capA: false, capB: false });
  C.well = K.flip(K.loft([[0, 0.31, 0.43, -0.24, 2.3], [0.144, 0.332, 0.467, -0.24, 2.3]], { seg: 16, capB: false })); C.well.computeVertexNormals(); C.well.translate(0, 0.57, 0); // built at y = 0, or the kit turns it inside out
  C.seat = K.loft([[0.5, 0.24, 0.08, -0.7, 2.8], [0.9, 0.25, 0.08, -0.75, 2.8], [1.0, 0.17, 0.05, -0.77, 2.6]], { seg: 10, capA: false });
  C.pod = long([[-0.38, 0.1, 0.1, 0.36], [-0.3, 0.17, 0.16, 0.36], [0.2, 0.18, 0.165, 0.37], [0.36, 0.14, 0.13, 0.36], [0.43, 0.07, 0.07, 0.35]], { seg: 10 });
  C.wing = K.tube([[-0.4, 0.42, -1.08], [-0.57, 0.74, -1.18], [-0.72, 0.98, -1.27], [-0.56, 1.08, -1.3], [0, 1.1, -1.3], [0.56, 1.08, -1.3], [0.72, 0.98, -1.27], [0.57, 0.74, -1.18], [0.4, 0.42, -1.08]].map((p) => V3(...p)), 0.045, 0.185, { seg: 6, rings: 16, up: V3(0, 0, 1) });
  C.pipe = K.place(K.loft([[0, 0.09, 0.09], [0.24, 0.135, 0.135], [0.26, 0.11, 0.11], [0.16, 0.08, 0.08]], { seg: 9, rings: 3, capA: false }), { r: [-Math.PI / 2, 0, 0], p: [0, 0.45, -1.22] });
  const z90 = { r: [0, 0, Math.PI / 2] };
  C.tyre = K.place(K.loft([[-0.16, 0.2, 0.2], [-0.13, 0.385, 0.385], [0, 0.4, 0.4], [0.13, 0.385, 0.385], [0.16, 0.2, 0.2]], { seg: 14, rings: 4, capA: false, capB: false }), z90);
  C.hub = K.place(K.loft([[-0.18, 0.13, 0.13], [-0.155, 0.222, 0.222], [0.155, 0.222, 0.222], [0.18, 0.13, 0.13]], { seg: 14, rings: 3 }), z90);
  C.wheel = K.place(K.ring(0, 0.18, 0.18, 0.03, 0.03, { n: 8, seg: 5, rings: 12 }), { r: [Math.PI / 2, 0, 0] }); // turns about its own Z
  C.column = K.tube([V3(0, 0.77, 0.02), V3(0, 0.62, 0.14), V3(0, 0.5, 0.24)], 0.04, 0.04, { seg: 5, rings: 2 });
  return C;
}
export function buildSprocket({ color = BLUE } = {}) {
  const C = shapes(), M = new K.Model('sprocket'), paint = K.mat(color, { finish: 'satin' }), white = K.mat(WHITE), dark = K.mat(DARK);
  M.joint('all'); M.joint('body', 'all'); for (const g of [C.slab, C.cowl]) M.add(g, paint, 'body'); for (const g of [C.well, C.seat, C.pipe, C.column]) M.add(g, dark, 'body');
  M.each((s) => M.add(C.pod, white, 'body', { p: [s * 0.7, 0, 0] }));
  M.joint('wing', 'body', [0, 0.45, -1.08]); M.add(C.wing, white, 'wing', { p: [0, -0.45, 1.08] });
  M.joint('wheel', 'body', [0, 0.77, 0.02], [-0.55, 0, 0]); M.add(C.wheel, dark, 'wheel');
  M.each((s, k) => { M.socket('grip' + k, 'wheel', [s * 0.18, 0, 0]); for (const [n, z, r, w] of [['F', 0.85, FR, 1], ['R', -0.85, RR, 1.25]]) { M.joint('wheel' + n + k, 'all', [s * 0.75, r, z]); for (const [g, m] of [[C.tyre, dark], [C.hub, white]]) M.add(g, m, 'wheel' + n + k, { s: [w, r / 0.4, r / 0.4] }); } });
  M.joint('seat', 'body', [0, 0.5, -0.33]); M.bake(); return M;
}
// ---------- movement
const env = (u, a0, a1, b0, b1) => sstep(a0, a1, u) * (1 - sstep(b0, b1, u));
const tick = (t) => { const s = Math.sin(t * Math.PI * 2); return Math.sign(s) * Math.pow(Math.abs(s), 0.5); }; // a metronome: quick across, a moment's rest at each side
export function poseRival(M, t, anim = 'idle', dt = 1 / 60) {
  const base = { spinout: 'idle', win: 'drive', taunt: 'drive' }[anim] || anim, p = M.lad, ut = t % 2.4, us = t % 2.6, uw = t % 2.4; poseKart(M, t, base); const J = M.J;
  for (const k of 'LR') J['wheelF' + k].rotation.x *= 0.36 / FR;
  const sp = anim === 'spinout' ? sstep(0.15, 1.7, us) : 0, dizzy = anim === 'spinout' ? env(us, 0.3, 0.5, 2.2, 2.5) : 0, up = anim === 'win' ? env(uw, 0.25, 0.6, 1.5, 1.8) : 0;
  if (anim === 'spinout') { J.all.rotation.y = (K.ease(sp) * 2 - 0.06 * env(us, 0, 0.12, 0.15, 0.3)) * K.TAU; J.body.rotation.z = 0.12 * env(us, 0.2, 0.5, 1.2, 1.7) + 0.08 * (us > 1.7 ? K.jelly(us - 1.7, 2.4, 4) * sstep(1.7, 1.75, us) : 0); for (const k of 'LR') J['wheelF' + k].rotation.y = 0.45 * env(us, 0.1, 0.25, 1.4, 1.8); }
  if (anim === 'win') { const r = -0.42 * up - 0.03 * Math.sin(t * 14) * up + 0.05 * env(uw, 0.05, 0.2, 0.25, 0.4), c = Math.cos(r), s = Math.sin(r); J.all.rotation.x = r; J.all.position.set(0, RR - (RR * c + 0.85 * s), -0.85 - (RR * s - 0.85 * c)); } // up on the back wheels
  if (!p) return J;
  driveLad(M, p, t, base, dt); const R = p.joints;
  for (const [k, s] of [['L', -1], ['R', 1]]) { R['leg' + k].rotation.set(-1.45, 0, s * 0.06); R['shin' + k].rotation.x = 0.05; R['foot' + k].rotation.set(1.4, 0, 0); } // legs straight ahead under the cowl
  if (anim === 'idle') { R.head.rotation.z = 0.18 * tick(t); R.head.rotation.y = 0; }
  if (anim === 'taunt') { const k = env(ut, 0.1, 0.4, 1.9, 2.2); R.head.rotation.y += 0.75 * k; R.head.rotation.z += 0.1 * k * tick(t * 1.25); R.spine.rotation.y += 0.2 * k; }
  if (dizzy) { R.head.rotation.x += 0.12 * dizzy * Math.cos(t * 9); R.head.rotation.z += 0.2 * dizzy * Math.sin(t * 9); if (p.rig.faces) p.rig.headMat.map = p.rig.faces[1]; }
  M.root.updateMatrixWorld(true); grip(M, p, 'L'); grip(M, p, 'R');
  const lift = anim === 'taunt' ? env(ut, 0.1, 0.4, 1.9, 2.2) : up; // one glove off the wheel: a wagging finger, or a wave when she wins
  if (lift) { const q = R.armR.quaternion.clone(), f = R.foreR.rotation.x; R.armR.rotation.set(-0.5, 0, 1.95); R.armR.quaternion.slerp(q, 1 - lift); R.foreR.rotation.set(f * (1 - lift), 0, lift * 0.45 * tick(t * 1.25)); } else R.foreR.rotation.z = 0;
  return J;
}
export const mabel = () => makePerson({ head: HEADS.mabel, wear: OUTFITS.mabel, build: 0.95 });
export function buildRival(o = {}, driver = mabel()) { const M = buildSprocket(o); if (driver) M.lad = seatLad(M, driver); return M; }
const animate = (g, t, { anim, dt }) => poseRival(g.userData.model, t, anim, dt), ANIMS = ['idle', 'drive', 'drift', 'taunt', 'spinout', 'win', 'bounced'];
const KART = [
  { type: 'box', size: [1.56, 0.3, 0.35], pos: [0, 0.18, 1.35], bouncy: true, note: 'wide nose' }, { type: 'box', size: [1.84, 0.66, 0.7], pos: [0, 0, 0.85], bouncy: true, note: 'front wheels' },
  { type: 'box', size: [1.76, 0.54, 1.0], pos: [0, 0.18, 0], bouncy: true, note: 'slab and side pods' }, { type: 'box', size: [1.92, 0.8, 0.8], pos: [0, 0, -0.85], bouncy: true, note: 'back wheels' },
  { type: 'box', size: [1.45, 0.66, 0.36], pos: [0, 0.47, -1.29], bouncy: true, note: 'wing' }];
const HIT = [...KART, { type: 'capsule', size: [0.58, 1.5], pos: [0, 0.54, -0.33], bouncy: true, note: 'the driver: landing on the helmet bounces Lad' }];
export default {
  id: 'kart_rival', label: 'Kart Rival', family: 'Karts', old: 'kart_rival',
  blurb: 'Metronome Mabel in Sprocket: a flat blue kart with a wide nose, white side pods and a white hoop wing. Mabel has Lad\'s body, a tidy bob, a blue racing top and a white helmet with one blue stripe.',
  build: (o) => buildRival(o).root, animate, anims: ANIMS, hitbox: HIT,
  views: [{ label: 'Mabel driving' }, { label: 'Kart alone', build: (o) => buildRival(o, null).root, animate, anims: ['idle', 'drive', 'drift', 'bounced'], hitbox: KART }, { label: 'Driven by Lad', build: (o) => buildRival(o, makeLad()).root, animate, anims: ANIMS, hitbox: HIT }],
  bounce: 'The slab squashes down on its wheels, the wheels splay, the wing flaps and the driver ducks.',
  notes: `buildRival(opts, driver) seats anyone from makePerson or makeLad; pass null for an empty kart. poseRival(M, t, anim, dt) moves kart and driver. Joints: all (spins and wheelies), body, wing, wheel, wheelFL/FR/RL/RR, seat; sockets gripL and gripR. idle ticks her head like a metronome. taunt is 2.4 s, spinout 2.6 s, win 2.4 s, bounced ${BOUNCE_LOOP} s.`,
};
