// Ladder. One idea: a fat, handmade ladder whose rails curl over the ledge like walking sticks, with their ends dipped in paint,
// and one missing rung replaced by whatever was lying around (a green branch, a spanner, a mint stick).
// The rails are three pieces, foot + run + hook. Only the run gets longer, and rungs repeat exactly where the game had them.
import { Model, mats, M, V3, TAU, tube, lathe, ball, extrude, clamp, rng, shiftUV, skinGrid } from '../worldkit.js';
import { stripes, toy, cuts, leaf, wraps, boxRing } from './_climbing.js';
import { timber } from './_doors.js';

const num = (v, d, a, b) => clamp(Number.isFinite(+v) && v != null ? +v : d, a, b);
const dims = (o = {}) => ({ L: num(o.length ?? o.height ?? o.size?.[1], 4, 0.5, 64), W: num(o.width ?? o.size?.[0], 0.9, 0.5, 3), style: LOOK[o.style] ? o.style : 'wood' });
export const rungYs = (L) => { const n = Math.max(1, Math.floor((L - 0.15) / 0.3)), p = (L - 0.35) / Math.max(1, n - 1); return Array.from({ length: n }, (_, i) => 0.25 + i * p); }; // the game's own spacing

// w, d: half width and half depth of a rail; sq: how square it is; r: rung radius
const LOOK = {
  wood: { w: 0.096, d: 0.1, sq: 3.2, r: 0.06, wob: 0.014 },
  metal: { w: 0.084, d: 0.084, sq: 2, r: 0.054, wob: 0 },
  rope: { w: 0.062, d: 0.062, sq: 2, r: 0.06, wob: 0.026 },
  candy: { w: 0.094, d: 0.094, sq: 2, r: 0.06, wob: 0 },
  gold: { w: 0.084, d: 0.09, sq: 3, r: 0.056, wob: 0 },
};
const paints = {
  wood: () => { const wood = timber(); return { rail: wood, rung: wood, dip: toy(), band: mats.rope(0xffdf9c), railTone: 0xffb452, rungTone: [0xffe9b8, 0xffdfa2, 0xfff0cc], dipTone: 0xff6048 }; },
  metal: () => ({ rail: toy(), rung: M(0xdfe8f6, { kind: 'metal' }), dip: toy(), band: toy(), railTone: 0x4b86f0, rungTone: [0xffffff], dipTone: 0xffcf2e, bandTone: 0xffcf2e }),
  rope: () => ({ rail: mats.rope(0xffd88e), rung: timber(), dip: mats.rope(0xffd88e), band: mats.rope(0xffd88e), railTone: 0xffffff, rungTone: [0xf0a35c, 0xe39550, 0xf7b06a], dipTone: 0xffffff }),
  candy: () => { const t = M(0xffffff, { tex: stripes('cane', 0.5, [['#fffaf2', 1], ['#ff4f86', 1]], 2), kind: 'gloss', reflect: 0.03, glow: 0.14 }); return { rail: t, rung: toy(), dip: t, band: toy(), railTone: 0xffffff, rungTone: [0xfff0cf, 0xffc3da], dipTone: 0xffffff, bandTone: 0x7fe0b8 }; },
  gold: () => { const g = M(0xffc632, { kind: 'metal', glow: 0.13, emissive: 0xffb020 }); return { rail: g, rung: toy(), dip: g, band: toy(), railTone: 0xffffff, rungTone: [0xfff3d8], dipTone: 0xffffff, bandTone: 0xe8407a }; },
};

// Turned rung lying along X: slim where it enters the rail, fat in the middle, with a round peg head outside
function rung(W, S, long) {
  const h = W / 2 + S.w + 0.055, i = W / 2 + S.w * 0.6, r = S.r;
  const half = long ? [[r * 0.75, -h], [r * 1.12, -h + 0.03]] : [[r * 0.7, -h], [r * 1.2, -h + 0.022], [r * 1.15, -i], [r * 0.92, -W / 2 + S.w]];
  const side = [[0, -h], ...half], mid = long ? [] : [[r * 1.08, -W * 0.2], [r * 1.08, W * 0.2]];
  return lathe([...side, ...mid, ...side.slice().reverse().map(([a, y]) => [a, -y])], { seg: long ? 6 : 8, fillet: 0, cos: 0.2 }).rotateZ(Math.PI / 2);
}

