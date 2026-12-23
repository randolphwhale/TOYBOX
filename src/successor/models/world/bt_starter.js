import { Model, TAU, sstep, lathe } from '../worldkit.js';
// Second round, plain: three fat stands on one round-ended step, each with a soft cushion and one big egg in its own colour.
// Nodes: `orb0..2` (the eggs, pivot on the cushion; hide them once the pets stand there), `seat0..2` (where a pet stands).
import { shine, plain, WHITE } from './_plain.js';
import { TYPE, slab } from './_p_pets.js';
const X = [-1.7, 0, 1.7], DECK = 0.25, SEAT = 0.98;
const EGG = Array.from({ length: 7 }, (_, i) => { const a = i / 6 * Math.PI, y = -Math.cos(a); return [Math.sin(a) * 0.36 * (1 - 0.13 * y), 0.38 + y * (y > 0 ? 0.42 : 0.38)]; });
function build({ col1 = 'bloom', col2 = 'ember', col3 = 'brine', eggs = true } = {}) {
  const m = new Model();
  m.add(slab([[-2.7, -1.1, 1.1], [2.7, -1.1, 1.1], [2.7, 1.1, 1.1], [-2.7, 1.1, 1.1]], DECK, { bevel: 0.09 }), shine(0xffc24a));
  [col1, col2, col3].forEach((k, i) => {
    const c = TYPE[k] || TYPE.bloom, mat = shine(c);
    m.add(lathe([[0.62, 0], [0.4, 0.24, 0.2], [0.54, 0.62, 0]], { seg: 12, steps: 2, cos: 0 }), shine(WHITE), { p: [X[i], DECK - 0.01, 0], shade: (x, y) => 0.86 + 0.14 * sstep(0, 0.5, y) });
    m.add(lathe([[0.5, 0], [0.6, 0.1, 0.09], [0.46, 0.22, 0.08], [0, 0.16]], { seg: 12, fillet: 0.03, steps: 1, cos: -0.2 }), mat, { p: [X[i], SEAT - 0.18, 0], ao: false });
    const n = m.node('orb' + i, [X[i], SEAT - 0.04, 0]); m.node('seat' + i, [X[i], SEAT, 0]);
    if (eggs) m.add(lathe(EGG, { seg: 10, fillet: 0, cos: -1 }), mat, { in: n, ao: false, shade: (x, y) => 0.94 + 0.14 * sstep(0, 0.7, y) });
  });
  return m.done({ ao: 0.35 });
}
export default {
  id: 'bt_starter', label: 'Starter Pedestals', family: 'Pets, quests and exploration', size: [5.4, 1.6, 2.2], build,
  animate(g, t) { for (let i = 0; i < 3; i++) { const o = g.getObjectByName('orb' + i), k = (((t / 3.6 - i / 3) % 1) + 1) % 1, a = k < 0.3 ? Math.sin(k / 0.3 * TAU * 2) * Math.sin(k / 0.3 * Math.PI) : 0; o.rotation.z = 0.2 * a; o.scale.y = 1 + 0.04 * Math.sin(t * 2.4 + i * 2); } },
  variants: [{ label: 'Bloom, ember, brine', opts: {} }, { label: 'Spark, sugar, gloam', opts: { col1: 'spark', col2: 'sugar', col3: 'gloam' } }, { label: 'Eggs gone, ready for the pets', opts: { eggs: false } }],
  hitbox: [{ type: 'box', size: [5.2, DECK, 2.1], pos: [0, 0, 0], note: 'low step' }, ...X.map((x) => ({ type: 'cylinder', size: [0.56, SEAT - DECK], pos: [x, DECK, 0], note: 'stand, solid' }))],
  notes: 'Three fat stands on one low step, each with a soft cushion and a big shiny egg. The eggs wobble one after the other, as if something inside wants to meet you. The three colours follow the glow settings, and the real pets take the place of the eggs.',
};
