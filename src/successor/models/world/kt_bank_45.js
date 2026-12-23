import { tile, EDGES } from './_track.js';
const T = tile({ kind: 'turn', angle: 45, radius: 24, bank: 18 });
export default {
  id: 'kt_bank_45', label: 'Banked 45', family: 'Racing', size: [12, 2, 16],
  build: T.build, hitbox: T.hitbox,
  variants: [{ label: 'Left', opts: {} }, { label: 'Right', opts: { dir: 'right' } }, ...EDGES.slice(1).map(([e, label]) => ({ label, opts: { edgeL: e } })), { label: 'Steep 32 degrees', opts: { bank: 32, edgeL: 'kerb', edgeR: 'rail' } }, { label: 'Raised 6 m', opts: { raise: 6 } }, { label: 'No legs', opts: { supports: 'none' } }, { label: 'Ice', opts: { surface: 'ice' } }],
  notes: 'A corner that leans into the turn, carried by splayed wooden trestles that grow to meet the slope. It starts and ends level, so it joins any other tile. The road follows the lean and is solid, and so are the legs.',
};
