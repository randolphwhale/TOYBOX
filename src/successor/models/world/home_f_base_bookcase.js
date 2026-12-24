import { Model, V3, mix, smooth, metreUV, skinGrid, extrude, rbox, rectPts, turnUV, shiftUV, sstep } from '../worldkit.js';
// Second round, plain: one bow-topped wooden case, a teal back, a few fat books.
// Nodes: `shelf0` (bottom) .. `shelf2` (top) = the books of one shelf, to hide when they are taken. opts.fill: 'full' | 'half' | 'empty'.
import { woodMat, shine, RED, BLUE, YELLOW, WHITE } from './_plain.js';
const F = 0.09, D = 0.42, TEAL = 0x2fc4b2, SHELF = [0.13, 0.67, 1.2]; // F = thickness of the case; SHELF = height of the three boards
// the case, one loop of [outer x, y, inner x, y]: floor, side, soft shoulder, bowed head
const HALF_LOOP = [[0.5, 0, 0.41, SHELF[0]], [0.5, 1.54, 0.41, 1.5], [0.465, 1.65, 0.38, 1.57], [0.37, 1.72, 0.31, 1.62], [0.13, 1.79, 0.11, 1.685]];
const LOOP = [...HALF_LOOP, ...HALF_LOOP.map(([a, b, c, d]) => [-a, b, -c, d]).reverse()];
function frame() { // a fat strip with rounded edges, swept round the loop
  const n = LOOP.length, e = 0.36, r = 0.035, h = D / 2, sec = [[e, h], [1 - e, h], [1, h - r], [1, r - h], [1 - e, -h], [e, -h], [0, r - h], [0, h - r]];
  const g = smooth(metreUV(skinGrid(8, n, (u, v) => { const [ox, oy, ix, iy] = LOOP[Math.round(v * n) % n], [k, z] = sec[Math.round(u * 8) % 8]; return V3(mix(ix, ox, k), mix(iy, oy, k), z); })), 0.3);
  shiftUV(g, 0.42, 0.18); // the grain runs down the posts, not across the head; lying faces stay calm
  const N = g.attributes.normal, U = g.attributes.uv; for (let i = 0; i < N.count; i += 3) if (Math.abs(N.getY(i) + N.getY(i + 1) + N.getY(i + 2)) > 1.2) for (let j = i; j < i + 3; j++) U.setXY(j, 0.02, 1.08);
  return g;
}
// [width, height, colour, lean]; every shelf starts at the left wall
const R = RED, B = BLUE, Y = YELLOW;
const FULL = [[[0.2, 0.4, B], [0.16, 0.33, Y], [0.2, 0.42, R], [0.17, 0.36, B, 0.2]], [[0.17, 0.36, R], [0.21, 0.41, Y], [0.17, 0.34, B, 0.22]], [[0.2, 0.33, Y], [0.17, 0.4, B], [0.2, 0.35, R]]];
const HALF = [FULL[0].slice(0, 2), FULL[1].slice(0, 1), FULL[2].slice(0, 2)];
export default {
  id: 'home_f_base_bookcase', label: 'Bookcase', family: 'Furniture', size: [1, 1.8, 0.42],
  build(opts = {}) {
    const m = new Model(), wood = woodMat(), toy = shine(WHITE, { glow: 0 });
    m.add(frame(), wood);
    m.add(extrude(LOOP.map(([a, b, c, d]) => [mix(c, a, 0.12), mix(d, b, 0.12)]), 0.08, { bevel: 0, round: 0 }), shine(TEAL, { glow: 0.35 }), { p: [0, 0, -0.15], ao: false });
    for (const y of SHELF.slice(1)) m.add(turnUV(rbox(0.86, 0.08, 0.36, 0.025, { seg: 1 })), wood, { p: [0, y - 0.08, 0.005] });
    const set = { full: FULL, half: HALF }[opts.fill ?? 'full'];
    if (set) set.forEach((row, i) => {
      const n = m.node('shelf' + i, [0, SHELF[i], 0]); let x = -0.5 + F + (i === 2 ? 0.03 : 0.01);
      for (const [w, h, c, lean = 0] of row) { // a leaning book rests its low corner on the board and its shoulder on the one before
        const g = extrude(rectPts(w, h, w / 2, h / 2), 0.25, { bevel: 0.03, bseg: 1, round: 0 });
        m.add(g, toy, { in: n, tone: c, ao: false, p: [x + (lean ? h * Math.sin(lean) : 0), 0, 0.03], r: [0, 0, lean], shade: (a, y) => 0.84 + 0.16 * sstep(0, 0.3, y) });
        x += w + 0.005;
      }
    });
    return m.done({ ao: 0.35 });
  },
  variants: [{ label: 'Full', opts: { fill: 'full' } }, { label: 'Half full', opts: { fill: 'half' } }, { label: 'Empty', opts: { fill: 'empty' } }],
  hitbox: [{ type: 'box', size: [1, 1.66, 0.42], pos: [0, 0, 0], note: 'case' }, { type: 'box', size: [0.7, 0.12, 0.42], pos: [0, 1.66, 0], note: 'bowed head' }],
  notes: 'A plump wooden case with a gently bowed top and a teal back, holding a few fat books in red, blue and yellow. It is solid and Lad can stand on it. The books of each shelf can be taken away on their own.',
};
