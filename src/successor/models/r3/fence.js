// Third round, calmer. A plain picket fence: wide flat boards with a sawn point, on the front of two rails, between square posts of the same paint.
// Joining: a full post stands centred on each end of the piece. It is the same from all four sides, so neighbours and 90 degree corners share it exactly.
import { THREE, V3, Model, M, paint, rng, tint, css, mix, clamp } from '../worldkit.js';
const WHITE = 0xfaf1df, WOOD = 0xe2a65c;
const PITCH = 0.4, SPAN = 2, TILE = 2;             // metres: picket slot, post to post, one repeat of the texture
const S = 128, BOARDS = [[0, 40], [40, 40]], FRAME = [80, 40], PLAIN = [120, 8]; // texture columns: two boards, posts and rails, bare colour
const tex = (natural) => paint('fence_' + (natural ? 'wood' : 'paint'), S, S, 0, (g) => {
  const base = natural ? WOOD : WHITE, dark = natural ? tint(base, -0.2, 0, -0.03) : 0xb9a9c4, r = rng(natural ? 12 : 5), a = natural ? 0.42 : 0.15;
  g.fillStyle = css(base); g.fillRect(0, 0, S, S);
  // Grain: three long, broad streaks a board. No knots, cracks or nails.
  for (const [x0, w] of [...BOARDS, FRAME]) for (let i = 0; i < 3; i++) { const x = x0 + w * (0.27 + 0.23 * i + (r() - 0.5) * 0.1), l = 60 + r() * 40, y = r() * S, q = 1.6 + r() * 1.6, sw = (r() - 0.5) * 3;
    for (const yy of [y - S, y]) { g.fillStyle = css(dark, a); g.beginPath(); g.moveTo(x, yy); g.quadraticCurveTo(x + sw - q, yy + l / 2, x, yy + l); g.quadraticCurveTo(x + sw + q, yy + l / 2, x, yy); g.fill(); } }
}, { repeat: true });
// The paint glows a little through its texture, which keeps the shaded side a pale lilac white, not grey.
const mat = (natural) => { const m = M(0xffffff, natural ? { tex: tex(true), glow: 0.1, rim: 0.12 } : { tex: tex(false), emissive: 0xe8d8f4, glow: 0.4, rim: 0.16 }); if (!natural) m.emissiveMap = m.map; return m; };

// Little builder: flat faces with a brightness per corner.
class Geo { constructor(tone) { this.tone = tone; this.p = []; this.n = []; this.t = []; this.c = []; }
  face(q, n) { const v = q.map((o) => V3(...o.p)), flip = v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0])).dot(n) < 0;
    for (let i = 1; i < q.length - 1; i++) for (const k of flip ? [0, i + 1, i] : [0, i, i + 1]) { this.p.push(...q[k].p); this.n.push(n.x, n.y, n.z); this.t.push(...q[k].t); this.c.push(...this.tone.map((x) => x * (q[k].c ?? 1))); } }
  done() { const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; for (const [k, a, s] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.t, 2], ['color', this.c, 3]]) g.setAttribute(k, new F(a, s)); return g; } }
const U = ([x, w], k) => (x + 1 + clamp(k) * (w - 2)) / S, foot = (y) => mix(0.8, 1, clamp(y / 0.25)); // one soft shade at the ground, nothing else

