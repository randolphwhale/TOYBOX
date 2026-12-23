import { Model, M, TAU, extrude, lathe, rectPts, starPts, heartPts, picture, rbox, clamp } from '../worldkit.js';
import { GOLD, INK, RED, YELLOW, SKY, GRAPE } from './_plain.js';
// COMPARATOR: a pair of scales. What you have sits on the left, the test and its amount on the right.
import { logicBody, logicHitbox, setLit, toy, LOGIC } from './_p_logic.js';
const PY = 0.68, Z = -0.1, ARM = 0.39, TILT = 0.2;
const TEST = { '>=': ['≥', (a, b) => a >= b], '>': ['>', (a, b) => a > b], '==': ['=', (a, b) => Math.abs(a - b) < 0.02], '<=': ['≤', (a, b) => a <= b], '<': ['<', (a, b) => a < b] }, test = (o) => TEST[o.op] || TEST['>='];
const label = (s) => M(0xffffff, { tex: picture('cmp' + s, 256, 192, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.fillStyle = '#4a3b52'; g.textAlign = 'center'; g.textBaseline = 'middle'; let k = 140; do g.font = `900 ${k}px "Trebuchet MS", system-ui, sans-serif`; while (g.measureText(s).width > w * 0.84 && (k -= 4) > 20); g.fillText(s, w / 2, h / 2 + k * 0.05); }), glow: 0.16 });
const ONE = [[-0.2, -0.36, 0.03], [0.24, -0.36, 0.03], [0.24, -0.2, 0.03], [0.12, -0.2, 0], [0.12, 0.38, 0.04], [-0.05, 0.38, 0.04], [-0.24, 0.22, 0.03], [-0.16, 0.08, 0.03], [-0.08, 0.13, 0], [-0.08, -0.2, 0], [-0.2, -0.2, 0.03]];
// what is counted, one fat token about 0.4 m high standing on y = 0
function token(add, src) {
  const e = (pts, c, y, d = 0.16, z = 0) => add(extrude(pts, d, { bevel: 0.045, steps: 1, bseg: 1 }).translate(0, y, z), c), disc = (c, r = 0.21, d = 0.13) => add(lathe([[0, -d / 2], [r, -d / 2], [r, d / 2], [0, d / 2]], { seg: 14, fillet: 0.03, steps: 1 }).rotateX(TAU / 4).translate(0, r, 0), c);
  if (src === 'stars') return e(starPts(0.25, 0.14), YELLOW, 0.19);
  if (src === 'hearts') return e(heartPts(0.46, 16), RED, 0.2);
  if (src === 'time') { disc(0xffffff, 0.23); return e([[-0.035, -0.035, 0.02], [0.13, -0.035, 0.03], [0.13, 0.035, 0.03], [0.035, 0.035, 0], [0.035, 0.17, 0.03], [-0.035, 0.17, 0.03]], RED, 0.22, 0.2); }
  if (src === 'keys') { add(lathe([[0, -0.085], [0.07, -0.085], [0.07, 0.085], [0, 0.085]], { seg: 8, fillet: 0 }).rotateX(TAU / 4).translate(0, 0.32, 0), INK); return e([[-0.07, 0, 0.03], [0.19, 0, 0.03], [0.19, 0.11, 0.03], [0.07, 0.11, 0], ...Array.from({ length: 9 }, (_, i) => { const q = -1.1 + i / 8 * (Math.PI + 2.2); return [Math.cos(q) * 0.17, 0.32 + Math.sin(q) * 0.15, 0]; }), [-0.07, 0.19, 0]], GOLD, 0); }
  if (src === 'score') return e([[-0.19, 0, 0.03], [0.19, 0, 0.03], [0.24, 0.32, 0.02], [0.1, 0.17, 0.02], [0, 0.37, 0.02], [-0.1, 0.17, 0.02], [-0.24, 0.32, 0.02]], GOLD, 0);
  if (src === 'value') return disc(0xffffff);
  if (src === 'defeated') { disc(GRAPE, 0.23); for (const k of [1, -1]) add(rbox(0.09, 0.3, 0.2, 0.025, { seg: 1 }).translate(0, -0.15, 0).rotateZ(k * TAU / 8).translate(0, 0.23, 0), 0xffffff); return; }
  disc(GOLD); for (const s of [1, -1]) { const g = extrude(ONE.map((p) => p.map((q) => q * 0.3)), 0.05, { bevel: 0.012, steps: 1, bseg: 1 }).translate(0, 0, 0.07); if (s < 0) g.rotateY(Math.PI); add(g.translate(0, 0.2, 0), 0xffffff); }
}
export default {
  id: 'logic_compare', label: 'Comparator', family: 'Logic', size: [1.4, 0.9, 1.3],
  build(o = {}) {
    const m = new Model(); logicBody(m, { color: LOGIC.compare, inputs: 0, invert: o.invert });
    m.add(lathe([[0.25, 0], [0.12, 0.2, 0.06], [0.07, PY - 0.38]], { seg: 10, fillet: 0.03, steps: 1 }), toy(), { p: [0, 0.38, Z], tone: SKY });
    const beam = m.node('beam', [0, PY, Z]), P = { in: beam, ao: false }; // a bowed plank with both ends turned up a little
    m.add(extrude([[-0.62, 0.06, 0.05], [-0.6, -0.03, 0.04], [-0.3, -0.05, 0.1], [0, -0.09, 0.1], [0.3, -0.05, 0.1], [0.6, -0.03, 0.04], [0.62, 0.06, 0.05]], 0.36, { bevel: 0.035, steps: 1, bseg: 1 }), toy(), { ...P, tone: SKY });
    token((g, c) => m.add(g, toy(), { ...P, p: [-ARM, 0.05, 0], tone: c }), o.source || 'coins');
    const g = rbox(0.44, 0.33, 0.24, 0.05, { seg: 1 }), p = g.attributes.position, u = g.attributes.uv, n = g.attributes.normal, third = p.count / 3; // the text faces both ways, the narrow sides stay white
    for (let i = 0; i < p.count; i++) u.setXY(i, i < third ? 0.01 : 0.5 + (i >= 2 * third && n.getZ(i) < 0 ? -1 : 1) * p.getX(i) / 0.44, p.getY(i) / 0.33);
    m.add(g, label(test(o)[0] + (o.amount ?? 10)), { in: beam, p: [ARM, 0.05, 0], ao: false });
    return m.done({ ao: 0.35 });
  },
  // opts.value and opts.target = 0..1 (scale the real numbers), or opts.pass from the game; opts.amount = the number painted on the block. Without value it plays a demo.
  animate(g, t, o = {}) {
    const T = o.target ?? 0.5; let v = o.value, wob = 0;
    if (v == null) { const S = [0.1, 0.5, 0.9, 0.5], h = 1.5, i = Math.floor(t / h), f = t - i * h, a = S[(((i - 1) % 4) + 4) % 4], b = S[((i % 4) + 4) % 4], k = 1 - Math.exp(-f * 6); v = a + (b - a) * k; wob = Math.exp(-f * 3) * Math.sin(f * 11) * 0.07; if (f > 0.7) v = b; v += T - 0.5; }
    g.getObjectByName('beam').rotation.z = clamp((v - T) * 0.7, -TILT, TILT) + wob; setLit(g, 'out0', (o.pass ?? test(o)[1](v, T)) !== !!o.invert);
  },
  variants: [{ label: 'Coins, not enough yet', opts: { value: 0.1 } }, { label: 'Coins, enough', opts: { value: 0.9 } }, { label: 'Stars, exactly', opts: { source: 'stars', op: '==', value: 0.5, amount: 3 } }, { label: 'Time, no more than', opts: { source: 'time', op: '<=', value: 0.2, amount: 60 } }, { label: 'Hearts, at least', opts: { source: 'hearts', value: 0.8, amount: 2 } }],
  hitbox: () => [...logicHitbox({}), { type: 'cylinder', size: [0.17, 0.24], pos: [0, 0.4, Z], note: 'foot of the scales' }, { type: 'box', size: [1.28, 0.42, 0.36], pos: [0, 0.64, Z], note: 'scales, level' }],
  notes: 'A pair of scales. The token on the left is what is counted, the block on the right shows the test and the amount. The side with more goes down, and the arrow lights when the test is passed.',
};
