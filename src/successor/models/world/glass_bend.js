import { Model } from '../worldkit.js';
import { tones, elbow, socket, pipe, gleam, joint, puff, drift, finish, lying, plump, COLOURS } from './_p_pipes.js';
const flow = () => elbow(socket('back'), socket('right'), plump(0.05));
export default {
  id: 'glass_bend', label: 'Glass Pipe, Elbow', family: 'Pipes', size: [3.18, 2.36, 3.18],
  build({ color = 'berry' } = {}) {
    const m = new Model(), T = tones(color), P = flow();
    pipe(m, P, { u0: 0.02, u1: 0.98, rings: 6 }); joint(m, T, 'back'); joint(m, T, 'right');
    gleam(m, P, 0.3, 0.7, { a: -0.72, n: 5 }); puff(m); return finish(m.done());
  },
  animate(g, t) { drift(g, t, flow()); },
  variants: COLOURS,
  hitbox: [lying('back', 0.75, 1.25), lying('right', 0.75, 1.25), { type: 'cylinder', size: [1.08, 2.16], pos: [0.45, 0.1, -0.45], note: 'the round corner' }],
  notes: 'A quarter turn of plump blue glass between two fat collars. A puff of bubbles floats round the corner. The outside is solid.',
};