// The odd one out
function spare(m, y, W, S, style, P) {
  const h = W / 2 + S.w + 0.07;
  if (style === 'wood' || style === 'rope') {        // a fresh branch with the bark on, still growing a leaf or two
    const bark = timber();
    m.add(tube([[-h - 0.03, y - 0.012, 0], [-W * 0.2, y + 0.022, 0.012], [W * 0.18, y - 0.014, 0], [h + 0.05, y + 0.03, 0]], (v) => 0.07 - 0.012 * v, undefined, { seg: 8, rings: 8 }), bark, { tone: 0xb06a48 });
    for (const s of [-1, 1]) m.add(ball(0.052, 8, 5, 0.35, 1, 1), bark, { p: [s * (h + 0.035), y + (s > 0 ? 0.028 : -0.012), 0], tone: 0xfff0c8 });
    m.add(tube([[0.02, y, 0.03], [0.04, y + 0.03, 0.08], [0.06, y + 0.07, 0.1]], (v) => 0.022 - 0.008 * v, undefined, { seg: 5, rings: 3 }), bark, { tone: 0xb06a48 });
    const n = m.node('sprig', [0.06, y + 0.065, 0.1]);
    for (const [a, b, l] of [[1.05, 0.35, 0.27], [-0.75, 0.3, 0.24]]) m.add(leaf(l, 0.085, 0.05), M(0xffffff), { in: n, r: [b, 0, a], shade: 1.35, tone: a < 0 ? 0x74e043 : 0xa2f05a, ao: false });
    const pink = M(0xffffff); // and a blossom
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; m.add(ball(0.05, 6, 4, 1, 1, 0.45), pink, { in: n, p: [Math.cos(a) * 0.05 - 0.01, Math.sin(a) * 0.05 + 0.03, 0.055], tone: 0xff8fc0, shade: 1.25, ao: false }); }
    m.add(ball(0.034, 7, 5, 1, 1, 0.7), pink, { in: n, p: [-0.01, 0.03, 0.08], tone: 0xffdc3a, shade: 1.2, ao: false });
    for (const s of [-1, 1]) for (const k of [-1, 1]) m.add(boxRing(S.w + 0.02, S.d + 0.02, 0.026, S.sq, 4, 12), P.band, { p: [s * W / 2, y, 0], r: [k * 0.5, 0, 0] }); // lashed on with a cross of rope
  } else if (style === 'metal') {                    // a big spanner
    const R = 0.125, o = [[-W / 2 - 0.02, -0.05], [W / 2 - 0.06, -0.05], [W / 2 + 0.02, -0.05], [W / 2 + 0.02, 0.05], [-W / 2 - 0.02, 0.05]];
    m.add(extrude(o, 0.075, { bevel: 0.02, round: 0.01, bseg: 1 }), P.dip, { p: [0, y, 0], tone: 0xff7a52, shade: 1.15 });
    for (const s of [-1, 1]) {
      const a0 = 0.62, N = 9, jaw = [[0.02, -0.045, 0.02]]; for (let i = 0; i <= N; i++) { const a = -a0 - i / N * (TAU - 2 * a0); jaw.unshift([Math.cos(a) * R, Math.sin(a) * R, i === 0 || i === N ? 0.012 : 0]); } jaw.push([0.02, 0.045, 0.02]);
      m.add(extrude(jaw.reverse(), 0.075, { bevel: 0.02, round: 0, bseg: 1, steps: 2 }), P.dip, { p: [s * (h + 0.04), y, 0], r: [0, s < 0 ? Math.PI : 0, 0.26 * s], tone: 0xff7a52, shade: 1.15 });
    }
  } else m.add(rung(W, S, false), P.rung, { p: [0, y, 0], tone: style === 'candy' ? 0x63dcae : 0x9fc4ff }); // a mint stick, a silver-blue one
}

