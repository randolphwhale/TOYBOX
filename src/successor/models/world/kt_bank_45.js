import { tile } from './_p_track.js';
// Second round, plain: the same road leaning into the turn, on round legs.
const T = tile({ kind: 'turn', angle: 45, radius: 24, bank: 18 });
export default {
  id: 'kt_bank_45', label: 'Banked 45', family: 'Racing', size: [12, 2, 16], build: T.build, hitbox: T.hitbox,
  variants: [{ label: 'Left', opts: {} }, { label: 'Right', opts: { dir: 'right' } }, { label: 'Steep, rail outside', opts: { bank: 32, edgeL: 'kerb', edgeR: 'rail' } }, { label: 'Raised 6 m', opts: { raise: 6 } }, { label: 'Ice', opts: { surface: 'ice' } }],
  notes: 'A corner that leans into the turn and stands on plump round legs. It starts and ends level, so it joins any other tile. The road and the legs are solid.',
};
