import { Model, M, rbox, lathe, turnUV, sstep, picture, TAU } from '../worldkit.js';
// Second round, plain: a fat domed red roof over one broad wooden board with three big notes.
import { woodMat, boardMat, shine, plain, RED } from './_plain.js';
import { slab, POST } from './_p_village.js';
const PX = 0.68, TOP = 1.66;
const NOTES = [[-0.27, 1.2, 0.54, 0.74, 0.05, 0xfffdf4], [0.31, 1.4, 0.44, 0.36, -0.07, 0xff7fae], [0.29, 0.96, 0.42, 0.4, 0.06, 0x3fa8ff]]; // x, y, w, h, tilt, colour
// the one written note: a heading and three fat lines, so it says news and not colour samples
const news = () => picture('noticeboard2_news', 64, 88, (g, w, h) => { g.fillStyle = '#fffdf4'; g.fillRect(0, 0, w, h); g.lineCap = 'round'; for (const [y, l, c, k] of [[17, 40, '#f0464f', 11], [39, 46, '#8d86b8', 6], [54, 46, '#8d86b8', 6], [69, 28, '#8d86b8', 6]]) { g.strokeStyle = c; g.lineWidth = k; g.beginPath(); g.moveTo(9, y); g.lineTo(9 + l, y); g.stroke(); } });
// plump roof seen from the front: a dome with soft drooping ends
const roof = () => { const n = 8, up = Array.from({ length: n + 1 }, (_, i) => { const x = 1 - 2 * i / n; return [x * 0.92, 0.2 + 0.34 * (1 - x * x), i % n ? 0 : 0.12]; }); return [[-0.92, -0.06, 0.1], [-0.6, 0.02, 0.1], [0.6, 0.02, 0.1], [0.92, -0.06, 0.1], ...up]; };
export default {
  id: 'home_noticeboard', label: 'Noticeboard', family: 'Signs and shops', size: [1.6, 2.2, 0.4],
  build() {
    const m = new Model();
    for (const s of [-1, 1]) m.add(lathe([[0, 0], [0.19, 0], [0.13, 0.3, 0.12], [0.12, TOP + 0.1]], { seg: 10, fillet: 0.03, steps: 1, cos: 0.2 }), woodMat(POST), { p: [s * PX, 0, 0] });
    m.add(turnUV(rbox(1.3, 1.2, 0.14, 0.05, { seg: 1 })), boardMat(), { p: [0, 0.55, 0] });
    m.add(slab(roof(), 0.6, { bevel: 0.1 }), shine(RED), { p: [0, TOP, 0], shade: (x, y, z, nx, ny) => 0.86 + 0.14 * sstep(-0.6, 0.6, ny) });
    NOTES.forEach(([x, y, w, h, tilt, c], i) => { // crisp paper slabs; only the written one is loose and flutters
      const g = slab([[-w / 2, -h, 0], [w / 2, -h, 0], [w / 2, 0, 0], [-w / 2, 0, 0]], 0.05, { bevel: 0.015, steps: 1 }), at = [x, y + h / 2, 0.075];
      if (i) { m.add(g, plain(0xffffff, { glow: 0.12 }), { p: [x, at[1], 0.09], r: [0, 0, tilt], tone: c, ao: false }); return; }
      const P = g.attributes.position, U = g.attributes.uv; for (let k = 0; k < P.count; k++) U.setXY(k, P.getX(k) / w + 0.5, P.getY(k) / h + 1);
      m.add(g, M(0xffffff, { tex: news(), glow: 0.2 }), { in: m.node('note', at, m.root, [0, 0, tilt]), p: [0, 0, 0.02], ao: false });
    });
    return m.done({ ao: 0.4 });
  },
  animate(g, t) { const n = g.getObjectByName('note'); if (n) n.rotation.x = -0.08 - 0.08 * Math.sin(t * TAU / 3); },
  variants: [],
  hitbox: [
    { type: 'box', size: [1.62, 1.66, 0.26], pos: [0, 0, 0], note: 'posts and board' },
    { type: 'box', size: [1.84, 0.38, 0.6], pos: [0, 1.62, 0], note: 'roof, stand on it' }, { type: 'box', size: [1.1, 0.2, 0.6], pos: [0, 2.0, 0], note: 'top of the roof' },
  ],
  notes: 'A fat domed red roof over one broad wooden board with three big notes. The written note lifts a little in the wind. Posts, board and roof are solid.',
};
