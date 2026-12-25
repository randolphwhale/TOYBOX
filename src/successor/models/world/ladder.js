import { Model, roundPath } from '../worldkit.js';
// Second round, plain: two fat rails that curl back over the ledge, and bright round rungs.
import { shine, woodMat, gold, RED, WHITE } from './_plain.js';
import { bar, rung, ropeMat, hangingRope, num } from './_p_climb.js';
const R = 0.105;
const LOOK = { wood: () => [woodMat(), shine(RED)], metal: () => [shine(0x4a86f0), shine(0xffd23c)], rope: () => [ropeMat(), shine(0xff8b2e)], candy: () => [shine(0xff7fb4), shine(WHITE)], gold: () => [gold(), shine(WHITE)] };
const dims = (o = {}) => ({ L: num(o.length ?? o.height ?? o.size?.[1], 4, 0.5, 64), W: num(o.width ?? o.size?.[0], 0.9, 0.5, 3), style: LOOK[o.style] ? o.style : 'wood' });
export const rungYs = (L) => { const n = Math.max(1, Math.floor((L - 0.15) / 0.3)), p = (L - 0.35) / Math.max(1, n - 1); return Array.from({ length: n }, (_, i) => 0.25 + i * p); }; // the game's own spacing
export default {
  id: 'ladder', label: 'Ladder', family: 'Climbing', size: [0.9, 4, 0.2],
  build(opts = {}) {
    const { L, W, style } = dims(opts), [rail, step] = LOOK[style](), m = new Model(), rope = style === 'rope', b = Math.max(0.3, L - 0.3);
    for (const s of [-1, 1]) {
      if (rope) m.add(hangingRope(L - 0.12, { r: 0.075, knob: 0.15 }), rail, { p: [s * W / 2, L + 0.02, 0] });
      const hook = roundPath([[0, b], [0, L + 0.04, 0.24], [0.42, L + 0.04]], 0.24, 4, false); // +x here is the back, -Z, where the ledge is
      m.add(bar(rope ? [[0, b], ...hook.slice(1)] : [[-0.02, 0, 1.3], [0, Math.min(0.3, b * 0.6)], ...hook], rope ? 0.075 : R, undefined, { domes: [false, true] }).rotateY(Math.PI / 2), rail, { p: [s * W / 2, 0, 0] });
    }
    const g = rung(W / 2, 0.055); for (const y of rungYs(L)) m.add(g, step, { p: [0, y, 0] });
    return m.done({ ao: L > 12 ? 0 : 0.35 });
  },
  animate() {},
  variants: [{ label: 'Wood, 4 m', opts: {} }, { label: 'Metal, short', opts: { length: 2, style: 'metal' } }, { label: 'Rope, tall', opts: { length: 8, style: 'rope' } }, { label: 'Candy, 2 m wide', opts: { width: 2, style: 'candy' } }, { label: 'Gold', opts: { style: 'gold' } }],
  hitbox: (opts = {}) => { const { L, W } = dims(opts); return [
    { type: 'box', size: [W + 0.2, L, 0.18], pos: [0, 0, 0], climb: 'ladder', note: 'slim and solid: climb either side' },
    { type: 'box', size: [W + 0.1, L, 1], pos: [0, 0, 0], sensor: true, climb: 'ladder', standoff: 0.42, note: 'reach: Lad grabs on inside this' }]; },
  notes: 'Two fat rails that curl back over the ledge at the top, with bright round rungs between them. Any height or width works, and the rungs sit exactly where they did before. The five looks change only the colours, except that the rope one hangs on two fat ropes with knobs at the bottom.',
};
