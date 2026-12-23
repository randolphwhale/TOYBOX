// AND box: a ball cut into halves (thirds for three inputs). Each lit input slides its own piece home; only a whole ball lights the nose.
// Nodes: half0, half1 (half2): slide along their own direction. Lamps as in _logic.js.
import { Model, TAU, ball, warp, lathe } from '../worldkit.js';
import { logicBase, logicHitbox, signals, applySignals, setLit, LAMP, LIDS, pop } from './_logic.js';

const R = 0.33, OPEN = 0.17, BOX = { lid: LIDS.and, w: 1.3, d: 1.1, outputs: 1 };
const count = (o) => (o.inputs === 3 || o.c != null ? 3 : 2);
const angles = (n) => (n === 3 ? [-TAU / 6, Math.PI, TAU / 6] : [-TAU / 4, TAU / 4]); // direction of each piece, 0 = front
const smax = (a, b, k) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.max(a, b) + h * h * k / 4; };
// one slice of the ball, pointing at +Z, cut faces softly rounded
function slice(n) {
  const half = Math.PI / n, g = ball(R, 20, 12);
  return warp(g, (v) => {
    if (n === 2) v.z = smax(v.z, 0.012, 0.07); else { const lim = Math.tan(half), z = smax(v.z, Math.abs(v.x) / lim + 0.012, 0.07); v.z = z; }
    v.y = smax(v.y, -0.02, 0.05);
  }, -0.2);
}
export default {
  id: 'logic_and', label: 'AND box', family: 'Logic', size: [1.4, 0.6, 1.3],
  build(o = {}) {
    const n = count(o), m = new Model(), B = logicBase(m, { ...BOX, ...o, inputs: n });
    angles(n).forEach((a, i) => {
      const h = m.node('half' + i, [0, B.top, B.cz], m.root, [0, a, 0]);
      m.add(slice(n), LAMP.off(), { in: h, ao: false });
      if (n === 2) { // a peg on one half and its hole on the other
        m.add(lathe([[0.1, 0], [0.1, i ? 0.005 : 0.1], [0, i ? 0.005 : 0.1]], { seg: 14, fillet: i ? 0 : 0.03, steps: 2 }), LAMP.off(), { in: h, p: [0, 0.14, 0.02], r: [-Math.PI / 2, 0, 0], ao: false, shade: i ? 0.35 : 1 });
      }
    });
    return m.done();
  },
  animate(g, t, o = {}) {
    const n = count(o), s = signals(t, o, { inputs: n, fn: (v) => v.every(Boolean) }); applySignals(g, s);
    angles(n).forEach((a, i) => { const h = g.getObjectByName('half' + i), q = OPEN * (1 - pop(s.in[i])); h.position.x = Math.sin(a) * q; h.position.z = -0.06 + Math.cos(a) * q; setLit(g, 'half' + i, s.on[i]); });
  },
  variants: [
    { label: 'Both off', opts: { a: false, b: false } }, { label: 'Only A', opts: { a: true, b: false } }, { label: 'Only B', opts: { a: false, b: true } }, { label: 'Both on', opts: { a: true, b: true } },
    { label: 'Three inputs, two on', opts: { a: true, b: true, c: false } }, { label: 'Three inputs, all on', opts: { a: true, b: true, c: true } }, { label: 'Inverted, both off', opts: { a: false, b: false, invert: true } },
  ],
  hitbox: (o = {}) => logicHitbox({ ...BOX, inputs: count(o), symbol: [0.94, 0.33, 0.6] }),
  notes: 'A ball in two halves. Each lit input slides its half to the middle, and the nose only lights when the ball is whole. The box and the ball are solid.',
};
