import { Model, V3, TAU, extrude, rectPts, lathe, metreUV, skinGrid } from '../worldkit.js';
// Second round, plain: one fat striped awning over a bowed wooden counter, one coin on the front.
import { shine, boardMat, WHITE } from './_plain.js';
import { coin } from './_p_market.js';
const ROOF = { berry: 0xf0464f, sky: 0x3f9bf0, sunny: 0xffb81f };
// awning seen from the side: [z, y, width of the stripe there]
const SIDE = [[-1.2, 2.62, 0.92], [-1.12, 2.98, 1], [-0.72, 3.3, 1], [-0.1, 3.22, 1], [0.6, 2.88, 1], [1.06, 2.68, 1], [1.24, 2.48, 0.98], [1.27, 2.3, 0.8], [1.27, 2.2, 0.42]];
const CUT = [[-1, -0.5], [1, -0.5], [1, 0.15], [0.55, 1], [-0.55, 1], [-1, 0.15]], N = 5, W = 3.2;
function stripe(i) { // one puffy band, back to front, with a round tongue
  const n = SIDE.length - 1, hw = W / N / 2, x0 = (i - (N - 1) / 2) * hw * 2;
  return skinGrid(CUT.length, n, (u, v) => {
    const j = Math.round(v * n), [z, y, w] = SIDE[j], a = SIDE[Math.max(0, j - 1)], b = SIDE[Math.min(n, j + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), [cx, cn] = CUT[Math.round(u * CUT.length) % CUT.length];
    const T = 0.1 * cn; return V3(x0 + cx * hw * w, y + (b[0] - a[0]) / l * T, z - (b[1] - a[1]) / l * T);
  }, { capA: true, capB: true });
}
function slab(hw, z0, z1, bow, h, bevel) { // counter plan with a swelling front, h high
  const o = [[hw, -z0, 0.04], [-hw, -z0, 0.04], [-hw, -z1, 0.12]]; for (let i = 1; i < 6; i++) { const x = i / 3 - 1; o.push([x * hw, -z1 - bow * (1 - x * x), 0]); } o.push([hw, -z1, 0.12]);
  return metreUV(extrude(o, h, { bevel, steps: 1, bseg: 1 }).rotateX(-Math.PI / 2).translate(0, h / 2, 0));
}
export default {
  id: 'vendor_stall', label: 'Vendor Stall', family: 'Signs and shops', size: [3.2, 3.4, 2.7],
  build({ color = 'berry' } = {}) {
    const m = new Model(), wood = boardMat(), white = shine(WHITE), paint = shine(ROOF[color] ?? color);
    m.add(slab(1.42, 0.24, 0.8, 0.18, 1, 0.04), wood);
    m.add(slab(1.56, 0.14, 0.9, 0.2, 0.18, 0.06).translate(0, 0.96, 0), white, { shadow: false });
    m.add(extrude(rectPts(2.9, 2.85, 0, 1.425), 0.16, { bevel: 0.05, round: 0, bseg: 1 }), wood, { p: [0, 0, -1.02] });
    for (const s of [-1, 1]) m.add(lathe([[0.12, 0], [0.12, 1.72]], { seg: 8, fillet: 0 }), wood, { p: [s * 1.38, 1.1, 0.78] });
    const top = m.node('awning', [0, 2.6, 0]);
    for (let i = 0; i < N; i++) m.add(stripe(i).translate(0, -2.6, 0), i % 2 ? white : paint, { in: top });
    coin(m, 0.36, { p: [0, 0.52, 1.0] }, { both: false });
    return m.done({ ao: 0.4 });
  },
  animate(g, t) { const a = g.getObjectByName('awning'); a.scale.set(1, 1 + 0.025 * Math.sin(t * TAU / 2.4), 1); },
  variants: [{ label: 'Berry', opts: { color: 'berry' } }, { label: 'Sky', opts: { color: 'sky' } }, { label: 'Sunny', opts: { color: 'sunny' } }],
  hitbox: [
    { type: 'box', size: [3.12, 1.14, 0.9], pos: [0, 0, 0.59], note: 'solid counter, can be stood on' },
    { type: 'box', size: [2.9, 2.9, 0.16], pos: [0, 0, -1.02], note: 'solid back wall' },
    { type: 'box', size: [3.2, 0.16, 2.0], pos: [0, 2.96, 0.24], rot: [0.36, 0, 0], bouncy: true, note: 'awning: bounce on it' },
  ],
  notes: 'A fat striped awning over a bowed wooden counter with one coin on the front, so it says shop from far away. The awning breathes softly and is bouncy to land on. The counter and the back wall are solid, and the space behind the counter is free for a shopkeeper.',
};
