// Swing rope: a grand two-post swing with a yoke beam, iron ring and swivel, and a fat striped grip over a round seat. See dev/models/BRIEF.md.
// The 'rope' node pivots at the old pivot, L + 1.8 m up, and swings about X (towards +Z and -Z). The grip ends at L.
import { Model, mats, M, C, V3, TAU, clamp, mix, tube, loft, lathe, ring, rbox, warp, lump } from '../worldkit.js';
import { ROPE, RAD, laidRope, laidShade, whipping } from './_climbrope.js';

const PINK = 0xff86b8, R = 0.095, BLUE = 0x55b4ff, CORAL = 0xff5a4e;
const dims = ({ length = 5 } = {}) => { const L = clamp(length, 2, 10); return { L, H: L + 1.8 }; };
const post = (y, H) => { const t = clamp(y / H); return { x: mix(1.66, 1.33, t), rx: mix(0.27, 0.165, t) + 0.05 * (1 - t) ** 6, rz: mix(0.36, 0.19, t) + 0.1 * (1 - t) ** 6 }; };
const beamY = (x, H) => H + 0.4 - 0.05 * x * x;

function frame(m, H, wood, metal, cloth) {
  for (const s of [-1, 1]) {
    // sled foot, running along the swing
    m.add(tube([[s * 1.66, 0.13, -0.52], [s * 1.66, 0.17, -0.3], [s * 1.66, 0.18, 0], [s * 1.66, 0.17, 0.3], [s * 1.66, 0.13, 0.52]], (v) => 0.33 - 0.06 * Math.abs(v * 2 - 1) ** 3, (v) => 0.18 - 0.05 * Math.abs(v * 2 - 1) ** 3, { seg: 12, rings: 8, square: 4 }), wood, { tone: C.woodLight });
    const leg = (a, b, tone, g = 0, rings = 3, mat = cloth) => m.add(loft(Array.from({ length: 5 }, (_, i) => { const y = mix(a, b, i / 4), p = post(y, H); return [y, p.rx + g, p.rz + g, 0, 4, s * p.x]; }), { seg: 14, rings, capA: g > 0, capB: g > 0 }), mat, { tone });
    const d = Math.min(2.1, H * 0.31);
    leg(0.2, d, BLUE); leg(d, H + 0.32, 0xf0ae62, 0, 3, wood); leg(d - 0.07, d + 0.07, C.cream, 0.028, 3);
    // gold collar under the beam
    leg(H - 0.12, H + 0.06, C.gold, 0.035, 3, metal);
  }
  // yoke beam: fattest in the middle, painted tips
  const X = [-1.86, -1.4, -0.7, 0, 0.7, 1.4, 1.86], w = (v) => 0.18 + 0.1 * Math.sin(v * Math.PI);
  m.add(tube(X.map((x) => [x, beamY(x, H), 0]), w, w, { seg: 14, rings: 12, up: V3(0, 1, 0), square: 2.6 }), wood, { tone: 0xf0ae62 });
  for (const s of [-1, 1]) m.add(lathe([[0, -0.16], [0.24, -0.16], [0.28, -0.05, 0.05], [0.24, 0.09, 0.06], [0, 0.14]], { seg: 16, steps: 1 }), cloth, { p: [s * 1.8, beamY(1.84, H), 0], r: [0, 0, -s * (Math.PI / 2 + 0.18)], tone: BLUE });
  // two iron straps and the hanger between them
  const strap = (x, w) => m.add(tube(Array.from({ length: 8 }, (_, i) => { const a = i / 8 * TAU; return V3(x, beamY(x, H) + Math.sin(a) * 0.29, Math.cos(a) * 0.29); }), w, 0.035, { closed: true, seg: 8, rings: 16, up: V3(0, 0, 1), square: 4 }), metal, { tone: C.gold });
  strap(0, 0.15);
  m.add(ring(0, 0.12, 0.12, 0.04, 0.04, { seg: 7, rings: 16, n: 8 }), metal, { p: [0, H + 0.04, 0], r: [0, 0, Math.PI / 2], tone: C.steel });
  // somebody left a scarf round the post
  const y = Math.min(2.75, H * 0.42), p = post(y, H);
  m.add(loft([[-0.12, 0, 0], [-0.1, 0.05, 0.05], [0, 0.085, 0.085], [0.1, 0.05, 0.05], [0.12, 0, 0]].map(([dy, a, b]) => [y + dy, p.rx + a, p.rz + b, 0, 3, p.x]), { seg: 14, rings: 6 }), cloth, { tone: PINK });
}