function rail(m, s, L, W, S, P, style, long) {
  const x = s * W / 2, a = L < 0.95 ? Math.min(0.38, L * 0.7) : 0.42, b = L < 0.95 ? a : L - 0.27, ph = s * 1.3, o = { seg: long ? 8 : 10, square: S.sq, up: V3(0, 0, 1) };
  const wob = (y) => S.wob * Math.sin(y * 2.3 + ph) * clamp((y - a) * 3) * clamp((b - y) * 3);
  const sec = (geo, mat, tone, v0) => m.add(shiftUV(geo, s * 0.23, v0), mat, { tone });
  // foot: splayed a little and swollen, so it stands firmly
  if (style === 'rope') { sec(tube([[x, 0.1, 0], [x, 0.25, 0], [x, a + 0.01, 0]], S.w, S.d, { ...o, rings: 3 }), P.dip, P.dipTone, 0); m.add(lathe([[0, 0], [0.1, 0], [0.085, 0.08], [0.05, 0.12], [0.05, 0.15]], { seg: 10, fillet: 0.02 }), P.dip, { p: [x, 0, 0], tone: 0xfff0d0 }); m.add(ball(0.1, 9, 6, 1, 1, 0.85), P.band, { p: [x, L + 0.035, -0.27] }); m.add(boxRing(0.056, 0.056, 0.028, 2, 5, 10), P.dip, { p: [x, 0.13, 0] }); }
  else {
    const f = style === 'candy' || style === 'gold' ? 0.02 : 0.055, dip = P.dip !== P.rail || P.dipTone !== P.railTone;
    const px = (y) => x + s * f * (1 - y / a) ** 2, at = (y0, y1, g, rings) => { const pts = [0, 0.33, 0.67, 1].map((k) => { const y = y0 + (y1 - y0) * k; return [px(y), y, 0]; }), gr = (v) => 1 + 0.32 * (1 - (y0 + (y1 - y0) * v) / a) ** 2 + g; return tube(pts, (v) => S.w * gr(v), (v) => S.d * gr(v), { ...o, rings }); };
    sec(at(0, a + 0.01, 0, 4), P.rail, P.railTone, 0);
    if (dip) sec(at(0.004, 0.15, 0.07, 2), P.dip, P.dipTone, 0);
  }
  // run: gently wandering, as if cut by hand
  if (b > a) { const ys = cuts(a, b, 0.4, 40); sec(skinGrid(o.seg, ys.length - 1, (u, v) => { const y = ys[Math.round(v * (ys.length - 1))], q = u * TAU, c = Math.cos(q), t = Math.sin(q), k = 1 / Math.pow(Math.abs(c) ** S.sq + Math.abs(t) ** S.sq, 1 / S.sq); return V3(x + wob(y) + c * k * S.w, y - a, t * k * S.d); }, {}).translate(0, a, 0), P.rail, P.railTone, a); }
  // hook: over the ledge behind, ending in a round knob
  const y = L + 0.035, hk = [[x, b - 0.01, 0], [x, L - 0.09, 0], [x, L - 0.02, -0.015], [x, y, -0.09], [x, y + 0.012, -0.18], [x, y, -0.28]];
  sec(tube(hk, S.w, S.d * 0.94, { ...o, rings: 9 }), P.rail, P.railTone, b);
  if (style === 'candy') m.add(ball(S.w * 0.99, 10, 6, 1, 1, 0.5), P.band, { p: [x, y, -0.28], tone: 0xfffaf2 });
  else m.add(lathe([[0, 0], [S.w + 0.012, 0], [S.w + 0.032, 0.06], [S.w + 0.02, 0.11], [0, 0.14]], { seg: 14, fillet: 0.04, steps: 2 }).rotateX(-Math.PI / 2), P.dip, { p: [x, y, -0.23], tone: P.dipTone });
  // the joints are hidden under rope, flanges, icing or a jewelled band
  for (const j of b > a ? [a, b] : [a]) {
    if (style === 'wood') wraps(m, P.band, x, j, 0, S.w, S.d, { n: 3, r: 0.027, square: S.sq, seg: 4, rings: 12 });
    else if (style !== 'rope') m.add(lathe([[0.05, -0.05], [S.w + 0.03, -0.045], [S.w + 0.03, 0.045], [0.05, 0.05]], { seg: 14, fillet: 0.018, steps: 2 }), P.band, { p: [x, j, 0], s: [1, 1, S.d / S.w], tone: P.bandTone });
  }
}

export default {
  id: 'ladder', label: 'Ladder', family: 'Climbing', size: [0.9, 4, 0.2],
  build(opts = {}) {
    const { L, W, style } = dims(opts), S = LOOK[style], P = paints[style](), m = new Model(), ys = rungYs(L), long = L > 6, R = rng(7);
    for (const s of [-1, 1]) rail(m, s, L, W, S, P, style, long);
    const odd = ys.length < 3 ? -1 : Math.min(ys.length - 2, 3), g = rung(W, S, long);
    ys.forEach((y, i) => {
      if (i === odd) { spare(m, y, W, S, style, P); return; }
      m.add(shiftUV(g.clone(), R(), R()), P.rung, { p: [0, y, 0], r: [R() * TAU, 0, S.wob ? (R() - 0.5) * 0.03 : 0], tone: P.rungTone[i % P.rungTone.length] });
      if (style === 'rope' && !long) for (const s of [-1, 1]) m.add(ball(0.082, 7, 5, 1, 0.75, 1), P.band, { p: [s * W / 2, y - 0.055, 0] }); // a knot under every rung
    });
    return m.done({ ao: L > 12 ? 0 : 0.5 });
  },
  animate(group, t) { const n = group.getObjectByName('sprig'); if (n) n.rotation.set(Math.sin(t * TAU * 0.5) * 0.1, 0, Math.sin(t * TAU * 0.25) * 0.14); },
  variants: [
    { label: 'Wood, 4 m', opts: { length: 4, width: 0.9 } }, { label: 'Short, 2 m', opts: { length: 2 } }, { label: 'Tall, 8 m', opts: { length: 8 } }, { label: 'Wide, 2 m across', opts: { length: 4, width: 2 } },
    { label: 'Metal', opts: { style: 'metal' } }, { label: 'Rope', opts: { style: 'rope' } }, { label: 'Candy', opts: { style: 'candy' } }, { label: 'Gold', opts: { style: 'gold' } },
  ],
  hitbox: (opts = {}) => { const { L, W } = dims(opts); return [
    { type: 'box', size: [W + 0.2, L, 0.18], pos: [0, 0, 0], climb: 'ladder', note: 'slim and solid: climb either side' },
    { type: 'box', size: [W + 0.1, L, 1], pos: [0, 0, 0], sensor: true, climb: 'ladder', standoff: 0.42, note: 'reach: Pip grabs on inside this' },
  ]; },
  notes: 'A chunky handmade ladder. Its rails curl over the ledge at the top, and the feet and hooks are dipped in red paint. One rung went missing, so somebody tied on a fresh branch that is still growing leaves and a pink blossom, and they sway a little. It comes in any height and width with the same rung spacing as before, and in wood, metal, rope, candy and gold. The ladder is one slim solid shape you can climb from both sides.',
};
