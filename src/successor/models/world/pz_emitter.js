// Beam Lantern, second round: a fat toy spotlight on the family foot. The beam leaves the glowing lens at beam height. Nodes: lamp, beam.
import { Model, lathe, ball, sstep } from '../worldkit.js';
import { shine, WHITE } from './_plain.js';
import { foot, addBeam, paintAll, LIGHT, BEAM_Y, FOOT_BLUE } from './_p_puzzle.js';
export default {
  id: 'pz_emitter', label: 'Beam Lantern', family: 'Puzzle', size: [1.3, 1.8, 1.3],
  build({ color = 'white', beam = false } = {}) {
    const m = new Model(), P = paintAll(), col = LIGHT[color] ?? color, L = m.node('lamp', [0, BEAM_Y, 0]);
    foot(m, P, { tone: FOOT_BLUE });
    m.add(lathe([[0.34, 0.2], [0.2, 0.34], [0.2, 0.6]], { seg: 10, fillet: 0.08, steps: 1 }), P, { tone: FOOT_BLUE });
    // body: round back, narrow waist, wide bell
    m.add(lathe([[0, -0.6], [0.3, -0.56], [0.4, -0.3], [0.36, 0], [0.56, 0.42]], { seg: 14, fillet: 0.12, steps: 1, cos: 0.2 }).rotateX(Math.PI / 2), P, { in: L, tone: 0xff9a2e, shade: (x, y) => 0.84 + 0.16 * sstep(-0.4, 0.3, y) });
    m.add(lathe([[0.52, 0.36], [0.62, 0.42], [0.62, 0.54], [0.46, 0.56], [0.44, 0.44]], { seg: 16, fillet: 0, cos: 0.2 }).rotateX(Math.PI / 2), P, { in: L, tone: WHITE });
    m.add(ball(0.48, 12, 8, 1, 1, 0.5), shine(col, { emissive: col, glow: 0.55 }), { in: L, p: [0, 0, 0.44], ao: false, shadow: false });
    if (beam) addBeam(m, m.node('beam', [0, BEAM_Y, 0]), col, 0.6, 3);
    return m.done({ ao: 0.35 });
  },
  animate(g, t) { const L = g.getObjectByName('lamp'), k = Math.sin(t * Math.PI) * 0.018; L.scale.set(1 + k, 1 + k, 1 - k); },
  variants: [{ label: 'White light', opts: {} }, { label: 'Shining its beam', opts: { beam: true } }, { label: 'Blue beam', opts: { color: 'blue', beam: true } }, { label: 'Red beam', opts: { color: 'red', beam: true } }],
  hitbox: [{ type: 'box', size: [1.24, 0.26, 1.24], note: 'foot' }, { type: 'box', size: [1.2, 1.16, 1.2], pos: [0, 0.26, 0], note: 'lamp, solid' }],
  notes: 'A fat orange toy spotlight on a blue foot. The big lens glows in the colour of its light, and the beam leaves it at the same height as before, so it lines up with every mirror and receiver.',
};
