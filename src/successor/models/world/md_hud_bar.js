// Second round, plain: an orange screen with one fat gauge that fills.
import { Model, HUD, zone, screen, bar } from './_p_hud.js';
import { sstep } from '../worldkit.js';
import { INK } from './_plain.js';
const ORANGE = 0xff8f2a, X0 = -0.42, LEN = 0.84;
const set = (g, k) => { g.getObjectByName('fill').scale.x = Math.max(0.2, k); };
export default {
  id: 'md_hud_bar', label: 'HUD Bar', ...HUD,
  build() {
    const m = new Model(), put = screen(m, ORANGE);
    put(bar(0.98, 0.42, 0.09, 0.12), INK); put(bar(LEN, 0.27, 0.1, 0.05).translate(LEN / 2, 0, 0), ORANGE, 0, 0, put.node('fill', X0, 0, 0.03));
    const g = m.done({ ao: 0.3 }); set(g, 0.65); return g;
  },
  animate(g, t) { const u = t % 4, s = (a) => sstep(a, a + 0.35, u) + Math.sin(sstep(a, a + 0.35, u) * Math.PI) * 0.12; set(g, 0.3 + 0.23 * (s(0.4) + s(1.2) + s(2)) - 0.69 * sstep(3.2, 3.9, u)); },
  variants: [], hitbox: zone,
  notes: 'An orange screen on a small foot with one fat gauge that fills in three gulps. It marks a health or progress bar on the player\'s screen. It only shows in the editor and nothing is solid.',
};
