// Gravity Dial. One idea: a weighing machine for gravity. Step on the footprints and the fat arrow in the hoop swings round.
//
// Nodes: `needle` = the arrow (its +Y points along the pull; the game sets its quaternion), `halo` = the grip ring with stars
// (turns about Y), `pad` = the pink button (press it with pose()), `head` = the hoop, which nods when the pad is stamped.
import { Model, TAU, rbox, lathe, loft, tube, ball, extrude, warp, V3, sstep } from '../worldkit.js';
import { T, GOLD, enamel, pink, arrow, star, hoop, NAMES, aim, swing } from './_gravitytoys.js';

const HY = 1.38, HZ = -0.86, HR = 0.66, PRESS = 0.075; // hoop centre and radius; how far the button sinks
const sole = [[-0.09, 0.02], [0.09, 0.02], [0.135, 0.17], [0.1, 0.36], [-0.06, 0.37], [-0.115, 0.2]], heel = [[-0.095, -0.2], [0.095, -0.2], [0.095, -0.035], [-0.095, -0.035]];

export function pose(group, k = 0) { // k: 0 up .. 1 stamped down
  const pad = group.getObjectByName('pad'), head = group.getObjectByName('head'); if (pad) pad.position.y = 0.17 - k * PRESS; if (head) head.rotation.x = k * 0.05;
}
export default {
  id: 'gravity_switch', label: 'Gravity Dial', family: 'World effects and gravity', size: [2.3, 2.1, 2.3],
  build(opts = {}) {
    const m = new Model(), en = enamel(), pk = pink();
    // foot: a porcelain dish, with a lobe at the back that carries the neck
    m.add(lathe([[0.86, 0], [1.05, 0, 0.05], [1.05, 0.1, 0.05], [0.96, 0.13, 0.03], [0.86, 0.13]], { seg: 28, steps: 1 }), en, { tone: T.porcelain });
    m.add(lathe([[0.7, 0.07], [0, 0.07]], { seg: 12, fillet: 0 }), en, { tone: T.deep });
    m.add(loft([[0, 0.4, 0.22, 0, 3], [0.09, 0.4, 0.22, 0, 3], [0.15, 0.33, 0.16, 0, 3]], { seg: 16, rings: 4 }), en, { p: [0, 0, -1.02], tone: T.porcelain });
    m.add(lathe([[0, 0.02], [0.92, 0.02]], { seg: 14, fillet: 0 }), en, { tone: T.lilac }); // closed underneath, for dials on ledges
    // grip ring: knobbed like the rim of a big dial
    const halo = m.node('halo', [0, 0.1, 0]);
    m.add(lathe([[0.63, 0.02], [0.9, 0, 0.02], [0.935, 0.12, 0.07], [0.84, 0.21, 0.05], [0.68, 0.21, 0.05], [0.63, 0.1]], { seg: 28, steps: 1 }), en, { in: halo, tone: T.violet });
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; m.add(star(0.105, 0.04), en, { in: halo, p: [Math.sin(a) * 0.765, 0.2, Math.cos(a) * 0.765], r: [-Math.PI / 2, a, 0], ...GOLD }); }
    for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * TAU; m.add(ball(0.085, 6, 4, 0.95, 0.95, 0.6), en, { in: halo, p: [Math.sin(a) * 0.905, 0.1, Math.cos(a) * 0.905], r: [0, a, 0], tone: T.lilac }); }
    // the button, with two footprints
    const pad = m.node('pad', [0, 0.17, 0]);
    m.add(lathe([[0.59, -0.1], [0.61, 0.05, 0.03], [0.56, 0.13, 0.05], [0.3, 0.155, 0.1], [0, 0.16]], { seg: 24, steps: 1 }), pk, { in: pad });
    for (const s of [-1, 1]) for (const o of [sole, heel]) m.add(extrude(o.map(([x, y]) => [x * 1.25 * s, y * 1.25]), 0.05, { bevel: 0.015, round: 0.08, steps: o === sole ? 2 : 1, bseg: 1 }), en, { in: pad, p: [s * 0.21, 0.15, 0.1], r: [-Math.PI / 2, 0, s * -0.12], tone: T.porcelain });
    // neck: a stout bend out of the lobe, ending in a violet cup that holds the hoop
    m.add(tube([[0, 0.06, -1.05], [0, 0.26, -1.05], [0, 0.46, -0.98], [0, 0.6, HZ]], (v) => 0.26 - 0.13 * Math.sin(Math.min(1, v * 1.25) * Math.PI / 2), (v) => 0.16 - 0.04 * v, { seg: 10, rings: 6, up: V3(0, 0, -1), square: 2.6 }), en, { tone: T.porcelain });
    const head = m.node('head', [0, 0.56, HZ]), c = [0, HY - 0.56, 0];
    m.add(warp(rbox(0.52, 0.25, 0.36, 0.08), (v) => { const k = 0.6 + 0.4 * Math.min(1, v.y / 0.17); v.x *= k; v.z *= 0.75 + 0.25 * k; }), en, { in: head, p: [0, 0.01, 0], tone: T.violet });
    m.add(tube(hoop(HR), 0.1, 0.13, { closed: true, seg: 8, rings: 32, square: 3, up: V3(0, 0, 1) }), en, { in: head, p: c, tone: T.porcelain });
    m.add(tube(hoop(HR + 0.09), 0.05, 0.1, { closed: true, seg: 5, rings: 32, up: V3(0, 0, 1) }), en, { in: head, p: c, tone: T.violet });
    for (const f of [1, -1]) for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; m.add(star(i === 3 ? 0.14 : 0.12, 0.05), en, { in: head, p: [Math.cos(a) * HR, c[1] + Math.sin(a) * HR, (i === 3 ? 0.17 : 0.115) * f], r: [0, f > 0 ? 0 : Math.PI, 0], ...GOLD }); }
    const needle = m.node('needle', c, head);
    m.add(arrow(-0.5, 0.54, { head: 0.37, shaft: 0.15, at: -0.02 }), pk, { in: needle });
    m.add(star(0.12, 0.05), en, { in: needle, p: [0, -0.497, 0], r: [Math.PI / 2, 0, 0], ...GOLD }); // on its tail: when you see the star, the arrow points away from you
    const g = m.done(); this.animate(g, 0, opts); return g;
  },
  animate(g, t, opts = {}) {
    const n = g.getObjectByName('needle');
    g.getObjectByName('halo').rotation.y = t * 0.5;
    if (opts.dir) { aim(n, opts.dir, Math.sin(t * 1.7) * 0.05); pose(g, 0); return; }
    const T0 = 2.4, i = Math.floor(t / T0), u = t % T0; // stamp, then half a turn
    pose(g, sstep(0, 0.1, u) * (1 - sstep(0.45, 0.8, u)));
    n.rotation.set(0, 0, Math.PI * (1 + i + swing(u - 0.08, 4)));
  },
  variants: [{ label: 'Stamped: the arrow swings', opts: {} }, ...NAMES.map(([dir, n]) => ({ label: 'Next pull: ' + n.toLowerCase(), opts: { dir } }))],
  hitbox: [
    { type: 'cylinder', size: [1.0, 0.3], pos: [0, 0, 0], note: 'the pad you step on' },
    { type: 'box', size: [0.56, 0.62, 0.36], pos: [0, 0, -1.0], note: 'neck' },
    { type: 'box', size: [1.6, 1.54, 0.3], pos: [0, 0.6, -0.86], note: 'hoop, solid across so nobody gets stuck in it' },
  ],
  notes: 'A weighing machine for gravity. Step on the two footprints: the pink button sinks and the fat arrow in the hoop swings round to show which way you will fall next. The grip ring turns slowly and the arrow can point any of six ways. The pad and the hoop behind it are solid.',
};
