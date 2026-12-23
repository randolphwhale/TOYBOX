import { Model, M, THREE, V3, TAU, tube, lathe, clamp, sstep, extrude, starPts } from '../worldkit.js';
// Second round, plain: a foot, one fat coil, one smooth cushion with one star.
import first from './_r1_spring.js';
const TOP = { berry: 0xf0464f, sky: 0x3f9bf0, grape: 0x9a63e0 }, FOOT = 0.1, SPAN = 0.48;
function build({ color = 'berry', round } = {}) {
  if (round === 1) return first.build({ color });
  const m = new Model();
  m.add(lathe([[0.8, 0], [0.74, FOOT], [0, FOOT]], { seg: 14, fillet: 0.05, steps: 1 }), M(0x55618c));
  const coil = m.node('coil', [0, FOOT, 0]), N = 20, turns = 2.5;
  m.add(tube(Array.from({ length: N + 1 }, (_, i) => { const a = i / N * turns * TAU; return V3(Math.sin(a) * 0.5, -0.075 + i / N * (SPAN + 0.15), Math.cos(a) * 0.5); }), 0.07, 0.07, { seg: 5, rings: 24, caps: false }), M(0xffffff), { in: coil, ao: false });
  const top = m.node('top', [0, FOOT + SPAN, 0]);
  m.add(lathe([[0, 0], [0.62, 0], [0.76, 0.09], [0.62, 0.18], [0, 0.2]], { seg: 14, fillet: 0.08, steps: 1, cos: 0.2 }), M(TOP[color] || TOP.berry), { in: top, ao: false, shade: (x, y) => 0.82 + 0.18 * sstep(0, 0.16, y) });
  const s = new THREE.Shape(starPts(0.36, 0.2).map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); m.add(g, M(0xffd83d), { in: top, p: [0, 0.212, 0], ao: false, shadow: false });
  return m.done({ ao: 0.35 });
}
export default {
  id: 'spring', label: 'Spring Pad', family: 'Contraptions', size: [1.6, 0.78, 1.6], build,
  animate(g, t, opts = {}) {
    if (opts.round === 1) return first.animate(g, t, opts);
    const k = (((t - 1) % 2.4) + 2.4) % 2.4, dn = 0.09, q = k < dn ? -0.55 * sstep(0, dn, k) : -0.55 * Math.exp(-3.2 * (k - dn)) * Math.cos(12.4 * (k - dn)) * (1 - sstep(1.6, 2.3, k)), s = clamp(1 + q, 0.4, 1.8);
    const coil = g.getObjectByName('coil'), top = g.getObjectByName('top'); coil.scale.set(1, s, 1); top.position.y = FOOT + SPAN * s; top.scale.set(1 - q * 0.12, 1 + q * 0.3, 1 - q * 0.12);
  },
  variants: [{ label: 'Berry', opts: { color: 'berry' } }, { label: 'Sky', opts: { color: 'sky' } }, { label: 'Grape', opts: { color: 'grape' } }, { label: 'First round', opts: { color: 'berry', round: 1 } }],
  hitbox: [{ type: 'cylinder', size: [0.8, FOOT], pos: [0, 0, 0], note: 'solid foot' }, { type: 'cylinder', size: [0.55, SPAN], pos: [0, FOOT, 0], note: 'solid coil' }, { type: 'cylinder', size: [0.76, 0.2], pos: [0, FOOT + SPAN, 0], bouncy: true, note: 'cushion, throws Pip up' }],
  notes: 'A foot, one fat coil and a smooth cushion with a star. Three parts, flat colours. The coil squashes and springs back, and a ground pound throws Pip higher.',
};
