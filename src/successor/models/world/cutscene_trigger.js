// Second round, plain: yellow box, a film clapper that opens and snaps shut.
import { rectPts, clamp } from '../worldkit.js';
import { zone, icon, ZONE } from './_p_zone.js';
import { shine, WHITE } from './_plain.js';
const NAVY = 0x4457b8;
export default zone({
  id: 'cutscene_trigger', label: 'Cutscene Trigger', size: [4, 3, 4], color: ZONE.cutscene, touch: 'touch only: starts the cutscene',
  emblem(add, e, opts, m) {
    add(icon([[-0.54, -0.42, 0.1], [0.54, -0.42, 0.1], [0.52, 0.15, 0.03], [-0.52, 0.15, 0.03]], 0.26), shine(NAVY));
    const c = m.node('clap', [-0.48, 0.16, 0], e); add(icon(rectPts(1.04, 0.24, 0.5, 0.12), 0.26), shine(WHITE), { in: c });
    for (const x of [0.2, 0.56, 0.92]) add(icon([[x - 0.12, 0.004], [x + 0.03, 0.004], [x + 0.11, 0.236], [x - 0.04, 0.236]], 0.29, { round: 0, bevel: 0.02 }), shine(NAVY), { in: c });
  },
  move(e, t, opts, group) { const q = t % 3; e.rotation.y = 0.25 * Math.sin(t * Math.PI / 3); group.getObjectByName('clap').rotation.z = q < 2 ? 0.5 * (1 - (1 - clamp(q / 0.9)) ** 3) : q < 2.12 ? 0.5 * (1 - ((q - 2) / 0.12) ** 2) : 0; },
  variants: [{ label: 'Normal, 4 x 3 x 4 m', opts: {} }, { label: 'Small, 2 x 2 x 2 m', opts: { size: [2, 2, 2] } }, { label: 'Big, 14 x 6 x 10 m', opts: { size: [14, 6, 10] } }],
  notes: 'A clear yellow box with a film clapper in it. The clapper opens slowly and snaps shut. Step inside and the scene starts.',
});
