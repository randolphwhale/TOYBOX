import { Model, extrude, lathe, arrowPts, smooth, sstep } from '../worldkit.js';
// Second round, plain: a heavy purple stamper on a fat yellow foot with steel studs, and an arrow that says which way it goes. No face.
import { shine, steel, YELLOW, GRAPE, WHITE, RED } from './_plain.js';
import { slab } from './_p_hazard.js';
const HOVER = 1.7, CYCLE = 6;
function build({ state } = {}) {
  const m = new Model(), body = m.node('body'), skin = m.node('skin', [0, 0, 0], body);
  m.add(slab(2.4, 2.4, [[0.42, 0.62], [0.3, 1.1], [0.22, 1.7], [0.1, 2.1], [0.12, 2.3], [0.24, 2.4]], { r: 0.5, bow: 0.04 }), shine(GRAPE), { in: skin, shade: (x, y) => 0.88 + 0.14 * sstep(0.6, 1.9, y) });
  m.add(slab(2.4, 2.4, [[0.14, 0.24], [0.05, 0.36], [0.04, 0.58], [0.14, 0.7], [0.4, 0.74]], { r: 0.5, bow: 0.04 }), shine(YELLOW), { in: body });
  for (const x of [-0.72, 0, 0.72]) for (const z of [-0.72, 0, 0.72]) m.add(lathe([[0.07, 0], [0.32, 0.36]], { seg: 8, fillet: 0 }), steel(), { in: body, p: [x, 0, z], ao: false });
  const arrow = smooth(extrude(arrowPts(1.05, 1, 0.45), 0.16, { bevel: 0.05, round: 0, bseg: 1 }), 0.8);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, z = 0.97; m.add(arrow, shine(WHITE), { in: body, p: [Math.sin(a) * z, 1.42, Math.cos(a) * z], r: [0.18, a, Math.PI], ao: false, shadow: false }); }
  const g = m.done({ ground: false, ao: 0.35 }); setWarning(g, state === 'angry'); return g;
}
// the block turns from purple to red while it shakes and drops
export function setWarning(g, on) { g.getObjectByName('skin').children[0].material = shine(on ? RED : GRAPE); }
export default {
  id: 'thwomper', label: 'Crusher Block', family: 'Hazards', size: [2.4, 2.4, 2.4], build, setWarning,
  // No state: the whole act (wait, wind-up shake, slam, rest, rise). With a state: that moment, held.
  animate(g, t, { state } = {}) {
    const b = g.getObjectByName('body'), c = t % CYCLE; b.position.set(0, 0, 0); b.scale.set(1, 1, 1); b.rotation.z = 0; setWarning(g, state === 'angry' || (!state && c > 2.2 && c < 2.97));
    if (state === 'angry') { b.position.x = Math.sin(t * 50) * 0.03; return; }
    if (state === 'idle') { b.position.y = Math.sin(t * 2) * 0.05 + 0.05; return; }
    const land = (k) => { const q = Math.exp(-k * 7) * Math.cos(k * 22); b.scale.set(1 + 0.1 * q, 1 - 0.16 * q, 1 + 0.1 * q); };
    if (state === 'stunned') { land(t % 1.5); return; }
    if (c < 2.2) b.position.y = HOVER + Math.sin(c / 2.2 * Math.PI * 2) * 0.05;
    else if (c < 2.75) { const k = (c - 2.2) / 0.55; b.position.set(Math.sin(c * 80) * 0.05, HOVER + 0.22 * sstep(0, 1, k), 0); }
    else if (c < 2.97) { const k = (c - 2.75) / 0.22; b.position.y = (HOVER + 0.22) * (1 - k * k); b.scale.set(0.96, 1.07, 0.96); }
    else if (c < 4.3) land(c - 2.97);
    else { const k = (c - 4.3) / 1.7; b.position.y = HOVER * sstep(0, 1, k); b.rotation.z = Math.sin(k * Math.PI * 4) * 0.025 * (1 - k); }
  },
  variants: [{ label: 'Waiting', opts: { state: 'idle' } }, { label: 'About to drop', opts: { state: 'angry' } }, { label: 'Whole act', opts: {} }],
  hitbox: [{ type: 'box', size: [2.4, 0.74, 2.4], note: 'foot: solid, crushes what is under it' }, { type: 'box', size: [2.2, 1.66, 2.2], pos: [0, 0.74, 0], note: 'body: solid, stand on top' }],
  notes: 'A heavy purple stamper with a fat yellow foot and steel studs underneath. It has no face: big white arrows point down, and the whole block turns red as it shakes and drops. It squashes when it lands, then floats back up. The flat top can be stood on.',
};
