import { Model, TAU, sstep, smooth, rbox, extrude, ball, ring } from '../worldkit.js';
// Second round, plain: a little house front with a fat pitched roof and one painted door with a ringed planet: another world.
import { shine, plain, woodMat, YELLOW, WHITE } from './_plain.js';
import { spiral } from './_p_levelgates.js';
const W = 0.92, H = 2.7, HX = -0.88, HZ = 0.2, OPEN = -1.9, TH = 0.18;
function build({ state = 'closed', color = 0xf0464f } = {}) {
  const m = new Model(), roof = shine(0x22c3b4), open = state === 'open';
  m.add(smooth(extrude([[-1.4, 0, 0], [-W, 0, 0], [-W, H, 0], [W, H, 0], [W, 0, 0], [1.4, 0, 0], [1.26, 2.75, 0], [0, 3.4, 0], [-1.26, 2.75, 0]], 0.64, { bevel: 0.08, bseg: 1, steps: 1 }), 0.6), woodMat());
  // roof: one bowed chevron, thick at the ridge
  m.add(smooth(extrude([[-1.68, 2.5, 0.1], [-1.5, 2.44, 0.08], [-0.75, 2.93, 0], [0, 3.2, 0.2], [0.75, 2.93, 0], [1.5, 2.44, 0.08], [1.68, 2.5, 0.1], [1.62, 2.74, 0.12], [0.8, 3.3, 0], [0, 3.68, 0.3], [-0.8, 3.3, 0], [-1.62, 2.74, 0.12]], 0.96, { bevel: 0.09, bseg: 2, steps: 2 }), 0.6), roof);
  const d = m.node('door', [HX, 0, HZ], m.root, [0, open ? OPEN : 0, 0]), o = (x, y, z) => ({ in: d, p: [x - HX, y, z], ao: false });
  m.add(rbox(W * 2 - 0.03, H, TH, 0.05, { seg: 1 }), shine(color), { ...o(0, 0.03, 0), shade: (x, y) => 0.84 + 0.16 * sstep(0, 1.8, y) });
  m.add(ball(0.42, 12, 7, 1, 1, 0.42), shine(YELLOW), o(0, 1.6, TH / 2 + 0.05));
  const halo = ring(0, 0.7, 0.7, 0.09, 0.05, { n: 10, seg: 4, rings: 16 }); halo.rotateX(0.42); halo.scale(1, 1, 0.24); halo.rotateZ(0.38);
  m.add(halo, shine(WHITE), o(0, 1.6, TH / 2 + 0.16));
  if (open) {
    m.add(rbox(W * 2 + 0.06, H + 0.04, 0.1, 0.02, { seg: 1 }), roof, { p: [0, 0.02, -0.14], ao: false });
    const w = m.node('swirl', [0, 1.4, -0.14]); for (const s of [1, -1]) m.add(spiral(0.76), plain(0xe4fffa, { glow: 0.4 }), { in: w, p: [0, 0, s * 0.05], ao: false, shadow: false });
  }
  return m.done({ ao: 0.4 });
}
export default {
  id: 'link_door', label: 'Level Link Door', family: 'Level flow', size: [3.32, 3.6, 1.1], build,
  animate(g, t, { state } = {}) {
    if (state !== 'open') return;
    const d = g.getObjectByName('door'), s = g.getObjectByName('swirl'); if (d) d.rotation.y = OPEN + Math.sin(t * 1.3) * 0.05; if (s) s.rotation.z = (t % 7) / 7 * TAU;
  },
  variants: [{ label: 'Closed', opts: {} }, { label: 'Open', opts: { state: 'open' } }, { label: 'Another colour', opts: { color: 0x4a6fd8 } }],
  hitbox: ({ state } = {}) => {
    const c = Math.cos(OPEN), n = Math.sin(OPEN), L = -HX;
    return [
      ...[-1, 1].map((s) => ({ type: 'box', size: [0.46, H, 0.64], pos: [s * 1.15, 0, 0], note: 'post' })),
      { type: 'box', size: [3.2, 0.32, 0.96], pos: [0, 2.6, 0], note: 'eaves' }, { type: 'box', size: [1.7, 0.6, 0.96], pos: [0, 2.92, 0], note: 'ridge' },
      state === 'open' ? { type: 'box', size: [W * 2, H, TH], pos: [HX + c * L, 0, HZ - n * L], rot: [0, OPEN, 0], note: 'open door' } : { type: 'box', size: [W * 2, H, TH], pos: [0, 0, HZ], note: 'shut door' },
    ];
  },
  notes: 'A little front door under a fat teal roof, with a ringed planet on it, because it leads to another world you made. The door swings open on its left side and a slow white spiral waits inside. The paint colour can be changed.',
};
