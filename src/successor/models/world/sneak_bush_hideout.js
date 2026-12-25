import { buildHideout } from './_bush.js';
// A bush big enough to hide in: a tall mound with a smaller one at each corner. Resizing grows more leaves, not bigger ones.
export default {
  id: 'sneak_bush_hideout', label: 'Bush Hideout', family: 'Stealth', size: [2.2, 1.6, 2.2],
  build: ({ size = [2.2, 1.6, 2.2], colours } = {}) => buildHideout({ w: size[0], h: size[1], d: size[2], colours }),
  animate(group, t) { const c = group.getObjectByName('crown'); if (c) { const s = 0.01 * Math.sin(t * 1.8); c.scale.set(1 + s, 1 - s, 1 + s); } },
  variants: [{ label: 'Standard', opts: {} }, { label: 'Long', opts: { size: [4.4, 1.6, 2.2] } }, { label: 'Large', opts: { size: [4, 2.6, 4] } }],
  hitbox: ({ size = [2.2, 1.6, 2.2] } = {}) => [{ type: 'cylinder', size: [size[0] * 0.48, size[1] * 0.94], pos: [0, 0, 0], sensor: true, note: 'walk-through: hides Lad inside' }],
  notes: 'You walk into it and it hides you.',
};
