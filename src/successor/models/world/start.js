import { Model, extrude, sstep } from '../worldkit.js';
// Second round, plain: a plump blue pad, round behind and drawn out to a soft point in front, with one big arrow on it.
import { shine, BLUE, YELLOW } from './_plain.js';
const TOP = 0.2, ARROW = [[-0.18, -0.5], [0.18, -0.5], [0.18, 0.02], [0.46, 0.02], [0, 0.56, 0.08], [-0.46, 0.02], [-0.18, 0.02]];
const PAD = [...Array.from({ length: 13 }, (_, i) => { const a = Math.PI * (0.9 + i / 12 * 1.2); return [Math.cos(a) * 0.7, Math.sin(a) * 0.62 - 0.08, 0]; }), [0, 0.86, 0.3]]; // +y is forward
export default {
  id: 'start', label: 'Start', family: 'Level flow', size: [1.4, 0.3, 1.4],
  build() {
    const m = new Model();
    m.add(extrude(PAD, TOP, { bevel: 0.07, steps: 3, bseg: 2 }), shine(BLUE), { p: [0, TOP / 2, 0], r: [-Math.PI / 2, Math.PI, 0] });
    const a = m.node('arrow', [0, TOP, 0]);
    m.add(extrude(ARROW, 0.14, { bevel: 0.04, round: 0.05, steps: 1, bseg: 1 }), shine(YELLOW), { in: a, p: [0, 0.03, 0], r: [-Math.PI / 2, Math.PI, 0], ao: false });
    return m.done({ ao: 0.35 });
  },
  // two quick nudges forward, then a rest
  animate(group, t) { const a = group.getObjectByName('arrow'), k = t % 2, q = k < 1 ? Math.abs(Math.sin(k * Math.PI * 2)) * (1 - sstep(0.4, 1, k) * 0.4) : 0; a.position.z = 0.08 * q; a.scale.set(1 - 0.06 * q, 1, 1 + 0.06 * q); },
  hitbox: [{ type: 'cylinder', size: [0.72, 0.2], pos: [0, 0, 0], sensor: true, note: 'maker marker, hidden and not solid in play' }],
  notes: 'A plump blue pad, round behind and pointed in front, with one big yellow arrow that shows which way Pip sets off. The arrow nudges forward twice, then rests. It is a marker for the maker and is hidden in play, as before.',
};
