// Motorboat: a chubby toy tub. One smooth hull, a fat wooden rim, a bench, a red motor with a tiller, and one yellow flag. Plain on
// purpose (dev/remodel/DETAIL.md). The origin is the bottom of the hull; afloat, the hull sits DRAFT metres deep, as in the game.
import * as K from '../kit.js';
import { makeLad } from '../lad.js';
const { V3, sstep, mix, TAU } = K;
const WHITE = '#fff8ea', BLUE = '#3b7df0', ORANGE = '#f7963a', RED = '#ee3b34', YELLOW = '#ffcd2e', DARK = '#3b3a48';
const DRAFT = 0.22, TOP = 0.72, FLOOR = 0.3, BENCH = 0.5, BZ = -0.52, MOTOR = [0, 0.82, -1.36], LOOP = 1.7;
const sheer = (z) => 0.2 * sstep(-0.1, 1.4, z);
// a point on the hull: u goes around, k is how wide it is there, y the height. Blunt square stern, round bow
const hullAt = (u, k, y) => {
  const s = -Math.sin(u * TAU), c = -Math.cos(u * TAU), e = mix(3.5, 2.1, sstep(-0.7, 0.5, c)), r = 1 / Math.pow(Math.abs(s) ** e + Math.abs(c) ** e, 1 / e), z = c * r * (c > 0 ? 1.4 : 1.24) * k;
  return V3(s * r * 0.84 * k, y + sheer(z) * (y / TOP) ** 2, z);
};
// even steps around the outline, so the corners stay round with few sides
let steps = null; const even = (u) => { if (!steps) { steps = [0]; for (let i = 1; i <= 400; i++) steps.push(steps[i - 1] + hullAt(i / 400, 1, 0).distanceTo(hullAt((i - 1) / 400, 1, 0))); } const d = u * steps[400]; let i = 1; while (i < 400 && steps[i] < d) i++; return (i - 1 + (d - steps[i - 1]) / (steps[i] - steps[i - 1])) / 400; };
const shell = (rows, seg, o) => K.skinGrid(seg, rows.length - 1, (u, v) => { const q = rows[Math.round(v * (rows.length - 1))]; return hullAt(even(u), q[1], q[0]); }, o);
const boards = (g, along, across) => { const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p[along](i) * 0.6, p[across](i) * 0.8); return g; };
let wood = null; // one soft painted texture: a few broad strokes along the grain
const woodMap = () => wood ||= K.paint(128, 128, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.lineCap = 'round'; for (const [y, a, t] of [[18, 5, 9], [52, -6, 13], [88, 5, 8], [114, -4, 11]]) { g.beginPath(); for (let x = -8; x <= w + 8; x += 8) g.lineTo(x, y + a * Math.sin(x / w * TAU)); g.strokeStyle = 'rgba(176,84,20,0.2)'; g.lineWidth = t; g.stroke(); } }, { wrap: true });
let C = null;
function shapes() {
  if (C) return C; C = {};
  C.keel = K.shadeBelow(shell([[0, 0.62], [0.07, 0.82], [0.21, 0.955], [0.43, 1.01]], 22, { capA: true }), 0, 0.3, 0.75);
  C.hull = shell([[0.43, 1.01], [0.58, 1.01], [TOP, 0.965]], 22);
  C.well = boards(K.smooth(K.flip(shell([[FLOOR, 0.8], [TOP, 0.9]], 22, { capA: true }))), 'getZ', 'getX');
  const n = 22, rim = K.skinGrid(6, n, (u, v) => { const q = even(v % 1), p = hullAt(q, 0.965, TOP), a = hullAt((q + 0.99) % 1, 0.965, TOP), b = hullAt((q + 0.01) % 1, 0.965, TOP), t = b.sub(a).setY(0).normalize(); return p.add(V3(t.z, 0, -t.x).multiplyScalar(Math.cos(u * TAU) * 0.12)).add(V3(0, 0.02 + Math.sin(u * TAU) * 0.1, 0)); });
  for (let i = 0, a = rim.attributes.uv; i < a.count; i++) a.setXY(i, a.getY(i) * 5, a.getX(i)); C.rim = rim;
  C.bench = boards(K.rbox(1.44, 0.12, 0.44, 0.05, 1), 'getX', 'getZ');
  C.cowl = K.loft([[-0.1, 0.13, 0.15], [-0.04, 0.215, 0.25], [0.16, 0.23, 0.265], [0.34, 0.18, 0.2, -0.02], [0.4, 0.09, 0.1, -0.03]].map((q) => [q[0], q[1], q[2], q[3] || 0, 2.8]), { seg: 12, rings: 4 });
  C.leg = K.loft([[-0.8, 0.05, 0.1, -0.02], [-0.64, 0.07, 0.13, -0.01], [0, 0.09, 0.13, 0]], { seg: 8, rings: 2, capB: false });
  C.tiller = K.tube([V3(0.05, 0.05, 0.16), V3(0.26, 0.07, 0.34), V3(0.5, 0.09, 0.56), V3(0.57, 0.1, 0.84)], 0.045, 0.045, { seg: 6, rings: 5 });
  C.blade = K.ball(0.05, 0.1, 0.025, 6);
  C.pole = K.loft([[0, 0.034, 0.034], [0.8, 0.034, 0.034]], { seg: 6, rings: 1, capA: false });
  C.flag = K.extrude([[0, 0.17], [0, -0.17], [-0.46, 0]], 0.05, { bevel: 0.015, bevelSeg: 1 });
  C.foam = K.skinGrid(22, 1, (u, v) => { const q = hullAt(even(u), 0.94, 0), c = Math.hypot(q.x, q.z); return V3(q.x, 0, q.z).multiplyScalar((c + (v ? 0.13 : -0.3)) / c); }); if (C.foam.attributes.normal.getY(0) < 0) K.smooth(K.flip(C.foam));
  C.lid = K.skinGrid(16, 1, (u, v) => hullAt(even(u), v ? 0.92 : 0.01, TOP)); return C;
}
function buildBoat({ afloat = false } = {}) {
  const S = shapes(), M = new K.Model('boat'), satin = (c) => K.mat(c, { finish: 'satin' }), W = K.mat(ORANGE, { map: woodMap(), finish: 'matte', unique: true }), W2 = K.mat('#d9813a', { map: woodMap(), finish: 'matte', unique: true });
  M.joint('boat', null, [0, afloat ? -DRAFT : 0, 0]); M.add(S.keel, satin(BLUE), 'boat'); M.add(S.hull, satin(WHITE), 'boat'); M.add(S.well, W2, 'boat'); M.add(S.rim, W, 'boat'); M.add(S.bench, W, 'boat', { p: [0, BENCH - 0.06, BZ] });
  M.joint('motor', 'boat', MOTOR); M.add(S.leg, K.mat(DARK), 'motor'); M.add(S.tiller, K.mat(DARK), 'motor'); M.joint('cowl', 'motor', [0, 0.02, 0]); M.add(S.cowl, satin(RED), 'cowl');
  M.joint('prop', 'motor', [0, -0.68, -0.16]); M.add(S.blade, K.mat(DARK), 'prop');
  M.joint('flag', 'boat', [-0.62, TOP + 0.06, -1.0], [0, 0, 0.1]); M.add(S.pole, K.mat(ORANGE), 'flag'); M.joint('cloth', 'flag', [0, 0.6, 0], [0, -0.7, 0]); M.add(S.flag, K.mat(YELLOW), 'cloth');
  M.joint('seat', 'boat', [0, BENCH + 0.15, BZ + 0.04]); M.socket('gripR', 'motor', [0.57, 0.1, 0.78]); M.socket('gripL', 'seat', [-0.24, 0.11, 0.24]);
  // draws nothing, only keeps see-through water from showing inside the boat
  M.add(S.lid, new K.THREE.MeshBasicMaterial({ colorWrite: false, side: K.THREE.DoubleSide }), 'boat', { name: 'waterlid', shadow: false, receive: false, order: 1 });
  if (afloat) { M.joint('foam', null, [0, 0.012, 0]); M.add(S.foam, K.mat('#ffffff', { finish: 'crisp' }), 'foam', { shadow: false, order: 2 }); }
  M.bake(); return M;
}
function pose(M, t, anim = 'idle', afloat = false) {
  const J = M.rest(), B = J.boat, w = K.wave; let steer = 0, revs = 5, y = 0, pitch = 0, roll = 0, flap = 0.16, spread = 0;
  if (afloat) { y = 0.02 * w(t, 0.5); pitch = 0.02 * w(t, 0.5, 0.2); roll = 0.03 * w(t, 0.35, 0.1); }
  let chug = 0.02 * w(t, 6);
  if (anim === 'drive' || anim === 'turn') { // bow up, skipping over the ripples
    revs = 30; flap = 0.3; y = 0.05 * Math.abs(w(t, 1.1)); pitch = -0.1 - 0.03 * w(t, 1.1, 0.12); chug = 0.035 * w(t, 9); spread = 0.05 * Math.abs(w(t, 2.2));
    if (anim === 'turn') { const s = w(t, 0.25); steer = Math.sign(s) * Math.pow(Math.abs(s), 0.6); const l = w(t - 0.18, 0.25); roll = 0.2 * Math.sign(l) * Math.pow(Math.abs(l), 0.6); }
  } else if (anim === 'bounced') { // Lad lands: it dunks, pops up and rocks itself quiet
    const u = t % LOOP - 0.12, k = u < 0 ? 0 : u < 0.09 ? u / 0.09 : K.jelly(u - 0.09, 1.9, 3), late = (d, hz) => (u < d ? 0 : Math.exp(-(u - d) * 3) * Math.sin((u - d) * hz * TAU));
    if (afloat) { y -= 0.17 * k; pitch += 0.1 * late(0.08, 1.5); roll += 0.06 * late(0.15, 1.3); spread = u > 0 ? 0.35 * Math.sin(Math.min(1, u / 0.9) * Math.PI) : 0; } B.scale.set(1 + 0.07 * k, 1 - 0.16 * k, 1 + 0.05 * k);
    J.cowl.position.y += 0.14 * Math.max(0, late(0.06, 1.8)); J.cowl.rotation.z = 0.3 * late(0.1, 4); J.flag.rotation.x = 0.4 * late(0.04, 3.2); flap = 0.16 + 0.3 * Math.max(0, late(0.02, 0.6));
  }
  B.position.y += y; B.rotation.set(pitch, 0, roll); J.motor.rotation.y = steer * 0.17; J.motor.rotation.z = chug * 0.4; K.squash(J.cowl, chug); J.prop.rotation.z = t * revs;
  J.cloth.rotation.y += flap * Math.sin(t * (flap > 0.25 ? 15 : 6)); if (J.foam) J.foam.scale.set(1 + spread, 1, 1 + spread * 0.7);
}
function ride(M, t, anim, dt) {
  const lad = M.lad, R = lad.joints, w = V3(), st = M.J.motor.rotation.y, u = t % LOOP - 0.12, k = anim === 'bounced' && u > 0 ? (u < 0.09 ? u / 0.09 : K.jelly(u - 0.09, 1.9, 3)) : 0; lad.pose(t, 'drive', dt);
  for (const [n, s] of [['L', -1], ['R', 1]]) { R['leg' + n].rotation.set(-1.1, 0, s * 0.12); R['shin' + n].rotation.x = 1.0; R['foot' + n].rotation.set(0.1, s * 0.1, 0); }
  R.spine.rotation.set(0.04 + 0.16 * k, 0, -M.J.boat.rotation.z * 0.8 - 0.06 - st * 1.2); R.head.rotation.z = -M.J.boat.rotation.z * 0.5; R.head.rotation.y = R.head.rotation.y * 0.4 - st * 1.6; R.head.scale.set(1 + 0.05 * k, 1 - 0.09 * k, 1 + 0.05 * k);
  M.root.updateMatrixWorld(true); for (const n of 'LR') lad.reach(n, M.J['grip' + n].getWorldPosition(w));
}
const hitbox = ({ afloat } = {}) => [
  { type: 'box', size: [1.7, 0.8, 1.7], pos: [0, 0, -0.4], bouncy: true, note: 'stern and bench' }, { type: 'box', size: [1.45, 0.88, 0.5], pos: [0, 0, 0.7], bouncy: true, note: 'bow' }, { type: 'box', size: [0.9, 0.98, 0.45], pos: [0, 0, 1.175], bouncy: true, note: 'bow tip' },
  { type: 'box', size: [0.48, 1.24, 0.52], pos: [0, 0, -1.4], bouncy: true, note: 'motor' }].map((h) => (afloat ? { ...h, pos: [h.pos[0], -DRAFT, h.pos[2]] } : h));
