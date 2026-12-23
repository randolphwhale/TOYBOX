import { Model } from '../worldkit.js';
import { tones, elbow, socket, glass, streaks, joint, chevron, fizz, drift, finish, lying, COLOURS, AX } from './_pipes.js';
const flow = () => [elbow(socket('back'), socket('right'))];
export default {
  id: 'glass_bend', label: 'Glass Pipe, Elbow', family: 'Pipes', size: [4, 2.36, 4],
  build({ color = 'berry' } = {}) {
    const m = new Model(), T = tones(color), P = flow()[0];
    glass(m, T, P, { u0: 0.025, u1: 0.975, rings: 16 });
    joint(m, T, 'back'); joint(m, T, 'right');
    streaks(m, P, { u0: 0.17, u1: 0.83, rings: 14 });
    for (const u of [0.24, 0.5, 0.76]) chevron(m, T, P, u);
    fizz(m, T, 3); return finish(m.done());
  },
  animate(g, t) { drift(g, t, flow(), 3); },
  variants: COLOURS,
  hitbox: [lying('back', 0.75, 1.25), lying('right', 0.75, 1.25), { type: 'cylinder', size: [1.05, 2.1], pos: [0.45, 0.12, -0.45], note: 'the round corner' }],
  notes: 'A quarter turn of thick glass. The arrows on the floor lean into the corner and the bubbles follow them round. The outside is solid.',
};
