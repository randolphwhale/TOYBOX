import { Model, TAU, THREE, clamp, sstep, lathe, extrude, warp } from '../worldkit.js';
// Second round, plain: one big open album on a sky blue stand, a sticker on each page, a star turning above.
import { gold, RED, SKY, GRAPE } from './_plain.js';
import { toy, MARK, sticker } from './_p_waves.js';
const LEAN = 0.75, CY = 1.18, BW = 0.64, BH = 0.86; // tilt from flat, middle of the book, one page
const bow = (x) => 0.1 * Math.sin(clamp(Math.abs(x) / BW) * Math.PI) ** 0.8 + 0.02; // pages swell on both sides of the spine
// a thick page block, x away from the spine (s = side), y up the page, top at bow(x)
const block = (s, w, h, th, top = 0) => warp(new THREE.BoxGeometry(w, h, th, 6, 1, 1).translate(s * w / 2, 0, -th / 2), (v) => { if (v.z > -th / 2) v.z = bow(v.x) + top; }, 0.6);
const page = (s) => { const g = new THREE.PlaneGeometry(BW - 0.06, BH - 0.1, 6, 1).translate(s * (BW - 0.06) / 2, 0, 0); return warp(g, (v) => { v.z = bow(v.x) + 0.012; }, 0.6); };
export default {
  id: 'sticker_book', label: 'Sticker Book', family: 'Waves, stickers and boxes', size: [1.35, 2.3, 1],
  build() {
    const m = new Model(), P = toy(), b = m.node('book', [0, CY, 0.02], m.root, [LEAN - Math.PI / 2, 0, 0]);
    m.add(warp(lathe([[0, 0], [0.44, 0], [0.44, 0.1], [0.18, 0.26], [0.14, 0.6], [0.27, 0.98], [0.2, 1.0]], { seg: 12, fillet: 0.05, steps: 1, cos: 0.2 }), (v) => { v.y -= v.z * 0.93 * sstep(0.6, 0.95, v.y); }, 0.2), P, { tone: SKY, shade: (x, y) => 0.86 + 0.14 * sstep(0, 0.5, y) });
    m.add(extrude([[-BW - 0.04, -BH / 2, 0.1], [BW + 0.04, -BH / 2, 0.1], [BW + 0.04, BH / 2, 0.1], [-BW - 0.04, BH / 2, 0.1]], 0.12, { bevel: 0.04, bseg: 1, steps: 2 }), P, { in: b, p: [0, 0, -0.1], tone: RED });
    for (const s of [-1, 1]) m.add(block(s, BW - 0.04, BH - 0.1, 0.05), P, { in: b, tone: 0xfff3d6, ao: false, shade: (x) => 0.8 + 0.2 * sstep(0, 0.16, Math.abs(x)) });
    const stick = (k, x, sc, r, tone, node) => m.add(sticker(MARK[k](), tone, sc), P, { in: node, p: [x, 0, bow(x) + 0.018], r: [0, 0, r], ao: false });
    stick('heart', -0.31, 0.42, 0.12, 0xff5c93, b);
    const leaf = m.node('leafR', [0, 0, 0], b); m.add(page(1), P, { in: leaf, tone: 0xfffaf0, ao: false, shade: (x) => 0.8 + 0.2 * sstep(0, 0.16, x) }); stick('flower', 0.31, 0.44, -0.1, GRAPE, leaf);
    const spin = m.node('spin', [0, 2.03, 0]); m.add(extrude(starPts2(), 0.14, { bevel: 0.035, bseg: 1, round: 0, steps: 1 }), gold(), { in: spin, ao: false });
    return m.done({ ao: 0.3 });
  },
  animate(g, t) {
    const s = g.getObjectByName('spin'), k = (t % 4) / 4; s.rotation.y = t * TAU / 4; s.position.y = 2.03 + 0.05 * Math.sin(t * TAU / 2);
    g.getObjectByName('leafR').rotation.y = -0.4 * Math.sin(clamp(k / 0.5) * Math.PI) ** 2; // a breeze lifts the page
  },
  hitbox: [{ type: 'cylinder', size: [0.4, 0.9], pos: [0, 0, 0], note: 'stand' }, { type: 'box', size: [1.36, 0.24, 0.88], pos: [0, 1.02, 0], rot: [LEAN, 0, 0], note: 'album' }],
  notes: 'One big red album lying open on a sky blue stand, with a heart sticker on one page and a flower on the other. A breeze lifts the page and a golden star turns above it so Pip can find it from far away. The stand and the album are solid.',
};
function starPts2() { return MARK.star().map(([x, y]) => [x * 0.5, y * 0.5, 0]); }
