import { Model, lathe, extrude, ring, warp, starPts, clamp } from '../worldkit.js';
// Second round, plain: a fat ring binder lying open on a flared stand, one big card turning above it.
import { shine, gold, woodMat, GRAPE } from './_plain.js';
import { card, toy, CARD } from './_p_cards.js';
const box = (w, h, r) => [[-w / 2, -h / 2, r], [w / 2, -h / 2, r], [w / 2, h / 2, r], [-w / 2, h / 2, r]];
const TILT = 0.5, Y = 1.12, V = 0.09, SPIN = 2.0;
export default {
  id: 'card_binder', label: 'Binder Station', family: 'Cards, arcade, stealth and crafting', size: [1.4, 2.3, 1.1],
  build() {
    const m = new Model();
    m.add(warp(lathe([[0.5, 0], [0.46, 0.1], [0.17, 0.28], [0.15, 0.75], [0.3, 1.1]], { seg: 12, fillet: 0.08, steps: 1, cos: 0 }), (v) => { v.y -= v.z * Math.tan(TILT) * clamp((v.y - 0.6) / 0.5); }, 0), woodMat()); // the top leans with the book
    const b = m.node('book', [0, Y, 0], null, [TILT, 0, 0]); // lies towards the reader at +Z
    for (const s of [-1, 1]) {
      const at = (x, y, z) => [s * x * Math.cos(V) - y * Math.sin(s * V), y * Math.cos(V) + x * Math.sin(V), z];
      m.add(extrude(box(0.7, 0.98, 0.09), 0.1, { bevel: 0.035, steps: 1, bseg: 1 }), shine(GRAPE), { in: b, p: at(0.35, 0.05, 0), r: [-Math.PI / 2, -s * V, 0], order: 'XYZ' });
      m.add(extrude(box(0.6, 0.84, 0.05), 0.1, { bevel: 0, steps: 1 }), toy(), { tone: 0xfff3d8, in: b, p: at(0.33, 0.11, 0), r: [-Math.PI / 2, -s * V, 0], order: 'XYZ', ao: false });
      const T = s < 0 ? [CARD.red, CARD.yellow, CARD.blue, CARD.red] : [CARD.blue, CARD.red, CARD.yellow, 0xecdcc0];
      T.forEach((c, i) => card(m, c, 0.21, 0.31, 0.03, { in: b, p: at(0.36 + (i % 2 ? 0.125 : -0.125) * s, 0.165, i < 2 ? -0.19 : 0.19), r: [-Math.PI / 2, -s * V, 0], order: 'XYZ', ao: false }));
    }
    for (const z of [-0.24, 0.24]) m.add(ring(0, 0.1, 0.1, 0.035, 0.035, { n: 8, seg: 5, rings: 8 }).rotateX(Math.PI / 2), toy(), { tone: CARD.yellow, in: b, p: [0, 0.14, z], ao: false });
    const spin = m.node('spin', [0, SPIN, 0]);
    m.add(extrude([[-0.21, -0.28], [0.21, -0.28], [0.21, 0.28], [-0.21, 0.28]], 0.09, { bevel: 0.02, round: 0.07, steps: 2, bseg: 1 }), gold(), { in: spin, ao: false });
    m.add(extrude(starPts(0.15, 0.08), 0.13, { bevel: 0.02, round: 0, bseg: 1 }), shine(0xffffff), { in: spin, ao: false });
    return m.done({ ao: 0.4 });
  },
  animate(g, t) { const s = g.getObjectByName('spin'); s.rotation.y = Math.sin(t * 1.4) * 0.6; s.position.y = SPIN + Math.sin(t * 2.8) * 0.05; },
  hitbox: [{ type: 'cylinder', size: [0.46, 0.2], note: 'foot' }, { type: 'cylinder', size: [0.2, 0.85], pos: [0, 0.2, 0], note: 'stand' }, { type: 'box', size: [1.4, 0.18, 0.98], pos: [0, Y, 0], rot: [TILT, 0, 0], note: 'open binder' }],
  notes: 'A fat purple ring binder lying open on a flared wooden stand, tilted towards the reader. Big coloured cards fill its pages and one place is still empty. A gold card floats above so you can spot it from far away.',
};
