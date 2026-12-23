// Second round, plain: orange box, a fat paw print. The creatures inside live here.
import { zone, icon, oval, ZONE } from './_p_zone.js';
import { shine, WHITE } from './_plain.js';
export default zone({
  id: 'territory', label: 'Territory', size: [8, 3, 8], color: ZONE.territory, touch: 'touch only: creatures inside live here and turn back at the edge',
  emblem(add) {
    add(icon([[-0.36, -0.36, 0.14], [0, -0.3, 0.1], [0.36, -0.36, 0.14], [0.34, -0.06, 0.14], [0, 0.16, 0.2], [-0.34, -0.06, 0.14]], 0.28, { steps: 3, bevel: 0.06 }), shine(WHITE));
    for (const [x, y, a] of [[-0.45, 0.13, 0.4], [-0.17, 0.35, 0.12], [0.17, 0.35, -0.12], [0.45, 0.13, -0.4]]) add(icon(oval(x, y, 0.115, 0.16, a, 10), 0.24), shine(WHITE));
  },
  variants: [{ label: 'Normal, 8 x 3 x 8 m', opts: {} }, { label: 'Round', opts: { shape: 'round' } }, { label: 'Small, 2 x 2 x 2 m', opts: { size: [2, 2, 2] } }, { label: 'Big, 14 x 6 x 10 m', opts: { size: [14, 6, 10] } }],
  notes: 'A clear orange box with a big paw print. Creatures placed inside live here: they guard it and turn back at the edge.',
});
