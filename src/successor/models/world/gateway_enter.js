import { Model, extrude, clamp } from '../worldkit.js';
// Second round, plain: a teal arch with a slow swirl in it, standing on a mat as big as the zone. Nodes `swirl0..`, `veil`.
import { shine, YELLOW } from './_plain.js';
import { arch, archPlan, swirl, spin, archHit } from './_p_gateway.js';
const SIZE = [4, 3, 2], TEAL = 0x18c2ae;
export default {
  id: 'gateway_enter', label: 'Travel Zone', family: 'Zones and markers', size: SIZE,
  build(opts = {}) {
    const m = new Model(), [w, h, d] = opts.size || SIZE, P = archPlan([w, h]), W = P.iw + 0.1;
    arch(m, P, TEAL);
    m.add(extrude([[-W / 2, -d / 2], [W / 2, -d / 2], [W / 2, d / 2], [-W / 2, d / 2]], 0.08, { bevel: 0.03, bseg: 1, steps: 2, round: clamp(d * 0.2, 0.1, 0.4) }), shine(YELLOW), { p: [0, 0.04, 0], r: [-Math.PI / 2, 0, 0] });
    if (!opts.asleep) swirl(m, m.node('veil'), P, 0x7ff0df);
    return m.done({ ao: 0.35 });
  },
  animate(group, t) { spin(group, t); },
  variants: [{ label: 'Normal', opts: {} }, { label: 'Asleep, waits for its signal', opts: { asleep: true } }, { label: 'Small', opts: { size: [2.4, 2.8, 1.2] } }, { label: 'Wide', opts: { size: [8, 3.4, 3] } }],
  hitbox: (opts = {}) => { const [w, h, d] = opts.size || SIZE, P = archPlan([w, h]); return [...archHit(P), { type: 'box', size: [P.iw, P.ih, d], pos: [0, 0, 0], sensor: true, note: 'walk in to travel' }]; },
  notes: 'A plump teal arch with a slow white swirl: walk in and you are somewhere else. The yellow mat shows how deep the zone is. While it waits for its signal the swirl is gone. Other sizes keep the same thickness, and a very wide arch gets three swirls.',
};
