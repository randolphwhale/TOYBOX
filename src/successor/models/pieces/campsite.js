import { Model, M, THREE, TAU, lathe, pillow, rbox, rng, tint, V3 } from '../worldkit.js';
import { crisp } from './_craft.js';
import { wood } from './_scenery_craft.js';
import { addFire, burn } from '../r3/_hazards_fire.js';
// A bedroll laid out beside a small campfire: a ring of stones, three logs leaning together, and the game's own fire.
// Nodes: `flame`.
const BLANKET = 0x3f74dc, LINEN = 0xfbf1df, STONE = 0xa9a69c, LOG = 0x8a5230, FX = 0.72, BX = -0.72;
const hex = (c, d) => new THREE.Color(c ?? d).getHex();
// a stone: a box with its corners cut, a little different each time
function stone(r, seed) { const R = rng(seed * 97 + 5), g = new THREE.DodecahedronGeometry(r, 0), P = g.attributes.position, by = new Map(); for (let i = 0; i < P.count; i++) { const k = [P.getX(i), P.getY(i), P.getZ(i)].map((v) => Math.round(v * 1e3)).join(); if (!by.has(k)) by.set(k, 0.88 + R() * 0.2); const f = by.get(k); P.setXYZ(i, P.getX(i) * f * 1.12, Math.max(-r * 0.55, P.getY(i) * f * 0.86), P.getZ(i) * f); } g.computeVertexNormals(); return g; }
export default {
  id: 'campsite', old: 'rpg_rest_spot', label: 'Campsite', family: 'Signs and shops', size: [2.6, 1.05, 2.1],
  palette: [{ key: 'blanket', label: 'Blanket', design: '#3f74dc' }, { key: 'flame', label: 'Fire', design: '#ff8a18' }, { key: 'stone', label: 'Stones', design: '#a9a69c' }, { key: 'wood', label: 'Logs', design: '#8a5230' }],
  build({ colors = {} } = {}) {
    const m = new Model(), b = hex(colors.blanket, BLANKET), cloth = M(b, { rim: 0.12, glow: 0.06 }), dark = M(tint(b, -0.12), { rim: 0.1 }), linen = M(LINEN, { rim: 0.1, glow: 0.06 }), logs = wood(hex(colors.wood, LOG), { grain: 0.5, edge: 0.5 });
    // the mat, the blanket over the lower two thirds, its turned-down edge, and a pillow that is a rolled cloth
    m.add(crisp(rbox(1, 0.1, 2.04, 0.04, { seg: 1 })), dark, { p: [BX, 0, 0] });
    m.add(pillow(0.94, 0.17, 1.34, 0.06, 0.035, 2), cloth, { p: [BX, 0.08, 0.32] });
    m.add(rbox(0.97, 0.07, 0.24, 0.03, { seg: 1 }), linen, { p: [BX, 0.2, -0.32] });
    m.add(crisp(lathe([[0, -0.4], [0.115, -0.4], [0.14, -0.375], [0.14, 0.375], [0.115, 0.4], [0, 0.4]], { seg: 9, fillet: 0 })), linen, { p: [BX, 0.22, -0.78], r: [0, 0, Math.PI / 2] });
    for (const x of [-0.24, 0.24]) m.add(crisp(lathe([[0.139, -0.035], [0.152, -0.035], [0.152, 0.035], [0.139, 0.035]], { seg: 9, fillet: 0 })), dark, { p: [BX + x, 0.22, -0.78], r: [0, 0, Math.PI / 2], ao: false });
    const s = hex(colors.stone, STONE), rocks = [0, -0.04, 0.035].map((k) => M(tint(s, k), { rim: 0.1 }));
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + 0.2; m.add(stone(0.185, i + 1), rocks[i % 3], { p: [FX + Math.cos(a) * 0.5, 0.11, Math.sin(a) * 0.5], r: [0, -a + Math.PI / 2, 0] }); }
    m.add(crisp(lathe([[0, 0], [0.42, 0], [0.4, 0.03], [0, 0.03]], { seg: 8, fillet: 0 })), M(0x3a3036), { p: [FX, 0, 0] });
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.5, out = V3(Math.cos(a), 0, Math.sin(a)), g = crisp(lathe([[0, 0], [0.075, 0], [0.066, 0.66], [0, 0.66]], { seg: 6, fillet: 0 })); g.rotateZ(0.86); m.add(g, logs, { p: [FX + out.x * 0.36, 0.05, out.z * 0.36], r: [0, -a, 0] }); }
    addFire(m, { style: 'comet', p: [FX, 0.1, 0], r: 0.23, h: 0.95, colour: colors.flame || undefined, glow: { r: 1.05, y: -0.06 } });
    const g = m.done({ ao: 0.5 }); burn(g.getObjectByName('flame'), 0); return g;
  },
  animate(g, t, { flare = 9 } = {}) { const k = Math.exp(-2.2 * flare); burn(g.getObjectByName('flame'), t, 1 + k * 0.25, 1 + k * 0.6); }, // flare: seconds since he rested
  variants: [{ label: 'Blue', opts: {} }, { label: 'Green blanket', opts: { colors: { blanket: '#3f9a58' } } }],
  hitbox: [{ type: 'box', size: [0.98, 0.2, 2.02], pos: [BX, 0, 0], note: 'bedroll' }, { type: 'cylinder', size: [0.62, 0.24], pos: [FX, 0, 0], note: 'ring of stones' }],
  blurb: 'A bedroll beside a small campfire. Lad lies down, and wakes up well.',
  notes: 'Keeps what the old one had: a blue bedroll with a pale pillow, a ring of stones, crossed logs and a fire. The fire is the game\'s own.',
};
