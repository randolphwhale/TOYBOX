// Second round, plain: a purple screen with one speech bubble and three dots.
import { Model, HUD, zone, screen, flat, hop } from './_p_hud.js';
import { circlePts } from '../worldkit.js';
import { GRAPE, WHITE } from './_plain.js';
export default {
  id: 'md_hud_message', label: 'HUD Message', ...HUD,
  build() {
    const m = new Model(), put = screen(m, GRAPE);
    put(flat([[-0.12, -0.17, 0.02], [0.45, -0.17, 0.17], [0.45, 0.31, 0.17], [-0.45, 0.31, 0.17], [-0.45, -0.17, 0.14], [-0.31, -0.17, 0.02], [-0.33, -0.33, 0.04]], 0.1, { steps: 2 }), GRAPE);
    for (const i of [0, 1, 2]) put(flat(circlePts(0.08, 8), 0.06, { bevel: 0.02 }), WHITE, 0, 0, put.node('dot' + i, (i - 1) * 0.23, 0.06, 0.075));
    return m.done({ ao: 0.3 });
  },
  animate(g, t) { for (const i of [0, 1, 2]) { const n = g.getObjectByName('dot' + i); n.position.y = n.userData.home[1] + hop(((t % 2) - 0.2 - i * 0.2) / 0.4) * 0.08; } },
  variants: [], hitbox: zone,
  notes: 'A purple screen on a small foot with one speech bubble. Its three dots hop in turn. It marks a text message on the player\'s screen. It only shows in the editor and nothing is solid.',
};
