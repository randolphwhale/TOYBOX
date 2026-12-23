import { Model, TAU, lathe, clamp } from '../worldkit.js';
// Second round, plain: two leaning timbers, one bowed beam, and a fat rope with a big red seat. Swings about X from the old pivot.
import { shine, woodMat, RED } from './_plain.js';
import { bar, ropeMat, hangingRope, hitch, num } from './_p_climb.js';
const RAD = TAU / 360, BEAM = 0.2;
const dims = (o = {}) => { const L = num(o.length, 5, 2, 10); return { L, H: L + 1.8 }; };
export default {
  id: 'swing_rope', label: 'Swing Rope', family: 'Climbing', size: [3.8, 7, 1],
  build(opts = {}) {
    const { L, H } = dims(opts), m = new Model(), wood = woodMat(), n = m.node('rope', [0, H, 0]);
    for (const s of [-1, 1]) m.add(bar([[s * 1.72, 0, 1.35], [s * 1.68, 0.5, 1.06], [s * 1.45, H]], 0.2, 0.26, { domes: [false, false] }), wood);
    m.add(bar([[-1.85, H - 0.13, 0.95], [-1.1, H + 0.08], [0, H + 0.16, 1.1], [1.1, H + 0.08], [1.85, H - 0.13, 0.95]], BEAM, 0.24), wood);
    m.add(hitch(BEAM + 0.05), ropeMat(), { p: [0, H + 0.16, 0] });
    m.add(hangingRope(L + 0.27), ropeMat(), { in: n, ao: false });
    m.add(lathe([[0, -0.12], [0.42, -0.12], [0.52, 0.01], [0.42, 0.13], [0, 0.17]], { seg: 14, fillet: 0.04, steps: 1, cos: 0.1 }), shine(RED), { in: n, p: [0, -L, 0], ao: false });
    return m.done({ ao: 0.35 });
  },
  // builds from the idle sway to a big swing and settles again, at the old pendulum rate
  animate(group, t, { length = 5, idle = 15 } = {}) {
    const T = TAU * Math.sqrt(clamp(length, 2, 10) / 30), e = 0.5 - 0.5 * Math.cos(t / T / 6 * TAU);
    group.getObjectByName('rope').rotation.x = -(idle + (60 - idle) * e) * RAD * Math.sin(t / T * TAU);
  },
  variants: [{ label: 'Normal', opts: {} }, { label: 'Shortest', opts: { length: 2 } }, { label: 'Longest', opts: { length: 10 } }],
  hitbox: (opts = {}) => { const { L, H } = dims(opts), a = Math.atan2(0.27, H); return [
    ...[-1, 1].map((s) => ({ type: 'box', size: [0.44, H, 0.54], pos: [s * 1.72, 0, 0], rot: [0, 0, s * a], note: 'post' })),
    { type: 'box', size: [3.8, 0.42, 0.5], pos: [0, H - 0.09, 0], note: 'beam' },
    { type: 'cylinder', size: [0.45, L * 0.7], pos: [0, H - L, 0], sensor: true, node: 'rope', note: 'grab zone, moves with the rope' }]; },
  notes: 'Two leaning timbers, a bowed beam and a fat rope with a big red seat on a round knob. Only the rope swings, forwards and back. The timbers are solid; the rope is a grab zone, so you can walk under it and swing through.',
};
