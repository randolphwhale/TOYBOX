import { Model, M, V3, THREE, lathe, extrude, turnUV, shiftUV, warp, rbox, starPts, sstep } from '../worldkit.js';
// Second round, plain: a fat turned stand, a tipped wooden desk, one big open book.
// Nodes: `book` (hide it when it is taken) and, on a readable one, `page` (the loose right-hand leaf; pivot in the gutter, lift with rotation z).
// opts: book: false = bare desk; readable: true = the page lifts now and then, so players can tell it has something to read; color = the cover.
import { woodMat, shine, WHITE, RED, BLUE, YELLOW } from './_plain.js';
const TILT = 0.55, HUB = [0, 0.99, 0], PW = 0.255, PD = 0.37, Q = new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), TILT), CREAM = 0xfff6df, INK = 0x7d86cf;
const on = (x, y, z) => V3(x, y, z).applyQuaternion(Q).add(V3(...HUB)).toArray();
const hump = (u) => 0.04 + 0.07 * Math.sin(Math.min(1, u / 0.6) * Math.PI / 2) - 0.03 * u * u; // swell of the paper, gutter 0 to edge 1
// a shape drawn from the front, following the paper from u = a to b, pushed along the depth
function band(s, a, b, lo, hi, depth, n = 4) {
  const us = Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n), o = [...us.map((u) => [s * u * PW, lo == null ? 0.03 : hump(u) + lo]), ...us.map((u) => [s * u * PW, hump(u) + hi]).reverse()];
  return extrude(s > 0 ? o : o.reverse(), depth, { bevel: 0, round: 0 });
}
export default {
  id: 'home_f_base_lectern', label: 'Lectern', family: 'Furniture', size: [0.7, 1.25, 0.6],
  build(opts = {}) {
    const m = new Model(), wood = woodMat(), tip = (x, y, z) => ({ p: on(x, y, z), r: [TILT, 0, 0] });
    m.add(warp(lathe([[0, 0], [0.24, 0], [0.26, 0.05], [0.21, 0.12], [0.1, 0.18], [0.075, 0.3], [0.105, 0.52], [0.085, 0.75], [0.14, 0.92]], { seg: 12, fillet: 0, cos: 0.2 }), (v) => { if (v.y > 0.9) v.y -= v.z * Math.tan(TILT); }, 0.2), wood);
    m.add(shiftUV(turnUV(extrude([[-0.32, -0.25, 0.05], [0.32, -0.25, 0.05], [0.35, 0.2, 0.1], [0, 0.31, 0.3], [-0.35, 0.2, 0.1]], 0.09, { bevel: 0.03, bseg: 1, steps: 2 })), 0, 1.08).rotateX(-Math.PI / 2), wood, tip(0, -0.045, 0));
    m.add(turnUV(rbox(0.66, 0.1, 0.08, 0.03, { seg: 1 })), wood, tip(0, -0.03, 0.235)); // the lip that holds the book
    if (opts.book !== false) {
      const b = m.node('book', on(0, 0, -0.02), undefined, [TILT, 0, 0]), I = { in: b }, sheet = M(WHITE, { emissive: 0xfff0d8, glow: 0.12 });
      m.add(rbox(2 * PW + 0.08, 0.04, PD + 0.07, 0.018, { seg: 1 }), shine(opts.color ?? RED), I);
      for (const s of [-1, 1]) m.add(band(s, 0, 1, null, 0, PD), sheet, { ...I, tone: CREAM });
      m.add(extrude(starPts(0.095, 0.052), 0.02, { bevel: 0, round: 0 }), sheet, { ...I, p: [-PW * 0.55, hump(0.55) - 0.002, 0], r: [-Math.PI / 2, 0, 0], tone: YELLOW, ao: false });
      const P = opts.readable ? m.node('page', [0, 0.04, 0], b) : b, y = opts.readable ? -0.04 : 0, on1 = { in: P, ao: false, shadow: false };
      if (opts.readable) m.add(band(1, 0.02, 1.03, 0, 0.012, PD + 0.005), sheet, { ...on1, p: [0, y, 0], tone: CREAM });
      for (const [z, e] of [[-0.105, 0.86], [0, 0.86], [0.105, 0.58]]) m.add(band(1, 0.24, e, 0.002, opts.readable ? 0.017 : 0.005, 0.042, 2), sheet, { ...on1, p: [0, y, z], tone: INK }); // three fat lines of writing
    }
    return m.done({ ao: 0.35 });
  },
  animate(g, t) { const p = g.getObjectByName('page'), k = ((t % 3.2) + 3.2) % 3.2; if (p) p.rotation.z = 0.75 * sstep(0.2, 0.9, k) * (1 - sstep(1.1, 1.7, k)) + 0.1 * Math.sin(Math.max(0, k - 1.7) * 9) * Math.max(0, 1 - Math.max(0, k - 1.7) / 0.35) * (k > 1.7 ? 1 : 0); },
  variants: [{ label: 'Open book', opts: {} }, { label: 'Readable, page lifts', opts: { readable: true } }, { label: 'Blue book', opts: { color: BLUE } }, { label: 'No book', opts: { book: false } }],
  hitbox: (opts = {}) => [
    { type: 'cylinder', size: [0.25, 0.14], pos: [0, 0, 0], note: 'foot' },
    { type: 'cylinder', size: [0.11, 0.8], pos: [0, 0.14, 0], note: 'stand' },
    { type: 'box', size: [0.68, opts.book === false ? 0.09 : 0.18, 0.54], pos: on(0, -0.09, -0.02), rot: [TILT, 0, 0], note: 'desk' + (opts.book === false ? '' : ' and book') },
  ],
  notes: 'A stout wooden reading stand with one big book lying open at the middle: a star on one page, writing on the other. A maker can make it readable, and then the page lifts now and then to show it. The book can be blue or red, or taken away.',
};
