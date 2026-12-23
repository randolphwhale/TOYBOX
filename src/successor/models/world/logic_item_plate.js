import { Model, mix, clamp, sstep, rbox } from '../worldkit.js';
// Second round, plain: an orange tray with a soft blue pad and one painted box, "put something here".
import { shine, WHITE, GREEN, SKY } from './_plain.js';
import { squareTurn, decal, lit, show } from './_p_logicio.js';
const TRAY = [[1.0, 0], [1.1, 0.14], [1.07, 0.21], [0.97, 0.21], [0.86, 0.06]];
const S = 0.5, X = S * 0.866, G = 0.035; // the box, seen from a corner: a lid and two sides with a gap between them
const FACES = [[[0, G], [X - G, S / 2 + G * 0.4], [0, S], [-X + G, S / 2 + G * 0.4]], [[-G, -S + G], [-G, -G * 0.6], [-X, S / 2 - G * 1.6], [-X, -S / 2 + G]], [[G, -S + G], [X, -S / 2 + G], [X, S / 2 - G * 1.6], [G, -G * 0.6]]];
export function poseItemPlate(g, k, h = 0) { const p = g.getObjectByName('pad'); if (p) p.scale.y = mix(1, 0.72, k); show(g, 'markOff', k <= 0.5); show(g, 'markLit', k > 0.5); show(g, 'rimLit', k > 0.5); show(g, 'rimOff', k <= 0.5); const o = g.getObjectByName('sample'); if (o) o.position.y = 0.1 + h; }
export default {
  id: 'logic_item_plate', label: 'Item Detector Plate', family: 'Logic', size: [2.2, 0.24, 2.2],
  build({ state, demo = state !== 'empty', color = SKY } = {}) {
    const m = new Model(), pad = m.node('pad'), T = () => squareTurn(TRAY, { corner: 0.55, cap: false });
    m.add(T(), shine(0xff9a3d), { in: m.node('rimOff'), ao: false, shade: (x, y) => mix(0.8, 1, clamp(y / 0.14)) }); m.add(T(), lit(), { in: m.node('rimLit'), ao: false });
    m.add(squareTurn([[0.93, 0.04], [0.88, 0.1], [0.74, 0.1], [0.3, 0.09]], { corner: 0.42 }), shine(color), { in: pad, ao: false, shade: (x, y) => mix(0.7, 1, sstep(0.04, 0.11, y)) });
    for (const f of FACES) m.add(decal(f, 0.05, { round: 0.04 }), shine(WHITE), { in: pad, p: [0, 0.075, 0], s: 1.3, ao: false, shadow: false });
    if (demo) m.add(rbox(0.8, 0.8, 0.8, 0.14, { seg: 1 }), shine(GREEN), { in: m.node('sample', [0, 0.1, 0]), r: [0, 0.5, 0], ao: false }); // gallery only: something to put down
    const g = m.done({ ao: 0.35 }); poseItemPlate(g, state === 'holding' ? 1 : 0, state === 'holding' ? 0 : 0.9); return g;
  },
  animate(g, t, { state } = {}) { if (state === 'empty') return poseItemPlate(g, 0); if (state === 'holding') return poseItemPlate(g, 1);
    const c = t % 3.2, h = c < 0.9 ? 0.9 : c < 1.2 ? 0.9 * (1 - ((c - 0.9) / 0.3) ** 2) : c < 2.5 ? 0.12 * Math.abs(Math.sin((c - 1.2) * 12)) * Math.exp(-(c - 1.2) * 7) : 0.9 * sstep(2.5, 3, c); poseItemPlate(g, c >= 1.2 && c < 2.55 ? 1 - Math.exp(-(c - 1.2) * 14) * 0.6 : 0, h); },
  variants: [{ label: 'Empty', opts: { state: 'empty' } }, { label: 'Holding something (lit)', opts: { state: 'holding' } }],
  hitbox: [{ type: 'box', size: [2.2, 0.1, 2.2], note: 'low step, same height as before; items rest on it' }],
  notes: 'An orange tray with a soft blue pad and a white box painted on it: put something here. When an item rests on it the pad gives a little and the rim lights up. The green block is only there to show how it works.',
};
