import { Model, V3, TAU, clamp, sstep, lathe, tube, warp } from '../worldkit.js';
// Second round, plain: one round floor in a fat rim that is half blue (yours) and half red (theirs), a round spot for each pet, one big paw.
// Nodes `ringYou`, `ringFoe`: the spots, at z = -3.1 and +3.1 where the game stands the pets.
import { shine, plain, BLUE, RED } from './_plain.js';
import { pawFlat } from './_p_pets.js';
const FIELD = { grass: [0x8fdc52, 0xc6f58c], sand: [0xf7cf7c, 0xffeab4], water: [0x5cc4ee, 0xa8e8ff], cave: [0xa593e8, 0xd0c4ff], snow: [0xdcebff, 0xffffff], sky: [0xffbfe2, 0xffe6f5] };
const TOP = 0.16, SLOT = 3.1, R = 6.2;
const half = (s) => { // half ring with round ends, fattest in the middle of the arc
  const fat = (v) => Math.sqrt(clamp(1 - (Math.abs(v - 0.5) * 2) ** 14, 0.01, 1)) * (0.8 + 0.2 * Math.sin(v * Math.PI));
  return warp(tube(Array.from({ length: 19 }, (_, i) => { const a = 0.03 + i / 18 * (Math.PI - 0.06); return V3(Math.cos(a) * R, 0.1, s * Math.sin(a) * R); }), (v) => 0.4 * fat(v), (v) => 0.24 * fat(v), { seg: 6, rings: 20 }), (v) => { v.y = Math.max(0, v.y); });
};
export default {
  id: 'bt_arena', label: 'Battle Pad', family: 'Pets, quests and exploration', size: [13.2, 0.3, 13.2],
  build(opts = {}) {
    const m = new Model(), [floor, mark] = FIELD[opts.surface] || FIELD.grass, flat = { ao: false };
    m.add(lathe([[R, 0], [R, TOP], [4.2, TOP], [0, TOP]], { seg: 28, fillet: 0, steps: 1 }), plain(floor), { ...flat, shade: (x, y, z) => 1.04 - 0.1 * sstep(4, 6.2, Math.hypot(x, z)) });
    m.add(pawFlat(2.5, 8), plain(mark), { ...flat, p: [0, TOP + 0.012, 0.1], shadow: false });
    for (const [s, c, n] of [[-1, BLUE, 'ringYou'], [1, RED, 'ringFoe']]) {
      m.add(half(s), shine(c), flat);
      m.add(lathe([[1.15, 0], [1.05, 0.07], [0, 0.07]], { seg: 18, fillet: 0.03, steps: 1 }), shine(c), { in: m.node(n, [0, TOP - 0.01, s * SLOT]), ...flat, shadow: false });
    }
    return m.done({ ao: 0 });
  },
  animate(g, t, { state } = {}) { // in a battle the spot of the pet whose turn it is beats
    for (const [n, ph] of [['ringYou', 0], ['ringFoe', 1.5]]) { const k = (((t - ph) % 3) + 3) % 3, b = state === 'battle' && k < 1.5 ? Math.abs(Math.sin(k / 1.5 * TAU)) : 0; g.getObjectByName(n).scale.set(1 + 0.12 * b, 1 + b, 1 + 0.12 * b); }
  },
  variants: [{ label: 'Grass', opts: {} }, { label: 'Sand', opts: { surface: 'sand' } }, { label: 'Water', opts: { surface: 'water' } }, { label: 'Cave', opts: { surface: 'cave' } }, { label: 'Snow, battle on', opts: { surface: 'snow', state: 'battle' } }, { label: 'Sky', opts: { surface: 'sky' } }],
  hitbox: [{ type: 'cylinder', size: [6.6, TOP], pos: [0, 0, 0], note: 'flat floor, one low step up' }],
  notes: 'A round floor in one fat shiny rim. The blue half is yours and the red half is theirs, with a round spot in the same colour for each pet. In a battle the spot of the pet whose turn it is beats. The six looks only change the floor colour.',
};
