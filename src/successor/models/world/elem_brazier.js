import { Model, lathe, ball, sstep } from '../worldkit.js';
// Second round, plain: one big goblet, a heap of coal, one flame.
import { shine, plain, gold } from './_plain.js';
import { addFlame, flicker } from './_p_fire.js';
export default {
  id: 'elem_brazier', label: 'Brazier', family: 'Hazards', size: [1.2, 1.6, 1.2],
  build(opts = {}) {
    const m = new Model(), lit = (opts.state || 'lit') === 'lit';
    m.add(lathe([[0.46, 0], [0.46, 0.1, 0.05], [0.18, 0.2, 0.12], [0.17, 0.58, 0], [0.4, 0.66, 0.08], [0.54, 0.84, 0.1], [0.57, 1.06]], { seg: 14, steps: 1, cos: 0 }), shine(0x9a63e0), { shade: (x, y) => 0.88 + 0.14 * sstep(0.1, 0.9, y) });
    m.add(lathe([[0.5, 1.0], [0.62, 1.02, 0.06], [0.62, 1.18, 0.06], [0.42, 1.18]], { seg: 14, steps: 1, cos: 0 }), gold(), { ao: false });
    m.add(ball(0.54, 14, 4, 1, 0.42, 1), lit ? plain(0xe03418, { glow: 0.3, rim: 0 }) : plain(0x6b5a86), { p: [0, 1.06, 0], ao: false });
    if (lit) addFlame(m, { p: [0, 1.1, 0], r: 0.44, h: 1.05, seg: 9, rings: 8 });
    return m.done({ ao: 0.2 });
  },
  animate(group, t) { flicker(group.getObjectByName('flame'), t); },
  variants: [{ label: 'Lit', opts: { state: 'lit' } }, { label: 'Out', opts: { state: 'out' } }],
  hitbox: (o = {}) => [
    { type: 'cylinder', size: [0.46, 0.2], pos: [0, 0, 0], note: 'foot, solid' }, { type: 'cylinder', size: [0.22, 0.5], pos: [0, 0.2, 0], note: 'stem, solid' }, { type: 'cylinder', size: [0.6, 0.5], pos: [0, 0.68, 0], note: 'bowl, solid' },
    ...((o.state || 'lit') === 'lit' ? [{ type: 'cylinder', size: [0.42, 0.85], pos: [0, 1.2, 0], sensor: true, hurts: true, note: 'fire, only while lit' }] : [])],
  notes: 'One big shiny goblet with a gold rim and a heap of coal. Lit, the coal turns red and a fat flame sways above it. The goblet is solid and only the fire hurts.',
};
