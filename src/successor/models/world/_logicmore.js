// Extra shared bits for the counter, randomiser, sequencer and comparator boxes. Everything else comes from _logic.js.
// Their unlit lamps are a clear soft lilac grey (DIM) instead of the darker LAMP.off, so big unlit parts never read as black.
//   finish(m)          use instead of m.done(): swaps every unlit lamp to DIM
//   lit(g, name, on)   like setLit, for these boxes
//   stage(m, w, d, tone) a stage in a colour of your own
//   lamps(g, ins, outs) lights sockets, noses and the arrow from two arrays of booleans
import { M } from '../worldkit.js';
import { LAMP, block, paint, TOP, STAGE } from './_logic.js';

export const DIM = () => M(0xb3abd8, { kind: 'gloss', reflect: 0.05, emissive: 0x8d86c0, glow: 0.16 });
// a brighter stage than the default dark one; build the box with stage: false and call this
export const stage = (m, w, d, tone, cz = -0.06) => m.add(block(w, d, [[-0.02, TOP - 0.01], [-0.01, STAGE + 0.012, 0.012], [0.03, STAGE + 0.012, 0.012], [0.045, STAGE], [0.08, STAGE]], { e: 4, steps: 1 }), paint(), { p: [0, 0, cz], tone });
export function finish(m) {
  const g = m.done(), A = LAMP.off(), B = DIM();
  g.traverse((c) => { if (c.isMesh && c.material === A) c.material = B; });
  return g;
}
export function lit(g, name, on) {
  const n = g.getObjectByName(name); if (!n) return; const A = LAMP.on(), B = DIM();
  for (const c of n.children) if (c.isMesh && (c.material === A || c.material === B)) c.material = on ? A : B;
}
export function lamps(g, ins, outs) { ins.forEach((x, i) => lit(g, 'in' + i, x)); outs.forEach((x, i) => lit(g, 'out' + i, x)); lit(g, 'arrow', outs.some(Boolean)); }
