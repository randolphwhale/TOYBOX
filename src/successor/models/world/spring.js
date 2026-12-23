import { Model, V3, TAU, tube, lathe, clamp, sstep, extrude, starPts } from '../worldkit.js';
// Second round, plain: a foot, one fat coil, one shiny domed cushion with one star.
import { shine } from './_plain.js';
const TOP = { berry: 0xf0464f, sky: 0x3f9bf0, grape: 0x9a63e0 };
export const COLOURS = { cushion: '#f0464f', coil: '#ffd23c', foot: '#4a6fd8', star: '#ffffff' };
// Sizes in metres for a pad sr times as wide and sh times as tall. The wire, foot and cushion keep their shape: a taller pad has more
// turns of the same wire, not a stretched one.
export function plan(sr = 1, sh = 1) {
  const k = Math.min(sr, sh), H = 0.83 * sh, foot = 0.14 * k, cushion = 0.27 * k, span = Math.max(0.1 * sh, H - foot - cushion);
  return { sr, sh, k, foot, cushion, span, r: 0.77 * sr, footR: 0.8 * sr, coilR: 0.5 * sr, wire: 0.085 * k, turns: Math.max(1, Math.round(4 * span / (0.42 * k)) / 2) };
}
function build({ color = 'berry', sr = 1, sh = 1 } = {}) {
  const P = plan(sr, sh), { k } = P, m = new Model(), rim = (r, d) => r - d * k; // edges keep their roundness on a wide pad
  m.add(lathe([[P.footR, 0], [P.footR, 0.1 * k], [rim(P.footR, 0.18), P.foot], [0, P.foot]], { seg: 14, fillet: 0.05 * k, steps: 1, cos: 0.2 }), shine(0x4a6fd8));
  const coil = m.node('coil', [0, P.foot, 0]), N = Math.round(10 * P.turns);
  m.add(tube(Array.from({ length: N + 1 }, (_, i) => { const a = i / N * P.turns * TAU + 2.4; return V3(Math.sin(a) * P.coilR, -0.04 * k + i / N * (P.span + 0.1 * k), Math.cos(a) * P.coilR); }), P.wire, P.wire, { seg: 5, rings: N + 2, caps: false }), shine(0xffd23c), { in: coil, ao: false });
  const top = m.node('top', [0, P.foot + P.span, 0]), r = P.r;
  m.add(lathe([[0, 0], [rim(r, 0.11), 0], [r, 0.08 * k], [rim(r, 0.11), 0.18 * k], [r * 0.4675, 0.25 * k], [0, 0.27 * k]], { seg: 16, fillet: 0.03 * k, steps: 1, cos: 0.1 }), shine(TOP[color] || TOP.berry), { in: top, ao: false, shade: (x, y) => 0.8 + 0.2 * sstep(0, 0.1 * k, y) });
  // a plump white star, raised a little so it follows the dome
  m.add(extrude(starPts(0.4 * sr, 0.23 * sr), 0.1 * k, { bevel: 0.035 * k, round: 0, steps: 1, bseg: 1 }), shine(0xffffff), { in: top, p: [0, 0.235 * k, 0], r: [-Math.PI / 2, 0, 0], ao: false, shadow: false });
  return m.done({ ao: 0.35 });
}
// q: 0 at rest, -0.6 squashed flat, above 0 stretched. P: plan() of the pad.
export function pose(coil, top, q, P) {
  const s = clamp(1 + q, 0.35, 1.8); coil.scale.set(1, s, 1); top.position.y = P.foot + P.span * s; top.scale.set(1 - q * 0.12, 1 + q * 0.3, 1 - q * 0.12);
}
export default {
  id: 'spring', label: 'Spring Pad', family: 'Contraptions', size: [1.6, 0.86, 1.6], build,
  animate(g, t, opts = {}) {
    const k = (((t - 1) % 2.4) + 2.4) % 2.4, dn = 0.09, q = k < dn ? -0.55 * sstep(0, dn, k) : -0.55 * Math.exp(-3.2 * (k - dn)) * Math.cos(12.4 * (k - dn)) * (1 - sstep(1.6, 2.3, k));
    pose(g.getObjectByName('coil'), g.getObjectByName('top'), q, plan(opts.sr, opts.sh));
  },
  variants: [{ label: 'Berry', opts: { color: 'berry' } }, { label: 'Sky', opts: { color: 'sky' } }, { label: 'Grape', opts: { color: 'grape' } }, { label: 'Tall', opts: { sh: 2.5 } }, { label: 'Wide', opts: { sr: 2.2 } }],
  hitbox: ({ sr, sh } = {}) => { const P = plan(sr, sh); return [{ type: 'cylinder', size: [P.footR, P.foot], pos: [0, 0, 0], note: 'solid foot' }, { type: 'cylinder', size: [P.coilR + P.wire, P.span], pos: [0, P.foot, 0], note: 'solid coil' }, { type: 'cylinder', size: [P.r, P.cushion], pos: [0, P.foot + P.span, 0], bouncy: true, note: 'cushion, throws Pip up' }]; },
  notes: 'A foot, one fat coil and a smooth cushion with a star. Shiny toy colours. The coil squashes and springs back, and a ground pound throws Pip higher.',
};
