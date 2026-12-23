import { tile, stroke, EDGES } from './_track.js';
// charm: somebody has put a plaster on the road
const plaster = ({ tr, P, o }) => { if (o.surface !== 'tarmac') return; const s = tr.len * 0.3, l = -(tr.h * 0.62) * (o.dir === 'right' ? -1 : 1); stroke(P, tr, s - 0.72, s + 0.72, l, 0.31, 0xf4a988, 0.008); stroke(P, tr, s - 0.28, s + 0.28, l, 0.26, 0xffd9bd, 0.012); for (const a of [-0.1, 0.1]) for (const b of [-0.1, 0.1]) stroke(P, tr, s + a - 0.035, s + a + 0.035, l + b, 0.035, 0xe08a6a, 0.016); };
const T = tile({ kind: 'turn', angle: 30, radius: 32, bank: 0 }, (o) => ({ ...o, extra: plaster }));
export default {
  id: 'kt_curve_30', label: 'Gentle Curve 30', family: 'Racing', size: [12, 2, 16],
  build: T.build, hitbox: T.hitbox,
  variants: [{ label: 'Left', opts: {} }, { label: 'Right', opts: { dir: 'right' } }, ...EDGES.slice(1).map(([e, label]) => ({ label, opts: { edgeL: e } })), { label: 'Rail outside, kerb inside', opts: { edgeL: 'kerb', edgeR: 'rail' } }, { label: 'Right angle', opts: { angle: 90, radius: 22 } }, { label: 'Tight hairpin', opts: { angle: 180, radius: 12 } }, { label: 'Banked 12 degrees', opts: { bank: 12 } }, { label: 'Raised 4 m', opts: { raise: 4, edgeL: 'rail' } }],
  notes: 'A gentle bend of the same toy track. Lines, wheel wear and kerb stripes follow the curve and keep their size, and one spot of the road wears a plaster. The road and its edges are solid.',
};
