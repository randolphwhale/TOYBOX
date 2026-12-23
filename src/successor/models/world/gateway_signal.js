import { Model, extrude, roundPath, lathe, clamp, sstep, TAU } from '../worldkit.js';
// Second round, plain: a violet arch with two shut doors and one big lamp on top. The signal lights the lamp and the doors swing open.
// Nodes: `doorL`, `doorR` (hinges), `lamp`, `lit`, `veil` (with `swirl0..`). The game calls pose(group, t, k): k = 0 asleep .. 1 open.
import { shine, GRAPE } from './_plain.js';
import { arch, archPlan, opening, swirl, spin, archHit, DEEP } from './_p_gateway.js';
const SIZE = [4, 3, 2], TURN = 1.95;
const plan = (o) => archPlan([(o.size || SIZE)[0], (o.size || SIZE)[1] - 0.36]); // the lamp stays inside the size
export function pose(g, t, k = 0) {
  const N = (n) => g.getObjectByName(n), a = sstep(0.15, 1, k) * TURN + Math.sin(clamp((k - 0.15) / 0.85) * Math.PI) * 0.1; N('doorL').rotation.y = -a; N('doorR').rotation.y = a;
  N('veil').visible = k > 0.1; N('lit').visible = k > 0.02; N('off').visible = !N('lit').visible; const q = k > 0.02 ? 0.06 * Math.sin(t * TAU) : 0; N('lamp').scale.set(1 + q, 1 + q, 1 + q); spin(g, t);
}
const cycle = (t) => { const c = t % 6; return c < 1.5 ? 0 : c < 2.5 ? c - 1.5 : c < 5 ? 1 : 6 - c; }, want = (o, t) => (o.state === 'open' ? 1 : o.state === 'asleep' ? 0 : cycle(t));
export default {
  id: 'gateway_signal', label: 'Signal Portal', family: 'Zones and markers', size: SIZE,
  build(opts = {}) {
    const m = new Model(), P = plan(opts); arch(m, P, GRAPE);
    const pts = roundPath(opening(P, 0.05), 0, 4).filter(([x]) => x >= -1e-6); // right half of the opening = one door
    const half = [...pts.filter(([x]) => x > 0.02), [0.015, P.ih - 0.02 + 0.05], [0.015, 0]];
    for (const s of [1, -1]) { const D = m.node(s > 0 ? 'doorR' : 'doorL', [s * P.iw / 2, 0, DEEP / 2 - 0.12]); m.add(extrude(half.map(([x, y]) => [(x - P.iw / 2) * s, y, 0]), 0.2, { bevel: 0.05, bseg: 1, round: 0 }), shine(0xffc94a), { in: D, ao: false, shade: (x, y) => 0.86 + 0.14 * sstep(0, 1.2, y) }); }
    swirl(m, m.node('veil'), P, 0xb27cff);
    const L = m.node('lamp', [0, P.h - 0.05, 0]), dome = () => lathe([[0.3, 0], [0.3, 0.16], [0.18, 0.38], [0, 0.41]], { seg: 10, fillet: 0.1, steps: 1, cos: 0 });
    m.add(dome(), shine(0xd9d0f0), { in: m.node('off', [0, 0, 0], L), ao: false }); m.add(dome(), shine(0x59f07a, { glow: 0.55 }), { in: m.node('lit', [0, 0, 0], L), ao: false });
    const g = m.done({ ao: 0.35 }); pose(g, 0, want(opts, 0)); return g;
  },
  pose, animate(g, t, opts = {}) { pose(g, t, want(opts, t)); },
  variants: [{ label: 'Asleep', opts: { state: 'asleep' } }, { label: 'Open, the signal is on', opts: { state: 'open' } }, { label: 'Small, open', opts: { size: [2.4, 2.8, 1.4], state: 'open' } }, { label: 'Wide', opts: { size: [7, 3.6, 2], state: 'asleep' } }],
  hitbox: (opts = {}) => { const P = plan(opts), W = P.iw / 2, z = DEEP / 2 - 0.12, open = opts.state === 'open', d = (opts.size || SIZE)[2];
    return [...archHit(P),
      ...(open ? [...[-1, 1].map((s) => ({ type: 'box', size: [W, P.ih - 0.15, 0.2], pos: [s * (W - Math.cos(TURN) * W / 2), 0, z + Math.sin(TURN) * W / 2], rot: [0, s * TURN, 0], note: 'open door' })), { type: 'box', size: [P.iw, P.ih, d], pos: [0, 0, 0], sensor: true, note: 'walk in to travel' }] : [{ type: 'box', size: [P.iw, P.ih, 0.2], pos: [0, 0, z], note: 'shut doors' }])]; },
  notes: 'A violet arch with two shut yellow doors and one big lamp on top. When its signal comes, the lamp turns green, the doors swing open and the travel swirl turns behind them. Other sizes keep the same thickness.',
};
