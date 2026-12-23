import { Model, extrude, lathe, arrowPts, shiftUV, spread } from '../worldkit.js';
// Second round, plain: a rounded shelf on two trumpet legs, with a fat arrow: jump up through it.
import { boardMat, shine, stoneMat, steel, WHITE, RED, BLUE } from './_plain.js';
const T = 0.24, LOOK = { wood: [() => boardMat(), RED, WHITE], stone: [() => stoneMat(0xfff0d2), 0x9a86e6, 0x9a86e6], metal: [steel, 0xffb81f, BLUE], candy: [() => shine(0xff8cc4), 0xfff2e2, WHITE] };
const size = (o = {}) => { const s = o.size || [3, 0.4, 2]; return [Math.max(0.6, s[0]), Math.max(T, s[1]), Math.max(0.5, s[2])]; }, legsOf = (o) => Math.max(0, o.legs ?? 3);
const xs = (w) => { const n = Math.max(1, Math.round(w / 3) + (w >= 1.8 ? 1 : 0)), a = w / 2 - 0.42; return n === 1 ? [0] : Array.from({ length: n }, (_, i) => -a + 2 * a * i / (n - 1)); }, back = (d) => -d / 2 + Math.min(0.4, d / 2);
export default {
  id: 'vw_ledge', label: 'Ledge Platform', family: 'Side view kit', size: [3, 0.4, 2],
  build(opts = {}) {
    const m = new Model(), [w, h, d] = size(opts), legs = legsOf(opts), [slab, leg, mark] = LOOK[opts.look] || LOOK.wood, y0 = h - T, r = Math.min(0.36, w * 0.24, d * 0.24);
    const s = extrude([[-w / 2, -d / 2, r], [w / 2, -d / 2, r], [w / 2, d / 2, r], [-w / 2, d / 2, r]], T, { bevel: 0.08, steps: 3, bseg: 2 }).rotateX(-Math.PI / 2); shiftUV(s, 0.25, 0); m.add(s, slab(), { p: [0, h - T / 2, 0], ao: false, shade: (x, y, z, nx, ny) => (ny < -0.6 ? 0.8 : 1) });
    const k = Math.min(1, d * 0.42); for (const { x } of spread(w, 3)) m.add(extrude(arrowPts(k * 0.95, k * 1.1, 0.42), 0.06, { bevel: 0.02, round: 0.05, steps: 1, bseg: 1 }), shine(mark), { p: [x, h + 0.005, 0.02], r: [-Math.PI / 2, 0, 0], ao: false, shadow: false });
    const f = -legs, L = y0 + 0.04 - f, q = Math.min(1, d / 1.2), foot = [[0, 0], [0.3 * q, 0], [0.26 * q, 0.1], [0.15 * q, 0.34]];
    if (legs > 0.05) for (const x of xs(w)) m.add(lathe([...foot, [0.15 * q, Math.max(L - 0.42, 0.06)], [0.36 * q, L]], { seg: 10, fillet: 0.12, steps: 2, cos: -1 }), shine(leg, { glow: 0.24 }), { p: [x, f, back(d)], ao: false, shade: (a, y) => 0.88 + 0.12 * Math.min(1, (L - y) / 0.4) });
    return m.done({ ao: 0, ground: false });
  },
  variants: [{ label: 'Wood, 3 x 2 m', opts: {} }, { label: 'Stone', opts: { look: 'stone' } }, { label: 'Candy', opts: { look: 'candy' } }, { label: 'Small, 1 x 1 m', opts: { size: [1, 0.4, 1], legs: 1.5 } }, { label: 'Long and floating, 9 x 2 m, metal', opts: { size: [9, 0.4, 2], legs: 0, look: 'metal' } }],
  hitbox: (opts = {}) => { const [w, h, d] = size(opts), legs = legsOf(opts); return [{ type: 'box', size: [w, T, d], pos: [0, h - T, 0], oneWay: true, note: 'jump up through it, land on top' }, ...(legs > 0.05 && d >= 1.4 ? xs(w).map((x) => ({ type: 'cylinder', size: [0.16, legs + h - T], pos: [x, -legs, back(d)], note: 'leg, at the back' })) : [])]; },
  notes: 'A rounded shelf on two legs that widen like trumpets, with one fat arrow on top: jump up through it from below and land on it. The legs stand at the back and are solid, except on very narrow ledges. They can be any length or left out. Wood, stone, metal and candy change only the colours.',
};
