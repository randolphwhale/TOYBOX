import { poolWater, boxOutline, tickWater } from './_p_water.js';
const SIZE = [4, 1, 4];
export default {
  id: 'water', label: 'Water', family: 'Water', size: SIZE,
  build({ size = SIZE } = {}) { const [w, h, d] = size; return poolWater({ outline: boxOutline(w, d), h }); },
  animate(group, t) { tickWater(t); },
  variants: [{ label: 'Pool 4 x 4 m', opts: { size: SIZE } }, { label: 'Puddle', opts: { size: [2, 0.4, 1.5] } }, { label: 'Long canal', opts: { size: [16, 2, 3] } }, { label: 'Deep basin', opts: { size: [10, 4, 8] } }],
  hitbox: ({ size = SIZE } = {}) => [{ type: 'box', size, pos: [0, 0, 0], sensor: true, note: 'water: you swim in it' }],
  notes: 'A block of clear blue-green water with one pale line round the rim. A few big light shapes drift slowly across it. Any size works, and deeper water is a little bluer.',
};
