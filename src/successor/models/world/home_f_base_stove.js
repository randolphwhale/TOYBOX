// Second round, plain: a plump shiny range with a thick white top, a big oven window and one fat pot.
// Nodes: `lid` (rattles), `puff0`, `puff1` (steam, only while cooking). opts: state 'off' | 'cooking', color = the enamel.
import { Model, M, loft, lathe, extrude, rectPts, ball, sstep, TAU } from '../worldkit.js';
import { shine, plain, YELLOW, WHITE, INK, RED, SKY } from './_plain.js';
const MINT = 0x5ce8b8, TOP = 0.95, POT = [0.17, TOP, 0], LID = TOP + 0.2, PER = 2.4;
const plate = (w, h, r, d, b = 0.025) => extrude(rectPts(w, h).map((p) => [...p, r]), d, { bevel: b, steps: 2, bseg: 1 });
function pose(g, t, opts = {}) {
  const on = opts.state !== 'off', lid = g.getObjectByName('lid'), k = on ? Math.max(0, Math.sin(t * TAU / PER)) : 0;
  if (lid) { lid.position.y = LID + 0.025 * k * Math.abs(Math.sin(t * TAU / PER * 5)); lid.rotation.z = 0.12 * k * Math.sin(t * TAU / PER * 5); }
  for (let i = 0; i < 2; i++) { const p = g.getObjectByName('puff' + i); if (!p) continue; const q = (((t / PER + i / 2) % 1) + 1) % 1; p.position.set(POT[0] + Math.sin(q * 5 + i * 2) * 0.05, LID + 0.12 + q * 0.45, POT[2]); p.scale.setScalar(Math.max(0.001, sstep(0, 0.35, q) * (1 - sstep(0.65, 1, q)))); }
}
function build(opts = {}) {
  const on = opts.state !== 'off', m = new Model(), toy = shine(WHITE, { glow: 0 }); // one white paint, coloured by the vertices, keeps the draw calls down
  m.add(loft([[0, 0.33, 0.22, 0, 5], [0.12, 0.37, 0.25, 0, 5], [0.5, 0.385, 0.265, 0, 5], [0.88, 0.355, 0.245, 0, 5]], { seg: 16, rings: 3, capA: false, capB: false }), toy, { tone: opts.color ?? RED, shade: (x, y) => 0.92 + 0.22 * sstep(0, 0.4, y) });
  m.add(plate(0.8, 0.58, 0.12, 0.11, 0.04), toy, { p: [0, TOP - 0.055, 0], r: [-Math.PI / 2, 0, 0], ao: false });
  m.add(plate(0.56, 0.44, 0.12, 0.08), toy, { p: [0, 0.38, 0.255], ao: false });
  m.add(plate(0.4, 0.27, 0.08, 0.03, 0.01), on ? M(0xffa62b, { kind: 'glow' }) : plain(INK), { p: [0, 0.37, 0.293], ao: false, shadow: false, shade: (x, y) => 1.05 - 0.25 * sstep(-0.1, 0.13, y) });
  for (const x of [-0.2, 0, 0.2]) m.add(lathe([[0.06, 0], [0.05, 0.06], [0, 0.06]], { seg: 8, fillet: 0.02, steps: 1 }), toy, { tone: YELLOW, p: [x, 0.72, 0.245], r: [Math.PI / 2, 0, 0], ao: false });
  m.add(lathe([[0.14, 0], [0.13, 0.025], [0, 0.025]], { seg: 12, fillet: 0, steps: 1 }), toy, { tone: INK, p: [-0.19, TOP - 0.005, 0], ao: false });
  m.add(lathe([[0.12, 0], [0.165, 0.05], [0.16, 0.2, 0], [0, 0.2]], { seg: 10, fillet: 0.04, steps: 1 }), toy, { tone: YELLOW, p: POT, ao: false });
  const L = m.node('lid', [POT[0], LID, POT[2]]); m.add(lathe([[0, 0], [0.175, 0, 0], [0.13, 0.06], [0.045, 0.07, 0], [0.05, 0.12], [0, 0.13]], { seg: 9, fillet: 0.02, steps: 1 }), toy, { in: L, ao: false });
  if (on) for (let i = 0; i < 2; i++) m.add(ball(0.11, 7, 5), M(0xffffff, { glow: 0.4 }), { in: m.node('puff' + i), ao: false, shadow: false });
  const g = m.done({ ao: 0.3 }); pose(g, 0.6, opts); return g;
}
export default {
  id: 'home_f_base_stove', label: 'Kitchen Stove', family: 'Furniture', size: [0.8, 1, 0.6], build, animate: pose,
  variants: [{ label: 'Red, cooking', opts: { state: 'cooking' } }, { label: 'Red, off', opts: { state: 'off' } }, { label: 'Mint, cooking', opts: { state: 'cooking', color: MINT } }, { label: 'Sky, cooking', opts: { state: 'cooking', color: SKY } }],
  hitbox: [{ type: 'box', size: [0.8, TOP, 0.58], pos: [0, 0, 0], note: 'range, flat on top at 0.95 m' }, { type: 'cylinder', size: [0.165, 0.3], pos: POT, note: 'pot' }],
  notes: 'A plump shiny stove with a thick white top, a big oven window and one fat yellow pot. While it cooks, the window glows, the lid rattles and steam puffs out. The range and the pot are solid, and the left plate is free for things to stand on.',
};
