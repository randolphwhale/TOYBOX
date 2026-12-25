import { tile } from './_p_track.js';
// Second round, plain: a calm road, fat red and white kerbs, one honey board down the side.
const T = tile({ kind: 'line', length: 16 });
export default {
  id: 'kt_straight', label: 'Straight', family: 'Racing', size: [12, 2, 16], build: T.build, hitbox: T.hitbox,
  variants: [{ label: 'Kerbs', opts: {} }, { label: 'Guard rails', opts: { edgeL: 'rail' } }, { label: 'Bumpers', opts: { edgeL: 'bumper' } }, { label: 'Narrow and short', opts: { width: 7, length: 8 } }, { label: 'Long, wide, raised 4 m', opts: { width: 18, length: 32, raise: 4 } }],
  notes: 'A plain road with fat red and white kerbs and a clean wooden side. Guard rails and bumpers keep karts on the road. Each road surface and side style is one simple colour or material, and raised track stands on round legs.',
};
