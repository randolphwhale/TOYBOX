import { Model, V3, lathe, extrude, tube, loft, rbox, turnUV, sstep } from '../worldkit.js';
// Second round, plain: a giant satchel with its handle up and a thick board on top to work on, and one hammer.
// Names the game looks up: benchBody (squash), benchHammer (pivot at the grip, taps on rotation.z).
import { shine, boardMat, woodMat, gold, RED } from './_plain.js';
const TOP = 1.06, TAN = 0xf59a45, HAM = [-0.3, TOP + 0.08, 0.2], REST = 2.7, LEAN = 0.26;
export default {
  id: 'satchel_bench', label: 'Satchel Bench', family: 'Cards, arcade, stealth and crafting', size: [2.6, 1.85, 1.4],
  build() {
    const m = new Model(), b = m.node('benchBody'), bag = shine(TAN), red = shine(RED);
    m.add(loft([[0, 1.02, 0.44, 0, 5], [0.12, 1.16, 0.55, 0, 5], [0.5, 1.2, 0.6, 0, 5], [0.95, 1.08, 0.52, 0, 5]], { seg: 20, rings: 5, capB: false }), bag, { in: b, shade: (x, y) => 0.84 + 0.18 * sstep(0, 0.6, y) });
    m.add(extrude([[-0.98, 0.42, 0.02], [-0.98, 0.05, 0.3], [-0.5, -0.22, 0.4], [0.5, -0.22, 0.4], [0.98, 0.05, 0.3], [0.98, 0.42, 0.02]], 0.14, { bevel: 0.05, steps: 2, bseg: 1 }), red, { in: b, p: [0, 0.52, 0.57] });
    for (const s of [-1, 1]) m.add(extrude([[-0.13, -0.16], [0.13, -0.16], [0.13, 0.16], [-0.13, 0.16]], 0.15, { bevel: 0.04, round: 0.03, steps: 1, bseg: 1 }), gold(), { in: b, p: [s * 0.42, 0.36, 0.62], ao: false });
    m.add(turnUV(rbox(2.6, 0.18, 1.36, 0.07, { seg: 1 })), boardMat(), { in: b, p: [0, TOP - 0.18, 0] });
    m.add(tube([[-0.5, TOP - 0.05, -0.42], [-0.5, 1.4, -0.42], [-0.3, 1.66, -0.42], [0, 1.72, -0.42], [0.3, 1.66, -0.42], [0.5, 1.4, -0.42], [0.5, TOP - 0.05, -0.42]], 0.12, 0.12, { seg: 7, rings: 11, up: V3(0, 0, 1), caps: false }), red, { in: b });
    const h = m.node('benchHammer', HAM, b, [0, REST, LEAN]); h.rotation.order = 'YZX';
    m.add(lathe([[0, 0], [0.07, 0], [0.06, 0.66]], { seg: 7, fillet: 0.02, steps: 1 }).rotateZ(-Math.PI / 2), woodMat(), { in: h, ao: false });
    m.add(lathe([[0, 0], [0.18, 0], [0.15, 0.2], [0.18, 0.4], [0, 0.4]], { seg: 10, fillet: 0.03, steps: 1 }).translate(0.64, -0.2, 0), shine(0x4a6fd8), { in: h, ao: false });
    return m.done({ ao: 0.4 });
  },
  animate(g, t, { state } = {}) {
    if (state !== 'making') return; const h = g.getObjectByName('benchHammer'), b = g.getObjectByName('benchBody'), k = (t * 1.6) % 1, up = Math.sin(Math.min(1, k * 1.15) * Math.PI), hit = Math.exp(-k * 8);
    h.rotation.z = LEAN + Math.max(0, up) * 0.9; b.scale.set(1 + hit * 0.012, 1 - hit * 0.025, 1 + hit * 0.012);
  },
  variants: [{ label: 'Resting', opts: {} }, { label: 'Making something', opts: { state: 'making' } }],
  hitbox: [{ type: 'box', size: [2.55, TOP, 1.32], note: 'bag and worktop, stand on it' }, { type: 'box', size: [1.2, 0.76, 0.24], pos: [0, TOP, -0.42], note: 'handle' }],
  notes: 'A giant satchel used as a workbench. Its red flap hangs down the front with two gold clasps, its handle stands up behind, and a thick board lies on top. When you make something the big hammer taps and the bag bounces.',
};