function swing(m, n, L, wood, metal, cloth) {
  const put = (g, mat, tone, o = {}) => m.add(g, mat, { in: n, tone, ao: false, ...o });
  // ring, swivel barrel, thimble
  put(ring(0, 0.12, 0.12, 0.04, 0.04, { seg: 7, rings: 16, n: 8 }), metal, C.steel, { p: [0, -0.1, 0], r: [Math.PI / 2, 0, 0] });
  put(lathe([[0, -0.5], [0.13, -0.5], [0.15, -0.36, 0.05], [0.09, -0.3, 0.02], [0.09, -0.26, 0.02], [0.13, -0.22], [0.06, -0.16], [0, -0.16]], { seg: 12, fillet: 0.03, steps: 1 }), metal, C.gold);
  put(laidRope(-0.46, -L + 0.8, R), cloth, ROPE, { shade: laidShade(R) });
  put(whipping(-0.62, R * 1.12, 3, 0.035), cloth, BLUE);
  // fat grip: five plump stripes
  const y0 = -L + 0.02, h = 0.95, K = 5;
  for (let i = 0; i < K; i++) { const c = y0 + (i + 0.5) * h / K, q = 0.29 - 0.06 * Math.abs((i - 1.5) / 2) ** 2, e = h / K / 2; put(loft([[c - e, q - 0.035, q - 0.035], [c - e * 0.55, q, q], [c + e * 0.55, q, q], [c + e, q - 0.035, q - 0.035]], { seg: 14, rings: 4 }), cloth, i % 2 ? C.cream : CORAL); }
  put(whipping(y0 + h + 0.05, R * 1.15, 2, 0.04), cloth, BLUE);
  // round seat with a painted rim, held by a fat button
  put(lathe([[0, -0.07], [0.43, -0.07], [0.43, 0.07], [0, 0.08]], { seg: 22, fillet: 0.03, steps: 1 }), wood, C.woodLight, { p: [0, -L - 0.06, 0] });
  put(lathe([[0.4, 0], [0.4, -0.1], [0.53, -0.1], [0.53, 0.1], [0.4, 0.1], [0.4, 0]], { seg: 22, fillet: 0.06, steps: 1 }), cloth, BLUE, { p: [0, -L - 0.06, 0] });
  put(lathe([[0, -0.15], [0.12, -0.14, 0.05], [0.15, 0]], { seg: 12, steps: 2 }), metal, C.gold, { p: [0, -L - 0.12, 0] });
}

export default {
  id: 'swing_rope', label: 'Swing Rope', family: 'Climbing', size: [3.8, 7, 1],
  build(opts = {}) {
    const { L, H } = dims(opts), m = new Model(), wood = mats.wood(0xffffff), metal = M(0xffffff, { kind: 'metal' }), cloth = mats.cloth(0xffffff);
    frame(m, H, wood, metal, cloth); swing(m, m.node('rope', [0, H, 0]), L, wood, metal, cloth);
    const y = Math.min(2.75, H * 0.42), p = post(y, H), s = m.node('scarf', [p.x - 0.06, y - 0.02, p.rz + 0.07]);
    m.add(lump(0.12, { amp: 0.05, detail: 1 }), cloth, { in: s, tone: PINK });
    for (const [x, l, k] of [[-0.09, 0.62, 0.22], [0.09, 0.82, -0.12]]) { const tail = (a, b, tone) => m.add(tube([0, 1, 2, 3].map((i) => { const v = mix(a, b, i / 3); return [x + k * -0.5 * v, -v * l, 0.05 + 0.05 * Math.sin(v * 5)]; }), 0.11, 0.03, { seg: 8, rings: 3, up: V3(0, 0, 1), square: 3 }), cloth, { in: s, tone }); tail(0, 0.62, PINK); tail(0.62, 0.8, C.cream); tail(0.8, 1, PINK); }
    return m.done();
  },
  // builds from the idle sway to a big swing and settles again, at the old pendulum rate
  animate(group, t, { length = 5, idle = 15 } = {}) {
    const T = TAU * Math.sqrt(clamp(length, 2, 10) / 30), e = 0.5 - 0.5 * Math.cos(t / T / 6 * TAU);
    group.getObjectByName('rope').rotation.x = -mix(idle, 62, e) * RAD * Math.sin(t / T * TAU);
    const s = group.getObjectByName('scarf'); s.rotation.x = -0.12 - 0.1 * Math.sin(t / T * TAU); s.rotation.z = 0.06 * Math.sin(t / T * TAU * 2);
  },
  variants: [{ label: 'Standard', opts: {} }, { label: 'Shortest', opts: { length: 2 } }, { label: 'Longest', opts: { length: 10 } }],
  hitbox: (opts = {}) => { const { L, H } = dims(opts); return [
    ...[-1, 1].flatMap((s) => [{ type: 'box', size: [0.5, 0.34, 1.12], pos: [s * 1.66, 0, 0], note: 'foot' }, { type: 'box', size: [0.5, H - 0.1, 0.6], pos: [s * 1.65, 0.3, 0], rot: [0, 0, s * 0.047], note: 'post' }]),
    { type: 'box', size: [3.8, 0.48, 0.5], pos: [0, H + 0.14, 0], note: 'beam' },
    { type: 'cylinder', size: [0.45, L * 0.7], pos: [0, H - L, 0], sensor: true, node: 'rope', note: 'grab zone, moves with the rope' }]; },
  notes: 'A grand swing: two leaning timbers with blue dipped legs, a yoke beam, and a rope on an iron ring and swivel that ends in a fat striped grip over a round seat. Somebody left a scarf tied round one post. '
    + 'Only the rope swings, forwards and back. The posts, feet and beam are solid; the rope is only a grab zone, so you can walk under and swing through.',
};
