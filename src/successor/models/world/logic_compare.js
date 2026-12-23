// COMPARATOR box: a height chart. The peg is the number being watched and rises with it; the sliding band is the amount to pass.
// The band's ears point to the side that counts: up (at least / more), down (at most / less) or inwards (exactly).
// Nodes: peg (moves in y with the number), mark (moves in y with the amount). Both glow with the result. The badge on top is what is counted.
// opts: value 0..1 and target 0..0.8 as heights (scale the real number so that both fit), pass (true / false from the game, else worked out here),
//       op ('>=' '>' '==' '<=' '<'), source ('coins' 'stars' 'hearts' 'keys' 'time' 'score' 'defeated' 'value': value adds a socket), a, invert.
import { Model, V3, TAU, clamp, mix, extrude, lathe, tube, ball, starPts, heartPts, circlePts, rbox } from '../worldkit.js';
import { logicBase, logicHitbox, LAMP, LIDS, paint, TRIM } from './_logic.js';
import { finish, lit, lamps } from './_logicmore.js';

const RISE = 0.33, PEG = 0.4, BACKZ = -0.21, FRONTZ = 0.07, HIGH = 0.72, BOX = { lid: LIDS.compare, w: 1.3, d: 1.1, outputs: 1, outColors: [TRIM] };
const test = { '>=': (a, b) => a >= b - 1e-4, '>': (a, b) => a > b + 1e-4, '==': (a, b) => Math.abs(a - b) < 0.02, '<=': (a, b) => a <= b + 1e-4, '<': (a, b) => a < b - 1e-4 };
const opOf = (o) => (test[o.op] ? o.op : '>='), inputs = (o) => (o.source === 'value' ? 1 : 0), markY = (v) => 0.45 + 0.03 + PEG + v * RISE - 0.03;
function state(t, o) {
  const g = Math.min(0.8, o.target ?? 0.5), op = opOf(o); let v = o.value;
  if (v == null) { const S = [0.05, 0.3, 0.6, 1, 0.6, 0.3], q = t / 1.25, i = Math.floor(q), f = q - i, L = S.length, A = S[(((i - 1) % L) + L) % L], B = S[((i % L) + L) % L], k = clamp(f / 0.45); v = mix(A, B === 0.6 ? g : B, k < 1 ? 1 - (1 - k) ** 3 : 1); if (A === 0.6) v = mix(g, B, 1 - (1 - k) ** 3); }
  return { v, g, on: o.pass ?? test[op](v, g), a: o.a ?? v > 0.02 };
}
function badge(m, P, src, p) {
  const e = (pts, tone, d = 0.1, o = {}) => m.add(extrude(pts, d, { bevel: 0.03, bseg: 1, steps: 2, ...o }), P, { p, tone, shade: 1.2 });
  if (src === 'stars') return e(starPts(0.17, 0.095), 0xffc928, 0.11, { round: 0.025 });
  if (src === 'hearts') return e(heartPts(0.32, 20), 0xff3558, 0.12);
  if (src === 'keys') { e(circlePts(0.09, 14, -0.08), 0xffb52e, 0.09, { holes: [circlePts(0.035, 8, -0.08).reverse()], bevel: 0.02 }); return m.add(extrude([[0, -0.025], [0.09, -0.025], [0.09, -0.075], [0.125, -0.075], [0.125, -0.025], [0.15, -0.025], [0.15, -0.075], [0.19, -0.075], [0.19, 0.025], [0, 0.025]], 0.07, { bevel: 0.012, bseg: 1, round: 0.008, steps: 1 }), P, { p, tone: 0xffb52e }); }
  if (src === 'time') { e(circlePts(0.16, 18), 0x2f7de8, 0.1); e(circlePts(0.12, 16), 0xffffff, 0.13, { bevel: 0.01 }); for (const [r, l] of [[0, 0.09], [-2, 0.065]]) m.add(rbox(0.032, l, 0.15, 0.01, { seg: 1 }), P, { p, r: [0, 0, r], tone: 0x2b3a78 }); return m; }
  if (src === 'score') return e([[-0.13, -0.11, 0.03], [0.13, -0.11, 0.03], [0.18, 0.11, 0.015], [0.075, 0.02, 0.015], [0, 0.15, 0.015], [-0.075, 0.02, 0.015], [-0.18, 0.11, 0.015]], 0xffc02e, 0.12, { bevel: 0.015 });
  if (src === 'defeated') { m.add(ball(0.13, 12, 8, 1.1, 0.95, 0.75), P, { p, tone: 0x9a55f0 }); for (const s of [-1, 1]) { m.add(lathe([[0.045, 0], [0.012, 0.12], [0, 0.125]], { seg: 7, fillet: 0.01, steps: 1 }), P, { p: [p[0] + s * 0.09, p[1] + 0.07, p[2]], r: [0, 0, -s * 0.5], tone: 0xffffff }); m.add(ball(0.032, 7, 5), P, { p: [p[0] + s * 0.05, p[1] + 0.01, p[2] + 0.085], tone: 0xffffff }); } return m; }
  if (src === 'value') return m.add(tube(circlePts(0.105, 10), 0.045, 0.045, { closed: true, seg: 8, rings: 16, up: V3(0, 0, 1) }), P, { p, shade: 1.2, tone: TRIM });
  m.add(lathe([[0, -0.03], [0.115, -0.03], [0.13, -0.055], [0.155, -0.055], [0.165, 0], [0.155, 0.055], [0.13, 0.055], [0.115, 0.03], [0, 0.03]], { seg: 16, fillet: 0 }), P, { p, r: [TAU / 4, 0, 0], tone: 0xffb52e, shade: 1.15 }); return e(starPts(0.105, 0.045, 4), 0xfff0b0, 0.1, { bevel: 0.015, round: 0.01 }); // the game's spark coin
}
export default {
  id: 'logic_compare', label: 'Comparator', family: 'Logic', size: [1.4, 0.9, 1.3],
  build(o = {}) {
    const m = new Model(), P = paint(), op = opOf(o), B = logicBase(m, { ...BOX, ...o, inputs: inputs(o) });
    // the chart: a fat ruler with marks down one edge, standing in a slot
    m.add(extrude([[-0.26, 0, 0.02], [0.26, 0, 0.02], [0.32, HIGH - 0.08, 0.14], [0.12, HIGH + 0.03, 0.1], [-0.12, HIGH + 0.03, 0.1], [-0.32, HIGH - 0.08, 0.14]], 0.11, { bevel: 0.03, bseg: 1, steps: 3 }), P, { p: [0, B.top - 0.02, BACKZ], tone: 0xfff0c4, shade: 1.15, ao: false });
    m.add(rbox(0.72, 0.1, 0.24, 0.04, { seg: 1 }), P, { p: [0, B.top - 0.015, BACKZ], tone: 0xff8a3c });
    for (let i = 0; i < 6; i++) { const l = i % 2 ? 0.1 : 0.19; m.add(rbox(l, 0.034, 0.13, 0.012, { seg: 1 }), P, { p: [-0.262 - i * 0.008 + l / 2, B.top + 0.135 + i * 0.085, BACKZ], tone: 0xb8502a }); }
    badge(m, P, o.source || 'coins', [0, B.top + HIGH + 0.1, BACKZ]);
    // the peg on its rising stripy stem, coming up through a collar
    m.add(lathe([[0.215, -0.01], [0.215, 0.03], [0.14, 0.035], [0.135, 0.004]], { seg: 16, fillet: 0.015, steps: 1 }), P, { p: [0, B.top, FRONTZ], tone: 0xff8a3c });
    const peg = m.node('peg', [0, B.top + 0.03, FRONTZ]);
    for (let i = 0; i < 4; i++) m.add(lathe([[0.115, -0.095 * (i + 1)], [0.115, -0.095 * i]], { seg: 12, fillet: 0 }), P, { in: peg, tone: i % 2 ? 0xfff3da : 0xff5f6e, ao: false });
    m.add(lathe([[0, 0], [0.165, 0], [0.17, 0.05], [0.085, 0.19], [0.07, 0.24], [0, 0.24]], { seg: 14, fillet: 0.035, steps: 1 }), LAMP.off(), { in: peg, ao: false });
    m.add(ball(0.125, 12, 9), LAMP.off(), { in: peg, p: [0, PEG - 0.125, 0], ao: false });
    for (const s of [-1, 1]) m.add(ball(0.026, 7, 5, 1, 1.35, 0.6), P, { in: peg, p: [s * 0.048, PEG - 0.115, 0.116], tone: 0x2b2a55, ao: false });
    // the band that slides on the board, with an ear at each end
    const mk = m.node('mark', [0, markY(0.5), BACKZ]);
    m.add(rbox(0.76, 0.09, 0.2, 0.035, { seg: 1 }), P, { in: mk, p: [0, -0.045, 0], tone: 0xf0304e, ao: false });
    const turn = op[0] === '>' ? 0 : op[0] === '<' ? Math.PI : null;
    for (const s of [-1, 1]) m.add(extrude([[-0.15, -0.1, 0.035], [0.15, -0.1, 0.035], [0, 0.15, 0.035]], 0.16, { bevel: 0.03, bseg: 1, steps: 2 }), LAMP.off(), { in: mk, p: [s * 0.44, 0, 0], r: [0, 0, turn ?? s * TAU / 4], ao: false });
    return finish(m);
  },
  animate(g, t, o = {}) {
    const s = state(t, o); lamps(g, inputs(o) ? [s.a] : [], [s.on !== !!o.invert]);
    g.getObjectByName('peg').position.y = 0.48 + s.v * RISE; g.getObjectByName('mark').position.y = markY(s.g); lit(g, 'peg', s.on); lit(g, 'mark', s.on);
  },
  variants: [
    { label: 'At least, not there yet', opts: { value: 0.1 } }, { label: 'At least, reached', opts: { value: 0.5 } }, { label: 'At least, well past', opts: { value: 1 } }, { label: 'At most, passing', opts: { op: '<=', value: 0.2, source: 'time' } }, { label: 'At most, too many', opts: { op: '<=', value: 1, source: 'time' } },
    { label: 'Exactly, matched, stars', opts: { op: '==', value: 0.5, target: 0.5, source: 'stars' } }, { label: 'Low amount, hearts', opts: { target: 0.15, value: 0.5, source: 'hearts' } }, { label: 'Keys', opts: { source: 'keys', value: 0.3 } }, { label: 'Score', opts: { source: 'score', value: 0.8 } }, { label: 'Enemies defeated', opts: { source: 'defeated', value: 0.6 } },
    { label: 'Channel value, with a socket', opts: { source: 'value', value: 0.3 } }, { label: 'Inverted, not there yet', opts: { value: 0.1, invert: true } },
  ],
  hitbox: (o = {}) => [...logicHitbox({ ...BOX, inputs: inputs(o), symbol: [0.66, 0.98, 0.18], cz: BACKZ }), { type: 'box', size: [1.14, 0.26, 0.2], pos: [0, markY(Math.min(0.8, o.target ?? 0.5)) - 0.13, BACKZ], note: 'band, moves with the amount' }, { type: 'cylinder', size: [0.18, 0.72], pos: [0, 0.45, FRONTZ], note: 'peg, at its tallest' }],
  notes: 'A height chart. The peg grows with the number being watched and the red band marks the amount. When the peg passes the test it glows and the nose lights. The ears on the band point up for at least, down for at most and inwards for exactly. The badge on top shows what is counted. The box, chart and peg are solid.',
};
