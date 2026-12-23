import { Model, M, V3, TAU, tube, lathe, clamp, sstep, extrude, starPts } from '../worldkit.js';
// Second round, plain: a foot, one fat coil, one shiny domed cushion with one star.
import first from './_r1_spring.js';
const TOP = { berry: 0xf0464f, sky: 0x3f9bf0, grape: 0x9a63e0 }, FOOT = 0.14, SPAN = 0.42;
function build({ color = 'berry', round } = {}) {
  if (round === 1) return first.build({ color });
  const m = new Model(), shine = (c, o) => M(c, { kind: 'gloss', reflect: 0.06, glow: 0.12, ...o });
  m.add(lathe([[0.8, 0], [0.8, 0.1], [0.62, FOOT], [0, FOOT]], { seg: 14, fillet: 0.05, steps: 1, cos: 0.2 }), shine(0x4a6fd8));
  const coil = m.node('coil', [0, FOOT, 0]), N = 20, turns = 2;
  m.add(tube(Array.from({ length: N + 1 }, (_, i) => { const a = i / N * turns * TAU + 2.4; return V3(Math.sin(a) * 0.5, -0.04 + i / N * (SPAN + 0.1), Math.cos(a) * 0.5); }), 0.085, 0.085, { seg: 5, rings: 22, caps: false }), shine(0xffd23c), { in: coil, ao: false });
  const top = m.node('top', [0, FOOT + SPAN, 0]);
  m.add(lathe([[0, 0], [0.66, 0], [0.77, 0.08], [0.66, 0.18], [0.36, 0.25], [0, 0.27]], { seg: 16, fillet: 0.03, steps: 1, cos: 0.1 }), shine(TOP[color] || TOP.berry), { in: top, ao: false, shade: (x, y) => 0.8 + 0.2 * sstep(0, 0.1, y) });
  // a plump white star, raised a little so it follows the dome
  m.add(extrude(starPts(0.4, 0.23), 0.1, { bevel: 0.035, round: 0, steps: 1, bseg: 1 }), shine(0xffffff), { in: top, p: [0, 0.235, 0], r: [-Math.PI / 2, 0, 0], ao: false, shadow: false });
  return m.done({ ao: 0.35 });
}
export default {
  id: 'spring', label: 'Spring Pad', family: 'Contraptions', size: [1.6, 0.86, 1.6], build,
  animate(g, t, opts = {}) {
    if (opts.round === 1) return first.animate(g, t, opts);
    const k = (((t - 1) % 2.4) + 2.4) % 2.4, dn = 0.09, q = k < dn ? -0.55 * sstep(0, dn, k) : -0.55 * Math.exp(-3.2 * (k - dn)) * Math.cos(12.4 * (k - dn)) * (1 - sstep(1.6, 2.3, k)), s = clamp(1 + q, 0.4, 1.8);
    const coil = g.getObjectByName('coil'), top = g.getObjectByName('top'); coil.scale.set(1, s, 1); top.position.y = FOOT + SPAN * s; top.scale.set(1 - q * 0.12, 1 + q * 0.3, 1 - q * 0.12);
  },
  variants: [{ label: 'Berry', opts: { color: 'berry' } }, { label: 'Sky', opts: { color: 'sky' } }, { label: 'Grape', opts: { color: 'grape' } }, { label: 'First round', opts: { color: 'berry', round: 1 } }],
  hitbox: [{ type: 'cylinder', size: [0.8, FOOT], pos: [0, 0, 0], note: 'solid foot' }, { type: 'cylinder', size: [0.55, SPAN], pos: [0, FOOT, 0], note: 'solid coil' }, { type: 'cylinder', size: [0.76, 0.27], pos: [0, FOOT + SPAN, 0], bouncy: true, note: 'cushion, throws Pip up' }],
  notes: 'A foot, one fat coil and a smooth cushion with a star. Shiny toy colours. The coil squashes and springs back, and a ground pound throws Pip higher.',
};
