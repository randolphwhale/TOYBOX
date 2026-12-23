// COUNTER box: a bead arch. Every pulse sends one bead over the top to the other side, where it glows; all across = the nose lights.
// Nodes: bead0.. (bead0 goes first). Each is placed on the arch by animate(). Sockets: in0 = count, in1 = reset. Lamps as in _logicmore.js.
// opts: target (beads, 1 to 5 shown; a bigger target shares its count between 5 beads), count (may be eased, 1.5 = second bead on the top),
//       a / b = count and reset sockets lit, invert.
import { Model, TAU, clamp, lathe, tube, extrude, starPts } from '../worldkit.js';
import { logicBase, logicHitbox, LAMP, LIDS, paint, TRIM } from './_logic.js';
import { finish, lit, lamps, stage } from './_logicmore.js';

const BOX = { lid: LIDS.counter, w: 1.3, d: 1.1, inputs: 2, outputs: 1, stage: false, inColors: [undefined, 0xff5a4a], outColors: [TRIM] };
const RX = 0.45, RY = 0.56, BASE = 0.07, PAD = 0.03;
const goal = (o) => Math.max(1, Math.round(o.target ?? 3)), shown = (o) => Math.min(5, goal(o));
const gapOf = (n) => Math.min(0.235, 0.76 / n);
// the arch, measured along its length: s in metres from the left foot
const ARC = (() => { const P = [[-RX, 0, 0]]; for (let i = 1; i <= 80; i++) { const a = i / 80 * Math.PI, x = -Math.cos(a) * RX, y = Math.pow(Math.sin(a), 0.86) * RY, q = P[i - 1]; P.push([x, i === 80 ? 0 : y, q[2] + Math.hypot(x - q[0], y - q[1])]); } return P; })();
const LEN = ARC[80][2];
function at(s) { s = clamp(s, 0, LEN); let i = 1; while (i < 80 && ARC[i][2] < s) i++; const a = ARC[i - 1], b = ARC[i], k = (s - a[2]) / (b[2] - a[2]); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, Math.atan2(b[1] - a[1], b[0] - a[0])]; }
// pushed up, teeters on the top, drops and bounces once
const hop = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k < 0.42 ? 0.5 * (1 - (1 - k / 0.42) ** 2) : k < 0.76 ? 0.5 + 0.5 * ((k - 0.42) / 0.34) ** 2 : 1 - 0.035 * Math.sin((k - 0.76) / 0.24 * Math.PI));
function state(t, o) {
  const N = goal(o);
  if (o.count != null) { const c = clamp(o.count, 0, N); return { c, a: !!o.a, b: !!o.b, full: c >= N - 1e-3 }; }
  const n = shown(o), beat = 0.95, q = ((t % (n * beat + 2.6)) + n * beat + 2.6) % (n * beat + 2.6), i = Math.floor(q / beat);
  if (q < n * beat) return { c: (i + clamp((q - i * beat) / 0.7)) * N / n, a: q - i * beat < 0.35, b: false, full: false };
  const r = q - n * beat; return { c: N * (1 - clamp((r - 1.5) / 0.6)), a: false, b: r > 1.4 && r < 1.8, full: r < 1.5, back: r > 1.5 };
}
export default {
  id: 'logic_counter', label: 'Counter', family: 'Logic', size: [1.4, 0.6, 1.3],
  build(o = {}) {
    const n = shown(o), gap = gapOf(n), r = Math.min(0.16, gap * 0.72), m = new Model(), P = paint(), B = logicBase(m, { ...BOX, ...o, inputs: 2 }), y0 = B.top + BASE; stage(m, 1.16, 0.68, 0x2c9a3c);
    m.add(tube(Array.from({ length: 13 }, (_, i) => { const p = at(LEN * i / 12); return [p[0], y0 + p[1], B.cz]; }), 0.046, 0.046, { seg: 7, rings: 20 }), P, { tone: 0xfff6e2 });
    // the start is a round foot, the finish a star
    m.add(lathe([[0.17, -0.005], [0.17, 0.05], [0.08, 0.075], [0.07, 0.1], [0, 0.1]], { seg: 14, fillet: 0.025, steps: 1 }), P, { p: [-RX, B.top, B.cz], tone: 0xff4d6d });
    m.add(extrude(starPts(0.225, 0.135), 0.065, { bevel: 0.025, bseg: 1, round: 0.035, steps: 2 }), P, { p: [RX, B.top + 0.03, B.cz], r: [-TAU / 4, 0, 0], tone: 0xff4d6d });
    m.add(lathe([[0.1, 0.03], [0.07, 0.1], [0, 0.1]], { seg: 10, fillet: 0.02, steps: 1 }), P, { p: [RX, B.top, B.cz], tone: 0xff4d6d });
    for (let i = 0; i < n; i++) {
      const b = m.node('bead' + i, [0, y0 + 0.2, B.cz]), h = gap * 0.485;
      m.add(lathe([[0.045, -h], [r * 0.66, -h], [r * 0.9, -h * 0.55], [r, 0], [r * 0.9, h * 0.55], [r * 0.66, h], [0.045, h]], { seg: 13, fillet: gap * 0.12, steps: 1, cos: -0.2 }), LAMP.off(), { in: b, ao: false });
    }
    return finish(m);
  },
  animate(g, t, o = {}) {
    const n = shown(o), N = goal(o), gap = gapOf(n), s = state(t, o); lamps(g, [s.a, s.b], [s.full !== !!o.invert]);
    for (let i = 0; i < n; i++) {
      const k = clamp(s.c * n / N - i), L = PAD + (n - 0.5 - i) * gap, R = LEN - PAD - (i + 0.5) * gap, e = s.back ? k * k * (3 - 2 * k) : hop(k), p = at(L + (R - L) * e), b = g.getObjectByName('bead' + i);
      b.position.set(p[0], 0.45 + BASE + p[1], -0.06); b.rotation.z = p[2] - TAU / 4; lit(g, 'bead' + i, k > 0.76);
    }
  },
  variants: [
    { label: 'Nothing counted', opts: { count: 0 } }, { label: 'One of three', opts: { count: 1, a: true } }, { label: 'A bead on its way', opts: { count: 1.44, a: true } }, { label: 'Two of three', opts: { count: 2 } },
    { label: 'Full, output lit', opts: { count: 3 } }, { label: 'Target five, three counted', opts: { target: 5, count: 3 } }, { label: 'Target one, waiting', opts: { target: 1, count: 0 } }, { label: 'Inverted, nothing counted', opts: { count: 0, invert: true } },
  ],
  hitbox: () => logicHitbox({ ...BOX, symbol: [1.22, 0.75, 0.32] }),
  notes: 'A bead arch. Each pulse pushes one bead over the top, and it glows when it lands. When every bead is across, the nose lights. The red socket at the back is reset and sends them all home. Up to five beads are shown. The box and arch are solid.',
};
