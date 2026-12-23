// Second round, plain: a pink screen with three hearts, the last one empty.
import { Model, HUD, zone, screen, flat, hop } from './_p_hud.js';
import { heartPts } from '../worldkit.js';
import { RED } from './_plain.js';
export default {
  id: 'md_hud_icon_row', label: 'HUD Icon Row', ...HUD,
  build() {
    const m = new Model(), put = screen(m, 0xff7fb4);
    for (const i of [0, 1, 2]) put(flat(heartPts(0.38, 14), i < 2 ? 0.12 : 0.07), i < 2 ? RED : 0xc9cfe6, 0, 0, put.node('heart' + i, (i - 1) * 0.355, 0));
    return m.done({ ao: 0.3 });
  },
  animate(g, t) { for (const i of [0, 1]) g.getObjectByName('heart' + i).scale.setScalar(1 + hop(((t % 1.8) - 0.3 - i * 0.25) / 0.4) * 0.16); },
  variants: [], hitbox: zone,
  notes: 'A pink screen on a small foot with a row of three hearts, two full and one empty. The full ones beat. It marks a row of icons on the player\'s screen, such as lives or keys. It only shows in the editor and nothing is solid.',
};
