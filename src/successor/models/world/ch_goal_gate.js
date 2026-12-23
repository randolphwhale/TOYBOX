// Course Goal. One idea: the finish has a bell so big that the arch has to hump up over it. Cross the line and it rings, and the two
// horns on the posts fire confetti.
//
// Nodes: `bell` (swings on z) with `clapper` in it, `horn0` / `horn1` (recoil), `streamers0/1`, `confetti0..3` (shown while celebrating).
import { Model, THREE, M, TAU, V3, rbox, lathe, loft, extrude, tube, starPts, roundPath, clamp, sstep, rng } from '../worldkit.js';
import { enamel, brass, RASP, CREAM, NAVY, sec, sweep, walk, tile, both, winder, spring, hand, floorLine, flat, soup } from './_stopwatch.js';

const BY = 4.4, HC = 4.72, HR = 1.5; // height of the beam; centre and radius of the hump
const halfOf = (o) => clamp(o.width ?? 6, 2, 24) / 2, fit = (H) => Math.min(1, (H - 0.3) / 1.9);
const PAPER = [0xff4f86, 0xffd23c, 0x5fd4ff, 0x7be36a, 0xfff6e0, 0xa77bff];

function beamPath(H, k) { // straight, up round the bell, straight; the inner corners are eased
  const r = HR * k, cy = BY + (HC - BY) * k, a0 = Math.asin((BY - cy) / r), p = [[-H, BY]], N = 14; for (let i = 0; i <= N; i++) { const a = Math.PI - a0 - i / N * (Math.PI - 2 * a0); p.push([Math.cos(a) * r, cy + Math.sin(a) * r, i % N ? 0 : 0.2]); } p.push([H, BY]);
  return roundPath(p.map((q) => [q[0], q[1], q[2] ?? 0]), 0, 4, false);
}
const tiltOf = (H) => (H > 2.6 ? 0.4 : -0.35); // horns lean in over the runner; out on a narrow gate, clear of the hump

function celebrate(m, H) {
  const paper = M(0xffffff, { side: THREE.DoubleSide, kind: 'glow' }), R = rng(5), E = enamel();
  for (let c = 0; c < 4; c++) { const n = m.node('confetti' + c); for (let i = 0; i < 16; i++) { const w = 0.1 + R() * 0.05, h = 0.07 + R() * 0.03, a = R() * TAU, d = 0.35 + R() * 1.1; m.add(soup([-w, -h, 0, w, -h, 0, w * 1.1, h, 0.03, -w, -h, 0, w * 1.1, h, 0.03, -w * 0.9, h, 0.03], 0.2), paper, { in: n, tone: PAPER[(i + c) % 6], shadow: false, p: [Math.cos(a) * d, (R() - 0.5) * 1.7, Math.sin(a) * d * 0.7], r: [R() * 6, R() * 6, R() * 6], ao: false }); } }
}

