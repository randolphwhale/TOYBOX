import { Model, TAU, lathe, loft } from '../worldkit.js';
// Second round, plain: two fat timber posts, a log across them, and one huge red mallet with gold ends.
import { shine, woodMat, gold, RED } from './_plain.js';
const PIVOT = 4.8, LEN = 3.3, AMP = 65, PERIOD = 2.6; // the game's numbers: metres, metres, degrees, seconds
const HALF = 0.92, SIDE = [0, 0, Math.PI / 2], ALONG = [Math.PI / 2, 0, 0];
function build() {
  const m = new Model(), wood = woodMat(), arm = m.node('arm', [0, PIVOT, 0]);
  // posts flare at the foot and end in a dome; they stay outside the 1.5 m lane on each side of the middle
  for (const s of [1, -1]) m.add(loft([[0, 0.34, 0.5, 0, 4], [0.7, 0.27, 0.32, 0, 4], [2.6, 0.24, 0.27, 0, 4], [4.4, 0.28, 0.34, 0, 4], [5.05, 0.28, 0.34, 0, 4], [5.2, 0.16, 0.2, 0, 4]], { seg: 12, rings: 5 }), wood, { p: [s * 1.8, 0, 0] });
  m.add(lathe([[0.2, -1.7], [0.24, 0], [0.2, 1.7]], { seg: 10, fillet: 0 }), wood, { p: [0, PIVOT, 0], r: SIDE });
  // the hammer: a fat collar round the log, a handle that swells into the head
  m.add(lathe([[0, -0.32], [0.4, -0.32], [0.46, 0], [0.4, 0.32], [0, 0.32]], { seg: 14, fillet: 0.06, steps: 1 }), gold(), { in: arm, r: SIDE });
  m.add(lathe([[0.26, -LEN + 0.6], [0.17, -1.6], [0.19, -0.3]], { seg: 10, fillet: 0.5, steps: 2, cos: 0 }), wood, { in: arm });
  m.add(lathe([[0.76, -0.62], [0.81, 0], [0.76, 0.62]], { seg: 16, fillet: 0, cos: 0 }), shine(RED), { in: arm, p: [0, -LEN, 0], r: ALONG });
  for (const s of [1, -1]) m.add(lathe([[0.7, 0.54], [0.87, 0.56], [0.87, 0.78], [0.62, 0.89], [0, HALF]], { seg: 16, fillet: 0.06, steps: 1, cos: 0.3 }), gold(), { in: arm, p: [0, -LEN, 0], r: [s * Math.PI / 2, 0, 0] });
  return m.done({ ao: 0.35 });
}
export default {
  id: 'swing_hammer', label: 'Swing Hammer', family: 'Hazards', size: [4.2, 5.2, 1], build,
  // opts.angle (degrees), opts.period and opts.phase (seconds), like the old piece
  animate(g, t, { angle = AMP, period = PERIOD, phase = 0 } = {}) { g.getObjectByName('arm').rotation.x = angle * Math.PI / 180 * Math.sin((t + phase) / period * TAU); },
  variants: [{ label: 'Normal', opts: {} }],
  hitbox: [...[-1, 1].map((s) => ({ type: 'box', size: [0.58, 5.15, 0.72], pos: [s * 1.8, 0, 0], note: 'post' })), { type: 'box', size: [3.1, 0.46, 0.46], pos: [0, PIVOT - 0.23, 0], note: 'log' },
    { type: 'cylinder', size: [0.86, 2 * HALF], pos: [0, PIVOT - LEN, -HALF], rot: ALONG, hurts: true, node: 'arm', note: 'mallet head: knocks Pip away, moves with the arm (shown at rest)' }],
  notes: 'One huge toy mallet, red with gold ends, swinging from a log between two fat timber posts. It keeps the old timing and lane width. The posts and the log are solid, and the mallet knocks Pip away.',
};
