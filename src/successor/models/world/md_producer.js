import { Model, V3, TAU, mix, clamp, sstep, lathe, tube } from '../worldkit.js';
// Second round, plain: one round pot, one giant radish. Moving node: 'crop' (use poseCrop(node, g): 0 = sprout, 1 = ripe and out of the soil).
import { shine, plain } from './_plain.js';
const SOIL = 0.72, R = 0.74, LEAF = 0x5fd24a, CROP = { berry: 0xf0467c, grape: 0x9a63e0, honey: 0xffa31f };
export function poseCrop(node, g, sq = 0) {
  const k = mix(0.42, 1, clamp(g)); node.scale.set(k * (1 - sq * 0.6), k * (1 + sq), k * (1 - sq * 0.6)); node.position.y = SOIL + mix(-0.2, 0.5, sstep(0, 1, g));
}
const leaf = (len, up) => tube([[0, 0, 0], [0, len * 0.5 * up, len * 0.12], [0, len * 0.88 * up, len * 0.42], [0, len * 0.86 * up, len * 0.85]], (v) => [0.12, 0.29, 0.37, 0.29, 0.1][Math.round(v * 4)], (v) => (v > 0.9 ? 0.05 : 0.09), { seg: 6, rings: 4, up: V3(0, 0, -1) });
export default {
  id: 'md_producer', label: 'Producer', family: 'Signs and shops', size: [3.8, 2.5, 3.8],
  build(opts = {}) {
    const m = new Model(), crop = shine(CROP[opts.color] ?? opts.color ?? CROP.berry), pot = shine(0xffd23c);
    m.add(lathe([[0.78, 0], [1.02, 0.2], [1.1, 0.46], [1.08, 0.62], [1.22, 0.65], [1.24, 0.8], [1.1, 0.9], [0.94, 0.7]], { seg: 16, fillet: 0, cos: 0.1 }), pot, { shade: (x, y) => 0.82 + 0.18 * sstep(0, 0.6, y) });
    m.add(lathe([[1.0, SOIL - 0.02], [0.6, SOIL + 0.05], [0, SOIL + 0.08]], { seg: 14, fillet: 0 }), plain(0xb8703f));
    const c = m.node('crop', [0, SOIL, 0]), o = { in: c, ao: false };
    m.add(lathe([[0, -0.95], [0.42, -0.66], [0.68, -0.28], [R, 0.04], [0.68, 0.34], [0.42, 0.57], [0, 0.63]], { seg: 14, fillet: 0, cos: -1 }), crop, { ...o, shade: (x, y) => 0.84 + 0.16 * sstep(-0.7, 0.4, y) });
    for (let i = 0; i < 3; i++) m.add(leaf(0.95, 0.72), shine(LEAF), { ...o, p: [0, 0.52, 0], r: [0, i / 3 * TAU + 0.4, 0] });
    m.add(lathe([[1.9, 0], [1.88, 0.06], [1.68, 0.06]], { seg: 26, fillet: 0 }), crop, { ao: false, shadow: false });
    const g = m.done({ ao: 0.4 }); this.animate(g, 0, opts); return g;
  },
  animate(g, t, opts = {}) {
    const c = g.getObjectByName('crop'), s = opts.state; let k, sq = 0.03 * Math.sin(t * TAU / 1.2), ripe = 0;
    if (s === 'empty') k = 0; else if (s === 'growing') k = 0.42; else if (s === 'ready') { k = 1; ripe = 1; }
    else { const u = ((t % 8) + 8) % 8; k = u < 0.4 ? 1 - sstep(0, 0.4, u) : sstep(0.8, 5.5, u); ripe = sstep(5.4, 5.8, u) * (1 - sstep(7.7, 8, u)); } // picked, grows, waits
    if (ripe) sq = mix(sq, 0.07 * Math.sin(t * TAU / 0.8), ripe);
    poseCrop(c, k, sq); c.rotation.z = 0.07 * ripe * Math.sin(t * TAU / 1.6);
  },
  variants: [{ label: 'Ready to pick', opts: { state: 'ready' } }, { label: 'Growing', opts: { state: 'growing' } }, { label: 'Just picked', opts: { state: 'empty' } }, { label: 'Grape', opts: { state: 'ready', color: 'grape' } }],
  hitbox: (opts = {}) => [
    { type: 'cylinder', size: [1.18, 0.86], pos: [0, 0, 0], note: 'solid pot, can be stood on' },
    ...(opts.state === 'empty' ? [] : [{ type: 'cylinder', size: opts.state === 'growing' ? [0.45, 0.35] : [0.7, 0.98], pos: [0, 0.8, 0], note: 'giant radish' }]),
    { type: 'cylinder', size: [1.9, 2], pos: [0, 0, 0], sensor: true, note: 'step inside the ring to pick' },
  ],
  notes: 'One round yellow pot with one giant radish that swells out of the soil. When it is ripe it bounces and sways; walk inside the flat ring to pick it. The pot is solid and the radish and ring take the colour of the product.',
};
