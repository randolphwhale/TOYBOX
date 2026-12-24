import { Model, extrude, smooth, sstep } from '../worldkit.js';
// Second round, plain: a plump round-topped doorway and a half-round doorstep in front of it. Lad steps out along the arrow.
import { shine, YELLOW } from './_plain.js';
const R = 0.78, IN = 0.48, SP = 1.55, D = 0.46, Z = -0.47, PINK = 0xff6fa5;
const arc = (r, n) => Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI - i / n * Math.PI; return [Math.cos(a) * r, SP + Math.sin(a) * r, 0]; });
const STEP = [[-0.72, -0.35, 0.06], [0.72, -0.35, 0.06], ...Array.from({ length: 11 }, (_, i) => { const a = i / 10 * Math.PI; return [Math.cos(a) * 0.72, Math.sin(a) * 0.72 + 0.02, 0]; })]; // +y is forward
const ARROW = [[-0.13, -0.3], [0.13, -0.3], [0.13, 0], [0.32, 0], [0, 0.38], [-0.32, 0], [-0.13, 0]];
export default {
  id: 'entry_point', label: 'Entrance', family: 'Level flow', size: [1.4, 0.3, 1.4],
  build() {
    const m = new Model(), arch = m.node('arch', [0, 0, Z]);
    m.add(smooth(extrude([[-R - 0.1, 0, 0], [-IN, 0, 0], ...arc(IN, 10), [IN, 0, 0], [R + 0.1, 0, 0], [R, 0.5, 0.2], ...arc(R, 12).reverse(), [-R, 0.5, 0.2]], D, { bevel: 0.09, steps: 1, bseg: 2 }), 0.5), shine(PINK), { in: arch, shade: (x, y) => 0.86 + 0.14 * sstep(0, 1, y) });
    m.add(extrude(STEP, 0.16, { bevel: 0.05, steps: 1, bseg: 1 }), shine(YELLOW), { p: [0, 0.08, 0], r: [-Math.PI / 2, Math.PI, 0] });
    m.add(extrude(ARROW, 0.08, { bevel: 0.025, round: 0.04, steps: 1, bseg: 1 }), shine(PINK), { p: [0, 0.17, 0.16], r: [-Math.PI / 2, Math.PI, 0], ao: false });
    return m.done({ ao: 0.35 });
  },
  animate(group, t) { const k = Math.sin(t * Math.PI), a = group.getObjectByName('arch'); a.scale.set(1 - 0.015 * k, 1 + 0.025 * k, 1); },
  hitbox: [{ type: 'box', size: [1.75, 2.35, 1.45], pos: [0, 0, 0], sensor: true, note: 'maker marker, hidden and not solid in play' }],
  notes: 'A plump pink doorway with a half-round yellow doorstep. Lad arrives on the step and faces the way the arrow points. The doorway breathes gently. It is a marker for the maker and is hidden in play, as before.',
};
