// Second round, plain: a blue screen with one big clock face, two fat hands.
import { Model, HUD, zone, screen, flat } from './_p_hud.js';
import { circlePts } from '../worldkit.js';
import { SKY, WHITE, INK, RED } from './_plain.js';
const hand = (w, l) => flat([[-w / 2, -w / 2], [w / 2, -w / 2], [w / 2, l - 0.03], [0, l], [-w / 2, l - 0.03]], 0.05, { bevel: 0.015, round: 0.02 });
export default {
  id: 'md_hud_timer', label: 'HUD Timer', ...HUD,
  build() {
    const m = new Model(), put = screen(m, SKY);
    put(flat(circlePts(0.38, 14), 0.09, { steps: 1 }), SKY); put(flat(circlePts(0.3, 14), 0.05, { bevel: 0.02 }), WHITE, 0, 0, null, 0, 0.065);
    put(hand(0.11, 0.22), INK, 0, 0, put.node('hour', 0, 0, 0.115), 1.05);
    put(hand(0.1, 0.29), RED, 0, 0, put.node('hand', 0, 0, 0.145));
    return m.done({ ao: 0.3 });
  },
  animate(g, t) { const i = Math.floor(t * 2), k = Math.min(1, (t * 2 - i) * 5), a = i + k + Math.sin(k * Math.PI) * 0.12; g.getObjectByName('hand').rotation.z = -a * Math.PI / 6; },
  variants: [], hitbox: zone,
  notes: 'A blue screen on a small foot with one big round clock. The red hand ticks round. It marks a clock or countdown on the player\'s screen. It only shows in the editor and nothing is solid.',
};
