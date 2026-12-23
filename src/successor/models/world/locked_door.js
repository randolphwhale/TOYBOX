import { Model, M, THREE, V3, smooth, extrude, rbox, tube, clamp, sstep } from '../worldkit.js';
// Second round, plain: one bowed gold frame, broad honey boards, one big padlock.
import { woodIn, HONEY, gold as goldMat, steel } from './_plain.js';
export const OPEN = 1.95, COLOURS = { frame: '#ffc824', wood: HONEY.boards }; // OPEN: how far a door swings, in radians
const BOW = 0.2;
export function plan({ size: [w, h, d] = [3, 3.5, 0.7] } = {}) {
  const F = Math.min(0.5, w * 0.17, h * 0.15), W = w - 2 * F, H = h - F, k = clamp(Math.min(W / 1.5, H / 2.5), 0.12, 1.15); // a small door gets a thinner frame and a smaller lock
  return { w, h, d, W, H, F, k, pairs: W > 2.9, y: Math.min(1.45, H * 0.5), thick: Math.min(0.3, d * 0.43), bow: Math.min(BOW, F * 0.4), round: Math.min(1, F / 0.5) };
}
// The doors of a doorway: name, side of the hinge (1 left) and width. angle: 0 shut, 1 open; to: 1 swings toward +Z, -1 toward -Z.
export const leaves = (P) => (P.pairs ? [1, -1] : [1]).map((s) => ({ name: s > 0 ? 'door' : 'door2', s, x: -s * P.W / 2, w: P.pairs ? P.W / 2 : P.W }));
export function swing(node, leaf, P, open, to = 1) { node.position.z = to * Math.min(1, open * 1.6) * P.d / 2; node.rotation.y = -leaf.s * to * open * OPEN; }
function build(opts = {}) {
  const P = plan(opts), { w, h, d, W, H, k, pairs, y, round: e } = P, m = new Model(), gold = goldMat(), wood = woodIn('boards', opts.wood);
  const arc = (half, y, r) => Array.from({ length: 7 }, (_, i) => { const x = -1 + i / 3; return [x * half, y - P.bow * x * x, i % 6 ? 0 : r]; }); // both heads bow up gently
  m.add(smooth(extrude([[-w / 2, 0, 0], [-W / 2, 0, 0], ...arc(W / 2, H, 0.1 * e), [W / 2, 0, 0], [w / 2, 0, 0], ...arc(w / 2 - 0.05 * e, h, 0.3 * e).reverse()], d, { bevel: Math.min(0.1, d * 0.15) * e, steps: 1, bseg: 2 }), 0.6), gold);
  for (const l of leaves(P)) { // hinge on the left; a wide doorway gets two
    const D = m.node(l.name, [l.x, 0, 0]);
    m.add(rbox(l.w - (pairs ? 0.03 : 0), H, P.thick, Math.min(0.05, P.thick / 4), { seg: 1 }), wood.mat, { in: D, p: [l.s * l.w / 2, 0, 0], tone: wood.tone, shade: (x, yy) => 0.84 + 0.18 * sstep(0, H * 0.6, yy) });
    if (opts.state === 'open') swing(D, l, P, 1);
  }
  if (opts.state !== 'open') for (const s of [1, -1]) {
    const L = m.node(s > 0 ? 'lock' : 'lock2', [0, y, s * P.thick / 2], m.root, [0, s > 0 ? 0 : Math.PI, 0]), o = (p) => ({ in: L, p: p.map((q) => q * k), s: k, ao: false });
    m.add(extrude([[-0.4, -0.74, 0.22], [0.4, -0.74, 0.22], [0.47, 0, 0.18], [-0.47, 0, 0.18]], 0.32, { bevel: 0.09, bseg: 1, steps: 2 }), gold, o([0, 0, 0.13]));
    m.add(tube([[-0.25, -0.1, 0], [-0.25, 0.18, 0], [0, 0.42, 0], [0.25, 0.18, 0], [0.25, -0.1, 0]], 0.085, 0.085, { seg: 5, rings: 7, caps: false, up: V3(0, 0, 1) }), steel(), o([0, 0, 0.13]));
    const key = new THREE.Shape(); key.moveTo(-0.13, -0.27); key.lineTo(-0.055, 0); key.absarc(0, 0.09, 0.13, -2, -1.14, true); key.lineTo(0.13, -0.27);
    m.add(new THREE.ShapeGeometry(key, 5), M(0x4a3b52), { ...o([0, -0.36, 0.296]), shadow: false });
  }
  return m.done({ ao: 0.4 });
}
// t: seconds since something shook the lock
export const rattle = (t) => (t < 0.5 ? Math.sin(t * 40) * 0.1 * (1 - t * 2) : 0);
export default {
  id: 'locked_door', label: 'Locked Door', family: 'Contraptions', size: [3, 3.5, 0.7], build,
  animate(g, t, opts = {}) { const a = rattle(t % 3); for (const n of ['lock', 'lock2']) { const L = g.getObjectByName(n); if (L) L.rotation.set(0, n === 'lock2' ? Math.PI : 0, a); } },
  variants: [{ label: 'Locked', opts: {} }, { label: 'Open', opts: { state: 'open' } }, { label: 'Wide, two doors', opts: { size: [6, 3.5, 0.7] } }, { label: 'Small', opts: { size: [1.5, 1.8, 0.35] } }],
  hitbox: (opts = {}) => {
    const P = plan(opts), { w, d, W, H, F, thick } = P, o = [-1, 1].map((s) => ({ type: 'box', size: [F, H, d], pos: [s * (w / 2 - F / 2), 0, 0] })); o.push({ type: 'box', size: [w, F, d], pos: [0, H, 0] });
    if (opts.state !== 'open') return [...o, { type: 'box', size: [W, H, d], pos: [0, 0, 0], note: 'the locked door, flush with the frame so Pip stays clear of the lock' }];
    for (const l of leaves(P)) o.push({ type: 'box', size: [l.w, H, thick], pos: [l.x + l.s * Math.cos(OPEN) * l.w / 2, 0, d / 2 + Math.sin(OPEN) * l.w / 2], rot: [0, -l.s * OPEN, 0], note: 'open door' });
    return o;
  },
  notes: 'A gold frame with a gently bowed top, broad honey-coloured boards and one big shiny padlock. The lock rattles now and then. With a key it goes and the door swings open. Any size works: the frame and the lock keep their size, and a wide doorway gets two doors.',
};
