import { Model, TAU, clamp, sstep, lathe, extrude, mix } from '../worldkit.js';
// Second round, plain: one fat up arrow built of blocks, one per level. Bought blocks are gold. Moving node: 'arrow' (hops and squashes on its foot).
import { shine, gold, GRAPE } from './_plain.js';
const FOOT = 0.26, Y1 = 1.36, TIP = 2.6, WS = 0.37, WH = 0.86;
const of = (o) => { const max = Math.round(clamp(o.max ?? 5, 1, 5)); return { max, lv: Math.round(clamp(o.level ?? 3, 0, max)) }; };
export default {
  id: 'md_upgrade_station', label: 'Upgrade Station', family: 'Signs and shops', size: [1.7, 2.85, 1.6],
  build(opts = {}) {
    const m = new Model(), { max, lv } = of(opts), todo = shine(0x68b8ff), done = gold();
    m.add(lathe([[0.8, 0], [0.8, 0.12], [0.62, FOOT], [0, FOOT]], { seg: 16, fillet: 0.05, steps: 1, cos: 0.2 }), shine(GRAPE));
    const a = m.node('arrow', [0, FOOT, 0]), n = max - 1, add = (pts, i) => m.add(extrude(pts, 0.56, { bevel: 0.05, steps: 3, bseg: 1 }), i < lv ? done : todo, { in: a, ao: false });
    for (let i = 0; i < n; i++) { const y0 = i * Y1 / n, y1 = (i + 1) * Y1 / n; add([[-WS, y0, 0], [WS, y0, 0], [WS, y1, 0], [-WS, y1, 0]], i); }
    const head = [[WH, Y1, 0.18], [0, TIP, 0.3], [-WH, Y1, 0.18]]; add(n ? head : [[-WS, 0, 0], [WS, 0, 0], [WS, Y1, 0], ...head, [-WS, Y1, 0]], n);
    return m.done({ ao: 0.35 });
  },
  animate(g, t, opts = {}) {
    const { max, lv } = of(opts), a = g.getObjectByName('arrow'), T = lv >= max ? 1.1 : 2.2, k = (((t % T) + T) % T) / 1.1, h = clamp((k - 0.2) / 0.5), air = 4 * h * (1 - h);
    const sq = k < 0.2 ? -0.14 * sstep(0, 0.2, k) : k < 0.7 ? mix(-0.14, 0.1, sstep(0.2, 0.32, k)) * (1 - sstep(0.4, 0.7, k)) : -0.12 * Math.sin(clamp((k - 0.7) / 0.3) * Math.PI);
    a.position.y = FOOT + 0.24 * air; a.scale.set(1 - sq * 0.5, 1 + sq, 1 - sq * 0.5); a.rotation.y = lv >= max ? TAU * sstep(0, 1, h) : 0;
  },
  variants: [{ label: 'Level 0 of 5', opts: { level: 0 } }, { label: 'Level 3 of 5', opts: { level: 3 } }, { label: 'Top level', opts: { level: 5 } }, { label: 'Level 1 of 3', opts: { level: 1, max: 3 } }],
  hitbox: [
    { type: 'cylinder', size: [0.78, FOOT], pos: [0, 0, 0], note: 'solid foot' }, { type: 'box', size: [0.74, Y1, 0.56], pos: [0, FOOT, 0], note: 'solid shaft' },
    { type: 'box', size: [1.36, 0.45, 0.56], pos: [0, FOOT + Y1, 0], note: 'arrow head' }, { type: 'box', size: [0.66, 0.6, 0.56], pos: [0, FOOT + Y1 + 0.45, 0], note: 'arrow tip' },
  ],
  notes: 'One fat up arrow made of toy blocks, one block for each level. Bought levels turn gold, so you can count them from both sides. The arrow hops on its foot, and at the top level it is all gold and spins.',
};
