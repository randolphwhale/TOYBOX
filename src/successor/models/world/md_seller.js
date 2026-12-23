import { Model, TAU, clamp, sstep, lathe, extrude, rectPts, warp } from '../worldkit.js';
// Second round, plain: a giant toy cash register with one big coin on top. Moving nodes: 'drawer' (slides out along z), 'coin' (hops and turns).
import { shine, gold, WHITE } from './_plain.js';
import { coin } from './_p_market.js';
const BODY = { teal: 0x22c2ae, berry: 0xff5a7a, grape: 0x9a63e0 }, PAD = [0, 0, 1.9], CY = 2.12, OUT = 0.42, KY = 1.22;
const block = (w, h, d, bevel) => extrude(rectPts(w, h), d, { bevel, round: 0, bseg: 1 });
export default {
  id: 'md_seller', label: 'Seller', family: 'Signs and shops', size: [2.9, 2.75, 3.9],
  build({ color = 'teal' } = {}) {
    const m = new Model(), body = shine(BODY[color] ?? color), white = shine(WHITE);
    // side view [front, up]: low front with the drawer, sloping key bed, plump top
    const side = [[0.56, 0, 0.08], [0.6, 1.62, 0.2], [0.1, 1.62, 0.2], [-0.62, 0.82, 0.16], [-0.64, 0, 0.08]]; // side view [back, up]: a plump wedge
    const g = extrude(side.reverse(), 2.7, { bevel: 0.14, steps: 2, bseg: 1 }).rotateY(Math.PI / 2);
    m.add(warp(g, (v) => { v.x *= 1.06 - 0.1 * v.y; }, 0.5), body, { shade: (x, y) => 0.86 + 0.14 * sstep(0, 0.9, y) });
    const dr = m.node('drawer', [0, 0.12, 0]);
    m.add(block(2.2, 0.54, 0.22, 0.05), gold(), { in: dr, p: [0, 0.27, 0.65], ao: false });
    m.add(block(2, 0.4, 0.8, 0.04), gold(), { in: dr, p: [0, 0.24, 0.18], ao: false });
    for (const x of [-0.72, 0, 0.72]) m.add(block(0.52, 0.46, 0.24, 0.07).rotateX(-Math.PI / 2), white, { p: [x, KY + 0.013, 0.295], r: [0.838, 0, 0], ao: false });
    coin(m, 0.6, { in: m.node('coin', [0, CY, -0.28]) });
    m.add(lathe([[1.4, 0], [1.36, 0.07], [0, 0.07]], { seg: 24, fillet: 0 }), white, { tone: 0xffcf30, p: PAD, ao: false });
    return m.done({ ao: 0.35 });
  },
  animate(g, t) { // ding: the drawer shoots out, the coin hops and turns once
    const k = (((t - 0.2) % 3) + 3) % 3, n = (q) => g.getObjectByName(q), h = clamp((k - 0.15) / 0.75);
    n('drawer').position.z = OUT * (k < 1.7 ? sstep(0.1, 0.24, k) * (1 + 0.12 * Math.sin((k - 0.1) * 22) * Math.exp(-6 * Math.max(0, k - 0.1))) : 1 - sstep(1.7, 2, k));
    const c = n('coin'), sq = h >= 1 ? 0.14 * Math.exp(-7 * (k - 0.9)) * Math.cos((k - 0.9) * 20) : 0;
    c.position.y = CY - 0.6 * sq + 0.75 * 4 * h * (1 - h) * 0.55; c.rotation.y = TAU * sstep(0, 1, h); c.scale.set(1 + sq * 0.5, 1 - sq, 1);
  },
  variants: [{ label: 'Teal', opts: { color: 'teal' } }, { label: 'Berry', opts: { color: 'berry' } }, { label: 'Grape', opts: { color: 'grape' } }],
  hitbox: [
    { type: 'box', size: [2.8, 0.95, 1.36], pos: [0, 0, 0.03], note: 'solid register' }, { type: 'box', size: [2.5, 0.67, 0.6], pos: [0, 0.95, -0.3], note: 'solid top, can be stood on' },
    { type: 'cylinder', size: [1.4, 0.07], pos: PAD, note: 'flat selling pad' }, { type: 'cylinder', size: [1.7, 2], pos: PAD, sensor: true, note: 'stand on the pad to sell what you carry' },
  ],
  notes: 'A giant toy cash register with one big coin on top and a yellow pad in front. The drawer shoots out while the coin hops and turns. Stand on the pad to sell what you carry; the register is solid and the pad is flat.',
};
