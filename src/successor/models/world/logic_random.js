// RANDOMISER box: a board game spinner. A pulse whirls the big pointer; the slice it stops on lights its bulb and its own nose.
// Nodes: spinner (tilted, still) > pointer (turns about Y; angle for output i = -angleOf(i, n)). Bulbs live in out0.. with the noses.
// opts: outputs (2 to 4), pick (0.. or -1 for none), on (false = picked, but the pulse is over), spin (extra turn in radians, ease it to 0), a, outColors.
import { Model, V3, TAU, clamp, extrude, lathe, ball, warp } from '../worldkit.js';
import { logicBase, logicHitbox, LAMP, LIDS, paint, TRIM, TOP } from './_logic.js';
import { finish, lamps, stage } from './_logicmore.js';

const COLS = [0x2b8cf5, 0xff4f9a, 0x2fc24e, 0x9a55f0], BOX = { lid: LIDS.random, w: 1.5, d: 1.2, inputs: 1, stage: false };
const TILT = 0.42, LIFT = 0.25, R = 0.5, count = (o) => clamp(Math.round(o.outputs ?? 2), 2, 4), angleOf = (i, n) => -Math.PI + (i + 0.5) / n * TAU; // 0 = back, clockwise
const wedge = (n) => { const h = Math.PI / n, r = 0.405, k = Math.max(6, Math.round(24 / n)), c = 0.014 / Math.sin(h); return [[0, c, 0], ...Array.from({ length: k + 1 }, (_, i) => { const a = Math.PI / 2 - h + 0.035 + i / k * (2 * h - 0.07); return [Math.cos(a) * r, Math.sin(a) * r, i && i < k ? 0 : 0.03]; })]; };
function state(t, o) {
  const n = count(o);
  if (o.pick != null) return { a: !!o.a, pick: o.pick, on: o.pick >= 0 && o.on !== false, ang: (o.pick >= 0 ? angleOf(o.pick, n) : 0) + (o.spin || 0) };
  const beat = 3.6, S = [0, 2, 1, 3, 0, 1, 3, 2].map((x) => x % n), i = Math.floor(t / beat), f = t - i * beat, k = clamp(f / 2), e = 1 - (1 - k) ** 3, len = S.length, to = angleOf(S[((i % len) + len) % len], n), from = angleOf(S[(((i - 1) % len) + len) % len], n);
  let d = to - from; while (d < 0) d += TAU; const over = k < 1 ? 0 : 0.14 * Math.sin((f - 2) * 16) * Math.exp(-(f - 2) * 6);
  return { a: f < 0.4, pick: S[((i % len) + len) % len], on: f > 2 && f < 3.45, ang: from + (d + 2 * TAU) * e + over };
}
export default {
  id: 'logic_random', label: 'Randomiser', family: 'Logic', size: [1.5, 0.9, 1.3],
  build(o = {}) {
    const n = count(o), col = COLS.map((c, i) => o.outColors?.[i] ?? c), m = new Model(), P = paint(), B = logicBase(m, { ...BOX, ...o, outputs: n, outColors: col }), at = [0, B.top + LIFT, B.cz]; stage(m, 1.24, 0.84, 0xcf3f12);
    const sit = (x, y, z) => V3(x, y, z).applyAxisAngle(V3(1, 0, 0), TILT).add(V3(...at)).toArray(), put = (g, tone, y = 0, ry = 0) => m.add(g, P, { p: sit(0, y, 0), r: [TILT, ry, 0], order: 'XYZ', tone });
    m.add(warp(lathe([[0.34, -0.01], [0.34, 0.05], [0.2, 0.09], [0.17, 0.205]], { seg: 16, fillet: 0.03, steps: 1 }), (v) => { if (v.y > 0.12) v.y -= v.z * Math.tan(TILT); }), P, { p: [0, B.top, B.cz], tone: 0xffb02e });
    put(lathe([[0, -0.07], [0.3, -0.07], [R + 0.01, -0.02], [R + 0.03, 0.05], [R - 0.06, 0.06], [R - 0.085, 0.03], [0, 0.03]], { seg: 28, fillet: 0.03, steps: 1 }), TRIM);
    for (let i = 0; i < n; i++) {
      const a = angleOf(i, n), g = extrude(wedge(n), 0.05, { bevel: 0.014, bseg: 1, steps: 2, round: 0 }); g.rotateX(-Math.PI / 2); put(g, col[i], 0.034, -a);
      m.add(ball(0.095, 11, 7, 1, 0.95, 1), LAMP.off(), { in: m.root.getObjectByName('out' + i), p: sit(Math.sin(a) * (R - 0.015), 0.075, -Math.cos(a) * (R - 0.015)), r: [TILT, 0, 0], ao: false });
    }
    const sp = m.node('spinner', at, m.root, [TILT, 0, 0]), ptr = m.node('pointer', [0, 0.1, 0], sp);
    const g = extrude([[-0.13, -0.31, 0.03], [0, -0.25, 0.02], [0.13, -0.31, 0.03], [0.05, -0.1, 0.05], [0.05, 0.1, 0.02], [0.19, 0.08, 0.035], [0, 0.4, 0.03], [-0.19, 0.08, 0.035], [-0.05, 0.1, 0.02], [-0.05, -0.1, 0.05]], 0.075, { bevel: 0.025, bseg: 1, steps: 2 }); g.rotateX(-Math.PI / 2); m.add(g, P, { in: ptr, p: [0, 0.035, 0], tone: 0xffffff, ao: false });
    m.add(lathe([[0.115, -0.05], [0.115, 0.085], [0.05, 0.125], [0, 0.125]], { seg: 12, fillet: 0.025, steps: 1 }), P, { in: ptr, tone: 0xe8283c, ao: false });
    return finish(m);
  },
  animate(g, t, o = {}) {
    const n = count(o), s = state(t, o); lamps(g, [s.a], Array.from({ length: n }, (_, i) => s.on && s.pick === i));
    g.getObjectByName('pointer').rotation.y = -s.ang;
  },
  variants: [
    { label: 'Two outputs, waiting', opts: { pick: -1 } }, { label: 'Picked the first', opts: { pick: 0, a: true } }, { label: 'Picked the second', opts: { pick: 1 } }, { label: 'Spinning', opts: { pick: 1, on: false, spin: 2.2, a: true } },
    { label: 'Three outputs, second picked', opts: { outputs: 3, pick: 1 } }, { label: 'Four outputs, waiting', opts: { outputs: 4, pick: -1 } }, { label: 'Four outputs, third picked', opts: { outputs: 4, pick: 2 } },
  ],
  hitbox: (o = {}) => [...logicHitbox({ ...BOX, outputs: count(o), symbol: [1.12, 0.42, 0.46], cz: 0.17 }), { type: 'box', size: [1.12, 0.6, 0.5], pos: [0, TOP, -0.31], note: 'high side of the spinner' }],
  notes: 'A board game spinner with one coloured slice for each output. A pulse whirls the pointer, and the slice it stops on lights its bulb and the nose of the same colour. It can have two, three or four outputs. The box and spinner are solid.',
};
