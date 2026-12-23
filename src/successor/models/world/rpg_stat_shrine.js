import { Model, V3, TAU, sstep, lathe, tube, extrude, starPts } from '../worldkit.js';
// Second round, plain: a round stone stand, a fat blue moon, one big gem floating in it, and one mark that says what you get.
// Nodes: `crystal` (pivot at y 1.95, spin and bob it, scale 0.7 when used up), `ring` (the crescent; do not spin it).
import { shine, stoneMat, BLUE } from './_plain.js';
const COL = { might: 0xf0464f, aim: 0xff8a1c, spark: 0x9a63e0, grit: 0x4fcf5a, zip: 0x2fb4f4, luck: 0xff74b4, any: 0x3fe0cc }, REST = 0xa8adc4, GY = 1.95;
const loop = () => { // three quarters of a ring, then an arrow head that points on round
  const at = (r, a) => [Math.cos(a) * r, Math.sin(a) * r, 0], n = 9, a0 = 0.35, a1 = 4.9, o = [];
  for (let i = 0; i <= n; i++) o.push(at(0.33, a0 + (a1 - a0) * i / n)); const h = [at(0.45, a1), [0.33, -0.2, 0], at(0.04, a1)];
  o.push(...h); for (let i = n; i >= 0; i--) o.push(at(0.16, a0 + (a1 - a0) * i / n)); return o;
};
const MARK = { // point: plus. skill: star. blessing: up arrow. respec: back to the start
  point: () => [[-0.1, -0.31], [0.1, -0.31], [0.1, -0.1], [0.31, -0.1], [0.31, 0.1], [0.1, 0.1], [0.1, 0.31], [-0.1, 0.31], [-0.1, 0.1], [-0.31, 0.1], [-0.31, -0.1], [-0.1, -0.1]],
  skill: () => starPts(0.36, 0.2), blessing: () => [[-0.12, -0.32], [0.12, -0.32], [0.12, 0], [0.33, 0], [0, 0.34], [-0.33, 0], [-0.12, 0]], respec: loop,
};
export default {
  id: 'rpg_stat_shrine', label: 'Stat Shrine', family: 'Pets, quests and exploration', size: [2.1, 2.6, 2.1],
  build({ stat = 'any', mode = 'point', spent = false } = {}) {
    const m = new Model(), c = shine(spent ? REST : COL[stat] ?? COL.any, { glow: spent ? 0 : 0.25, reflect: 0.12 });
    m.add(lathe([[1.0, 0], [0.98, 0.2, 0.08], [0.66, 0.3, 0.1], [0.58, 0.85, 0], [0.7, 1.1, 0.08], [0.3, 1.16]], { seg: 14, steps: 1, cos: 0.35 }), stoneMat(0xe8e2ff), { shade: (x, y) => 0.9 + 0.12 * sstep(0, 1, y) });
    m.add(tube(Array.from({ length: 13 }, (_, i) => { const a = -Math.PI / 2 + (i / 12 - 0.5) * 4.2; return V3(Math.cos(a) * 0.85, GY + Math.sin(a) * 0.85, 0); }), (v) => (v < 0.01 || v > 0.99 ? 0.03 : 0.08 + 0.19 * Math.sin(v * Math.PI)), undefined, { seg: 8, rings: 16, up: V3(0, 0, 1) }), spent ? shine(0x9aa6cc) : shine(BLUE), { in: m.node('ring'), ao: false });
    m.add(lathe([[0, -0.46], [0.4, 0.1], [0.24, 0.42], [0, 0.44]], { seg: 6, fillet: 0, cos: 0.97 }), c, { in: m.node('crystal', [0, GY, 0]), ao: false });
    m.add(extrude((MARK[mode] || MARK.point)(), 0.2, { bevel: 0.04, round: 0.03, steps: 1, bseg: 1 }), c, { p: [0, 0.68, 0.6], ao: false });
    return m.done({ ao: 0.3 });
  },
  animate(g, t, { spent = false } = {}) { const c = g.getObjectByName('crystal'); c.rotation.y = t * (spent ? 0.3 : 1.2); c.position.y = GY + Math.sin(t * 2) * (spent ? 0.02 : 0.08); c.scale.setScalar(spent ? 0.7 : 1); },
  variants: [{ label: 'Any stat, stat point', opts: {} }, { label: 'Might, stat point', opts: { stat: 'might' } }, { label: 'Aim, skill point', opts: { stat: 'aim', mode: 'skill' } }, { label: 'Spark, short boost', opts: { stat: 'spark', mode: 'blessing' } }, { label: 'Grit, refund', opts: { stat: 'grit', mode: 'respec' } }, { label: 'Zip', opts: { stat: 'zip' } }, { label: 'Luck', opts: { stat: 'luck' } }, { label: 'Used up', opts: { stat: 'zip', spent: true } }],
  hitbox: [{ type: 'cylinder', size: [0.98, 0.24], pos: [0, 0, 0], note: 'step' }, { type: 'cylinder', size: [0.68, 0.9], pos: [0, 0.24, 0], note: 'stand' }, { type: 'box', size: [1.8, 1.25, 0.4], pos: [0, 1.12, 0], note: 'crescent and gem' }],
  notes: 'A round stone stand with a fat blue moon that holds one big floating gem. The gem has the colour of the stat. The mark on the front says what you get: a plus for a stat point, a star for a skill point, an up arrow for a short boost, a turning arrow for a refund. Used up, the gem goes small and grey.',
};
