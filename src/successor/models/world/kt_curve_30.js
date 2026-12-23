import { tile } from './_p_track.js';
// Second round, plain: the same road, bent.
const T = tile({ kind: 'turn', angle: 30, radius: 32, bank: 0 });
export default {
  id: 'kt_curve_30', label: 'Gentle Curve 30', family: 'Racing', size: [12, 2, 16], build: T.build, hitbox: T.hitbox,
  variants: [{ label: 'Left', opts: {} }, { label: 'Right', opts: { dir: 'right' } }, { label: 'Right angle, grass verges', opts: { angle: 90, radius: 22, edgeL: 'verge' } }, { label: 'Tight hairpin', opts: { angle: 180, radius: 12 } }, { label: 'Walls', opts: { edgeL: 'wall' } }],
  notes: 'A gentle bend of the same track. Kerbs and dashes follow the curve and keep their size, from this sweep to a full hairpin.',
};
