import { Model, TAU, extrude, clamp } from '../worldkit.js';
// AND: a round token in halves. Each signal pushes its own half home; only a whole token sends the signal on.
import { logicBody, logicHitbox, signals, applySignals, LAMP, LOGIC } from './_p_logic.js';
const R = 0.4, GAP = 0.11, CY = 0.03, count = (o) => (o.inputs === 3 || o.c != null ? 3 : 2);
const dirs = (n) => (n === 3 ? [TAU * 5 / 12, TAU / 4 * 3, TAU / 12] : [Math.PI, 0]);
// a slice of the disc around angle a; two halves lock with a jigsaw tab
function slice(n, a, tab) {
  const h = Math.PI / n, g = 0.012, N = n === 3 ? 5 : 8, o = Array.from({ length: N + 1 }, (_, i) => { const q = a - h + 2 * h * i / N; return [Math.cos(q) * R + Math.cos(a) * g, Math.sin(q) * R + Math.sin(a) * g, i % N ? 0 : 0.04]; });
  if (n === 3) return [...o, [Math.cos(a) * g, Math.sin(a) * g, 0]];
  const s = tab ? 1 : -1, r = tab ? 0.1 : 0.115; // round tab on the left half, its notch in the right half
  const seam = Array.from({ length: 6 }, (_, i) => { const q = 1.9 - 3.8 * i / 5; return [0.05 + Math.cos(q) * r - s * 0.012, Math.sin(q) * r, 0]; });
  return [...o, ...(tab ? seam.slice().reverse() : seam)];
}
export default {
  id: 'logic_and', label: 'AND box', family: 'Logic', size: [1.4, 0.6, 1.3],
  build(o = {}) {
    const n = count(o), m = new Model(), B = logicBody(m, { color: LOGIC.and, inputs: 0, invert: o.invert });
    dirs(n).forEach((a, i) => m.add(extrude(slice(n, a, !i), 0.2, { bevel: 0.035, round: 0, steps: 1, bseg: 1 }), LAMP.off(), { in: m.node('in' + i, [0, CY, 0.05], B.face), ao: false }));
    return m.done({ ao: 0.35 });
  },
  animate(g, t, o = {}) {
    const n = count(o), s = signals(t, o, { inputs: n, fn: (v) => v.every(Boolean) }); applySignals(g, s);
    dirs(n).forEach((a, i) => { const q = GAP * (1 - clamp(s.in[i])), h = g.getObjectByName('in' + i); h.position.x = Math.cos(a) * q; h.position.y = CY + Math.sin(a) * q; });
  },
  variants: [{ label: 'Both off', opts: { a: false, b: false } }, { label: 'One on', opts: { a: true, b: false } }, { label: 'Both on', opts: { a: true, b: true } }, { label: 'Three inputs, two on', opts: { a: true, b: true, c: false } }, { label: 'Inverted, both off', opts: { a: false, b: false, invert: true } }],
  hitbox: () => logicHitbox({ symbol: [0.9, 0.15, 0.72], cy: CY }),
  notes: 'A round token in two halves. Each signal lights its half and pushes it to the middle. The arrow lights only when the token is whole.',
};
