// OR box: a wide slide that narrows to one way out. Each lit input lets its marble roll down; any marble at the bottom lights the nose.
// Nodes: ball0, ball1 (ball2). Lamps as in _logic.js.
import { Model, V3, mix, ball, extrude, tube, warp, rbox } from '../worldkit.js';
import { logicBase, logicHitbox, signals, applySignals, setLit, LAMP, LIDS, paint, STAGE, TRIM } from './_logic.js';

const BOX = { lid: LIDS.or, w: 1.3, d: 1.1, outputs: 1 }, count = (o) => (o.inputs === 3 || o.c != null ? 3 : 2);
const TILT = 0.36, L = 0.74, WB = 0.96, WF = 0.36, r = 0.125, T = 0.07; // slope, length, width at the back and front, marble, board
const start = (n) => (n === 3 ? [-0.31, 0, 0.31] : [-0.25, 0.25]);
// board space: x across, y up the slope (0 = foot), z off the board
const toBox = (x, y, z) => [x, STAGE + 0.03 + y * Math.sin(TILT) + z * Math.cos(TILT), 0.27 - y * Math.cos(TILT) + z * Math.sin(TILT)];
export default {
  id: 'logic_or', label: 'OR box', family: 'Logic', size: [1.4, 0.6, 1.3],
  build(o = {}) {
    const n = count(o), m = new Model(), P = paint(); logicBase(m, { ...BOX, ...o, inputs: n });
    const hw = WB / 2, hf = WF / 2, run = L * Math.cos(TILT);
    // one solid wedge: the outline seen from above, pushed up, then its top sheared to the slope
    const wedge = extrude([[-hf, -0.02, 0.05], [hf, -0.02, 0.05], [hf, 0.13, 0.1], [hw, 0.42, 0.08], [hw, run, 0.07], [-hw, run, 0.07], [-hw, 0.42, 0.08], [-hf, 0.13, 0.1]], 1, { bevel: 0.025, bseg: 1 });
    wedge.rotateX(-Math.PI / 2); warp(wedge, (v) => { const h = 0.055 - v.z * Math.tan(TILT); v.y = v.y > 0 ? h - (0.5 - v.y) : -0.01; });
    m.add(wedge, P, { p: [0, STAGE, 0.27], tone: 0x9fdcff });
    const rail = (pts, w = 0.05) => m.add(tube(pts.map(([x, y]) => V3(...toBox(x, y, T / 2 + 0.025))), w, 0.055, { seg: 6, rings: 10 }), P, { tone: TRIM });
    for (const s of [-1, 1]) rail([[s * (hf - 0.01), 0.0], [s * (hf - 0.01), 0.12], [s * (hw - 0.05), 0.44], [s * (hw - 0.03), 0.56], [s * (hw - 0.03), L - 0.03]]);
    rail([[-hw + 0.05, L - 0.03], [0, L - 0.03], [hw - 0.05, L - 0.03]]);
    for (const y of [0.13, 0.245]) m.add(rbox(0.34, 0.06, 0.08, 0.025, { seg: 1 }), P, { p: [0, STAGE + y - 0.03, 0.27 - run - 0.01], tone: TRIM }); // a little ladder up the back, for the marbles
    const D = start(n); for (let i = 1; i < n; i++) { const x = (D[i] + D[i - 1]) / 2; m.add(extrude([[x - 0.065, L - 0.05, 0.03], [x, n === 3 ? 0.42 : 0.36, 0.03], [x + 0.065, L - 0.05, 0.03]], 0.13, { bevel: 0.03, bseg: 1, steps: 2 }), P, { p: toBox(0, 0, T / 2 + 0.04), r: [-(Math.PI / 2 - TILT), 0, 0], tone: TRIM }); }
    D.forEach((_, i) => m.add(ball(r, 12, 8), LAMP.off(), { in: m.node('ball' + i, toBox(D[i], 0.58, T / 2 + r)), ao: false }));
    return m.done();
  },
  animate(g, t, o = {}) {
    const n = count(o), D = start(n), s = signals(t, o, { inputs: n, fn: (v) => v.some(Boolean), order: n === 3 ? null : [[0, 0], [1, 0], [1, 1], [0, 0], [0, 1]].map((q) => q.map(Boolean)) }); applySignals(g, s);
    let queue = 0;
    D.forEach((x, i) => { // down the lane, round the divider, then queue up at the gate
      const end = 0.1 + queue * 0.25, k = s.in[i], y = mix(0.58, end, k * k * (3 - 2 * k)), f = Math.min(1, Math.max(0, (y - 0.14) / 0.36)), b = g.getObjectByName('ball' + i);
      b.position.set(...toBox(x * f * f * (3 - 2 * f), y, T / 2 + r)); b.rotation.x = -(y - 0.58) / r; setLit(g, 'ball' + i, s.on[i]); queue += k;
    });
  },
  variants: [
    { label: 'Both off', opts: { a: false, b: false } }, { label: 'Only A', opts: { a: true, b: false } }, { label: 'Only B', opts: { a: false, b: true } }, { label: 'Both on', opts: { a: true, b: true } },
    { label: 'Three inputs, all off', opts: { a: false, b: false, c: false } }, { label: 'Three inputs, one on', opts: { a: false, b: true, c: false } }, { label: 'Inverted, both off', opts: { a: false, b: false, invert: true } },
  ],
  hitbox: (o = {}) => logicHitbox({ ...BOX, inputs: count(o), symbol: [0.98, 0.34, 0.72] }),
  notes: 'A slide with two marbles and one way out. A lit input lets its marble roll down, and one marble at the bottom is enough to light the nose. The box and slide are solid.',
};
