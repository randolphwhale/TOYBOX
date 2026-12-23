// Second round, plain: a green screen with two ticked lines.
import { Model, HUD, zone, screen, flat, bar, hop } from './_p_hud.js';
import { GREEN } from './_plain.js';
const Y = [0.17, -0.17], X = -0.28, LINE = 0xb9c6ea;
const tick = () => flat([[-0.2, 0.0], [-0.04, -0.16], [0.21, 0.12], [0.1, 0.21], [-0.04, 0.04], [-0.1, 0.1]], 0.11, { round: 0 });
export default {
  id: 'md_hud_checklist', label: 'HUD Checklist', ...HUD,
  build() {
    const m = new Model(), put = screen(m, GREEN);
    Y.forEach((y, i) => { put(tick(), 0x2fbf3f, 0, 0, put.node('tick' + i, X, y)); put(bar(0.5, 0.15, 0.08), LINE, 0.19, y); });
    return m.done({ ao: 0.3 });
  },
  animate(g, t) { const u = t % 3; for (const i of [0, 1]) { const n = g.getObjectByName('tick' + i), h = hop((u - 0.4 - i * 0.45) / 0.4); n.scale.setScalar(1 + h * 0.3); n.rotation.z = h * 0.18; } },
  variants: [], hitbox: zone,
  notes: 'A green screen on a small foot with two ticked lines. The ticks pop one after the other. It marks a task list on the player\'s screen. It only shows in the editor and nothing is solid.',
};
