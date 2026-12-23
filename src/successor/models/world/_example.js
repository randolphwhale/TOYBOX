// Example piece: a crate-like planter. Shows every convention. Not shipped.
import { Model, mats, M, C, rbox, plank, lump, spread, tint, ring, lathe } from '../worldkit.js';
export default {
  id: 'example', label: 'Planter', family: 'Example', size: [1.4, 1.1, 0.8],
  build() {
    const m = new Model(), wood = mats.wood(C.wood);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) m.add(plank(1.36, 0.19, 0.08, { seed: i + s * 3 }), wood, { p: [0, 0.14 + i * 0.2, s * 0.33], tone: [0xffffff, 0xf0dcc4, 0xfff4e0][(i + s + 1) % 3] });
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) m.add(plank(0.6, 0.19, 0.08, { axis: 'z', seed: i + 9 }), wood, { p: [s * 0.62, 0.14 + i * 0.2, 0] });
    for (const x of [-1, 1]) for (const z of [-1, 1]) m.add(rbox(0.16, 0.72, 0.16, 0.04), mats.wood(C.woodDark), { p: [x * 0.64, 0, z * 0.33] });
    m.add(rbox(1.2, 0.1, 0.6, 0.03), mats.stone(0x7a4a28), { p: [0, 0.5, 0] });
    for (const { i, x } of spread(1.1, 0.36)) m.add(lump(0.26, { seed: i + 2, amp: 0.1, sq: 0.85 }), mats.leaves(i % 2 ? C.leaf : C.leafLight), { p: [x, 0.72, (i % 2 - 0.5) * 0.1] });
    return m.done();
  },
  hitbox: [{ type: 'box', size: [1.4, 0.72, 0.82], note: 'solid, stand on it' }],
  notes: "Example only.",
};
