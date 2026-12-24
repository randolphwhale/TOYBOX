import { buildHideout } from './_foliage.js';
// Bush hideout: a thick shrub with a dark doorway. Resizing grows more leaves, not bigger ones.
export default {
  id: 'sneak_bush_hideout', label: 'Bush hideout', family: 'Stealth', size: [2.2, 1.6, 2.2],
  build: ({ size = [2.2, 1.6, 2.2], colours } = {}) => buildHideout({ w: size[0], h: size[1], d: size[2], colours }),
  animate(group, t) { const c = group.getObjectByName('crown'); if (c) { const s = 0.01 * Math.sin(t * 1.8); c.scale.set(1 + s, 1 - s, 1 + s); } },
  variants: [{ label: 'Standard', opts: {} }, { label: 'Long', opts: { size: [2.2, 1.6, 4.4] } }, { label: 'Large', opts: { size: [4, 2.4, 4] } }],
  hitbox: ({ size = [2.2, 1.6, 2.2] } = {}) => [{ type: 'cylinder', size: [size[0] * 0.48, size[1] * 0.94], pos: [0, 0, 0], sensor: true, note: 'walk-through: hides Lad inside' }],
  notes: 'A thick shrub with a dark doorway, so it reads as a place to hide. Leaves are the same clumps as on the trees.',
};
