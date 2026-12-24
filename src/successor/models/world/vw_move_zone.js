// Second round, plain: coral box, one running shoe. A fat bar across the shoe means that a move is blocked in here.
//   moves: { jump: false, climb: true, ... } true = allowed, false = blocked.
import { TAU, rectPts } from '../worldkit.js';
import { zone, icon, ZONE } from './_p_zone.js';
import { shine, WHITE, SKY, RED } from './_plain.js';
const blocked = (o) => Object.values(o.moves || {}).includes(false);
export default zone({
  id: 'vw_move_zone', label: 'Move Zone', size: [16, 10, 16], color: ZONE.move, touch: 'touch only: changes which moves Lad may use inside',
  emblem(add, e, opts) {
    add(icon([[-0.48, -0.24, 0.02], [0.52, -0.24, 0.02], [0.56, -0.06, 0.13], [0.36, 0.06, 0.12], [0.08, 0.12, 0.1], [-0.04, 0.38, 0.06], [-0.46, 0.38, 0.08], [-0.42, 0.1, 0.1]], 0.42, { bevel: 0.1, bseg: 2, steps: 2 }), shine(SKY));
    add(icon([[-0.52, -0.38, 0.07], [0.54, -0.38, 0.09], [0.6, -0.18, 0.06], [-0.52, -0.18, 0.06]], 0.46), shine(WHITE));
    if (blocked(opts)) add(icon(rectPts(1.3, 0.17), 0.6, { round: 0.06 }), shine(RED), { r: [0, 0, -TAU / 8] });
  },
  move(e, t, opts) { e.rotation.y = 0.3 * Math.sin(t * TAU / 6); e.rotation.z = blocked(opts) ? 0 : 0.12 * Math.sin(t * TAU / 1.5); },
  variants: [{ label: 'Just placed, 16 x 10 x 16 m', opts: {} }, { label: 'A move is blocked', opts: { moves: { jump: false } } }, { label: 'Small, 3 x 3 x 3 m', opts: { size: [3, 3, 3] } }, { label: 'Long, 12 x 4 x 3 m', opts: { size: [12, 4, 3], moves: { doubleJump: false } } }],
  notes: 'A clear coral box with one running shoe: Lad moves differently in here. A fat red bar across the shoe means that at least one move is blocked.',
});
