// Second round, plain: a yellow screen with a big +1 that hops.
import { Model, HUD, zone, screen, flat, hop } from './_p_hud.js';
import { YELLOW, RED } from './_plain.js';
const a = 0.08, L = 0.21;
const PLUS = [[-a, -L], [a, -L], [a, -a, 0], [L, -a], [L, a], [a, a, 0], [a, L], [-a, L], [-a, a, 0], [-L, a], [-L, -a], [-a, -a, 0]];
const ONE = [[-0.1, -0.32], [0.1, -0.32], [0.1, 0.32], [-0.05, 0.32], [-0.23, 0.18], [-0.23, 0.02], [-0.1, 0.1, 0.01]];
export default {
  id: 'md_hud_counter', label: 'HUD Counter', ...HUD,
  build() {
    const m = new Model(), put = screen(m, YELLOW);
    put(flat(PLUS, 0.12), RED, -0.22, 0); put(flat(ONE, 0.12), RED, 0, 0, put.node('one', 0.27, 0));
    return m.done({ ao: 0.3 });
  },
  animate(g, t) { const h = hop(((t % 1.6) - 0.3) / 0.45), n = g.getObjectByName('one'); n.scale.set(1 - h * 0.06, 1 + h * 0.14, 1); n.position.z = n.userData.home[2] + h * 0.08; },
  variants: [], hitbox: zone,
  notes: 'A yellow screen on a small foot with a big red +1 that jumps up as if you just scored. It marks a score, coin or lives counter on the player\'s screen. It only shows in the editor and nothing is solid.',
};
