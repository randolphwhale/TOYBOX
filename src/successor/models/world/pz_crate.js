// Sokoban Crate, second round: plump honey boards in one fat rounded frame, a star on the lid. Nodes: starOff, starOn.
import { Model } from '../worldkit.js';
import { shine, boardMat, WHITE } from './_plain.js';
import { BLOCK_W as W, BLOCK_H as H, framedBox, star } from './_p_puzzle.js';
export function setLit(g, on) { g.getObjectByName('starOff').visible = !on; g.getObjectByName('starOn').visible = !!on; }
export default {
  id: 'pz_crate', label: 'Sokoban Crate', family: 'Puzzle', size: [2, 1.6, 2],
  build(opts = {}) {
    const m = new Model(), B = framedBox(W, H, W), frame = shine(0xffc766), wood = boardMat(0xffeecc);
    for (const g of B.frame) m.add(g, frame);
    for (const g of B.fields) m.add(g, wood);
    for (const on of [0, 1]) m.add(star(0.52, 0.12), on ? shine(0xffd21f, { emissive: 0xffc414, glow: 0.6 }) : shine(WHITE), { in: m.node(on ? 'starOn' : 'starOff', [0, H - 0.11, 0]), ao: false });
    const g = m.done({ ao: 0.35 }); setLit(g, opts.lit); return g;
  },
  animate(g, t, opts = {}) { const k = t % 2.4, s = opts.lit && k < 0.5 ? 1 + Math.sin(k / 0.5 * Math.PI) * 0.16 : 1; g.getObjectByName('starOn').scale.set(s, 1, s); },
  variants: [{ label: 'Off the goal', opts: {} }, { label: 'On a goal, star lit', opts: { lit: true } }],
  hitbox: [{ type: 'box', size: [W, H, W], note: 'solid, stand on it, fills one 2 m cell' }],
  notes: 'Three plump honey boards on every side, held in one fat rounded frame. The star on the lid is the same star as on the goal tile. It is white while the crate is on its way and turns bright yellow with a small pulse once the crate stands on a goal.',
};
