import { tile, EDGES, SURFACES } from './_track.js';
export const T = tile({ kind: 'line', length: 16 });
export default {
  id: 'kt_straight', label: 'Straight', family: 'Racing', size: [12, 2, 16],
  build: T.build, hitbox: T.hitbox,
  variants: [
    ...EDGES.map(([e, label]) => ({ label, opts: { edgeL: e } })),
    { label: 'Raised 4 m', opts: { raise: 4 } }, { label: 'Raised, guard rails', opts: { raise: 3, edgeL: 'rail' } }, { label: 'Narrow and short', opts: { width: 7, length: 8 } }, { label: 'Long and wide', opts: { width: 18, length: 32 } },
    ...SURFACES.slice(1).map(([s, label]) => ({ label: label + ' road', opts: { surface: s } })),
  ],
  notes: 'A plank of toy race track: soft violet tarmac, plump candy kerbs and a pegged wooden frame with a tongue that clicks into the next tile. Nothing moves. The road, kerbs, rails, walls and bumpers are solid, bumpers are bouncy, and raised track stands on trestle legs.',
};