export default {
  id: 'boat', label: 'Motorboat', family: 'Vehicles', old: 'boat', ground: 'water',
  blurb: 'A chubby toy tub: one smooth hull, white above and blue below, with a fat wooden rim, a bench, a red motor and a yellow flag. The ropes, windscreen, name plate, lamp and planks are gone.',
  build: (o) => buildBoat(o).root, animate: (g, t, { anim, afloat }) => pose(g.userData.model, t, anim, afloat), anims: ['idle', 'drive', 'turn', 'bounced'], hitbox,
  views: [{ label: 'On the water', opts: { afloat: true } }, { label: 'Driven by Lad', opts: { afloat: true }, build: (o) => { const M = buildBoat(o); M.lad = makeLad(); M.lad.root.position.set(0, -0.345 * 1.25, 0); M.J.seat.add(M.lad.root); return M.root; }, animate: (g, t, { anim, dt, afloat }) => { const M = g.userData.model; pose(M, t, anim, afloat); ride(M, t, anim, dt); } }],
  bounce: 'The hull dunks and squashes, then pops up and rocks. The motor cover hops and rattles, and the flag whips.',
  notes: 'Origin at the bottom of the hull; it floats 0.22 m deep, as the old boat did. Pass afloat: true to build it at the waterline with its foam ring. Joints: boat, motor (steer with y), cowl, prop, flag, cloth, seat, foam; sockets gripR (tiller) and gripL (his knee). "waterlid" writes depth only and keeps see-through water out of the hull: keep its draw order, with the foam after it.',
};
