import { Model, M, C, V3, THREE, clamp, rbox, tube, lathe, extrude, heartPts, circlePts, spread, tint } from '../worldkit.js';
import { timber, beam, boards, hinge, rivet, medallion } from './_doors.js';
// Heavy golden frame, plank leaf, two iron straps crossing under one big padlock. Resizable: frame 0.5 m, boards 0.36 m and the lock never stretch.
const F = 0.5, OPEN = -2.05, IRON = 0x8fb2ea;
function plan({ size: [w, h, d] = [3, 3.5, 0.7] } = {}) {
  const W = w - 2 * F, H = h - F, k = clamp(Math.min(W / 1.3, H / 2.4), 0.6, 1), pairs = W > 2.9; // wide doorways get two leaves
  return { w, h, d, W, H, k, pairs, y: Math.min(1.5, H * 0.52), z: d / 2, lz: Math.min(0.14, d / 2 - 0.12) };
}
function padlock(m, node, k, iron, gold, s, z, open) { // pivot = where the straps cross; body hangs below. s = +1 front, -1 back
  const o = (p, r = [0, 0, 0]) => ({ in: node, p: [p[0] * k, p[1] * k, s * (z + p[2] * k)], r: [r[0], r[1] + (s < 0 ? Math.PI : 0), r[2]], s: k });
  const body = [[-0.4, -0.72, 0.2], [0.4, -0.72, 0.2], [0.47, -0.02, 0.16], [-0.47, -0.02, 0.16]];
  m.add(extrude(body, 0.3, { bevel: 0.085, steps: 4, bseg: 2 }), gold, o([0, 0, 0.17]));
  m.add(extrude([[-0.44, -0.075], [0.44, -0.075], [0.44, 0.075], [-0.44, 0.075]], 0.36, { bevel: 0.04, round: 0.06, bseg: 2 }), gold, { ...o([0, -0.12, 0.17]), tone: 0xffd9a0 });
  const y = open ? 0.13 : 0; m.add(tube([[-0.27, -0.1, 0], [-0.27, 0.18, 0], [-0.19, 0.39, 0], [0, 0.47, 0], [0.19, 0.39, 0], [0.27, 0.18, 0], [0.27, open ? 0.04 : -0.1, 0]], 0.082, 0.082, { seg: 8, rings: 12, up: V3(0, 0, 1) }), iron, o([0, y, 0.17], [0, 0, open ? 0.12 : 0]));
  // heart keyhole in a raised pale heart plate
  m.add(extrude(heartPts(0.6, 26), 0.05, { bevel: 0.014, bseg: 1 }), timber(), { ...o([0, -0.425, 0.325]), tone: C.cream });
  m.add(extrude(heartPts(0.31, 22), 0.03, { bevel: 0.006, bseg: 1 }), timber(), { ...o([0, -0.39, 0.35]), tone: C.navy });
  m.add(extrude([[-0.065, -0.17, 0.02], [0.065, -0.17, 0.02], [0.03, 0, 0], [-0.03, 0, 0]], 0.03, { bevel: 0.006, bseg: 1, steps: 2 }), timber(), { ...o([0, -0.42, 0.351]), tone: C.navy });
}
export default {
  id: 'locked_door', label: 'Locked Door', family: 'Contraptions', size: [3, 3.5, 0.7],
  build(opts = {}) {
    const q = plan(opts), { w, h, d, W, H, k, pairs, z, lz } = q, open = opts.state === 'open', m = new Model(), T = timber(), iron = M(IRON, { kind: 'metal', reflect: 0.3 }), gold = M(0xffc12a, { kind: 'metal', glow: 0.16 });
    const GOLD = 0xffc61f, ys = (n) => Array.from({ length: n + 1 }, (_, i) => i / n);
    // frame: flared posts carry a lintel with a gentle crown and shoulders
    const n = Math.max(6, Math.round(H / 0.5));
    for (const s of [-1, 1]) {
      m.add(beam(ys(n).map((v) => { const y = 0.04 + v * (H + 0.02), e = Math.exp(-((y / 0.5) ** 2)) + 0.7 * Math.exp(-(((H - y) / 0.4) ** 2)); const hw = 0.215 + 0.045 * e; return [s * (hw - 0.245), y, hw, z - 0.05 + 0.045 * e]; }), 0.07), T, { p: [s * (w / 2 - F / 2), 0, 0], tone: GOLD });
      m.add(beam([[0, 0, 0.285, z + 0.05], [0, 0.18, 0.28, z + 0.045], [0, 0.36, 0.265, z + 0.025]], 0.055, { steps: 1 }), iron, { p: [s * (w / 2 - F / 2 + 0.03), 0, 0] });
    }
    const L = Math.max(8, Math.round(w / 0.4)), cr = Math.min(0.1, w * 0.03);
    m.add(beam(ys(L).map((v) => { const x = (v - 0.5) * (w + 0.12), c = 1 - (2 * v - 1) ** 2, hh = (F - cr + cr * c) / 2; return [x, H + hh, hh, z + 0.03]; }), 0.08), T, { tone: tint(GOLD, 0.03) });
    for (const s of [-1, 1]) m.add(beam([[0, -0.01, 0.17, z + 0.06], [0, 0.22, 0.17, z + 0.06], [0, F - cr + 0.05, 0.17, z + 0.06]], 0.05, { steps: 1 }), iron, { p: [s * (w / 2 - F / 2), H, 0] });
    // medallion with a key: this is what you need
    medallion(m, 0, H + 0.25, z + 0.045, 0.27, { rim: C.woodDark, face: 0x7a4426 });
    for (const s of [1, -1]) { const o = (p) => ({ p: [p[0] * s, H + 0.25 + p[1], s * (z + 0.14)], r: [0, s < 0 ? Math.PI : 0, 0], tone: 0xffd84a });
      m.add(extrude(circlePts(0.088, 14), 0.05, { bevel: 0.015, bseg: 1, holes: [circlePts(0.035, 8).reverse()] }), T, o([-0.09, 0])); m.add(extrude([[-0.02, -0.025], [0.05, -0.025], [0.05, -0.09], [0.09, -0.09], [0.09, -0.025], [0.125, -0.025], [0.125, -0.09], [0.17, -0.09], [0.17, 0.025], [-0.02, 0.025]], 0.05, { bevel: 0.012, round: 0.012, steps: 1, bseg: 1 }), T, o([0, 0])); }
    // leaves: upright boards on iron barrel hinges, each leaf turns about its own side
    const PZ = z + 0.03, tones = [0xd98c4a, 0xe89f5c, 0xcc7f42, 0xe09653], lw = pairs ? W / 2 : W, nb = Math.max(1, Math.round((H - 0.4) / 2.2)), nr = Math.max(2, Math.round((H - 0.4) / 1.4)), rails = ys(nr).map((v) => 0.24 + v * (H - 0.46)), bands = ys(nb).map((v) => 0.24 + v * (H - 0.4));
    for (const s of pairs ? [1, -1] : [1]) {
      const D = m.node(s > 0 ? 'door' : 'door2', [-s * W / 2, 0, PZ], m.root, [0, open ? s * OPEN : 0, 0]), a = 0.004, b = lw - 0.004, th = 0.24;
      boards(m, D, { x0: s > 0 ? a : -b, x1: s > 0 ? b : -a, y0: 0.04, top: () => H + 0.01, z: lz - th / 2 - PZ, thick: th, pitch: 0.36, tones, seed: s + 5, arc: 1 });
      for (const y of bands) { hinge(m, D, iron, y, s, { zl: lz - PZ, len: Math.min(0.75, lw * 0.4), h: 0.18 }); }
      for (const y of rails) { m.add(rbox(lw - 0.16, 0.2, 0.06, 0.025, { seg: 1 }), T, { in: D, p: [s * lw / 2, y - 0.1, lz - th - PZ - 0.015], tone: 0x9a5a30 }); }
    }
    // anchors stay on the frame; straps cross from post to post behind the lock
    const up = Math.min(H - 0.28, q.y + 1.25), dn = Math.max(0.55, q.y - 1.0), ax = w / 2 - F / 2, zc = Math.min(lz + 0.09, z), zs = z + 0.02;
    for (const f of [1, -1]) for (const s of [-1, 1]) for (const y of [up, dn]) m.add(lathe([[0.17 * k, 0], [0.165 * k, 0.07, 0.04], [0, 0.11]], { seg: 11, fillet: 0.02, steps: 1 }).rotateX(Math.PI / 2 * f), iron, { p: [s * ax, y, f * (z + 0.02)], tone: 0xdfe6ff });
    if (!open) {
      const S = m.node('straps', [0, q.y, 0]);
      for (const f of [1, -1]) {
        for (const s of [-1, 1]) for (const [y, j] of [[up, 0], [dn, 1]]) { // four arms, each from its post to the middle
          const dy = y - q.y, len = Math.hypot(ax, dy), P = (v, o = 0) => { const e = v < 0.55 ? 1 - (v / 0.55) ** 2 * 0.4 : 0.6 * (1 - (v - 0.55) / 0.45) ** 2; return [s * ax * (1 - v), dy * (1 - v), f * (zc + (zs - zc) * e + (s * (j ? -1 : 1) > 0 ? 0.012 : 0) + o)]; };
          const X = V3(-s * ax, -dy, 0).normalize(), Z = V3(0, 0, f), g = beam([0, 0.25, 0.55, 0.75, 1].map((v) => [v * len, P(v)[2] * f, 0.04, 0.165 * k]), 0.03, { steps: 1 });
          m.add(g.applyMatrix4(new THREE.Matrix4().makeBasis(X, Z, X.clone().cross(Z)).setPosition(s * ax, dy, 0)), iron, { in: S });
          for (const b of spread(len - 1.0 * k, 0.42)) m.add(rivet(0.07), iron, { in: S, p: P(clamp((len / 2 - 0.2 * k + b.x) / len), 0.035), r: [0, f < 0 ? Math.PI : 0, 0], tone: 0xffffff });
        }
        m.add(lathe([[0.3 * k, 0], [0.3 * k, 0.05], [0.2 * k, 0.08], [0, 0.08]], { seg: 14, fillet: 0.025, steps: 1 }).rotateX(Math.PI / 2 * f), iron, { in: S, p: [0, 0, f * (zc + 0.02)], tone: 0xcfd8f4 });
      }
      const K = m.node('lock', [0, q.y + 0.12 * k, 0]); padlock(m, K, k * 1.2, iron, gold, 1, zc + 0.03); padlock(m, K, k * 1.2, iron, gold, -1, zc + 0.03);
    } else { // sprung open and dropped at the foot of the right post
      const K = m.node('lock', [pairs ? W / 2 - 1 : w / 2 - 0.1, 0.72 * k * 1.17 + 0.06, z + 0.36], m.root, [-0.3, -0.25, 0]); padlock(m, K, k * 1.2, iron, gold, 1, -0.17 * k, true);
    }
    return m.done();
  },
  animate(g, t, { state } = {}) { // now and then the lock gives a little rattle
    const K = g.getObjectByName('lock'); if (!K || state === 'open') return; const u = t % 3, e = u < 0.9 ? Math.sin(u / 0.9 * Math.PI) : 0; K.rotation.z = Math.sin(u * 24) * 0.09 * e;
  },
  variants: [{ label: 'Open', opts: { state: 'open' } }, { label: 'Small', opts: { size: [1.9, 2.6, 0.6] } }, { label: 'Wide, two leaves', opts: { size: [6, 3.5, 0.7] } }, { label: 'Tall', opts: { size: [3, 6.5, 0.7] } }, { label: 'Wide, open', opts: { size: [6, 3.5, 0.7], state: 'open' } }],
  hitbox: (opts = {}) => {
    const q = plan(opts), { w, d, W, H, pairs, z, lz } = q, o = [...[-1, 1].map((s) => ({ type: 'box', size: [F, H, d], pos: [s * (w / 2 - F / 2), 0, 0] })), { type: 'box', size: [w, F, d], pos: [0, H, 0] }];
    if (opts.state !== 'open') return [...o, { type: 'box', size: [W, H, Math.min(0.5, d)], pos: [0, 0, 0], note: 'the locked door' }];
    const lw = pairs ? W / 2 : W, c = Math.cos(OPEN), n = Math.sin(OPEN), dz = lz - 0.12 - z - 0.03;
    for (const s of pairs ? [1, -1] : [1]) o.push({ type: 'box', size: [lw, H, 0.26], pos: [s * (-W / 2 + c * lw / 2 + n * dz), 0, z + 0.03 - n * lw / 2 + c * dz], rot: [0, s * OPEN, 0], note: 'open leaf' });
    const k = q.k * 1.2; o.push({ type: 'box', size: [0.95 * k, 0.85 * k, 0.5 * k], pos: [pairs ? W / 2 - 1 : w / 2 - 0.1, 0, z + 0.36], rot: [0, -0.25, 0], note: 'the dropped padlock' });
    return o;
  },
  notes: 'A heavy golden frame around a plank door, barred by two iron straps that cross under one big padlock with a heart keyhole. The key on the lintel shows what you need. With a key the padlock springs open and drops, the straps go, and the door swings towards you on its hinges. It can be any size: boards and rivets repeat, the padlock keeps its size, and wide doorways get two leaves.',
};
