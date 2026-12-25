import { buildBush } from './_bush.js';
// A big mound of leaves with a smaller one at each side. Walk-through.
export default {
  id: 'bush', label: 'Bush', family: 'Scenery', size: [2.2, 1.1, 1.3], build: buildBush,
  animate(group, t) { const c = group.getObjectByName('crown'); if (c) { const s = 0.012 * Math.sin(t * 1.8); c.scale.set(1 + s, 1 - s, 1 + s); } },
  hitbox: [{ type: 'sphere', size: [0.75], pos: [0, 0.4, 0], sensor: true, note: 'walk-through: a few leaves drop as Lad goes in' }],
  notes: 'You walk straight through it. A few leaves drop where you go in.',
};
