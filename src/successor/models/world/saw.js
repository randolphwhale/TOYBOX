import { Model, THREE, TAU, V3, lathe, extrude, smooth } from '../worldkit.js';
// Second round, plain: one thick blade with big swept teeth and a red hub, on a plump yellow track with a dark slot.
// Origin = START of the run on the ground; the axle rides 0.3 m above it. opts.offset = where the run ends.
import { shine, plain, steel, INK, YELLOW, RED } from './_plain.js';
const AXLE = 0.3, TIP = 1.05, TEETH = 8, REACH = 1.05, TW = 0.42, TH = 0.16; // REACH: track past the axle at each end; TW, TH: half width and height of the track
const endOf = (o = {}) => o.offset || [0, 0, o.length ?? 6];
// The track's own frame has Z along the run and Y towards the blade. Works flat, sloped and straight up.
function frame(o) {
  const e = V3(...endOf(o)), len = e.length(), flat = Math.hypot(e.x, e.z), yaw = flat > 0.1 ? Math.atan2(e.x, e.z) : 0;
  const F = len > 0.01 ? e.clone().divideScalar(len) : V3(0, 0, 1), R = flat > 0.1 ? V3(Math.cos(yaw), 0, -Math.sin(yaw)) : V3(-Math.sign(F.y) || 1, 0, 0), U = F.clone().cross(R);
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(R, U, F)), mid = e.clone().multiplyScalar(0.5).add(V3(0, AXLE, 0)).addScaledVector(U, -AXLE);
  return { len, yaw, q, mid, e };
}
const pill = (hw, hl, n = 5) => { const o = []; for (const s of [1, -1]) for (let i = 0; i <= n; i++) { const a = (s > 0 ? 0 : Math.PI) + i / n * Math.PI; o.push([Math.cos(a) * hw, Math.sin(a) * hw + s * (hl - hw), 0]); } return o; };
// each tooth leans into the spin: a long swept back and a short hooked front
const teeth = () => { const o = [], P = (a, r, k) => o.push([Math.cos(a) * r, Math.sin(a) * r, k]); for (let i = 0; i < TEETH; i++) { const a = i / TEETH * TAU, s = TAU / TEETH; P(a, 0.7, 0.06); P(a + s * 0.45, 0.83, 0); P(a + s * 0.85, TIP, 0.05); } return o; };
function build(opts = {}) {
  const { len, yaw, q, mid } = frame(opts), m = new Model(), hl = len / 2 + REACH, flat = [-Math.PI / 2, 0, 0], turn = [0, Math.PI / 2, 0];
  const tr = m.node('track', mid.toArray()); tr.quaternion.copy(q);
  m.add(extrude(pill(TW, hl), TH, { bevel: 0.06, steps: 1, bseg: 1 }), shine(YELLOW), { in: tr, p: [0, TH / 2, 0], r: flat, ao: false });
  m.add(new THREE.ShapeGeometry(new THREE.Shape(pill(0.23, hl - 0.18).map(([x, y]) => new THREE.Vector2(x, y)))), plain(INK, { offset: 2 }), { in: tr, p: [0, TH + 0.006, 0], r: flat, ao: false, shadow: false });
  const mover = m.node('mover', [0, AXLE, 0], m.root, [0, yaw, 0]), spin = m.node('spin', [0, 0, 0], mover);
  m.add(smooth(extrude(teeth(), 0.18, { bevel: 0.055, steps: 1, bseg: 1 }), 0.8), steel(), { in: spin, r: turn, ao: false, shade: 1.14 });
  for (const s of [1, -1]) m.add(lathe([[0.36, 0], [0.32, 0.06], [0.18, 0.12], [0, 0.13]], { seg: 14, fillet: 0.03, steps: 1, cos: 0.1 }), shine(RED), { in: spin, p: [s * 0.08, 0, 0], r: [0, 0, -s * Math.PI / 2], ao: false });
  return m.done({ ao: 0 });
}
export default {
  id: 'saw', label: 'Buzz Saw', family: 'Hazards', size: [1.8, 1.2, 1.8], build,
  // the game's motion: ease from end to end, wait, come back; the blade never stops
  animate(g, t, opts = {}) {
    const { e, len } = frame(opts), T = Math.max(0.05, len / (opts.speed ?? 4)), P = opts.pause ?? 0.3, k = t % (2 * (T + P)), s = k < T ? k / T : k < T + P ? 1 : k < 2 * T + P ? 1 - (k - T - P) / T : 0, w = s * s * (3 - 2 * s);
    g.getObjectByName('mover').position.set(e.x * w, AXLE + e.y * w, e.z * w); g.getObjectByName('spin').rotation.x = -(t * 18) % TAU;
  },
  variants: [{ label: 'Normal, 6 m', opts: {} }, { label: 'Short, 2 m', opts: { offset: [0, 0, 2] } }, { label: 'Long, 14 m', opts: { offset: [0, 0, 14], speed: 6 } }, { label: 'Uphill', opts: { offset: [0, 2.5, 5] } }, { label: 'Straight up a wall', opts: { offset: [0, 4, 0] } }],
  hitbox: (opts = {}) => {
    const { len, yaw, q, mid } = frame(opts), r = new THREE.Euler().setFromQuaternion(q), side = V3(Math.cos(yaw), 0, -Math.sin(yaw)), b = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), side));
    return [{ type: 'box', size: [TW * 2, TH, len + 2 * REACH], pos: mid.toArray(), rot: [r.x, r.y, r.z], note: 'track: solid, low enough to walk over' },
      { type: 'cylinder', size: [0.95, 0.2], pos: [-side.x * 0.1, AXLE, -side.z * 0.1], rot: [b.x, b.y, b.z], hurts: true, note: 'blade: moves with the "mover" node' }];
  },
  notes: 'One thick steel blade with big swept teeth and a round red hub. It spins and slides along a plump yellow track with a dark slot. The track can be any length or direction, even uphill or up a wall. The track is safe to walk over; the blade hurts.',
};
