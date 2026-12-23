import { Model, M, THREE, V3, smooth, extrude, rbox, tube, clamp, sstep } from '../worldkit.js';
// Second round, plain: one gold frame, one brown door, one big padlock.
import first from './_r1_locked_door.js';
const F = 0.5, OPEN = -1.95;
function plan({ size: [w, h, d] = [3, 3.5, 0.7] } = {}) { const W = w - 2 * F, H = h - F; return { w, h, d, W, H, k: clamp(Math.min(W / 1.5, H / 2.5), 0.6, 1.15), pairs: W > 2.9, y: Math.min(1.45, H * 0.5) }; }
function build(opts = {}) {
  if (opts.round === 1) return first.build({ ...opts, round: undefined });
  const { w, h, d, W, H, k, pairs, y } = plan(opts), open = opts.state === 'open', m = new Model(), gold = M(0xffcb30, { glow: 0.22 }), wood = M(0xc07d48, { glow: 0.12 });
  m.add(smooth(extrude([[-w / 2, 0, 0], [-W / 2, 0, 0], [-W / 2, H, 0.18], [W / 2, H, 0.18], [W / 2, 0, 0], [w / 2, 0, 0], [w / 2, h, 0.42], [-w / 2, h, 0.42]], d, { bevel: 0.09, steps: 2, bseg: 1 }), 0.8), gold);
  for (const s of pairs ? [1, -1] : [1]) { // hinge on the left; a wide doorway gets two
    const lw = pairs ? W / 2 : W, D = m.node(s > 0 ? 'door' : 'door2', [-s * W / 2, 0, open ? d / 2 : 0], m.root, [0, open ? s * OPEN : 0, 0]);
    m.add(rbox(lw - (pairs ? 0.03 : 0), H, 0.3, 0.05, { seg: 1 }), wood, { in: D, p: [s * lw / 2, 0, 0], shade: (x, yy) => 0.86 + 0.16 * sstep(0, H, yy) });
  }
  if (!open) for (const s of [1, -1]) {
    const L = m.node(s > 0 ? 'lock' : 'lock2', [0, y, s * 0.15], m.root, [0, s > 0 ? 0 : Math.PI, 0]), o = (p) => ({ in: L, p: p.map((q) => q * k), s: k, ao: false });
    m.add(extrude([[-0.44, -0.72, 0.2], [0.44, -0.72, 0.2], [0.44, 0, 0.14], [-0.44, 0, 0.14]], 0.3, { bevel: 0.07, bseg: 1, steps: 1 }), gold, o([0, 0, 0.13]));
    m.add(tube([[-0.25, -0.1, 0], [-0.25, 0.18, 0], [0, 0.42, 0], [0.25, 0.18, 0], [0.25, -0.1, 0]], 0.085, 0.085, { seg: 5, rings: 7, caps: false, up: V3(0, 0, 1) }), M(0x8f9bc4), o([0, 0, 0.13]));
    const key = new THREE.Shape(); key.moveTo(-0.13, -0.27); key.lineTo(-0.055, 0); key.absarc(0, 0.09, 0.13, -2, -1.14, true); key.lineTo(0.13, -0.27);
    m.add(new THREE.ShapeGeometry(key, 5), M(0x4a3b52), { ...o([0, -0.33, 0.286]), shadow: false });
  }
  return m.done({ ao: 0.4 });
}
export default {
  id: 'locked_door', label: 'Locked Door', family: 'Contraptions', size: [3, 3.5, 0.7], build,
  animate(g, t, opts = {}) { if (opts.round === 1) return first.animate(g, t, opts); const k = t % 3, a = k < 0.5 ? Math.sin(k * 40) * 0.1 * (1 - k * 2) : 0; for (const n of ['lock', 'lock2']) { const L = g.getObjectByName(n); if (L) L.rotation.z = a; } },
  variants: [{ label: 'Locked', opts: {} }, { label: 'Open', opts: { state: 'open' } }, { label: 'Wide, two doors', opts: { size: [6, 3.5, 0.7] } }, { label: 'First round', opts: { round: 1 } }],
  hitbox: (opts = {}) => {
    if (opts.round === 1) return first.hitbox(opts);
    const { w, h, d, W, H, pairs } = plan(opts), o = [-1, 1].map((s) => ({ type: 'box', size: [F, H, d], pos: [s * (w / 2 - F / 2), 0, 0] })); o.push({ type: 'box', size: [w, F, d], pos: [0, H, 0] });
    if (opts.state !== 'open') return [...o, { type: 'box', size: [W, H, 0.3], pos: [0, 0, 0], note: 'the locked door' }];
    const lw = pairs ? W / 2 : W; for (const s of pairs ? [1, -1] : [1]) o.push({ type: 'box', size: [lw, H, 0.3], pos: [s * (-W / 2 + Math.cos(OPEN) * lw / 2), 0, d / 2 - Math.sin(OPEN) * lw / 2], rot: [0, s * OPEN, 0], note: 'open door' }); return o;
  },
  notes: 'A gold frame, a brown door and one big padlock. The lock rattles now and then. With a key it goes and the door swings open. Any size works: the frame and the lock keep their size, and a wide doorway gets two doors.',
};
