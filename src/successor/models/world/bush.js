import { buildBush, SHAPES, LEAVES } from './_foliage.js';
// Bushes in the same six looks as the trees. Walk-through.
const NAME = { tiers: 'Tiers', cloud: 'Cloud', bell: 'Bell', clumps: 'clumps', smooth: 'smooth' };
export default {
  id: 'bush', label: 'Bush', family: 'Scenery', size: [1.6, 1.1, 1.6], build: buildBush,
  animate(group, t) { const c = group.getObjectByName('crown'); if (c) { const s = 0.012 * Math.sin(t * 1.8); c.scale.set(1 + s, 1 - s, 1 + s); } },
  variants: LEAVES.flatMap((leaves) => SHAPES.map((shape) => ({ label: `${NAME[shape]}, ${NAME[leaves]}`, opts: { shape, leaves } }))),
  hitbox: [{ type: 'sphere', size: [0.75], pos: [0, 0.4, 0], sensor: true, note: 'walk-through: leaves rustle' }],
  notes: 'The same three shapes and two kinds of leaves as the trees. You walk straight through it, and it rustles and drops a few leaves.',
};