// A picket: flat board, one straight cut to a point, a narrow chamfer round the front.
function picket(w, h, t, z, col, v0, tone) {
  const g = new Geo(tone), a = w / 2, y0 = 0.035, B = 0.014, s = h - w * 0.56, O = [[a, y0], [a, s], [0, h], [-a, s], [-a, y0]], n = 5, F = z + t;
  const E = O.map((p, i) => { const q = O[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]; });
  const I = O.map((p, i) => { const e = E[(i + 4) % n], f = E[i], b0 = i ? B : 0, b1 = i < 4 ? B : 0, d = e[0] * f[1] - e[1] * f[0]; return [p[0] + (b1 * e[1] - b0 * f[1]) / d, p[1] + (b0 * f[0] - b1 * e[0]) / d]; });
  const k = (p, zz, c = 1, C = col) => ({ p: [p[0], p[1], zz], t: [U(C, 0.5 + p[0] / w), p[1] / TILE + v0], c: c * foot(p[1]) });
  g.face(I.map((p) => k(p, F)), V3(0, 0, 1)); g.face(O.map((p) => k(p, z)), V3(0, 0, -1));
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, e = E[i], zf = i < 4 ? F - B : F, c = e[1] > 0.3 ? 1.04 : 0.92;
    if (i < 4) g.face([k(O[i], zf, 1.03, PLAIN), k(O[j], zf, 1.03, PLAIN), k(I[j], F, 1.03, PLAIN), k(I[i], F, 1.03, PLAIN)], V3(e[0], e[1], 1).normalize());
    g.face([k(O[i], z, c, PLAIN), k(O[j], z, c, PLAIN), k(O[j], zf, c, PLAIN), k(O[i], zf, c, PLAIN)], V3(e[0], e[1], 0)); }
  return g.done();
}
// A rail: plain sawn bar whose ends sit inside the posts.
function rail(x0, x1, y, h, z0, z1, tone) {
  const g = new Geo(tone), side = (ya, za, ka, yb, zb, kb, n, c = 1) => { const q = (x, yy, zz, k) => ({ p: [x, yy, zz], t: [U(FRAME, k), (x - x0) / TILE], c }); g.face([q(x0, ya, za, ka), q(x1, ya, za, ka), q(x1, yb, zb, kb), q(x0, yb, zb, kb)], n); };
  side(y, z1, 0, y + h, z1, 0.6, V3(0, 0, 1)); side(y, z0, 1, y + h, z0, 0.4, V3(0, 0, -1)); side(y + h, z0, 0.4, y + h, z1, 0.6, V3(0, 1, 0), 1.03); side(y, z0, 0.9, y, z1, 1, V3(0, -1, 0), 0.85); return g.done();
}
// A post: square, narrow chamfers, the top cut to a low point so rain runs off. The same from all four sides, and its shade depends only on the height above the ground,
// so the posts of two neighbours or of a corner fall exactly together, also when one fence is taller.
const TOP = 0.075;
function post(w, h, tone) {
  const g = new Geo(tone), a = w / 2, b = 0.016, y1 = h - TOP, ys = [0, 0.25, y1], rot = ([x, y, z], i) => [[x, y, z], [z, y, -x], [-x, y, -z], [-z, y, x]][i], N = (n, i) => V3(...rot(n, i)).normalize();
  for (let i = 0; i < 4; i++) { const P = (x, y, z, u, C = FRAME, c = 1) => ({ p: rot([x, y, z], i), t: [U(C, u), y / TILE], c: c * foot(y) });
    for (let j = 1; j < 3; j++) { const [lo, hi] = [ys[j - 1], ys[j]];
      g.face([P(b - a, lo, a, 0), P(a - b, lo, a, 1), P(a - b, hi, a, 1), P(b - a, hi, a, 0)], N([0, 0, 1], i));
      g.face([P(a - b, lo, a, 0, PLAIN), P(a, lo, a - b, 1, PLAIN), P(a, hi, a - b, 1, PLAIN), P(a - b, hi, a, 0, PLAIN)], N([1, 0, 1], i)); }
    g.face([P(b - a, y1, a, 0, PLAIN), P(a - b, y1, a, 1, PLAIN), P(0, h, 0, 0.5, PLAIN)], N([0, a, TOP], i)); g.face([P(a - b, y1, a, 0, PLAIN), P(a, y1, a - b, 1, PLAIN), P(0, h, 0, 0.5, PLAIN)], N([1, 2 * a / TOP, 1], i));
    g.face([P(0, 0, 0, 0.5, PLAIN), P(b - a, 0, a, 0, PLAIN), P(a - b, 0, a, 1, PLAIN), P(a, 0, a - b, 1, PLAIN)], V3(0, -1, 0)); }
  return g.done();
}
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
