import { Model, TAU, tube, lathe, ring, sstep } from '../worldkit.js';
// Second round, plain: a plump round housing, three fat propeller blades with a domed nose, and a ring of air that rises out of it.
// Nodes: `blades` (spin on y), `wind` (the air ring: hide it when the game draws its own streaks).
import { shine, plain, YELLOW, WHITE } from './_plain.js';
const TUB = 0x1fc4b8, BLADE = 0xff5a50, TOP = 0.6;
export default {
  id: 'fan', label: 'Updraft Fan', family: 'Contraptions', size: [2.6, 0.83, 2.6],
  build(opts = {}) {
    const m = new Model();
    m.add(lathe([[1.14, 0], [1.32, 0.12, 0.12], [1.3, TOP, 0.2], [1.1, TOP, 0.05], [1.04, 0.36, 0], [0, 0.36]], { seg: 16, steps: 1, cos: 0.2 }), shine(TUB), { ao: false, shade: (x, y, z, nx, ny, nz) => (nx * x + nz * z < -0.05 || Math.hypot(x, z) < 1.08 ? 0.4 + 0.6 * sstep(0.4, TOP, y) : 0.84 + 0.16 * sstep(0, 0.45, y)) });
    const blades = m.node('blades', [0, 0.57, 0]);
    const paddle = tube([[0, 0, 0.1], [0.06, 0, 0.45], [0, 0, 1.02]], (v) => 0.16 + 0.32 * sstep(0, 0.7, v) - 0.18 * sstep(0.75, 1, v), 0.06, { seg: 6, rings: 5 }).rotateZ(-0.2);
    for (let i = 0; i < 3; i++) m.add(paddle, shine(BLADE), { in: blades, r: [0, i / 3 * TAU + 0.5, 0], ao: false });
    m.add(lathe([[0.27, -0.1], [0.27, 0.1], [0.17, 0.22], [0, 0.26]], { seg: 8, fillet: 0.05, steps: 1, cos: -1 }), shine(YELLOW), { in: blades, ao: false });
    if (opts.state !== 'off' && opts.wind !== false) {
      const wind = m.node('wind', [0, TOP, 0]);
      m.add(ring(0, 0.72, 0.72, 0.085, 0.085, { seg: 5, rings: 14, n: 8 }), plain(WHITE, { glow: 0.45 }), { in: wind, ao: false, shadow: false });
    }
    return m.done({ ao: 0 });
  },
  animate(g, t, opts = {}) {
    if (opts.state === 'off') return;
    g.getObjectByName('blades').rotation.y = t * 9; // same way as the game code: the low edge leads and scoops the air up
    const w = g.getObjectByName('wind'); if (!w) return;
    const k = (t % 1.2) / 1.2, s = Math.max(0.001, sstep(0, 0.3, k) * (1 - sstep(0.65, 1, k))); // rises, swells and thins away
    w.position.y = TOP + 0.05 + k * 1.6; w.scale.set(0.45 + 0.6 * k, s, 0.45 + 0.6 * k);
    w.visible = s > 0.02;
  },
  variants: [{ label: 'On', opts: { state: 'on' } }, { label: 'Off', opts: { state: 'off' } }],
  hitbox: [
    { type: 'cylinder', size: [1.29, 0.6], pos: [0, 0, 0], note: 'solid housing and propeller: stand on top at 0.6 m' },
  ],
  notes: 'A shiny teal round housing with three very fat red propeller blades and a yellow nose. When it is on, the blades spin and a white ring of air rises out of it. When it is off, the blades stop and the wind is gone. The housing is solid, so Pip can stand on it.',
};
