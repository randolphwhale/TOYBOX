import { Model, TAU, clamp, sstep, extrude, lathe, ball, rbox, turnUV } from '../worldkit.js';
// Second round, plain: a plump chest that widens upwards, a barrel lid, one fat lip and one big gem that shows the kind of loot.
// Nodes: `bounce` (all), `lid` (pivot at the back edge, rotation.x 0 to -1.95), `gem`, `inner` (the gold inside), `pad` (padlock, only when locked).
import { shine, boardMat, gold, plain, GOLD, RED, SKY, GREEN, GRAPE } from './_plain.js';
import { padlock } from './_p_levelgates.js';
const LOOK = { wooden: [null, GOLD, GREEN], iron: [0x9fb4dc, 0x4a6fd8, RED], royal: [RED, GOLD, GRAPE], crystal: [0x7fd8ff, 0xffffff, 0xff6fb4] }; // body, lip, gem
const W = 1.16, D = 0.78, H = 0.6, OPEN = -1.95, LOOP = 4;
export function buildChest({ state = 'closed', look = 'wooden' } = {}) {
  const [c, lip, jewel] = LOOK[look] || LOOK.wooden, m = new Model(), b = m.node('bounce'), skin = c ? shine(c) : boardMat(), band = lip === GOLD ? gold() : shine(lip), open = state === 'open' || state === 'empty';
  m.add(extrude([[-W * 0.41, 0, 0.08], [W * 0.41, 0, 0.08], [W * 0.5, H, 0], [-W * 0.5, H, 0]], D, { bevel: 0.07, bseg: 1, steps: 2 }), skin, { in: b, shade: (x, y) => 0.84 + 0.18 * sstep(0, H, y) });
  m.add(rbox(W + 0.12, 0.14, D + 0.12, 0.055, { seg: 1 }), band, { in: b, p: [0, H - 0.12, 0], ao: false });
  if (state !== 'closed' && state !== 'locked') m.add(rbox(W - 0.12, 0.02, D - 0.12, 0.008, { seg: 1 }), plain(0x7a3f58), { in: b, p: [0, H + 0.006, 0], ao: false, shadow: false }); // the dark inside
  const lid = m.node('lid', [0, H + 0.02, -D / 2], b, [open ? OPEN : 0, 0, 0]), n = 8, arc = Array.from({ length: n + 1 }, (_, i) => { const a = i / n * Math.PI; return [Math.cos(a) * D / 2, Math.sin(a) ** 0.8 * 0.44, i % n ? 0 : 0.03]; });
  const g = extrude(arc, W, { bevel: 0.07, bseg: 1, steps: 1, round: 0 }).rotateY(-Math.PI / 2); m.add(c ? g : turnUV(g), skin, { in: lid, p: [0, 0.03, D / 2], ao: false, shade: (x, y) => 0.9 + 0.12 * sstep(0, 0.4, y) });
  m.add(rbox(W + 0.1, 0.09, D + 0.1, 0.04, { seg: 1 }), band, { in: lid, p: [0, 0, D / 2], ao: false });
  if (state !== 'closed' && state !== 'locked') m.add(rbox(W - 0.12, 0.02, D - 0.12, 0.008, { seg: 1 }), plain(0x7a3f58), { in: lid, p: [0, -0.012, D / 2], ao: false, shadow: false });
  if (state === 'locked') padlock(m, m.node('pad', [0, H + 0.04, D / 2 + 0.05], b), 0.5);
  else m.add(lathe([[0.2, -0.05], [0.2, 0.03], [0.1, 0.13], [0, 0.13]], { seg: 6, fillet: 0, cos: 0.95 }).rotateX(Math.PI / 2), shine(jewel, { glow: 0.25 }), { in: m.node('gem', [0, H - 0.04, D / 2 + 0.05], b), ao: false });
  if (state === 'open' || state === 'opening') {
    const heap = m.node('inner', [0, H - 0.02, 0], b), coins = gold();
    m.add(ball(1, 10, 4, W * 0.43, 0.22, D * 0.42), coins, { in: heap, ao: false, shade: 0.94 });
    for (const [x, y, z, a, q] of [[-0.24, 0.17, 0.08, 0.5, 0.35], [0.2, 0.18, 0.12, 0.6, -0.3], [0.02, 0.25, -0.08, -0.3, 0.2]]) m.add(lathe([[0, -0.04], [0.16, -0.04], [0.16, 0.04], [0, 0.04]], { seg: 10, fillet: 0.02, steps: 1 }), coins, { in: heap, p: [x, y, z], r: [a, 0, q], ao: false });
  }
  const r = m.done({ ao: 0.3 }); pose(r, 0.6, { state }); return r;
}
function pose(g, t, { state = 'closed' } = {}) {
  const b = g.getObjectByName('bounce'), lid = g.getObjectByName('lid'), s = ((t % LOOP) + LOOP) % LOOP; if (state === 'open' || state === 'empty') return;
  if (state !== 'opening') { const k = s > 3 ? Math.sin((s - 3) * Math.PI) : 0; b.rotation.z = 0.05 * k * Math.sin(s * 30); lid.rotation.x = state === 'locked' ? 0 : -0.09 * k * Math.abs(Math.sin(s * 15)); return; } // something inside wants out
  const u = s - 0.6, dn = sstep(0.2, 0.58, s) * (u < 0 ? 1 : 0), q = u > 0 ? Math.exp(-5 * u) * Math.cos(16 * u + 1.7) : 0, y = 1 - 0.2 * dn + 0.25 * q, shut = sstep(3.3, 3.6, s);
  b.scale.set(1 / Math.sqrt(y), y, 1 / Math.sqrt(y)); lid.rotation.x = u > 0 ? Math.min(0, OPEN * (1 - Math.exp(-9 * u) * Math.cos(9 * u)) * (1 - shut)) : 0;
  const h = g.getObjectByName('inner'); if (h) { h.visible = u > 0 && shut < 0.9; h.scale.y = clamp(u * 6, 0.05, 1) + (u > 0 ? 0.3 * Math.exp(-4 * u) * Math.sin(14 * u) : 0); }
}
export default {
  id: 'rpg_loot_chest', label: 'Loot Chest', family: 'Pets, quests and exploration', size: [1.3, 1.06, 0.9], build: buildChest, animate: pose,
  variants: [{ label: 'Wooden', opts: {} }, { label: 'Opening', opts: { state: 'opening' } }, { label: 'Empty', opts: { state: 'empty' } }, { label: 'Iron, locked', opts: { look: 'iron', state: 'locked' } }, { label: 'Royal, full of gold', opts: { look: 'royal', state: 'open' } }, { label: 'Crystal', opts: { look: 'crystal' } }],
  hitbox: ({ state } = {}) => [{ type: 'box', size: [1.26, H, 0.88], pos: [0, 0, 0], note: 'the chest, solid' },
    state === 'open' || state === 'empty' || state === 'opening' ? { type: 'box', size: [1.26, 0.82, 0.38], pos: [0, H - 0.02, -0.42], rot: [-0.38, 0, 0], note: 'the open lid' } : { type: 'box', size: [1.26, 0.44, 0.84], pos: [0, H, 0], note: 'the shut lid, stand on it' }],
  notes: 'A plump chest with a barrel lid, one fat lip and one big gem. Now and then it rattles, as if the loot wants out. Opened, it squashes, springs up and throws the lid back over a heap of gold. The four looks change the material and the gem, and a locked chest wears the same padlock as the Locked Door.',
};
