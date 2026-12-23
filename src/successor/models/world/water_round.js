import { poolWater, ovalOutline, zoneBoxes, tickWater } from './_water.js';
const SIZE = [4, 1, 4];
export default {
  id: 'water_round', label: 'Round Pool', family: 'Water', size: SIZE,
  build({ size = SIZE } = {}) { const [w, h, d] = size; return poolWater({ outline: ovalOutline(w, d), h }); },
  animate(group, t) { tickWater(t); },
  variants: [{ label: 'Round 4 m', opts: { size: SIZE } }, { label: 'Small', opts: { size: [2, 0.6, 2] } }, { label: 'Long oval', opts: { size: [12, 1.5, 5] } }, { label: 'Big and deep', opts: { size: [12, 4, 12] } }],
  hitbox: ({ size: [w, h, d] = SIZE } = {}) => (Math.abs(w - d) < 0.01 ? [{ type: 'cylinder', size: [w / 2, h], pos: [0, 0, 0], sensor: true, note: 'water: you swim in it' }] : zoneBoxes(ovalOutline(w, d), h)),
  notes: 'The same clear water in a round or oval pool, with the foam following the curve. It can be stretched into any oval and the scallops stay round. You swim in it.',
};
