import { Model, TAU, clamp, sstep, lathe, ring, extrude, circlePts, M } from '../worldkit.js';
// Second round, plain: a pinball bumper. A flared foot, one fat rubber ring at body height, a wide cap with its points on it.
// Moving nodes: 'body' (squash), 'ring' (bulges), 'cap' (hops a beat later; its button swaps to 'lit' in a bump).
import { shine, WHITE, BLUE, YELLOW } from './_plain.js';
import { digits } from './_p_gates.js';
const PINK = 0xff4d9a, CAP = 0.76;
const button = (lit) => (lit ? M(0xfff27a, { kind: 'glow' }) : shine(WHITE));
function pose(g, t, opts = {}) {
  const n = (q) => g.getObjectByName(q), hit = opts.state === 'hit', s = hit ? ((t % 1.8) + 1.8) % 1.8 : 99, spring = (q) => (q < 0 ? 0 : Math.exp(-q * 4.5) * Math.cos(q * 17));
  const a = hit ? 0.34 * sstep(0, 0.05, s) * spring(s) : 0.015 * Math.sin(t * TAU / 2), b = hit ? 0.3 * spring(s - 0.07) * sstep(0.07, 0.12, s) : 0;
  n('body').scale.set(1 + a * 0.12, 1 - a * 0.7, 1 + a * 0.12); n('ring').scale.set(1 + a * 0.2, 1 + a * 0.7, 1 + a * 0.2); n('cap').position.y = CAP + b * 0.22;
  const mesh = n('button').children[0]; mesh.material = button(hit && s < 0.6 && Math.floor(s * 10) % 2 === 0);
}
export default {
  id: 'md_bumper_scorer', label: 'Bumper Scorer', family: 'Mode kit', size: [2.2, 1.3, 2.2],
  build(opts = {}) {
    const m = new Model(), col = opts.color ?? PINK, points = Math.round(clamp(opts.points ?? 10, 0, 500));
    m.add(lathe([[0.98, 0], [0.98, 0.1], [0.74, 0.24], [0, 0.24]], { seg: 16, fillet: 0.05, steps: 1, cos: 0.2 }), shine(BLUE));
    const b = m.node('body', [0, 0.2, 0]), r = m.node('ring', [0, 0.27, 0], b), c = m.node('cap', [0, CAP, 0], b);
    m.add(lathe([[0.74, 0], [0.7, 0.3], [0.7, 0.9]], { seg: 16, fillet: 0 }), shine(WHITE), { in: b, ao: false, shade: 0.94 });
    m.add(ring(0, 0.84, 0.84, 0.19, 0.17, { seg: 6, rings: 16 }), shine(YELLOW), { in: r, ao: false });
    m.add(lathe([[0.6, -0.16], [0.94, -0.14], [1.04, 0], [0.96, 0.14], [0.72, 0.25], [0, 0.27]], { seg: 16, fillet: 0.05, steps: 1, cos: 0.1 }), shine(col), { in: c, ao: false, shade: (x, y) => 0.82 + 0.18 * sstep(-0.1, 0.12, y) });
    m.add(extrude(circlePts(0.6, 16), 0.1, { bevel: 0.03, round: 0, steps: 1, bseg: 1 }).rotateX(-Math.PI / 2), button(false), { in: m.node('button', [0, 0.27, 0], c), ao: false });
    if (points) m.add(digits(points, points > 99 ? 0.46 : 0.66), shine(col), { in: c, p: [0, 0.327, 0], r: [-Math.PI / 2, 0, 0], ao: false, shadow: false });
    const g = m.done({ ao: 0.3 }); pose(g, 0, opts); return g;
  },
  animate: pose,
  variants: [{ label: 'Ready', opts: {} }, { label: 'Bumped', opts: { state: 'hit' } }, { label: 'Another colour, 50 points', opts: { color: 0x9a63e0, points: 50 } }],
  hitbox: [
    { type: 'cylinder', size: [0.98, 0.24], pos: [0, 0, 0], note: 'solid foot' }, { type: 'cylinder', size: [1.02, 0.4], pos: [0, 0.27, 0], bouncy: true, note: 'rubber ring, knocks you away' },
    { type: 'cylinder', size: [1.0, 0.4], pos: [0, 0.72, 0], bouncy: true, note: 'cap' }, { type: 'cylinder', size: [0.74, 0.15], pos: [0, 1.12, 0], bouncy: true, note: 'top of the cap, bounces you up; a ground pound bounces higher' },
  ],
  notes: 'A pinball bumper with one fat rubber ring and its points painted on top. Bump it from any side and it squashes, the button flashes and you are knocked away for points. Landing on the cap bounces Lad up, and a ground pound bounces higher.',
};
