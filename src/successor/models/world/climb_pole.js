import { Model, lathe } from '../worldkit.js';
// Second round, plain: one smooth fat pole that swells into its foot, and a round cushion on top to stand on.
import { shine, woodMat, RED, YELLOW, WHITE, BLUE } from './_plain.js';
import { num } from './_p_climb.js';
const R = 0.135;
const LOOK = { metal: () => [shine(RED), shine(YELLOW)], wood: () => [woodMat(), shine(BLUE)], candy: () => [shine(0xff86b8), shine(WHITE)], bamboo: () => [shine(0x9ddb45), shine(0xffb52e)] };
const dims = (o = {}) => ({ H: num(o.height ?? o.size?.[1], 5, 1, 64), style: LOOK[o.style] ? o.style : 'metal' });
export default {
  id: 'climb_pole', label: 'Climbing Pole', family: 'Climbing', size: [0.7, 5, 0.7],
  build(opts = {}) {
    const { H, style } = dims(opts), [pole, trim] = LOOK[style](), m = new Model(), mid = Math.min(1.6, H * 0.4), run = [[0.3, 0.1], [0.21, 0.32], [0.165, mid * 0.62], [R, mid]];
    if (style === 'bamboo') { const n = Math.max(1, Math.round((H - mid) / 0.8)), p = (H - mid) / n; for (let i = 0; i < n; i++) { const y = mid + 0.12 + i * p; run.push([R - 0.01, y - 0.09], [R + 0.045, y], [R - 0.01, y + 0.09]); } }
    m.add(lathe([...run, [R, H - 0.55], [0.17, H - 0.45]], { seg: 10, fillet: 0, cos: 0 }), pole);
    m.add(lathe([[0.38, 0], [0.4, 0.1], [0.31, 0.24], [0.1, 0.28]], { seg: 14, fillet: 0.04, steps: 1, cos: 0 }), trim);
    m.add(lathe([[0.12, -0.52], [0.24, -0.46], [0.325, -0.36], [0.35, -0.25], [0.325, -0.14], [0.24, -0.04], [0.12, 0], [0, 0]], { seg: 14, fillet: 0, cos: 0 }), trim, { p: [0, H, 0] });
    return m.done({ ao: H > 12 ? 0 : 0.35 });
  },
  animate() {},
  variants: [{ label: 'Red, 5 m', opts: {} }, { label: 'Wood, short', opts: { height: 2, style: 'wood' } }, { label: 'Candy, tall', opts: { height: 9, style: 'candy' } }, { label: 'Bamboo', opts: { style: 'bamboo' } }],
  hitbox: (opts = {}) => { const { H } = dims(opts); return [
    { type: 'cylinder', size: [0.15, H], pos: [0, 0, 0], climb: 'pole', note: 'solid pole: climb it, stand on top' },
    { type: 'cylinder', size: [0.38, 0.25], pos: [0, 0, 0], note: 'solid foot, low enough to step on' },
    { type: 'cylinder', size: [0.6, H], pos: [0, 0, 0], sensor: true, climb: 'pole', standoff: 0.5, note: 'reach: Pip grabs on inside this' }]; },
  notes: 'One smooth fat pole that swells into its foot, with a round cushion on top where Pip can stand and take the big jump. Only the pole gets longer. The looks change the colours, and bamboo adds its soft rings.',
};