const piece = {
  id: 'ch_goal_gate', label: 'Course Goal', family: 'Racing', size: [7, 7.3, 1.1],
  build(opts = {}) {
    const m = new Model(), E = enamel(), B = brass(), H = halfOf(opts), k = fit(H), LO = { seg: 1 }, path = beamPath(H, k), top = BY + (HC - BY + HR) * k;
    for (const s of [-1, 1]) { const x = s * H;
      m.add(rbox(0.98, 0.32, 1.04, 0.1, LO), E, { p: [x, 0, 0], tone: NAVY }); m.add(rbox(0.84, 0.18, 0.9, 0.06, LO), B, { p: [x, 0.3, 0] });
      m.add(loft([[0.44, 0.35, 0.38, 0, 6], [1.0, 0.345, 0.375, 0, 6], [2.4, 0.3, 0.33, 0, 6], [3.9, 0.29, 0.32, 0, 6]], { seg: 16, rings: 3, capA: false, capB: false }), E, { p: [x, 0, 0], tone: CREAM });
      m.add(rbox(0.74, 0.16, 0.8, 0.06, LO), B, { p: [x, 3.86, 0] }); m.add(rbox(0.86, 0.72, 0.92, 0.12, LO), E, { p: [x, 3.99, 0], tone: NAVY }); m.add(rbox(0.7, 0.12, 0.76, 0.05, LO), B, { p: [x, 4.68, 0] });
      both((f, ry) => { // raspberry inlay with a clock hand pointing up the post, and a star on the cap
        const o = { p: [x, 2.1, f * 0.337], r: [-0.02 * 1, ry, 0], order: 'YXZ' }; m.add(extrude([[-0.19, -1.35], [0.19, -1.35], [0.155, 1.5], [-0.155, 1.5]], 0.07, { bevel: 0.025, round: 0.12, steps: 2, bseg: 1 }), E, { ...o, tone: RASP });
        m.add(hand(1.3, 0.3, 0.06), B, { ...o, p: [x, 1.75, f * 0.375] }); m.add(lathe([[0.1, 0], [0.1, 0.05, 0.02], [0, 0.06]], { seg: 10, steps: 1 }).rotateX(Math.PI / 2), E, { ...o, p: [x, 1.75, f * 0.39], tone: CREAM });
        m.add(extrude(starPts(0.24, 0.13), 0.08, { bevel: 0.03, round: 0.03, steps: 1, bseg: 1 }), B, { p: [x, 4.34, f * 0.475], r: [0, ry, 0] });
      });
    }
    // the humped beam: raspberry with two rows of cream checks, brass bead below
    m.add(sweep(path, sec(0.27, 0.32, 0.09)), E, { tone: RASP }); const w = walk(path), n = Math.round((w.length - 0.9) / 0.34), c = (w.length - 0.9) / n;
    for (let i = 0; i < n; i++) { const [x, y, a] = w.at(0.45 + (i + 0.5) * c); for (const q of [1, -1]) if ((i + (q > 0 ? 1 : 0)) % 2) both((f, ry) => m.add(tile(c * 0.98, 0.2, 0.02, 0.012), E, { tone: CREAM, p: [x - Math.sin(a) * q * 0.1, y + Math.cos(a) * q * 0.1, f * 0.318], r: [0, ry, f * a] })); }
    // keystone and winder on the crown of the hump
    m.add(extrude([[-0.2, -0.36], [0.2, -0.36], [0.34, 0.36], [-0.34, 0.36]], 0.86, { bevel: 0.06, round: 0.06, steps: 2, bseg: 1 }), E, { tone: NAVY, p: [0, top + 0.02, 0], s: [k, k, 1] }); both((f, ry) => m.add(extrude(starPts(0.22, 0.12), 0.08, { bevel: 0.03, round: 0.03, steps: 1, bseg: 1 }), B, { p: [0, top + 0.03 * k, f * 0.44], r: [0, ry, 0], s: [k, k, 1] }));
    m.add(lathe([[0.24, 0], [0.13, 0.08, 0.03], [0.13, 0.2]], { seg: 14, steps: 2 }), B, { p: [0, top + 0.36 * k, 0], s: k }); m.add(winder(0.29, 0.27, 12), B, { p: [0, top + 0.5 * k, 0], s: k }); m.add(lathe([[0.25, 0], [0.22, 0.08, 0.06], [0, 0.11]], { seg: 16, steps: 2 }), E, { p: [0, top + 0.755 * k, 0], s: k, tone: RASP });
    // the bell
    const by = top - 0.24 * k; m.add(rbox(0.36, 0.2, 0.5, 0.06, LO), B, { p: [0, by - 0.12 * k, 0], s: k });
    const bell = m.node('bell', [0, by - 0.1 * k, 0]), cl = m.node('clapper', [0, -0.45 * k, 0], bell), I = { in: bell, s: k };
    m.add(lathe([[0.78, -1.42], [0.88, -1.42, 0.05], [0.84, -1.24, 0.06], [0.6, -0.85, 0.2], [0.53, -0.4, 0.2], [0.34, -0.16, 0.14], [0, -0.13]], { seg: 24, steps: 2 }), B, I); m.add(lathe([[0.2, -0.3], [0.45, -0.5, 0.1], [0.52, -0.9, 0.2], [0.78, -1.42]], { seg: 20, steps: 1 }), E, { ...I, tone: 0xb8651c });
    m.add(lathe([[0.665, -1.0], [0.72, -1.02, 0.02], [0.62, -0.84, 0.02], [0.57, -0.84]], { seg: 28, steps: 1 }), E, { ...I, tone: RASP }); m.add(lathe([[0.16, -0.16], [0.16, 0.04, 0.05], [0, 0.05]], { seg: 12, steps: 2 }), E, { ...I, tone: NAVY });
    m.add(tube([[0, 0, 0], [0, -0.95, 0]], 0.05, 0.05, { seg: 6, rings: 1 }), E, { in: cl, s: k, tone: NAVY, ao: false }); m.add(lathe([[0, -1.18], [0.17, -1.12, 0.1], [0.15, -0.93, 0.08], [0, -0.88]], { seg: 12, steps: 2 }), E, { in: cl, s: k, tone: RASP, ao: false });
    // confetti horns on springs
    const th = tiltOf(H); [-1, 1].forEach((s, i) => { const h = m.node('horn' + i, [s * H, 4.78, 0], null, [0, 0, s * th]);
      m.add(spring(0.17, 0.3, 2, 0.045), E, { in: h, tone: CREAM });
      m.add(lathe([[0, 0.24], [0.2, 0.26, 0.05], [0.2, 0.4, 0.05], [0.13, 0.44, 0.03], [0.17, 0.85, 0.2], [0.3, 1.18, 0.15], [0.5, 1.36, 0.03]], { seg: 18, steps: 1 }), E, { in: h, tone: RASP });
      m.add(lathe([[0.5, 1.33], [0.545, 1.37, 0.03], [0.5, 1.42, 0.03], [0.46, 1.36]], { seg: 18, steps: 1 }), B, { in: h }); m.add(lathe([[0.48, 1.38], [0.26, 1.17, 0.15], [0.12, 0.8]], { seg: 18, steps: 1 }), E, { in: h, tone: CREAM }); m.add(lathe([[0.15, 0.58], [0.2, 0.6, 0.02], [0.2, 0.68, 0.02], [0.15, 0.7]], { seg: 12, steps: 1 }), B, { in: h });
    });
    if (opts.state === 'cleared') { celebrate(m, H);
      [-1, 1].forEach((s, i) => { const n = m.node('streamers' + i, [0, 1.15, 0], m.root.getObjectByName('horn' + i)); [[RASP, 0.5, 1.1, 0], [0xffd23c, -0.35, 1.35, 1], [0x5fd4ff, 0.1, 1.6, 2]].forEach(([c, lean, len, ph]) => m.add(tube(Array.from({ length: 19 }, (_, j) => { const q = j / 18; return V3(-s * 0 + lean * q * q * 1.2 + Math.cos(q * 14 + ph) * 0.12 * Math.min(1, q * 3), q * len, Math.sin(q * 14 + ph) * 0.12 * Math.min(1, q * 3)); }), 0.05, 0.012, { seg: 4, rings: 20, up: V3(0, 0, 1) }), E, { in: n, tone: c, ao: false })); }); }
    floorLine(m, H * 2 - 1, 0.86, 0.36, (x, y, p, i) => m.add(flat([[-p / 2, 0], [p / 2, 0], [p / 2, 0.36], [-p / 2, 0.36]]), E, { p: [x, y, i % 2 ? 0 : 0.36], r: [-Math.PI / 2, 0, 0], tone: RASP }));
    const g = m.done(); piece.animate(g, 0.6, opts); return g;
  },
  animate(group, t, opts = {}) {
    const N = (n) => group.getObjectByName(n), H = halfOf(opts), th = tiltOf(H), on = opts.state === 'cleared', b = N('bell'); if (!b) return;
    const w = on ? TAU / 1.25 : TAU / 4, a = on ? 0.2 : 0.025; b.rotation.z = Math.sin(t * w) * a; N('clapper').rotation.z = -Math.sin(t * w - 0.9) * a * 1.5;
    for (let i = 0; i < 2; i++) { const s = i ? 1 : -1, u = ((t / 2.5 + i * 0.5) % 1) * 2.5, kick = on ? Math.exp(-u * 5) * Math.sin(Math.min(u * 14, Math.PI * 3)) : 0, h = N('horn' + i); if (!h) continue;
      h.scale.set(1 + kick * 0.12, 1 - kick * 0.22, 1 + kick * 0.12); h.rotation.z = s * (th + (on ? kick * 0.08 : Math.sin(t * TAU / 4 + i) * 0.012)); if (!on) continue;
      const st = N('streamers' + i), q = sstep(0, 0.25, u) * (1 - sstep(2.2, 2.5, u)); if (st) { st.scale.setScalar(Math.max(0.001, q)); st.rotation.z = Math.sin(t * TAU / 2.5) * 0.06; }
      for (let c = 0; c < 2; c++) { const n = N('confetti' + (i * 2 + c)); if (!n) continue; const v = Math.max(0, u - c * 0.12) / 2.35, out = 1 - Math.exp(-v * 7), lx = -Math.sin(th) * s, ly = Math.cos(th), reach = 1.25 + out * (1.5 + c * 0.5); n.position.set(s * H + lx * reach, 4.78 + ly * reach - v * v * 4.4, 0); n.scale.setScalar(Math.max(0.001, out * (1 - sstep(0.88, 1, v)))); n.rotation.y = v * 2.4 * (c ? 1 : -1); }
    }
  },
  variants: [{ label: 'Waiting', opts: {} }, { label: 'Cleared!', opts: { state: 'cleared' } }, { label: 'Wide, 10 m', opts: { width: 10 } }, { label: 'Narrow, 3 m', opts: { width: 3 } }],
  hitbox: (opts = {}) => { const H = halfOf(opts), k = fit(H), r = HR * k, top = BY + (HC - BY + HR) * k, i = r - 0.27, o = [];
    for (const s of [-1, 1]) o.push({ type: 'box', size: [0.94, 0.48, 1], pos: [s * H, 0, 0], note: 'foot' }, { type: 'box', size: [0.72, 4.72, 0.78], pos: [s * H, 0, 0], note: 'post' }, { type: 'box', size: [Math.max(0.1, H - i), 0.54, 0.66], pos: [s * (H + i) / 2, BY - 0.27, 0], note: 'beam' }, { type: 'box', size: [0.62, 1.45, 0.62], pos: [s * H, 4.75, 0], rot: [0, 0, s * tiltOf(H)], note: 'horn' });
    o.push({ type: 'box', size: [r * 2.16, (top - BY) * 0.62 + 0.27, 0.66], pos: [0, BY - 0.27, 0], note: 'bell and hump' }, { type: 'box', size: [r * 1.35, (top - BY) * 0.38 + 0.27, 0.66], pos: [0, BY + (top - BY) * 0.62, 0], note: 'hump top' }, { type: 'cylinder', size: [0.86 * k, 0.35 * k], pos: [0, top - 1.76 * k, 0], note: 'bell rim' }, { type: 'cylinder', size: [0.29 * k, 0.6 * k], pos: [0, top + 0.27, 0], note: 'winder' }); return o; },
  notes: 'The grandest gate of the course: the arch humps up over one huge brass bell, and a confetti horn sits on a spring on each post. Cross the line and the bell swings and rings while the horns kick back and fire streamers and confetti. The posts, arch, bell and horns are solid, the way through is clear.',
};
export default piece;
