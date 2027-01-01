// Third round, calmer. A plain picket fence: wide flat boards with a sawn point, on the front of two rails, between square posts of the same paint.
// Joining: a full post stands centred on each end of the piece. It is the same from all four sides, so neighbours and 90 degree corners share it exactly.
import { Model, rng, clamp } from '../worldkit.js';
import { BOARDS, PITCH, SPAN, mat, picket, rail, post } from '../pieces/_fence_wood.js';
// Four post sizes, over a centimetre apart a side: where looks or heights meet, the stouter post covers the other and nothing flickers.
const postW = (k, natural, tall) => 0.22 * k + (natural ? 0.024 : 0) + (tall ? 0.05 : 0);
const measure = ({ size, look } = {}) => { const [a, b, d] = Array.isArray(size) ? size : [2, 1, 0.3], w = Math.max(0.5, a), h = Math.max(0.5, b), k = clamp(d / 0.3, 0.85, 1.25), natural = look === 'natural', spans = Math.max(1, Math.round(w / SPAN)); return { w, h, k, natural, spans, L: w / spans, P: postW(k, natural, h > 1.3) }; };
export default {
  id: 'fence', label: 'Fence', family: 'Scenery', size: [2, 1, 0.3],
  blurb: 'A plain picket fence: four wide pointed boards on two rails between square posts, all in one white paint or bare wood. This version is calmer: the coloured caps, nails, dip and extra boards are gone.',
  build(opts = {}) {
    // opts.seed (optional whole number): another set of small differences in the pickets only. Posts and rails never use it, so any two seeds join exactly.
    const { w, h, k, natural, spans, L, P } = measure(opts), seed = opts.seed || 0, m = new Model(), mt = mat(natural);
    const tone = natural ? [0.98, 0.86, 0.74] : [1.13, 1.155, 1.05], back = tone.map((x, i) => x * (natural ? [0.86, 0.84, 0.84] : [0.95, 0.95, 0.99])[i]), n = Math.max(2, Math.round(L / PITCH)), p = L / n, pw = Math.min(h > 1.3 ? 0.28 : 0.25, p * (h > 1.3 ? 0.7 : 0.625)), t = 0.045 * k, z = 0.025, rt = 0.055 * k, rh = 0.1;
    const high = h - 0.36, rails = high > 0.45 ? [high, 0.27] : [Math.max(0.2, high)]; if (h > 2.6) rails.push((high + 0.27) / 2);
    const stem = post(P, natural ? h : h - 0.012, tone); for (let i = 0; i <= spans; i++) m.add(stem, mt, { p: [-w / 2 + i * L, 0, 0] });
    for (let s = 0; s < spans; s++) { const x0 = -w / 2 + s * L;
      for (const y of rails) m.add(rail(x0 + P / 2 - 0.03, x0 + L - P / 2 + 0.03, y - rh / 2, rh, z - rt, z + 0.004, back), mt);
      for (let i = 1; i < n; i++) { const R = rng(Math.imul(s * n + i + seed * 977, 2654435761)); R(); const top = h - 0.07 + (R() - 0.5) * 0.02, col = BOARDS[(R() * 2) | 0];
        m.add(picket(pw, top, t, z, col, R(), tone), mt, { p: [x0 + i * p, 0, 0], r: [0, 0, (R() - 0.5) * 0.02] }); } }
    return m.done({ ao: 0 });
  },
  variants: [{ label: 'Painted white', opts: {} }, { label: 'Natural wood', opts: { look: 'natural' } }, { label: 'Long 6 m', opts: { size: [6, 1, 0.3] } }, { label: 'Tall 2 x 2 m, natural', opts: { size: [2, 2, 0.3], look: 'natural' } }, { label: 'Short 1 m', opts: { size: [1, 1, 0.3] } }],
  hitbox: (o = {}) => { const { w, h, k, spans, L, P } = measure(o);
    return [{ type: 'box', size: [w, h - 0.11, 0.1 * k + 0.012], pos: [0, 0, 0.025 - 0.005 * k], note: 'rails and pickets, stand on it' }, ...Array.from({ length: spans + 1 }, (_, i) => ({ type: 'box', size: [P, h - 0.04, P], pos: [-w / 2 + i * L, 0, 0], note: 'post' }))]; },
  notes: 'Wide flat pickets with a sawn point on the front of two rails, between square posts of the same colour. White paint or bare wood. Tall fences are the same design with longer boards. Fences placed end to end or round a corner share the same post, which stands on the end point and so reaches 11 to 15 cm past the piece. All of it is solid.',
  palette: [{ key: 'paint', label: 'Paint', design: '#faf1df' }, { key: 'wood', label: 'Bare wood', design: '#e2a65c' }],
};
