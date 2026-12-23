import { Model, sstep, rbox, turnUV, spread } from '../worldkit.js';
// Second round, plain: fat pickets with round heads on two rails. The rails run right to both ends, so neighbours join into one fence.
import { woodMat, shine } from './_plain.js';
import { slab, POST } from './_p_village.js';
const PITCH = 0.5, PW = 0.34;
function plan({ size: [a, b, c] = [2, 1, 0.3] } = {}) { const w = Math.max(0.5, a), h = Math.max(0.5, b), d = Math.max(0.24, c), slots = spread(w, PITCH), pw = Math.min(PW, slots[0].p - 0.12); return { w, h, d, slots, pw, rails: h > 1.5 ? [0.3, h / 2 - 0.08, h - 0.46] : [h * 0.27, h * 0.6] }; }
// a plump board, a little wider at the shoulders, with a soft round point
const picket = (w, h, t) => { const a = w / 2; return slab([[-a * 0.86, 0, 0], [a * 0.86, 0, 0], [a, h - 0.21, 0.1], [0, h + 0.015, 0.09], [-a, h - 0.21, 0.1]], t, { bevel: 0.04 }); };
export default {
  id: 'fence', label: 'Fence', family: 'Scenery', size: [2, 1, 0.3],
  build(opts = {}) {
    const m = new Model(), { w, h, d, slots, pw, rails } = plan(opts), natural = opts.look === 'natural', g = picket(pw, h, d - 0.1);
    for (const y of rails) m.add(turnUV(rbox(w, 0.15, Math.max(0.1, d - 0.2), 0.04, { seg: 1 })), woodMat(natural ? POST : 0xffffff), { p: [0, y - 0.075, 0] });
    for (const { x } of slots) m.add(g, natural ? woodMat() : shine(0xfffaf0, { glow: 0.2 }), { p: [x, 0, 0], shade: (_, y) => 0.86 + 0.2 * sstep(0, 0.35, y) });
    return m.done({ ao: 0.4, reach: 0.25 });
  },
  variants: [
    { label: 'Painted white', opts: {} }, { label: 'Natural wood', opts: { look: 'natural' } }, { label: 'Long 6 m', opts: { size: [6, 1, 0.3] } },
    { label: 'Tall 2 x 2 m, natural', opts: { size: [2, 2, 0.3], look: 'natural' } }, { label: 'Short 1 m', opts: { size: [1, 1, 0.3] } },
  ],
  hitbox: (opts = {}) => { const { w, h, d } = plan(opts); return [{ type: 'box', size: [w, h - 0.06, d - 0.1], pos: [0, 0, 0], note: 'the whole fence, stand on it' }]; },
  notes: 'Fat pickets with soft round points on two wooden rails. It comes in shiny white paint or honey-coloured wood. Longer fences get more pickets, tall ones get a third rail, and fences placed end to end join into one. All of it is solid.',
};
