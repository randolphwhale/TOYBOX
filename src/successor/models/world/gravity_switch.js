// Gravity Dial, second round. Step on the pink button, the pink arrow turns.
// Nodes: `needle` = the arrow (+Y along the pull; the game sets its quaternion), `pad` = the button.
import { Model, V3, lathe, tube, sstep } from '../worldkit.js';
import { shine, GRAPE, WHITE } from './_plain.js';
import { pink, arrow, aim, swing, hoop } from './_p_gravitydial.js';
const HY = 1.36, HZ = -0.86, HR = 0.64, UP = 0.12;
export function pose(g, k = 0) { const pad = g.getObjectByName('pad'); if (pad) pad.position.y = UP - k * 0.09; } // k: 0 up .. 1 stamped down
export default {
  id: 'gravity_switch', label: 'Gravity Dial', family: 'World effects and gravity', size: [2.3, 2.1, 2.3],
  build(opts = {}) {
    const m = new Model(), pk = pink();
    m.add(lathe([[1.1, 0], [1.1, 0.1], [0.92, 0.2], [0, 0.2]], { seg: 16, fillet: 0.06, steps: 1, cos: 0.2 }), shine(WHITE, { glow: 0 }));
    const pad = m.node('pad', [0, UP, 0]);
    m.add(lathe([[0.7, 0], [0.7, 0.14], [0.45, 0.2], [0, 0.22]], { seg: 16, fillet: 0.05, steps: 1, cos: 0.2 }), pk, { in: pad, ao: false });
    m.add(tube(hoop(HR), 0.11, 0.14, { closed: true, seg: 6, rings: 20, up: V3(0, 0, 1) }), shine(GRAPE), { p: [0, HY, HZ] });
    m.add(lathe([[0.3, 0], [0.16, 0.4], [0.18, 0.6]], { seg: 10, fillet: 0.1, steps: 2, cos: 0 }), shine(GRAPE), { p: [0, 0.12, HZ] });
    m.add(arrow(), pk, { in: m.node('needle', [0, HY, HZ]), ao: false });
    const g = m.done({ ao: 0.35 }); this.animate(g, 0, opts); return g;
  },
  animate(g, t, opts = {}) {
    const n = g.getObjectByName('needle');
    if (opts.dir) { aim(n, opts.dir, Math.sin(t * 1.7) * 0.05); pose(g, 0); return; }
    const T0 = 2.4, i = Math.floor(t / T0), u = t % T0; // stamp, then half a turn
    pose(g, sstep(0, 0.1, u) * (1 - sstep(0.45, 0.8, u))); n.rotation.set(0, 0, Math.PI * (1 + i + swing(u - 0.08)));
  },
  variants: [{ label: 'Stamped: the arrow swings', opts: {} }, { label: 'Next pull: up', opts: { dir: 'up' } }, { label: 'Next pull: left', opts: { dir: 'left' } }, { label: 'Next pull: front', opts: { dir: 'front' } }],
  hitbox: [
    { type: 'cylinder', size: [1.05, 0.3], pos: [0, 0, 0], note: 'the pad you step on' },
    { type: 'box', size: [1.5, 1.84, 0.28], pos: [0, 0.26, HZ], note: 'hoop, solid across so nobody gets stuck in it' },
  ],
  notes: 'Step on the big pink button and the fat pink arrow in the hoop swings round to show which way you will fall next. The arrow can point any of six ways and reads from every side. The pad and the hoop are solid.',
};
