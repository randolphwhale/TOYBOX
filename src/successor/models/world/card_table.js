import { Model, lathe, extrude, clamp } from '../worldkit.js';
// Second round, plain: a plump wooden table with a coloured felt, two rival cards and two red stools.
import { plain, woodMat, RED, GRAPE } from './_plain.js';
import { card, toy, CARD } from './_p_cards.js';
const FELT = { felt: 0x2fb866, wood: 0xffa94a, night: 0x6a6cf0 }, TOP = 0.86, CZ = 0.235, CX = -0.36;
const slab = (w, d, r) => [[-w / 2, -d / 2, r], [w / 2, -d / 2, r], [w / 2, d / 2, r], [-w / 2, d / 2, r]];
export default {
  id: 'card_table', label: 'Scuffle Table', family: 'Cards, arcade, stealth and crafting', size: [2, 1, 2.6],
  build({ table = 'felt' } = {}) {
    const m = new Model(), wood = woodMat(), lie = [-Math.PI / 2, 0, 0];
    m.add(extrude(slab(2, 1.2, 0.3), 0.2, { bevel: 0.07, steps: 2, bseg: 1 }), wood, { p: [0, TOP - 0.11, 0], r: lie });
    m.add(extrude(slab(1.72, 0.92, 0.2), 0.03, { bevel: 0, steps: 2 }), plain(FELT[table] ?? FELT.felt), { p: [0, TOP - 0.005, 0], r: lie, shadow: false });
    for (const s of [-1, 1]) m.add(lathe([[0.27, 0], [0.25, 0.07], [0.12, 0.2], [0.12, 0.45], [0.24, 0.68]], { seg: 9, fillet: 0, steps: 1, cos: 0 }), wood, { p: [s * 0.55, 0, 0] });
    for (const s of [-1, 1]) {
      const n = m.node(s > 0 ? 'cardA' : 'cardB', [CX, TOP + 0.03, s * CZ], null, [0, s > 0 ? 0 : Math.PI, 0]);
      card(m, s > 0 ? CARD.red : CARD.blue, 0.36, 0.42, 0.05, { in: n, r: lie, ao: false }, 1);
      m.add(lathe([[0.2, 0], [0.12, 0.12], [0.11, 0.26], [0.26, 0.35], [0.28, 0.41], [0.22, 0.48], [0, 0.51]], { seg: 12, fillet: 0, steps: 1, cos: 0.1 }), toy(), { tone: RED, p: [0, 0, s * 1.02] });
    }
    card(m, GRAPE, 0.42, 0.56, 0.13, { p: [0.42, TOP + 0.075, 0], r: lie, ao: false }, 1); // the deck
    return m.done({ ao: 0.4 });
  },
  animate(g, t) { // the rivals hop at each other in turn
    for (const [n, s, o] of [['cardA', 1, 0], ['cardB', -1, 1.1]]) { const u = clamp((((t - o) % 2.8 + 2.8) % 2.8) / 0.55), c = g.getObjectByName(n), h = Math.sin(u * Math.PI); c.position.y = TOP + 0.03 + h * 0.3; c.position.z = s * (CZ - h * 0.08); c.rotation.x = Math.sin(u * Math.PI) * 0.7; }
  },
  variants: [{ label: 'Green felt', opts: { table: 'felt' } }, { label: 'Caramel', opts: { table: 'wood' } }, { label: 'Night', opts: { table: 'night' } }],
  hitbox: [{ type: 'box', size: [2, 0.2, 1.2], pos: [0, TOP - 0.2, 0], note: 'table top' }, { type: 'box', size: [1.5, TOP - 0.2, 0.4], pos: [0, 0, 0], note: 'legs' }, ...[1, -1].map((s) => ({ type: 'cylinder', size: [0.26, 0.5], pos: [0, 0, s * 1.02], note: 'stool, stand on it' }))],
  notes: 'A plump wooden table with a felt top, one big card for each player, a purple deck and two red stools. The two cards take turns to hop at each other. The three versions only change the colour of the felt.',
};
